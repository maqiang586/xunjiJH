/* R7 真机对齐：三家报错与提示原文（依据见 HANDOFF 第 1m 节：华为配置指南「接口下配置IP地址不成功」表、eNSP/AR telnet 输出、
 * H3C 命令手册 telnet 示例与知了社区报错原文、Comware 7 save 示例、思科 IOS 常见原文） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
setTimeout(() => {
  const NE = dom.window.NE, N = NE.Net, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).map(String).filter((l) => !/^(\/\/|# 备注)/.test(l));
  const has = (d, c, s) => X(d, c).some((l) => l === s);
  NE.UI.clearAll();
  const hw = N.addDevice('S5700', 0, 0), ar = N.addDevice('AR6121', 0, 0), h3 = N.addDevice('S5130', 0, 0), cs = N.addDevice('C9300', 0, 0), cr = N.addDevice('ISR4331', 0, 0);
  // 华为
  ['system-view', 'interface Vlanif1', 'ip address 10.1.1.1 24', 'quit', 'interface Vlanif2'].forEach((c) => X(hw, c));
  R['华为 同网段冲突：The specified address conflicts with another address.'] = has(hw, 'ip address 10.1.1.2 24', 'Error: The specified address conflicts with another address.');
  R['华为 网络号：The specified IP address is invalid.'] = has(hw, 'ip address 10.2.2.0 24', 'Error: The specified IP address is invalid.');
  R['华为 广播地址：invalid'] = has(hw, 'ip address 10.2.2.255 24', 'Error: The specified IP address is invalid.');
  R['华为 不连续掩码：invalid'] = has(hw, 'ip address 10.2.2.1 255.0.255.0', 'Error: The specified IP address is invalid.');
  R['华为 sub 从地址不算冲突'] = X(hw, 'ip address 10.3.3.1 24').length === 0 && X(hw, 'ip address 10.3.4.1 24 sub').length === 0;
  ['system-view', 'interface GigabitEthernet0/0/0', 'ip address 10.1.1.1 24', 'quit', 'interface GigabitEthernet0/0/1'].forEach((c) => X(ar, c));
  R['华为 AR 127.x：invalid'] = has(ar, 'ip address 127.0.0.1 8', 'Error: The specified IP address is invalid.');
  R['华为 原地址重配不报冲突'] = X(ar, 'quit').length >= 0 && X(ar, 'interface GigabitEthernet0/0/0').length >= 0 && X(ar, 'ip address 10.1.1.2 24').length === 0;
  X(ar, 'return');
  const tl = X(ar, 'telnet 9.9.9.9');
  R['华为 telnet 不可达原文（Press CTRL_] / Trying / Can\'t connect）'] = tl.join('|') === "  Press CTRL_] to quit telnet mode|  Trying 9.9.9.9 ...|  Error: Can't connect to the remote host";
  X(hw, 'quit'); R['华为 undo vlan 1 原文'] = has(hw, 'undo vlan 1', 'Error: The default VLAN cannot be deleted.');
  // H3C
  ['system-view', 'interface Vlan-interface1', 'ip address 10.1.1.1 24', 'quit', 'interface Vlan-interface2'].forEach((c) => X(h3, c));
  R['H3C 同网段冲突：This subnet overlaps with another interface!'] = has(h3, 'ip address 10.1.1.2 24', 'This subnet overlaps with another interface!');
  R['H3C 网络号：Invalid IP address or subnet mask!（R8 补核）'] = has(h3, 'ip address 10.2.2.0 24', 'Invalid IP address or subnet mask!');
  X(h3, 'quit'); R['H3C undo vlan 1：Error: Can\'t delete default VLAN.（R8 补核）'] = has(h3, 'undo vlan 1', "Error: Can't delete default VLAN.");
  X(h3, 'return');
  R['H3C telnet 不可达原文（Trying / Press CTRL+K / Can\'t connect!）'] = X(h3, 'telnet 9.9.9.9').join('|') === "Trying 9.9.9.9 ...|Press CTRL+K to abort|Can't connect to the remote host!";
  R['H3C save 确认原文 [Y/N]'] = X(h3, 'save').join('|') === 'The current configuration will be written to the device. Are you sure? [Y/N]:';
  R['H3C save 文件名提示原文'] = X(h3, 'y').join('|') === 'Please input the file name(*.cfg)[flash:/startup.cfg]|(To leave the existing filename unchanged, press the enter key):';
  R['H3C save 成功原文'] = X(h3, '').join('|') === 'Validating file. Please wait...|Saved the current configuration to mainboard device successfully.';
  R['H3C 不认识命令 % 开头'] = X(h3, 'displya version').some((l) => l === "% Unrecognized command found at '^' position.");
  // 思科
  ['enable', 'configure terminal', 'interface GigabitEthernet0/0/0', 'ip address 10.1.1.1 255.255.255.0', 'exit', 'interface GigabitEthernet0/0/1'].forEach((c) => X(cr, c));
  R['思科 同网段：% 10.1.1.0 overlaps with GigabitEthernet0/0/0'] = has(cr, 'ip address 10.1.1.5 255.255.255.0', '% 10.1.1.0 overlaps with GigabitEthernet0/0/0');
  R['思科 网络号：Bad mask /24 for address'] = has(cr, 'ip address 10.2.2.0 255.255.255.0', 'Bad mask /24 for address 10.2.2.0');
  R['思科 不连续掩码：Bad mask 0xFF00FF00'] = has(cr, 'ip address 10.2.2.1 255.0.255.0', 'Bad mask 0xFF00FF00 for address 10.2.2.1');
  R['思科 127.x：Not a valid host address'] = has(cr, 'ip address 127.0.0.1 255.0.0.0', 'Not a valid host address - 127.0.0.1');
  R['思科 引用未建 ACL 不报错'] = X(cr, 'ip access-group 199 in').length === 0 && /ip access-group 199 in/.test(X(cr, 'do show running-config').join('\n') || NE.execute(cr, 'end') && X(cr, 'show running-config').join('\n'));
  X(cr, 'end');
  R['思科 telnet 不可达原文'] = X(cr, 'telnet 9.9.9.9').join('|') === 'Trying 9.9.9.9 ... |% Connection timed out; remote host not responding';
  R['思科 copy run start 先问目标文件名'] = X(cr, 'copy running-config startup-config').concat(X(cr, '')).join('|').includes('[OK]');
  ['enable', 'configure terminal'].forEach((c) => X(cs, c));
  R['思科 no vlan 1 原文'] = has(cs, 'no vlan 1', '%Default VLAN 1 may not be deleted.');
  X(cs, 'interface GigabitEthernet1/0/2');
  R['思科 access 不存在 VLAN 自动创建提示'] = has(cs, 'switchport access vlan 99', '% Access VLAN does not exist. Creating vlan 99');
  R['思科 二层口配 IP 原文'] = has(cs, 'ip address 1.1.1.1 255.255.255.0', '% IP addresses may not be configured on L2 links.');
  console.log(JSON.stringify(R, null, 1)); const n = Object.values(R).filter(Boolean).length;
  console.log(`R7 三家报错原文对齐：${n}/${Object.keys(R).length}`); process.exit(n === Object.keys(R).length ? 0 : 1);
}, 1500);
