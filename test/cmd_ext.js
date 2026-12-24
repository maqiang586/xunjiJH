/* 命令缺口探测（扩展清单）：每条命令在对应设备、对应视图里真敲一遍，看认不认。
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
// ===== 扩展清单（743 条之外，2026-12-23 起）：现网与考证常用的进阶命令 =====
add('AR6121', HW, '用户视图', ['display interface brief | include up', 'display current-configuration | include sysname', 'display current-configuration interface GigabitEthernet0/0/1', 'display ospf brief', 'display vrrp', 'display ip routing-table statistics', 'display bfd session all', 'display ssh server status', 'display ntp-service status', 'display snmp-agent community', 'display info-center', 'display ipv6 interface brief', 'display ospfv3 peer', 'display traffic policy applied-record', 'display nqa results', 'display ike proposal', 'display route-policy', 'display ip ip-prefix', 'display arp all', 'reset arp dynamic', 'display startup', 'display patch-information', 'compare configuration', 'display ip vpn-instance', 'display ip routing-table vpn-instance A'], '查看/维护(扩展)');
add('AR6121', HW, '系统视图', ['ospfv3 1', 'ipv6 route-static 2001:db8:: 32 NULL0', 'traffic classifier c1', 'traffic behavior b1', 'traffic policy p1', 'nqa test-instance admin t1', 'ssh server port 2222', 'bfd', 'ip vpn-instance A', 'acl 3001', 'time-range work 08:00 to 18:00 working-day', 'ip route-static 10.10.0.0 16 10.0.0.2 preference 100', 'undo info-center enable', 'user-interface maximum-vty 15', 'dns resolve', 'dns server 8.8.8.8', 'ip host www 1.1.1.1', 'set save-configuration interval 60'], '路由/VPN(扩展)');
add('AR6121', HW, '接口视图(路由)', ['ipv6 enable', 'ipv6 address 2001:db8::1 64', 'ipv6 address auto link-local', 'ospfv3 1 area 0', 'qos car inbound cir 2048', 'traffic-policy p1 inbound', 'ip binding vpn-instance A', 'description To-ISP', 'arp-proxy enable', 'undo icmp host-unreachable send'], '三层接口(扩展)');
add('S5700', HW, '接口视图(交换)', ['port-security protect-action restrict', 'port-security aging-time 10', 'stp root-protection', 'stp loop-protection', 'mac-limit maximum 10', 'arp anti-attack check user-bind enable', 'ip source check user-bind enable', 'port vlan-stacking vlan 10 stack-vlan 100'], '二层接口(扩展)');
add('S5130', H3, '用户视图', ['display interface brief down', 'display current-configuration interface GigabitEthernet1/0/1', 'display ospf brief', 'display ip routing-table statistics', 'display ssh server status', 'display ntp-service status', 'display local-user', 'display dhcp server pool', 'display link-aggregation member-port', 'display vrrp verbose', 'display packet-filter all', 'display stp root', 'display mac-address dynamic', 'display ipv6 interface brief', 'display logbuffer', 'display users', 'display cpu-usage', 'display memory'], '查看/维护(扩展)');
add('S5130', H3, '系统视图', ['ospfv3 1', 'ipv6 route-static 2001:db8:: 32 NULL0', 'traffic classifier c1', 'traffic behavior b1', 'qos policy p1', 'nqa entry admin t1', 'bfd session init-mode active', 'ssh server port 2222', 'ip vpn-instance A', 'time-range work 08:00 to 18:00 working-day', 'dns server 8.8.8.8', 'ip host www 1.1.1.1', 'vlan 100 to 110', 'link-aggregation global load-sharing mode destination-ip source-ip', 'stp pathcost-standard legacy', 'lldp global enable', 'undo info-center enable'], '全局配置(扩展)');
add('S5130', H3, '接口视图', ['port-security port-mode autolearn', 'stp root-protection', 'stp loop-protection', 'mac-address max-mac-count 10', 'ip source binding ip-address 192.168.1.10 mac-address 0001-0002-0003', 'qos apply policy p1 inbound', 'ipv6 address 2001:db8::1 64', 'lldp enable'], '二层接口(扩展)');
add('C9300', CI, '特权模式', ['show ip interface brief | include up', 'show running-config | section interface', 'show interfaces status err-disabled', 'show errdisable recovery', 'show spanning-tree vlan 10', 'show spanning-tree root', 'show vlan id 10', 'show mac address-table dynamic', 'show ip dhcp snooping binding', 'show vtp status', 'show logging', 'show ntp associations', 'show snmp community', 'show ip ssh', 'show ipv6 interface brief', 'show standby', 'show inventory', 'show environment', 'show processes cpu', 'show memory statistics', 'show debugging', 'show etherchannel port-channel', 'show lacp neighbor', 'show cdp neighbors detail', 'dir', 'show flash:'], '查看/维护(扩展)');
add('C9300', CI, '全局配置', ['vlan 100', 'ip dhcp snooping information option', 'ip arp inspection vlan 10', 'udld enable', 'spanning-tree loopguard default', 'port-channel load-balance src-dst-ip', 'ip name-server 8.8.8.8', 'ip host www 1.1.1.1', 'service timestamps log datetime msec', 'logging buffered 16384', 'archive', 'ip ssh time-out 60', 'login block-for 60 attempts 3 within 30', 'monitor session 1 source interface GigabitEthernet1/0/1', 'monitor session 1 destination interface GigabitEthernet1/0/2'], '全局配置(扩展)');
add('C9300', CI, '接口配置(交换)', ['spanning-tree guard root', 'spanning-tree guard loop', 'ip arp inspection trust', 'ip verify source', 'udld port aggressive', 'switchport protected', 'power inline auto', 'mls qos trust dscp', 'service-policy input PM', 'ipv6 address 2001:db8::1/64'], '二层接口(扩展)');
add('ISR4331', CI, '全局配置', ['ipv6 router ospf 1', 'router ospfv3 1', 'class-map match-any CM', 'policy-map PM', 'ip sla schedule 1 life forever start-time now', 'vrf definition A', 'ip vrf A', 'key chain K1', 'ip local pool VPN 10.10.10.1 10.10.10.50', 'aaa new-model', 'aaa authentication login default local', 'ip route vrf A 0.0.0.0 0.0.0.0 10.0.0.2', 'ip access-list standard MGMT', 'object-group network OG1', 'zone security INSIDE'], '路由/VPN(扩展)');
add('ISR4331', CI, '接口配置(路由)', ['ipv6 ospf 1 area 0', 'ip vrf forwarding A', 'vrf forwarding A', 'service-policy output PM', 'ip nbar protocol-discovery', 'ip verify unicast source reachable-via rx', 'ip ospf priority 0', 'ip ospf dead-interval 20', 'ip ospf 1 area 0', 'standby 1 ip 10.0.0.254', 'ip mtu 1400', 'ip tcp adjust-mss 1360', 'duplex auto', 'speed auto'], '三层接口(扩展)');
add('ISR4331', CI, '特权模式', ['show ip route summary', 'show ip ospf', 'show ip ospf interface', 'show ipv6 ospf neighbor', 'show ip bgp', 'show ip bgp neighbors', 'show route-map', 'show ip prefix-list', 'show ip sla statistics', 'show track', 'show policy-map interface', 'show ip vrf', 'show ip route vrf A', 'show crypto map', 'show ip nat translations verbose', 'show interfaces description', 'show ip arp', 'show archive'], '查看/维护(扩展)');
add('ASA5506', CI, 'ASA全局配置', ['show version', 'show interface', 'show nameif', 'show running-config access-list', 'show running-config nat', 'show running-config object', 'show asp drop', 'show local-host', 'packet-tracer input inside tcp 192.168.1.10 1234 8.8.8.8 80', 'same-security-traffic permit intra-interface', 'object-group network OG1', 'access-list INSIDE_IN extended permit ip any any', 'icmp permit any outside', 'logging enable', 'logging buffered informational', 'ntp server 1.1.1.1', 'snmp-server community public', 'clear xlate', 'clear conn all'], 'ASA(扩展)');
add('ASA5506', CI, 'ASA接口配置', ['description To-Internet', 'security-level 0', 'nameif outside', 'ip address dhcp setroute', 'management-only'], 'ASA(扩展)');
add('USG6000V', HW, '系统视图', ['ip address-set ADDR1 type object', 'ip service-set SVC1 type object', 'firewall defend syn-flood enable', 'display firewall session table verbose', 'display security-policy rule all', 'display nat-policy rule all', 'interface GigabitEthernet1/0/1', 'firewall zone dmz', 'ike proposal 1', 'ipsec proposal p1'], '防火墙(扩展)');
// ===== 扩展清单第二批（2026-12-24 第十三批）：运维查看、二层防护、基础管理 =====
add('AR6121', HW, '用户视图', ['display clock', 'display history-command', 'display memory-usage', 'display device', 'display elabel', 'display alarm active', 'display trapbuffer', 'display ip interface brief | exclude down', 'display interface description', 'display lldp neighbor brief', 'display snmp-agent sys-info', 'display vrrp statistics', 'display current-configuration configuration ospf', 'terminal monitor', 'undo terminal monitor', 'display ip routing-table protocol ospf', 'display ip routing-table 10.0.0.0 24', 'display tcp status', 'display ssh server session'], '扩展2');
add('AR6121', HW, '系统视图', ['clock timezone BJ add 08:00:00', 'header login information "Authorized only"', 'undo lldp enable', 'info-center loghost 192.168.1.100', 'ntp-service unicast-server 192.168.1.1', 'snmp-agent sys-info location DG', 'ip route-static 0.0.0.0 0 NULL0 preference 255', 'ip ip-prefix P1 index 10 permit 10.0.0.0 8', 'route-policy RP permit node 10', 'arp static 192.168.1.10 0001-0002-0003', 'user-interface console 0'], '扩展2');
add('S5700', HW, '系统视图', ['stp enable', 'stp bpdu-protection', 'loopback-detect enable', 'vlan batch 10 20 30', 'mac-address aging-time 600', 'port-isolate mode all', 'dhcp snooping enable', 'arp anti-attack rate-limit enable', 'storm-control enable'], '扩展2');
add('S5700', HW, '接口视图(交换)', ['loopback-detect enable', 'port-isolate enable group 1', 'dhcp snooping trusted', 'storm-control broadcast min-rate 100 max-rate 200', 'jumboframe enable 9000', 'speed 100', 'duplex full', 'undo negotiation auto', 'flow-control', 'port link-type hybrid', 'stp cost 200', 'stp port priority 32', 'description To-Core'], '扩展2');
add('S5130', H3, '用户视图', ['display clock', 'display history-command', 'display device', 'display lldp neighbor-information list', 'display interface brief description', 'display link-aggregation summary', 'display link-aggregation verbose', 'display irf', 'display boot-loader', 'display ip routing-table protocol ospf', 'terminal monitor', 'display stp abnormal-port', 'display dhcp server free-ip'], '扩展2');
add('S5130', H3, '系统视图', ['clock timezone BJ add 08:00:00', 'header motd "Authorized only"', 'info-center loghost 192.168.1.100', 'ntp-service unicast-server 192.168.1.1', 'snmp-agent sys-info location DG', 'dhcp snooping enable', 'loopback-detection global enable vlan all', 'mac-address timer aging 600', 'ip route-static 0.0.0.0 0 NULL0 preference 255', 'arp static 192.168.1.10 0001-0002-0003', 'line console 0', 'stp global enable', 'stp bpdu-protection', 'vlan 10 to 20'], '扩展2');
add('S5130', H3, '接口视图', ['loopback-detection enable vlan all', 'port-isolate enable', 'dhcp snooping trust', 'broadcast-suppression pps 1000', 'jumboframe enable 9000', 'speed 100', 'duplex full', 'flow-control', 'stp cost 200', 'stp port priority 32', 'description To-Core', 'port link-aggregation group 1', 'undo shutdown', 'stp edged-port'], '扩展2');
add('C9300', CI, '特权模式', ['show clock', 'show users', 'show history', 'show environment all', 'show cdp neighbors', 'show lldp neighbors', 'show etherchannel summary', 'show interfaces trunk', 'show vlan brief', 'show ntp status', 'show switch', 'show boot', 'show port-security', 'terminal monitor', 'terminal length 0', 'show startup-config', 'copy running-config startup-config', 'write memory'], '扩展2');
add('C9300', CI, '全局配置', ['clock timezone BJ 8', 'banner motd #Authorized only#', 'lldp run', 'cdp run', 'no cdp run', 'logging host 192.168.1.100', 'ntp server 192.168.1.1', 'snmp-server location DG', 'ip dhcp snooping', 'ip dhcp snooping vlan 10', 'errdisable recovery cause bpduguard', 'spanning-tree mode rapid-pvst', 'spanning-tree portfast default', 'spanning-tree vlan 10 priority 4096', 'vtp mode transparent', 'service password-encryption', 'no ip domain-lookup', 'ip default-gateway 192.168.1.1', 'mac address-table aging-time 600'], '扩展2');
add('C9300', CI, '接口配置(交换)', ['spanning-tree portfast', 'spanning-tree bpduguard enable', 'switchport port-security', 'switchport port-security maximum 2', 'switchport port-security violation restrict', 'switchport port-security mac-address sticky', 'storm-control broadcast level 10', 'channel-group 1 mode active', 'speed 100', 'duplex full', 'switchport nonegotiate', 'switchport trunk native vlan 99', 'description To-Core', 'ip dhcp snooping trust', 'lldp transmit', 'cdp enable'], '扩展2');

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
  fs.writeFileSync(path.join(__dirname, 'cmd_ext.json'), JSON.stringify(rows, null, 1));
  const sum = {};
  rows.forEach((r) => { const k = r.厂商; sum[k] = sum[k] || {}; sum[k][r.状态] = (sum[k][r.状态] || 0) + 1; });
  console.log(JSON.stringify(sum));
  process.exit(0);
}, 1200);
