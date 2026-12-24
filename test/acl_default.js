// 接口 ACL 没命中规则 = 拒绝（主人 2026-12-24 定，按真机默认拒绝）。三家各测：只放行 tcp 80 → ping 不通；加 permit ip → ping 通。
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const ok = require('./ping_ok');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
const w = dom.window;
setTimeout(() => {
  const NE = w.NE, N = NE.Net, X = (d, c) => (NE.execute(d, c).lines || []), R = {};
  const T = {
    华为: ['AR6121', 'GigabitEthernet0/0/0', 'GigabitEthernet0/0/1', (i1, i2) => ['system-view', `interface ${i1}`, 'ip address 192.168.1.1 24', 'quit', `interface ${i2}`, 'ip address 10.0.0.1 24', 'quit', 'acl number 3000', 'rule 10 permit tcp destination-port eq 80', 'quit', `interface ${i1}`, 'traffic-filter inbound acl 3000', 'return'], ['system-view', 'acl number 3000', 'rule 20 permit ip', 'return']],
    H3C: ['S5130', 'GigabitEthernet1/0/1', 'GigabitEthernet1/0/2', (i1, i2) => ['system-view', `interface ${i1}`, 'port link-mode route', 'ip address 192.168.1.1 24', 'quit', `interface ${i2}`, 'port link-mode route', 'ip address 10.0.0.1 24', 'quit', 'acl advanced 3000', 'rule 10 permit tcp destination-port eq 80', 'quit', `interface ${i1}`, 'packet-filter 3000 inbound', 'return'], ['system-view', 'acl advanced 3000', 'rule 20 permit ip', 'return']],
    思科: ['ISR4331', 'GigabitEthernet0/0/0', 'GigabitEthernet0/0/1', (i1, i2) => ['enable', 'configure terminal', `interface ${i1}`, 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit', `interface ${i2}`, 'ip address 10.0.0.1 255.255.255.0', 'no shutdown', 'exit', 'access-list 100 permit tcp any any eq 80', `interface ${i1}`, 'ip access-group 100 in', 'end'], ['configure terminal', 'access-list 100 permit ip any any', 'end']]
  };
  for (const v in T) {
    NE.UI.clearAll();
    const [model, i1, i2, cfg, fix] = T[v];
    const r = N.addDevice(model, 0, 0), a = N.addDevice('PC', 0, 0), b = N.addDevice('PC', 0, 0);
    const p = (n) => r.ports.find((x) => x.name === n);
    N.addCable(r, p(i1), a, a.ports[0]); N.addCable(r, p(i2), b, b.ports[0]);
    Object.assign(a.ports[0], { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' });
    Object.assign(b.ports[0], { ip: '10.0.0.10', mask: '255.255.255.0', gateway: '10.0.0.1' });
    const note = cfg(i1, i2).map((c) => X(r, c)).flat().filter((l) => /备注.*(filter|拒绝)/.test(l));
    const p1 = X(a, 'ping 10.0.0.10'); fix.forEach((c) => X(r, c)); const p2 = X(a, 'ping 10.0.0.10');
    R[v] = { 未命中被拒: !ok(p1) && /ACL/.test(p1.join(' ')), 加permit后通: ok(p2), 备注: note.length > 0 || v === '思科' };
  }
  const all = Object.values(R).every((x) => x.未命中被拒 && x.加permit后通 && x.备注);
  console.log(JSON.stringify(R, null, 1)); console.log('ACL 未命中默认拒绝：' + (all ? '3/3' : '失败'));
  process.exit(0);
}, 1500);
