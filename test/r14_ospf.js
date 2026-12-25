/* R14 OSPF 定时器与邻居协商：Hello/Dead/认证/区域类型/MTU 不一致、DR 选举、Dead 倒计时（虚拟时钟）、中间断线等 Dead 到期才掉邻居；三家显示 */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, CK = w.NEX_CLOCK, R = {};
  const X = (d, c) => { const r = NE.execute(d, c) || {}; return (r.lines || []).concat(r.prompt ? [r.prompt] : []).join('\n'); };
  const XS = (d, l) => l.map((c) => X(d, c)).join('\n');
  const peer = (d) => X(d, 'display ospf peer brief');
  const full = (d) => /\bFull\b/.test(peer(d));
  NE.UI.clearAll(); w.NEX_OSPFT.reset();
  // ---------- 华为：两台 AR 直连 ----------
  const a = NE.Net.addDevice('AR6121', 0, 0), b = NE.Net.addDevice('AR6121', 300, 0);
  NE.Net.addCable(a, a.ports[0], b, b.ports[0]);
  const IF = a.ports[0].name;
  XS(a, ['system-view', 'sysname RA', 'interface ' + IF, 'ip address 10.0.0.1 24', 'quit', 'ospf 1 router-id 1.1.1.1', 'area 0', 'network 10.0.0.0 0.0.0.255', 'quit', 'quit']);
  XS(b, ['system-view', 'sysname RB', 'interface ' + IF, 'ip address 10.0.0.2 24', 'quit', 'ospf 1 router-id 2.2.2.2', 'area 0', 'network 10.0.0.0 0.0.0.255', 'quit', 'quit']);
  R['华为 缺省参数两端一致 → Full'] = full(a) && full(b);
  XS(a, ['interface ' + IF, 'ospf timer hello 5', 'quit']);
  R['华为 改 hello 后旧邻居在 Dead 到期前仍保留（真机同样）'] = full(a);
  const DEAD = () => { CK.advance(41); NE.recomputeOspf(); };
  DEAD();
  let o = peer(a);
  R['华为 Hello 间隔不一致 → 无邻居'] = !/\bFull\b/.test(o);
  R['华为 无邻居时说明原因（Hello 5 / 10）'] = /Hello 间隔不一致（本端 5 秒，对端 10 秒）/.test(o);
  XS(b, ['interface ' + IF, 'ospf timer hello 5', 'quit']);
  R['华为 两端都改 hello 5（dead 随之 20）→ Full'] = full(a);
  XS(a, ['interface ' + IF, 'ospf timer dead 30', 'quit']); DEAD();
  R['华为 Dead 间隔不一致 → 无邻居'] = !full(a) && /Dead 间隔不一致/.test(peer(a));
  XS(a, ['interface ' + IF, 'undo ospf timer dead', 'ospf timer dead 20', 'quit']);
  R['华为 Dead 改回一致 → Full'] = full(a);
  XS(a, ['interface ' + IF, 'ospf authentication-mode md5 1 cipher Hark123', 'quit']); DEAD();
  R['华为 一端配 MD5 认证 → 无邻居（认证不一致）'] = !full(a) && /认证不一致/.test(peer(a));
  XS(b, ['interface ' + IF, 'ospf authentication-mode md5 1 cipher Hark999', 'quit']); DEAD();
  R['华为 两端 MD5 密钥不同 → 无邻居'] = !full(a);
  XS(b, ['interface ' + IF, 'ospf authentication-mode md5 1 cipher Hark123', 'quit']);
  R['华为 两端 MD5 密钥相同 → Full'] = full(a);
  XS(a, ['ospf 1', 'area 0', 'authentication-mode simple plain abc', 'quit', 'quit']);
  R['华为 接口认证优先于区域认证（仍 Full）'] = full(a);
  XS(a, ['interface ' + IF, 'mtu 1400', 'quit']);
  R['华为 MTU 不同但缺省不检查 → 仍 Full'] = full(a);
  XS(a, ['interface ' + IF, 'ospf mtu-enable', 'quit']);
  o = peer(a);
  R['华为 ospf mtu-enable 后 MTU 不同 → ExStart'] = /ExStart/.test(o) && !/\bFull\b/.test(o);
  R['华为 ExStart 时不学 OSPF 路由'] = !a.routes.some((r) => r.proto === 'OSPF');
  XS(a, ['interface ' + IF, 'undo mtu', 'mtu 1500', 'quit']);
  R['华为 MTU 改回 1500 → Full'] = full(a);
  // Dead 倒计时、建立时长
  X(a, 'display ospf peer'); CK.advance(1);
  const d1 = +(/Dead timer due in (\d+)/.exec(X(a, 'display ospf peer')) || [])[1];
  R['华为 Dead timer 在 1..20 秒之间（hello 5 dead 20）'] = d1 >= 1 && d1 <= 20;
  CK.advance(125);
  R['华为 Neighbor is up for 随虚拟时钟增长（≥ 00:02:05）'] = /Neighbor is up for 00:0[2-9]:/.test(X(a, 'display ospf peer'));
  // DR 选举：priority 0 不参选
  XS(a, ['interface ' + IF, 'ospf dr-priority 0', 'quit']);
  o = X(a, 'display ospf peer');
  R['华为 本端 priority 0 → 对端当 DR（DR: 10.0.0.2）'] = /DR: 10\.0\.0\.2/.test(o);
  XS(a, ['interface ' + IF, 'ospf dr-priority 1', 'quit']);
  // 区域类型不一致
  XS(a, ['interface ' + IF, 'undo ospf timer hello', 'undo ospf timer dead', 'quit']); XS(b, ['interface ' + IF, 'undo ospf timer hello', 'undo ospf timer dead', 'quit']);
  // undo 不一定支持：直接置回一致
  XS(a, ['interface ' + IF, 'ospf timer hello 10', 'ospf timer dead 40', 'quit']); XS(b, ['interface ' + IF, 'ospf timer hello 10', 'ospf timer dead 40', 'quit']);
  R['华为 定时器改回 10/40 → Full'] = full(a);
  // ---------- 华为：中间隔交换机，远端断线 → Dead 到期才掉 ----------
  NE.UI.clearAll(); w.NEX_OSPFT.reset();
  const c = NE.Net.addDevice('AR6121', 0, 0), sw = NE.Net.addDevice('S5700', 200, 0), e = NE.Net.addDevice('AR6121', 400, 0);
  NE.Net.addCable(c, c.ports[0], sw, sw.ports[0]); const cab = NE.Net.addCable(e, e.ports[0], sw, sw.ports[1]);
  XS(c, ['system-view', 'interface ' + IF, 'ip address 10.0.1.1 24', 'quit', 'ospf 1 router-id 3.3.3.3', 'area 1', 'network 10.0.1.0 0.0.0.255', 'quit', 'quit']);
  XS(e, ['system-view', 'interface ' + IF, 'ip address 10.0.1.2 24', 'quit', 'ospf 1 router-id 4.4.4.4', 'area 1', 'network 10.0.1.0 0.0.0.255', 'quit', 'quit']);
  R['华为 隔一台交换机 → Full'] = full(c);
  const cid = e.ports[0].cableId; NE.Net.removeCable(cid); NE.recomputeOspf();
  o = peer(c);
  R['华为 交换机另一侧断线：本端接口仍 up，邻居暂留 Full（等 Dead）'] = /\bFull\b/.test(o);
  CK.advance(41); NE.recomputeOspf();
  R['华为 Dead 40 秒过后邻居删除'] = !/\bFull\b/.test(peer(c));
  NE.Net.addCable(e, e.ports[0], sw, sw.ports[1]); NE.recomputeOspf();
  R['华为 线接回 → 重新 Full'] = full(c);
  NE.Net.removeCable(c.ports[0].cableId); NE.recomputeOspf();
  R['华为 本端接口 down → 邻居立即删除'] = !/\bFull\b/.test(peer(c));
  // 区域类型不一致（stub）
  NE.Net.addCable(c, c.ports[0], sw, sw.ports[0]);
  XS(c, ['ospf 1', 'area 1', 'stub', 'quit', 'quit']); CK.advance(41); NE.recomputeOspf();
  R['华为 区域类型不一致（stub / 普通）→ 无邻居'] = !full(c) && /区域类型不一致/.test(peer(c));
  XS(e, ['ospf 1', 'area 1', 'stub', 'quit', 'quit']);
  R['华为 两端都 stub → Full'] = full(c);
  // ---------- H3C ----------
  NE.UI.clearAll(); w.NEX_OSPFT.reset();
  const h1 = NE.Net.addDevice('S5130', 0, 0), h2 = NE.Net.addDevice('S5130', 300, 0);
  NE.Net.addCable(h1, h1.ports[0], h2, h2.ports[0]);
  const P = h1.ports[0].name;
  [[h1, '10.0.2.1', '5.5.5.5'], [h2, '10.0.2.2', '6.6.6.6']].forEach(([d, ip, rid]) => XS(d, ['system-view', 'vlan 10', 'quit', 'interface ' + P, 'port access vlan 10', 'quit', 'interface Vlan-interface 10', 'ip address ' + ip + ' 24', 'quit', 'ospf 1 router-id ' + rid, 'area 0', 'network 10.0.2.0 0.0.0.255', 'quit', 'quit']));
  o = X(h1, 'display ospf peer');
  R['H3C display ospf peer 为 Comware 7 版式（Neighbor Brief Information、Dead-Time 列）'] = /Neighbor Brief Information/.test(o) && /Router ID       Address         Pri Dead-Time  State             Interface/.test(o) && / Area: 0\.0\.0\.0/.test(o);
  R['H3C 邻居行 Full/DR 或 Full/BDR、接口缩写 Vlan10'] = /6\.6\.6\.6\s+10\.0\.2\.2\s+1\s+\d+\s+Full\/(DR|BDR)\s+Vlan10/.test(o);
  XS(h1, ['interface Vlan-interface 10', 'ospf timer hello 20', 'quit']); CK.advance(41); NE.recomputeOspf();
  o = X(h1, 'display ospf peer'); if (process.env.DBG) console.log(o); R['H3C Hello 不一致 → 无邻居'] = !/Full/.test(o);
  // ---------- 思科 ----------
  NE.UI.clearAll(); w.NEX_OSPFT.reset();
  const k1 = NE.Net.addDevice('ISR4331', 0, 0), k2 = NE.Net.addDevice('ISR4331', 300, 0);
  NE.Net.addCable(k1, k1.ports[0], k2, k2.ports[0]);
  const G = k1.ports[0].name;
  [[k1, '10.0.3.1', '7.7.7.7'], [k2, '10.0.3.2', '8.8.8.8']].forEach(([d, ip, rid]) => XS(d, ['enable', 'configure terminal', 'interface ' + G, 'ip address ' + ip + ' 255.255.255.0', 'no shutdown', 'exit', 'router ospf 1', 'router-id ' + rid, 'network 10.0.3.0 0.0.0.255 area 0', 'end']));
  o = X(k1, 'show ip ospf neighbor');
  R['思科 show ip ospf neighbor：FULL/DR（对端 RID 大当 DR）、Pri 1、Dead Time 00:00:3x'] = /8\.8\.8\.8\s+1\s+FULL\/DR\s+00:00:[0-4]\d\s+10\.0\.3\.2/.test(o);
  XS(k2, ['configure terminal', 'interface ' + G, 'ip ospf priority 0', 'end']);
  o = X(k1, 'show ip ospf neighbor');
  R['思科 对端 priority 0 → 显示 Pri 0、FULL/DROTHER'] = /8\.8\.8\.8\s+0\s+FULL\/DROTHER/.test(o);
  XS(k1, ['configure terminal', 'interface ' + G, 'ip ospf network point-to-point', 'end']); XS(k2, ['configure terminal', 'interface ' + G, 'ip ospf network point-to-point', 'end']);
  R['思科 点到点网络类型 → FULL/  -'] = /FULL\/  -/.test(X(k1, 'show ip ospf neighbor'));
  XS(k1, ['configure terminal', 'interface ' + G, 'ip mtu 1400', 'end']);
  R['思科 MTU 不一致（思科缺省检查）→ EXSTART'] = /EXSTART/.test(X(k1, 'show ip ospf neighbor'));
  XS(k1, ['configure terminal', 'interface ' + G, 'ip mtu 1500', 'ip ospf hello-interval 5', 'end']); CK.advance(41); NE.recomputeOspf();
  R['思科 Hello 不一致 → 无邻居'] = !/8\.8\.8\.8/.test(X(k1, 'show ip ospf neighbor'));
  XS(k2, ['configure terminal', 'interface ' + G, 'ip ospf hello-interval 5', 'end']);
  R['思科 两端 hello 5（dead 自动 20）→ FULL，Dead Time ≤ 00:00:20'] = /FULL\/  -\s+00:00:(0\d|1\d|20)/.test(X(k1, 'show ip ospf neighbor'));
  let n = 0; const k = Object.keys(R); k.forEach((x) => { console.log((R[x] ? '✔ ' : '✘ ') + x); if (R[x]) n++; });
  console.log(`R14 OSPF 定时器与邻居协商：${n}/${k.length}`); process.exit(n === k.length ? 0 : 1);
}, 1500);
