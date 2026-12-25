/* R19 第一片：连线故障 cable.fault（引擎侧断链、ping、OSPF 邻居与路由重算、恢复） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  const XS = (d, l) => l.map((c) => X(d, c)).join('\n');
  NE.UI.clearAll();
  // 三角：R1—R2 直连（主），R1—R3—R2 备份；OSPF 全宣告
  const r1 = NE.Net.addDevice('AR6121', 0, 0), r2 = NE.Net.addDevice('AR6121', 400, 0), r3 = NE.Net.addDevice('AR6121', 200, 300);
  const c12 = NE.Net.addCable(r1, r1.ports[0], r2, r2.ports[0]).cable;
  NE.Net.addCable(r1, r1.ports[1], r3, r3.ports[0]); NE.Net.addCable(r3, r3.ports[1], r2, r2.ports[1]);
  const ip = (d, i, a) => ['interface ' + d.ports[i].name, 'ip address ' + a + ' 24', 'quit'];
  XS(r1, ['system-view'].concat(ip(r1, 0, '10.0.12.1'), ip(r1, 1, '10.0.13.1'), ['interface LoopBack0', 'ip address 1.1.1.1 32', 'quit', 'ospf 1 router-id 1.1.1.1', 'area 0', 'network 10.0.12.0 0.0.0.255', 'network 10.0.13.0 0.0.0.255', 'network 1.1.1.1 0.0.0.0', 'return']));
  XS(r2, ['system-view'].concat(ip(r2, 0, '10.0.12.2'), ip(r2, 1, '10.0.23.2'), ['interface LoopBack0', 'ip address 2.2.2.2 32', 'quit', 'ospf 1 router-id 2.2.2.2', 'area 0', 'network 10.0.12.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255', 'network 2.2.2.2 0.0.0.0', 'return']));
  XS(r3, ['system-view'].concat(ip(r3, 0, '10.0.13.3'), ip(r3, 1, '10.0.23.3'), ['ospf 1 router-id 3.3.3.3', 'area 0', 'network 10.0.13.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255', 'return']));
  const ping = (d, a) => /bytes from|Reply from|!!!!/.test(X(d, 'ping ' + a)) && !/Request time out[\s\S]*Request time out[\s\S]*Request time out[\s\S]*Request time out[\s\S]*Request time out/.test(X(d, 'ping ' + a));
  const nbr = (d, rid) => new RegExp(rid.replace(/\./g, '\\.') + '[\\s\\S]{0,200}Full').test(X(d, 'display ospf peer'));
  const rt = (d, pfx) => (X(d, 'display ip routing-table').split('\n').find((l) => l.trim().indexOf(pfx) === 0) || '');
  const ifst = (d, i) => (X(d, 'display interface ' + d.ports[i].name).split('\n').find((l) => /current state/.test(l)) || '');
  w.NEX_CLOCK.advance(60);
  // 故障前
  R['故障前：R1 ping 10.0.12.2 通'] = ping(r1, '10.0.12.2');
  R['故障前：R1 与 R2 OSPF 邻居 Full'] = nbr(r1, '2.2.2.2');
  R['故障前：到 2.2.2.2 走直连口'] = / 10\.0\.12\.2 /.test(rt(r1, '2.2.2.2/32') + ' ');
  // 故障中
  NE.Net.setCableFault(c12.id, 'cut');
  R['故障中：两端口 current state : DOWN（非 Administratively）'] = /current state : DOWN/.test(ifst(r1, 0)) && /current state : DOWN/.test(ifst(r2, 0));
  R['故障中：display ip interface brief 该口 down'] = new RegExp(r1.ports[0].name.replace(/\//g, '\\/') + '\\s+10\\.0\\.12\\.1/24\\s+down').test(X(r1, 'display ip interface brief'));
  R['故障中：R1 ping 10.0.12.2 不通'] = !ping(r1, '10.0.12.2');
  R['故障中：R1 与 R2 邻居不再 Full（直连邻居掉）'] = !/GigabitEthernet0\/0\/0\s+2\.2\.2\.2\s+Full/.test(X(r1, 'display ospf peer brief'));
  R['故障中：直连路由 10.0.12.0/24 撤销'] = !rt(r1, '10.0.12.0/24').includes('Direct');
  R['故障中：到 2.2.2.2 改走 R3（10.0.13.3）'] = /10\.0\.13\.3/.test(rt(r1, '2.2.2.2/32'));
  R['故障中：R1 ping 2.2.2.2 经 R3 仍通'] = ping(r1, '2.2.2.2');
  // crc 不断链
  NE.Net.setCableFault(c12.id, 'crc');
  R['crc（错包）不断链：ping 10.0.12.2 通'] = ping(r1, '10.0.12.2');
  // 恢复
  NE.Net.setCableFault(c12.id, null); w.NEX_CLOCK.advance(60);
  R['恢复后：ping 10.0.12.2 通、口 UP'] = ping(r1, '10.0.12.2') && /current state : UP/.test(ifst(r1, 0));
  R['恢复后：邻居重新 Full、路由回到直连口'] = nbr(r1, '2.2.2.2') && /10\.0\.12\.2/.test(rt(r1, '2.2.2.2/32'));
  // 二层：交换机 STP 与 PC
  NE.UI.clearAll();
  const pc1 = NE.Net.addDevice('PC', 0, 0), sw = NE.Net.addDevice('S5700', 200, 0), pc2 = NE.Net.addDevice('PC', 400, 0);
  NE.Net.addCable(pc1, pc1.ports[0], sw, sw.ports[0]); const c2 = NE.Net.addCable(sw, sw.ports[1], pc2, pc2.ports[0]).cable;
  Object.assign(pc1.ports[0], { ip: '192.168.1.1', mask: 24 }); Object.assign(pc2.ports[0], { ip: '192.168.1.2', mask: 24 });
  const pp = () => /bytes from|Reply from/.test(X(pc1, 'ping 192.168.1.2'));
  const okBefore = pp(); NE.Net.setCableFault(c2.id, true); const okDuring = pp(); NE.Net.setCableFault(c2.id, 'none');
  R['PC 经交换机：故障前通、fault=true 时不通、恢复后通'] = okBefore && !okDuring && pp();
  NE.Net.setCableFault(c2.id, null); c2.down = true; const d2 = pp(); delete c2.down;
  R['cable.down=true 同样断链（与 NEX_DIAG 字段一致）'] = !d2 && pp();
  let n = 0; const k = Object.keys(R); k.forEach((x) => { console.log((R[x] ? '✔ ' : '✘ ') + x); if (R[x]) n++; });
  console.log(`R19 连线故障：${n}/${k.length}`); process.exit(n === k.length ? 0 : 1);
}, 1500);
