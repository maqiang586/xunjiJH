/* NEX_PRETEST · crc 对照测试（小哈 2026-12-29，集成前对照测试第一批）· Copyright (c) 2026 MQ
 * 用法：node crc/crc_compare.js <网络设备模拟器.html> [--out out] [--repeat 3] [--name crc_report]
 *   需要 jsdom（NODE_PATH 指到含 jsdom 的 node_modules，或在仓库根 npm i jsdom）。
 * 基线：main 82c68a8 的 R19 约定（engine/core/03_net.js：'crc' 只是错包、不断链，物理仍 up；cableBroken('crc') = false；
 *       test/r19_fault.js / r19_fault_ui.js：crc 时 ping 通、连线不标红）。诊断（NEX_DIAG）与体检的预期按「与引擎一致」写。
 * 只读：只在内存里的页面上搭拓扑、设故障、跑命令，不改任何文件。可重复运行（--repeat N，每次新开页面，比较 N 次结果是否一致）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const REP = require('../lib/report.js');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, '..', 'out')));
const repeat = Math.max(1, parseInt(opt('repeat', '1'), 10) || 1);
const name = opt('name', 'crc_report');
const BASE = '82c68a8 R19（03_net.js：crc 不断链）';

/** 已知差异登记：编号 → 归因（失败且在这里登记 = 已知差异，不算新回归） */
const KNOWN = {
  'CRC-09': 'nex_diag/diag/common.js 的 cableFault() 把任何非空 fault 都当故障，linkState / memberRaw 据此给 LINK_FAULT（common.js 约 207、240 行），没有像引擎 cableBroken() 那样排除 crc；属 NEX_DIAG 包与引擎 R19 约定不一致（主体待办第 6 项）',
  'CRC-10': '同 CRC-09：排错模式按 LINK_FAULT 给出「链路故障」结论',
  'CRC-11': '同 CRC-09：数据包动画（packetanim，内部走 forward.trace）在 crc 线上丢包',
  'CRC-15': '本批新发现，与 crc 无关，基线 82c68a8 同样存在（推断/未验证根因）：R19 注释写「路由、OSPF、STP 在下一次显示或 ping 时按断链重算」，实测只有在 R1 上执行 display ospf peer（打出 KillNbr 邻居老化日志）后路由才按断链重算；推进时钟、display ip routing-table、R1 自己 ping 都不触发，PC 发起的 ping 也不触发，所以一直走旧路由。CRC-16 / 17 佐证。交 H 判断：邻居老化是否应随时钟推进或任何转发自动发生',
  'CRC-16': '同 CRC-15：display ip routing-table 不触发 OSPF 邻居老化与重算'
};

function loadPage(file) {
  return new Promise((resolve, reject) => {
    const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
    let dom;
    // jsdom 没有 matchMedia（浏览器有）：补一个只读桩，避免环境差异报错混进结果
    const beforeParse = (win) => { if (!win.matchMedia) win.matchMedia = (q) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }); };
    try { dom = new JSDOM(fs.readFileSync(file, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse }); } catch (e) { return reject(e); }
    setTimeout(() => resolve({ w: dom.window, errs, close: () => dom.window.close() }), 1500);
  });
}

function build(w) {
  const NE = w.NE; const X = (d, c) => (NE.execute(d, c).lines || []).join('\n'); const XS = (d, l) => l.map((c) => X(d, c)).join('\n');
  if (NE.UI.closeModal) NE.UI.closeModal();
  NE.UI.clearAll();
  // 三角：R1—R2 直连（被测线），R1—R3—R2 备份；PC1 挂 R1，PC2 挂 R2；OSPF 全宣告
  const r1 = NE.Net.addDevice('AR6121', 0, 0), r2 = NE.Net.addDevice('AR6121', 400, 0), r3 = NE.Net.addDevice('AR6121', 200, 300);
  const pc1 = NE.Net.addDevice('PC', -200, 0), pc2 = NE.Net.addDevice('PC', 600, 0);
  r1.hostname = 'R1'; r2.hostname = 'R2'; r3.hostname = 'R3'; pc1.hostname = 'PC1'; pc2.hostname = 'PC2';
  const P = (d, n) => d.ports.find((p) => p.name === n);
  const c12 = NE.Net.addCable(r1, P(r1, 'GigabitEthernet0/0/0'), r2, P(r2, 'GigabitEthernet0/0/0')).cable;
  NE.Net.addCable(r1, P(r1, 'GigabitEthernet0/0/1'), r3, P(r3, 'GigabitEthernet0/0/0'));
  NE.Net.addCable(r3, P(r3, 'GigabitEthernet0/0/1'), r2, P(r2, 'GigabitEthernet0/0/1'));
  NE.Net.addCable(r1, P(r1, 'GigabitEthernet0/0/2'), pc1, pc1.ports[0]);
  NE.Net.addCable(r2, P(r2, 'GigabitEthernet0/0/2'), pc2, pc2.ports[0]);
  Object.assign(pc1.ports[0], { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' });
  Object.assign(pc2.ports[0], { ip: '192.168.2.10', mask: '255.255.255.0', gateway: '192.168.2.1' });
  const ip = (n, a, m) => ['interface ' + n, 'ip address ' + a + ' ' + (m || 24), 'quit'];
  XS(r1, ['system-view'].concat(ip('GigabitEthernet0/0/0', '10.0.12.1'), ip('GigabitEthernet0/0/1', '10.0.13.1'), ip('GigabitEthernet0/0/2', '192.168.1.1'), ip('LoopBack0', '1.1.1.1', 32),
    ['ospf 1 router-id 1.1.1.1', 'area 0', 'network 10.0.12.0 0.0.0.255', 'network 10.0.13.0 0.0.0.255', 'network 192.168.1.0 0.0.0.255', 'network 1.1.1.1 0.0.0.0', 'return']));
  XS(r2, ['system-view'].concat(ip('GigabitEthernet0/0/0', '10.0.12.2'), ip('GigabitEthernet0/0/1', '10.0.23.2'), ip('GigabitEthernet0/0/2', '192.168.2.1'), ip('LoopBack0', '2.2.2.2', 32),
    ['ospf 1 router-id 2.2.2.2', 'area 0', 'network 10.0.12.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255', 'network 192.168.2.0 0.0.0.255', 'network 2.2.2.2 0.0.0.0', 'return']));
  XS(r3, ['system-view'].concat(ip('GigabitEthernet0/0/0', '10.0.13.3'), ip('GigabitEthernet0/0/1', '10.0.23.3'),
    ['ospf 1 router-id 3.3.3.3', 'area 0', 'network 10.0.13.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255', 'return']));
  if (w.NEX_CLOCK && w.NEX_CLOCK.advance) w.NEX_CLOCK.advance(60);
  if (NE.UI.render) NE.UI.render();
  return { NE, X, r1, r2, r3, pc1, pc2, c12 };
}

const okPing = (t) => /bytes from|Reply from|!!!!/.test(t) && !/(Request time out[\s\S]*){5}/.test(t);

async function once(file) {
  const pg = await loadPage(file); const w = pg.w; const rows = [];
  const add = (r) => { r.part = 'crc'; r.baseline = r.baseline || BASE; if (!r.pass && KNOWN[r.id]) { r.known = true; r.cause = KNOWN[r.id]; } rows.push(r); };
  if (!w.NE || !w.NE.Net || !w.NE.Net.setCableFault) {
    add({ id: 'CRC-00', title: '页面含 R19 连线故障接口', input: 'NE.Net.setCableFault', expect: '存在', actual: '不存在', pass: false, diff: '被测页面早于 R19 或未完成加载' });
    pg.close(); return { rows, errs: pg.errs };
  }
  const T = build(w); const { NE, X, r1, r2, pc1, c12 } = T; const D = w.NEX_DIAG;
  const ifst = (d, n) => (X(d, 'display interface ' + n).split('\n').find((l) => /current state/.test(l)) || '').trim();
  const rt = (d, pfx) => (X(d, 'display ip routing-table').split('\n').find((l) => l.trim().indexOf(pfx) === 0) || '').trim();
  const nbr = (d, rid) => new RegExp(rid.replace(/\./g, '\\.') + '[\\s\\S]{0,200}Full').test(X(d, 'display ospf peer'));
  const topo = () => ({ devices: NE.Net.devices, cables: NE.Net.cables });
  const diag = () => (D && D.troubleshoot ? D.troubleshoot.diagnose(topo(), { src: 'PC1', dst: 'PC2' }, { aclDefault: 'deny' }) : null);
  const wireFault = () => { const g = w.document.querySelector('#wires .wire-g[data-cable="' + c12.id + '"]'); return g ? g.classList.contains('fault') : null; };
  const pre = 'R1—R2 直连 + R1—R3—R2 备份，OSPF 全宣告；PC1(192.168.1.10)—R1，PC2(192.168.2.10)—R2；推进 60 s 让邻居 Full';

  // 故障前（基准）
  const before = { ping: okPing(X(r1, 'ping 10.0.12.2')), nbr: nbr(r1, '2.2.2.2'), rt: rt(r1, '2.2.2.2/32'), e2e: okPing(X(pc1, 'ping 192.168.2.10')), diag: diag() };
  add({ id: 'CRC-00', title: '故障前基准：直连通、邻居 Full、端到端通、诊断可达', pre, input: '不设故障', expect: '四项都成立', actual: JSON.stringify({ ping: before.ping, nbr: before.nbr, e2e: before.e2e, diag: before.diag ? before.diag.reachable : '无 NEX_DIAG' }), pass: before.ping && before.nbr && before.e2e && (!before.diag || before.diag.reachable) });

  // 设 crc
  NE.Net.setCableFault(c12.id, 'crc'); if (NE.UI.render) NE.UI.render();
  const inp = "NE.Net.setCableFault(R1—R2 直连, 'crc')（等同连线右键「模拟大量 CRC 错包」）";
  add({ id: 'CRC-01', title: 'cableFault 识别 crc', pre, input: inp, expect: "NE.Net.cableFault(c) = 'crc'", actual: String(NE.Net.cableFault(c12)), pass: NE.Net.cableFault(c12) === 'crc' });
  add({ id: 'CRC-02', title: 'crc 不算物理断链', pre, input: inp, expect: 'NE.Net.cableBroken(c) = false', actual: String(NE.Net.cableBroken(c12)), pass: NE.Net.cableBroken(c12) === false });
  const s1 = ifst(r1, 'GigabitEthernet0/0/0'), s2 = ifst(r2, 'GigabitEthernet0/0/0');
  add({ id: 'CRC-03', title: '两端接口仍 UP', pre, input: inp + '；两端 display interface GigabitEthernet0/0/0', expect: 'current state : UP', actual: s1 + ' / ' + s2, pass: /current state : UP/.test(s1) && /current state : UP/.test(s2) });
  const p12 = okPing(X(r1, 'ping 10.0.12.2'));
  add({ id: 'CRC-04', title: '直连 ping 仍通（错包不丢包）', pre, input: inp + '；R1 ping 10.0.12.2', expect: '通', actual: p12 ? '通' : '不通', pass: p12 });
  const n2 = nbr(r1, '2.2.2.2');
  add({ id: 'CRC-05', title: 'OSPF 邻居保持 Full', pre, input: inp + '；R1 display ospf peer', expect: '2.2.2.2 Full', actual: n2 ? 'Full' : '非 Full', pass: n2 });
  const rt2 = rt(r1, '2.2.2.2/32');
  add({ id: 'CRC-06', title: '选路不变（仍走直连 10.0.12.2）', pre, input: inp + '；R1 display ip routing-table 2.2.2.2/32', expect: '下一跳 10.0.12.2（与故障前相同）', actual: rt2 || '(无路由)', pass: / 10\.0\.12\.2 /.test(rt2 + ' ') && rt2 === before.rt });
  const e2e = okPing(X(pc1, 'ping 192.168.2.10'));
  add({ id: 'CRC-07', title: '端到端 PC1 → PC2 通', pre, input: inp + '；PC1 ping 192.168.2.10', expect: '通', actual: e2e ? '通' : '不通', pass: e2e });
  const wf = wireFault();
  add({ id: 'CRC-08', title: '画布连线不标红（不加 fault 样式、无 ⚡）', pre, input: inp + '；看 #wires 里这条线', expect: '无 .fault', actual: wf === null ? '(找不到连线元素)' : wf ? '有 .fault' : '无 .fault', pass: wf === false });
  const dg = diag();
  const dcode = dg && dg.findings && dg.findings[0] ? (dg.findings[0].code || dg.findings[0].title) : '';
  add({ id: 'CRC-09', title: '诊断包 troubleshoot.diagnose 判可达（与引擎一致）', pre, input: inp + "；NEX_DIAG.troubleshoot.diagnose(拓扑, {src:'PC1', dst:'PC2'}, {aclDefault:'deny'})", expect: 'reachable = true（crc 只告警不判断链）', actual: dg ? ('reachable = ' + dg.reachable + (dcode ? '，首条结论 ' + dcode : '')) : '无 NEX_DIAG', pass: !!dg && dg.reachable === true, diff: dg && !dg.reachable ? '引擎 ping 通，诊断却判不可达（结论与实际不符）' : '' });
  let tsText = '';
  try { const all = D && D.troubleshoot && D.troubleshoot.diagnoseAll ? D.troubleshoot.diagnoseAll(topo(), { aclDefault: 'deny' }) : null; tsText = all ? JSON.stringify(all).slice(0, 4000) : ''; } catch (e) { tsText = 'ERR ' + e.message; }
  const tsFault = /LINK_FAULT/.test(tsText);
  add({ id: 'CRC-10', title: '排错模式（diagnoseAll）不出 LINK_FAULT', pre, input: inp + '；NEX_DIAG.troubleshoot.diagnoseAll', expect: '无 LINK_FAULT（crc 不是断链）', actual: tsText ? (tsFault ? '出现 LINK_FAULT' : '无 LINK_FAULT') : '无结果', pass: !!tsText && !tsFault, diff: tsFault ? '排错模式把 crc 报成链路故障' : '' });
  let tr = null;
  try { const idx = D.common && D.common.indexTopology ? D.common.indexTopology(topo()) : null; const src = idx && idx.findDevice ? idx.findDevice('PC1') : null; if (idx && src && D.forward && D.forward.trace) tr = D.forward.trace(idx, src, '192.168.2.10', { aclDefault: 'deny' }); } catch (e) { tr = { err: e.message }; }
  const trDrop = tr && (tr.drop || (tr.result && tr.result.drop));
  add({ id: 'CRC-11', title: '转发追踪（数据包动画用）不在 crc 线上丢包', pre, input: inp + "；NEX_DIAG.forward.trace(index, 'PC1', '192.168.2.10')", expect: '无 drop', actual: tr ? (tr.err ? '异常 ' + tr.err : trDrop ? 'drop ' + (trDrop.code || JSON.stringify(trDrop).slice(0, 80)) : '无 drop') : '(包未导出 indexTopology / findDevice，无法追踪 → 记失败)', pass: !!tr && !tr.err && !trDrop, diff: trDrop ? '动画会显示报文在 R1—R2 丢弃' : '' });
  let cc = null; try { cc = D.cfgcheck.check(topo(), {}); } catch (e) { cc = { err: e.message }; }
  const issues = (cc && (cc.issues || cc.findings)) || [];
  const errHigh = issues.filter((i) => i.code === 'IF_ERRORS_HIGH');
  add({ id: 'CRC-12', title: '配置体检提示错包偏多（warn）', pre, input: inp + '；NEX_DIAG.cfgcheck.check(拓扑)', expect: '至少 1 条 IF_ERRORS_HIGH，级别 warn', actual: cc && cc.err ? '异常 ' + cc.err : errHigh.length + ' 条 IF_ERRORS_HIGH' + (errHigh[0] ? '（' + errHigh[0].severity + '，' + (errHigh[0].port || errHigh[0].portName || '') + '）' : ''), pass: errHigh.length >= 1 && errHigh.every((i) => i.severity === 'warn') });
  // 恢复
  NE.Net.setCableFault(c12.id, 'none'); if (NE.UI.render) NE.UI.render();
  const rec = { f: NE.Net.cableFault(c12), ping: okPing(X(r1, 'ping 10.0.12.2')), e2e: okPing(X(pc1, 'ping 192.168.2.10')), diag: diag() };
  add({ id: 'CRC-13', title: '恢复后回到基准', pre: pre + '；已设 crc', input: "NE.Net.setCableFault(同一条线, 'none')", expect: 'cableFault = null，直连与端到端通，诊断可达', actual: JSON.stringify({ fault: rec.f, ping: rec.ping, e2e: rec.e2e, diag: rec.diag ? rec.diag.reachable : null }), pass: rec.f === null && rec.ping && rec.e2e && (!rec.diag || rec.diag.reachable) });
  // 对照：cut 必须断链（说明 crc 的「不断链」不是因为故障接口失效）
  NE.Net.setCableFault(c12.id, 'cut'); if (NE.UI.render) NE.UI.render();
  if (w.NEX_CLOCK && w.NEX_CLOCK.advance) w.NEX_CLOCK.advance(60); // 让 OSPF 按断链收敛（dead 40 s）
  const cut = { broken: NE.Net.cableBroken(c12), ping: okPing(X(r1, 'ping 10.0.12.2')), wf: wireFault() };
  add({ id: 'CRC-14', title: '对照组：cut 断链（直连不通、线标红）', pre, input: "NE.Net.setCableFault(同一条线, 'cut')，推进 60 s", expect: 'cableBroken = true；R1 ping 10.0.12.2 不通；连线有 .fault', actual: JSON.stringify(cut), pass: cut.broken === true && !cut.ping && cut.wf === true });
  const pcFirst = okPing(X(pc1, 'ping 192.168.2.10'));
  add({ id: 'CRC-15', title: '对照组：cut 后 PC1 直接 ping PC2，经 R3 绕行', pre: pre + '；已 cut 并推进 60 s，期间没在路由器上执行任何命令', input: 'PC1 ping 192.168.2.10', expect: '通（OSPF 已按断链收敛，走 R1—R3—R2）', actual: pcFirst ? '通' : '不通（失败原因：R1 仍按旧路由走 10.0.12.2）', pass: pcFirst, diff: pcFirst ? '' : 'PC 发起的 ping 用了断链前的路由' });
  X(r1, 'display ip routing-table');
  const pcAfterRt = okPing(X(pc1, 'ping 192.168.2.10'));
  add({ id: 'CRC-16', title: '对照组：R1 上 display ip routing-table 后，PC1 再 ping PC2', pre: pre + '；已 cut 并推进 60 s', input: 'R1 display ip routing-table；PC1 ping 192.168.2.10', expect: '通', actual: pcAfterRt ? '通' : '不通（路由表仍显示经 10.0.12.2）', pass: pcAfterRt });
  X(r1, 'display ospf peer');
  const pcAfterPeer = okPing(X(pc1, 'ping 192.168.2.10'));
  add({ id: 'CRC-17', title: '对照组：R1 上 display ospf peer 后，PC1 再 ping PC2', pre: pre + '；已 cut 并推进 60 s', input: 'R1 display ospf peer（此时打出 KillNbr 日志）；PC1 ping 192.168.2.10', expect: '通', actual: pcAfterPeer ? '通' : '不通', pass: pcAfterPeer });
  NE.Net.setCableFault(c12.id, 'none');
  const errs = pg.errs.slice(); pg.close();
  return { rows, errs };
}

(async () => {
  const runs = [];
  for (let i = 0; i < repeat; i++) runs.push(await once(target));
  const sig = (r) => r.rows.map((x) => x.id + ':' + (x.pass ? 1 : 0)).join(',');
  const stable = runs.every((r) => sig(r) === sig(runs[0]));
  const rows = runs[0].rows;
  if (!stable) rows.push({ id: 'CRC-RPT', part: 'crc', title: '重复运行结果一致', baseline: '同一页面多次运行', input: '--repeat ' + repeat, expect: '每次通过 / 失败相同', actual: runs.map(sig).join(' ‖ '), pass: false, diff: '结果不稳定' });
  if (runs[0].errs.length) rows.push({ id: 'CRC-ERR', part: 'crc', title: '页面无脚本报错', baseline: BASE, input: '加载与运行过程', expect: '无 jsdomError', actual: runs[0].errs.slice(0, 3).join(' ； '), pass: false });
  const meta = { time: new Date().toISOString(), target, baseline: BASE, repeat, stable };
  const r = REP.write(outDir, name, 'crc 对照测试', meta, rows, { runs: runs.map(sig) });
  const s = r.summary;
  console.log(`crc 对照：共 ${s.total} 项，通过 ${s.pass}，失败 ${s.fail}（已知差异 ${s.knownFail}，新失败 ${s.newFail}）；重复 ${repeat} 次${stable ? '一致' : '不一致'}；报告 ${path.join(outDir, name)}.md`);
  rows.filter((x) => !x.pass).forEach((x) => console.log(`  ✘ ${x.id} ${x.title} —— 实际：${x.actual}${x.known ? '（已知差异）' : ''}`));
  process.exit(s.newFail ? 1 : 0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
