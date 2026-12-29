/* NEX_ERRMSG · 报错信息核对（小哈 2026-12-29，第一批）· Copyright (c) 2026 MQ
 * 两部分：
 *   ① 静态盘点：在被测页面源码里找所有用户能看到的报错落点（toast 'bad'、命令行 "Error: …"、思科 "% …"、ping「失败原因」、导入结果 message）。
 *   ② 动态核对：fixtures/cases.js 里每条用例真触发一次，记录 触发 / 预期 / 实际显示 / 显示位置 / 结果，并给出质量标记。
 * 质量标记（自动判，规则见 INTERFACE）：无提示（静默）、原始 / 内部样式、未翻译（只有英文没有中文说明）、无下一步、重复、与预期不符。
 * 用法：node err_verify.js <网络设备模拟器.html> [--out out] [--name err_report] [--repeat N]
 * 只读：不改页面与仓库文件。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const CASES = require('./fixtures/cases.js');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'err_report');
const repeat = Math.max(1, parseInt(opt('repeat', '1'), 10) || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const RAW = /\bundefined\b|\bnull\b|\[object |TypeError|ReferenceError|SyntaxError|Cannot read propert|is not a function|\$\{|\bat [\w.]+ \(|NaN/;
const ACT = /检查|先|请|改成|改为|改|换|用 |使用|配置|执行|删|再|确认|需要|要|可以|应|试|加|打开|选|去掉|补|在.*上|输入|改用|开启|启用/;
const ZH = /[\u4e00-\u9fa5]/;
function quality(c, shown, where) {
  const flags = [];
  const txt = shown.join('\n');
  if (!txt.trim()) { flags.push('无提示（静默）'); return flags; }
  if (RAW.test(txt)) flags.push('原始 / 内部样式');
  const eng = shown.filter((l) => /^(\s*Error:|\s*%|Bad mask|.*overlaps with|Can't|Invalid|This subnet)/.test(l));
  if (eng.length && !ZH.test(txt)) flags.push('未翻译（只有英文，没有中文说明）');
  if (!ACT.test(txt.replace(/^\s*(Error:|%).*/gm, ''))) flags.push('无下一步（没说该怎么做）');
  const ls = shown.map((l) => l.trim()).filter((l) => l && !/^(Request timed? ?out\.?|Reply from|\d+ bytes from|Request time out|\^)$/i.test(l) && !/^Reply from|bytes from/.test(l)); if (ls.some((l, i) => ls.indexOf(l) !== i && l.length > 6)) flags.push('重复');
  return flags;
}
function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () {}; } });
    setTimeout(() => {
      const w = dom.window; const toasts = []; const tel = w.document.getElementById('toast');
      if (tel) new w.MutationObserver(() => { if (tel.textContent) toasts.push(tel.textContent); }).observe(tel, { childList: true, characterData: true, subtree: true });
      res({ w, toasts, errs, dom });
    }, 1500);
  });
}
// ---------- ① 静态盘点 ----------
function inventory(html) {
  const out = []; const add = (kind, text, idx) => { const t = text.replace(/\s+/g, ' ').trim(); if (!out.some((x) => x.kind === kind && x.text === t)) out.push({ kind, text: t, line: html.slice(0, idx).split('\n').length }); };
  let m;
  const reT = /toast\(([^;]{0,200}?),\s*'bad'\)/g; while ((m = reT.exec(html))) add('界面提示（toast bad）', m[1].slice(0, 160), m.index);
  const reE = /['"`](Error: [^'"`\n]{3,140})['"`]/g; while ((m = reE.exec(html))) add('命令行 Error:（华为 / 华三）', m[1], m.index);
  const reC = /['"`](% ?(?:Invalid|Incomplete|Ambiguous|Unknown|Unrecognized|Bad|Error)[^'"`\n]{0,120})['"`]/g; while ((m = reC.exec(html))) add('命令行 %（思科 / 华三）', m[1], m.index);
  const reM = /message:\s*(['"`])((?:(?!\1).){6,160})\1/g; while ((m = reM.exec(html))) if (/没|不|失败|无法|错误|认不出|缺/.test(m[2])) add('导入 / 操作结果 message', m[2], m.index);
  const reF = /失败原因：/g; while ((m = reF.exec(html))) add('ping 失败原因（动态生成）', '失败原因：<按网络状态生成>', m.index);
  const reA = /\balert\(([^)]{0,120})\)/g; while ((m = reA.exec(html))) add('浏览器 alert', m[1], m.index);
  return out;
}
const toRe = (t) => new RegExp(t.replace(/^['"`]|['"`]$/g, '').split(/\$\{[^}]*\}|' \+ [^+]+ \+ '|\{[a-z]+\}/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter((p) => p.trim().length >= 4).join('.*') || '^$');

async function runOnce() {
  const rows = [];
  for (const c of CASES) {
    const p = await load(); const w = p.w, NE = w.NE;
    let shown = [], where = '', trig = '', ret;
    try {
      if (c.ui) {
        trig = c.why;
        const ctx = { sleep, stubSetItem: () => { const S = w.Storage.prototype.setItem; w.Storage.prototype.setItem = function (k, v) { if (/topo|lib/i.test(k)) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } return S.call(this, k, v); }; } };
        p.toasts.length = 0; let threw = '';
        try { ret = c.ui(w, ctx); } catch (e) { threw = e.message; }
        await sleep(250);
        const modal = (() => { const m = w.document.querySelector('#mask.on'); return m ? m.textContent.replace(/\s+/g, ' ').trim() : ''; })();
        const retMsg = ret && typeof ret === 'object' ? (ret.msg || ret.message || '') : '';
        if (p.toasts.length) { shown.push(...p.toasts); where = '提示条（toast）'; }
        if (retMsg && !shown.includes(retMsg)) { shown.push(retMsg); where = where ? where + ' + 返回值' : '返回值（界面另行显示）'; }
        if (modal && c.expect.test(modal) && !shown.some((s) => c.expect.test(s))) { shown.push(modal.slice(0, 200)); where = where ? where + ' + 弹窗' : '弹窗'; }
        if (threw) { shown.push('（未捕获异常：' + threw + '）'); where = where || '无（异常抛到浏览器控制台）'; }
      } else {
        let d;
        if (/^LAB:/.test(c.dev)) { const [lab, host] = c.dev.slice(4).split('@'); NE.UI.loadLab(lab); try { NE.UI.closeModal(); } catch (e) {} d = NE.Net.devices.find((x) => x.hostname === host); }
        else { NE.UI.clearAll(); d = NE.Net.addDevice(c.dev, 0, 0); if (w.NEX_CISCO && w.NEX_CISCO.isCisco(d)) w.NEX_CISCO.init(d); }
        if (!d) throw new Error('设备不存在：' + c.dev);
        if (NE.resetCli) NE.resetCli(d);
        c.setup.forEach((s) => NE.execute(d, s));
        trig = (c.setup.length ? c.setup.join(' → ') + ' → ' : '') + c.cmd;
        const r = NE.execute(d, c.cmd);
        shown = (r.lines || []).map(String).filter((l) => l.trim() && !/^# 备注/.test(l) && !/^\/\/ 注：时延/.test(l));
        where = '命令行输出';
      }
    } catch (e) { shown = ['（用例运行出错：' + e.message + '）']; where = '（运行出错）'; }
    const txt = shown.join('\n');
    const pass = c.expect.test(txt);
    const flags = quality(c, shown, where); if (!pass) flags.unshift('与预期不符');
    rows.push({ id: c.id, area: c.area, why: c.why, trigger: trig, expect: String(c.expect).slice(1, -1), actual: txt.replace(/\n/g, ' ⏎ ').slice(0, 300), where, pass, flags, clear: !flags.some((f) => /静默|原始/.test(f)), accurate: pass, actionable: !flags.some((f) => /无下一步|静默/.test(f)), full: txt });
    p.dom.window.close();
  }
  return rows;
}

if (require.main !== module) { module.exports = { quality, inventory, toRe }; } else (async () => {
  const html = fs.readFileSync(target, 'utf8');
  const inv = inventory(html);
  const runs = []; for (let k = 0; k < repeat; k++) runs.push(await runOnce());
  const rows = runs[0]; const sig = (rs) => rs.map((r) => r.id + (r.pass ? 1 : 0) + r.flags.join()).join('|'); const stable = runs.every((r) => sig(r) === sig(rows));
  // 盘点 ↔ 动态：哪些落点被用例实际触发到
  const allShown = rows.map((r) => r.full).join('\n');
  inv.forEach((x) => { let hit = false; try { if (x.kind.startsWith('ping')) hit = /失败原因：/.test(allShown); else { const re = toRe(x.text); hit = re.source !== '^$' && re.test(allShown); } } catch (e) {} x.checked = hit; });
  const kinds = {}; inv.forEach((x) => { kinds[x.kind] = kinds[x.kind] || { total: 0, checked: 0 }; kinds[x.kind].total++; if (x.checked) kinds[x.kind].checked++; });
  const flagCount = {}; rows.forEach((r) => r.flags.forEach((f) => (flagCount[f] = (flagCount[f] || 0) + 1)));
  const S = { cases: rows.length, pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, flagged: rows.filter((r) => r.flags.length).length, inventory: inv.length, inventoryChecked: inv.filter((x) => x.checked).length, flagCount };
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 报错信息核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`,
    `- 静态盘点：报错落点 ${S.inventory} 处，被本次用例实际触发 ${S.inventoryChecked} 处（分类见下表）`,
    `- 动态核对：用例 ${S.cases} 条，预期报错出现 ${S.pass}，不符 ${S.fail}；带质量标记 ${S.flagged} 条（${Object.entries(flagCount).map(([k, v]) => k + ' ' + v).join('，') || '无'}）`,
    `- 重复运行 ${repeat} 次，${stable ? '结果一致' : '结果不一致'}`, '',
    '## 盘点分类', '', '| 类别 | 落点数 | 已触发核对 |', '|---|---|---|'].concat(Object.entries(kinds).map(([k, v]) => `| ${k} | ${v.total} | ${v.checked} |`))
    .concat(['', '## 逐条核对', '', '| 编号 | 区域 | 场景 | 触发 / 输入 | 预期 | 实际显示 | 显示位置 | 结果 | 清楚 | 准确 | 有下一步 | 质量标记 |', '|---|---|---|---|---|---|---|---|---|---|---|---|'])
    .concat(rows.map((r) => `| ${r.id} | ${r.area} | ${cell(r.why)} | ${cell(r.trigger)} | ${cell(r.expect)} | ${cell(r.actual)} | ${r.where} | ${r.pass ? '通过' : '失败'} | ${r.clear ? '是' : '否'} | ${r.accurate ? '是' : '否'} | ${r.actionable ? '是' : '否'} | ${cell(r.flags.join('、'))} |`))
    .concat(['', '## 盘点明细（未触发的落点 = 本次未核对）', '', '| 类别 | 文本（源码原样，${} 为运行时填入） | 源码行 | 已核对 |', '|---|---|---|---|'])
    .concat(inv.map((x) => `| ${x.kind} | ${cell(x.text)} | ${x.line} | ${x.checked ? '是' : '否'} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, summary: S, stable, kinds, rows: rows.map((r) => { const o = Object.assign({}, r); delete o.full; return o; }), inventory: inv }, null, 1));
  console.log(`报错核对：盘点 ${S.inventory} 处（触发 ${S.inventoryChecked}）；用例 ${S.cases}，通过 ${S.pass}，失败 ${S.fail}；带标记 ${S.flagged}；重复 ${repeat} 次${stable ? '一致' : '不一致'}`);
  rows.filter((r) => !r.pass || r.flags.length).forEach((r) => console.log(`  ${r.pass ? '△' : '✘'} ${r.id} ${r.why} [${r.flags.join('、')}] —— ${r.actual.slice(0, 160)}`));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
