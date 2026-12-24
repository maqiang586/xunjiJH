/* R4 真机对齐：ACL / NAT / 防火墙安全策略（对照 VRP V200R010 / AR / USG6000 命令参考与输出样例） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const ok = require('./ping_ok');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
setTimeout(() => {
  const NE = dom.window.NE, N = NE.Net, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).map(String);
  const run = (d, l) => l.forEach((c) => { X(d, c); NE.recomputeOspf(); NE.recomputeRip(); });
  const P = (d, n) => d.ports.find((p) => p.name === n);
  NE.UI.clearAll();
  const r = N.addDevice('AR6121', 0, 0), isp = N.addDevice('AR6121', 300, 0), pc = N.addDevice('PC', 0, 200);
  r.hostname = 'R1'; isp.hostname = 'ISP'; pc.hostname = 'PC1';
  N.addCable(r, P(r, 'GigabitEthernet0/0/1'), isp, P(isp, 'GigabitEthernet0/0/1')); N.addCable(r, P(r, 'GigabitEthernet0/0/0'), pc, pc.ports[0]);
  Object.assign(pc.ports[0], { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
  run(r, ['system-view', 'acl 2000', 'rule 7 permit source 192.168.1.0 0.0.0.255', 'rule deny', 'quit',
    'acl number 3000', 'step 10', 'rule permit tcp source 192.168.1.0 0.0.0.255 destination 8.8.8.8 0 destination-port eq 80', 'rule deny ip destination 9.9.9.9 0.0.0.0', 'quit',
    'interface GigabitEthernet0/0/0', 'ip address 192.168.1.1 255.255.255.0', 'quit',
    'interface GigabitEthernet0/0/1', 'ip address 202.1.1.1 255.255.255.252', 'nat outbound 2000', 'nat server protocol tcp global 202.1.1.1 8080 inside 192.168.1.10 80', 'quit',
    'nat address-group 1 202.1.1.5 202.1.1.6', 'ip route-static 0.0.0.0 0.0.0.0 202.1.1.2', 'return']);
  run(isp, ['system-view', 'interface GigabitEthernet0/0/1', 'ip address 202.1.1.2 255.255.255.252', 'return']);
  let acl = X(r, 'display acl 2000').join('\n');
  R['自动编号取步长整数倍（rule 7 之后为 10）'] = / rule 7 permit source 192\.168\.1\.0 0\.0\.0\.255\n rule 10 deny/.test(acl);
  const a3 = X(r, 'display acl 3000').join('\n');
  R['step 10 生效：显示与自动编号 10、20'] = /Acl's step is 10/.test(a3) && / rule 10 permit tcp/.test(a3) && / rule 20 deny ip/.test(a3);
  R['主机反掩码写 0 / 0.0.0.0 都收，显示成 0'] = a3.includes('destination 8.8.8.8 0 destination-port eq 80') && a3.includes('rule 20 deny ip destination 9.9.9.9 0');
  R['Easy IP：PC 访问外网通'] = ok(X(pc, 'ping 202.1.1.2'));
  acl = X(r, 'display acl 2000').join('\n');
  R['display acl 命中计数 (4 matches)'] = / rule 7 permit source 192\.168\.1\.0 0\.0\.0\.255 \(4 matches\)/.test(acl) && /\n rule 10 deny\n/.test(acl);
  R['引用提示用 // 标为模拟器说明'] = /\/\/ 已应用：interface GigabitEthernet0\/0\/1 \(nat outbound\)/.test(acl) && !/^  已应用/m.test(acl);
  const ns = X(r, 'display nat session all').join('\n');
  R['display nat session 真机格式'] = /NAT Session Table Information:/.test(ns) && /Protocol          : ICMP\(1\)/.test(ns) && /SrcAddr   Vpn     : 192\.168\.1\.10/.test(ns) && /New SrcAddr     : 202\.1\.1\.1/.test(ns) && /Total : 1/.test(ns);
  const no = X(r, 'display nat outbound').join('\n');
  R['display nat outbound：easyip'] = /NAT Outbound Information:/.test(no) && /GigabitEthernet0\/0\/1\s+2000\s+202\.1\.1\.1\s+easyip/.test(no);
  const sv = X(r, 'display nat server').join('\n');
  R['display nat server 真机格式'] = /Global IP\/Port     : 202\.1\.1\.1\/8080/.test(sv) && /Inside IP\/Port     : 192\.168\.1\.10\/80\(www\)/.test(sv) && /Protocol : 6\(tcp\)/.test(sv);
  run(r, ['system-view', 'interface GigabitEthernet0/0/1', 'undo nat outbound 2000', 'nat outbound 2000 address-group 1', 'return']);
  R['地址池 NAT：类型 pat、仍能通'] = /2000\s+1\s+pat/.test(X(r, 'display nat outbound').join('\n')) && ok(X(pc, 'ping 202.1.1.2'));
  const cfg = NE.runningConfig(r).join('\n');
  R['AR 地址池一行写法 nat address-group 1 起 止'] = cfg.includes('nat address-group 1 202.1.1.5 202.1.1.6') && !/section 0/.test(cfg);
  R['导出顺序：acl 在 interface 之前'] = cfg.indexOf('acl number 2000') < cfg.indexOf('interface GigabitEthernet0/0/0') && cfg.indexOf('nat address-group 1') < cfg.indexOf('interface GigabitEthernet0/0/0');
  const t1 = NE.Import.buildText({ time: 'T' }); NE.UI.clearAll(); const ri = NE.Import.applyConfigText(t1, {}); const t2 = NE.Import.buildText({ time: 'T' });
  R['导出→导入→再导出一致'] = t1 === t2 && !(ri.results || []).some((x) => x.failed.length);
  if (t1 !== t2) { const A = t1.split('\n'), B = t2.split('\n'); A.forEach((l, i) => { if (l !== B[i]) console.log('DIFF', i, JSON.stringify(l), JSON.stringify(B[i])); }); }
  // 防火墙：缺省动作 deny，策略动作显示为规则自己的动作；地址池仍是视图 + section 写法
  NE.UI.clearAll();
  const fw = N.addDevice('USG6000V', 300, 0), p1 = N.addDevice('PC', 0, 0), p2 = N.addDevice('PC', 600, 0); fw.hostname = 'FW1';
  N.addCable(fw, P(fw, 'GigabitEthernet1/0/1'), p1, p1.ports[0]); N.addCable(fw, P(fw, 'GigabitEthernet1/0/2'), p2, p2.ports[0]);
  Object.assign(p1.ports[0], { ip: '10.1.1.10', mask: 24, gateway: '10.1.1.1' }); Object.assign(p2.ports[0], { ip: '10.2.2.10', mask: 24, gateway: '10.2.2.1' });
  run(fw, ['system-view', 'interface GigabitEthernet1/0/1', 'ip address 10.1.1.1 255.255.255.0', 'quit', 'interface GigabitEthernet1/0/2', 'ip address 10.2.2.1 255.255.255.0', 'quit',
    'firewall zone trust', 'add interface GigabitEthernet1/0/1', 'quit', 'firewall zone untrust', 'add interface GigabitEthernet1/0/2', 'quit', 'return']);
  R['安全策略缺省 deny：没配策略不通'] = !ok(X(p1, 'ping 10.2.2.10'));
  run(fw, ['system-view', 'security-policy', 'rule name t2u', 'source-zone trust', 'destination-zone untrust', 'action permit', 'quit', 'rule name blk', 'source-zone untrust', 'action deny', 'quit', 'quit', 'nat address-group 2', 'section 0 1.1.1.1 1.1.1.5', 'return']);
  R['配了 permit 策略后通'] = ok(X(p1, 'ping 10.2.2.10'));
  const sp = X(fw, 'display security-policy rule all').join('\n');
  R['display security-policy rule all 真机格式与各规则动作'] = /^ Total:3\n RULE ID  RULE NAME\s+STATE\s+ACTION\s+HITTED\n -{79}\n 1\s+t2u\s+enable\s+permit\s+0\n 2\s+blk\s+enable\s+deny\s+0\n 0\s+default\s+enable\s+deny\s+0\n -{79}$/.test(sp);
  const fc = NE.runningConfig(fw).join('\n');
  R['防火墙地址池保持视图 + section 写法'] = /nat address-group 2\n section 0 1\.1\.1\.1 1\.1\.1\.5/.test(fc);
  console.log(JSON.stringify(R, null, 1)); const n = Object.values(R).filter(Boolean).length;
  console.log(`R4 ACL/NAT/防火墙真机对齐：${n}/${Object.keys(R).length}`); process.exit(n === Object.keys(R).length ? 0 : 1);
}, 1500);
