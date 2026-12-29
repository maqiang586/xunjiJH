# 报错信息核对

- 运行时间：2026-12-29T09:07:22.467Z
- 被测页面：/workspace/work/intg_all8.html
- 静态盘点：报错落点 84 处，被本次用例实际触发 31 处（分类见下表）
- 动态核对：用例 61 条，预期报错出现 52，不符 9；带质量标记 27 条（与预期不符 9，无下一步（没说该怎么做） 21，未翻译（只有英文，没有中文说明） 10，无提示（静默） 1，原始 / 内部样式 1）
- 重复运行 2 次，结果一致

## 盘点分类

| 类别 | 落点数 | 已触发核对 |
|---|---|---|
| 界面提示（toast bad） | 19 | 8 |
| 命令行 Error:（华为 / 华三） | 47 | 17 |
| 命令行 %（思科 / 华三） | 14 | 3 |
| 导入 / 操作结果 message | 3 | 2 |
| ping 失败原因（动态生成） | 1 | 1 |

## 逐条核对

| 编号 | 区域 | 场景 | 触发 / 输入 | 预期 | 实际显示 | 显示位置 | 结果 | 清楚 | 准确 | 有下一步 | 质量标记 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| HW-01 | 命令行·华为 | 拼错命令 | foobar | Error: Unrecognized command |          ^ ⏎ Error: Unrecognized command found at '^' position. ⏎ // 提示：命令不认识 —— 可能拼错了，或者这个命令不在当前视图下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-02 | 命令行·华为 | 命令没写完 | system-view → interface | Error: Incomplete command |          ^ ⏎ Error: Incomplete command found at '^' position. ⏎ // 提示：命令没写完。单独输入 ? 看这条命令的完整写法。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-03 | 命令行·华为 | 参数越界（VLAN 1-4094） | system-view → vlan 5000 | Error: Wrong parameter |               ^ ⏎ Error: Wrong parameter found at '^' position. ⏎ // 提示：参数不对（编号、地址或名字写错了）。单独输入 ? 可以看本视图每条命令的正确写法。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-04 | 命令行·华为 | 多余参数 | display version extra extra | Error: (Too many parameters\|Unrecognized command\|Wrong parameter) | Huawei Versatile Routing Platform Software ⏎ VRP (R) software, Version 5.170 (AR6121) ⏎ Copyright (C) 2012-2024 Huawei Technologies Co., Ltd. ⏎ AR6121E uptime is 0 day, 0 hour, 3 minutes ⏎ SDRAM Memory Size   : 1024 M bytes ⏎ Flash Memory Size   : 512 M bytes ⏎ MPU version information : ⏎   1. PCB   | 命令行输出 | 失败 | 是 | 否 | 否 | 与预期不符、无下一步（没说该怎么做） |
| HW-05 | 命令行·华为 | 缩写有歧义 | di | Error: Ambiguous command\|Error: Incomplete\|Error: Unrecognized |          ^ ⏎ Error: Unrecognized command found at '^' position. ⏎ // 提示：命令不认识 —— 可能拼错了，或者这个命令不在当前视图下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-06 | 命令行·华为 | 在用户视图敲系统视图命令 | vlan 10 | Error: Unrecognized command |          ^ ⏎ Error: Unrecognized command found at '^' position. ⏎ // 提示：命令不认识 —— 可能拼错了，或者这个命令不在当前视图下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-07 | 命令行·华为 | 非法 IP | system-view → interface GigabitEthernet0/0/1 → ip address 300.1.1.1 24 | Error: (Wrong parameter\|The specified IP address is invalid) |                                          ^ ⏎ Error: Wrong parameter found at '^' position. ⏎ // 提示：参数不对（编号、地址或名字写错了）。单独输入 ? 可以看本视图每条命令的正确写法。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-08 | 命令行·华为 | 同网段冲突 | system-view → interface GigabitEthernet0/0/0 → ip address 10.1.1.1 24 → quit → interface GigabitEthernet0/0/1 → ip address 10.1.1.2 24 | Error: The specified (IP )?address conflicts | Error: The specified address conflicts with another address. | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| HW-09 | 命令行·华为 | 删缺省 VLAN | system-view → undo vlan 1 | Error: The default VLAN cannot be deleted | Error: The default VLAN cannot be deleted. ⏎ // 提示：VLAN 1 是默认 VLAN，不能删除。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-10 | 命令行·华为 | 引用不存在的 ACL | system-view → interface GigabitEthernet0/0/1 → traffic-filter inbound acl 3999 | does not exist\|Error | Error: ACL 3999 does not exist. ⏎ // 提示：请先在系统视图执行 acl number 3999 创建该 ACL。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-11 | 命令行·华为 | 没开 OSPF 就查邻居 | display ospf peer | OSPF\|not enabled\|does not exist/ | Error: OSPF is not enabled. ⏎ // 提示：还没启用 OSPF，先 ospf 1 再配置。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-12 | 命令行·华为 | 没开全局 ipv6 就配地址 | system-view → interface GigabitEthernet0/0/1 → ipv6 address 2001:db8::1 64 | IPv6 is not enabled\|Error | // 提示：还没在系统视图执行 ipv6（全局开启 IPv6），接口地址配了也不会生效。 | 命令行输出 | 失败 | 是 | 否 | 是 | 与预期不符 |
| HW-13 | 命令行·华为 | 二层交换机建子接口 | system-view → interface GigabitEthernet0/0/1.10 | sub-interface is not supported\|Error | Error: The sub-interface is not supported on a layer 2 switch. ⏎ // 提示：S3700 是二层交换机，没有子接口；单臂路由请用路由器（AR6121）或三层交换机（S5700）。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-14 | 命令行·华为 | 二层交换机开 RIP | system-view → rip 1 | RIP is not supported\|Error | Error: This is a layer 2 switch, RIP is not supported. ⏎ // 提示：S3700 是二层交换机，路由功能请用 S5700/路由器。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-15 | 命令行·华为 | 删不存在的文件 | delete nofile.cfg | The file does not exist\|Error |          ^ ⏎ Error: Unrecognized command found at '^' position. ⏎ // 提示：命令不认识 —— 可能拼错了，或者这个命令不在当前视图下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-16 | 命令行·华为 | 保存文件扩展名不对 | save abc.txt | The file name is invalid\|Error | Now saving the current configuration to the slot 0. ⏎ // 正在保存配置…… ⏎ Save the configuration successfully. ⏎ // 保存成功，重启后配置还在。 | 命令行输出 | 失败 | 是 | 否 | 是 | 与预期不符 |
| HW-17 | 命令行·华为 | telnet 不可达地址 | telnet 9.9.9.9 | Can'?t connect\|Can not connect\|Failed to connect |   Press CTRL_] to quit telnet mode ⏎   Trying 9.9.9.9 ... ⏎   Error: Can't connect to the remote host ⏎ // 原因：源设备未配置 IP 地址 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-18 | 命令行·华为 | 查不存在的地址池 | display ip pool name nope | does not exist\|Error | Error: The pool nope does not exist. | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| HW-19 | 命令行·华为 | 引用不存在的 IKE 对端 | system-view → ipsec policy p1 10 isakmp → ike-peer nope | IKE peer nope does not exist\|Error | Error: IKE peer nope does not exist. ⏎ // 提示：引用的 IPsec/IKE 配置还没建。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-20 | 命令行·华为 | 引用不存在的地址池组 | system-view → acl 2000 → quit → interface GigabitEthernet0/0/1 → nat outbound 2000 address-group 9 | address-group 9 does not exist\|Error | Error: NAT address-group 9 does not exist. ⏎ // 提示：请先在系统视图执行 nat address-group 9 创建公网地址池。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-21 | 命令行·华为 | 查不存在的 VLAN | display vlan 77 | The VLAN does not exist\|Error | Error: The VLAN does not exist. ⏎ // 提示：VLAN 还没建，先回系统视图 vlan 编号（或 vlan batch）创建。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| HW-22 | 命令行·华为 | Eth-Trunk 没写编号 | system-view → interface Eth-Trunk | Error |                    ^ ⏎ Error: Incomplete command found at '^' position. | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| HW-23 | 命令行·华为 | 用网络号当地址 | system-view → interface GigabitEthernet0/0/1 → ip address 10.2.2.0 24 | The specified IP address is invalid | Error: The specified IP address is invalid. | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| H3-01 | 命令行·华三 | 拼错命令 | displya version | % Unrecognized command |       ^ ⏎ % Unrecognized command found at '^' position. | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| H3-02 | 命令行·华三 | 参数越界 | system-view → vlan 5000 | Wrong parameter\|Error\|% |            ^ ⏎ % Wrong parameter found at '^' position. | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| H3-03 | 命令行·华三 | 删缺省 VLAN | system-view → undo vlan 1 | Can't delete default VLAN | Error: Can't delete default VLAN. | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| H3-04 | 命令行·华三 | 同网段冲突 | system-view → interface Vlan-interface1 → ip address 10.1.1.1 24 → quit → interface Vlan-interface2 → ip address 10.1.1.2 24 | overlaps with another interface | This subnet overlaps with another interface! | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| CS-01 | 命令行·思科 | 拼错命令 | enable → foobar | % (Invalid input\|Unrecognized command) |         ^ ⏎ % Invalid input detected at '^' marker. ⏎ // 提示：这里写错了，或者这条命令不在当前模式下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| CS-02 | 命令行·思科 | 命令没写完 | enable → show | % Incomplete command | % Incomplete command. ⏎ // 提示：命令没写完，后面加个空格和 ? 看还要什么参数。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| CS-03 | 命令行·思科 | 缩写有歧义 | enable → c | % Ambiguous command | % Incomplete command. ⏎ // 提示：命令没写完，后面加个空格和 ? 看还要什么参数。 | 命令行输出 | 失败 | 是 | 否 | 是 | 与预期不符 |
| CS-04 | 命令行·思科 | 接口名不存在 | enable → configure terminal → interface Foo0/0 | %Invalid interface\|% Invalid input |                           ^ ⏎ % Invalid input detected at '^' marker. ⏎ // 提示：这里写错了，或者这条命令不在当前模式下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| CS-05 | 命令行·思科 | 用户模式进配置模式（没 enable） | configure terminal | % Invalid input\|% |         ^ ⏎ % Invalid input detected at '^' marker. ⏎ // 提示：这里写错了，或者这条命令不在当前模式下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| CS-06 | 命令行·思科 | 同网段冲突 | enable → configure terminal → interface GigabitEthernet0/0/0 → ip address 10.1.1.1 255.255.255.0 → exit → interface GigabitEthernet0/0/1 → ip address 10.1.1.5 255.255.255.0 | overlaps with GigabitEthernet0\/0\/0 | % 10.1.1.0 overlaps with GigabitEthernet0/0/0 | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| CS-07 | 命令行·思科 | 非法下一跳 | enable → configure terminal → ip route 1.1.1.0 255.255.255.0 0.0.0.0 | %Invalid next hop\|% |  | 命令行输出 | 失败 | 否 | 否 | 否 | 与预期不符、无提示（静默） |
| CS-08 | 命令行·思科 | 用网络号当地址 | enable → configure terminal → interface GigabitEthernet0/0/1 → ip address 10.2.2.0 255.255.255.0 | Bad mask | Bad mask /24 for address 10.2.2.0 | 命令行输出 | 通过 | 是 | 是 | 否 | 未翻译（只有英文，没有中文说明）、无下一步（没说该怎么做） |
| PC-01 | 命令行·电脑 | 拼错命令 | foobar | 不是内部或外部命令\|not recognized\|不认识\|Unknown\|未知 |      ^ ⏎ Error: Unrecognized command found at '^' position. ⏎ // 提示：命令不认识 —— 可能拼错了，或者这个命令不在当前视图下用。输入 ? 看能用哪些命令。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| PC-02 | 命令行·电脑 | 没配 IP 就 ping | ping 1.1.1.1 | 失败原因\|未配置\|没有配置\|General failure\|unreachable/ | Pinging 1.1.1.1 with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for 1.1.1.1: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：源设备未配置 IP 地址 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| PC-03 | 命令行·电脑 | 没有 DHCP 服务器 | ipconfig /renew | DHCP\|没有找到 | DHCP 请求失败：没有找到可用的 DHCP 服务器。 ⏎ 请检查：① 服务器是否执行 dhcp enable ② 是否创建 ip pool ③ 三层接口是否配置 dhcp select global ④ 链路与 VLAN 是否正确。 ⏎ 跨网段的话还要配中继：网关接口下 dhcp select relay + dhcp relay server-ip <服务器地址>。 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| PC-04 | 命令行·电脑 | 非法地址 | ping 999.1.1.1 | 无效\|invalid\|could not find\|找不到\|不是合法\|Ping request could not find/ | Pinging 999.1.1.1 with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for 999.1.1.1: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：源设备未配置 IP 地址 | 命令行输出 | 失败 | 是 | 否 | 是 | 与预期不符 |
| PC-05 | 命令行·电脑 | 没配 DNS 就 ping 域名 | ping www.lab.cn | could not find host\|DNS\|找不到\|无法解析/ | Pinging www.lab.cn with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for www.lab.cn: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：源设备未配置 IP 地址 | 命令行输出 | 失败 | 是 | 否 | 是 | 与预期不符 |
| LX-01 | 命令行·Linux | 拼错命令 | foobar | command not found | bash: foobar: command not found ⏎ // 输入 help 看这台服务器支持哪些命令 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| LX-02 | 命令行·Linux | 读不存在的文件 | cat /nope | No such file | cat: /nope: No such file or directory | 命令行输出 | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| LX-03 | 命令行·Linux | 启动不存在的服务 | systemctl start nope | not found\|Failed | Failed to start nope: Unit nope.service not found. ⏎ // 提示：这台服务器上的服务是 httpd（Web）、named（DNS）、vsftpd（FTP）。 | 命令行输出 | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| NET-01 | ping 失败原因 | 没有路由 | ping 192.168.2.10 | 失败原因： | Pinging 192.168.2.10 with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for 192.168.2.10: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：R1 上没有到达 192.168.2.10 的路由（检查静态 / 动态路由是否配全，回程方向也要配） | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| NET-02 | ping 失败原因 | ACL 拒绝 | ping 192.168.2.100 | ACL | Pinging 192.168.2.100 with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for 192.168.2.100: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：ACL 3000 拒绝了该流量 (192.168.1.10 -> 192.168.2.100) | 命令行输出 | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| NET-03 | ping 失败原因 | Trunk 没放行 VLAN | ping 192.168.1.20 | VLAN\|Trunk\|trunk\|放行 | Pinging 192.168.1.20 with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for 192.168.1.20: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：PC1(192.168.1.10/24) 和 192.168.1.20 在同一网段，属于直连访问、不经过网关 —— 查两点之间的线缆，以 | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| NET-04 | ping 失败原因 | 防火墙接口没加区域 | ping 10.1.1.10 | 安全区域\|zone/ | Pinging 10.1.1.10 with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for 10.1.1.10: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：FW1 的出接口 GE1/0/0 不属于任何安全区域，报文被丢弃（先 firewall zone trust / untrust，再 add int | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| NET-05 | ping 失败原因 | OSPF 区域不一致 | ping 192.168.2.10 | 路由\|OSPF\|区域 | Pinging 192.168.2.10 with 32 bytes of data: ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Request timed out. ⏎ Ping statistics for 192.168.2.10: ⏎     Packets: Sent = 4, Received = 0, Lost = 4 (100% loss), ⏎ 失败原因：R1 上没有到达 192.168.2.10 的路由（检查静态 / 动态路由是否配全，回程方向也要配） | 命令行输出 | 通过 | 是 | 是 | 是 |  |
| UI-01 | 界面·图库 | 空画布保存 | 空画布保存 | 画布是空的，先搭点东西再保存 | 画布是空的，先搭点东西再保存 | 提示条（toast） | 通过 | 是 | 是 | 是 |  |
| UI-02 | 界面·图库 | 图库为空时全部导出 | 图库为空时全部导出 | 图库里还没有拓扑 | 图库里还没有拓扑 | 提示条（toast） | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| UI-03 | 界面·图库 | 浏览器存储满 | 浏览器存储满 | 浏览器存储满了 | 浏览器存储满了：先导出几个拓扑再删掉 | 提示条（toast） | 通过 | 是 | 是 | 是 |  |
| UI-04 | 界面·图库 | 打开损坏的拓扑 | 打开损坏的拓扑 | 读不出来\|打开出错 | （未捕获异常：Cannot read properties of undefined (reading 'find')） | 无（异常抛到浏览器控制台） | 失败 | 否 | 否 | 否 | 与预期不符、原始 / 内部样式、无下一步（没说该怎么做） |
| UI-05 | 界面·导入 | 拓扑文件选成乱码 | 拓扑文件选成乱码 | 没找到能识别\|读不出\|不是拓扑文件 | 导入完成，有部分命令未生效 | 提示条（toast） | 失败 | 是 | 否 | 否 | 与预期不符、无下一步（没说该怎么做） |
| UI-06 | 界面·导入 | 导入空配置 | 导入空配置 | 文件里没找到能识别的配置 | 文件里没找到能识别的配置。请选「导出配置」生成的文件，或设备的 display current-configuration 文本。 | 返回值（界面另行显示） | 通过 | 是 | 是 | 是 |  |
| UI-07 | 界面·导入 | 配置缺「设备：名字（型号）」表头 | 配置缺「设备：名字（型号）」表头 | 表头 | 这份配置没有「设备：名字（型号）」表头，不知道该配到哪台设备。先双击打开那台设备再导入，或在设备命令行上方点「导入配置」。 | 返回值（界面另行显示） | 通过 | 是 | 是 | 是 |  |
| UI-08 | 界面·连线 | 接到已占用的口 | 接到已占用的口 | 已被占用\|已经连着线\|占用 | Router 的 GigabitEthernet0/0/0 已被占用 | 返回值（界面另行显示） | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| UI-09 | 界面·实验 | 没有成品配置的实验点一键载入 | 没有成品配置的实验点一键载入 | 这个实验没有成品配置 | 这个实验没有成品配置 | 返回值（界面另行显示） | 通过 | 是 | 是 | 是 |  |
| UI-11 | 界面·工具条 | 空画布点「导出配置」 | 空画布点「导出配置」 | 当前没有设备可导出 | 当前没有设备可导出 | 提示条（toast） | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| UI-12 | 界面·设备 | 设备详情里把名字清空保存 | 设备详情里把名字清空保存 | 设备名不能为空 | 设备名不能为空 | 提示条（toast） | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| UI-13 | 界面·设备 | 设备名带空格 | 设备名带空格 | 设备名不能有空格 | 设备名不能有空格（真机 sysname / hostname 也不允许） | 提示条（toast） | 通过 | 是 | 是 | 否 | 无下一步（没说该怎么做） |
| UI-10 | 界面·图库 | 空画布、空名字保存 | 空画布、空名字保存 | 画布是空的 | 画布是空的，先搭点东西再保存 | 提示条（toast） | 通过 | 是 | 是 | 是 |  |

## 盘点明细（未触发的落点 = 本次未核对）

| 类别 | 文本（源码原样，${} 为运行时填入） | 源码行 | 已核对 |
|---|---|---|---|
| 界面提示（toast bad） | res.message | 18854 | 否 |
| 界面提示（toast bad） | `${dev.hostname} 的 ${port.name} 已被占用` | 18913 | 是 |
| 界面提示（toast bad） | '当前没有设备可导出' | 21290 | 是 |
| 界面提示（toast bad） | `导出自检：${n} 处和真机写法不一致，上真机前请看 README「上真机前核对清单」` | 21312 | 否 |
| 界面提示（toast bad） | '文件读取失败' | 21331 | 否 |
| 界面提示（toast bad） | '浏览器存储满了：先导出几个拓扑再删掉' | 22397 | 是 |
| 界面提示（toast bad） | '拓扑保存失败：' + (tx.error && tx.error.message) | 22407 | 否 |
| 界面提示（toast bad） | '拓扑保存失败：' + e.message | 22408 | 否 |
| 界面提示（toast bad） | '画布是空的，先搭点东西再保存' | 22474 | 是 |
| 界面提示（toast bad） | '这份拓扑读不出来' | 22499 | 否 |
| 界面提示（toast bad） | '图库里还没有拓扑' | 22552 | 是 |
| 界面提示（toast bad） | '画布是空的' | 22554 | 是 |
| 界面提示（toast bad） | t.name + ' 打开出错：' + e.message | 23037 | 否 |
| 界面提示（toast bad） | p.name + ' 已经连着线了，先删线或换个口' | 23181 | 否 |
| 界面提示（toast bad） | '设备名不能为空' | 23580 | 是 |
| 界面提示（toast bad） | '设备名不能有空格（真机 sysname / hostname 也不允许）' | 23581 | 是 |
| 界面提示（toast bad） | '拓扑图库不可用' | 23608 | 否 |
| 界面提示（toast bad） | c.msg \|\| '图片不能用' | 31677 | 否 |
| 界面提示（toast bad） | x.msg | 31678 | 否 |
| 命令行 Error:（华为 / 华三） | Error: ${kind}${needsCommand ? | 4939 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The specified IP address is invalid. | 4963 | 是 |
| 命令行 Error:（华为 / 华三） | Error: The specified address conflicts with another address. | 4980 | 是 |
| 命令行 Error:（华为 / 华三） | Error: The VLAN does not exist. | 5680 | 是 |
| 命令行 Error:（华为 / 华三） | Error: The Eth-Trunk${idArg} does not exist. | 5939 | 否 |
| 命令行 Error:（华为 / 华三） | Error: OSPF is not enabled. | 5986 | 是 |
| 命令行 Error:（华为 / 华三） | Error: RIP is not enabled. | 6109 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The pool ${name} does not exist. | 6187 | 是 |
| 命令行 Error:（华为 / 华三） | Error: The IP pool does not exist. | 6187 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The ACL does not exist. | 6237 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The interface Vlanif${iface.vlanId} does not exist. | 6447 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The interface Eth-Trunk${iface.trunkId} does not exist. | 6452 | 否 |
| 命令行 Error:（华为 / 华三） | Error: ACL ${id} does not exist. | 8081 | 是 |
| 命令行 Error:（华为 / 华三） | Error: IKE peer ${name} does not exist. | 8089 | 是 |
| 命令行 Error:（华为 / 华三） | Error: IPsec proposal ${name} does not exist. | 8096 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The saved configuration file does not exist. | 8248 | 否 |
| 命令行 Error:（华为 / 华三） | Error: IPv6 is not enabled. | 8436 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Connection lost. | 8584 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The user is not allowed to use telnet service. | 8601 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Authentication fail. | 8609 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Failed to connect to the remote host. | 8761 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The server does not support telnet. | 8770 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The default VLAN cannot be deleted. | 8935 | 是 |
| 命令行 Error:（华为 / 华三） | Error: VLAN ${usedVlans.join( | 8947 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The sub-interface is not supported on a layer 2 switch. | 8981 | 是 |
| 命令行 Error:（华为 / 华三） | Error: Eth-Trunk${iface.trunkId} does not exist. | 9028 | 否 |
| 命令行 Error:（华为 / 华三） | Error: This is a layer 2 switch, RIP is not supported. | 9240 | 是 |
| 命令行 Error:（华为 / 华三） | Error: IPsec policy ${polName \|\| | 9364 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Unrecognized command found at | 9389 | 是 |
| 命令行 Error:（华为 / 华三） | Error: Please renew the default configurations. | 9399 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Wrong parameter found at \ | 9455 | 否 |
| 命令行 Error:（华为 / 华三） | Error: ACL ${aclId} does not exist. | 9613 | 是 |
| 命令行 Error:（华为 / 华三） | Error: NAT address-group ${ag} does not exist. | 9683 | 是 |
| 命令行 Error:（华为 / 华三） | Error: Incomplete command found at \ | 14137 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Unrecognized command found at \ | 14139 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Can\ | 16883 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Incomplete command found at | 27903 | 是 |
| 命令行 Error:（华为 / 华三） | Error: Ambiguous command found at | 27905 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Wrong parameter found at | 27907 | 是 |
| 命令行 Error:（华为 / 华三） | Error: Too many parameters found at | 27909 | 否 |
| 命令行 Error:（华为 / 华三） | Error: ACL {acl} does not exist. | 27917 | 是 |
| 命令行 Error:（华为 / 华三） | Error: The specified IP address conflicts with another address. | 27919 | 否 |
| 命令行 Error:（华为 / 华三） | Error: Can not connect to the remote host. | 27945 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The | 29715 | 是 |
| 命令行 Error:（华为 / 华三） | Error: The value-added security service is unavailable because the license | 29718 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The file name is invalid. The extension must be .zip or .cfg. | 30570 | 否 |
| 命令行 Error:（华为 / 华三） | Error: The file does not exist. | 30571 | 否 |
| 命令行 %（思科 / 华三） | %Error opening | 12526 | 否 |
| 命令行 %（思科 / 华三） | %Invalid next hop address (it\ | 13085 | 否 |
| 命令行 %（思科 / 华三） | % Ambiguous command: | 13686 | 否 |
| 命令行 %（思科 / 华三） | % Incomplete command. | 13687 | 是 |
| 命令行 %（思科 / 华三） | % Invalid input detected at \ | 13691 | 否 |
| 命令行 %（思科 / 华三） | % Bad secrets | 13743 | 否 |
| 命令行 %（思科 / 华三） | %Invalid interface type and number | 15874 | 否 |
| 命令行 %（思科 / 华三） | % Incomplete command found at \ | 16622 | 否 |
| 命令行 %（思科 / 华三） | % Unrecognized command found at \ | 16622 | 否 |
| 命令行 %（思科 / 华三） | % Ambiguous command found at \ | 16919 | 否 |
| 命令行 %（思科 / 华三） | % Unrecognized command found at | 27901 | 是 |
| 命令行 %（思科 / 华三） | % Invalid input detected at | 27901 | 是 |
| 命令行 %（思科 / 华三） | % Incomplete command found at | 27903 | 否 |
| 命令行 %（思科 / 华三） | % Ambiguous command found at | 27905 | 否 |
| 导入 / 操作结果 message | 文件里没找到能识别的配置。请选「导出配置」生成的文件，或设备的 display current-configuration 文本。 | 10717 | 是 |
| 导入 / 操作结果 message | 这份配置没有「设备：名字（型号）」表头，不知道该配到哪台设备。先双击打开那台设备再导入，或在设备命令行上方点「导入配置」。 | 10722 | 是 |
| 导入 / 操作结果 message | ${d.hostname \|\| d.id} Eth-Trunk ${p.trunkId} 只有 ${b.active}/${b.total} 个成员在转发（${b.members.filter((m) => !m.up).map((m) => m.name).join('、')} down），带宽下降、没有冗余 | 26278 | 否 |
| ping 失败原因（动态生成） | 失败原因：<按网络状态生成> | 8296 | 是 |
