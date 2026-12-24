/* R1 真机对齐：华为 / H3C 二层配置导出与显示（对照 VRP V200R010、Comware 7 手册的配置样例） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
const w = dom.window;
setTimeout(() => {
  const NE = w.NE, R = {}; NE.UI.clearAll();
  const X = (d, c) => NE.execute(d, c).lines || [];
  const hw = NE.Net.addDevice('S5700', 0, 0), h3 = NE.Net.addDevice('S5130', 200, 0);
  ['system-view', 'sysname SW1', 'vlan batch 10 20 30 to 33', 'interface GigabitEthernet0/0/1', 'port link-type access', 'port default vlan 10', 'quit', 'interface GigabitEthernet0/0/2', 'port link-type trunk', 'port trunk allow-pass vlan 10 20 30 to 33', 'port trunk pvid vlan 10', 'return'].forEach((c) => X(hw, c));
  ['system-view', 'sysname SW2', 'vlan 10', 'quit', 'vlan 20', 'quit', 'interface GigabitEthernet1/0/1', 'port link-type access', 'port access vlan 10', 'quit', 'interface GigabitEthernet1/0/2', 'port link-type trunk', 'port trunk permit vlan 10 20', 'quit', 'interface Vlan-interface10', 'ip address 192.168.10.2 255.255.255.0', 'return'].forEach((c) => X(h3, c));
  const cc = X(hw, 'display current-configuration').join('\n'), c3 = X(h3, 'display current-configuration').join('\n');
  R['华为 开头只有一个 #'] = /^#\nsysname SW1/.test(cc);
  R['华为 vlan batch 连续号写 to'] = cc.includes('vlan batch 10 20 30 to 33');
  R['华为 trunk 放行写 to'] = cc.includes(' port trunk allow-pass vlan 10 20 30 to 33');
  R['华为 trunk pvid 导出不丢'] = cc.includes(' port trunk pvid vlan 10');
  R['华为 access 口带 link-type'] = /interface GigabitEthernet0\/0\/1\n port link-type access\n port default vlan 10/.test(cc);
  R['H3C vlan 分段（含 vlan 1）'] = /vlan 1\n#\nvlan 10\n#\nvlan 20\n#/.test(c3);
  R['H3C access 只写 port access vlan'] = /interface GigabitEthernet1\/0\/1\n port access vlan 10\n#/.test(c3);
  R['H3C trunk 写 port trunk permit vlan'] = c3.includes(' port trunk permit vlan 1 10 20');
  R['H3C 三层口写 Vlan-interface'] = c3.includes('interface Vlan-interface10') && !/Vlanif|allow-pass|port default vlan|vlan batch/.test(c3);
  const pv = X(hw, 'display port vlan').join('\n');
  R['华为 display port vlan 放行列表 1 10 20 30-33'] = /GigabitEthernet0\/0\/2\s+trunk\s+10\s+1 10 20 30-33/.test(pv);
  const pt = X(h3, 'display port trunk').join('\n');
  R['H3C display port trunk'] = /GE1\/0\/2\s+1\s+1, 10, 20/.test(pt);
  // 导出文件：H3C 段用 Comware 写法；导出 → 清空 → 导入 → 再导出一致
  const t1 = NE.Import.buildText({ time: 'T' });
  const seg = t1.split('设备：SW2')[1] || '';
  R['导出文件 H3C 段为 Comware 写法'] = seg.includes('port access vlan 10') && seg.includes('interface Vlan-interface10') && !/allow-pass|Vlanif/.test(seg.split('设备：')[0]);
  NE.UI.clearAll(); const r = NE.Import.applyConfigText(t1, {});
  const fails = (r.results || []).reduce((a, x) => a.concat(x.failed.map((f) => f.cmd)), []);
  R['导入无失败命令'] = fails.length === 0; if (fails.length) console.log('失败', fails);
  R['导出→导入→再导出一致'] = NE.Import.buildText({ time: 'T' }) === t1;
  console.log(JSON.stringify(R, null, 1)); const n = Object.values(R).filter(Boolean).length;
  console.log(`R1 二层真机对齐：${n}/${Object.keys(R).length}`); process.exit(n === Object.keys(R).length ? 0 : 1);
}, 1500);
