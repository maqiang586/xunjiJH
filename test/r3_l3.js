/* R3 真机对齐：三层（接口、路由表、静态路由、OSPF、RIP）显示 / 状态 / 默认值 / 导出（对照 VRP V200R010 样例） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const ok = require('./ping_ok');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
setTimeout(() => {
  const NE = dom.window.NE, N = NE.Net, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).map(String);
  // 和网页终端一样：每条命令后重算路由协议与生成树
  const run = (d, l) => l.forEach((c) => { X(d, c); NE.recomputeOspf(); NE.recomputeRip(); NE.recomputeStp(); });
  const P = (d, n) => d.ports.find((p) => p.name === n);
  NE.UI.clearAll();
  // R1 - R2 - R3 链，再加一台交换机把 R1/R2/R4 接成广播网段测 DR/BDR
  const r1 = N.addDevice('AR6121', 0, 0), r2 = N.addDevice('AR6121', 300, 0), r3 = N.addDevice('AR6121', 600, 0);
  N.addCable(r1, P(r1, 'GigabitEthernet0/0/0'), r2, P(r2, 'GigabitEthernet0/0/0'));
  N.addCable(r2, P(r2, 'GigabitEthernet0/0/1'), r3, P(r3, 'GigabitEthernet0/0/1'));
  run(r1, ['system-view', 'sysname R1', 'interface GigabitEthernet0/0/0', 'ip address 10.1.12.1 255.255.255.0', 'quit', 'interface LoopBack0', 'ip address 1.1.1.1 255.255.255.255', 'quit',
    'ospf 1 router-id 1.1.1.1', 'area 0', 'network 10.1.12.0 0.0.0.255', 'network 1.1.1.1 0.0.0.0', 'quit', 'quit', 'ip route-static 192.168.9.0 255.255.255.0 10.1.12.2', 'rip 1', 'version 2', 'network 10.0.0.0', 'return']);
  run(r2, ['system-view', 'sysname R2', 'interface GigabitEthernet0/0/0', 'ip address 10.1.12.2 255.255.255.0', 'quit', 'interface GigabitEthernet0/0/1', 'ip address 10.1.23.2 255.255.255.0', 'quit', 'interface LoopBack0', 'ip address 2.2.2.2 255.255.255.255', 'quit',
    'ospf 1 router-id 2.2.2.2', 'area 0.0.0.0', 'network 10.1.12.0 0.0.0.255', 'network 2.2.2.2 0.0.0.0', 'quit', 'quit', 'rip 1', 'version 2', 'network 10.0.0.0', 'return']);
  run(r3, ['system-view', 'sysname R3', 'interface GigabitEthernet0/0/1', 'ip address 10.1.23.3 255.255.255.0', 'quit', 'interface LoopBack1', 'ip address 33.3.3.3 255.255.255.0', 'quit', 'rip 1', 'version 2', 'network 10.0.0.0', 'network 33.0.0.0', 'return']);
  const rt = X(r1, 'display ip routing-table');
  const row = (d) => rt.find((l) => l.trim().startsWith(d + ' '));
  R['路由表目的地址右对齐、按地址排序'] = rt.includes('        1.1.1.1/32  Direct  0    0           D   127.0.0.1       LoopBack0') && rt.findIndex((l) => /2\.2\.2\.2\/32/.test(l)) < rt.findIndex((l) => /10\.1\.12\.0\/24/.test(l));
  R['含广播地址与 InLoopBack0 四条'] = !!row('10.1.12.255/32') && ['127.0.0.0/8', '127.0.0.1/32', '127.255.255.255/32', '255.255.255.255/32'].every((d) => /InLoopBack0$/.test(row(d) || ''));
  R['OSPF 优先级 10、开销 1（GE 缺省）、标志 D'] = /^\s+2\.2\.2\.2\/32  OSPF    10   1\s+D   10\.1\.12\.2/.test(row('2.2.2.2/32') || '');
  R['静态 60、标志 RD'] = /Static  60   0\s+RD   10\.1\.12\.2/.test(row('192.168.9.0/24') || '');
  R['RIP 优先级 100、跳数 2、标志 D'] = /RIP     100  2\s+D   10\.1\.12\.2/.test(row('33.3.3.0/24') || '');
  R['直连 0'] = /Direct  0    0\s+D   10\.1\.12\.1/.test(row('10.1.12.0/24') || '');
  R['跨三台 ping 通（RIP 学到的路由）'] = ok(X(r1, 'ping -a 1.1.1.1 33.3.3.3')) || ok(X(r1, 'ping 33.3.3.3'));
  const rr = X(r1, 'display rip 1 route').join('\n');
  R['display rip 1 route 按邻居列出'] = /Peer 10\.1\.12\.2  on GigabitEthernet0\/0\/0/.test(rr) && /33\.3\.3\.0\/24\s+10\.1\.12\.2\s+2\s+0\s+RA/.test(rr);
  R['display rip 真机字段'] = /RIP process : 1/.test(X(r1, 'display rip').join('\n')) && /Update time   : 30 sec           Age time : 180 sec/.test(X(r1, 'display rip').join('\n'));
  const pb = X(r1, 'display ospf peer brief').join('\n');
  R['display ospf peer brief 真机格式'] = /\t OSPF Process 1 with Router ID 1\.1\.1\.1\n\t\t  Peer Statistic Information\n -{76}\n Area Id {10}Interface {24}Neighbor id {6}State\n 0\.0\.0\.0 {10}GigabitEthernet0\/0\/0 {13}2\.2\.2\.2 {10}Full\n -{76}/.test(pb);
  const pd = X(r1, 'display ospf peer').join('\n');
  R['OSPF DR/BDR：Router ID 大者为 DR'] = /DR: 10\.1\.12\.2  BDR: 10\.1\.12\.1/.test(pd) && /Mode:Nbr is  Master/.test(pd);
  run(r1, ['system-view', 'interface GigabitEthernet0/0/0', 'ospf dr-priority 100', 'return']);
  R['dr-priority 优先于 Router ID'] = /DR: 10\.1\.12\.1  BDR: 10\.1\.12\.2/.test(X(r1, 'display ospf peer').join('\n'));
  const ob = X(r1, 'display ospf brief').join('\n');
  R['display ospf brief 真机格式'] = /OSPF Protocol Information/.test(ob) && /Interface: 10\.1\.12\.1 \(GigabitEthernet0\/0\/0\)\n Cost: 1 {7}State: DR {8}Type: Broadcast  MTU: 1500/.test(ob) && /Interface: 1\.1\.1\.1 \(LoopBack0\)\n Cost: 0 {7}State: P-2-P/.test(ob);
  // 三台在同一广播网段：两台 DROther 之间只到 2-Way
  NE.UI.clearAll();
  const sw = N.addDevice('S5700', 300, 200), a = N.addDevice('AR6121', 0, 0), b = N.addDevice('AR6121', 300, 0), c = N.addDevice('AR6121', 600, 0), e = N.addDevice('AR6121', 900, 0);
  [a, b, c, e].forEach((r, i) => N.addCable(r, P(r, 'GigabitEthernet0/0/0'), sw, P(sw, 'GigabitEthernet0/0/' + (i + 1))));
  [[a, 1], [b, 2], [c, 3], [e, 4]].forEach(([r, k]) => run(r, ['system-view', `sysname R${k}`, 'interface GigabitEthernet0/0/0', `ip address 10.0.0.${k} 255.255.255.0`, 'quit', `ospf 1 router-id ${k}.${k}.${k}.${k}`, 'area 0', 'network 10.0.0.0 0.0.0.255', 'return']));
  const pa = X(a, 'display ospf peer brief').join('\n');
  R['DROther 之间 2-Way、与 DR/BDR Full'] = /2\.2\.2\.2\s+2-Way/.test(pa) && /3\.3\.3\.3\s+Full/.test(pa) && /4\.4\.4\.4\s+Full/.test(pa);
  // 导出：路由器口不写 undo portswitch；交换机三层口写
  NE.UI.clearAll();
  const ar = N.addDevice('AR6121', 0, 0), s = N.addDevice('S5700', 300, 0); ar.hostname = 'R9'; s.hostname = 'SW9';
  run(ar, ['system-view', 'interface GigabitEthernet0/0/1', 'ip address 10.9.9.1 255.255.255.0', 'quit', 'interface LoopBack0', 'ip address 9.9.9.9 255.255.255.255', 'return']);
  run(s, ['system-view', 'interface GigabitEthernet0/0/5', 'undo portswitch', 'ip address 10.8.8.1 255.255.255.0', 'return']);
  const ca = NE.runningConfig(ar).join('\n'), cs = NE.runningConfig(s).join('\n');
  R['路由器配置不含 undo portswitch'] = !/undo portswitch/.test(ca) && /interface LoopBack0\n ip address 9\.9\.9\.9 255\.255\.255\.255/.test(ca);
  R['交换机三层口保留 undo portswitch'] = /interface GigabitEthernet0\/0\/5\n undo portswitch\n ip address 10\.8\.8\.1/.test(cs);
  const t1 = NE.Import.buildText({ time: 'T' }); NE.UI.clearAll(); const ri = NE.Import.applyConfigText(t1, {});
  const t2 = NE.Import.buildText({ time: 'T' });
  R['导出→导入→再导出一致'] = t1 === t2 && !(ri.results || []).some((x) => x.failed.length);
  if (t1 !== t2) { const A = t1.split('\n'), B = t2.split('\n'); A.forEach((l, i) => { if (l !== B[i]) console.log('DIFF', i, JSON.stringify(l), JSON.stringify(B[i])); }); }
  console.log(JSON.stringify(R, null, 1)); const n = Object.values(R).filter(Boolean).length;
  console.log(`R3 三层真机对齐：${n}/${Object.keys(R).length}`); process.exit(n === Object.keys(R).length ? 0 : 1);
}, 1500);
