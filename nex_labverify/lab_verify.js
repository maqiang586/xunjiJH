/* NEX_LABVERIFY · 实验预期答案核对（小哈 2026-12-29，第一批）· Copyright (c) 2026 MQ
 * 用法：node lab_verify.js <网络设备模拟器.html> [--out out] [--name lab_report] [--only id1,id2] [--repeat N]
 * 每个实验开一个新的内存页面：载入实验（NE.UI.loadLab）→ 推进 60 s → 跑 pre 检查 → 套用成品配置（NEX.applyAnswer，等同界面「一键载入成品配置」）
 *   → 推进 60 s 并重算 OSPF / RIP / STP → 跑 post 检查。逐条记录：实验、阶段、设备、命令、预期、实际、结果、可能原因。
 * 只读：不改 html、不改仓库文件；报告写到 --out。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const EXPECT = require('./expect.js');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'lab_report');
const only = opt('only', '') ? opt('only').split(',') : null;
const repeat = Math.max(1, parseInt(opt('repeat', '1'), 10) || 1);

function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const beforeParse = (w) => { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); };
    const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse });
    setTimeout(() => res({ w: dom.window, errs }), 1500);
  });
}
const okPing = (t) => /bytes from|Reply from|!!!!|\d+ bytes from/.test(t) && !/(Request time(d)? out[\s\S]*){4}|100(\.0+)?% packet loss|Received = 0/.test(t);
function excerpt(out, exp) {
  const lines = String(out).split('\n').filter((l) => l.trim() && !/^#\s*备注|^\/\/ 注：/.test(l));
  if (exp === 'ok' || exp === 'fail') {
    const keep = lines.filter((l) => /Reply from|bytes from|time(d)? out|Received|packet loss|失败原因|Error|Unknown|unreachable|!!!!|\.\.\.\.\./i.test(l));
    return (keep.length ? keep : lines).slice(0, 3).join(' / ').slice(0, 220);
  }
  if (exp && exp.re) { const r = new RegExp(exp.re); const hit = lines.find((l) => r.test(l)); if (hit) return hit.trim().slice(0, 220); }
  return lines.slice(0, 3).join(' / ').slice(0, 220);
}
// 已排查的不一致：实验 id → 进一步的可能原因（推断/未验证，只记录不修）
const NOTES = {
  'dhcp-relay': '成品配置无报错，但 PC1 执行 dhcp 回「没有找到可用的 DHCP 服务器」；推断引擎的中继没有在路由器物理三层口（R1 GE0/0/0 dhcp select relay）上生效，或中继请求没转到 R2 的地址池',
  'ipv6': '成品配置执行了 ipv6 route-static，但 R1 display ipv6 routing-table 只有直连两条、没有静态路由；推断静态路由下一跳 2001:db8:12::2 未解析成功而没装表',
  'fw-policy': 'PC1 ping 通（策略已放行），但 FW1 display firewall session table 为 0；推断 ICMP 放行没有记会话，或显示命令读的不是转发时写的会话表',
  'c-nat-dhcp': 'PC1 ping 203.0.113.10 通，但 EDGE show ip nat translations 为 0；推断思科 NAT 转发时写的会话没有进 show ip nat translations 读取的表'
};
function cause(out, exp, dev, okRes) {
  if (!dev) return '实验拓扑里没有这台设备（预期表写的设备名与实验不一致，或实验改了名）';
  if (/^(Error|% (Invalid|Unknown|Incomplete))/m.test(out)) return '命令在当前视图不被支持或写法不对（输出含 Error / % Invalid）';
  if (exp === 'ok') return /失败原因：(.*)/.test(out) ? '引擎判不通：' + out.match(/失败原因：(.*)/)[1].slice(0, 120) : '引擎判不通（无失败原因行）';
  if (exp === 'fail') return '预期不通，实际通：成品配置或引擎没有产生目标描述的阻断';
  return '输出里没有预期的内容';
}

async function verifyLab(id) {
  const e = EXPECT[id] || {}; const rows = [];
  const pg = await load(); const w = pg.w, NE = w.NE, NEX = w.NEX;
  const lab = NE.LABS.find((l) => l.id === id);
  const adv = () => { try { if (w.NEX_CLOCK && w.NEX_CLOCK.advance) w.NEX_CLOCK.advance(60); ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach((f) => { try { NE[f] && NE[f](); } catch (x) {} }); } catch (x) {} };
  const devOf = (h) => NE.Net.devices.find((d) => d.hostname === h);
  const ipOf = (h) => { const d = devOf(h); const p = d && (d.ports || []).find((x) => x.ip); return p ? p.ip : null; };
  const run = (phase, chk) => {
    const [host, cmd0, exp, goal] = chk; const dev = devOf(host);
    const cmds = (Array.isArray(cmd0) ? cmd0 : [cmd0]).map((c) => c.replace(/@(\w+)/g, (m, h) => ipOf(h) || m));
    let out = '';
    if (dev) {
      try { if (NE.resetCli) NE.resetCli(dev); } catch (x) {}
      // 网络设备先进 display 能用的视图：华为 / 华三 用户视图即可；PC 直接执行
      for (const c of cmds) { try { out = (NE.execute(dev, c).lines || []).join('\n'); } catch (x) { out = 'EXCEPTION ' + x.message; } }
      // 对 display ospf peer 一类：再执行一次，让 KillNbr / 邻居状态刷新后的结果参与判定（与用户多看一眼一致）
    }
    let pass;
    if (!dev) pass = false;
    else if (exp === 'ok') pass = okPing(out);
    else if (exp === 'fail') pass = !okPing(out);
    else if (exp && exp.re) pass = new RegExp(exp.re).test(out);
    else if (exp && exp.nre) pass = !new RegExp(exp.nre).test(out);
    const expText = exp === 'ok' ? '通' : exp === 'fail' ? '不通' : exp.re ? '输出匹配 /' + exp.re + '/' : '输出不匹配 /' + exp.nre + '/';
    rows.push({ lab: id, labName: lab ? lab.name : '(无此实验)', phase, host, cmd: cmds.join(' ⏎ '), goal, expect: expText, actual: dev ? excerpt(out, exp) : '(无此设备)', pass: !!pass, cause: pass ? '' : cause(out, exp, dev) + (NOTES[id] ? '。进一步排查：' + NOTES[id] : '') });
  };
  if (!lab) { rows.push({ lab: id, labName: '(无此实验)', phase: '载入', host: '', cmd: 'NE.UI.loadLab', goal: '', expect: '实验存在', actual: '不存在', pass: false, cause: '预期表里的实验 id 在页面 NE.LABS 里找不到' }); return { rows, answer: null, errs: pg.errs }; }
  NE.UI.loadLab(id); try { NE.UI.closeModal && NE.UI.closeModal(); } catch (x) {}
  adv();
  (e.pre || []).forEach((c) => run('套用前', c));
  let answer = null;
  if (NEX && NEX.hasAnswer && NEX.hasAnswer(id)) {
    answer = NEX.applyAnswer(id);
    rows.push({ lab: id, labName: lab.name, phase: '套用成品配置', host: (answer.hosts || []).join('、'), cmd: 'NEX.applyAnswer(\'' + id + '\')（= 界面「一键载入成品配置」）', goal: '成品配置逐条执行无 Error', expect: '无报错', actual: answer.ok ? '无报错' : String(answer.msg).split('\n').slice(0, 2).join(' / ').slice(0, 220), pass: !!answer.ok, cause: answer.ok ? '' : '成品配置里有命令在引擎里报错（见实际列）' });
  }
  adv(); adv();
  // 邻居老化 / 收敛：第一批 CRC-15 发现只有 display ospf peer 才触发重算，这里对每台路由器执行一次，等同用户先看一眼邻居
  NE.Net.devices.forEach((d) => { if (d.type === 'router' || d.type === 'switch') { try { NE.execute(d, 'display ospf peer'); } catch (x) {} } });
  (e.post || []).forEach((c) => run('套用后', c));
  w.close();
  return { rows, answer, errs: pg.errs };
}

(async () => {
  const first = await load(); const NE = first.w.NE;
  const all = NE.LABS.map((l) => ({ id: l.id, name: l.name, group: l.group, goals: (l.goals || []).length, hasAnswer: !!(first.w.NEX && first.w.NEX.hasAnswer && first.w.NEX.hasAnswer(l.id)) }));
  first.w.close();
  const ids = (only || all.map((l) => l.id));
  const runs = [];
  for (let k = 0; k < repeat; k++) {
    const rows = []; const errs = [];
    for (const id of ids) { const r = await verifyLab(id); rows.push(...r.rows); errs.push(...r.errs); }
    runs.push({ rows, errs });
  }
  const rows = runs[0].rows;
  const sig = (r) => r.rows.map((x) => x.lab + x.phase + x.cmd + (x.pass ? 1 : 0)).join('|');
  const stable = runs.every((r) => sig(r) === sig(runs[0]));
  // 覆盖率
  const cov = all.map((l) => {
    const e = EXPECT[l.id]; const rs = rows.filter((r) => r.lab === l.id && r.phase !== '套用成品配置');
    return { id: l.id, name: l.name, goals: l.goals, hasAnswer: l.hasAnswer, inExpect: !!e, checks: rs.length, pass: rs.filter((r) => r.pass).length, fail: rs.filter((r) => !r.pass).length, skip: (e && e.skip) || (e ? [] : ['预期表里没有这个实验']) };
  });
  const checked = cov.filter((c) => c.checks > 0);
  const S = { labs: all.length, labsChecked: checked.length, labsNoAnswer: all.filter((l) => !l.hasAnswer).map((l) => l.id), checks: rows.length, pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, labsAllPass: checked.filter((c) => c.fail === 0 && !rows.some((r) => r.lab === c.id && !r.pass)).length };
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 实验预期答案核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, '- 方法：每个实验新开页面 → 载入 → 套用前检查 → 一键载入成品配置 → 推进时钟、重算、每台路由器 / 交换机 display ospf peer 一次 → 套用后检查',
    `- 覆盖：实验共 ${S.labs} 个，核对 ${S.labsChecked} 个；检查 ${S.checks} 条（含每个实验「套用成品配置无报错」一条），通过 ${S.pass}，失败 ${S.fail}；全部通过的实验 ${S.labsAllPass} 个`,
    `- 没有成品配置的实验：${S.labsNoAnswer.join('、') || '无'}`, `- 重复运行：${repeat} 次，${stable ? '结果一致' : '结果不一致'}`, '',
    '## 逐条结果', '', '| 实验 | 阶段 | 设备 | 命令 / 输入 | 目标原文 | 预期 | 实际 | 结果 | 可能原因 |', '|---|---|---|---|---|---|---|---|---|']
    .concat(rows.map((r) => `| ${cell(r.lab)} ${cell(r.labName)} | ${r.phase} | ${cell(r.host)} | ${cell(r.cmd)} | ${cell(r.goal)} | ${cell(r.expect)} | ${cell(r.actual)} | ${r.pass ? '通过' : '失败'} | ${cell(r.cause)} |`))
    .concat(['', '## 覆盖率（逐实验）', '', '| 实验 | 目标条数 | 有成品配置 | 检查条数 | 通过 | 失败 | 未核对部分及原因 |', '|---|---|---|---|---|---|---|'])
    .concat(cov.map((c) => `| ${c.id} ${cell(c.name)} | ${c.goals} | ${c.hasAnswer ? '有' : '无'} | ${c.checks} | ${c.pass} | ${c.fail} | ${cell(c.skip.join('；'))} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, summary: S, stable, coverage: cov, rows, pageErrors: [...new Set(runs[0].errs)].slice(0, 10) }, null, 1));
  console.log(`实验核对：实验 ${S.labs} 个，核对 ${S.labsChecked}；检查 ${S.checks} 条，通过 ${S.pass}，失败 ${S.fail}；全过实验 ${S.labsAllPass}；重复 ${repeat} 次${stable ? '一致' : '不一致'}；报告 ${path.join(outDir, name)}.md`);
  rows.filter((r) => !r.pass).forEach((r) => console.log(`  ✘ ${r.lab} ${r.phase} ${r.host} ${r.cmd} —— 预期 ${r.expect}；实际 ${r.actual}；${r.cause}`));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
