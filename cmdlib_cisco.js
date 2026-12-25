/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 思科命令库（CMDLIB.cisco）—— 纯数据
 * ------------------------------------------------------------
 * 每条：d 设备系列（ios 交换机/路由器，asa 防火墙，all 两者都有）
 *       m 模式（user 用户 / priv 特权 / config 全局配置 / if 接口 / subif 子接口 / range 批量接口 /
 *           vlan / line / router / dhcp / nacl 命名 ACL / obj 网络对象）
 *       p 写法  a 动作编号（引擎按它执行）  n 中文备注
 * 写法里的参数：<ip> 地址  <mask> 掩码  <wc> 反掩码  <n> 数字  <w> 一个词  <if> 接口  <vl> VLAN 列表  <rest> 剩下全部
 *               a|b 几选一的关键字。关键字可以缩写（conf t、sh ip int br、int g1/0/1），和真机一样。
 */
(function (root) {
  var C = [];
  function c(d, m, p, a, n) { C.push({ d: d, m: m.split(','), p: p, a: a, n: n }); }
  var EXEC = 'user,priv';

  // —— 用户 / 特权模式 ——
  c('all', 'user', 'enable', 'enable', '进入特权模式（提示符 > 变成 #）');
  c('all', 'priv', 'disable', 'disable', '退回用户模式');
  c('all', EXEC, 'exit', 'logout', '退出登录');
  c('all', EXEC, 'logout', 'logout', '退出登录');
  c('all', 'priv', 'configure terminal', 'conft', '进入全局配置模式（华为的 system-view）');
  c('all', 'priv', 'write memory', 'save', '保存配置（华为的 save）');
  c('all', 'priv', 'write', 'save', '保存配置');
  c('all', 'priv', 'copy running-config startup-config', 'copyrs', '保存配置：把运行配置拷到启动配置');
  c('all', 'priv', 'copy running-config <w>', 'copyf', '把运行配置另存为文件，如 copy running-config flash:lab1.cfg');
  c('all', 'config', 'boot config <w>', 'bootcfg', '指定下次启动用的配置文件，如 boot config flash:lab1.cfg（文件不在则用 startup-config）');
  c('all', 'config', 'no boot config', 'bootcfg', '取消指定的启动配置文件，下次用 startup-config');
  c('all', 'priv', 'erase startup-config', 'erase', '清空启动配置（恢复出厂，重启后生效）');
  c('ios', 'priv', 'write erase', 'erase', '清空启动配置');
  c('all', 'priv', 'reload', 'reload', '重启设备（没保存的配置会丢）');
  c('all', EXEC, 'ping <ip>', 'ping', '连通性测试，! 表示通，. 表示超时');
  c('ios', EXEC, 'traceroute <ip>', 'tracert', '路由跟踪');
  c('asa', EXEC, 'traceroute <ip>', 'tracert', '路由跟踪');
  c('ios', EXEC, 'telnet <ip>', 'telnet', '远程登录到另一台设备');
  c('all', EXEC, 'show running-config', 'show_run', '查看当前运行的配置（华为 display current-configuration）');
  c('all', EXEC, 'show startup-config', 'show_start', '查看已保存的启动配置');
  c('all', EXEC, 'show version', 'show_ver', '查看型号、系统版本、运行时间');
  c('all', EXEC, 'show clock', 'show_clock', '查看设备时间');
  c('all', EXEC, 'show history', 'show_hist', '查看敲过的命令');
  c('ios', EXEC, 'show ip interface brief', 'show_ipib', '查看所有接口的 IP 和 up/down 状态（最常用）');
  c('ios', EXEC, 'show interfaces status', 'show_ifst', '查看交换口状态、VLAN、速率');
  c('ios', EXEC, 'show interfaces trunk', 'show_trunk', '查看干道口和放行的 VLAN');
  c('ios', EXEC, 'show interfaces <if>', 'show_if', '查看某个接口的详细信息');
  c('ios', EXEC, 'show vlan brief', 'show_vlan', '查看 VLAN 以及各端口属于哪个 VLAN');
  c('ios', EXEC, 'show vlan', 'show_vlan', '查看 VLAN');
  c('ios', EXEC, 'show mac address-table', 'show_mac', '查看 MAC 地址表');
  c('ios', EXEC, 'show arp', 'show_arp', '查看 ARP 表（IP 和 MAC 的对应）');
  c('ios', EXEC, 'show ip arp', 'show_arp', '查看 ARP 表');
  c('all', EXEC, 'show ip route', 'show_route', '查看路由表（C 直连 / S 静态 / O OSPF / R RIP）');
  c('ios', EXEC, 'show ip ospf neighbor', 'show_ospfnb', '查看 OSPF 邻居（FULL 才算建好）');
  c('ios', EXEC, 'show ip protocols', 'show_proto', '查看运行的路由协议');
  c('ios', EXEC, 'show access-lists', 'show_acl', '查看所有 ACL 规则');
  c('ios', EXEC, 'show ip access-lists', 'show_acl', '查看所有 IP ACL');
  c('ios', EXEC, 'show ip nat translations', 'show_nat', '查看 NAT 转换表');
  c('ios', EXEC, 'show ip dhcp binding', 'show_dhcpb', '查看 DHCP 已分出去的地址');
  c('ios', EXEC, 'show ip dhcp pool', 'show_dhcpp', '查看 DHCP 地址池');
  c('ios', EXEC, 'show spanning-tree', 'show_stp', '查看生成树状态');
  c('ios', EXEC, 'show etherchannel summary', 'show_ec', '查看链路聚合（EtherChannel）');
  c('ios', EXEC, 'show vrrp brief', 'show_vrrp', '查看 VRRP 状态（谁是 Master）');
  c('ios', EXEC, 'show standby brief', 'show_vrrp', '查看 HSRP 状态（模拟器用 VRRP 实现）');
  c('ios', EXEC, 'show cdp neighbors', 'show_cdp', '查看直连的邻居设备（按网线显示）');
  c('ios', EXEC, 'show ipv6 interface brief', 'show_v6ib', '查看 IPv6 接口地址');
  c('ios', EXEC, 'show ipv6 route', 'show_v6route', '查看 IPv6 路由表');
  c('asa', EXEC, 'show interface ip brief', 'show_ipib', '查看接口 IP 和状态');
  c('asa', EXEC, 'show route', 'show_route', '查看路由表');
  c('asa', EXEC, 'show nameif', 'show_nameif', '查看接口名称（inside/outside）和安全级别');
  c('asa', EXEC, 'show xlate', 'show_nat', '查看 NAT 转换表');
  c('asa', EXEC, 'show nat', 'show_asanat', '查看 NAT 规则');
  c('asa', EXEC, 'show access-list', 'show_acl', '查看访问控制列表');
  c('asa', EXEC, 'show conn', 'show_conn', '查看防火墙连接表');
  c('asa', EXEC, 'show arp', 'show_arp', '查看 ARP 表');

  // —— 全局配置 ——
  var CFG = 'config';
  c('all', 'config,if,subif,range,vlan,line,router,dhcp,nacl,obj,mgmt', 'end', 'end', '直接回到特权模式（Ctrl+Z 也行）');
  c('all', 'config,if,subif,range,vlan,line,router,dhcp,nacl,obj,mgmt', 'exit', 'exit', '退回上一级模式');
  c('all', 'config,if,subif,range,vlan,line,router,dhcp,nacl,obj', 'do <rest>', 'do', '在配置模式里直接执行特权命令，如 do show ip int br');
  c('all', CFG, 'hostname <w>', 'hostname', '修改设备名（华为 sysname）');
  c('all', CFG, 'enable secret <w>', 'en_secret', '设置进入特权模式的密码（加密保存）');
  c('all', CFG, 'enable password <w>', 'en_secret', '设置进入特权模式的密码');
  c('all', CFG, 'no enable secret', 'no_en_secret', '取消特权模式密码');
  c('ios', CFG, 'username <w> privilege <n> secret <w>', 'user_add', '创建本地用户（带权限级别，15 最高）');
  c('ios', CFG, 'username <w> secret <w>', 'user_add', '创建本地用户和密码');
  c('ios', CFG, 'username <w> password <w>', 'user_add', '创建本地用户和密码（明文）');
  c('asa', CFG, 'username <w> password <w> privilege <n>', 'user_add', '创建本地用户和密码');
  c('asa', CFG, 'username <w> password <w>', 'user_add', '创建本地用户和密码');
  c('all', CFG, 'no username <w>', 'user_del', '删除本地用户');
  c('ios', CFG, 'ip domain-name <w>', 'domain', '设置域名（生成 SSH 密钥前要有）');
  c('ios', CFG, 'ip domain name <w>', 'domain', '设置域名（生成 SSH 密钥前要有）');
  c('asa', CFG, 'domain-name <w>', 'domain', '设置域名');
  c('ios', CFG, 'no ip domain-lookup', 'nolookup', '关掉域名解析：敲错命令时不再卡住去查 DNS');
  c('ios', CFG, 'no ip domain lookup', 'nolookup', '关掉域名解析');
  c('ios', CFG, 'service password-encryption', 'pwenc', '把配置里的明文密码加密显示');
  c('all', CFG, 'banner motd <rest>', 'banner', '登录提示语');
  c('all', CFG, 'crypto key generate rsa', 'rsa', '生成 SSH 用的 RSA 密钥（会问长度，填 2048）');
  c('ios', CFG, 'crypto key generate rsa general-keys modulus <n>', 'rsa', '生成 RSA 密钥并指定长度');
  c('ios', CFG, 'crypto key generate rsa modulus <n>', 'rsa', '生成 RSA 密钥并指定长度');
  c('ios', CFG, 'ip ssh version 2', 'sshv2', '只允许 SSH 第 2 版');
  c('ios', CFG, 'vlan <vl>', 'vlan', '创建 VLAN 并进入 VLAN 模式（可写 10 或 10,20,30）');
  c('ios', CFG, 'no vlan <vl>', 'novlan', '删除 VLAN');
  c('all', CFG, 'interface <if>', 'iface', '进入接口配置模式');
  c('ios', CFG, 'interface vlan <n>', 'svi', '进入 VLAN 三层接口（SVI，华为叫 Vlanif）');
  c('ios', CFG, 'no interface vlan <n>', 'nosvi', '删除 SVI');
  c('ios', CFG, 'interface range <rest>', 'range', '批量进入多个接口，如 int range g1/0/1 - 8');
  c('ios', CFG, 'ip routing', 'iprouting', '开启三层路由功能（三层交换机）');
  c('ios', CFG, 'no ip routing', 'noiprouting', '关闭三层路由功能');
  c('ios', CFG, 'ip route <ip> <mask> <ip>', 'route', '配置静态路由（0.0.0.0 0.0.0.0 = 默认路由）');
  c('ios', CFG, 'no ip route <ip> <mask> <ip>', 'noroute', '删除静态路由');
  c('ios', CFG, 'ip default-gateway <ip>', 'defgw', '二层交换机的管理网关');
  c('asa', CFG, 'route <w> <ip> <mask> <ip>', 'route_asa', '配置路由：route 接口名 目的 掩码 下一跳');
  c('asa', CFG, 'route <w> <ip> <mask> <ip> <n>', 'route_asa', '配置路由（带距离/度量，真机 show run 里总会写出 1）');
  c('asa', CFG, 'no route <w> <ip> <mask> <ip>', 'noroute_asa', '删除路由');
  c('ios', CFG, 'router ospf <n>', 'ospf', '开启 OSPF 并进入路由协议模式');
  c('ios', CFG, 'no router ospf <n>', 'noospf', '删除 OSPF 进程');
  c('ios', CFG, 'router rip', 'rip', '开启 RIP 并进入路由协议模式');
  c('ios', CFG, 'no router rip', 'norip', '删除 RIP');
  c('ios', CFG, 'ip dhcp pool <w>', 'pool', '创建 DHCP 地址池并进入池模式');
  c('ios', CFG, 'no ip dhcp pool <w>', 'nopool', '删除 DHCP 地址池');
  c('ios', CFG, 'ip dhcp excluded-address <ip> <ip>', 'dhcpex', '这一段地址不分给客户端（留给网关/服务器）');
  c('ios', CFG, 'ip dhcp excluded-address <ip>', 'dhcpex', '这个地址不分给客户端');
  c('ios', CFG, 'access-list <n> permit|deny <rest>', 'acl_num', '编号 ACL：1-99 标准（只看源），100-199 扩展（看源、目的、协议）');
  c('ios', CFG, 'no access-list <n>', 'noacl_num', '删除整个编号 ACL');
  c('ios', CFG, 'ip access-list standard|extended <w>', 'acl_named', '创建命名 ACL 并进入 ACL 模式');
  c('ios', CFG, 'no ip access-list standard|extended <w>', 'noacl_named', '删除命名 ACL');
  c('ios', CFG, 'ip nat inside source list <w> interface <if> overload', 'nat_pat', 'PAT：内网按 ACL 用出接口地址上网（华为 nat outbound）');
  c('ios', CFG, 'ip nat inside source static tcp|udp <ip> <n> <ip> <n>', 'nat_static_port', '端口映射：公网 IP:端口 → 内网服务器');
  c('ios', CFG, 'ip nat inside source static <ip> <ip>', 'nat_static', '静态 NAT：内网地址 ↔ 公网地址一对一');
  c('ios', CFG, 'no ip nat inside source list <w> interface <if> overload', 'no_nat_pat', '删除 PAT');
  c('ios', CFG, 'spanning-tree mode pvst|rapid-pvst|mst', 'stpmode', '设置生成树模式（rapid-pvst 收敛快）');
  c('ios', CFG, 'spanning-tree vlan <vl> priority <n>', 'stpprio', '设置网桥优先级（4096 的倍数，越小越当根）');
  c('ios', CFG, 'spanning-tree vlan <vl> root primary', 'stproot', '让本机当根桥（优先级设成 24576）');
  c('all', CFG, 'line vty <n> <n>', 'line', '进入远程登录（VTY）线路配置');
  c('all', CFG, 'line console <n>', 'linecon', '进入 Console 口配置');
  c('ios', CFG, 'ipv6 unicast-routing', 'v6routing', '开启 IPv6 路由');
  c('ios', CFG, 'ipv6 route <w> <w>', 'v6route', '配置 IPv6 静态路由，如 ipv6 route 2001:db8:2::/64 2001:db8:12::2');
  c('ios', CFG, 'cdp run', 'noop', '开启 CDP（默认已开）');
  c('asa', CFG, 'access-list <w> extended permit|deny <rest>', 'asa_acl', '扩展 ACL：放行/拒绝流量（ASA 默认外到内全拒）');
  c('asa', CFG, 'no access-list <w> extended permit|deny <rest>', 'asa_noacl', '删除一条 ACL');
  c('asa', CFG, 'access-group <w> in interface <w>', 'asa_agroup', '把 ACL 应用到某个接口的入方向');
  c('asa', CFG, 'no access-group <w> in interface <w>', 'asa_noagroup', '取消 ACL 应用');
  c('asa', CFG, 'object network <w>', 'asa_obj', '创建网络对象（ASA 8.3 以后 NAT 写在对象里）');
  c('asa', CFG, 'same-security-traffic permit inter-interface', 'asa_samesec', '允许安全级别相同的接口之间互访');
  c('asa', CFG, 'ssh <ip> <mask> <w>', 'asa_mgmt', '允许哪个网段从哪个接口 SSH 管理防火墙');
  c('asa', CFG, 'telnet <ip> <mask> <w>', 'asa_mgmt', '允许哪个网段从哪个接口 telnet 管理防火墙');
  c('asa', CFG, 'icmp permit any <w>', 'noop', '允许 ping 防火墙这个接口（默认已允许）');

  // —— 接口 ——
  var IF = 'if,range';
  c('all', 'if,subif,range', 'description <rest>', 'desc', '给接口写备注');
  c('all', 'if,subif,range', 'no description', 'nodesc', '删除接口备注');
  c('all', 'if,subif,range', 'shutdown', 'shut', '关闭接口（管理性关闭）');
  c('all', 'if,subif,range', 'no shutdown', 'noshut', '打开接口（思科路由器和 ASA 的接口默认是关的！）');
  c('ios', IF, 'switchport mode access', 'sw_access', '把端口设为接入模式，接电脑等终端');
  c('ios', IF, 'switchport mode trunk', 'sw_trunk', '把端口设为干道模式，连交换机，可走多个 VLAN');
  c('ios', IF, 'switchport access vlan <n>', 'sw_vlan', '把接入口划进某个 VLAN（VLAN 不存在会自动创建）');
  c('ios', IF, 'no switchport access vlan', 'sw_novlan', '端口回到 VLAN 1');
  c('ios', IF, 'switchport trunk allowed vlan add <vl>', 'sw_allow_add', '干道口在原有基础上再放行这些 VLAN');
  c('ios', IF, 'switchport trunk allowed vlan remove <vl>', 'sw_allow_rm', '干道口不再放行这些 VLAN');
  c('ios', IF, 'switchport trunk allowed vlan all', 'sw_allow_all', '干道口放行所有 VLAN（默认就是全部）');
  c('ios', IF, 'switchport trunk allowed vlan <vl>', 'sw_allow', '干道口只放行这些 VLAN');
  c('ios', IF, 'switchport trunk native vlan <n>', 'sw_native', '设置干道口的本征 VLAN（不打标签）');
  c('ios', IF, 'switchport trunk encapsulation dot1q', 'noop', '干道封装用 802.1Q（9300 只支持这个）');
  c('ios', IF, 'switchport nonegotiate', 'noop', '关闭 DTP 自动协商');
  c('ios', IF, 'no switchport', 'nosw', '转为三层口（路由口），可以直接配 IP');
  c('ios', IF, 'switchport', 'sw', '转回二层交换口');
  c('ios', IF, 'spanning-tree portfast', 'portfast', '接电脑的口设为边缘口，插上马上转发');
  c('ios', IF, 'channel-group <n> mode on|active|passive', 'chgroup', '加入链路聚合组（active/passive 是 LACP）');
  c('all', 'if,subif', 'ip address <ip> <mask>', 'ipaddr', '配置接口 IP（思科掩码要写 255.255.255.0）');
  c('all', 'if,subif', 'no ip address', 'noipaddr', '删除接口 IP');
  c('ios', 'if,subif', 'ip nat inside', 'natin', '标记为 NAT 内网口');
  c('ios', 'if,subif', 'ip nat outside', 'natout', '标记为 NAT 外网口');
  c('ios', 'if,subif', 'ip access-group <w> in|out', 'agroup', '在接口上应用 ACL（in 进 / out 出）');
  c('ios', 'if,subif', 'no ip access-group <w> in|out', 'noagroup', '取消接口上的 ACL');
  c('ios', 'if,subif', 'ip helper-address <ip>', 'helper', 'DHCP 中继：把客户端的 DHCP 请求转给这台服务器');
  c('ios', 'subif', 'encapsulation dot1q <n>', 'encap', '子接口按 VLAN 标签收发（单臂路由）');
  c('ios', 'if', 'vrrp <n> ip <ip>', 'vrrp_ip', 'VRRP 虚拟网关地址');
  c('ios', 'if', 'vrrp <n> priority <n>', 'vrrp_prio', 'VRRP 优先级（大的当 Master，默认 100）');
  c('ios', 'if', 'standby <n> ip <ip>', 'vrrp_ip', 'HSRP 虚拟网关地址（思科私有，模拟器按 VRRP 处理）');
  c('ios', 'if', 'standby <n> priority <n>', 'vrrp_prio', 'HSRP 优先级');
  c('ios', 'if', 'standby <n> preempt', 'noop', 'HSRP 抢占');
  c('ios', 'if,subif', 'ipv6 address <w>', 'v6addr', '配置 IPv6 地址，如 2001:db8:1::1/64');
  c('ios', 'if,subif', 'ipv6 enable', 'v6enable', '接口开启 IPv6');
  c('all', IF, 'speed <w>', 'noop', '设置速率（auto 自适应）');
  c('all', IF, 'duplex <w>', 'noop', '设置双工（auto 自适应）');
  c('asa', 'if', 'nameif <w>', 'nameif', '给接口起名（inside 内网自动安全级别 100，其他默认 0）');
  c('asa', 'if', 'security-level <n>', 'seclevel', '安全级别 0-100：高的可以访问低的，反过来要 ACL 放行');

  // —— VLAN / 线路 / 路由协议 / DHCP / ACL / 对象 ——
  c('ios', 'vlan', 'name <w>', 'vlanname', '给 VLAN 起名字');
  c('all', 'line', 'password <w>', 'line_pw', '设置这条线路的登录密码');
  c('all', 'line', 'login local', 'login_local', '登录用本地用户名+密码（username 建的）');
  c('all', 'line', 'login', 'login', '登录要输线路密码');
  c('all', 'line', 'transport input ssh|telnet|all|none', 'transport', '允许用哪种方式远程登录');
  c('all', 'line', 'exec-timeout <n> <n>', 'noop', '空闲多久自动断开（分 秒）');
  c('all', 'line', 'logging synchronous', 'noop', '日志不打断正在输入的命令');
  c('ios', 'router', 'router-id <ip>', 'ospf_rid', '指定 OSPF Router ID');
  c('ios', 'router', 'network <ip> <wc> area <n>', 'ospf_net', '通告网段进 OSPF（思科写反掩码 + area）');
  c('ios', 'router', 'no network <ip> <wc> area <n>', 'ospf_nonet', '取消通告');
  c('ios', 'router', 'default-information originate', 'ospf_def', '向 OSPF 下发默认路由');
  c('ios', 'router', 'passive-interface <if>', 'noop', '这个口不发路由协议报文');
  c('ios', 'router', 'version 1|2', 'rip_ver', 'RIP 版本（一般用 2）');
  c('ios', 'router', 'network <ip>', 'rip_net', '通告网段进 RIP（写主类网络，如 10.0.0.0）');
  c('ios', 'router', 'no auto-summary', 'noop', '关闭自动汇总（RIPv2 必配）');
  c('ios', 'dhcp', 'network <ip> <mask>', 'dhcp_net', '地址池网段（华为 network ... mask ...）');
  c('ios', 'dhcp', 'default-router <ip>', 'dhcp_gw', '分给客户端的网关');
  c('ios', 'dhcp', 'dns-server <ip>', 'dhcp_dns', '分给客户端的 DNS');
  c('ios', 'dhcp', 'lease <n>', 'dhcp_lease', '租期（天）');
  c('ios', 'nacl', 'permit|deny <rest>', 'nacl_rule', '加一条规则（按顺序匹配，末尾隐含拒绝所有）');
  c('ios', 'nacl', '<n> permit|deny <rest>', 'nacl_rule_n', '加一条带序号的规则');
  c('ios', 'nacl', 'no <n>', 'nacl_del', '删除某序号的规则');
  c('asa', 'obj', 'host <ip>', 'obj_host', '对象是一台主机');
  c('asa', 'obj', 'subnet <ip> <mask>', 'obj_subnet', '对象是一个网段');
  c('asa', 'obj', 'nat <w> dynamic interface', 'obj_pat', '动态 PAT：用出接口地址上网，如 nat (inside,outside) dynamic interface');
  c('asa', 'obj', 'nat <w> static <ip> service tcp <w> <w>', 'obj_static_port', '端口映射：公网 IP 的端口 → 这台服务器');
  c('asa', 'obj', 'nat <w> static <ip>', 'obj_static', '静态 NAT：这台服务器一对一映射到公网 IP');

  // —— 设备自带的默认配置行（show running-config 里会出现；手敲或导入时接受，不改变什么） ——
  var D = '保持出厂默认（这一行本来就在配置里）';
  c('ios', CFG, 'service timestamps debug|log <rest>', 'noop', '日志 / 调试信息带时间戳（' + D + '）');
  c('ios', CFG, 'platform <rest>', 'noop', '平台参数（' + D + '）');
  c('ios', CFG, 'boot-start-marker', 'noop', '启动文件段开始标记（' + D + '）');
  c('ios', CFG, 'boot-end-marker', 'noop', '启动文件段结束标记（' + D + '）');
  c('ios', CFG, 'no aaa new-model', 'noop', '不启用 AAA 新模型，用传统线路密码（' + D + '）');
  c('ios', CFG, 'spanning-tree extend system-id', 'noop', '网桥 ID 带 VLAN 号（' + D + '）');
  c('ios', CFG, 'ip forward-protocol nd', 'noop', '默认转发的 UDP 协议（' + D + '）');
  c('ios', CFG, 'ip http server', 'noop', '开启网页管理（' + D + '）');
  c('ios', CFG, 'ip http secure-server', 'noop', '开启 HTTPS 网页管理（' + D + '）');
  c('ios', CFG, 'no ip http server', 'noop', '关闭网页管理');
  c('ios', CFG, 'no ip http secure-server', 'noop', '关闭 HTTPS 网页管理');
  c('ios', CFG, 'license <rest>', 'noop', '许可证（' + D + '）');
  c('ios', CFG, 'diagnostic <rest>', 'noop', '自检参数（' + D + '）');
  c('ios', CFG, 'memory <rest>', 'noop', '内存参数（' + D + '）');
  c('ios', CFG, 'redundancy', 'noop', '冗余配置（' + D + '）');
  c('ios', CFG, 'control-plane', 'noop', '控制平面（' + D + '）');
  c('ios', 'if,subif', 'negotiation auto', 'noop', '速率双工自动协商（' + D + '）');
  c('all', 'line', 'stopbits <n>', 'noop', '串口停止位（' + D + '）');
  c('asa', CFG, 'names', 'noop', '名字表（' + D + '）');
  c('asa', CFG, 'no mac-address auto', 'noop', '不自动生成 MAC（' + D + '）');
  c('asa', CFG, 'pager lines <n>', 'noop', '分页行数（' + D + '）');
  c('asa', CFG, 'logging enable', 'noop', '开启日志（' + D + '）');
  c('asa', CFG, 'mtu <w> <n>', 'noop', '接口 MTU（' + D + '）');
  c('asa', CFG, 'timeout <rest>', 'noop', '会话超时（' + D + '）');
  c('asa', CFG, 'user-identity <rest>', 'noop', '用户身份（' + D + '）');
  c('asa', CFG, 'ftp mode passive', 'noop', 'FTP 被动模式（' + D + '）');
  c('asa', CFG, 'class-map <w>', 'noop', '流分类（默认检测策略的一部分）');
  c('asa', CFG, 'policy-map <rest>', 'noop', '策略映射（默认检测策略的一部分）');
  c('asa', CFG, 'service-policy <rest>', 'noop', '把检测策略应用到全局（' + D + '）');
  c('asa', CFG, 'match <rest>', 'noop', '默认检测流量（' + D + '）');
  c('asa', CFG, 'class <w>', 'noop', '默认检测类（' + D + '）');
  c('asa', CFG, 'inspect <rest>', 'noop', '应用层检测（' + D + '）');
  c('asa', CFG, 'parameters', 'noop', '检测参数（' + D + '）');
  c('asa', CFG, 'message-length <rest>', 'noop', 'DNS 报文长度（' + D + '）');
  c('asa', CFG, 'policy-map type inspect <rest>', 'noop', '检测策略（' + D + '）');
  c('asa', 'mgmt', 'management-only', 'noop', '只走管理流量');
  c('asa', 'mgmt', 'no nameif|security-level|shutdown', 'noop', '保持默认');
  c('asa', 'mgmt', 'no ip address', 'noop', '管理口不配地址');
  c('asa', 'mgmt', 'shutdown', 'noop', '关闭管理口');
  c('asa', 'mgmt', 'no shutdown', 'noop', '打开管理口');
  c('asa', 'mgmt', 'nameif <w>', 'noop', '管理口名称');
  c('asa', 'mgmt', 'security-level <n>', 'noop', '管理口安全级别');
  c('asa', 'mgmt', 'ip address <ip> <mask>', 'noop', '管理口地址');
  c('asa', 'mgmt', 'description <rest>', 'noop', '管理口描述');
  c('asa', 'if', 'no nameif', 'noop', '接口没起名（' + D + '）');
  c('asa', 'if', 'no security-level', 'noop', '没设安全级别（' + D + '）');
  c('asa', 'if', 'management-only', 'noop', '只走管理流量（' + D + '）');

  // —— 速查用：模式下的常用示例（候选条 / Tab 补全） ——
  var EX = {
    user: ['enable', 'show ip interface brief', 'show version', 'ping ', 'exit'],
    priv: ['configure terminal', 'show running-config', 'show ip interface brief', 'show vlan brief', 'show interfaces trunk', 'show ip route', 'show ip ospf neighbor', 'show mac address-table', 'show arp', 'show access-lists', 'show ip nat translations', 'show ip dhcp binding', 'show spanning-tree', 'show etherchannel summary', 'show vrrp brief', 'show cdp neighbors', 'show startup-config', 'copy running-config startup-config', 'write memory', 'ping ', 'traceroute ', 'telnet ', 'reload', 'disable', 'exit'],
    config: ['hostname ', 'interface GigabitEthernet', 'interface vlan ', 'interface range GigabitEthernet1/0/1 - 8', 'vlan ', 'ip routing', 'ip route 0.0.0.0 0.0.0.0 ', 'router ospf 1', 'router rip', 'ip dhcp pool ', 'ip dhcp excluded-address ', 'access-list 1 permit ', 'access-list 100 deny ip ', 'ip access-list extended ', 'ip nat inside source list 1 interface GigabitEthernet0/0/1 overload', 'ip nat inside source static ', 'enable secret ', 'username admin privilege 15 secret ', 'ip domain-name lab.local', 'crypto key generate rsa', 'ip ssh version 2', 'line vty 0 4', 'line console 0', 'spanning-tree mode rapid-pvst', 'no ip domain-lookup', 'service password-encryption', 'ipv6 unicast-routing', 'do show ip interface brief', 'end', 'exit'],
    if: ['switchport mode access', 'switchport access vlan ', 'switchport mode trunk', 'switchport trunk allowed vlan ', 'switchport trunk native vlan ', 'no switchport', 'ip address ', 'no shutdown', 'shutdown', 'description ', 'ip nat inside', 'ip nat outside', 'ip access-group 100 in', 'ip helper-address ', 'spanning-tree portfast', 'channel-group 1 mode active', 'vrrp 1 ip ', 'ipv6 address ', 'do show ip interface brief', 'exit', 'end'],
    subif: ['encapsulation dot1Q ', 'ip address ', 'no shutdown', 'exit', 'end'],
    range: ['switchport mode access', 'switchport access vlan ', 'switchport mode trunk', 'no shutdown', 'shutdown', 'spanning-tree portfast', 'channel-group 1 mode active', 'exit', 'end'],
    vlan: ['name ', 'exit', 'end'],
    line: ['password ', 'login', 'login local', 'transport input ssh', 'transport input telnet', 'exec-timeout 10 0', 'logging synchronous', 'exit', 'end'],
    router: ['router-id ', 'network ', 'version 2', 'no auto-summary', 'default-information originate', 'exit', 'end'],
    dhcp: ['network ', 'default-router ', 'dns-server ', 'lease 7', 'exit', 'end'],
    nacl: ['permit ', 'deny ', 'permit ip any any', 'exit', 'end'],
    obj: ['host ', 'subnet ', 'nat (inside,outside) dynamic interface', 'nat (dmz,outside) static ', 'exit', 'end']
  };
  var EX_ASA = {
    priv: ['configure terminal', 'show running-config', 'show interface ip brief', 'show nameif', 'show route', 'show xlate', 'show nat', 'show access-list', 'show conn', 'write memory', 'ping ', 'reload', 'exit'],
    config: ['hostname ', 'interface GigabitEthernet1/1', 'interface GigabitEthernet1/2', 'route outside 0.0.0.0 0.0.0.0 ', 'object network ', 'access-list OUTSIDE_IN extended permit icmp any any', 'access-list OUTSIDE_IN extended permit tcp any host ', 'access-group OUTSIDE_IN in interface outside', 'same-security-traffic permit inter-interface', 'enable password ', 'username admin password ', 'ssh 192.168.1.0 255.255.255.0 inside', 'end', 'exit'],
    if: ['nameif inside', 'nameif outside', 'nameif dmz', 'security-level ', 'ip address ', 'no shutdown', 'description ', 'exit', 'end']
  };

  var LIB = root.CMDLIB || (root.CMDLIB = { version: '1.0.0', cmds: [] });
  LIB.cisco = C;
  LIB.ciscoExamples = { ios: EX, asa: EX_ASA };
  if (typeof module !== 'undefined') module.exports = LIB;
})(typeof window !== 'undefined' ? window : globalThis);
