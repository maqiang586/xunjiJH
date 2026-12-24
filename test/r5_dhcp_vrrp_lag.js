/* R5 真机对齐：DHCP、VRRP、链路聚合（对照 VRP V200R010 命令参考与输出样例） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const ok = require('./ping_ok');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
setTimeout(() => {
  const NE = dom.window.NE, N = NE.Net, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).map(String);
  const run = (d, l) => l.forEach((c) => { X(d, c); NE.recomputeOspf(); NE.recomputeRip(); NE.recomputeStp(); });
  const P = (d, n) => d.ports.find((p) => p.name === n);
  NE.UI.clearAll();
  const r1 = N.addDevice('AR6121', 0, 0), r2 = N.addDevice('AR6121', 300, 0), sw = N.addDevice('S5700', 150, 200), pc = N.addDevice('PC', 0, 400), pc2 = N.addDevice('PC', 100, 400), srv = N.addDevice('PC', 200, 400);
  r1.hostname = 'R1'; r2.hostname = 'R2'; sw.hostname = 'SW1'; pc.hostname = 'PC1'; pc2.hostname = 'PC2'; srv.hostname = 'PC3';
  N.addCable(r1, P(r1, 'GigabitEthernet0/0/0'), sw, P(sw, 'GigabitEthernet0/0/1')); N.addCable(r2, P(r2, 'GigabitEthernet0/0/0'), sw, P(sw, 'GigabitEthernet0/0/2'));
  [pc, pc2, srv].forEach((h, k) => N.addCable(h, h.ports[0], sw, P(sw, 'GigabitEthernet0/0/' + (3 + k))));
  Object.assign(srv.ports[0], { ip: '192.168.1.252', mask: 24, gateway: '192.168.1.254' });
  run(r1, ['system-view', 'dhcp enable', 'ip pool p1', 'network 192.168.1.0 mask 255.255.255.0', 'gateway-list 192.168.1.254', 'dns-list 8.8.8.8', 'excluded-ip-address 192.168.1.1 192.168.1.10', 'lease day 2', 'quit',
    'interface GigabitEthernet0/0/0', 'ip address 192.168.1.1 255.255.255.0', 'vrrp vrid 1 virtual-ip 192.168.1.254', 'vrrp vrid 1 priority 120', 'dhcp select global', 'return']);
  run(r2, ['system-view', 'interface GigabitEthernet0/0/0', 'ip address 192.168.1.2 255.255.255.0', 'vrrp vrid 1 virtual-ip 192.168.1.254', 'return']);
  const g1 = X(pc, 'ipconfig /renew').join('\n');
  R['DHCP 从高地址分配（网关 .254 不发，第一台拿 .253）'] = /192\.168\.1\.253\/24/.test(g1);
  R['同一台续租拿回原地址'] = /192\.168\.1\.253\/24/.test(X(pc, 'ipconfig /renew').join('\n'));
  R['地址冲突探测：已被占用的 .252 跳过，第二台拿 .251'] = /192\.168\.1\.251\/24/.test(X(pc2, 'ipconfig /renew').join('\n'));
  const cfg = NE.runningConfig(r1).join('\n');
  R['excluded-ip-address 范围完整导出'] = cfg.includes(' excluded-ip-address 192.168.1.1 192.168.1.10');
  const pn = X(r1, 'display ip pool name p1').join('\n');
  R['display ip pool name 真机格式'] = /Pool-name      : p1/.test(pn) && /Lease          : 2 Days 0 Hours 0 Minutes/.test(pn) && /Gateway-0      : 192\.168\.1\.254/.test(pn) && /Address Statistic: Total       :254\s+Used        :2/.test(pn) && /Disabled    :11/.test(pn) && /Network section/.test(pn);
  R['display ip pool 概要格式'] = /IP address Statistic/.test(X(r1, 'display ip pool').join('\n'));
  const vb = X(r1, 'display vrrp brief').join('\n');
  R['display vrrp brief 真机格式'] = /^Total:1\s+Master:1\s+Backup:0\s+Non-active:0\nVRID  State        Interface                Type     Virtual IP/.test(vb) && /1     Master       GE0\/0\/0\s+Normal   192\.168\.1\.254/.test(vb);
  const vd = X(r2, 'display vrrp').join('\n');
  R['display vrrp 详细：Backup、Master IP、虚拟 MAC'] = /GigabitEthernet0\/0\/0 \| Virtual Router 1/.test(vd) && /State : Backup/.test(vd) && /Master IP : 192\.168\.1\.1/.test(vd) && /MasterPriority : 120/.test(vd) && /Virtual MAC : 0000-5e00-0101/.test(vd);
  R['PC 经虚拟网关访问 R2 接口通'] = ok(X(pc, 'ping 192.168.1.2'));
  run(r1, ['system-view', 'interface GigabitEthernet0/0/0', 'shutdown', 'return']);
  R['Master 口 shutdown 后 R2 接管'] = /State : Master/.test(X(r2, 'display vrrp').join('\n'));
  const t1 = NE.Import.buildText({ time: 'T' }); NE.UI.clearAll(); const ri = NE.Import.applyConfigText(t1, {}); const t2 = NE.Import.buildText({ time: 'T' });
  R['DHCP/VRRP 导出→导入→再导出一致'] = t1 === t2 && !(ri.results || []).some((x) => x.failed.length);
  if (t1 !== t2) { const A = t1.split('\n'), B = t2.split('\n'); A.forEach((l, i) => { if (l !== B[i]) console.log('DIFF', i, JSON.stringify(l), JSON.stringify(B[i])); }); }
  // 链路聚合
  NE.UI.clearAll();
  const a = N.addDevice('S5700', 0, 0), b = N.addDevice('S5700', 300, 0); a.hostname = 'SWA'; b.hostname = 'SWB';
  N.addCable(a, P(a, 'GigabitEthernet0/0/10'), b, P(b, 'GigabitEthernet0/0/10')); N.addCable(a, P(a, 'GigabitEthernet0/0/11'), b, P(b, 'GigabitEthernet0/0/11'));
  run(a, ['system-view', 'interface Eth-Trunk1', 'trunkport GigabitEthernet 0/0/10 to 0/0/11', 'return']);
  const man = X(a, 'display eth-trunk 1').join('\n');
  R['Eth-Trunk 缺省手工模式（WorkingMode: NORMAL）'] = /Eth-Trunk1's state information is:\nWorkingMode: NORMAL/.test(man) && /GigabitEthernet0\/0\/10\s+Up\s+1/.test(man);
  R['缺省手工模式导出不写 mode'] = !/ mode /.test(NE.runningConfig(a).join('\n'));
  for (const s of [a, b]) run(s, ['system-view', 'interface Eth-Trunk2', 'mode lacp', 'trunkport GigabitEthernet 0/0/12', 'return']);
  run(b, ['system-view', 'interface Eth-Trunk1', 'trunkport GigabitEthernet 0/0/10 to 0/0/11', 'return']);
  for (const s of [a, b]) run(s, ['system-view', 'interface Eth-Trunk1', 'mode lacp', 'return']);
  const lc = X(a, 'display eth-trunk 1').join('\n');
  R['mode lacp 先于成员也生效：LACP 两口 Selected'] = /WorkingMode: LACP/.test(lc) && (lc.match(/Selected 1GE/g) || []).length === 2 && /Partner:/.test(lc);
  const ca = NE.runningConfig(a).join('\n');
  R['导出顺序：Eth-Trunk 在成员口之前，写 mode lacp'] = /interface Eth-Trunk1\n mode lacp\n#[\s\S]*interface GigabitEthernet0\/0\/10\n eth-trunk 1/.test(ca);
  const u1 = NE.Import.buildText({ time: 'T' }); NE.UI.clearAll(); const ru = NE.Import.applyConfigText(u1, {}); const u2 = NE.Import.buildText({ time: 'T' });
  R['聚合导出→导入→再导出一致'] = u1 === u2 && !(ru.results || []).some((x) => x.failed.length);
  if (u1 !== u2) { const A = u1.split('\n'), B = u2.split('\n'); A.forEach((l, i) => { if (l !== B[i]) console.log('DIFF', i, JSON.stringify(l), JSON.stringify(B[i])); }); console.log(JSON.stringify((ru.results||[]).map(x=>x.failed))); }
  console.log(JSON.stringify(R, null, 1)); const n = Object.values(R).filter(Boolean).length;
  console.log(`R5 DHCP/VRRP/链路聚合真机对齐：${n}/${Object.keys(R).length}`); process.exit(n === Object.keys(R).length ? 0 : 1);
}, 1500);
