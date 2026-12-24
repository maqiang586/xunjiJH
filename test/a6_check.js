/* A 批列出的 6 条判错差异，按真机对齐后的核对（主人 2026-12-24 定「改」） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
const w = dom.window;
setTimeout(() => {
  const NE = w.NE, R = {};
  const run = (d, l) => (NE.execute(d, l).lines || []).map(String);
  const reset = (d, list) => { if (NE.resetCli) NE.resetCli(d); d.cli.view = 'user-view'; d.cli.stack = []; list.forEach((l) => run(d, l)); };
  NE.UI.loadLab('vlan-basic'); NE.UI.closeModal();
  const hw = NE.Net.devices.find((d) => d.type === 'switch'); const h3 = NE.Net.addDevice('S5130', 600, 300);
  const err = (o) => o.find((l) => /^(Error:|% )/.test(l.trim())) || '';
  reset(hw, []); let o = run(hw, 'display ip interface'); R['华为 display ip interface → 完整命令，列接口'] = !err(o);
  reset(hw, ['system-view']); o = run(hw, 'vlan'); R['华为 vlan → Incomplete'] = /Incomplete command/.test(err(o));
  reset(hw, ['system-view']); o = run(hw, 'sysnam'); R['华为 sysnam → Incomplete'] = /Incomplete command/.test(err(o));
  reset(hw, ['system-view', 'interface Ethernet0/0/7', 'port link-type trunk']); o = run(hw, 'port link-type acces'); const sec7 = (() => { const c = NE.runningConfig(hw); const i = c.indexOf('interface Ethernet0/0/7'); const out = []; for (let k = i + 1; i >= 0 && k < c.length && /^ /.test(c[k]); k++) out.push(c[k]); return out.join('|'); })(); R['华为 port link-type acces → 生效'] = !err(o) && !/trunk/.test(sec7);
  reset(h3, ['system-view']); o = run(h3, 'vlan'); R['H3C vlan → % Incomplete'] = /^% Incomplete command/.test(err(o).trim());
  reset(h3, ['system-view', 'interface GigabitEthernet1/0/1']); o = run(h3, 'port link-type'); R['H3C port link-type → % Incomplete'] = /^% Incomplete command/.test(err(o).trim());
  reset(hw, ['system-view']); o = run(hw, 'xyzzy'); R['对照：华为 xyzzy 仍 Unrecognized'] = /Unrecognized/.test(err(o));
  reset(hw, ['system-view']); o = run(hw, 'vlan 5000'); R['对照：华为 vlan 5000 仍报错'] = !!err(o);
  console.log(JSON.stringify(R, null, 1)); const n = Object.values(R).filter(Boolean).length;
  console.log(`A批6条判错对齐：${n}/${Object.keys(R).length}`); process.exit(n === Object.keys(R).length ? 0 : 1);
}, 1500);
