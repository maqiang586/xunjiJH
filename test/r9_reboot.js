/* R9 重启与保存：save / write memory 落盘；reboot / reload 后按已保存配置启动；未保存改动丢失；重启前保存提示；display saved-configuration / show startup-config */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, R = {};
  const X = (d, c) => { const r = NE.execute(d, c) || {}; return (r.lines || []).concat(r.prompt ? [r.prompt] : []).join('\n'); };
  const XS = (d, l) => l.map((c) => X(d, c)).join('\n');
  const run = (d) => NE.runningConfig(d).join('\n');
  NE.UI.clearAll();
  // ---------- 华为 ----------
  const hw = NE.Net.addDevice('S5700', 0, 0), pc = NE.Net.addDevice('PC', 0, 200);
  NE.Net.addCable(hw, hw.ports[0], pc, pc.ports[0]);
  XS(hw, ['system-view', 'sysname HW', 'vlan 10', 'quit', 'interface Vlanif10', 'ip address 10.1.1.1 24', 'quit', 'return']);
  let o = X(hw, 'reboot');
  R['华为 无保存配置时 reboot 先问保存'] = /comparing the configuration/.test(o) && /Warning: All the configuration will be saved to the next startup configuration\. Continue \? \[y\/n\]:/.test(o);
  o = X(hw, 'n'); R['华为 答 n 后问 System will reboot'] = /System will reboot! Continue \? \[y\/n\]:/.test(o);
  o = X(hw, 'y'); R['华为 无保存配置重启 → 出厂配置（vlan 10 丢失）'] = !/vlan (batch )?10/.test(run(hw)) && /rebooting/.test(o);
  R['华为 重启后无保存文件：display saved-configuration 报错'] = /saved configuration file does not exist/.test(X(hw, 'display saved-configuration'));
  XS(hw, ['system-view', 'vlan 10', 'quit', 'interface Vlanif10', 'ip address 10.1.1.1 24', 'quit', 'return']);
  XS(hw, ['save', 'y', '']);
  R['华为 save 落盘：display saved-configuration 有 vlan 10'] = /vlan batch 10|vlan 10/.test(X(hw, 'display saved-configuration'));
  XS(hw, ['system-view', 'vlan 20', 'quit', 'return']);
  o = X(hw, 'reboot'); R['华为 有未保存改动 → 重启前保存提示'] = /Warning: All the configuration will be saved/.test(o);
  XS(hw, ['n', 'y']);
  const cfg = run(hw);
  R['华为 不保存重启：未保存的 vlan 20 丢失、已保存的 vlan 10 和 Vlanif10 地址保留'] = /vlan batch 10\b(?! 20)/.test(cfg) && !/\b20\b/.test(cfg.split('\n').filter((l) => /^vlan/.test(l)).join(' ')) && /ip address 10\.1\.1\.1 255\.255\.255\.0/.test(cfg);
  R['华为 重启后主机名来自保存配置'] = hw.hostname === 'HW';
  if (process.env.DBG) { console.log(JSON.stringify(NE.runningConfig(hw))); console.log(JSON.stringify(hw.savedConfig)); }
  o = X(hw, 'reboot'); R['华为 配置和保存一致 → 直接确认重启'] = /System will reboot! Continue \? \[y\/n\]:/.test(o) && !/Warning/.test(o); X(hw, 'n');
  XS(hw, ['system-view', 'vlan 30', 'quit', 'return', 'reboot', 'y', 'y']);
  R['华为 答 y 先保存再重启：vlan 30 保留'] = /30/.test(run(hw).split('\n').filter((l) => /^vlan/.test(l)).join(' '));
  XS(hw, ['system-view', 'interface LoopBack0', 'ip address 2.2.2.2 32', 'quit', 'return', 'reboot', 'n', 'y']);
  R['华为 不保存重启：新建的 LoopBack0 去掉'] = !hw.ports.some((p) => p.name === 'LoopBack0') && !/LoopBack0/.test(run(hw));
  XS(hw, ['reset saved-configuration', 'y']);
  R['华为 reset saved-configuration 后无保存文件'] = /does not exist/.test(X(hw, 'display saved-configuration'));
  // ---------- H3C ----------
  const h3 = NE.Net.addDevice('S5130', 300, 0);
  XS(h3, ['system-view', 'sysname H3', 'vlan 10', 'quit', 'return']);
  o = X(h3, 'reboot');
  R['H3C reboot 原文：Start to check configuration… / save current configuration? [Y/N]:'] = /Start to check configuration with next startup configuration file, please wait\.+DONE!/.test(o) && /Current configuration may be lost after the reboot, save current configuration\? \[Y\/N\]:/.test(o);
  o = X(h3, 'y'); R['H3C 答 Y 后：This command will reboot the device. Continue? [Y/N]:'] = /This command will reboot the device\. Continue\? \[Y\/N\]:/.test(o);
  o = X(h3, 'y'); R['H3C 重启原文 Now rebooting, please wait... 且 vlan 10 保留'] = /Now rebooting, please wait\.\.\./.test(o) && /vlan 10/.test(run(h3) + X(h3, 'display current-configuration'));
  XS(h3, ['system-view', 'vlan 40', 'quit', 'return', 'reboot', 'n', 'y']);
  R['H3C 不保存重启：vlan 40 丢失'] = !/vlan 40/.test(X(h3, 'display current-configuration'));
  R['H3C display saved-configuration 有 vlan 10'] = /vlan 10/.test(X(h3, 'display saved-configuration'));
  // ---------- 思科 IOS ----------
  const ci = NE.Net.addDevice('ISR4331', 0, 400);
  XS(ci, ['enable', 'configure terminal', 'hostname R1', 'interface GigabitEthernet0/0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'end', 'write memory']);
  R['思科 show startup-config 有接口地址'] = /ip address 192\.168\.1\.1 255\.255\.255\.0/.test(X(ci, 'show startup-config'));
  XS(ci, ['configure terminal', 'interface Loopback0', 'ip address 1.1.1.1 255.255.255.255', 'end']);
  const pr = (d) => (d.cisco && d.cisco.pending && d.cisco.pending.prompt) || '';
  if (process.env.DBG) console.log('ST', JSON.stringify(ci.cisco.startup.map((x) => x.cmd)), JSON.stringify(ci.loopbacks));
  X(ci, 'reload'); o = pr(ci); R['思科 有改动 reload 先问 Save? [yes/no]'] = /System configuration has been modified\. Save\? \[yes\/no\]:/.test(o);
  X(ci, 'no'); o = pr(ci); R['思科 再问 Proceed with reload? [confirm]'] = /Proceed with reload\? \[confirm\]/.test(o);
  X(ci, '');
  const rc = X(ci, 'show running-config'); if (process.env.DBG) console.log('PORTS', JSON.stringify(ci.ports[5]), (rc.match(/interface Loop[^\n]*\n[^\n]*/) || [''])[0], JSON.stringify(ci.cisco.mode), JSON.stringify(ci.cisco.pending));
  R['思科 不保存 reload：Loopback0 丢失、G0/0/0 地址保留'] = !/Loopback0/.test(rc) && /192\.168\.1\.1/.test(rc);
  // ---------- ASA ----------
  const fw = NE.Net.addDevice('ASA5506', 300, 400);
  XS(fw, ['enable', '', 'configure terminal', 'hostname FW1', 'write memory', 'interface GigabitEthernet1/2', 'nameif inside', 'end']);
  XS(fw, ['reload', 'no', '']);
  R['ASA 不保存 reload：nameif inside 丢失、hostname 保留'] = !/nameif inside/.test(X(fw, 'show running-config')) && fw.hostname === 'FW1';
  console.log(JSON.stringify(R, null, 1));
  const k = Object.values(R).filter(Boolean).length; console.log(`R9 重启与保存：${k}/${Object.keys(R).length}`);
  process.exit(k === Object.keys(R).length ? 0 : 1);
}, 1500);
