/* R2 真机对齐：华为 / H3C 二层协议行为（Trunk 缺省放行 VLAN 1、STP 缺省 MSTP、display stp brief、边缘口与 BPDU 保护） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const ok = require('./ping_ok');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
const w = dom.window;
setTimeout(() => {
  const NE = w.NE, N = NE.Net, D = w.NEX_DIAG, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).map(String);
  const run = (d, list) => list.forEach((c) => X(d, c));
  const P = (d, n) => d.ports.find((p) => p.name === n);
  // 两台华为交换机 trunk 互联，各接一台 PC
  NE.UI.clearAll();
  const s1 = N.addDevice('S5700', 0, 0), s2 = N.addDevice('S5700', 300, 0), a = N.addDevice('PC', 0, 200), b = N.addDevice('PC', 300, 200);
  N.addCable(s1, P(s1, 'GigabitEthernet0/0/24'), s2, P(s2, 'GigabitEthernet0/0/24'));
  N.addCable(s1, P(s1, 'GigabitEthernet0/0/1'), a, a.ports[0]); N.addCable(s2, P(s2, 'GigabitEthernet0/0/1'), b, b.ports[0]);
  Object.assign(a.ports[0], { ip: '192.168.1.10', mask: 24 }); Object.assign(b.ports[0], { ip: '192.168.1.20', mask: 24 });
  s1.hostname = 'SW1'; s2.hostname = 'SW2'; a.hostname = 'PC1'; b.hostname = 'PC2';
  for (const s of [s1, s2]) run(s, ['system-view', 'interface GigabitEthernet0/0/24', 'port link-type trunk', 'return']);
  NE.recomputeStp && NE.recomputeStp();
  R['trunk 缺省只放行 VLAN 1：display port vlan 列表为 1'] = /GigabitEthernet0\/0\/24\s+trunk\s+1\s+1\s*$/m.test(X(s1, 'display port vlan').join('\n'));
  R['VLAN 1 的 PC 跨 trunk 能通'] = ok(X(a, 'ping 192.168.1.20'));
  for (const s of [s1, s2]) run(s, ['system-view', 'vlan batch 10 20', 'interface GigabitEthernet0/0/1', 'port link-type access', 'port default vlan 10', 'return']);
  R['VLAN 10 未放行时不通'] = !ok(X(a, 'ping 192.168.1.20'));
  for (const s of [s1, s2]) run(s, ['system-view', 'interface GigabitEthernet0/0/24', 'port trunk allow-pass vlan 10', 'port trunk allow-pass vlan 20', 'return']);
  R['allow-pass 是追加：列表 1 10 20'] = /GigabitEthernet0\/0\/24\s+trunk\s+1\s+1 10 20\s*$/m.test(X(s1, 'display port vlan').join('\n'));
  R['放行后 VLAN 10 能通'] = ok(X(a, 'ping 192.168.1.20'));
  let cfg = NE.runningConfig(s1).join('\n');
  R['导出不写缺省的 VLAN 1'] = cfg.includes(' port trunk allow-pass vlan 10 20') && !/allow-pass vlan 1\b(?! *0)/.test(cfg.replace('allow-pass vlan 10 20', ''));
  run(s1, ['system-view', 'interface GigabitEthernet0/0/24', 'undo port trunk allow-pass vlan 1', 'return']);
  cfg = NE.runningConfig(s1).join('\n');
  R['undo VLAN 1 后导出 undo port trunk allow-pass vlan 1'] = /port link-type trunk\n undo port trunk allow-pass vlan 1\n port trunk allow-pass vlan 10 20/.test(cfg);
  run(s1, ['system-view', 'interface GigabitEthernet0/0/24', 'undo port trunk allow-pass vlan 20', 'return']);
  R['undo 只删列出的 VLAN'] = /GigabitEthernet0\/0\/24\s+trunk\s+1\s+10\s*$/m.test(X(s1, 'display port vlan').join('\n'));
  // H3C 写法
  const h = N.addDevice('S5130', 600, 0); h.hostname = 'SW3';
  run(h, ['system-view', 'vlan 10', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type trunk', 'port trunk permit vlan 10', 'return']);
  R['H3C 配置 port trunk permit vlan 1 10'] = X(h, 'display current-configuration').join('\n').includes(' port trunk permit vlan 1 10');
  run(h, ['system-view', 'interface GigabitEthernet1/0/2', 'undo port trunk permit vlan 1', 'return']);
  const hc = X(h, 'display current-configuration').join('\n');
  R['H3C 去掉 VLAN 1 后 undo port trunk permit vlan 1'] = hc.includes(' undo port trunk permit vlan 1') && hc.includes(' port trunk permit vlan 10');
  // 导出 → 导入 → 再导出
  const t1 = NE.Import.buildText({ time: 'T' }); NE.UI.clearAll(); const ri = NE.Import.applyConfigText(t1, {});
  const t2 = NE.Import.buildText({ time: 'T' }); R['导出→导入→再导出一致'] = t2 === t1 && !(ri.results || []).some((x) => x.failed.length);
  if (t2 !== t1) { const A = t1.split('\n'), B = t2.split('\n'); A.forEach((l, i) => { if (l !== B[i]) console.log('DIFF', i, JSON.stringify(l), JSON.stringify(B[i])); }); console.log(JSON.stringify((ri.results || []).map((x) => x.failed))); }
  // STP 缺省 MSTP
  NE.UI.clearAll(); const t = N.addDevice('S5700', 0, 0);
  R['STP 缺省模式 MSTP，导出不写 stp mode'] = /\[Mode MSTP\]/.test(X(t, 'display stp').join('\n')) && !/stp mode/.test(NE.runningConfig(t).join('\n'));
  run(t, ['system-view', 'stp mode rstp', 'return']);
  R['stp mode rstp 后导出 stp mode rstp'] = NE.runningConfig(t).includes('stp mode rstp') && /\[Mode RSTP\]/.test(X(t, 'display stp').join('\n'));
  // 三角环：根桥 / 阻塞口与三模块 stpView 一致；display stp brief 真机格式
  NE.UI.clearAll();
  const sw = [N.addDevice('S5700', 0, 0), N.addDevice('S5700', 300, 0), N.addDevice('S5700', 150, 250)];
  const link = (x, px, y, py) => N.addCable(x, P(x, px), y, P(y, py));
  link(sw[0], 'GigabitEthernet0/0/1', sw[1], 'GigabitEthernet0/0/1'); link(sw[1], 'GigabitEthernet0/0/2', sw[2], 'GigabitEthernet0/0/2'); link(sw[2], 'GigabitEthernet0/0/3', sw[0], 'GigabitEthernet0/0/3');
  run(sw[0], ['system-view', 'stp priority 4096', 'return']);
  const br = X(sw[1], 'display stp brief');
  R['display stp brief 表头与行格式'] = /^ MSTID  Port\s+Role  STP State\s+Protection$/.test(br[0]) && br.slice(1).filter((l) => /^   0    GigabitEthernet0\/0\/\d\s+(ROOT|DESI|ALTE)\s+(FORWARDING|DISCARDING)\s+NONE$/.test(l)).length >= 2;
  const topo = { devices: N.devices, cables: N.cables };
  const sv = D.troubleshoot.stpView(topo, { vlan: 1 }).vlans[0];
  const engRoot = sw.find((d) => d.stpState && d.stpState.isRoot);
  const engBlocked = []; sw.forEach((d) => d.ports.forEach((p) => { if (d.stpState.portRole[p.id] === 'alternate') engBlocked.push(d.id + '/' + p.name); }));
  const pkgBlocked = (sv.ports || []).filter((x) => x.role === 'alternate').map((x) => x.deviceId + '/' + x.portName);
  R['根桥与三模块 stpView 一致'] = !!engRoot && sv.roots.some((r) => r.deviceId === engRoot.id) && engRoot === sw[0];
  R['阻塞口与三模块 stpView 一致'] = engBlocked.length === 1 && JSON.stringify(engBlocked.sort()) === JSON.stringify(pkgBlocked.sort());
  if (!R['阻塞口与三模块 stpView 一致']) console.log('engine', engBlocked, 'pkg', pkgBlocked);
  // 边缘口 + BPDU 保护：边缘口接的是交换机 → error-down，不转发；接 PC 不受影响
  NE.UI.clearAll();
  const e1 = N.addDevice('S5700', 0, 0), e2 = N.addDevice('S5700', 300, 0), pa = N.addDevice('PC', 0, 200), pb = N.addDevice('PC', 300, 200);
  N.addCable(e1, P(e1, 'GigabitEthernet0/0/24'), e2, P(e2, 'GigabitEthernet0/0/24'));
  N.addCable(e1, P(e1, 'GigabitEthernet0/0/1'), pa, pa.ports[0]); N.addCable(e2, P(e2, 'GigabitEthernet0/0/1'), pb, pb.ports[0]);
  Object.assign(pa.ports[0], { ip: '10.1.1.1', mask: 24 }); Object.assign(pb.ports[0], { ip: '10.1.1.2', mask: 24 });
  run(e1, ['system-view', 'stp bpdu-protection', 'interface GigabitEthernet0/0/1', 'stp edged-port enable', 'return']);
  NE.recomputeStp && NE.recomputeStp();
  R['接 PC 的边缘口不受 BPDU 保护影响'] = ok(X(pa, 'ping 10.1.1.2'));
  run(e1, ['system-view', 'interface GigabitEthernet0/0/24', 'stp edged-port enable', 'return']); NE.recomputeStp && NE.recomputeStp();
  R['边缘口收到 BPDU 被 error-down，不再转发'] = P(e1, 'GigabitEthernet0/0/24').errDown === true && !ok(X(pa, 'ping 10.1.1.2'));
  R['BPDU 保护日志按 VRP 原文'] = (e1.logs || []).some((l) => /MSTP\/4\/BPDU_PROTECTION: This edged-port GigabitEthernet0\/0\/24 that enabled BPDU-Protection will be shutdown, because it received BPDU packet!/.test(l.t));
  R['配置未被改动（errDown 只是运行态）'] = !P(e1, 'GigabitEthernet0/0/24').shutdown && !/GigabitEthernet0\/0\/24\n shutdown/.test(NE.runningConfig(e1).join('\n'));
  console.log(JSON.stringify(R, null, 1)); const n = Object.values(R).filter(Boolean).length;
  console.log(`R2 二层协议真机对齐：${n}/${Object.keys(R).length}`); process.exit(n === Object.keys(R).length ? 0 : 1);
}, 1500);
