/* 命令缺口探测：每条命令在对应设备、对应视图里真敲一遍，看认不认。
 * 用法：node cmd_gap.js → 生成 cmd_gap.csv / cmd_gap.json */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const dom = new JSDOM(fs.readFileSync(path.join(__dirname, '../dist/网络设备模拟器.html'), 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
const w = dom.window;

/* ---------------- 视图进入方式 ---------------- */
const HW = {
  '用户视图': [], '系统视图': ['system-view'],
  '接口视图(交换)': ['system-view', 'interface GigabitEthernet0/0/1'],
  '接口视图(路由)': ['system-view', 'interface GigabitEthernet0/0/1'],
  'VLAN视图': ['system-view', 'vlan 10'], 'Vlanif视图': ['system-view', 'vlan 10', 'quit', 'interface Vlanif10'],
  'Eth-Trunk视图': ['system-view', 'interface Eth-Trunk1'], '子接口视图': ['system-view', 'interface GigabitEthernet0/0/1.10'],
  'OSPF视图': ['system-view', 'ospf 1'], 'OSPF区域视图': ['system-view', 'ospf 1', 'area 0'], 'RIP视图': ['system-view', 'rip 1'],
  'BGP视图': ['system-view', 'bgp 100'], 'ACL视图(高级)': ['system-view', 'acl 3000'], 'ACL视图(基本)': ['system-view', 'acl 2000'],
  '地址池视图': ['system-view', 'dhcp enable', 'ip pool p1'], 'AAA视图': ['system-view', 'aaa'], 'VTY视图': ['system-view', 'user-interface vty 0 4'],
  '安全区域视图': ['system-view', 'firewall zone trust'], '安全策略规则视图': ['system-view', 'security-policy', 'rule name r1'],
  'NAT策略规则视图': ['system-view', 'nat-policy', 'rule name n1'], 'IPsec提议视图': ['system-view', 'ipsec proposal p1'],
  'IKE对端视图': ['system-view', 'ike peer pe1'], 'MSTP域视图': ['system-view', 'stp region-configuration'], '端口组视图': ['system-view', 'port-group 1']
};
const H3 = {
  '用户视图': [], '系统视图': ['system-view'], '接口视图': ['system-view', 'interface GigabitEthernet1/0/1'],
  'VLAN视图': ['system-view', 'vlan 10'], 'Vlan-interface视图': ['system-view', 'vlan 10', 'quit', 'interface Vlan-interface10'],
  '聚合口视图': ['system-view', 'interface Bridge-Aggregation1'], 'OSPF视图': ['system-view', 'ospf 1'], 'OSPF区域视图': ['system-view', 'ospf 1', 'area 0'],
  'RIP视图': ['system-view', 'rip 1'], 'ACL视图(高级)': ['system-view', 'acl advanced 3000'], 'ACL视图(基本)': ['system-view', 'acl basic 2000'],
  '地址池视图': ['system-view', 'dhcp enable', 'dhcp server ip-pool p1'], '本地用户视图': ['system-view', 'local-user admin class manage'],
  'VTY视图': ['system-view', 'line vty 0 63'], 'MSTP域视图': ['system-view', 'stp region-configuration']
};
const CI = {
  '用户模式': [], '特权模式': ['enable'], '全局配置': ['enable', 'configure terminal'],
  '接口配置(交换)': ['enable', 'configure terminal', 'interface GigabitEthernet1/0/1'], '接口配置(路由)': ['enable', 'configure terminal', 'interface GigabitEthernet0/0/0'],
  '子接口配置': ['enable', 'configure terminal', 'interface GigabitEthernet0/0/0.10'], 'SVI配置': ['enable', 'configure terminal', 'interface Vlan10'],
  'VLAN配置': ['enable', 'configure terminal', 'vlan 10'], 'Port-channel配置': ['enable', 'configure terminal', 'interface Port-channel1'],
  'OSPF配置': ['enable', 'configure terminal', 'router ospf 1'], 'RIP配置': ['enable', 'configure terminal', 'router rip'], 'EIGRP配置': ['enable', 'configure terminal', 'router eigrp 100'],
  'BGP配置': ['enable', 'configure terminal', 'router bgp 100'], 'DHCP池配置': ['enable', 'configure terminal', 'ip dhcp pool P1'],
  '扩展ACL配置': ['enable', 'configure terminal', 'ip access-list extended A1'], '标准ACL配置': ['enable', 'configure terminal', 'ip access-list standard S1'],
  'Line配置': ['enable', 'configure terminal', 'line vty 0 4'], 'Console配置': ['enable', 'configure terminal', 'line console 0'],
  'ASA全局配置': ['enable', 'configure terminal'], 'ASA接口配置': ['enable', 'configure terminal', 'interface GigabitEthernet1/1'], 'ASA对象配置': ['enable', 'configure terminal', 'object network WEB']
};

/* ---------------- 命令清单（考证常用 + 现网常用） ---------------- */
// [设备, 视图, 命令, 分类]
const L = [];
const add = (dev, views, view, list, cat) => list.forEach((c) => L.push({ vendor: views === HW ? '华为' : views === H3 ? 'H3C' : '思科', dev, view, setup: views[view], cmd: c, cat }));
// 华为
add('S5700', HW, '用户视图', ['display version', 'display current-configuration', 'display saved-configuration', 'display interface brief', 'display ip interface brief', 'display vlan', 'display mac-address', 'display arp', 'display ip routing-table', 'display stp brief', 'display eth-trunk', 'display device', 'display clock', 'display users', 'display history-command', 'display cpu-usage', 'display memory-usage', 'display logbuffer', 'display lldp neighbor brief', 'display port vlan', 'save', 'reboot', 'reset saved-configuration', 'ping 127.0.0.1', 'tracert 127.0.0.1', 'telnet 127.0.0.1', 'stelnet 127.0.0.1', 'dir', 'clock datetime 10:00:00 2026-12-22', 'language-mode chinese'], '查看/维护');
add('S5700', HW, '系统视图', ['sysname SW1', 'vlan batch 10 20', 'undo vlan 20', 'interface range GigabitEthernet0/0/1 to GigabitEthernet0/0/4', 'stp mode rstp', 'stp mode mstp', 'stp priority 4096', 'stp root primary', 'stp enable', 'stp edged-port default', 'stp bpdu-protection', 'lldp enable', 'dhcp enable', 'ip route-static 0.0.0.0 0 192.168.1.1', 'ip route-static 10.0.0.0 255.0.0.0 NULL0', 'telnet server enable', 'stelnet server enable', 'ssh user admin authentication-type password', 'rsa local-key-pair create', 'snmp-agent', 'snmp-agent community read public', 'snmp-agent sys-info version v2c', 'ntp-service unicast-server 1.1.1.1', 'info-center loghost 10.1.1.1', 'clock timezone BJ add 08:00:00', 'header login information "hello"', 'mac-address aging-time 300', 'mac-address static 0001-0002-0003 GigabitEthernet0/0/1 vlan 10', 'arp static 192.168.1.10 0001-0002-0003', 'port-group 1', 'ipv6', 'user-interface console 0', 'user-interface vty 0 4', 'aaa', 'acl 3000', 'acl name web advance', 'traffic-filter vlan 10 inbound acl 3000', 'vlan 10', 'interface Vlanif10', 'interface Eth-Trunk1', 'interface LoopBack0', 'ospf 1 router-id 1.1.1.1', 'rip 1', 'bgp 100', 'ip pool p1', 'vrrp recover-delay 10', 'loopback-detect enable', 'storm-control', 'dhcp snooping enable', 'arp anti-attack check user-bind enable', 'stp region-configuration', 'display this', 'return'], '全局配置');
add('S5700', HW, '接口视图(交换)', ['description To-PC', 'shutdown', 'undo shutdown', 'port link-type access', 'port default vlan 10', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'port trunk allow-pass vlan all', 'port trunk pvid vlan 10', 'port link-type hybrid', 'port hybrid untagged vlan 10', 'port hybrid tagged vlan 20', 'port hybrid pvid vlan 10', 'eth-trunk 1', 'stp edged-port enable', 'stp disable', 'stp cost 100', 'port-security enable', 'port-security max-mac-num 2', 'port-security mac-address sticky', 'port-isolate enable', 'speed 100', 'duplex full', 'undo negotiation auto', 'jumboframe enable 9216', 'storm-control broadcast min-rate 100 max-rate 200', 'traffic-filter inbound acl 3000', 'dhcp snooping trusted', 'loopback-detect enable', 'qos lr outbound cir 10240', 'voice-vlan 100 enable', 'lldp enable', 'display this'], '二层接口');
add('S5700', HW, 'VLAN视图', ['description Office', 'name Office', 'port GigabitEthernet0/0/5', 'mux-vlan', 'display this'], 'VLAN');
add('S5700', HW, 'Vlanif视图', ['ip address 192.168.10.1 255.255.255.0', 'ip address 192.168.11.1 24 sub', 'dhcp select global', 'dhcp select interface', 'dhcp select relay', 'dhcp relay server-ip 10.1.1.1', 'vrrp vrid 1 virtual-ip 192.168.10.254', 'vrrp vrid 1 priority 120', 'vrrp vrid 1 preempt-mode timer delay 20', 'vrrp vrid 1 track interface GigabitEthernet0/0/24 reduced 30', 'ospf cost 10', 'ipv6 enable', 'ipv6 address 2001::1 64', 'arp-proxy enable', 'display this'], '三层接口');
add('S5700', HW, 'Eth-Trunk视图', ['mode lacp', 'mode lacp-static', 'mode manual load-balance', 'trunkport GigabitEthernet0/0/1 to 0/0/2', 'max active-linknumber 2', 'lacp priority 100', 'load-balance src-dst-ip', 'port link-type trunk', 'port trunk allow-pass vlan all', 'display this'], '链路聚合');
add('AR6121', HW, '接口视图(路由)', ['ip address 10.0.0.1 255.255.255.252', 'ip address 10.0.0.1 30', 'undo portswitch', 'nat outbound 2000', 'nat outbound 2000 address-group 1', 'nat server protocol tcp global current-interface 80 inside 192.168.1.100 80', 'nat static global 1.1.1.1 inside 192.168.1.1', 'ospf cost 10', 'ospf network-type p2p', 'ospf authentication-mode md5 1 cipher Huawei@123', 'ospf timer hello 5', 'rip version 2', 'rip summary-address 10.0.0.0 255.0.0.0', 'dhcp select interface', 'dhcp server dns-list 8.8.8.8', 'ipsec policy pol1', 'traffic-filter inbound acl 3000', 'ip address dhcp-alloc', 'mtu 1400', 'pppoe-client dial-bundle-number 1', 'display this'], '三层接口');
add('AR6121', HW, '子接口视图', ['dot1q termination vid 10', 'ip address 192.168.10.254 24', 'arp broadcast enable', 'display this'], '单臂路由');
add('AR6121', HW, '系统视图', ['nat address-group 1 200.1.1.10 200.1.1.20', 'ip route-static 0.0.0.0 0 10.0.0.2 preference 70', 'ip route-static 192.168.0.0 16 10.0.0.2 track bfd-session b1', 'ip ip-prefix P1 permit 10.0.0.0 8', 'route-policy RP permit node 10', 'bfd', 'ipsec proposal p1', 'ike proposal 1', 'ike peer pe1', 'ipsec policy pol1 10 isakmp', 'interface Tunnel0/0/0', 'interface Dialer1', 'dhcp server ip-pool p1', 'ospf 1', 'ipv6 route-static :: 0 2001::2'], '路由/VPN');
add('AR6121', HW, 'OSPF视图', ['area 0', 'area 1 stub', 'import-route static', 'import-route direct', 'default-route-advertise always', 'silent-interface GigabitEthernet0/0/1', 'preference 20', 'bandwidth-reference 1000', 'filter-policy 2000 import', 'display this'], 'OSPF');
add('AR6121', HW, 'OSPF区域视图', ['network 10.0.0.0 0.0.0.255', 'authentication-mode md5 1 cipher Huawei@123', 'abr-summary 10.0.0.0 255.255.0.0', 'stub', 'nssa', 'display this'], 'OSPF');
add('AR6121', HW, 'RIP视图', ['version 2', 'network 10.0.0.0', 'undo summary', 'silent-interface GigabitEthernet0/0/1', 'import-route static', 'default-route originate', 'display this'], 'RIP');
add('AR6121', HW, 'BGP视图', ['router-id 1.1.1.1', 'peer 10.0.0.2 as-number 200', 'network 192.168.1.0 24', 'import-route direct', 'display this'], 'BGP');
add('AR6121', HW, 'ACL视图(高级)', ['rule 5 permit ip source 192.168.1.0 0.0.0.255 destination 10.0.0.0 0.0.0.255', 'rule 10 deny tcp destination-port eq 80', 'rule 15 deny icmp', 'rule 20 permit udp destination-port eq 53', 'rule 25 deny ip source 192.168.2.0 0.0.0.255 time-range work', 'description test', 'display this'], 'ACL');
add('AR6121', HW, 'ACL视图(基本)', ['rule 5 permit source 192.168.1.0 0.0.0.255', 'rule 10 deny', 'display this'], 'ACL');
add('AR6121', HW, '地址池视图', ['network 192.168.1.0 mask 255.255.255.0', 'gateway-list 192.168.1.1', 'dns-list 8.8.8.8', 'excluded-ip-address 192.168.1.2 192.168.1.10', 'lease day 1', 'static-bind ip-address 192.168.1.50 mac-address 0001-0002-0003', 'option 43 sub-option 3 ascii 10.1.1.1', 'display this'], 'DHCP');
add('AR6121', HW, 'AAA视图', ['local-user admin password irreversible-cipher Admin@123', 'local-user admin privilege level 15', 'local-user admin service-type telnet ssh', 'authentication-scheme a1', 'domain d1', 'display this'], '管理');
add('AR6121', HW, 'VTY视图', ['authentication-mode aaa', 'authentication-mode password', 'set authentication password cipher Huawei@123', 'user privilege level 15', 'protocol inbound ssh', 'protocol inbound all', 'idle-timeout 10', 'acl 2000 inbound', 'display this'], '管理');
add('AR6121', HW, 'IPsec提议视图', ['esp authentication-algorithm sha2-256', 'esp encryption-algorithm aes-128', 'transform esp', 'display this'], 'IPsec');
add('AR6121', HW, 'IKE对端视图', ['pre-shared-key cipher Huawei@123', 'remote-address 200.1.1.2', 'ike-proposal 1', 'display this'], 'IPsec');
add('AR6121', HW, '用户视图', ['display nat session all', 'display nat address-group', 'display ospf peer brief', 'display ospf lsdb', 'display ospf routing', 'display ospf interface', 'display rip 1 route', 'display ip pool', 'display dhcp server statistics', 'display acl all', 'display vrrp brief', 'display ike sa', 'display ipsec sa', 'display bgp peer', 'display ipv6 routing-table', 'display ip routing-table protocol ospf', 'display ip routing-table 10.0.0.1', 'display interface GigabitEthernet0/0/1', 'reset ip ospf process', 'debugging ip packet', 'undo debugging all', 'terminal monitor'], '查看/维护');
add('S5700', HW, 'MSTP域视图', ['region-name RG1', 'revision-level 1', 'instance 1 vlan 10 20', 'active region-configuration', 'display this'], 'STP');
add('S5700', HW, '端口组视图', ['group-member GigabitEthernet0/0/1 to GigabitEthernet0/0/4', 'port link-type access', 'port default vlan 10', 'display this'], '二层接口');
add('USG6000V', HW, '系统视图', ['firewall zone trust', 'firewall zone name office', 'security-policy', 'nat-policy', 'firewall session aging-time tcp 600', 'firewall detect ftp', 'display firewall session table', 'display security-policy rule all', 'display zone'], '防火墙');
add('USG6000V', HW, '安全区域视图', ['add interface GigabitEthernet1/0/1', 'set priority 85', 'display this'], '防火墙');
add('USG6000V', HW, '安全策略规则视图', ['source-zone trust', 'destination-zone untrust', 'source-address 192.168.1.0 24', 'destination-address 10.0.0.0 mask 255.0.0.0', 'service http', 'service icmp', 'action permit', 'action deny', 'application app HTTP', 'display this'], '防火墙');
add('USG6000V', HW, 'NAT策略规则视图', ['source-zone trust', 'destination-zone untrust', 'source-address 192.168.1.0 24', 'action source-nat easy-ip', 'action source-nat address-group g1', 'display this'], '防火墙');
// H3C
add('S5130', H3, '用户视图', ['display version', 'display current-configuration', 'display interface brief', 'display ip interface brief', 'display vlan', 'display vlan brief', 'display mac-address', 'display arp', 'display ip routing-table', 'display stp brief', 'display link-aggregation summary', 'display link-aggregation verbose', 'display device', 'display clock', 'display lldp neighbor-information list', 'display ospf peer', 'display rip', 'display dhcp server ip-in-use', 'display acl all', 'display vrrp', 'display this', 'save force', 'save', 'reboot', 'ping 127.0.0.1', 'tracert 127.0.0.1', 'telnet 127.0.0.1', 'ssh2 127.0.0.1', 'dir', 'reset saved-configuration'], '查看/维护');
add('S5130', H3, '系统视图', ['sysname H3C-SW1', 'vlan 10', 'vlan 20 to 30', 'undo vlan 20', 'interface range GigabitEthernet1/0/1 to GigabitEthernet1/0/4', 'interface Vlan-interface10', 'interface Bridge-Aggregation1', 'interface LoopBack0', 'stp global enable', 'stp mode rstp', 'stp priority 4096', 'stp root primary', 'stp bpdu-protection', 'lldp global enable', 'dhcp enable', 'dhcp server ip-pool p1', 'ip route-static 0.0.0.0 0 192.168.1.1', 'ip route-static 10.0.0.0 8 NULL0', 'telnet server enable', 'ssh server enable', 'public-key local create rsa', 'local-user admin class manage', 'line vty 0 63', 'line class vty', 'user-interface vty 0 63', 'acl advanced 3000', 'acl basic 2000', 'acl number 3000', 'ospf 1 router-id 1.1.1.1', 'rip 1', 'bgp 100', 'snmp-agent', 'snmp-agent community read public', 'ntp-service enable', 'info-center loghost 10.1.1.1', 'clock timezone BJ add 08:00:00', 'mac-address timer aging 300', 'arp static 192.168.1.10 0001-0002-0003', 'port-isolate group 1', 'dhcp snooping enable', 'irf member 1 priority 32', 'password-recovery enable', 'return'], '全局配置');
add('S5130', H3, '接口视图', ['description To-PC', 'shutdown', 'undo shutdown', 'port link-mode bridge', 'port link-mode route', 'port link-type access', 'port access vlan 10', 'port link-type trunk', 'port trunk permit vlan 10 20', 'port trunk permit vlan all', 'port trunk pvid vlan 10', 'undo port trunk permit vlan 1', 'port link-type hybrid', 'port hybrid vlan 10 untagged', 'port hybrid pvid vlan 10', 'port link-aggregation group 1', 'stp edged-port', 'stp disable', 'port-security enable', 'port-isolate enable group 1', 'speed 100', 'duplex full', 'jumboframe enable 9216', 'broadcast-suppression 10', 'packet-filter 3000 inbound', 'dhcp snooping trust', 'qos lr outbound cir 10240', 'loopback-detection enable vlan 10', 'display this'], '二层接口');
add('S5130', H3, 'VLAN视图', ['description Office', 'name Office', 'port GigabitEthernet1/0/5', 'display this'], 'VLAN');
add('S5130', H3, 'Vlan-interface视图', ['ip address 192.168.10.1 255.255.255.0', 'ip address 192.168.10.1 24', 'ip address 192.168.11.1 24 sub', 'dhcp select server', 'dhcp select relay', 'dhcp relay server-address 10.1.1.1', 'vrrp vrid 1 virtual-ip 192.168.10.254', 'vrrp vrid 1 priority 120', 'vrrp vrid 1 preempt-mode delay 20', 'ospf cost 10', 'ipv6 address 2001::1 64', 'display this'], '三层接口');
add('S5130', H3, '聚合口视图', ['link-aggregation mode dynamic', 'port link-type trunk', 'port trunk permit vlan all', 'description To-Core', 'display this'], '链路聚合');
add('S5130', H3, 'OSPF视图', ['area 0', 'import-route static', 'import-route direct', 'default-route-advertise always', 'silent-interface Vlan-interface10', 'display this'], 'OSPF');
add('S5130', H3, 'OSPF区域视图', ['network 10.0.0.0 0.0.0.255', 'authentication-mode md5 1 plain H3C', 'stub', 'display this'], 'OSPF');
add('S5130', H3, 'RIP视图', ['version 2', 'network 10.0.0.0', 'undo summary', 'display this'], 'RIP');
add('S5130', H3, 'ACL视图(高级)', ['rule 5 permit ip source 192.168.1.0 0.0.0.255 destination 10.0.0.0 0.0.0.255', 'rule 10 deny tcp destination-port eq 80', 'rule 15 deny icmp', 'display this'], 'ACL');
add('S5130', H3, 'ACL视图(基本)', ['rule 5 permit source 192.168.1.0 0.0.0.255', 'rule 10 deny', 'display this'], 'ACL');
add('S5130', H3, '地址池视图', ['network 192.168.1.0 mask 255.255.255.0', 'network 192.168.1.0 24', 'gateway-list 192.168.1.1', 'dns-list 8.8.8.8', 'forbidden-ip 192.168.1.2 192.168.1.10', 'expired day 1', 'display this'], 'DHCP');
add('S5130', H3, '本地用户视图', ['password simple Admin@123', 'service-type telnet ssh', 'authorization-attribute user-role network-admin', 'display this'], '管理');
add('S5130', H3, 'VTY视图', ['authentication-mode scheme', 'authentication-mode password', 'set authentication password simple H3C', 'user-role network-admin', 'protocol inbound ssh', 'idle-timeout 10', 'display this'], '管理');
add('S5130', H3, 'MSTP域视图', ['region-name RG1', 'instance 1 vlan 10 20', 'active region-configuration', 'display this'], 'STP');
// 思科
add('C9300', CI, '用户模式', ['enable', 'show version', 'ping 127.0.0.1', 'traceroute 127.0.0.1', 'show ip interface brief'], '查看/维护');
add('C9300', CI, '特权模式', ['show running-config', 'show startup-config', 'show version', 'show ip interface brief', 'show interfaces status', 'show interfaces trunk', 'show interfaces GigabitEthernet1/0/1', 'show interfaces GigabitEthernet1/0/1 switchport', 'show vlan brief', 'show mac address-table', 'show arp', 'show ip route', 'show spanning-tree', 'show spanning-tree summary', 'show etherchannel summary', 'show cdp neighbors', 'show lldp neighbors', 'show ip ospf neighbor', 'show ip protocols', 'show ip dhcp binding', 'show access-lists', 'show standby brief', 'show vrrp brief', 'show port-security', 'show clock', 'show users', 'show history', 'copy running-config startup-config', 'write memory', 'reload', 'erase startup-config', 'clock set 10:00:00 22 Dec 2026', 'debug ip ospf adj', 'undebug all', 'terminal monitor', 'ping 127.0.0.1', 'traceroute 127.0.0.1', 'telnet 127.0.0.1', 'ssh -l admin 127.0.0.1', 'configure terminal', 'disable'], '查看/维护');
add('C9300', CI, '全局配置', ['hostname SW1', 'enable secret Cisco123', 'enable password Cisco123', 'service password-encryption', 'no ip domain-lookup', 'ip domain-name lab.local', 'crypto key generate rsa modulus 2048', 'ip ssh version 2', 'username admin privilege 15 secret Cisco123', 'banner motd #hello#', 'vlan 10', 'interface range GigabitEthernet1/0/1 - 4', 'interface Vlan10', 'interface Port-channel1', 'interface Loopback0', 'ip routing', 'ip route 0.0.0.0 0.0.0.0 192.168.1.1', 'ip default-gateway 192.168.1.1', 'spanning-tree mode rapid-pvst', 'spanning-tree mode mst', 'spanning-tree vlan 10 priority 4096', 'spanning-tree vlan 10 root primary', 'spanning-tree portfast default', 'spanning-tree portfast bpduguard default', 'vtp mode transparent', 'vtp domain LAB', 'cdp run', 'lldp run', 'ip dhcp excluded-address 192.168.1.1 192.168.1.10', 'ip dhcp pool P1', 'ip dhcp snooping', 'ip dhcp snooping vlan 10', 'ip access-list extended A1', 'access-list 10 permit 192.168.1.0 0.0.0.255', 'access-list 100 permit tcp any any eq 80', 'router ospf 1', 'router rip', 'router eigrp 100', 'router bgp 100', 'line vty 0 4', 'line console 0', 'snmp-server community public RO', 'ntp server 1.1.1.1', 'logging host 10.1.1.1', 'clock timezone BJ 8', 'mac address-table aging-time 300', 'errdisable recovery cause bpduguard', 'do show ip interface brief', 'end'], '全局配置');
add('C9300', CI, '接口配置(交换)', ['description To-PC', 'shutdown', 'no shutdown', 'switchport mode access', 'switchport access vlan 10', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20', 'switchport trunk allowed vlan add 30', 'switchport trunk native vlan 99', 'switchport trunk encapsulation dot1q', 'switchport nonegotiate', 'switchport voice vlan 100', 'channel-group 1 mode active', 'channel-group 1 mode on', 'channel-group 1 mode desirable', 'spanning-tree portfast', 'spanning-tree bpduguard enable', 'spanning-tree cost 100', 'switchport port-security', 'switchport port-security maximum 2', 'switchport port-security mac-address sticky', 'switchport port-security violation restrict', 'speed 100', 'duplex full', 'no switchport', 'ip address 10.0.0.1 255.255.255.252', 'storm-control broadcast level 10', 'ip dhcp snooping trust', 'ip access-group A1 in', 'do show running-config interface GigabitEthernet1/0/1'], '二层接口');
add('C9300', CI, 'VLAN配置', ['name Office', 'exit'], 'VLAN');
add('C9300', CI, 'SVI配置', ['ip address 192.168.10.1 255.255.255.0', 'no shutdown', 'ip helper-address 10.1.1.1', 'standby 1 ip 192.168.10.254', 'standby 1 priority 120', 'standby 1 preempt', 'vrrp 1 ip 192.168.10.254', 'ip ospf cost 10', 'ipv6 address 2001::1/64'], '三层接口');
add('C9300', CI, 'Port-channel配置', ['switchport mode trunk', 'switchport trunk allowed vlan all', 'description To-Core'], '链路聚合');
add('ISR4331', CI, '接口配置(路由)', ['ip address 10.0.0.1 255.255.255.252', 'no shutdown', 'ip nat inside', 'ip nat outside', 'ip ospf cost 10', 'ip ospf network point-to-point', 'ip ospf authentication message-digest', 'ip ospf message-digest-key 1 md5 Cisco', 'ip ospf hello-interval 5', 'ip helper-address 10.1.1.1', 'ip access-group 100 in', 'crypto map CMAP', 'bandwidth 1000', 'mtu 1400', 'ip address dhcp', 'ipv6 address 2001::1/64', 'ipv6 enable'], '三层接口');
add('ISR4331', CI, '子接口配置', ['encapsulation dot1Q 10', 'ip address 192.168.10.1 255.255.255.0'], '单臂路由');
add('ISR4331', CI, '全局配置', ['ip nat inside source list 1 interface GigabitEthernet0/0/0 overload', 'ip nat inside source static 192.168.1.10 200.1.1.10', 'ip nat inside source static tcp 192.168.1.10 80 200.1.1.10 80', 'ip nat pool P1 200.1.1.10 200.1.1.20 netmask 255.255.255.0', 'ip route 10.0.0.0 255.0.0.0 192.168.1.2 200', 'ipv6 unicast-routing', 'ipv6 route ::/0 2001::2', 'crypto isakmp policy 10', 'crypto isakmp key Cisco123 address 200.1.1.2', 'crypto ipsec transform-set TS esp-aes esp-sha-hmac', 'crypto map CMAP 10 ipsec-isakmp', 'interface Tunnel0', 'route-map RM permit 10', 'ip prefix-list P1 permit 10.0.0.0/8', 'track 1 ip sla 1 reachability', 'ip sla 1'], '路由/VPN');
add('ISR4331', CI, 'OSPF配置', ['router-id 1.1.1.1', 'network 10.0.0.0 0.0.0.255 area 0', 'passive-interface GigabitEthernet0/0/1', 'default-information originate', 'redistribute static subnets', 'redistribute connected subnets', 'area 1 stub', 'area 0 authentication message-digest', 'auto-cost reference-bandwidth 1000'], 'OSPF');
add('ISR4331', CI, 'RIP配置', ['version 2', 'network 10.0.0.0', 'no auto-summary', 'passive-interface GigabitEthernet0/0/1', 'default-information originate'], 'RIP');
add('ISR4331', CI, 'EIGRP配置', ['network 10.0.0.0', 'no auto-summary', 'eigrp router-id 1.1.1.1'], 'EIGRP');
add('ISR4331', CI, 'BGP配置', ['bgp router-id 1.1.1.1', 'neighbor 10.0.0.2 remote-as 200', 'network 192.168.1.0 mask 255.255.255.0'], 'BGP');
add('ISR4331', CI, 'DHCP池配置', ['network 192.168.1.0 255.255.255.0', 'default-router 192.168.1.1', 'dns-server 8.8.8.8', 'lease 1', 'domain-name lab.local', 'option 43 ascii 10.1.1.1'], 'DHCP');
add('ISR4331', CI, '扩展ACL配置', ['permit ip 192.168.1.0 0.0.0.255 10.0.0.0 0.0.0.255', 'deny tcp any any eq 80', 'deny icmp any any', 'permit udp any any eq 53', '10 permit ip any any', 'remark test'], 'ACL');
add('ISR4331', CI, '标准ACL配置', ['permit 192.168.1.0 0.0.0.255', 'deny any'], 'ACL');
add('ISR4331', CI, 'Line配置', ['password Cisco123', 'login', 'login local', 'transport input ssh', 'transport input all', 'exec-timeout 10 0', 'access-class 10 in', 'privilege level 15', 'logging synchronous'], '管理');
add('ISR4331', CI, 'Console配置', ['password Cisco123', 'login', 'logging synchronous', 'exec-timeout 0 0'], '管理');
add('ISR4331', CI, '特权模式', ['show ip nat translations', 'show ip nat statistics', 'show ip ospf neighbor', 'show ip ospf database', 'show ip ospf interface brief', 'show ip rip database', 'show ip eigrp neighbors', 'show ip bgp summary', 'show crypto isakmp sa', 'show crypto ipsec sa', 'show ipv6 route', 'show ip route ospf', 'show ip dhcp pool', 'clear ip nat translation *', 'clear ip ospf process'], '查看/维护');
add('ASA5506', CI, 'ASA全局配置', ['hostname ASA1', 'object network WEB', 'access-list OUTSIDE_IN extended permit tcp any host 172.16.1.10 eq 80', 'access-group OUTSIDE_IN in interface outside', 'route outside 0.0.0.0 0.0.0.0 200.1.1.1', 'nat (inside,outside) dynamic interface', 'policy-map global_policy', 'username admin password Cisco123 privilege 15', 'ssh 192.168.1.0 255.255.255.0 inside', 'http server enable', 'dhcpd address 192.168.1.10-192.168.1.50 inside', 'dhcpd enable inside', 'show running-config', 'show nat', 'show xlate', 'show conn', 'show interface ip brief', 'show route', 'show access-list', 'write memory'], 'ASA');
add('ASA5506', CI, 'ASA接口配置', ['nameif inside', 'security-level 100', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'], 'ASA');
add('ASA5506', CI, 'ASA对象配置', ['host 172.16.1.10', 'subnet 192.168.1.0 255.255.255.0', 'nat (dmz,outside) static 200.1.1.10'], 'ASA');

const PARTIAL = [
  // 2026-12-23：ACL 端口号/ICMP、SNMP、NTP、syslog（func_partial.js）、LACP/PAgP 协商（func_partial.js）、
  // OSPF 邻居事件与调试输出（dbg_t.js）都已实测生效，不再算部分支持。
  // logging synchronous：模拟器的日志本来就不会打断正在输入的命令，效果等同真机打开后的样子。
];
/* 前置条件：真机上这些命令要先有别的配置才会成功（先建 ACL、先给接口配 IP、先把端口改成 trunk …）。
 * 测试时先把前置配好再敲这条命令；pre 从用户视图开始执行并回到用户视图，inview 在进入视图之后、敲命令之前执行。 */
const ACLS = ['system-view', 'acl 3000', 'rule 5 permit ip', 'quit', 'acl 2000', 'rule 5 permit', 'quit', 'return'];
const PRE = [
  [/^display saved-configuration$/, { pre: ['save', 'y', 'vrpcfg.zip'] }],
  [/^(telnet|stelnet) 127\.0\.0\.1$/, { pre: ['system-view', 'telnet server enable', 'stelnet server enable', 'return'] }],
  [/acl (3000|2000)|nat outbound 2000|traffic-filter|^display acl all|filter-policy 2000/, { pre: ACLS.slice(0, -1).concat(['nat address-group 1 200.1.1.10 200.1.1.20', 'return']) }],
  [/^ipsec policy pol1$/, { pre: ['system-view', 'acl 3000', 'rule 5 permit ip', 'quit', 'ipsec proposal p1', 'quit', 'ike peer pe1', 'pre-shared-key cipher Huawei@123', 'remote-address 200.1.1.2', 'quit', 'ipsec policy pol1 10 isakmp', 'security acl 3000', 'proposal p1', 'ike-peer pe1', 'return'] }],
  [/^(display ospf|reset ip ospf)/, { pre: ['system-view', 'ospf 1', 'area 0', 'quit', 'return'] }],
  [/^display rip/, { pre: ['system-view', 'rip 1', 'return'] }],
  [/^display ip pool$/, { pre: ['system-view', 'dhcp enable', 'ip pool p1', 'return'] }],
  [/^display ipv6 routing-table$/, { pre: ['system-view', 'ipv6', 'return'] }],
  [/^display (vlan brief)$/, { pre: ['system-view', 'vlan 10', 'return'] }],
  [/^display (ospf peer|rip|acl all|dhcp server ip-in-use)$/, { pre: [] }],
  [/^ike-proposal 1$/, { pre: ['system-view', 'ike proposal 1', 'return'] }],
  [/^(dhcp select interface|dhcp select (global|server|relay)|dhcp relay|vrrp vrid 1 virtual-ip)/, { pre: ['system-view', 'dhcp enable', 'return'], inview: ['ip address 192.168.10.1 255.255.255.0'] }],
  [/^dhcp server dns-list/, { pre: ['system-view', 'dhcp enable', 'return'], inview: ['ip address 10.0.0.1 255.255.255.0', 'dhcp select interface'] }],
  [/^vrrp vrid 1 (priority|preempt|track)/, { inview: ['ip address 192.168.10.1 255.255.255.0', 'vrrp vrid 1 virtual-ip 192.168.10.254'] }],
  [/^nat server protocol tcp global current-interface/, { inview: ['ip address 200.1.1.1 255.255.255.0'] }],
  [/^port (trunk pvid)/, { inview: ['port link-type trunk'] }],
  [/^port hybrid/, { inview: ['port link-type hybrid'] }],
  [/^port trunk allow-pass vlan all$/, { inview: ['port link-type trunk'], views: ['Eth-Trunk视图'] }],
  [/^set priority 85$/, { setup: ['system-view', 'firewall zone name office'] }],
  [/^ip address 192\.168\.10\.1 24$|^ip address 192\.168\.11\.1 24 sub$/, { pre: [] }]
];
const PRE_H3C = [
  [/^port trunk permit vlan all$/, { inview: ['port link-type trunk'], views: ['聚合口视图'] }],
  [/^port trunk pvid/, { inview: ['port link-type trunk'] }],
  [/^port hybrid/, { inview: ['port link-type hybrid'] }],
  [/^(dhcp select (server|relay)|dhcp relay server-address|vrrp vrid 1 virtual-ip)/, { pre: ['system-view', 'dhcp enable', 'return'], inview: ['ip address 192.168.10.1 255.255.255.0'] }],
  [/^vrrp vrid 1 (priority|preempt)/, { inview: ['ip address 192.168.10.1 255.255.255.0', 'vrrp vrid 1 virtual-ip 192.168.10.254'] }],
  [/^packet-filter 3000/, { pre: ['system-view', 'acl advanced 3000', 'rule 5 permit ip', 'return'] }]
];
const CEN = ['enable', 'configure terminal'];
const PRE_CISCO = [
  [/^telnet 127\.0\.0\.1$|^ssh -l admin 127\.0\.0\.1$/, { pre: CEN.concat(['hostname SW1', 'ip domain-name lab.local', 'crypto key generate rsa modulus 2048', 'username admin privilege 15 secret Cisco123', 'line vty 0 4', 'login local', 'transport input all', 'end']) }],
  [/^(standby|vrrp) 1 (ip|priority|preempt)/, { inview: ['ip address 192.168.10.1 255.255.255.0'] }],
  [/^ip access-group (A1|100) in$/, { pre: CEN.concat(['ip access-list extended A1', 'permit ip any any', 'exit', 'access-list 100 permit ip any any', 'end']) }],
  [/^access-class 10 in$/, { pre: CEN.concat(['access-list 10 permit 192.168.1.0 0.0.0.255', 'end']) }],
  [/^crypto map CMAP$/, { pre: CEN.concat(['access-list 101 permit ip 192.168.1.0 0.0.0.255 192.168.2.0 0.0.0.255', 'crypto isakmp policy 10', 'exit', 'crypto isakmp key Cisco123 address 200.1.1.2', 'crypto ipsec transform-set TS esp-aes esp-sha-hmac', 'exit', 'crypto map CMAP 10 ipsec-isakmp', 'set peer 200.1.1.2', 'set transform-set TS', 'match address 101', 'end']) }],
  [/^ip nat inside source list 1 interface/, { pre: CEN.concat(['access-list 1 permit 192.168.1.0 0.0.0.255', 'end']) }],
  [/^track 1 ip sla 1 reachability$/, { pre: CEN.concat(['ip sla 1', 'icmp-echo 8.8.8.8', 'exit', 'ip sla schedule 1 life forever start-time now', 'end']) }],
  [/^show ip (ospf database|ospf interface brief|route ospf)$|^clear ip ospf process$/, { pre: CEN.concat(['interface GigabitEthernet0/0/0', 'ip address 10.0.0.1 255.255.255.0', 'no shutdown', 'exit', 'router ospf 1', 'network 10.0.0.0 0.0.0.255 area 0', 'end']) }],
  [/^show ip rip database$/, { pre: CEN.concat(['router rip', 'version 2', 'end']) }],
  [/^route outside |^nat \(inside,outside\)/, { pre: CEN.concat(['interface GigabitEthernet1/1', 'nameif outside', 'security-level 0', 'ip address 200.1.1.2 255.255.255.0', 'no shutdown', 'exit', 'interface GigabitEthernet1/2', 'nameif inside', 'security-level 100', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'end']) }]
];
function preOf(e) {
  const list = e.vendor === '华为' ? PRE : e.vendor === 'H3C' ? PRE_H3C : PRE_CISCO;
  for (const [re, o] of list) if (re.test(e.cmd) && (!o.views || o.views.includes(e.view))) return o;
  return {};
}
const BAD = /^(Error|% ?Invalid|% ?Incomplete|% ?Unrecognized|% ?Ambiguous|%Error|Unrecognized)/i;
setTimeout(() => {
  const NE = w.NE, rows = [];
  for (const e of L) {
    NE.UI.clearAll();
    const d = NE.Net.addDevice(e.dev, 0, 0);
    if (NE.resetCli) NE.resetCli(d);
    if (w.NEX_CISCO && w.NEX_CISCO.isCisco(d)) w.NEX_CISCO.init(d);
    let setupOk = true, setupBad = '';
    const po = preOf(e);
    const X1 = (c) => { const r = NE.execute(d, c); for (let k = 0; k < 3 && d.cisco && d.cisco.pending; k++) NE.execute(d, ''); return r; };
    for (const s of po.pre || []) X1(s);
    if (NE.resetCli) NE.resetCli(d);
    for (const s of (po.setup || e.setup).concat(po.inview || [])) { const r = X1(s); if ((r.lines || []).some((x) => BAD.test(String(x).trim()))) { setupOk = false; setupBad = s + ' → ' + (r.lines || []).find((x) => BAD.test(String(x).trim())); } }
    let lines = [];
    let rf = false;
    try { const r0 = X1(e.cmd); rf = !!r0.failed; lines = (r0.lines || []).map(String); } catch (er) { lines = ['Error: 崩溃 ' + er.message]; }
    if (d.cli && d.cli.pending) { try { NE.execute(d, 'n'); } catch (er) {} }
    // H3C 的语义报错不带 Error: 前缀（Comware 原话），按 failed 标记判
    const bad = lines.find((x) => BAD.test(x.trim())) || (rf ? (lines.find((x) => x.trim()) || 'failed') : undefined);
    const pre = bad && !/Eth-Trunk\d+ does not exist/.test(bad) && /does not exist|not enabled|Can not connect|Failed to connect|define a domain-name first|create RSA keys|may not be configured on L2 links|not exist|No such|未配置|不存在|没有配置|is not configured/i.test(bad);
    const pt = !bad && setupOk && PARTIAL.find((p) => p[0].test(e.cmd));
    rows.push({ 厂商: e.vendor, 设备: e.dev, 视图: e.view, 命令: e.cmd, 分类: e.cat, 前置: (po.pre || []).concat(po.setup ? ['(视图) ' + po.setup.join(' → ')] : [], po.inview ? ['(视图内) ' + po.inview.join(' → ')] : []).join('；'), 状态: !setupOk ? '视图进不去' : pt ? '部分' : pre ? '支持（需先配前置）' : bad ? '不支持' : '支持', 说明: pt ? pt[1] : '', 前置失败: setupBad, 回显: (bad || lines.filter((x) => x.trim() && !/^\/\//.test(x))[0] || '').trim().slice(0, 60) });
  }
  fs.writeFileSync(path.join(__dirname, 'cmd_gap.json'), JSON.stringify(rows, null, 1));
  const sum = {};
  rows.forEach((r) => { const k = r.厂商; sum[k] = sum[k] || {}; sum[k][r.状态] = (sum[k][r.状态] || 0) + 1; });
  console.log(JSON.stringify(sum));
  process.exit(0);
}, 1200);
