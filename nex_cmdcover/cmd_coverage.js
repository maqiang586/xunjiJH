/* NEX_CMDCOVER · 命令覆盖清单（小哈 2026-12-29，第三批）· Copyright (c) 2026 MQ
 * 盘点：页面命令库 CMDLIB（cmds = 华为 / 思科基础库，vrp = 华为 VRP 扩展，cisco = 思科扩展）里每一条命令。
 * 映射：在测试 / 清单源里找这条命令的关键字序列，按来源类别定覆盖状态：
 *   covered  已覆盖：出现在功能测试（执行并断言结果的脚本）里，或出现在「结果全部核对通过」的实验成品配置里
 *   partial  部分覆盖：只出现在识别扫描（cmd_gap / cmd_ext 只看认不认）、人工清单，或结果有失败的实验成品配置里
 *   uncovered 未覆盖：以上都没有
 * 用法：node cmd_coverage.js <网络设备模拟器.html> --repo <仓库根> [--src 目录1,目录2] [--labreport lab_report.json] [--out out] [--name cmd_coverage]
 * 只读：不改页面、仓库与任何现有文件。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const repo = path.resolve(opt('repo', path.join(path.dirname(target), '..')));
const extra = (opt('src', '') || '').split(',').filter(Boolean).map((p) => path.resolve(p));
const labReport = opt('labreport', '');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'cmd_coverage');

// ---------- 来源分类 ----------
const RECOG = /(^|\/)(cmd_gap|cmd_ext)\.js$/;            // 识别扫描：只看认不认
const SKIP = /(^|\/)(node_modules|out|dist)\/|gap_table\.py$|probe\.js$|cmd_coverage\.js$|(^|\/)nex_cmdcover\//;
function walk(dir, acc) {
  if (!fs.existsSync(dir)) return acc;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f); const st = fs.statSync(p);
    if (SKIP.test(p + (st.isDirectory() ? '/' : ''))) continue;
    if (st.isDirectory()) walk(p, acc); else if (/\.(js|py|json)$/.test(f)) acc.push(p);
  }
  return acc;
}
function kindOf(p) {
  if (RECOG.test(p)) return 'recog';
  if (/checklist\.json$|CHECKLIST/.test(p)) return 'checklist';
  if (/huawei_doc_check\.json$/.test(p)) return 'doc';
  return 'func';
}
// 取源文件里的字符串字面量（命令都写成字符串），保留行号作证据
function literals(text) {
  const out = []; const re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g; let m;
  while ((m = re.exec(text))) { const s = (m[1] ?? m[2] ?? m[3] ?? ''); if (/[a-z]/i.test(s)) out.push({ s, line: text.slice(0, m.index).split('\n').length }); }
  return out;
}

// ---------- 命令关键字 ----------
const isParam = (t) => /^[<\[{(]/.test(t) || /[\u4e00-\u9fa5]/.test(t) || /^\d/.test(t) || /^[A-Z][\w-]*$/.test(t) && !/^[A-Z]+$/.test(t);
function keyOf(syn) {
  const first = String(syn).split(/\s+\/\s+/)[0].trim();
  const toks = first.split(/\s+/); const key = [];
  for (const t of toks) {
    if (isParam(t)) break;
    if (t.includes('|')) { key.push('(?:' + t.split('|').map(esc).join('|') + ')'); continue; }
    key.push(esc(t));
    if (key.length >= 4) break;
  }
  return key;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/', beforeParse(w) { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } });
    setTimeout(() => res(dom.window), 1500);
  });
}

if (require.main !== module) { module.exports = { keyOf, literals, kindOf }; } else (async () => {
  const w = await load(); const C = w.CMDLIB;
  if (!C) throw new Error('页面里没有 CMDLIB');
  // 1 盘点
  const inv = []; const seen = new Set();
  const push = (vendor, src, view, syn, note, cat) => {
    const k = vendor + '|' + String(syn).trim().toLowerCase(); if (seen.has(k)) return; seen.add(k);
    inv.push({ vendor, src, view: Array.isArray(view) ? view.join(',') : String(view || ''), cmd: String(syn).trim(), note: note || '', cat: cat || '' });
  };
  (C.cmds || []).forEach((e) => push(e.b === 'cisco' ? '思科' : '华为', 'cmds', e.m, e.p, e.n, e.c));
  (C.vrp || []).forEach((e) => push('华为', 'vrp', e.v, e.p, e.n, ''));
  (C.cisco || []).forEach((e) => push('思科', 'cisco', e.m, e.p, e.n, ''));
  // 实验目标里提到的命令（定优先级用）
  const goalsText = (w.NE.LABS || []).map((l) => (l.goals || []).join('\n') + '\n' + (l.tips || []).join('\n')).join('\n').toLowerCase();
  // LABLIB 成品配置 → 按实验核对结果分类
  const lab = { pass: [], fail: [] };
  let labRows = null; if (labReport && fs.existsSync(labReport)) labRows = JSON.parse(fs.readFileSync(labReport, 'utf8'));
  const A = (w.LABLIB && w.LABLIB.answers) || {};
  Object.keys(A).forEach((id) => {
    const ok = labRows ? !labRows.rows.some((r) => r.lab === id && !r.pass) && labRows.rows.some((r) => r.lab === id) : false;
    Object.keys(A[id]).forEach((h) => A[id][h].forEach((cmd, i) => (ok ? lab.pass : lab.fail).push({ s: cmd, where: `LABLIB.answers['${id}'].${h}[${i}]${labRows ? (ok ? '（实验核对全过）' : '（实验核对有失败）') : '（未提供实验核对报告）'}` })));
  });
  // 2 来源
  const files = walk(path.join(repo, 'test'), []).concat(...extra.map((d) => walk(d, [])));
  const disp = (p) => p.startsWith(repo + path.sep) ? path.relative(repo, p) : (extra.find((d) => p.startsWith(d + path.sep)) ? path.relative(path.dirname(extra.find((d) => p.startsWith(d + path.sep))), p) : p);
  const src = files.map((p) => ({ p: disp(p), kind: kindOf(p), lits: literals(fs.readFileSync(p, 'utf8')) }));
  // 3 映射
  const rows = inv.map((e) => {
    const key = keyOf(e.cmd);
    const generic = key.length <= 1;
    const re = key.length ? new RegExp('^\\s*' + key.join('\\s+') + (generic ? '(\\s|$)' : '\\b'), 'i') : null;
    const hits = { func: [], recog: [], checklist: [], labPass: [], labFail: [] };
    if (re) {
      for (const s of src) { const b = s.kind === 'doc' ? null : hits[s.kind]; if (!b) continue; for (const l of s.lits) for (const piece of l.s.split(/\s*(?:⏎|\\n|\n)\s*/)) if (re.test(piece)) { b.push(`${s.p}:${l.line}`); break; } }
      lab.pass.forEach((x) => { if (re.test(x.s)) hits.labPass.push(x.where); });
      lab.fail.forEach((x) => { if (re.test(x.s)) hits.labFail.push(x.where); });
    }
    const uniq = (a) => [...new Set(a)];
    Object.keys(hits).forEach((k) => (hits[k] = uniq(hits[k])));
    let status = 'uncovered', where = '';
    if (hits.func.length || hits.labPass.length) { status = 'covered'; where = hits.func.length ? '功能测试' : '实验成品配置（核对全过）'; }
    else if (hits.recog.length || hits.checklist.length || hits.labFail.length) { status = 'partial'; where = hits.recog.length ? '识别扫描（只看认不认）' : hits.checklist.length ? '人工清单' : '实验成品配置（核对有失败）'; }
    const ev = [].concat(hits.func.slice(0, 2), hits.labPass.slice(0, 1), hits.recog.slice(0, 1), hits.checklist.slice(0, 1), hits.labFail.slice(0, 1)).slice(0, 3);
    const kw = key.map((k) => k.replace(/\\/g, '').replace(/\(\?:/g, '(')).join(' ');
    const inGoals = kw && goalsText.includes(kw.split(' (')[0].toLowerCase());
    return Object.assign({}, e, { key: kw, generic, status, where, evidence: ev.join('；'), hitCount: hits.func.length + hits.labPass.length + hits.recog.length + hits.checklist.length + hits.labFail.length, inGoals, hits: { func: hits.func.length, labPass: hits.labPass.length, recog: hits.recog.length, checklist: hits.checklist.length, labFail: hits.labFail.length } });
  });
  // 4 缺口与建议
  const isShow = (c) => /^(display|show|ping|tracert|traceroute|debug|dir|more|ipconfig|nslookup|arp -a)\b/i.test(c);
  const isMode = (c) => /^(system-view|quit|return|exit|end|enable|disable|configure|conf t|interface|vlan\b|ospf|rip|bgp|router|line|aaa|user-interface|acl\b|ip pool|security-policy|firewall zone)/i.test(c);
  const risky = (c) => /\b(undo|no|delete|reset|reboot|reload|erase|save|write|copy|format|shutdown)\b/i.test(c);
  function suggest(r) {
    const c = r.cmd;
    if (isShow(c)) return `在对应实验或最小拓扑里执行「${c.split(' / ')[0]}」，断言输出表头 / 关键字段（与 CMDLIB 备注「${String(r.note).slice(0, 20)}」一致），并在无配置时断言真机同款提示`;
    if (risky(c)) return `先做出可观察的状态，执行「${c.split(' / ')[0]}」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n）`;
    if (isMode(c)) return `执行「${c.split(' / ')[0]}」后断言提示符进入对应视图，再 quit / exit 返回上一级`;
    return `在对应视图执行「${c.split(' / ')[0]}」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查`;
  }
  const prio = (r) => (r.status === 'uncovered' ? 0 : 10) + (r.inGoals ? 0 : 3) + (isShow(r.cmd) ? 1 : 0) + (risky(r.cmd) ? -1 : 0) + (r.vendor === '华为' ? 0 : 0.5);
  const gaps = rows.filter((r) => r.status !== 'covered').map((r) => Object.assign({}, r, { prio: prio(r), suggest: suggest(r) })).sort((a, b) => a.prio - b.prio || a.vendor.localeCompare(b.vendor) || a.cmd.localeCompare(b.cmd));
  gaps.forEach((g, i) => { g.rank = i + 1; g.level = g.status === 'uncovered' ? (g.inGoals ? 'P1 实验里用到但没测' : risky(g.cmd) ? 'P2 会改动 / 删除配置' : 'P2 未覆盖') : (g.inGoals ? 'P3 实验用到，只做了识别' : 'P4 只做了识别 / 清单'); });
  const T = { total: rows.length, covered: rows.filter((r) => r.status === 'covered').length, partial: rows.filter((r) => r.status === 'partial').length, uncovered: rows.filter((r) => r.status === 'uncovered').length };
  const by = {}; rows.forEach((r) => { const k = r.vendor + ' / ' + r.src; by[k] = by[k] || { total: 0, covered: 0, partial: 0, uncovered: 0 }; by[k].total++; by[k][r.status]++; });
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const st = { covered: '已覆盖', partial: '部分覆盖', uncovered: '未覆盖' };
  const md = ['# 命令覆盖清单', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, `- 命令来源：CMDLIB（cmds ${(C.cmds || []).length} + vrp ${(C.vrp || []).length} + cisco ${(C.cisco || []).length} 条，按「厂商 + 写法」去重后 ${T.total} 条）`,
    `- 覆盖来源：仓库 test/（${src.filter((x) => !/^nex_/.test(x.p)).length} 个文件）${extra.length ? '、' + extra.map((d) => path.basename(d) + '/').join('、') : ''}；实验成品配置 LABLIB（${labRows ? '按实验核对报告分「全过 / 有失败」' : '未提供实验核对报告，全部按部分覆盖'}）`,
    `- **合计：盘点 ${T.total} 条；已覆盖 ${T.covered}，部分覆盖 ${T.partial}，未覆盖 ${T.uncovered}**`, '- 判定口径：按命令开头的关键字序列匹配测试源里的字符串（参数位不比）；只有一个关键字的命令（如 interface、vlan）匹配面较宽，表中「宽匹配」列标出。', '',
    '## 分组合计', '', '| 厂商 / 库 | 条数 | 已覆盖 | 部分覆盖 | 未覆盖 |', '|---|---|---|---|---|'].concat(Object.keys(by).map((k) => `| ${k} | ${by[k].total} | ${by[k].covered} | ${by[k].partial} | ${by[k].uncovered} |`))
    .concat(['', '## 缺口（按优先级）', '', '| 序 | 级别 | 厂商 | 视图 | 命令 | 当前覆盖 | 建议检查 |', '|---|---|---|---|---|---|---|'])
    .concat(gaps.map((g) => `| ${g.rank} | ${g.level} | ${g.vendor} | ${cell(g.view)} | ${cell(g.cmd)} | ${st[g.status]}${g.where ? '（' + g.where + '）' : ''} | ${cell(g.suggest)} |`))
    .concat(['', '## 全部命令', '', '| 厂商 | 库 | 视图 | 命令 | 匹配关键字 | 宽匹配 | 覆盖状态 | 覆盖位置 | 证据（文件:行） |', '|---|---|---|---|---|---|---|---|---|'])
    .concat(rows.map((r) => `| ${r.vendor} | ${r.src} | ${cell(r.view)} | ${cell(r.cmd)} | ${cell(r.key)} | ${r.generic ? '是' : ''} | ${st[r.status]} | ${cell(r.where)} | ${cell(r.evidence)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, totals: T, byGroup: by, sources: src.map((s) => ({ file: s.p, kind: s.kind, literals: s.lits.length })), rows, gaps }, null, 1));
  const csv = ['厂商,库,视图,命令,覆盖状态,覆盖位置,证据'].concat(rows.map((r) => [r.vendor, r.src, r.view, r.cmd, st[r.status], r.where, r.evidence].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')));
  fs.writeFileSync(path.join(outDir, name + '.csv'), '\ufeff' + csv.join('\n') + '\n');
  console.log(`命令覆盖：盘点 ${T.total} 条，已覆盖 ${T.covered}，部分覆盖 ${T.partial}，未覆盖 ${T.uncovered}；来源文件 ${src.length} 个；报告 ${path.join(outDir, name)}.md`);
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
