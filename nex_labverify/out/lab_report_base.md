# 实验预期答案核对

- 运行时间：2026-12-29T07:49:15.426Z
- 被测页面：/workspace/work/w82/dist/网络设备模拟器.html
- 方法：每个实验新开页面 → 载入 → 套用前检查 → 一键载入成品配置 → 推进时钟、重算、每台路由器 / 交换机 display ospf peer 一次 → 套用后检查
- 覆盖：实验共 32 个，核对 31 个；检查 109 条（含每个实验「套用成品配置无报错」一条），通过 105，失败 4；全部通过的实验 27 个
- 没有成品配置的实验：linux-srv
- 重复运行：1 次，结果一致

## 逐条结果

| 实验 | 阶段 | 设备 | 命令 / 输入 | 目标原文 | 预期 | 实际 | 结果 | 可能原因 |
|---|---|---|---|---|---|---|---|---|
| vlan-basic VLAN 基础与端口划分 | 套用成品配置 | SW1 | NEX.applyAnswer('vlan-basic')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| vlan-basic VLAN 基础与端口划分 | 套用后 | PC1 | ping 192.168.10.2 | 在 PC1 上 ping 192.168.10.2，确认同 VLAN 二层互通 | 通 | Reply from 192.168.10.2: bytes=32 time<1ms TTL=29 / Reply from 192.168.10.2: bytes=32 time<1ms TTL=29 / Reply from 192.168.10.2: bytes=32 time<1ms TTL=29 | 通过 |  |
| trunk Trunk 跨交换机 VLAN | 套用成品配置 | SW1、SW2 | NEX.applyAnswer('trunk')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| trunk Trunk 跨交换机 VLAN | 套用后 | PC1 | ping 192.168.10.2 | 在 PC1 上 ping 192.168.10.2，验证跨交换机互通 | 通 | Reply from 192.168.10.2: bytes=32 time<1ms TTL=32 / Reply from 192.168.10.2: bytes=32 time<1ms TTL=32 / Reply from 192.168.10.2: bytes=32 time<1ms TTL=32 | 通过 |  |
| intervlan 三层交换实现 VLAN 间互通 | 套用成品配置 | SW1 | NEX.applyAnswer('intervlan')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| intervlan 三层交换实现 VLAN 间互通 | 套用后 | SW1 | display vlan | 确认 VLAN 10 / VLAN 20 已存在 | 输出匹配 /\b10\b[\s\S]*\b20\b/ | The total number of VLANs is : 3 / VID  Status  Property      MAC-LRN STAT    BC  MC  UC  Description / ------------------------------------------------------------------------------ | 通过 |  |
| intervlan 三层交换实现 VLAN 间互通 | 套用后 | PC1 | ping 192.168.20.10 | PC1 ping 192.168.20.10 跨 VLAN 互通 | 通 | Reply from 192.168.20.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.20.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.20.10: bytes=32 time<1ms TTL=29 | 通过 |  |
| intervlan 三层交换实现 VLAN 间互通 | 套用后 | SW1 | display ip routing-table | display ip routing-table 观察直连路由 | 输出匹配 /192\.168\.10\.0/24\s+Direct[\s\S]*192\.168\.20\.0/24\s+Direct/ | Route Flags: R - relay, D - download to fib / ------------------------------------------------------------------------------ / Routing Tables: Public | 通过 |  |
| one-arm 单臂路由（Router-on-a-Stick） | 套用成品配置 | SW1、R1 | NEX.applyAnswer('one-arm')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| one-arm 单臂路由（Router-on-a-Stick） | 套用后 | R1 | display ip interface brief | display ip interface brief 看到两个子接口 | 输出匹配 /GigabitEthernet0/0/0\.10[\s\S]*GigabitEthernet0/0/0\.20/ | *down: administratively down / ^down: standby / (l): loopback | 通过 |  |
| one-arm 单臂路由（Router-on-a-Stick） | 套用后 | PC1 | ping 192.168.20.10 | PC1 ping 192.168.20.10 通了就成功 | 通 | Reply from 192.168.20.10: bytes=32 time=1ms TTL=35 / Reply from 192.168.20.10: bytes=32 time<1ms TTL=35 / Reply from 192.168.20.10: bytes=32 time<1ms TTL=35 | 通过 |  |
| static 静态路由实现跨网段互通 | 套用前 | PC1 | ping 192.168.2.10 | （配置前）没有静态路由时跨网段不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| static 静态路由实现跨网段互通 | 套用成品配置 | R1、R2 | NEX.applyAnswer('static')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| static 静态路由实现跨网段互通 | 套用后 | PC1 | ping 192.168.2.10 | PC1 ping 192.168.2.10 | 通 | Reply from 192.168.2.10: bytes=32 time=1ms TTL=38 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=38 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=38 | 通过 |  |
| static 静态路由实现跨网段互通 | 套用后 | PC1 | tracert 192.168.2.10 | 用 tracert 观察路径（经 R2 10.0.0.2） | 输出匹配 /10\.0\.0\.2/ | 2    1      ms    1      ms    1      ms  10.0.0.2 | 通过 |  |
| ospf OSPF 单区域动态路由 | 套用成品配置 | R1、R2、R3 | NEX.applyAnswer('ospf')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| ospf OSPF 单区域动态路由 | 套用后 | R1 | display ospf peer brief | display ospf peer brief 邻居 Full | 输出匹配 /Full/ | 0.0.0.0          GigabitEthernet0/0/1             2.2.2.2          Full | 通过 |  |
| ospf OSPF 单区域动态路由 | 套用后 | R1 | display ip routing-table | display ip routing-table Proto 为 OSPF | 输出匹配 /192\.168\.2\.0/24\s+OSPF/ | 192.168.2.0/24  OSPF    10   2           D   10.0.0.2        GigabitEthernet0/0/1 | 通过 |  |
| ospf OSPF 单区域动态路由 | 套用后 | PC1 | ping 192.168.2.10 | PC1 ping 192.168.2.10 | 通 | Reply from 192.168.2.10: bytes=32 time<1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 | 通过 |  |
| ospf-multi OSPF 多区域（ABR 与骨干区域） | 套用成品配置 | R1、R2、R3 | NEX.applyAnswer('ospf-multi')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| ospf-multi OSPF 多区域（ABR 与骨干区域） | 套用后 | R2 | display ospf peer | R2 display ospf peer 看到两个邻居 | 输出匹配 /Full[\s\S]*Full/ | 	 OSPF Process 1 with Router ID 10.1.12.2 / 		 Neighbors  /  Area 1 interface 10.1.12.2(GigabitEthernet0/0/2)'s neighbors | 通过 |  |
| ospf-multi OSPF 多区域（ABR 与骨干区域） | 套用后 | R1 | display ip routing-table | R1 上 192.168.20.0 是 OSPF 学来的 | 输出匹配 /192\.168\.20\.0/24\s+OSPF/ | 192.168.20.0/24  OSPF    10   3           D   10.1.12.2       GigabitEthernet0/0/3 | 通过 |  |
| ospf-multi OSPF 多区域（ABR 与骨干区域） | 套用后 | PC1 | ping 192.168.20.1 | PC1 ping PC2 要通 | 通 | Reply from 192.168.20.1: bytes=32 time=1ms TTL=35 / Reply from 192.168.20.1: bytes=32 time=1ms TTL=35 / Reply from 192.168.20.1: bytes=32 time=1ms TTL=35 | 通过 |  |
| rip RIP 动态路由 | 套用成品配置 | R1、R2 | NEX.applyAnswer('rip')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| rip RIP 动态路由 | 套用后 | R1 | display rip 1 neighbor | display rip neighbor 看到邻居 | 输出匹配 /\d+\.\d+\.\d+\.\d+/ | 10.0.0.2        GigabitEthernet0/0/1              R2 | 通过 |  |
| rip RIP 动态路由 | 套用后 | R1 | display ip routing-table | Proto 为 RIP 的路由 | 输出匹配 /192\.168\.2\.0/24\s+RIP/ | 192.168.2.0/24  RIP     100  1           D   10.0.0.2        GigabitEthernet0/0/1 | 通过 |  |
| rip RIP 动态路由 | 套用后 | PC1 | ping 192.168.2.10 | PC1 ping 192.168.2.10 照样通 | 通 | Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time<1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 | 通过 |  |
| dhcp DHCP 自动分配地址 | 套用成品配置 | R1、PC1、PC2 | NEX.applyAnswer('dhcp')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| dhcp DHCP 自动分配地址 | 套用后 | PC1 | ipconfig /renew | PC1 ipconfig /renew 拿到 192.168.10.x | 输出匹配 /192\.168\.10\.\d+/ | 已通过 DHCP 获取地址：192.168.10.254/24 | 通过 |  |
| dhcp DHCP 自动分配地址 | 套用后 | PC2 | ipconfig /renew | （PC2 同样获取地址，供下一条 ping） | 输出匹配 /192\.168\.10\.\d+/ | 已通过 DHCP 获取地址：192.168.10.253/24 | 通过 |  |
| dhcp DHCP 自动分配地址 | 套用后 | R1 | display ip pool | R1 display ip pool 查看地址池 | 输出匹配 /pool1/ | Pool-name      : pool1 | 通过 |  |
| dhcp DHCP 自动分配地址 | 套用后 | PC1 | ping 192.168.10.253 | PC1 ping PC2 验证互通 | 通 | Reply from 192.168.10.253: bytes=32 time<1ms TTL=29 / Reply from 192.168.10.253: bytes=32 time<1ms TTL=29 / Reply from 192.168.10.253: bytes=32 time<1ms TTL=29 | 通过 |  |
| dhcp-relay DHCP 中继（跨网段分配） | 套用成品配置 | R1、R2、PC1 | NEX.applyAnswer('dhcp-relay')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| dhcp-relay DHCP 中继（跨网段分配） | 套用后 | PC1 | ipconfig | PC1 拿到 192.168.10.x、网关 192.168.10.254 | 输出匹配 /192\.168\.10\.\d+[\s\S]*192\.168\.10\.254/ | Windows IP Configuration / Ethernet adapter Ethernet0/0/0: /    Connection-specific DNS Suffix  . : | 失败 | 输出里没有预期的内容。进一步排查：成品配置无报错，但 PC1 执行 dhcp 回「没有找到可用的 DHCP 服务器」；推断引擎的中继没有在路由器物理三层口（R1 GE0/0/0 dhcp select relay）上生效，或中继请求没转到 R2 的地址池 |
| acl ACL 访问控制 | 套用前 | PC1 | ping 192.168.20.10 | （配置前）两条路都通 | 通 | Reply from 192.168.20.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.20.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.20.10: bytes=32 time<1ms TTL=29 | 通过 |  |
| acl ACL 访问控制 | 套用前 | PC1 | ping 192.168.30.10 | （配置前）两条路都通 | 通 | Reply from 192.168.30.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.30.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.30.10: bytes=32 time<1ms TTL=29 | 通过 |  |
| acl ACL 访问控制 | 套用成品配置 | SW1 | NEX.applyAnswer('acl')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| acl ACL 访问控制 | 套用后 | PC1 | ping 192.168.20.10 | 192.168.20.10 应该不通了 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| acl ACL 访问控制 | 套用后 | PC1 | ping 192.168.30.10 | 192.168.30.10 仍然通 | 通 | Reply from 192.168.30.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.30.10: bytes=32 time<1ms TTL=29 / Reply from 192.168.30.10: bytes=32 time<1ms TTL=29 | 通过 |  |
| acl ACL 访问控制 | 套用后 | SW1 | display acl 3000 | display acl 3000 查看规则 | 输出匹配 /rule 5 deny[\s\S]*rule 10 permit/ | Advanced ACL 3000, 2 rules / Acl's step is 5 /  rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255 (4 matches) | 通过 |  |
| nat NAT 网络地址转换 | 套用前 | PC1 | ping 8.8.8.2 | （配置前）私网地址直接出公网被丢弃 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| nat NAT 网络地址转换 | 套用成品配置 | R1 | NEX.applyAnswer('nat')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| nat NAT 网络地址转换 | 套用后 | PC1 | ping 8.8.8.2 | 再 ping 8.8.8.2 应该通了 | 通 | Reply from 8.8.8.2: bytes=32 time=1ms TTL=32 / Reply from 8.8.8.2: bytes=32 time=1ms TTL=32 / Reply from 8.8.8.2: bytes=32 time<1ms TTL=32 | 通过 |  |
| nat NAT 网络地址转换 | 套用后 | R1 | display nat session all | display nat session all 查看转换表项 | 输出匹配 /8\.8\.8\.2/ | DestAddr  Vpn     : 8.8.8.2 | 通过 |  |
| nat-server NAT Server（内网服务器对外发布） | 套用前 | PubPC | ping 100.1.1.2 | （配置前）PubPC ping 100.1.1.2 通（到 R1 自己） | 通 | Reply from 100.1.1.2: bytes=32 time=1ms TTL=29 / Reply from 100.1.1.2: bytes=32 time=1ms TTL=29 / Reply from 100.1.1.2: bytes=32 time=1ms TTL=29 | 通过 |  |
| nat-server NAT Server（内网服务器对外发布） | 套用成品配置 | R1 | NEX.applyAnswer('nat-server')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| nat-server NAT Server（内网服务器对外发布） | 套用后 | PubPC | ping 100.1.1.2 | PubPC 再 ping 100.1.1.2 | 通 | Reply from 100.1.1.2: bytes=32 time=1ms TTL=35 / Reply from 100.1.1.2: bytes=32 time=1ms TTL=35 / Reply from 100.1.1.2: bytes=32 time=1ms TTL=35 | 通过 |  |
| nat-server NAT Server（内网服务器对外发布） | 套用后 | R1 | display nat server | display nat server 看映射表 | 输出匹配 /100\.1\.1\.2[\s\S]*192\.168\.10\.10/ |   Nat Server Information: /   Interface  : GigabitEthernet0/0/1 /     Global IP/Port     : 100.1.1.2/0  | 通过 |  |
| nat-server NAT Server（内网服务器对外发布） | 套用后 | R1 | display nat session all | display nat session all 看会话（报文被打到内网服务器） | 输出匹配 /192\.168\.10\.10/ | New DestAddr    : 192.168.10.10 | 通过 |  |
| mgmt 设备远程管理（Telnet + AAA） | 套用成品配置 | R1 | NEX.applyAnswer('mgmt')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| mgmt 设备远程管理（Telnet + AAA） | 套用后 | R2 | telnet 10.0.0.1 ⏎ admin ⏎ Huawei@123 | R2 telnet 10.0.0.1，输入用户名 admin、密码 Huawei@123，登录成功后终端切到 R1 | 输出匹配 /<R1>/ | <R1> | 通过 |  |
| ipv6 IPv6 基础 | 套用成品配置 | R1、R2 | NEX.applyAnswer('ipv6')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| ipv6 IPv6 基础 | 套用后 | PC1 | ping ipv6 2001:db8:2::10 | PC1 ping ipv6 2001:db8:2::10 通了就成功 | 通 |     Request time out /     0 packet(s) received /     100.00% packet loss | 失败 | 引擎判不通：R1 上没有到达 2001:db8:2::10 的 IPv6 路由（直连网段之外要配 ipv6 route-static，或检查 ipv6 全局开关）。进一步排查：成品配置执行了 ipv6 route-static，但 R1 display ipv6 routing-table 只有直连两条、没有静态路由；推断静态路由下一跳 2001:db8:12::2 未解析成功而没装表 |
| srv-dns 服务器发布（DNS + NAT Server） | 套用成品配置 | SRV1、PC1、R1 | NEX.applyAnswer('srv-dns')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| srv-dns 服务器发布（DNS + NAT Server） | 套用后 | PC1 | ping www.lab.cn | PC1 dns 192.168.1.100 后 ping www.lab.cn 应该能通 | 通 | Reply from 192.168.1.100: bytes=32 time<1ms TTL=29 / Reply from 192.168.1.100: bytes=32 time<1ms TTL=29 / Reply from 192.168.1.100: bytes=32 time<1ms TTL=29 | 通过 |  |
| srv-dns 服务器发布（DNS + NAT Server） | 套用后 | PC2 | http get 200.1.1.1 | PC2 http get 200.1.1.1 应该能看到页面 | 输出匹配 /200 OK\|<html\|HTTP/1\.[01] 200\|页面/ | <html><head><title>SRV1</title></head> | 通过 |  |
| fw-policy 防火墙安全策略 | 套用前 | PC1 | ping 10.1.1.10 | （配置前）被缺省策略 deny | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fw-policy 防火墙安全策略 | 套用成品配置 | FW1 | NEX.applyAnswer('fw-policy')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| fw-policy 防火墙安全策略 | 套用后 | PC1 | ping 10.1.1.10 | PC1 再 ping 一次 —— 通了 | 通 | Reply from 10.1.1.10: bytes=32 time<1ms TTL=29 / Reply from 10.1.1.10: bytes=32 time<1ms TTL=29 / Reply from 10.1.1.10: bytes=32 time<1ms TTL=29 | 通过 |  |
| fw-policy 防火墙安全策略 | 套用后 | FW1 | display firewall session table | display firewall session table 看会话 | 输出匹配 /10\.1\.1\.10/ | Current Total Sessions : 0 | 失败 | 输出里没有预期的内容。进一步排查：PC1 ping 通（策略已放行），但 FW1 display firewall session table 为 0；推断 ICMP 放行没有记会话，或显示命令读的不是转发时写的会话表 |
| vrrp VRRP 网关冗余 | 套用成品配置 | R1、R2、R3 | NEX.applyAnswer('vrrp')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| vrrp VRRP 网关冗余 | 套用后 | PC1 | ping 10.0.0.3 | PC1 ping 10.0.0.3 应该能通 | 通 | Reply from 10.0.0.3: bytes=32 time=1ms TTL=32 / Reply from 10.0.0.3: bytes=32 time=1ms TTL=32 / Reply from 10.0.0.3: bytes=32 time=1ms TTL=32 | 通过 |  |
| vrrp VRRP 网关冗余 | 套用后 | R1 | display vrrp brief | display vrrp brief 看谁是 Master（R1 优先级 120） | 输出匹配 /Master/ | Total:1     Master:1     Backup:0     Non-active:0 | 通过 |  |
| ipsec IPsec VPN 站点互联 | 套用成品配置 | R1、R2 | NEX.applyAnswer('ipsec')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| ipsec IPsec VPN 站点互联 | 套用后 | PC1 | ping 192.168.2.10 | PC1 ping 192.168.2.10 通 | 通 | Reply from 192.168.2.10: bytes=32 time=1ms TTL=38 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=38 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=38 | 通过 |  |
| ipsec IPsec VPN 站点互联 | 套用后 | R1 | display ipsec sa | R1 display ipsec sa 看建立的隧道 | 输出匹配 /ESP\|SPI\|spi/ | SPI: 008B1EB6  Mode: Tunnel  Protocol: ESP | 通过 |  |
| fault-trunk Trunk 没放行 VLAN | 套用前 | PC1 | ping 192.168.1.20 | PC1 ping 192.168.1.20 —— 不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-trunk Trunk 没放行 VLAN | 套用成品配置 | SW1、SW2 | NEX.applyAnswer('fault-trunk')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| fault-trunk Trunk 没放行 VLAN | 套用后 | PC1 | ping 192.168.1.20 | 改好两端再 ping —— 应该通 | 通 | Reply from 192.168.1.20: bytes=32 time<1ms TTL=32 / Reply from 192.168.1.20: bytes=32 time<1ms TTL=32 / Reply from 192.168.1.20: bytes=32 time<1ms TTL=32 | 通过 |  |
| fault-arp 单臂路由缺一条命令 | 套用前 | PC1 | ping 192.168.10.254 | ping 网关是通的 | 通 | Reply from 192.168.10.254: bytes=32 time=1ms TTL=29 / Reply from 192.168.10.254: bytes=32 time=1ms TTL=29 / Reply from 192.168.10.254: bytes=32 time=1ms TTL=29 | 通过 |  |
| fault-arp 单臂路由缺一条命令 | 套用前 | PC1 | ping 192.168.20.10 | ping 192.168.20.10 不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-arp 单臂路由缺一条命令 | 套用成品配置 | R1 | NEX.applyAnswer('fault-arp')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| fault-arp 单臂路由缺一条命令 | 套用后 | PC1 | ping 192.168.10.254 | 补齐后两处都要通 | 通 | Reply from 192.168.10.254: bytes=32 time=1ms TTL=29 / Reply from 192.168.10.254: bytes=32 time=1ms TTL=29 / Reply from 192.168.10.254: bytes=32 time=1ms TTL=29 | 通过 |  |
| fault-arp 单臂路由缺一条命令 | 套用后 | PC1 | ping 192.168.20.10 | 补齐后两处都要通 | 通 | Reply from 192.168.20.10: bytes=32 time=1ms TTL=35 / Reply from 192.168.20.10: bytes=32 time=1ms TTL=35 / Reply from 192.168.20.10: bytes=32 time=1ms TTL=35 | 通过 |  |
| fault-acl ACL 把所有人都拦了 | 套用前 | PC1 | ping 192.168.2.100 | PC1 ping 192.168.2.100 —— 不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-acl ACL 把所有人都拦了 | 套用前 | PC2 | ping 192.168.2.100 | PC2 也不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-acl ACL 把所有人都拦了 | 套用成品配置 | R1 | NEX.applyAnswer('fault-acl')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| fault-acl ACL 把所有人都拦了 | 套用后 | PC1 | ping 192.168.2.100 | （实验说明：本来只想禁止一台 PC）修复后 PC1 仍被禁止 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-acl ACL 把所有人都拦了 | 套用后 | PC2 | ping 192.168.2.100 | （实验说明：结果全公司都访问不了）修复后其他 PC 恢复访问 | 通 | Reply from 192.168.2.100: bytes=32 time=1ms TTL=32 / Reply from 192.168.2.100: bytes=32 time<1ms TTL=32 / Reply from 192.168.2.100: bytes=32 time<1ms TTL=32 | 通过 |  |
| fault-nat NAT 不生效 | 套用前 | PC1 | ping 200.1.1.10 | PC1 ping 200.1.1.10 —— 不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-nat NAT 不生效 | 套用前 | PC1 | ping 192.168.10.1 | 但 ping 192.168.10.1（网关）是通的 | 通 | Reply from 192.168.10.1: bytes=32 time=1ms TTL=29 / Reply from 192.168.10.1: bytes=32 time=1ms TTL=29 / Reply from 192.168.10.1: bytes=32 time=1ms TTL=29 | 通过 |  |
| fault-nat NAT 不生效 | 套用成品配置 | R1 | NEX.applyAnswer('fault-nat')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| fault-nat NAT 不生效 | 套用后 | PC1 | ping 200.1.1.10 | 改对网段后再 ping | 通 | Reply from 200.1.1.10: bytes=32 time<1ms TTL=32 / Reply from 200.1.1.10: bytes=32 time<1ms TTL=32 / Reply from 200.1.1.10: bytes=32 time<1ms TTL=32 | 通过 |  |
| fault-nat NAT 不生效 | 套用后 | R1 | display nat session all | display nat session all 确认产生了转换表项 | 输出匹配 /200\.1\.1\.10/ | DestAddr  Vpn     : 200.1.1.10 | 通过 |  |
| fault-fw 防火墙接口没加区域 | 套用前 | PC1 | ping 10.1.1.10 | PC1 ping 10.1.1.10 —— 不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-fw 防火墙接口没加区域 | 套用成品配置 | FW1 | NEX.applyAnswer('fault-fw')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| fault-fw 防火墙接口没加区域 | 套用后 | PC1 | ping 10.1.1.10 | 把漏掉的接口加进区域，再 ping | 通 | Reply from 10.1.1.10: bytes=32 time<1ms TTL=29 / Reply from 10.1.1.10: bytes=32 time<1ms TTL=29 / Reply from 10.1.1.10: bytes=32 time<1ms TTL=29 | 通过 |  |
| fault-ospf OSPF 邻居起不来 | 套用前 | PC1 | ping 192.168.2.10 | PC1 ping 192.168.2.10 —— 不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| fault-ospf OSPF 邻居起不来 | 套用成品配置 | R2 | NEX.applyAnswer('fault-ospf')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| fault-ospf OSPF 邻居起不来 | 套用后 | R1 | display ospf peer | 统一区域后等邻居 Full | 输出匹配 /Full/ | State: Full  Mode:Nbr is  Master  Priority: 1 | 通过 |  |
| fault-ospf OSPF 邻居起不来 | 套用后 | PC1 | ping 192.168.2.10 | 再 ping | 通 | Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 | 通过 |  |
| c-vlan 思科：VLAN + Trunk 跨交换机 | 套用成品配置 | SW1、SW2 | NEX.applyAnswer('c-vlan')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| c-vlan 思科：VLAN + Trunk 跨交换机 | 套用后 | PC1 | ping 192.168.10.2 | PC1 ping 192.168.10.2（通） | 通 | Reply from 192.168.10.2: bytes=32 time<1ms TTL=32 / Reply from 192.168.10.2: bytes=32 time<1ms TTL=32 / Reply from 192.168.10.2: bytes=32 time<1ms TTL=32 | 通过 |  |
| c-vlan 思科：VLAN + Trunk 跨交换机 | 套用后 | PC1 | ping 192.168.20.2 | ping 192.168.20.2（不通，不同 VLAN） | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| c-vlan 思科：VLAN + Trunk 跨交换机 | 套用后 | SW1 | enable ⏎ show vlan brief | show vlan brief | 输出匹配 /\b10\b[\s\S]*\b20\b/ | VLAN Name                             Status    Ports / ---- -------------------------------- --------- ------------------------------- / 1    default                          active    Gi1/0/3, Gi1/0/4, Gi1/0/5, | 通过 |  |
| c-roas 思科：单臂路由（Router-on-a-Stick） | 套用成品配置 | SW1、R1 | NEX.applyAnswer('c-roas')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| c-roas 思科：单臂路由（Router-on-a-Stick） | 套用后 | PC1 | ping 192.168.20.10 | PC1 ping 192.168.20.10 通 | 通 | Reply from 192.168.20.10: bytes=32 time=1ms TTL=35 / Reply from 192.168.20.10: bytes=32 time=1ms TTL=35 / Reply from 192.168.20.10: bytes=32 time=1ms TTL=35 | 通过 |  |
| c-ospf 思科 + 华为：OSPF 混合组网 | 套用成品配置 | R1、R2 | NEX.applyAnswer('c-ospf')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| c-ospf 思科 + 华为：OSPF 混合组网 | 套用后 | PC1 | ping 192.168.2.10 | PC1 ping 192.168.2.10 通 | 通 | Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 / Reply from 192.168.2.10: bytes=32 time=1ms TTL=32 | 通过 |  |
| c-nat-dhcp 思科：核心 DHCP + 出口 NAT 上网 | 套用成品配置 | ACC、CORE、EDGE、PC1、PC2 | NEX.applyAnswer('c-nat-dhcp')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| c-nat-dhcp 思科：核心 DHCP + 出口 NAT 上网 | 套用后 | PC1 | ipconfig /renew | PC1 ipconfig /renew 拿到地址 | 输出匹配 /\d+\.\d+\.\d+\.\d+/ | 已通过 DHCP 获取地址：192.168.10.254/24 | 通过 |  |
| c-nat-dhcp 思科：核心 DHCP + 出口 NAT 上网 | 套用后 | PC1 | ping 203.0.113.10 | ping 203.0.113.10 通 | 通 | Reply from 203.0.113.10: bytes=32 time=1ms TTL=35 / Reply from 203.0.113.10: bytes=32 time=1ms TTL=35 / Reply from 203.0.113.10: bytes=32 time=1ms TTL=35 | 通过 |  |
| c-nat-dhcp 思科：核心 DHCP + 出口 NAT 上网 | 套用后 | EDGE | enable ⏎ show ip nat translations | EDGE show ip nat translations | 输出匹配 /203\.0\.113/ | Pro  Inside global         Inside local          Outside local         Outside global / Total number of translations: 0 | 失败 | 输出里没有预期的内容。进一步排查：PC1 ping 203.0.113.10 通，但 EDGE show ip nat translations 为 0；推断思科 NAT 转发时写的会话没有进 show ip nat translations 读取的表 |
| c-asa 思科 ASA：内网上网 + DMZ 发布网站 | 套用成品配置 | ASA | NEX.applyAnswer('c-asa')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| c-asa 思科 ASA：内网上网 + DMZ 发布网站 | 套用后 | PC1 | ping 203.0.113.10 | PC1 ping 203.0.113.10 通 | 通 | Reply from 203.0.113.10: bytes=32 time<1ms TTL=29 / Reply from 203.0.113.10: bytes=32 time<1ms TTL=29 / Reply from 203.0.113.10: bytes=32 time<1ms TTL=29 | 通过 |  |
| c-asa 思科 ASA：内网上网 + DMZ 发布网站 | 套用后 | NET | http get 203.0.113.5 | NET 上 http get 203.0.113.5 能打开网页 | 输出匹配 /200 OK\|<html\|HTTP/1\.[01] 200\|页面/ | <html><head><title>WEB</title></head> | 通过 |  |
| c-asa 思科 ASA：内网上网 + DMZ 发布网站 | 套用后 | NET | ping 192.168.1.10 | NET ping 192.168.1.10 不通 | 不通 | Request timed out. / Request timed out. / Request timed out. | 通过 |  |
| c-ssh 思科：SSH 远程管理 | 套用成品配置 | R1 | NEX.applyAnswer('c-ssh')（= 界面「一键载入成品配置」） | 成品配置逐条执行无 Error | 无报错 | 无报错 | 通过 |  |
| c-ssh 思科：SSH 远程管理 | 套用后 | PC1 | telnet 192.168.1.1 ⏎ admin ⏎ Admin@123 | PC1 telnet 192.168.1.1，用 admin / Admin@123 登录 | 输出匹配 /R1[#>]/ | R1> | 通过 |  |

## 覆盖率（逐实验）

| 实验 | 目标条数 | 有成品配置 | 检查条数 | 通过 | 失败 | 未核对部分及原因 |
|---|---|---|---|---|---|---|
| vlan-basic VLAN 基础与端口划分 | 4 | 有 | 1 | 1 | 0 | 「把 E0/0/2 改到 VLAN 20 再 ping」是观察题，没有给出明确预期 |
| trunk Trunk 跨交换机 VLAN | 4 | 有 | 1 | 1 | 0 |  |
| intervlan 三层交换实现 VLAN 间互通 | 5 | 有 | 3 | 3 | 0 |  |
| one-arm 单臂路由（Router-on-a-Stick） | 5 | 有 | 2 | 2 | 0 |  |
| static 静态路由实现跨网段互通 | 5 | 有 | 3 | 3 | 0 |  |
| ospf OSPF 单区域动态路由 | 5 | 有 | 3 | 3 | 0 |  |
| ospf-multi OSPF 多区域（ABR 与骨干区域） | 7 | 有 | 3 | 3 | 0 | 「反例：把区域 0 改成区域 2 再 ping」是思考题，未核对 |
| rip RIP 动态路由 | 5 | 有 | 3 | 3 | 0 |  |
| dhcp DHCP 自动分配地址 | 6 | 有 | 4 | 4 | 0 |  |
| dhcp-relay DHCP 中继（跨网段分配） | 5 | 有 | 1 | 0 | 1 |  |
| acl ACL 访问控制 | 6 | 有 | 5 | 5 | 0 |  |
| nat NAT 网络地址转换 | 6 | 有 | 3 | 3 | 0 |  |
| nat-server NAT Server（内网服务器对外发布） | 5 | 有 | 4 | 4 | 0 |  |
| mgmt 设备远程管理（Telnet + AAA） | 5 | 有 | 1 | 1 | 0 | 登录后在 R1 上敲 display ip interface brief：界面终端会切到 R1 标签，脚本里的 NE.execute 仍对 R2 执行，未自动核对 |
| ipv6 IPv6 基础 | 6 | 有 | 1 | 0 | 1 | display ipv6 neighbors 为观察项，未核对内容 |
| srv-dns 服务器发布（DNS + NAT Server） | 5 | 有 | 2 | 2 | 0 |  |
| fw-policy 防火墙安全策略 | 6 | 有 | 3 | 2 | 1 | 「把 action 改成 deny 再试」为观察题 |
| vrrp VRRP 网关冗余 | 7 | 有 | 2 | 2 | 0 | 「shutdown R1 GE0/0/2 看 R2 接管」未核对（需改配置） |
| linux-srv Linux 服务器（DNS + Apache） | 7 | 无 | 0 | 0 | 0 | 方案库没有 linux-srv 的成品配置（LABLIB.answers 无此键），目标需要 vi 编辑区域文件，未自动核对 |
| ipsec IPsec VPN 站点互联 | 8 | 有 | 2 | 2 | 0 |  |
| fault-trunk Trunk 没放行 VLAN | 4 | 有 | 2 | 2 | 0 |  |
| fault-arp 单臂路由缺一条命令 | 5 | 有 | 4 | 4 | 0 |  |
| fault-acl ACL 把所有人都拦了 | 4 | 有 | 4 | 4 | 0 | 修复后的预期取自实验说明 desc，目标 goals 未写明 |
| fault-nat NAT 不生效 | 4 | 有 | 4 | 4 | 0 |  |
| fault-fw 防火墙接口没加区域 | 4 | 有 | 2 | 2 | 0 |  |
| fault-ospf OSPF 邻居起不来 | 4 | 有 | 3 | 3 | 0 |  |
| c-vlan 思科：VLAN + Trunk 跨交换机 | 5 | 有 | 3 | 3 | 0 |  |
| c-roas 思科：单臂路由（Router-on-a-Stick） | 5 | 有 | 1 | 1 | 0 |  |
| c-ospf 思科 + 华为：OSPF 混合组网 | 5 | 有 | 1 | 1 | 0 |  |
| c-nat-dhcp 思科：核心 DHCP + 出口 NAT 上网 | 5 | 有 | 3 | 2 | 1 |  |
| c-asa 思科 ASA：内网上网 + DMZ 发布网站 | 5 | 有 | 3 | 3 | 0 |  |
| c-ssh 思科：SSH 远程管理 | 5 | 有 | 1 | 1 | 0 |  |
