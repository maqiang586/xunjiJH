/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 华为 VRP 命令库扩展（CMDLIB.vrp）
 * ------------------------------------------------------------
 * 纯数据：每条命令的写法 + 中文备注，以及英文报错对应的中文说明。
 * 和 cmdlib.js 同属“命令库”模块，界面和引擎只读取它，不在这里写逻辑。
 *
 * 语法写法：
 *   <中文>      一个参数（如 <id>、<接口名>）
 *   a|b|c       几选一的关键字
 *   [x]         可省略的参数
 *   A / B       同一条备注对应的两种写法
 * 视图：'*' 任意视图；'cfg' 只在配置文件里出现的行。
 */
(function (root) {
  var L = [];
  function V(v, p, n) { L.push({ b: 'huawei', v: v, p: p, n: n }); }
  V("user-view", "system-view", "进入系统视图");
  V("user-view", "display version", "查看版本信息");
  V("user-view", "display current-configuration", "查看当前配置");
  V("user-view", "display ip interface brief", "查看接口 IP 简要信息");
  V("user-view", "display interface <接口名>", "查看接口详细信息");
  V("user-view", "display port vlan", "查看端口 VLAN 归属");
  V("user-view", "display vlan", "查看 VLAN");
  V("user-view", "display ip routing-table", "查看路由表");
  V("user-view", "display mac-address", "查看 MAC 地址表");
  V("user-view", "display arp", "查看 ARP 表");
  V("user-view", "display stp brief", "查看生成树状态");
  V("user-view", "display eth-trunk", "查看链路聚合");
  V("user-view", "display ospf peer brief", "查看 OSPF 邻居");
  V("user-view", "display ospf interface", "查看 OSPF 接口状态");
  V("user-view", "display rip", "查看 RIP 进程与邻居");
  V("user-view", "display rip routing", "查看 RIP 学到的路由");
  V("user-view", "display rip neighbor", "查看 RIP 邻居");
  V("user-view", "display ip pool", "查看 DHCP 地址池");
  V("user-view", "display acl all", "查看所有 ACL 规则");
  V("user-view", "display nat session all", "查看 NAT 地址转换表项");
  V("user-view", "display port-group all", "查看永久端口组");
  V("user-view", "ping <ip>", "连通性测试");
  V("user-view", "tracert <ip>", "路由跟踪");
  V("user-view", "save", "保存配置（会先问 y/n，再问文件名）");
  V("system-view", "sysname <名字>", "修改设备名");
  V("system-view", "vlan <id>", "创建并进入 VLAN 视图");
  V("system-view", "vlan batch <ids>", "批量创建 VLAN（不进入视图）");
  V("system-view", "undo vlan <id>", "删除 VLAN");
  V("system-view", "undo vlan batch <ids>", "批量删除 VLAN");
  V("system-view", "interface <接口名>", "进入接口视图");
  V("system-view", "interface <接口名>.<编号>", "进入子接口（单臂路由，如 GigabitEthernet0/0/0.10）");
  V("system-view", "interface range <起> to <止>", "批量进入多个端口（临时端口组）");
  V("system-view", "port-group group-member <起> to <止>", "批量进入多个端口");
  V("system-view", "port-group <组名>", "创建永久端口组，再 group-member 加成员");
  V("system-view", "ip route-static <目的> <掩码> <下一跳>", "配置静态路由");
  V("system-view", "ip route-static <目的> <掩码> <接口>", "下一跳写成出接口（点到点）");
  V("system-view", "rip [进程号]", "开启 RIP 并进入 RIP 视图");
  V("system-view", "ip pool <名字>", "创建 DHCP 地址池");
  V("system-view", "dhcp enable", "开启 DHCP 服务");
  V("system-view", "nat address-group <编号>", "创建 NAT 公网地址池");
  V("system-view", "acl number <2000-3999>", "创建 ACL（2000-2999 基本 / 3000-3999 高级）");
  V("system-view", "stp mode rstp", "设置生成树模式");
  V("system-view", "stp priority <4096的倍数>", "设置桥优先级");
  V("vlan-view", "description <描述>", "给 VLAN 加备注");
  V("vlan-view", "name <名称>", "给 VLAN 命名（display vlan 的 Description 列）");
  V("vlan-view", "display this", "查看本 VLAN 配置");
  V("interface-view", "shutdown / undo shutdown", "关闭 / 开启接口");
  V("interface-view", "port link-type access|trunk|hybrid", "端口类型");
  V("interface-view", "port default vlan <id>", "Access 口加入 VLAN");
  V("interface-view", "port trunk allow-pass vlan <列表|all>", "Trunk 放行 VLAN");
  V("interface-view", "undo portswitch", "转为路由口（可配 IP）");
  V("interface-view", "ip address <ip> <掩码>", "配置 IP（路由口）");
  V("interface-view", "eth-trunk <编号>", "加入链路聚合组");
  V("interface-view", "stp edged-port enable", "配置边缘端口");
  V("interface-view", "port-security enable", "开启端口安全");
  V("interface-view", "port-security max-mac-num <n>", "限制 MAC 数量");
  V("interface-view", "traffic-filter inbound acl <编号>", "在入方向应用 ACL 过滤；没命中任何规则的报文按真机默认「拒绝」丢弃，所以 ACL 最后要加一条 permit");
  V("interface-view", "packet-filter <编号> inbound", "H3C：在入方向用 ACL 过滤报文；没命中任何规则的报文按真机默认「拒绝」丢弃，所以 ACL 最后要加一条 permit（如 rule permit ip）");
  V("interface-view", "packet-filter <编号> outbound", "H3C：在出方向用 ACL 过滤报文；没命中任何规则的报文按真机默认「拒绝」丢弃，所以 ACL 最后要加一条 permit（如 rule permit ip）");
  V("interface-view", "nat outbound <ACL编号>", "出口做 NAT（Easy IP）");
  V("portgroup-view", "group-member <起> to <止>", "永久端口组里添加成员口");
  V("portgroup-view", "port link-type access|trunk", "批量设置端口类型");
  V("portgroup-view", "quit", "退出端口组（临时端口组随即消失）");
  V("vlanif-view", "dhcp select global", "在本接口用本地全局地址池（服务器与客户端同网段）");
  V("vlanif-view", "dhcp select relay", "改用 DHCP 中继（跨网段找服务器）");
  V("vlanif-view", "dhcp relay server-ip <地址>", "指定 DHCP 服务器地址（中继）");
  V("subif-view", "arp broadcast enable", "允许子接口发送广播 ARP（不配则不通）");
  V("trunk-view", "mode lacp-static", "设置为 LACP 模式");
  V("trunk-view", "mode manual load-balance", "设置为手工负载分担");
  V("pool-view", "network <网段> mask <掩码>", "地址池网段");
  V("pool-view", "gateway-list <ip>", "网关");
  V("pool-view", "dns-list <ip>", "DNS");
  V("pool-view", "excluded-ip-address <ip>", "排除地址");
  V("pool-view", "lease day <n>", "租期");
  V("acl-view", "rule 10 permit ip", "放行其余流量（ACL 末尾缺省是拒绝所有）");
  V("acl-view", "undo rule <序号> | undo rule all", "删除规则");
  V("nat-group-view", "section <序号> <起始IP> <结束IP>", "指定可用的公网地址范围");
  V("ospf-view", "router-id <ip>", "指定 Router ID");
  V("ospf-view", "area 0", "进入区域视图");
  V("ospf-area-view", "network <网段> <反掩码>", "通告网段（/24 的反掩码是 0.0.0.255）");
  V("rip-view", "version 1|2", "设置 RIP 版本（缺省 1；两端必须一致，一般都用 2）");
  V("rip-view", "network <网段>", "通告网段（只写 IP 时按 A/B/C 主类网络处理）");
  V("rip-view", "undo network <网段>", "取消通告");
  V("rip-view", "silent-interface <接口|all>", "抑制接口发送/接收 RIP 报文");

  // —— 补充：模拟器帮助里没列、但常用的华为命令 ——
  V('*', 'quit', '退回上一级视图');
  V('*', 'return', '直接回到用户视图');
  V('*', 'display this', '查看当前视图下的配置');
  V('*', 'display saved-configuration', '查看已保存的配置');
  V('*', 'display interface brief', '查看所有接口的状态（up/down）');
  V('*', 'display vlan <id>', '查看某个 VLAN 里有哪些端口');
  V('*', 'display current-configuration interface <接口名>', '只看某个接口的配置');
  V('*', 'display firewall zone', '查看安全区域及里面的接口');
  V('*', 'display firewall session table', '查看防火墙会话表（哪些流量被放行）');
  V('*', 'display security-policy rule all', '查看所有安全策略');
  V('*', 'display vrrp brief', '查看 VRRP 状态（谁是 Master）');
  V('*', 'display ipsec sa', '查看 IPsec 隧道（安全联盟）');
  V('*', 'display nat server', '查看 NAT Server 映射');
  V('*', 'display ospf peer', '查看 OSPF 邻居详情');
  V('*', 'display ipv6 neighbors', '查看 IPv6 邻居');
  V('*', 'display acl <编号>', '查看某个 ACL 的规则');
  V('*', 'reboot', '重启设备（没保存的配置会丢）');
  V('*', 'reset saved-configuration', '清空已保存的配置（恢复出厂，慎用）');
  V('*', 'startup saved-configuration vrpcfg.zip', '指定下次启动用的配置文件（文件须先 save 过；H3C 只认 .cfg，可加 main / backup）');
  V('*', 'display startup', '查看本次与下次启动用的配置文件');
  V('system-view', 'interface vlanif <id>', '进入 VLAN 三层接口（Vlanif），用来配网关/管理 IP');
  V('system-view', 'undo interface vlanif <id>', '删除 Vlanif 接口');
  V('system-view', 'undo ip route-static <目的> <掩码> <下一跳>', '删除静态路由');
  V('system-view', 'stp mode stp|rstp|mstp', '设置生成树模式');
  V('system-view', 'stp enable / undo stp enable', '开启 / 关闭生成树');
  V('system-view', 'telnet server enable', '开启 Telnet 服务（新版本默认关闭）');
  V('system-view', 'stelnet server enable', '开启 SSH（STelnet）服务');
  V('system-view', 'rsa local-key-pair create', '生成 SSH 用的 RSA 密钥');
  V('system-view', 'aaa', '进入 AAA 视图，管理本地用户');
  V('system-view', 'user-interface vty <起> <止>', '进入远程登录（VTY）线路视图');
  V('system-view', 'user-interface console 0', '进入 Console 口视图');
  V('system-view', 'ospf <进程号> router-id <ip>', '开启 OSPF 并指定 Router ID');
  V('system-view', 'ospf <进程号>', '开启 OSPF 并进入 OSPF 视图');
  V('system-view', 'undo ospf <进程号>', '删除 OSPF 进程');
  V('system-view', 'interface eth-trunk <编号>', '创建链路聚合口');
  V('system-view', 'ipv6', '全局开启 IPv6');
  V('system-view', 'ipv6 route-static <目的> <前缀长度> <下一跳>', '配置 IPv6 静态路由');
  V('system-view', 'firewall zone trust|untrust|dmz|local', '进入安全区域视图（trust 内网 / untrust 外网 / dmz 服务器区）');
  V('system-view', 'security-policy', '进入安全策略视图');
  V('system-view', 'nat-policy', '进入 NAT 策略视图（防火墙）');
  V('system-view', 'nat server <名字> protocol tcp global <公网IP> <端口> inside <内网IP> <端口>', '防火墙发布内网服务器（端口映射）');
  V('system-view', 'ipsec proposal <名字>', '创建 IPsec 安全提议（加密方式）');
  V('system-view', 'ike peer <名字> v2', '创建 IKE 对端（谁和我建隧道）');
  V('system-view', 'ipsec policy <名字> <序号> isakmp', '创建 IPsec 策略');
  V('system-view', 'acl number <编号>', '创建 ACL 并进入 ACL 视图');
  V('system-view', 'dhcp enable', '开启 DHCP 功能');
  V('system-view', 'http server enable', '开启 Web 服务（服务器）');
  V('system-view', 'dns server enable', '开启 DNS 服务（服务器）');
  V('*', 'http server enable', '开启 Web 服务');
  V('*', 'dns server enable', '开启 DNS 服务');
  V('*', 'dns add <域名> <ip>', '添加一条域名解析记录');
  V('*', 'dns <ip>', '设置这台电脑用的 DNS 服务器');
  V('*', 'ip <ip> <掩码> [网关]', '给电脑配置 IP 地址（和网关）');
  V('*', 'dhcp', '电脑自动获取 IP 地址');
  V('*', 'ipconfig', '查看电脑的 IP 配置');
  V('*', 'ipconfig /renew', '电脑重新获取 IP 地址');
  V('*', 'http get <地址>', '访问网页');
  V('*', 'telnet <ip>', '远程登录到另一台设备');
  V('*', 'ping ipv6 <地址>', '测试 IPv6 连通性');
  V('*', 'systemctl start|restart|stop <服务>', '启动 / 重启 / 停止 Linux 服务');
  V('interface-view', 'port link-type access', '把端口设为接入（access）模式，用来接电脑等终端');
  V('interface-view', 'port link-type trunk', '把端口设为干道（trunk）模式，用来连交换机，可走多个 VLAN');
  V('interface-view', 'port link-type hybrid', '把端口设为混合（hybrid）模式');
  V('interface-view', 'undo port default vlan', '端口恢复到默认 VLAN 1');
  V('interface-view', 'undo port trunk allow-pass vlan <列表>', '干道口不再放行这些 VLAN');
  V('interface-view', 'port trunk pvid vlan <id>', '设置干道口的缺省 VLAN');
  V('interface-view', 'description <描述>', '给接口写备注');
  V('interface-view', 'undo description', '删除接口备注');
  V('interface-view', 'shutdown', '关闭接口（管理性关闭）');
  V('interface-view', 'undo shutdown', '打开接口');
  V('interface-view', 'ip address <ip> <掩码>', '给接口配 IP（掩码可写 24 或 255.255.255.0）');
  V('interface-view', 'undo ip address', '删除接口 IP');
  V('interface-view', 'portswitch', '转回二层口（交换口）');
  V('interface-view', 'traffic-filter outbound acl <编号>', '在出方向应用 ACL 过滤；没命中任何规则的报文按真机默认「拒绝」丢弃，所以 ACL 最后要加一条 permit');
  V('interface-view', 'nat server global <公网IP> inside <内网IP>', '把公网地址整个映射到内网服务器');
  V('interface-view', 'nat server protocol tcp global <公网IP> <端口> inside <内网IP> <端口>', '端口映射：公网某端口转到内网服务器');
  V('interface-view', 'dot1q termination vid <id>', '子接口按 VLAN 标签收发（单臂路由）');
  V('interface-view', 'arp broadcast enable', '允许子接口发广播 ARP（单臂路由必配）');
  V('interface-view', 'vrrp vrid <编号> virtual-ip <ip>', '配置 VRRP 虚拟网关地址');
  V('interface-view', 'vrrp vrid <编号> priority <值>', '设置 VRRP 优先级（大的当 Master，默认 100）');
  V('interface-view', 'ipv6 enable', '接口开启 IPv6');
  V('interface-view', 'ipv6 address <地址> <前缀长度>', '给接口配 IPv6 地址');
  V('interface-view', 'ipsec policy <名字>', '在接口上应用 IPsec 策略');
  V('interface-view', 'service-manage ping permit', '允许 ping 防火墙这个接口');
  V('interface-view', 'dhcp select global', '本接口用全局地址池给客户端分地址');
  V('interface-view', 'stp disable', '端口关闭生成树');
  V('aaa', 'local-user <用户名> password irreversible-cipher <密码>', '创建本地用户并设置密码');
  V('aaa', 'local-user <用户名> privilege level <0-15>', '设置用户权限级别（15 最高）');
  V('aaa', 'local-user <用户名> service-type telnet|ssh|terminal|http', '允许该用户用哪种方式登录');
  V('aaa', 'undo local-user <用户名>', '删除本地用户');
  V('vty', 'authentication-mode aaa', '远程登录用用户名+密码（AAA）认证');
  V('vty', 'authentication-mode password', '远程登录只用密码认证');
  V('vty', 'set authentication password cipher <密码>', '设置远程登录密码');
  V('vty', 'protocol inbound ssh|telnet|all', '允许哪种方式远程登录');
  V('vty', 'user privilege level <0-15>', '远程登录用户的权限级别');
  V('vty', 'idle-timeout <分钟>', '空闲多久自动断开');
  V('acl-view', 'rule <序号> permit|deny ip source <源> <反掩码> destination <目的> <反掩码>', '高级 ACL：按源和目的地址放行/拒绝');
  V('acl-view', 'rule <序号> permit|deny source <源> <反掩码>', '基本 ACL：按源地址放行/拒绝');
  V('acl-view', 'rule permit|deny source <源> <反掩码>', '基本 ACL：按源地址放行/拒绝（自动编号）');
  V('acl-view', 'rule permit|deny ip source <源> <反掩码> destination <目的> <反掩码>', '高级 ACL：按源和目的放行/拒绝（自动编号）');
  V('acl-view', 'rule <序号> permit|deny ip', '放行/拒绝所有 IP 流量');
  V('ospf-view', 'area <区域号>', '进入 OSPF 区域视图（0 是骨干区域）');
  V('ospf-view', 'undo area <区域号>', '删除 OSPF 区域');
  V('ospf-view', 'default-route-advertise', '向 OSPF 下发默认路由');
  V('zone', 'add interface <接口名>', '把接口加入这个安全区域');
  V('zone', 'undo add interface <接口名>', '把接口移出安全区域');
  V('zone', 'set priority <值>', '设置区域优先级');
  V('policy', 'rule name <名字>', '新建/进入一条安全策略规则');
  V('policy', 'source-zone <区域>', '规则匹配：从哪个区域来');
  V('policy', 'destination-zone <区域>', '规则匹配：到哪个区域去');
  V('policy', 'source-address <ip> <掩码>', '规则匹配：源地址');
  V('policy', 'destination-address <ip> <掩码>', '规则匹配：目的地址');
  V('policy', 'service <服务>', '规则匹配：服务（如 icmp、http）');
  V('policy', 'action permit', '动作：放行');
  V('policy', 'action deny', '动作：拒绝');
  V('policy', 'action source-nat easy-ip', 'NAT 策略：用出接口地址做源 NAT（内网上网）');
  V('ipsec', 'esp encryption-algorithm <算法>', '设置 ESP 加密算法（如 aes-256）');
  V('ipsec', 'pre-shared-key cipher <密钥>', '设置预共享密钥（两端要一样）');
  V('ipsec', 'remote-address <ip>', '对端的公网地址');
  V('ipsec', 'security acl <编号>', '引用 ACL，定义哪些流量走隧道');
  V('ipsec', 'ike-peer <名字>', '引用 IKE 对端');
  V('ipsec', 'proposal <名字>', '引用安全提议');
  // —— 配置文件里才出现的行（看配置+备注时用） ——
  V('cfg', '#', '');
  V('cfg', 'sysname <名字>', '设备名称');
  V('cfg', 'vlan batch <ids>', '创建的 VLAN');
  V('cfg', 'vlan <id>', 'VLAN 的附加配置');
  V('cfg', 'interface <接口名>', '—— 下面是这个接口的配置 ——');
  V('cfg', 'port default vlan <id>', '这个口属于该 VLAN');
  V('cfg', 'port trunk allow-pass vlan <列表>', '干道口放行这些 VLAN');
  V('cfg', 'undo port trunk allow-pass vlan 1', '干道口不放行 VLAN 1');
  V('cfg', 'ip address <ip> <掩码>', '接口 IP 地址');
  V('cfg', 'ospf <进程号> router-id <ip>', 'OSPF 进程和 Router ID');
  V('cfg', 'network <网段> <反掩码>', '通告进路由协议的网段');
  V('cfg', 'user-interface con 0', '—— Console 口登录设置 ——');
  V('cfg', 'user-interface vty <起> <止>', '—— 远程登录（VTY）设置 ——');
  V('cfg', 'return', '配置结束');
  V('cfg', '!Software Version <版本>', '系统软件版本');

  /* 英文报错/提示 → 中文说明（设备回显保持英文原样，下一行补中文） */
  var HINTS = [
    ['^Error: Unrecognized command', '提示：命令不认识 —— 可能拼错了，或者这个命令不在当前视图下用。输入 ? 看能用哪些命令。'],
    ['^Error: Incomplete command', '提示：命令没写完。单独输入 ? 看这条命令的完整写法。'],
    ['^Error: Ambiguous command', '提示：缩写太短，对上了好几个命令，多打几个字母。'],
    ['^Error: Too many parameters', '提示：参数写多了，^ 指的位置及后面的内容是多余的。'],
    ['^Error: Wrong parameter', '提示：参数不对（编号、地址或名字写错了）。单独输入 ? 可以看本视图每条命令的正确写法。', 'wrongIface'],
    ['^Error: Authentication fail', '提示：用户名或密码不对，认证失败。'],
    ['^Error: (Can not|Failed to) connect', '提示：连不上对方：检查 IP 是否通、对方是否开了 telnet/SSH 服务。'],
    ['^Error: Connection lost', '提示：连接断开了。'],
    ['^Error: IPv6 is not enabled', '提示：还没开启 IPv6，先在系统视图输入 ipv6。'],
    ['^Error: OSPF is not enabled', '提示：还没启用 OSPF，先 ospf 1 再配置。'],
    ['^Error: RIP is not enabled', '提示：还没启用 RIP，先 rip 1 再配置。'],
    ['^Error: (The ACL|ACL .*) does not exist', '提示：这个 ACL 还没建，先 acl number 编号 创建。'],
    ['^Error: The IP pool does not exist', '提示：这个地址池还没建，先 ip pool 名字 创建。'],
    ['^Error: The default VLAN cannot be deleted', '提示：VLAN 1 是默认 VLAN，不能删除。'],
    ['^Error: The saved configuration file does not exist', '提示：还没保存过配置，没有可显示的已保存配置。'],
    ['^Error: The server does not support telnet', '提示：对方没开 telnet 服务。'],
    ['^Error: The sub-interface is not supported on a layer 2 switch', '提示：二层交换机不能建子接口，子接口要在路由器上配。'],
    ['^Error: The user is not allowed to use telnet', '提示：这个用户没有 telnet 权限，要给用户加 service-type telnet。'],
    ['^Error: This is a layer 2 switch, RIP is not supported', '提示：二层交换机不支持 RIP，换三层交换机或路由器。'],
    ['^Error: (The VLAN|VLAN .*) does not exist', '提示：VLAN 还没建，先回系统视图 vlan 编号（或 vlan batch）创建。'],
    ['^Error: (The interface .*|Eth-Trunk.*) does not exist', '提示：这个接口还没创建。'],
    ['^Error: NAT address-group .* does not exist', '提示：NAT 地址池还没建。'],
    ['^Error: (IKE peer|IPsec) .* does not exist', '提示：引用的 IPsec/IKE 配置还没建。'],
    ['^Enter system view, return user view with Ctrl\\+Z', '已进入系统视图（可以配置了）。按 Ctrl+Z 或输入 return 回用户视图。'],
    ['^Are you sure to continue\\? \\(y/n\\)', '确认要继续吗？输入 y 继续，n 取消。'],
    ['^Info: Please input the file name', '输入保存的文件名，直接回车就用默认的 vrpcfg.zip。'],
    ['^Now saving the current configuration', '正在保存配置……'],
    ['^Save the configuration successfully', '保存成功，重启后配置还在。'],
    ['^The current configuration will be written to the device', '当前配置将写入设备（保存）。'],
    ['^Warning: All configuration will be lost', '警告：所有配置都会丢失，确定继续？y 继续，n 取消。'],
    ['^The configuration file will be reset to the factory settings', '配置将恢复出厂设置。'],
    ['^Info: The interface has been added to the zone', '接口已加入安全区域。'],
    ['^Info: The interface has been deleted from the zone', '接口已从安全区域移除。'],
    ['^Info: The max number of VTY users is', '最多允许 5 个用户同时远程登录。'],
    ['^Info: The port has been switched to a Layer 2 port', '端口已切换为二层口（交换口）。'],
    ['^Info: The port has been switched to a Layer 3 port', '端口已切换为三层口（路由口），可以直接配 IP。']
  ];
  var HINT_SPECIAL = {
    wrongIface: { cmd: '^\\s*int(e(r(f(a(c(e)?)?)?)?)?)?\\s', text: '提示：没有这个端口（端口号或类型写错了）。先 display interface brief 看这台设备有哪些端口。' }
  };

  var LIB = root.CMDLIB || (root.CMDLIB = { version: '1.0.0', cmds: [] });
  LIB.vrp = L;
  LIB.hints = { huawei: HINTS, special: HINT_SPECIAL };
  LIB.version = '1.1.0';
  if (typeof module !== 'undefined') module.exports = LIB;
})(typeof window !== 'undefined' ? window : globalThis);
