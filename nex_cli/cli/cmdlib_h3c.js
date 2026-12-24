/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * H3C Comware 命令库（NEX_CLI.cmdlibH3C）—— 纯数据，给命令补全用
 * ------------------------------------------------------------
 * 和 xunjiJH 的 comware.js 认的命令保持一致（那边是执行，这里只描述写法）。
 * 每条：[视图, 写法, 中文备注]。视图用规范名：user system interface vlan vlanif ospf ospf-area rip acl pool vty luser aaa bgp '*'（任意视图）。
 * 写法：关键字原样；<ip> 地址、<mask> 掩码、<masklen> 掩码或长度、<wc> 反掩码、<vid> VLAN 号、<vlist> VLAN 列表、<if> 接口、
 *       <num:a-b> 数字、<word> 一个词、<text*> 剩下全部；{a|b} 几选一；[ … ] 可省略。
 */
(function (root) {
  'use strict';
  var L = [];
  function h(v, p, n) { L.push({ v: v, p: p, n: n }); }
  // —— 任意视图 ——
  h('*', 'quit', '退回上一级视图'); h('*', 'return', '回到用户视图');
  h('*', 'display this', '查看当前视图的配置');
  // —— 用户视图 ——
  h('user', 'system-view', '进入系统视图');
  h('user', 'display version', '查看软件版本');
  h('user', 'display current-configuration', '查看当前配置');
  h('user', 'display saved-configuration', '查看已保存的配置');
  h('user', 'display interface brief', '查看接口简要状态');
  h('user', 'display interface <if>', '查看接口详细信息');
  h('user', 'display ip interface brief', '查看三层接口地址');
  h('user', 'display ip interface [<if>]', '查看接口 IP 信息');
  h('user', 'display vlan [<vid>]', '查看 VLAN');
  h('user', 'display vlan brief', '查看 VLAN 简表');
  h('user', 'display ip routing-table', '查看路由表');
  h('user', 'display mac-address', '查看 MAC 地址表');
  h('user', 'display arp', '查看 ARP 表');
  h('user', 'display stp brief', '查看 STP 端口状态');
  h('user', 'display link-aggregation summary', '查看链路聚合');
  h('user', 'display ospf peer', '查看 OSPF 邻居');
  h('user', 'display acl {all|<num:2000-3999>}', '查看 ACL');
  h('user', 'display dhcp server ip-in-use', '查看 DHCP 已分配地址');
  h('user', 'display local-user', '查看本地用户');
  h('user', 'display users', '查看登录用户');
  h('user', 'save [force]', '保存配置（force 不再确认）');
  h('user', 'reboot', '重启设备');
  h('user', 'ping <ip>', '连通性测试');
  h('user', 'tracert <ip>', '路由跟踪');
  h('user', 'telnet <ip>', '远程登录');
  // —— 系统视图 ——
  h('system', 'sysname <word>', '修改设备名');
  h('system', 'vlan <vid>', '创建并进入 VLAN');
  h('system', 'vlan <vid> to <vid>', '批量创建 VLAN');
  h('system', 'undo vlan <vid>', '删除 VLAN');
  h('system', 'interface <if>', '进入接口视图');
  h('system', 'interface vlan-interface <vid>', '进入 VLAN 虚接口（华为 Vlanif）');
  h('system', 'interface bridge-aggregation <num:1-1024>', '二层聚合口（华为 Eth-Trunk）');
  h('system', 'interface range <if> to <if>', '批量进入接口');
  h('system', 'ip route-static <ip> <masklen> <ip>', '静态路由');
  h('system', 'undo ip route-static <ip> <masklen> [<ip>]', '删除静态路由');
  h('system', 'ospf [<num:1-65535>] [router-id <ip>]', '启用 OSPF 进程');
  h('system', 'rip [<num:1-65535>]', '启用 RIP 进程');
  h('system', 'acl basic <num:2000-2999>', '基本 ACL（华为 acl number 2000）');
  h('system', 'acl advanced <num:3000-3999>', '高级 ACL（华为 acl number 3000）');
  h('system', 'acl number <num:2000-3999>', '旧写法，也能用');
  h('system', 'dhcp enable', '开启 DHCP');
  h('system', 'dhcp server ip-pool <word>', '进入 DHCP 地址池（华为 ip pool）');
  h('system', 'dhcp server forbidden-ip <ip> [<ip>]', '不分配的地址（华为 excluded-ip-address）');
  h('system', 'stp global enable', '全局开启 STP');
  h('system', 'stp mode {stp|rstp|mstp|pvst}', 'STP 模式');
  h('system', 'stp priority <num:0-61440>', '桥优先级');
  h('system', 'local-user <word> [class {manage|network}]', '进入本地用户视图');
  h('system', 'line vty <num:0-63> [<num:0-63>]', '进入 VTY 线路（华为 user-interface vty）');
  h('system', 'line console 0', '进入 Console 线路');
  h('system', 'telnet server enable', '开启 Telnet 服务');
  h('system', 'ssh server enable', '开启 SSH 服务');
  h('system', 'public-key local create rsa', '生成 RSA 密钥');
  h('system', 'port-isolate group <num:1-64>', '端口隔离组');
  h('system', 'loopback-detection global enable', '全局环路检测');
  h('system', 'ipv6', '开启 IPv6');
  h('system', 'info-center loghost <ip>', '日志服务器');
  h('system', 'ntp-service unicast-server <ip>', 'NTP 服务器');
  h('system', 'snmp-agent community {read|write} <word>', 'SNMP 团体字');
  h('system', 'bgp <num:1-4294967295>', '启用 BGP');
  h('system', 'display current-configuration', '查看当前配置');
  h('system', 'save [force]', '保存配置');
  // —— 接口视图 ——
  h('interface', 'description <text*>', '接口描述');
  h('interface', 'shutdown', '关闭接口'); h('interface', 'undo shutdown', '打开接口');
  h('interface', 'port link-type {access|trunk|hybrid}', '端口类型');
  h('interface', 'port access vlan <vid>', 'Access 口所属 VLAN（华为 port default vlan）');
  h('interface', 'port trunk permit vlan {all|<vlist>}', 'Trunk 放行 VLAN（华为 allow-pass）');
  h('interface', 'undo port trunk permit vlan {all|<vlist>}', '取消放行');
  h('interface', 'port trunk pvid vlan <vid>', 'Trunk 本征 VLAN');
  h('interface', 'port hybrid vlan <vlist> {tagged|untagged}', 'Hybrid 口 VLAN');
  h('interface', 'port link-mode {bridge|route}', '二层 / 三层模式（华为 portswitch）');
  h('interface', 'ip address <ip> <masklen>', '配置 IP 地址');
  h('interface', 'undo ip address', '删除 IP 地址');
  h('interface', 'port link-aggregation group <num:1-1024>', '加入聚合组');
  h('interface', 'stp edged-port', '边缘端口（华为 stp edged-port enable）');
  h('interface', 'broadcast-suppression {<num:1-100>|pps <num:0-1488100>}', '广播抑制');
  h('interface', 'port-isolate enable group <num:1-64>', '加入隔离组');
  h('interface', 'loopback-detection enable vlan {all|<vlist>}', '接口环路检测');
  h('interface', 'packet-filter <num:2000-3999> {inbound|outbound}', '应用 ACL（华为 traffic-filter）');
  h('interface', 'dhcp select server', '接口用 DHCP 服务器分配（华为 dhcp select global）');
  h('interface', 'dhcp select relay', 'DHCP 中继');
  h('interface', 'dhcp relay server-address <ip>', '中继服务器地址');
  h('interface', 'port-security port-mode {autolearn|secure|userlogin}', '端口安全模式');
  h('interface', 'port-security max-mac-count <num:1-1024>', '最多学习的 MAC 数');
  h('interface', 'vrrp vrid <num:1-255> virtual-ip <ip>', 'VRRP 虚地址');
  h('interface', 'vrrp vrid <num:1-255> priority <num:1-254>', 'VRRP 优先级');
  h('interface', 'ipv6 address <word>', 'IPv6 地址');
  // —— VLAN 视图 / VLAN 虚接口 ——
  h('vlan', 'name <word>', 'VLAN 名称'); h('vlan', 'description <text*>', 'VLAN 描述');
  h('vlan', 'port <if> [to <if>]', '把 Access 口加入本 VLAN');
  h('vlanif', 'ip address <ip> <masklen>', '网关地址'); h('vlanif', 'description <text*>', '描述');
  h('vlanif', 'dhcp select server', 'DHCP 服务器分配'); h('vlanif', 'dhcp select relay', 'DHCP 中继');
  h('vlanif', 'dhcp relay server-address <ip>', '中继服务器地址');
  h('vlanif', 'shutdown', '关闭'); h('vlanif', 'undo shutdown', '打开');
  // —— 路由协议 ——
  h('ospf', 'area <word>', '进入区域'); h('ospf', 'import-route {direct|static|rip}', '引入路由'); h('ospf', 'silent-interface <if>', '静默接口');
  h('ospf-area', 'network <ip> <wc>', '宣告网段');
  h('rip', 'version {1|2}', 'RIP 版本'); h('rip', 'network <ip>', '宣告网段'); h('rip', 'undo summary', '关闭自动汇总');
  h('bgp', 'peer <ip> as-number <num:1-4294967295>', 'BGP 邻居'); h('bgp', 'address-family ipv4 unicast', '进入 IPv4 地址族');
  // —— ACL ——
  h('acl', 'rule [<num:0-65534>] {permit|deny} [<text*>]', 'ACL 规则'); h('acl', 'undo rule <num:0-65534>', '删除规则');
  // —— DHCP 地址池 ——
  h('pool', 'network <ip> mask <mask>', '分配的网段'); h('pool', 'gateway-list <ip>', '网关'); h('pool', 'dns-list <ip>', 'DNS');
  h('pool', 'expired day <num:0-365>', '租期（华为 lease）');
  // —— 线路 / 本地用户 ——
  h('vty', 'authentication-mode {none|password|scheme}', '认证方式（scheme = 华为 aaa）');
  h('vty', 'set authentication password {simple|hash} <word>', '线路密码');
  h('vty', 'protocol inbound {all|ssh|telnet}', '允许的登录协议'); h('vty', 'user-role {network-admin|network-operator}', '登录后的角色');
  h('vty', 'idle-timeout <num:0-35791> [<num:0-59>]', '空闲超时');
  h('luser', 'password {simple|hash} <word>', '用户密码'); h('luser', 'service-type {telnet|ssh|terminal|ftp|http}', '服务类型');
  h('luser', 'authorization-attribute user-role {network-admin|network-operator}', '用户角色');

  var NS = root.NEX_CLI || (root.NEX_CLI = {});
  NS.cmdlibH3C = L;
  if (typeof module !== 'undefined') module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
