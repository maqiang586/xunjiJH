/* NEX_ERRMSG · 报错触发用例（小哈 2026-12-29，第一批）。只是测试数据。
 * CLI 用例：{ id, area, dev(型号 key), setup[], cmd, expect(正则，预期出现的报错), why }
 *   dev 写 'LAB:<实验id>@<主机名>' = 载入实验后在该设备上敲。
 * UI 用例：{ id, area, ui: (w, ctx) => 触发, expect, why }  ctx 提供 sleep、stubSetItem 等。 */
'use strict';
const SYS = ['system-view'];
module.exports = [
  // ---------- 华为命令行 ----------
  { id: 'HW-01', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'foobar', expect: /Error: Unrecognized command/, why: '拼错命令' },
  { id: 'HW-02', area: '命令行·华为', dev: 'AR6121', setup: SYS, cmd: 'interface', expect: /Error: Incomplete command/, why: '命令没写完' },
  { id: 'HW-03', area: '命令行·华为', dev: 'S5700', setup: SYS, cmd: 'vlan 5000', expect: /Error: Wrong parameter/, why: '参数越界（VLAN 1-4094）' },
  { id: 'HW-04', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'display version extra extra', expect: /Error: (Too many parameters|Unrecognized command|Wrong parameter)/, why: '多余参数' },
  { id: 'HW-05', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'di', expect: /Error: Ambiguous command|Error: Incomplete|Error: Unrecognized/, why: '缩写有歧义' },
  { id: 'HW-06', area: '命令行·华为', dev: 'S5700', setup: [], cmd: 'vlan 10', expect: /Error: Unrecognized command/, why: '在用户视图敲系统视图命令' },
  { id: 'HW-07', area: '命令行·华为', dev: 'AR6121', setup: SYS.concat(['interface GigabitEthernet0/0/1']), cmd: 'ip address 300.1.1.1 24', expect: /Error: (Wrong parameter|The specified IP address is invalid)/, why: '非法 IP' },
  { id: 'HW-08', area: '命令行·华为', dev: 'AR6121', setup: SYS.concat(['interface GigabitEthernet0/0/0', 'ip address 10.1.1.1 24', 'quit', 'interface GigabitEthernet0/0/1']), cmd: 'ip address 10.1.1.2 24', expect: /Error: The specified (IP )?address conflicts/, why: '同网段冲突' },
  { id: 'HW-09', area: '命令行·华为', dev: 'S5700', setup: SYS, cmd: 'undo vlan 1', expect: /Error: The default VLAN cannot be deleted/, why: '删缺省 VLAN' },
  { id: 'HW-10', area: '命令行·华为', dev: 'AR6121', setup: SYS.concat(['interface GigabitEthernet0/0/1']), cmd: 'traffic-filter inbound acl 3999', expect: /does not exist|Error/, why: '引用不存在的 ACL' },
  { id: 'HW-11', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'display ospf peer', expect: /OSPF|not enabled|does not exist/i, why: '没开 OSPF 就查邻居' },
  { id: 'HW-12', area: '命令行·华为', dev: 'AR6121', setup: SYS.concat(['interface GigabitEthernet0/0/1']), cmd: 'ipv6 address 2001:db8::1 64', expect: /IPv6 is not enabled|Error/, why: '没开全局 ipv6 就配地址' },
  { id: 'HW-13', area: '命令行·华为', dev: 'S3700', setup: SYS, cmd: 'interface GigabitEthernet0/0/1.10', expect: /sub-interface is not supported|Error/, why: '二层交换机建子接口' },
  { id: 'HW-14', area: '命令行·华为', dev: 'S3700', setup: SYS, cmd: 'rip 1', expect: /RIP is not supported|Error/, why: '二层交换机开 RIP' },
  { id: 'HW-15', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'delete nofile.cfg', expect: /The file does not exist|Error/, why: '删不存在的文件' },
  { id: 'HW-16', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'save abc.txt', expect: /The file name is invalid|Error/, why: '保存文件扩展名不对' },
  { id: 'HW-17', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'telnet 9.9.9.9', expect: /Can'?t connect|Can not connect|Failed to connect/, why: 'telnet 不可达地址' },
  { id: 'HW-18', area: '命令行·华为', dev: 'AR6121', setup: [], cmd: 'display ip pool name nope', expect: /does not exist|Error/, why: '查不存在的地址池' },
  { id: 'HW-19', area: '命令行·华为', dev: 'AR6121', setup: SYS.concat(['ipsec policy p1 10 isakmp']), cmd: 'ike-peer nope', expect: /IKE peer nope does not exist|Error/, why: '引用不存在的 IKE 对端' },
  { id: 'HW-20', area: '命令行·华为', dev: 'AR6121', setup: SYS.concat(['acl 2000', 'quit', 'interface GigabitEthernet0/0/1']), cmd: 'nat outbound 2000 address-group 9', expect: /address-group 9 does not exist|Error/, why: '引用不存在的地址池组' },
  { id: 'HW-21', area: '命令行·华为', dev: 'S5700', setup: [], cmd: 'display vlan 77', expect: /The VLAN does not exist|Error/, why: '查不存在的 VLAN' },
  { id: 'HW-22', area: '命令行·华为', dev: 'S5700', setup: SYS, cmd: 'interface Eth-Trunk', expect: /Error/, why: 'Eth-Trunk 没写编号' },
  { id: 'HW-23', area: '命令行·华为', dev: 'AR6121', setup: SYS.concat(['interface GigabitEthernet0/0/1']), cmd: 'ip address 10.2.2.0 24', expect: /The specified IP address is invalid/, why: '用网络号当地址' },
  // ---------- 华三 ----------
  { id: 'H3-01', area: '命令行·华三', dev: 'S5130', setup: [], cmd: 'displya version', expect: /% Unrecognized command/, why: '拼错命令' },
  { id: 'H3-02', area: '命令行·华三', dev: 'S5130', setup: SYS, cmd: 'vlan 5000', expect: /Wrong parameter|Error|%/, why: '参数越界' },
  { id: 'H3-03', area: '命令行·华三', dev: 'S5130', setup: SYS, cmd: 'undo vlan 1', expect: /Can't delete default VLAN/, why: '删缺省 VLAN' },
  { id: 'H3-04', area: '命令行·华三', dev: 'S5130', setup: SYS.concat(['interface Vlan-interface1', 'ip address 10.1.1.1 24', 'quit', 'interface Vlan-interface2']), cmd: 'ip address 10.1.1.2 24', expect: /overlaps with another interface/, why: '同网段冲突' },
  // ---------- 思科 ----------
  { id: 'CS-01', area: '命令行·思科', dev: 'ISR4331', setup: ['enable'], cmd: 'foobar', expect: /% (Invalid input|Unrecognized command)/, why: '拼错命令' },
  { id: 'CS-02', area: '命令行·思科', dev: 'ISR4331', setup: ['enable'], cmd: 'show', expect: /% Incomplete command/, why: '命令没写完' },
  { id: 'CS-03', area: '命令行·思科', dev: 'ISR4331', setup: ['enable'], cmd: 'c', expect: /% Ambiguous command/, why: '缩写有歧义' },
  { id: 'CS-04', area: '命令行·思科', dev: 'ISR4331', setup: ['enable', 'configure terminal'], cmd: 'interface Foo0/0', expect: /%Invalid interface|% Invalid input/, why: '接口名不存在' },
  { id: 'CS-05', area: '命令行·思科', dev: 'ISR4331', setup: [], cmd: 'configure terminal', expect: /% Invalid input|%/, why: '用户模式进配置模式（没 enable）' },
  { id: 'CS-06', area: '命令行·思科', dev: 'ISR4331', setup: ['enable', 'configure terminal', 'interface GigabitEthernet0/0/0', 'ip address 10.1.1.1 255.255.255.0', 'exit', 'interface GigabitEthernet0/0/1'], cmd: 'ip address 10.1.1.5 255.255.255.0', expect: /overlaps with GigabitEthernet0\/0\/0/, why: '同网段冲突' },
  { id: 'CS-07', area: '命令行·思科', dev: 'ISR4331', setup: ['enable', 'configure terminal'], cmd: 'ip route 1.1.1.0 255.255.255.0 0.0.0.0', expect: /%Invalid next hop|%/, why: '非法下一跳' },
  { id: 'CS-08', area: '命令行·思科', dev: 'ISR4331', setup: ['enable', 'configure terminal', 'interface GigabitEthernet0/0/1'], cmd: 'ip address 10.2.2.0 255.255.255.0', expect: /Bad mask/, why: '用网络号当地址' },
  // ---------- 电脑 / Linux ----------
  { id: 'PC-01', area: '命令行·电脑', dev: 'PC', setup: [], cmd: 'foobar', expect: /不是内部或外部命令|not recognized|不认识|Unknown|未知/, why: '拼错命令' },
  { id: 'PC-02', area: '命令行·电脑', dev: 'PC', setup: [], cmd: 'ping 1.1.1.1', expect: /失败原因|未配置|没有配置|General failure|unreachable/i, why: '没配 IP 就 ping' },
  { id: 'PC-03', area: '命令行·电脑', dev: 'PC', setup: [], cmd: 'ipconfig /renew', expect: /DHCP|没有找到/, why: '没有 DHCP 服务器' },
  { id: 'PC-04', area: '命令行·电脑', dev: 'PC', setup: [], cmd: 'ping 999.1.1.1', expect: /无效|invalid|could not find|找不到|不是合法|Ping request could not find/i, why: '非法地址' },
  { id: 'PC-05', area: '命令行·电脑', dev: 'PC', setup: [], cmd: 'ping www.lab.cn', expect: /could not find host|DNS|找不到|无法解析/i, why: '没配 DNS 就 ping 域名' },
  { id: 'LX-01', area: '命令行·Linux', dev: 'LAB:linux-srv@SRV1', setup: [], cmd: 'foobar', expect: /command not found/, why: '拼错命令' },
  { id: 'LX-02', area: '命令行·Linux', dev: 'LAB:linux-srv@SRV1', setup: [], cmd: 'cat /nope', expect: /No such file/, why: '读不存在的文件' },
  { id: 'LX-03', area: '命令行·Linux', dev: 'LAB:linux-srv@SRV1', setup: [], cmd: 'systemctl start nope', expect: /not found|Failed/, why: '启动不存在的服务' },
  // ---------- ping 失败原因（网络层） ----------
  { id: 'NET-01', area: 'ping 失败原因', dev: 'LAB:static@PC1', setup: [], cmd: 'ping 192.168.2.10', expect: /失败原因：/, why: '没有路由' },
  { id: 'NET-02', area: 'ping 失败原因', dev: 'LAB:fault-acl@PC1', setup: [], cmd: 'ping 192.168.2.100', expect: /ACL/, why: 'ACL 拒绝' },
  { id: 'NET-03', area: 'ping 失败原因', dev: 'LAB:fault-trunk@PC1', setup: [], cmd: 'ping 192.168.1.20', expect: /VLAN|Trunk|trunk|放行/, why: 'Trunk 没放行 VLAN' },
  { id: 'NET-04', area: 'ping 失败原因', dev: 'LAB:fault-fw@PC1', setup: [], cmd: 'ping 10.1.1.10', expect: /安全区域|zone/i, why: '防火墙接口没加区域' },
  { id: 'NET-05', area: 'ping 失败原因', dev: 'LAB:fault-ospf@PC1', setup: [], cmd: 'ping 192.168.2.10', expect: /路由|OSPF|区域/, why: 'OSPF 区域不一致' },
  // ---------- 界面提示 ----------
  { id: 'UI-01', area: '界面·图库', ui: (w) => { w.NE.UI.clearAll(); return w.NEX_TOPO.saveCurrent('x'); }, expect: /画布是空的，先搭点东西再保存/, why: '空画布保存' },
  { id: 'UI-02', area: '界面·图库', ui: (w) => { w.NEX_TOPO.list().forEach((t) => w.NEX_TOPO.remove(t.id)); return w.NEX_TOPO.exportAll(); }, expect: /图库里还没有拓扑/, why: '图库为空时全部导出' },
  { id: 'UI-03', area: '界面·图库', ui: (w, c) => { w.NE.UI.loadLab('static'); c.stubSetItem(); return w.NEX_TOPO.saveCurrent('满'); }, expect: /浏览器存储满了/, why: '浏览器存储满' },
  { id: 'UI-04', area: '界面·图库', ui: (w) => { w.NE.UI.loadLab('static'); w.NE.UI.persist(); const raw = JSON.parse(w.localStorage.getItem(w.NE.UI.LS_KEY)); delete raw.devices[0].ports; const t = { name: '坏', note: '', time: '2026-12-29 10:00', data: raw }; w.NEX_TOPO.importText(JSON.stringify({ format: 'nex-topo', version: 2, topologies: [t] }), 'bad.nettopo.json', true); const id = w.NEX_TOPO.list()[0].id; return w.NEX_TOPO.load(id); }, expect: /读不出来|打开出错/, why: '打开损坏的拓扑' },
  { id: 'UI-05', area: '界面·导入', ui: (w) => w.NEX_TOPO.importText('%%%garbage%%%', 'bad.nettopo.json'), expect: /没找到能识别|读不出|不是拓扑文件/, why: '拓扑文件选成乱码' },
  { id: 'UI-06', area: '界面·导入', ui: (w) => { w.NE.UI.clearAll(); return w.NE.UI.importConfigText('', 'empty.txt'); }, expect: /文件里没找到能识别的配置/, why: '导入空配置' },
  { id: 'UI-07', area: '界面·导入', ui: (w) => { w.NE.UI.clearAll(); return w.NE.UI.importConfigText('sysname X\n', 'nohead.txt'); }, expect: /表头/, why: '配置缺「设备：名字（型号）」表头' },
  { id: 'UI-08', area: '界面·连线', ui: (w) => { w.NE.UI.clearAll(); const N = w.NE.Net; const a = N.addDevice('AR6121', 0, 0), b = N.addDevice('AR6121', 300, 0), c = N.addDevice('AR6121', 600, 0); N.addCable(a, a.ports[0], b, b.ports[0]); return N.addCable(a, a.ports[0], c, c.ports[0]); }, expect: /已被占用|已经连着线|占用/, why: '接到已占用的口' },
  { id: 'UI-09', area: '界面·实验', ui: (w) => w.NEX.applyAnswer('linux-srv'), expect: /这个实验没有成品配置/, why: '没有成品配置的实验点一键载入' },
  { id: 'UI-11', area: '界面·工具条', ui: (w) => { w.NE.UI.clearAll(); const b = w.document.querySelector('[data-act="save"]'); b && b.click(); return b ? 'clicked' : 'no button'; }, expect: /当前没有设备可导出/, why: '空画布点「导出配置」' },
  { id: 'UI-12', area: '界面·设备', ui: (w) => { w.NE.UI.loadLab('static'); const d = w.NE.Net.devices[0]; w.NEX_EDIT.openDevice(d); const n = w.document.getElementById('ndName'); if (!n) return 'no dialog'; n.value = '  '; w.document.getElementById('ndSave').click(); return 'saved'; }, expect: /设备名不能为空/, why: '设备详情里把名字清空保存' },
  { id: 'UI-13', area: '界面·设备', ui: (w) => { w.NE.UI.loadLab('static'); const d = w.NE.Net.devices[0]; w.NEX_EDIT.openDevice(d); const n = w.document.getElementById('ndName'); if (!n) return 'no dialog'; n.value = 'R 1'; w.document.getElementById('ndSave').click(); return 'saved'; }, expect: /设备名不能有空格/, why: '设备名带空格' },
  { id: 'UI-10', area: '界面·图库', ui: (w) => w.NEX_TOPO.exportAll && (w.NE.UI.clearAll(), w.NEX_TOPO.saveCurrent('')), expect: /画布是空的/, why: '空画布、空名字保存' }
];
