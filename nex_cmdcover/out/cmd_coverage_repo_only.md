# 命令覆盖清单

- 运行时间：2026-12-29T08:05:10.322Z
- 被测页面：/workspace/work/intg_all8.html
- 命令来源：CMDLIB（cmds 139 + vrp 221 + cisco 238 条，按「厂商 + 写法」去重后 491 条）
- 覆盖来源：仓库 test/（51 个文件）；实验成品配置 LABLIB（未提供实验核对报告，全部按部分覆盖）
- **合计：盘点 491 条；已覆盖 220，部分覆盖 187，未覆盖 84**
- 判定口径：按命令开头的关键字序列匹配测试源里的字符串（参数位不比）；只有一个关键字的命令（如 interface、vlan）匹配面较宽，表中「宽匹配」列标出。

## 分组合计

| 厂商 / 库 | 条数 | 已覆盖 | 部分覆盖 | 未覆盖 |
|---|---|---|---|---|
| 华为 / cmds | 67 | 41 | 18 | 8 |
| 思科 / cmds | 71 | 33 | 29 | 9 |
| 华为 / vrp | 168 | 92 | 56 | 20 |
| 思科 / cisco | 185 | 54 | 84 | 47 |

## 缺口（按优先级）

| 序 | 级别 | 厂商 | 视图 | 命令 | 当前覆盖 | 建议检查 |
|---|---|---|---|---|---|---|
| 1 | P1 实验里用到但没测 | 华为 | interface-view | portswitch | 未覆盖 | 在对应视图执行「portswitch」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 2 | P1 实验里用到但没测 | 华为 | * | systemctl start\|restart\|stop <服务> | 未覆盖 | 在对应视图执行「systemctl start\|restart\|stop <服务>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 3 | P1 实验里用到但没测 | 华为 | * | display firewall zone | 未覆盖 | 在对应实验或最小拓扑里执行「display firewall zone」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看安全区域及里面的接口」一致），并在无配置时断言真机同款提示 |
| 4 | P1 实验里用到但没测 | 华为 | * | display ipv6 neighbors | 未覆盖 | 在对应实验或最小拓扑里执行「display ipv6 neighbors」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 IPv6 邻居」一致），并在无配置时断言真机同款提示 |
| 5 | P1 实验里用到但没测 | 华为 | user-view | display rip neighbor | 未覆盖 | 在对应实验或最小拓扑里执行「display rip neighbor」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 RIP 邻居」一致），并在无配置时断言真机同款提示 |
| 6 | P1 实验里用到但没测 | 华为 | * | ping ipv6 <地址> | 未覆盖 | 在对应实验或最小拓扑里执行「ping ipv6 <地址>」，断言输出表头 / 关键字段（与 CMDLIB 备注「测试 IPv6 连通性」一致），并在无配置时断言真机同款提示 |
| 7 | P2 会改动 / 删除配置 | 华为 | zone | undo add interface <接口名> | 未覆盖 | 先做出可观察的状态，执行「undo add interface <接口名>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 8 | P2 会改动 / 删除配置 | 华为 | if,pg,vlanif | undo description | 未覆盖 | 先做出可观察的状态，执行「undo description」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 9 | P2 会改动 / 删除配置 | 华为 | system-view | undo interface vlanif <id> | 未覆盖 | 先做出可观察的状态，执行「undo interface vlanif <id>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 10 | P2 会改动 / 删除配置 | 华为 | system | undo interface vlanif <vid> | 未覆盖 | 先做出可观察的状态，执行「undo interface vlanif <vid>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 11 | P2 会改动 / 删除配置 | 华为 | vlanif | undo ip address | 未覆盖 | 先做出可观察的状态，执行「undo ip address」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 12 | P2 会改动 / 删除配置 | 华为 | aaa | undo local-user <word> | 未覆盖 | 先做出可观察的状态，执行「undo local-user <word>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 13 | P2 会改动 / 删除配置 | 华为 | aaa | undo local-user <用户名> | 未覆盖 | 先做出可观察的状态，执行「undo local-user <用户名>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 14 | P2 会改动 / 删除配置 | 华为 | rip-view | undo network <网段> | 未覆盖 | 先做出可观察的状态，执行「undo network <网段>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 15 | P2 会改动 / 删除配置 | 华为 | system | undo stelnet server enable | 未覆盖 | 先做出可观察的状态，执行「undo stelnet server enable」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 16 | P2 会改动 / 删除配置 | 华为 | system-view | undo vlan batch <ids> | 未覆盖 | 先做出可观察的状态，执行「undo vlan batch <ids>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 17 | P2 会改动 / 删除配置 | 华为 | system | undo vlan batch <vlistH*> | 未覆盖 | 先做出可观察的状态，执行「undo vlan batch <vlistH*>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 18 | P2 会改动 / 删除配置 | 思科 | config | no aaa new-model | 未覆盖 | 先做出可观察的状态，执行「no aaa new-model」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 19 | P2 会改动 / 删除配置 | 思科 | config | no access-group <w> in interface <w> | 未覆盖 | 先做出可观察的状态，执行「no access-group <w> in interface <w>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 20 | P2 会改动 / 删除配置 | 思科 | config | no access-list <n> | 未覆盖 | 先做出可观察的状态，执行「no access-list <n>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 21 | P2 会改动 / 删除配置 | 思科 | config | no access-list <w> extended permit\|deny <rest> | 未覆盖 | 先做出可观察的状态，执行「no access-list <w> extended permit\|deny <rest>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 22 | P2 会改动 / 删除配置 | 思科 | if,range | no description | 未覆盖 | 先做出可观察的状态，执行「no description」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 23 | P2 会改动 / 删除配置 | 思科 | config | no enable secret | 未覆盖 | 先做出可观察的状态，执行「no enable secret」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 24 | P2 会改动 / 删除配置 | 思科 | config | no interface vlan <n> | 未覆盖 | 先做出可观察的状态，执行「no interface vlan <n>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 25 | P2 会改动 / 删除配置 | 思科 | config | no interface vlan <vid> | 未覆盖 | 先做出可观察的状态，执行「no interface vlan <vid>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 26 | P2 会改动 / 删除配置 | 思科 | if,subif | no ip access-group <w> in\|out | 未覆盖 | 先做出可观察的状态，执行「no ip access-group <w> in\|out」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 27 | P2 会改动 / 删除配置 | 思科 | config | no ip access-list standard\|extended <w> | 未覆盖 | 先做出可观察的状态，执行「no ip access-list standard\|extended <w>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 28 | P2 会改动 / 删除配置 | 思科 | config | no ip default-gateway | 未覆盖 | 先做出可观察的状态，执行「no ip default-gateway」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 29 | P2 会改动 / 删除配置 | 思科 | config | no ip dhcp pool <w> | 未覆盖 | 先做出可观察的状态，执行「no ip dhcp pool <w>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 30 | P2 会改动 / 删除配置 | 思科 | config | no ip domain lookup | 未覆盖 | 先做出可观察的状态，执行「no ip domain lookup」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 31 | P2 会改动 / 删除配置 | 思科 | config | no ip http secure-server | 未覆盖 | 先做出可观察的状态，执行「no ip http secure-server」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 32 | P2 会改动 / 删除配置 | 思科 | config | no ip http server | 未覆盖 | 先做出可观察的状态，执行「no ip http server」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 33 | P2 会改动 / 删除配置 | 思科 | config | no ip nat inside source list <w> interface <if> overload | 未覆盖 | 先做出可观察的状态，执行「no ip nat inside source list <w> interface <if> overload」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 34 | P2 会改动 / 删除配置 | 思科 | config | no ip route <ip> <mask> <ip> | 未覆盖 | 先做出可观察的状态，执行「no ip route <ip> <mask> <ip>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 35 | P2 会改动 / 删除配置 | 思科 | config | no ip routing | 未覆盖 | 先做出可观察的状态，执行「no ip routing」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 36 | P2 会改动 / 删除配置 | 思科 | config | no mac-address auto | 未覆盖 | 先做出可观察的状态，执行「no mac-address auto」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 37 | P2 会改动 / 删除配置 | 思科 | if | no nameif | 未覆盖 | 先做出可观察的状态，执行「no nameif」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 38 | P2 会改动 / 删除配置 | 思科 | router | no network <ip> <wc> area <n> | 未覆盖 | 先做出可观察的状态，执行「no network <ip> <wc> area <n>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 39 | P2 会改动 / 删除配置 | 思科 | config | no route <w> <ip> <mask> <ip> | 未覆盖 | 先做出可观察的状态，执行「no route <w> <ip> <mask> <ip>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 40 | P2 会改动 / 删除配置 | 思科 | config | no router ospf <n> | 未覆盖 | 先做出可观察的状态，执行「no router ospf <n>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 41 | P2 会改动 / 删除配置 | 思科 | config | no router rip | 未覆盖 | 先做出可观察的状态，执行「no router rip」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 42 | P2 会改动 / 删除配置 | 思科 | if | no security-level | 未覆盖 | 先做出可观察的状态，执行「no security-level」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 43 | P2 会改动 / 删除配置 | 思科 | if,range | no switchport access vlan | 未覆盖 | 先做出可观察的状态，执行「no switchport access vlan」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 44 | P2 会改动 / 删除配置 | 思科 | config | no username <w> | 未覆盖 | 先做出可观察的状态，执行「no username <w>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 45 | P2 会改动 / 删除配置 | 思科 | config | no username <word> | 未覆盖 | 先做出可观察的状态，执行「no username <word>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 46 | P2 会改动 / 删除配置 | 思科 | priv | write erase | 未覆盖 | 先做出可观察的状态，执行「write erase」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 47 | P2 未覆盖 | 华为 | cfg | !Software Version <版本> | 未覆盖 | 在对应视图执行「!Software Version <版本>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 48 | P2 未覆盖 | 华为 | system-view | interface eth-trunk <编号> | 未覆盖 | 执行「interface eth-trunk <编号>」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 49 | P2 未覆盖 | 华为 | system | port-group group-member <if> to <if> | 未覆盖 | 在对应视图执行「port-group group-member <if> to <if>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 50 | P2 未覆盖 | 华为 | system-view | port-group group-member <起> to <止> | 未覆盖 | 在对应视图执行「port-group group-member <起> to <止>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 51 | P2 未覆盖 | 华为 | vty | protocol inbound telnet | 未覆盖 | 在对应视图执行「protocol inbound telnet」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 52 | P2 未覆盖 | 华为 | interface-view | service-manage ping permit | 未覆盖 | 在对应视图执行「service-manage ping permit」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 53 | P2 未覆盖 | 华为 | * | startup saved-configuration vrpcfg.zip | 未覆盖 | 在对应视图执行「startup saved-configuration vrpcfg.zip」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 54 | P2 未覆盖 | 华为 | interface-view | traffic-filter outbound acl <编号> | 未覆盖 | 在对应视图执行「traffic-filter outbound acl <编号>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 55 | P2 未覆盖 | 华为 | cfg | user-interface con 0 | 未覆盖 | 执行「user-interface con 0」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 56 | P2 未覆盖 | 思科 | nacl | <n> permit\|deny <rest> | 未覆盖 | 在对应视图执行「<n> permit\|deny <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 57 | P2 未覆盖 | 思科 | config | boot-end-marker | 未覆盖 | 在对应视图执行「boot-end-marker」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 58 | P2 未覆盖 | 思科 | config | boot-start-marker | 未覆盖 | 在对应视图执行「boot-start-marker」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 59 | P2 未覆盖 | 思科 | config | diagnostic <rest> | 未覆盖 | 在对应视图执行「diagnostic <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 60 | P2 未覆盖 | 思科 | config | ftp mode passive | 未覆盖 | 在对应视图执行「ftp mode passive」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 61 | P2 未覆盖 | 思科 | config | inspect <rest> | 未覆盖 | 在对应视图执行「inspect <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 62 | P2 未覆盖 | 思科 | config | ip domain name <w> | 未覆盖 | 在对应视图执行「ip domain name <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 63 | P2 未覆盖 | 思科 | config | ip http secure-server | 未覆盖 | 在对应视图执行「ip http secure-server」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 64 | P2 未覆盖 | 思科 | config | ip http server | 未覆盖 | 在对应视图执行「ip http server」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 65 | P2 未覆盖 | 思科 | user,priv | logout | 未覆盖 | 在对应视图执行「logout」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 66 | P2 未覆盖 | 思科 | config | memory <rest> | 未覆盖 | 在对应视图执行「memory <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 67 | P2 未覆盖 | 思科 | config | message-length <rest> | 未覆盖 | 在对应视图执行「message-length <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 68 | P2 未覆盖 | 思科 | config | names | 未覆盖 | 在对应视图执行「names」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 69 | P2 未覆盖 | 思科 | if,subif | negotiation auto | 未覆盖 | 在对应视图执行「negotiation auto」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 70 | P2 未覆盖 | 思科 | config | pager lines <n> | 未覆盖 | 在对应视图执行「pager lines <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 71 | P2 未覆盖 | 思科 | config | parameters | 未覆盖 | 在对应视图执行「parameters」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 72 | P2 未覆盖 | 思科 | config | platform <rest> | 未覆盖 | 在对应视图执行「platform <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 73 | P2 未覆盖 | 思科 | config | policy-map type inspect <rest> | 未覆盖 | 在对应视图执行「policy-map type inspect <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 74 | P2 未覆盖 | 思科 | config | redundancy | 未覆盖 | 在对应视图执行「redundancy」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 75 | P2 未覆盖 | 思科 | config | same-security-traffic permit inter-interface | 未覆盖 | 在对应视图执行「same-security-traffic permit inter-interface」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 76 | P2 未覆盖 | 思科 | config | spanning-tree extend system-id | 未覆盖 | 在对应视图执行「spanning-tree extend system-id」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 77 | P2 未覆盖 | 思科 | config | spanning-tree mode pvst | 未覆盖 | 在对应视图执行「spanning-tree mode pvst」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 78 | P2 未覆盖 | 思科 | line | stopbits <n> | 未覆盖 | 在对应视图执行「stopbits <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 79 | P2 未覆盖 | 思科 | config | timeout <rest> | 未覆盖 | 在对应视图执行「timeout <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 80 | P2 未覆盖 | 思科 | line | transport input telnet | 未覆盖 | 在对应视图执行「transport input telnet」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 81 | P2 未覆盖 | 思科 | config | user-identity <rest> | 未覆盖 | 在对应视图执行「user-identity <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 82 | P2 未覆盖 | 华为 | user-view | display port-group all | 未覆盖 | 在对应实验或最小拓扑里执行「display port-group all」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看永久端口组」一致），并在无配置时断言真机同款提示 |
| 83 | P2 未覆盖 | 华为 | user-view | display rip routing | 未覆盖 | 在对应实验或最小拓扑里执行「display rip routing」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 RIP 学到的路由」一致），并在无配置时断言真机同款提示 |
| 84 | P2 未覆盖 | 思科 | user,priv | show ip access-lists | 未覆盖 | 在对应实验或最小拓扑里执行「show ip access-lists」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看所有 IP ACL」一致），并在无配置时断言真机同款提示 |
| 85 | P3 实验用到，只做了识别 | 华为 | ospf-view | undo area <区域号> | 部分覆盖（实验成品配置（核对有失败）） | 先做出可观察的状态，执行「undo area <区域号>」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 86 | P3 实验用到，只做了识别 | 思科 | if,range | no switchport | 部分覆盖（识别扫描（只看认不认）） | 先做出可观察的状态，执行「no switchport」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 87 | P3 实验用到，只做了识别 | 华为 | system | aaa | 部分覆盖（识别扫描（只看认不认）） | 执行「aaa」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 88 | P3 实验用到，只做了识别 | 华为 | subif-view | arp broadcast enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「arp broadcast enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 89 | P3 实验用到，只做了识别 | 华为 | vty | authentication-mode aaa | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「authentication-mode aaa」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 90 | P3 实验用到，只做了识别 | 华为 | vlanif-view | dhcp relay server-ip <地址> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「dhcp relay server-ip <地址>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 91 | P3 实验用到，只做了识别 | 华为 | vlanif-view | dhcp select relay | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「dhcp select relay」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 92 | P3 实验用到，只做了识别 | 华为 | * | dns <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「dns <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 93 | P3 实验用到，只做了识别 | 华为 | * | dns add <域名> <ip> | 部分覆盖（实验成品配置（核对有失败）） | 在对应视图执行「dns add <域名> <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 94 | P3 实验用到，只做了识别 | 华为 | system-view | dns server enable | 部分覆盖（实验成品配置（核对有失败）） | 在对应视图执行「dns server enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 95 | P3 实验用到，只做了识别 | 华为 | interface-view | dot1q termination vid <id> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「dot1q termination vid <id>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 96 | P3 实验用到，只做了识别 | 华为 | ipsec | esp encryption-algorithm <算法> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「esp encryption-algorithm <算法>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 97 | P3 实验用到，只做了识别 | 华为 | system-view | http server enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「http server enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 98 | P3 实验用到，只做了识别 | 华为 | system-view | ike peer <名字> v2 | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ike peer <名字> v2」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 99 | P3 实验用到，只做了识别 | 华为 | ipsec | ike-peer <名字> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ike-peer <名字>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 100 | P3 实验用到，只做了识别 | 华为 | interface-view | ipsec policy <名字> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipsec policy <名字>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 101 | P3 实验用到，只做了识别 | 华为 | system-view | ipsec policy <名字> <序号> isakmp | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipsec policy <名字> <序号> isakmp」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 102 | P3 实验用到，只做了识别 | 华为 | system-view | ipsec proposal <名字> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipsec proposal <名字>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 103 | P3 实验用到，只做了识别 | 华为 | system-view | ipv6 | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 104 | P3 实验用到，只做了识别 | 华为 | interface-view | ipv6 address <地址> <前缀长度> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6 address <地址> <前缀长度>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 105 | P3 实验用到，只做了识别 | 华为 | system-view | ipv6 route-static <目的> <前缀长度> <下一跳> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6 route-static <目的> <前缀长度> <下一跳>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 106 | P3 实验用到，只做了识别 | 华为 | aaa | local-user <word> password irreversible-cipher <word> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「local-user <word> password irreversible-cipher <word>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 107 | P3 实验用到，只做了识别 | 华为 | aaa | local-user <word> privilege level <num:0-15> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「local-user <word> privilege level <num:0-15>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 108 | P3 实验用到，只做了识别 | 华为 | aaa | local-user <word> service-type ssh | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「local-user <word> service-type ssh」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 109 | P3 实验用到，只做了识别 | 华为 | aaa | local-user <word> service-type telnet | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「local-user <word> service-type telnet」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 110 | P3 实验用到，只做了识别 | 华为 | aaa | local-user <用户名> password irreversible-cipher <密码> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「local-user <用户名> password irreversible-cipher <密码>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 111 | P3 实验用到，只做了识别 | 华为 | aaa | local-user <用户名> privilege level <0-15> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「local-user <用户名> privilege level <0-15>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 112 | P3 实验用到，只做了识别 | 华为 | aaa | local-user <用户名> service-type telnet\|ssh\|terminal\|http | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「local-user <用户名> service-type telnet\|ssh\|terminal\|http」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 113 | P3 实验用到，只做了识别 | 华为 | interface-view | nat server global <公网IP> inside <内网IP> | 部分覆盖（实验成品配置（核对有失败）） | 在对应视图执行「nat server global <公网IP> inside <内网IP>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 114 | P3 实验用到，只做了识别 | 华为 | ipsec | pre-shared-key cipher <密钥> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「pre-shared-key cipher <密钥>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 115 | P3 实验用到，只做了识别 | 华为 | ipsec | proposal <名字> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「proposal <名字>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 116 | P3 实验用到，只做了识别 | 华为 | vty | protocol inbound ssh | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「protocol inbound ssh」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 117 | P3 实验用到，只做了识别 | 华为 | vty | protocol inbound ssh\|telnet\|all | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「protocol inbound ssh\|telnet\|all」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 118 | P3 实验用到，只做了识别 | 华为 | ipsec | remote-address <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「remote-address <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 119 | P3 实验用到，只做了识别 | 华为 | acl-view | rule permit\|deny ip source <源> <反掩码> destination <目的> <反掩码> | 部分覆盖（实验成品配置（核对有失败）） | 在对应视图执行「rule permit\|deny ip source <源> <反掩码> destination <目的> <反掩码>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 120 | P3 实验用到，只做了识别 | 华为 | ipsec | security acl <编号> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「security acl <编号>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 121 | P3 实验用到，只做了识别 | 华为 | policy | service <服务> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「service <服务>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 122 | P3 实验用到，只做了识别 | 华为 | system | telnet server enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「telnet server enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 123 | P3 实验用到，只做了识别 | 思科 | config | access-group <w> in interface <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「access-group <w> in interface <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 124 | P3 实验用到，只做了识别 | 思科 | config | crypto key generate rsa | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「crypto key generate rsa」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 125 | P3 实验用到，只做了识别 | 思科 | config | crypto key generate rsa general-keys modulus <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「crypto key generate rsa general-keys modulus <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 126 | P3 实验用到，只做了识别 | 思科 | config | crypto key generate rsa general-keys modulus <num:360-4096> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「crypto key generate rsa general-keys modulus <num:360-4096>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 127 | P3 实验用到，只做了识别 | 思科 | config | crypto key generate rsa modulus <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「crypto key generate rsa modulus <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 128 | P3 实验用到，只做了识别 | 思科 | dhcp | default-router <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「default-router <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 129 | P3 实验用到，只做了识别 | 思科 | config | domain-name <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「domain-name <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 130 | P3 实验用到，只做了识别 | 思科 | config | enable secret <w> | 部分覆盖（识别扫描（只看认不认）） | 执行「enable secret <w>」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 131 | P3 实验用到，只做了识别 | 思科 | config | enable secret <word> | 部分覆盖（识别扫描（只看认不认）） | 执行「enable secret <word>」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 132 | P3 实验用到，只做了识别 | 思科 | subif | encapsulation dot1q <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「encapsulation dot1q <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 133 | P3 实验用到，只做了识别 | 思科 | obj | host <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「host <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 134 | P3 实验用到，只做了识别 | 思科 | config | ip dhcp excluded-address <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip dhcp excluded-address <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 135 | P3 实验用到，只做了识别 | 思科 | config | ip dhcp excluded-address <ip> <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip dhcp excluded-address <ip> <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 136 | P3 实验用到，只做了识别 | 思科 | config | ip dhcp pool <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip dhcp pool <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 137 | P3 实验用到，只做了识别 | 思科 | config | ip domain-name <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip domain-name <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 138 | P3 实验用到，只做了识别 | 思科 | config | ip domain-name <word> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip domain-name <word>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 139 | P3 实验用到，只做了识别 | 思科 | if,subif | ip nat inside | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip nat inside」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 140 | P3 实验用到，只做了识别 | 思科 | config | ip nat inside source list <w> interface <if> overload | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip nat inside source list <w> interface <if> overload」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 141 | P3 实验用到，只做了识别 | 思科 | config | ip nat inside source static <ip> <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip nat inside source static <ip> <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 142 | P3 实验用到，只做了识别 | 思科 | config | ip nat inside source static tcp\|udp <ip> <n> <ip> <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip nat inside source static tcp\|udp <ip> <n> <ip> <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 143 | P3 实验用到，只做了识别 | 思科 | if,subif | ip nat outside | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip nat outside」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 144 | P3 实验用到，只做了识别 | 思科 | config | ip routing | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip routing」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 145 | P3 实验用到，只做了识别 | 思科 | config | ip ssh version 2 | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip ssh version 2」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 146 | P3 实验用到，只做了识别 | 思科 | if,subif | ipv6 address <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6 address <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 147 | P3 实验用到，只做了识别 | 思科 | config | ipv6 route <w> <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6 route <w> <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 148 | P3 实验用到，只做了识别 | 思科 | config | line vty <n> <n> | 部分覆盖（识别扫描（只看认不认）） | 执行「line vty <n> <n>」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 149 | P3 实验用到，只做了识别 | 思科 | config | line vty <num:0-15> <num:0-15> | 部分覆盖（识别扫描（只看认不认）） | 执行「line vty <num:0-15> <num:0-15>」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 150 | P3 实验用到，只做了识别 | 思科 | line | login | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「login」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 151 | P3 实验用到，只做了识别 | 思科 | line | login local | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「login local」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 152 | P3 实验用到，只做了识别 | 思科 | config | object network <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「object network <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 153 | P3 实验用到，只做了识别 | 思科 | line | password <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「password <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 154 | P3 实验用到，只做了识别 | 思科 | line | password <word> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「password <word>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 155 | P3 实验用到，只做了识别 | 思科 | obj | subnet <ip> <mask> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「subnet <ip> <mask>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 156 | P3 实验用到，只做了识别 | 思科 | if,range | switchport trunk allowed vlan <vl> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk allowed vlan <vl>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 157 | P3 实验用到，只做了识别 | 思科 | if,range | switchport trunk allowed vlan <vlistC> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk allowed vlan <vlistC>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 158 | P3 实验用到，只做了识别 | 思科 | if,range | switchport trunk allowed vlan add <vl> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk allowed vlan add <vl>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 159 | P3 实验用到，只做了识别 | 思科 | if,range | switchport trunk allowed vlan add <vlistC> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk allowed vlan add <vlistC>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 160 | P3 实验用到，只做了识别 | 思科 | if,range | switchport trunk allowed vlan all | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk allowed vlan all」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 161 | P3 实验用到，只做了识别 | 思科 | if,range | switchport trunk allowed vlan remove <vl> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk allowed vlan remove <vl>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 162 | P3 实验用到，只做了识别 | 思科 | if,range | switchport trunk allowed vlan remove <vlistC> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk allowed vlan remove <vlistC>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 163 | P3 实验用到，只做了识别 | 思科 | line | transport input all | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「transport input all」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 164 | P3 实验用到，只做了识别 | 思科 | line | transport input ssh\|telnet\|all\|none | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「transport input ssh\|telnet\|all\|none」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 165 | P3 实验用到，只做了识别 | 思科 | config | username <w> password <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「username <w> password <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 166 | P3 实验用到，只做了识别 | 思科 | config | username <w> password <w> privilege <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「username <w> password <w> privilege <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 167 | P3 实验用到，只做了识别 | 思科 | config | username <w> privilege <n> secret <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「username <w> privilege <n> secret <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 168 | P3 实验用到，只做了识别 | 思科 | config | username <w> secret <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「username <w> secret <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 169 | P3 实验用到，只做了识别 | 思科 | config | username <word> privilege <num:0-15> secret <word> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「username <word> privilege <num:0-15> secret <word>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 170 | P3 实验用到，只做了识别 | 思科 | config | username <word> secret <word> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「username <word> secret <word>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 171 | P3 实验用到，只做了识别 | 华为 | user-view | display acl all | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display acl all」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看所有 ACL 规则」一致），并在无配置时断言真机同款提示 |
| 172 | P3 实验用到，只做了识别 | 华为 | * | display current-configuration interface <接口名> | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display current-configuration interface <接口名>」，断言输出表头 / 关键字段（与 CMDLIB 备注「只看某个接口的配置」一致），并在无配置时断言真机同款提示 |
| 173 | P3 实验用到，只做了识别 | 华为 | * | display firewall session table | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display firewall session table」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看防火墙会话表（哪些流量被放行）」一致），并在无配置时断言真机同款提示 |
| 174 | P3 实验用到，只做了识别 | 华为 | * | display ipsec sa | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display ipsec sa」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 IPsec 隧道（安全联盟）」一致），并在无配置时断言真机同款提示 |
| 175 | P3 实验用到，只做了识别 | 华为 | user-view | display ospf interface | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display ospf interface」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 OSPF 接口状态」一致），并在无配置时断言真机同款提示 |
| 176 | P3 实验用到，只做了识别 | 华为 | * | display vlan | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display vlan」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 VLAN 以及各端口属于哪个 VL」一致），并在无配置时断言真机同款提示 |
| 177 | P3 实验用到，只做了识别 | 华为 | * | display vlan <id> | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display vlan <id>」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看某个 VLAN 里有哪些端口」一致），并在无配置时断言真机同款提示 |
| 178 | P3 实验用到，只做了识别 | 华为 | user-view | tracert <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「tracert <ip>」，断言输出表头 / 关键字段（与 CMDLIB 备注「路由跟踪」一致），并在无配置时断言真机同款提示 |
| 179 | P3 实验用到，只做了识别 | 思科 | user,priv | show interfaces <if> | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show interfaces <if>」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看某个接口的详细信息」一致），并在无配置时断言真机同款提示 |
| 180 | P3 实验用到，只做了识别 | 思科 | user,priv | show interfaces trunk | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show interfaces trunk」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看干道口及放行的 VLAN」一致），并在无配置时断言真机同款提示 |
| 181 | P3 实验用到，只做了识别 | 思科 | user,priv | show ip nat translations | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show ip nat translations」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 NAT 转换表」一致），并在无配置时断言真机同款提示 |
| 182 | P4 只做了识别 / 清单 | 华为 | system-view | stp enable / undo stp enable | 部分覆盖（识别扫描（只看认不认）） | 先做出可观察的状态，执行「stp enable」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 183 | P4 只做了识别 / 清单 | 华为 | acl-view | undo rule <序号> \| undo rule all | 部分覆盖（实验成品配置（核对有失败）） | 先做出可观察的状态，执行「undo rule <序号> \| undo rule all」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 184 | P4 只做了识别 / 清单 | 思科 | priv | erase startup-config | 部分覆盖（识别扫描（只看认不认）） | 先做出可观察的状态，执行「erase startup-config」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 185 | P4 只做了识别 / 清单 | 思科 | router | no auto-summary | 部分覆盖（识别扫描（只看认不认）） | 先做出可观察的状态，执行「no auto-summary」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 186 | P4 只做了识别 / 清单 | 思科 | config | no ip domain-lookup | 部分覆盖（识别扫描（只看认不认）） | 先做出可观察的状态，执行「no ip domain-lookup」后用 display current-configuration（思科 show running-config）断言该项被移除 / 生效，并核对确认提示（y/n） |
| 187 | P4 只做了识别 / 清单 | 华为 | policy | action source-nat easy-ip | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「action source-nat easy-ip」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 188 | P4 只做了识别 / 清单 | 华为 | vty | authentication-mode password | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「authentication-mode password」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 189 | P4 只做了识别 / 清单 | 华为 | ospf-view | default-route-advertise | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「default-route-advertise」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 190 | P4 只做了识别 / 清单 | 华为 | policy | destination-address <ip> <掩码> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「destination-address <ip> <掩码>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 191 | P4 只做了识别 / 清单 | 华为 | portgroup-view | group-member <起> to <止> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「group-member <起> to <止>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 192 | P4 只做了识别 / 清单 | 华为 | vty | idle-timeout <分钟> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「idle-timeout <分钟>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 193 | P4 只做了识别 / 清单 | 华为 | interface-view | ipv6 enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6 enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 194 | P4 只做了识别 / 清单 | 华为 | trunk-view | mode lacp-static | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「mode lacp-static」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 195 | P4 只做了识别 / 清单 | 华为 | system-view | nat-policy | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「nat-policy」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 196 | P4 只做了识别 / 清单 | 华为 | if,pg | port link-type hybrid | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「port link-type hybrid」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 197 | P4 只做了识别 / 清单 | 华为 | system-view | port-group <组名> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「port-group <组名>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 198 | P4 只做了识别 / 清单 | 华为 | interface-view | port-security enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「port-security enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 199 | P4 只做了识别 / 清单 | 华为 | interface-view | port-security max-mac-num <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「port-security max-mac-num <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 200 | P4 只做了识别 / 清单 | 华为 | vty | protocol inbound all | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「protocol inbound all」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 201 | P4 只做了识别 / 清单 | 华为 | system | rsa local-key-pair create | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「rsa local-key-pair create」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 202 | P4 只做了识别 / 清单 | 华为 | vty | set authentication password cipher <word> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「set authentication password cipher <word>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 203 | P4 只做了识别 / 清单 | 华为 | vty | set authentication password cipher <密码> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「set authentication password cipher <密码>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 204 | P4 只做了识别 / 清单 | 华为 | zone | set priority <值> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「set priority <值>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 205 | P4 只做了识别 / 清单 | 华为 | rip-view | silent-interface <接口\|all> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「silent-interface <接口\|all>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 206 | P4 只做了识别 / 清单 | 华为 | policy | source-address <ip> <掩码> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「source-address <ip> <掩码>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 207 | P4 只做了识别 / 清单 | 华为 | system | stelnet server enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「stelnet server enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 208 | P4 只做了识别 / 清单 | 华为 | interface-view | stp disable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「stp disable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 209 | P4 只做了识别 / 清单 | 华为 | vty | user privilege level <0-15> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「user privilege level <0-15>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 210 | P4 只做了识别 / 清单 | 华为 | vty | user privilege level <num:0-15> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「user privilege level <num:0-15>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 211 | P4 只做了识别 / 清单 | 华为 | system-view | user-interface console 0 | 部分覆盖（识别扫描（只看认不认）） | 执行「user-interface console 0」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 212 | P4 只做了识别 / 清单 | 思科 | config | banner motd <rest> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「banner motd <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 213 | P4 只做了识别 / 清单 | 思科 | config | cdp run | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「cdp run」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 214 | P4 只做了识别 / 清单 | 思科 | router | default-information originate | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「default-information originate」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 215 | P4 只做了识别 / 清单 | 思科 | priv | disable | 部分覆盖（识别扫描（只看认不认）） | 执行「disable」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 216 | P4 只做了识别 / 清单 | 思科 | dhcp | dns-server <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「dns-server <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 217 | P4 只做了识别 / 清单 | 思科 | if,range | duplex <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「duplex <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 218 | P4 只做了识别 / 清单 | 思科 | config | enable password <w> | 部分覆盖（识别扫描（只看认不认）） | 执行「enable password <w>」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 219 | P4 只做了识别 / 清单 | 思科 | line | exec-timeout <n> <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「exec-timeout <n> <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 220 | P4 只做了识别 / 清单 | 思科 | config | icmp permit any <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「icmp permit any <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 221 | P4 只做了识别 / 清单 | 思科 | config | ip access-list standard\|extended <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip access-list standard\|extended <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 222 | P4 只做了识别 / 清单 | 思科 | config | ip default-gateway <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip default-gateway <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 223 | P4 只做了识别 / 清单 | 思科 | if,subif | ip helper-address <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ip helper-address <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 224 | P4 只做了识别 / 清单 | 思科 | if,subif | ipv6 enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6 enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 225 | P4 只做了识别 / 清单 | 思科 | config | ipv6 unicast-routing | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「ipv6 unicast-routing」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 226 | P4 只做了识别 / 清单 | 思科 | config | line console <n> | 部分覆盖（识别扫描（只看认不认）） | 执行「line console <n>」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 227 | P4 只做了识别 / 清单 | 思科 | config | logging enable | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「logging enable」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 228 | P4 只做了识别 / 清单 | 思科 | line | logging synchronous | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「logging synchronous」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 229 | P4 只做了识别 / 清单 | 思科 | mgmt | management-only | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「management-only」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 230 | P4 只做了识别 / 清单 | 思科 | router | passive-interface <if> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「passive-interface <if>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 231 | P4 只做了识别 / 清单 | 思科 | config | router rip | 部分覆盖（识别扫描（只看认不认）） | 执行「router rip」后断言提示符进入对应视图，再 quit / exit 返回上一级 |
| 232 | P4 只做了识别 / 清单 | 思科 | config | service password-encryption | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「service password-encryption」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 233 | P4 只做了识别 / 清单 | 思科 | config | service timestamps debug\|log <rest> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「service timestamps debug\|log <rest>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 234 | P4 只做了识别 / 清单 | 思科 | config | spanning-tree mode mst | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「spanning-tree mode mst」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 235 | P4 只做了识别 / 清单 | 思科 | config | spanning-tree mode pvst\|rapid-pvst\|mst | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「spanning-tree mode pvst\|rapid-pvst\|mst」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 236 | P4 只做了识别 / 清单 | 思科 | config | spanning-tree mode rapid-pvst | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「spanning-tree mode rapid-pvst」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 237 | P4 只做了识别 / 清单 | 思科 | if,range | spanning-tree portfast | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「spanning-tree portfast」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 238 | P4 只做了识别 / 清单 | 思科 | config | spanning-tree vlan <vl> priority <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「spanning-tree vlan <vl> priority <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 239 | P4 只做了识别 / 清单 | 思科 | config | spanning-tree vlan <vl> root primary | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「spanning-tree vlan <vl> root primary」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 240 | P4 只做了识别 / 清单 | 思科 | if,range | speed <w> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「speed <w>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 241 | P4 只做了识别 / 清单 | 思科 | if | standby <n> ip <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「standby <n> ip <ip>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 242 | P4 只做了识别 / 清单 | 思科 | if | standby <n> preempt | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「standby <n> preempt」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 243 | P4 只做了识别 / 清单 | 思科 | if | standby <n> priority <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「standby <n> priority <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 244 | P4 只做了识别 / 清单 | 思科 | if,range | switchport nonegotiate | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport nonegotiate」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 245 | P4 只做了识别 / 清单 | 思科 | if,range | switchport trunk encapsulation dot1q | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk encapsulation dot1q」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 246 | P4 只做了识别 / 清单 | 思科 | if,range | switchport trunk native vlan <n> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk native vlan <n>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 247 | P4 只做了识别 / 清单 | 思科 | if,range | switchport trunk native vlan <vid> | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「switchport trunk native vlan <vid>」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 248 | P4 只做了识别 / 清单 | 思科 | line | transport input ssh | 部分覆盖（识别扫描（只看认不认）） | 在对应视图执行「transport input ssh」，断言无 Error，且 display current-configuration（show running-config）出现该行；再跑一次依赖它的连通性 / 显示检查 |
| 249 | P4 只做了识别 / 清单 | 华为 | * | display arp | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display arp」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 IP 与 MAC 的对应表」一致），并在无配置时断言真机同款提示 |
| 250 | P4 只做了识别 / 清单 | 华为 | * | display mac-address | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「display mac-address」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 MAC 地址表（查电脑接在哪个口）」一致），并在无配置时断言真机同款提示 |
| 251 | P4 只做了识别 / 清单 | 思科 | user,priv | show access-list | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show access-list」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看访问控制列表」一致），并在无配置时断言真机同款提示 |
| 252 | P4 只做了识别 / 清单 | 思科 | user,priv | show access-lists | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show access-lists」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看所有 ACL 规则」一致），并在无配置时断言真机同款提示 |
| 253 | P4 只做了识别 / 清单 | 思科 | user,priv | show arp | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show arp」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 IP 与 MAC 的对应表」一致），并在无配置时断言真机同款提示 |
| 254 | P4 只做了识别 / 清单 | 思科 | user,priv | show cdp neighbors | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show cdp neighbors」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看直连的邻居设备（按网线显示）」一致），并在无配置时断言真机同款提示 |
| 255 | P4 只做了识别 / 清单 | 思科 | user,priv | show conn | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show conn」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看防火墙连接表」一致），并在无配置时断言真机同款提示 |
| 256 | P4 只做了识别 / 清单 | 思科 | user,priv | show history | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show history」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看敲过的命令」一致），并在无配置时断言真机同款提示 |
| 257 | P4 只做了识别 / 清单 | 思科 | user,priv | show interfaces status | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show interfaces status」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看所有端口的状态（connected/」一致），并在无配置时断言真机同款提示 |
| 258 | P4 只做了识别 / 清单 | 思科 | user,priv | show ip arp | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show ip arp」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 ARP 表」一致），并在无配置时断言真机同款提示 |
| 259 | P4 只做了识别 / 清单 | 思科 | user,priv | show ip dhcp binding | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show ip dhcp binding」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 DHCP 已分出去的地址」一致），并在无配置时断言真机同款提示 |
| 260 | P4 只做了识别 / 清单 | 思科 | user,priv | show ip dhcp pool | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show ip dhcp pool」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 DHCP 地址池」一致），并在无配置时断言真机同款提示 |
| 261 | P4 只做了识别 / 清单 | 思科 | user,priv | show ip protocols | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show ip protocols」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看运行的路由协议」一致），并在无配置时断言真机同款提示 |
| 262 | P4 只做了识别 / 清单 | 思科 | user,priv | show ipv6 interface brief | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show ipv6 interface brief」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 IPv6 接口地址」一致），并在无配置时断言真机同款提示 |
| 263 | P4 只做了识别 / 清单 | 思科 | user,priv | show ipv6 route | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show ipv6 route」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 IPv6 路由表」一致），并在无配置时断言真机同款提示 |
| 264 | P4 只做了识别 / 清单 | 思科 | user,priv | show mac address-table | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show mac address-table」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 MAC 地址表（查电脑接在哪个口）」一致），并在无配置时断言真机同款提示 |
| 265 | P4 只做了识别 / 清单 | 思科 | user,priv | show nat | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show nat」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 NAT 规则」一致），并在无配置时断言真机同款提示 |
| 266 | P4 只做了识别 / 清单 | 思科 | user,priv | show spanning-tree | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show spanning-tree」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看生成树状态」一致），并在无配置时断言真机同款提示 |
| 267 | P4 只做了识别 / 清单 | 思科 | user,priv | show standby brief | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show standby brief」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 HSRP 状态（模拟器用 VRRP」一致），并在无配置时断言真机同款提示 |
| 268 | P4 只做了识别 / 清单 | 思科 | user,priv | show version | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show version」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看设备型号和系统版本」一致），并在无配置时断言真机同款提示 |
| 269 | P4 只做了识别 / 清单 | 思科 | user,priv | show vrrp brief | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show vrrp brief」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 VRRP 状态（谁是 Master」一致），并在无配置时断言真机同款提示 |
| 270 | P4 只做了识别 / 清单 | 思科 | user,priv | show xlate | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「show xlate」，断言输出表头 / 关键字段（与 CMDLIB 备注「查看 NAT 转换表」一致），并在无配置时断言真机同款提示 |
| 271 | P4 只做了识别 / 清单 | 思科 | user,priv | traceroute <ip> | 部分覆盖（识别扫描（只看认不认）） | 在对应实验或最小拓扑里执行「traceroute <ip>」，断言输出表头 / 关键字段（与 CMDLIB 备注「路由跟踪」一致），并在无配置时断言真机同款提示 |

## 全部命令

| 厂商 | 库 | 视图 | 命令 | 匹配关键字 | 宽匹配 | 覆盖状态 | 覆盖位置 | 证据（文件:行） |
|---|---|---|---|---|---|---|---|---|
| 华为 | cmds | user | system-view | system-view | 是 | 已覆盖 | 功能测试 | test/a6_check.js:13；test/a6_check.js:14；test/cmd_ext.js:10 |
| 华为 | cmds | * | quit | quit | 是 | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:13 |
| 华为 | cmds | * | return | return | 是 | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:82 |
| 华为 | cmds | system | sysname <word> | sysname | 是 | 已覆盖 | 功能测试 | test/e2e_persist_b27.py:13；test/e2e_persist_b27.py:14；test/cmd_gap.js:48 |
| 华为 | cmds | system | interface <if> | interface | 是 | 已覆盖 | 功能测试 | test/a6_check.js:15；test/a6_check.js:17；test/cmd_ext.js:11 |
| 华为 | cmds | system | interface vlanif <vid> | interface vlanif |  | 已覆盖 | 功能测试 | test/r_h1_doc.js:12 |
| 华为 | cmds | system | port-group group-member <if> to <if> | port-group group-member |  | 未覆盖 |  |  |
| 华为 | cmds | system | user-interface vty <num:0-4> <num:0-4> | user-interface vty |  | 已覆盖 | 功能测试 | test/r_h1_doc.js:27；test/r_h1_doc.js:28；test/cmd_ext.js:17 |
| 华为 | cmds | system | aaa | aaa | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:17；LABLIB.answers['mgmt'].R1[2]（未提供实验核对报告） |
| 华为 | cmds | system | vlan <vid> | vlan | 是 | 已覆盖 | 功能测试 | test/a6_check.js:13；test/a6_check.js:16；test/cmd_ext.js:13 |
| 华为 | cmds | system | vlan batch <vlistH*> | vlan batch |  | 已覆盖 | 功能测试 | test/e2e_reboot.py:45；test/e2e_web.py:54；test/cmd_ext.js:66 |
| 华为 | cmds | system | undo vlan <vid> | undo vlan |  | 已覆盖 | 功能测试 | test/cw_err.js:5；test/r2_l2.js:30；test/cmd_gap.js:48 |
| 华为 | cmds | system | undo vlan batch <vlistH*> | undo vlan batch |  | 未覆盖 |  |  |
| 华为 | cmds | vlan | description <text*> | description | 是 | 已覆盖 | 功能测试 | test/package.json:4；test/cmd_ext.js:49 |
| 华为 | cmds | vlan | name <word> | name | 是 | 已覆盖 | 功能测试 | test/e2e_topo_mod.py:61；test/e2e_topo_mod.py:137；test/cmd_gap.js:50 |
| 华为 | cmds | if,pg | port link-type access | port link-type access |  | 已覆盖 | 功能测试 | test/e2e_web.py:55；test/r1_l2.js:9；test/cmd_gap.js:49 |
| 华为 | cmds | if,pg | port link-type trunk | port link-type trunk |  | 已覆盖 | 功能测试 | test/a6_check.js:15；test/r1_l2.js:9；test/cmd_ext.js:99 |
| 华为 | cmds | if,pg | port link-type hybrid | port link-type hybrid |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:67 |
| 华为 | cmds | if,pg | port default vlan <vid> | port default vlan |  | 已覆盖 | 功能测试 | test/e2e_web.py:55；test/r1_l2.js:9；test/cmd_gap.js:49 |
| 华为 | cmds | if,pg | undo port default vlan | undo port default vlan |  | 已覆盖 | 功能测试 | test/r_h1_doc.js:16；test/r_h1_doc.js:17 |
| 华为 | cmds | if,pg | port trunk allow-pass vlan <vlistH*> | port trunk allow-pass vlan |  | 已覆盖 | 功能测试 | test/r1_l2.js:9；test/r1_l2.js:14；test/cmd_gap.js:49 |
| 华为 | cmds | if,pg | undo port trunk allow-pass vlan <vlistH*> | undo port trunk allow-pass |  | 已覆盖 | 功能测试 | test/r2_l2.js:28；test/r2_l2.js:31 |
| 华为 | cmds | if,pg | port trunk pvid vlan <vid> | port trunk pvid vlan |  | 已覆盖 | 功能测试 | test/r1_l2.js:9；test/r1_l2.js:15；test/cmd_gap.js:49 |
| 华为 | cmds | if,pg,vlanif | undo description | undo description |  | 未覆盖 |  |  |
| 华为 | cmds | if,pg,vlanif | shutdown | shutdown | 是 | 已覆盖 | 功能测试 | test/r15_lacp_timeout.js:31；test/r15_vrrp.js:18；test/cmd_gap.js:49 |
| 华为 | cmds | if,pg,vlanif | undo shutdown | undo shutdown |  | 已覆盖 | 功能测试 | test/r15_vrrp.js:20；test/r15_vrrp.js:29；test/cmd_ext.js:70 |
| 华为 | cmds | vlanif | ip address <ip> <maskx> | ip address |  | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:61 |
| 华为 | cmds | vlanif | undo ip address | undo ip address |  | 未覆盖 |  |  |
| 华为 | cmds | system | undo interface vlanif <vid> | undo interface vlanif |  | 未覆盖 |  |  |
| 华为 | cmds | system | ip route-static <ip> <maskx> <ip> | ip route-static |  | 已覆盖 | 功能测试 | test/r15_bgp_timer.js:14；test/r3_l3.js:16；test/cmd_ext.js:48 |
| 华为 | cmds | system | undo ip route-static <ip> <maskx> <ip> | undo ip route-static |  | 已覆盖 | 功能测试 | test/r15_bgp_timer.js:22；test/r15_bgp_timer.js:30 |
| 华为 | cmds | system | stp mode stp | stp mode stp |  | 已覆盖 | 功能测试 | test/r15_stp.js:14；test/r15_stp.js:34 |
| 华为 | cmds | system | stp mode rstp | stp mode rstp |  | 已覆盖 | 功能测试 | test/r15_stp.js:31；test/r2_l2.js:47；test/cmd_gap.js:48 |
| 华为 | cmds | system | stp mode mstp | stp mode mstp |  | 已覆盖 | 功能测试 | test/r8_selfcheck.js:30；test/cmd_gap.js:48 |
| 华为 | cmds | system | stelnet server enable | stelnet server enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:85 |
| 华为 | cmds | system | undo stelnet server enable | undo stelnet server enable |  | 未覆盖 |  |  |
| 华为 | cmds | system | telnet server enable | telnet server enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:85；LABLIB.answers['mgmt'].R1[1]（未提供实验核对报告） |
| 华为 | cmds | system | rsa local-key-pair create | rsa local-key-pair create |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:48 |
| 华为 | cmds | aaa | local-user <word> password irreversible-cipher <word> | local-user | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:27；LABLIB.answers['mgmt'].R1[3]（未提供实验核对报告） |
| 华为 | cmds | aaa | local-user <word> service-type ssh | local-user | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:27；LABLIB.answers['mgmt'].R1[3]（未提供实验核对报告） |
| 华为 | cmds | aaa | local-user <word> service-type telnet | local-user | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:27；LABLIB.answers['mgmt'].R1[3]（未提供实验核对报告） |
| 华为 | cmds | aaa | local-user <word> privilege level <num:0-15> | local-user | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:27；LABLIB.answers['mgmt'].R1[3]（未提供实验核对报告） |
| 华为 | cmds | aaa | undo local-user <word> | undo local-user |  | 未覆盖 |  |  |
| 华为 | cmds | vty | authentication-mode aaa | authentication-mode aaa |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64；LABLIB.answers['mgmt'].R1[8]（未提供实验核对报告） |
| 华为 | cmds | vty | authentication-mode password | authentication-mode password |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | cmds | vty | set authentication password cipher <word> | set authentication password cipher |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | cmds | vty | protocol inbound ssh | protocol inbound ssh |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | cmds | vty | protocol inbound telnet | protocol inbound telnet |  | 未覆盖 |  |  |
| 华为 | cmds | vty | protocol inbound all | protocol inbound all |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | cmds | vty | user privilege level <num:0-15> | user privilege level |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | cmds | * | display current-configuration | display current-configuration |  | 已覆盖 | 功能测试 | test/e2e_reboot.py:34；test/r1_l2.js:11；test/cmd_ext.js:47 |
| 华为 | cmds | * | display saved-configuration | display saved-configuration |  | 已覆盖 | 功能测试 | test/e2e_reboot.py:43；test/r9_reboot.js:18；test/cmd_gap.js:47 |
| 华为 | cmds | * | display this | display this |  | 已覆盖 | 功能测试 | test/e2e_userpath.py:35；test/cmd_gap.js:48 |
| 华为 | cmds | * | display version | display version |  | 已覆盖 | 功能测试 | test/e2e_userpath.py:32；test/e2e_userpath.py:85；test/cmd_gap.js:47 |
| 华为 | cmds | * | display interface brief | display interface brief |  | 已覆盖 | 功能测试 | test/r_h1_doc.js:31；test/r_h1_doc.js:32；test/cmd_ext.js:47 |
| 华为 | cmds | * | display ip interface brief | display ip interface brief |  | 已覆盖 | 功能测试 | test/r19_fault.js:29；test/r_h1_doc.js:35；test/cmd_ext.js:64 |
| 华为 | cmds | * | display vlan | display vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:47 |
| 华为 | cmds | * | display port vlan | display port vlan |  | 已覆盖 | 功能测试 | test/r1_l2.js:21；test/r2_l2.js:19；test/cmd_gap.js:47 |
| 华为 | cmds | * | display mac-address | display mac-address |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:51 |
| 华为 | cmds | * | display arp | display arp |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:47 |
| 华为 | cmds | * | display ip routing-table | display ip routing-table |  | 已覆盖 | 功能测试 | test/bgp_t.js:14；test/r19_fault.js:19；test/cmd_ext.js:47 |
| 华为 | cmds | * | display stp brief | display stp brief |  | 已覆盖 | 功能测试 | test/r15_stp.js:8；test/r2_l2.js:55；test/cmd_gap.js:47 |
| 华为 | cmds | * | display clock | display clock |  | 已覆盖 | 功能测试 | test/dbg_t.js:12；test/cmd_ext.js:64 |
| 华为 | cmds | * | ping <ip> | ping | 是 | 已覆盖 | 功能测试 | test/acl_default.js:21；test/bgp_t.js:15；test/cmd_gap.js:47 |
| 华为 | cmds | * | save | save | 是 | 已覆盖 | 功能测试 | test/e2e_persist_b27.py:13；test/e2e_reboot.py:24；test/cmd_ext.js:84 |
| 华为 | cmds | user | reboot | reboot | 是 | 已覆盖 | 功能测试 | test/e2e_reboot.py:27；test/e2e_reboot.py:38；test/cmd_gap.js:47 |
| 华为 | cmds | user | reset saved-configuration | reset saved-configuration |  | 已覆盖 | 功能测试 | test/r9_reboot.js:34；test/cmd_gap.js:47 |
| 思科 | cmds | user | enable | enable | 是 | 已覆盖 | 功能测试 | test/acl_default.js:10；test/dbg_t.js:7；test/cmd_ext.js:31 |
| 思科 | cmds | priv | disable | disable | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 思科 | cmds | priv | configure terminal | configure terminal |  | 已覆盖 | 功能测试 | test/acl_default.js:10；test/dbg_t.js:7；test/cmd_ext.js:31 |
| 思科 | cmds | * | exit | exit | 是 | 已覆盖 | 功能测试 | test/acl_default.js:10；test/dbg_t.js:7；test/cmd_ext.js:117 |
| 思科 | cmds | config,if,vlan,line | end | end | 是 | 已覆盖 | 功能测试 | test/acl_default.js:10；test/dbg_t.js:7；test/cmd_ext.js:115 |
| 思科 | cmds | config | hostname <word> | hostname | 是 | 已覆盖 | 功能测试 | test/e2e_web.py:57；test/ext_rt.js:10；test/cmd_ext.js:115 |
| 思科 | cmds | config | interface <if> | interface | 是 | 已覆盖 | 功能测试 | test/a6_check.js:15；test/a6_check.js:17；test/cmd_ext.js:11 |
| 思科 | cmds | config | interface vlan <vid> | interface vlan |  | 已覆盖 | 功能测试 | test/cw_err.js:5；test/r14_ospf.js:90；test/cmd_ext.js:24 |
| 思科 | cmds | config | no interface vlan <vid> | no interface vlan |  | 未覆盖 |  |  |
| 思科 | cmds | config | interface range <ifr*> | interface range |  | 已覆盖 | 功能测试 | test/func_partial.js:43；test/cmd_gap.js:48 |
| 思科 | cmds | config | line vty <num:0-15> <num:0-15> | line vty |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:28；LABLIB.answers['c-ssh'].R1[11]（未提供实验核对报告） |
| 思科 | cmds | config | vlan <vid> | vlan | 是 | 已覆盖 | 功能测试 | test/a6_check.js:13；test/a6_check.js:16；test/cmd_ext.js:13 |
| 思科 | cmds | config | vlan <vlistC> | vlan | 是 | 已覆盖 | 功能测试 | test/a6_check.js:13；test/a6_check.js:16；test/cmd_ext.js:13 |
| 思科 | cmds | config | no vlan <vid> | no vlan |  | 已覆盖 | 功能测试 | test/r7_errors.js:47 |
| 思科 | cmds | vlan | name <word> | name | 是 | 已覆盖 | 功能测试 | test/e2e_topo_mod.py:61；test/e2e_topo_mod.py:137；test/cmd_gap.js:50 |
| 思科 | cmds | if,range | switchport mode access | switchport mode access |  | 已覆盖 | 功能测试 | test/func_partial.js:43；test/r6_cisco.js:15；test/cmd_gap.js:94 |
| 思科 | cmds | if,range | switchport mode trunk | switchport mode trunk |  | 已覆盖 | 功能测试 | test/r8_selfcheck.js:21；test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[11]（未提供实验核对报告） |
| 思科 | cmds | if,range | switchport access vlan <vid> | switchport access vlan |  | 已覆盖 | 功能测试 | test/func_partial.js:43；test/r6_cisco.js:15；test/cmd_gap.js:94 |
| 思科 | cmds | if,range | no switchport access vlan | no switchport access vlan |  | 未覆盖 |  |  |
| 思科 | cmds | if,range | switchport trunk allowed vlan <vlistC> | switchport trunk allowed vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[12]（未提供实验核对报告） |
| 思科 | cmds | if,range | switchport trunk allowed vlan add <vlistC> | switchport trunk allowed vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[12]（未提供实验核对报告） |
| 思科 | cmds | if,range | switchport trunk allowed vlan remove <vlistC> | switchport trunk allowed vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[12]（未提供实验核对报告） |
| 思科 | cmds | if,range | switchport trunk allowed vlan all | switchport trunk allowed vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[12]（未提供实验核对报告） |
| 思科 | cmds | if,range | switchport trunk native vlan <vid> | switchport trunk native vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:73 |
| 思科 | cmds | if,range | description <text*> | description | 是 | 已覆盖 | 功能测试 | test/package.json:4；test/cmd_ext.js:49 |
| 思科 | cmds | if,range | no description | no description |  | 未覆盖 |  |  |
| 思科 | cmds | if,range | shutdown | shutdown | 是 | 已覆盖 | 功能测试 | test/r15_lacp_timeout.js:31；test/r15_vrrp.js:18；test/cmd_gap.js:49 |
| 思科 | cmds | if,range | no shutdown | no shutdown |  | 已覆盖 | 功能测试 | test/acl_default.js:10；test/dbg_t.js:7；test/cmd_ext.js:122 |
| 思科 | cmds | if | ip address <ip> <mask> | ip address |  | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:61 |
| 思科 | cmds | if | no ip address | no ip address |  | 已覆盖 | 功能测试 | test/r9b_startup.js:64 |
| 思科 | cmds | config | ip default-gateway <ip> | ip default-gateway |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cmds | config | no ip default-gateway | no ip default-gateway |  | 未覆盖 |  |  |
| 思科 | cmds | config | ip route <ip> <mask> <ip> | ip route |  | 已覆盖 | 功能测试 | test/r15_bgp_timer.js:14；test/r3_l3.js:16；test/cmd_ext.js:48 |
| 思科 | cmds | config | no ip route <ip> <mask> <ip> | no ip route |  | 未覆盖 |  |  |
| 思科 | cmds | config | spanning-tree mode pvst | spanning-tree mode pvst |  | 未覆盖 |  |  |
| 思科 | cmds | config | spanning-tree mode rapid-pvst | spanning-tree mode rapid-pvst |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cmds | config | spanning-tree mode mst | spanning-tree mode mst |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93 |
| 思科 | cmds | config | ip domain-name <word> | ip domain-name |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[6]（未提供实验核对报告） |
| 思科 | cmds | config | crypto key generate rsa | crypto key generate rsa |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[7]（未提供实验核对报告） |
| 思科 | cmds | config | crypto key generate rsa general-keys modulus <num:360-4096> | crypto key generate rsa |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[7]（未提供实验核对报告） |
| 思科 | cmds | config | ip ssh version 2 | ip ssh version |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93；LABLIB.answers['c-ssh'].R1[8]（未提供实验核对报告） |
| 思科 | cmds | config | username <word> secret <word> | username | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[9]（未提供实验核对报告） |
| 思科 | cmds | config | username <word> privilege <num:0-15> secret <word> | username | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[9]（未提供实验核对报告） |
| 思科 | cmds | config | no username <word> | no username |  | 未覆盖 |  |  |
| 思科 | cmds | config | enable secret <word> | enable secret |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93；LABLIB.answers['c-ssh'].R1[10]（未提供实验核对报告） |
| 思科 | cmds | config | no enable secret | no enable secret |  | 未覆盖 |  |  |
| 思科 | cmds | line | login local | login local |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[12]（未提供实验核对报告） |
| 思科 | cmds | line | login | login | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:55；LABLIB.answers['c-ssh'].R1[12]（未提供实验核对报告） |
| 思科 | cmds | line | password <word> | password | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:87 |
| 思科 | cmds | line | transport input ssh | transport input ssh |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:108 |
| 思科 | cmds | line | transport input telnet | transport input telnet |  | 未覆盖 |  |  |
| 思科 | cmds | line | transport input all | transport input all |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[13]（未提供实验核对报告） |
| 思科 | cmds | config,if,vlan,line | do <text*> | do | 是 | 已覆盖 | 功能测试 | test/r7_errors.js:42；test/cmd_gap.js:93 |
| 思科 | cmds | priv | show running-config | show running-config |  | 已覆盖 | 功能测试 | test/r6_cisco.js:18；test/r6_cisco.js:20；test/cmd_ext.js:54 |
| 思科 | cmds | priv | show startup-config | show startup-config |  | 已覆盖 | 功能测试 | test/r9_reboot.js:49；test/cmd_ext.js:71 |
| 思科 | cmds | user,priv | show version | show version |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:60 |
| 思科 | cmds | user,priv | show interfaces status | show interfaces status |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:54 |
| 思科 | cmds | user,priv | show ip interface brief | show ip interface brief |  | 已覆盖 | 功能测试 | test/r6_cisco.js:23；test/r6_cisco.js:24；test/cmd_ext.js:54 |
| 思科 | cmds | user,priv | show vlan brief | show vlan brief |  | 已覆盖 | 功能测试 | test/r6_cisco.js:29；test/r6_cisco.js:30；test/cmd_ext.js:71 |
| 思科 | cmds | user,priv | show interfaces trunk | show interfaces trunk |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:71 |
| 思科 | cmds | user,priv | show mac address-table | show mac address-table |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:54 |
| 思科 | cmds | user,priv | show arp | show arp |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 思科 | cmds | user,priv | show ip route | show ip route |  | 已覆盖 | 功能测试 | test/r6_cisco.js:25；test/r6_cisco.js:26；test/cmd_ext.js:59 |
| 思科 | cmds | user,priv | show spanning-tree | show spanning-tree |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:54 |
| 思科 | cmds | user,priv | show clock | show clock |  | 已覆盖 | 功能测试 | test/dbg_t.js:12；test/cmd_ext.js:71 |
| 思科 | cmds | user,priv | ping <ip> | ping | 是 | 已覆盖 | 功能测试 | test/acl_default.js:21；test/bgp_t.js:15；test/cmd_gap.js:47 |
| 思科 | cmds | priv | write | write | 是 | 已覆盖 | 功能测试 | test/r9_reboot.js:48；test/r9_reboot.js:60；test/cmd_ext.js:71 |
| 思科 | cmds | priv | write memory | write memory |  | 已覆盖 | 功能测试 | test/r9_reboot.js:48；test/r9_reboot.js:60；test/cmd_ext.js:71 |
| 思科 | cmds | priv | copy running-config startup-config | copy running-config startup-config |  | 已覆盖 | 功能测试 | test/r7_errors.js:45；test/cmd_ext.js:71 |
| 思科 | cmds | priv | reload | reload | 是 | 已覆盖 | 功能测试 | test/r9_reboot.js:53；test/r9_reboot.js:61；test/cmd_gap.js:92 |
| 思科 | cmds | priv | erase startup-config | erase startup-config |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 华为 | vrp | user-view | display interface <接口名> | display interface |  | 已覆盖 | 功能测试 | test/r19_fault.js:20；test/r_h1_doc.js:31；test/cmd_ext.js:47 |
| 华为 | vrp | user-view | display eth-trunk | display eth-trunk |  | 已覆盖 | 功能测试 | test/r15_lacp_neg.js:10；test/r15_lacp_neg.js:15；test/cmd_gap.js:47 |
| 华为 | vrp | user-view | display ospf peer brief | display ospf peer brief |  | 已覆盖 | 功能测试 | test/r14_ospf.js:8；test/r19_fault.js:31；test/cmd_gap.js:67 |
| 华为 | vrp | user-view | display ospf interface | display ospf interface |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:67 |
| 华为 | vrp | user-view | display rip | display rip |  | 已覆盖 | 功能测试 | test/r3_l3.js:29；test/r3_l3.js:30；test/cmd_gap.js:67 |
| 华为 | vrp | user-view | display rip routing | display rip routing |  | 未覆盖 |  |  |
| 华为 | vrp | user-view | display rip neighbor | display rip neighbor |  | 未覆盖 |  |  |
| 华为 | vrp | user-view | display ip pool | display ip pool |  | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:24；test/r5_dhcp_vrrp_lag.js:25；test/cmd_gap.js:67 |
| 华为 | vrp | user-view | display acl all | display acl all |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:67 |
| 华为 | vrp | user-view | display nat session all | display nat session all |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:29；test/cmd_gap.js:67 |
| 华为 | vrp | user-view | display port-group all | display port-group all |  | 未覆盖 |  |  |
| 华为 | vrp | user-view | tracert <ip> | tracert | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:47 |
| 华为 | vrp | system-view | sysname <名字> | sysname | 是 | 已覆盖 | 功能测试 | test/e2e_persist_b27.py:13；test/e2e_persist_b27.py:14；test/cmd_gap.js:48 |
| 华为 | vrp | system-view | vlan <id> | vlan | 是 | 已覆盖 | 功能测试 | test/a6_check.js:13；test/a6_check.js:16；test/cmd_ext.js:13 |
| 华为 | vrp | system-view | vlan batch <ids> | vlan batch |  | 已覆盖 | 功能测试 | test/e2e_reboot.py:45；test/e2e_web.py:54；test/cmd_ext.js:66 |
| 华为 | vrp | system-view | undo vlan <id> | undo vlan |  | 已覆盖 | 功能测试 | test/cw_err.js:5；test/r2_l2.js:30；test/cmd_gap.js:48 |
| 华为 | vrp | system-view | undo vlan batch <ids> | undo vlan batch |  | 未覆盖 |  |  |
| 华为 | vrp | system-view | interface <接口名> | interface | 是 | 已覆盖 | 功能测试 | test/a6_check.js:15；test/a6_check.js:17；test/cmd_ext.js:11 |
| 华为 | vrp | system-view | interface <接口名>.<编号> | interface | 是 | 已覆盖 | 功能测试 | test/a6_check.js:15；test/a6_check.js:17；test/cmd_ext.js:11 |
| 华为 | vrp | system-view | interface range <起> to <止> | interface range |  | 已覆盖 | 功能测试 | test/func_partial.js:43；test/cmd_gap.js:48 |
| 华为 | vrp | system-view | port-group group-member <起> to <止> | port-group group-member |  | 未覆盖 |  |  |
| 华为 | vrp | system-view | port-group <组名> | port-group | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:20 |
| 华为 | vrp | system-view | ip route-static <目的> <掩码> <下一跳> | ip route-static |  | 已覆盖 | 功能测试 | test/r15_bgp_timer.js:14；test/r3_l3.js:16；test/cmd_ext.js:48 |
| 华为 | vrp | system-view | ip route-static <目的> <掩码> <接口> | ip route-static |  | 已覆盖 | 功能测试 | test/r15_bgp_timer.js:14；test/r3_l3.js:16；test/cmd_ext.js:48 |
| 华为 | vrp | system-view | rip [进程号] | rip | 是 | 已覆盖 | 功能测试 | test/r3_l3.js:16；test/r3_l3.js:18；test/cmd_ext.js:15 |
| 华为 | vrp | system-view | ip pool <名字> | ip pool |  | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/cmd_ext.js:17；LABLIB.answers['dhcp'].R1[2]（未提供实验核对报告） |
| 华为 | vrp | system-view | dhcp enable | dhcp enable |  | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/cmd_ext.js:17；LABLIB.answers['dhcp'].R1[1]（未提供实验核对报告） |
| 华为 | vrp | system-view | nat address-group <编号> | nat address-group |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:18；test/r4_acl_nat.js:38；test/cmd_ext.js:86 |
| 华为 | vrp | system-view | acl number <2000-3999> | acl number |  | 已覆盖 | 功能测试 | test/acl_default.js:8；test/cw_err.js:5；test/cmd_gap.js:76 |
| 华为 | vrp | system-view | stp priority <4096的倍数> | stp priority |  | 已覆盖 | 功能测试 | test/r2_l2.js:54；test/r_h1_doc.js:22；test/cmd_gap.js:48 |
| 华为 | vrp | vlan-view | description <描述> | description | 是 | 已覆盖 | 功能测试 | test/package.json:4；test/cmd_ext.js:49 |
| 华为 | vrp | vlan-view | name <名称> | name | 是 | 已覆盖 | 功能测试 | test/e2e_topo_mod.py:61；test/e2e_topo_mod.py:137；test/cmd_gap.js:50 |
| 华为 | vrp | interface-view | shutdown / undo shutdown | shutdown | 是 | 已覆盖 | 功能测试 | test/r15_lacp_timeout.js:31；test/r15_vrrp.js:18；test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | port link-type access\|trunk\|hybrid | port link-type (access\|trunk\|hybrid) |  | 已覆盖 | 功能测试 | test/a6_check.js:15；test/e2e_web.py:55；test/cmd_ext.js:67 |
| 华为 | vrp | interface-view | port default vlan <id> | port default vlan |  | 已覆盖 | 功能测试 | test/e2e_web.py:55；test/r1_l2.js:9；test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | port trunk allow-pass vlan <列表\|all> | port trunk allow-pass vlan |  | 已覆盖 | 功能测试 | test/r1_l2.js:9；test/r1_l2.js:14；test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | undo portswitch | undo portswitch |  | 已覆盖 | 功能测试 | test/r3_l3.js:51；test/cmd_gap.js:53 |
| 华为 | vrp | interface-view | ip address <ip> <掩码> | ip address |  | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:61 |
| 华为 | vrp | interface-view | eth-trunk <编号> | eth-trunk | 是 | 已覆盖 | 功能测试 | test/r15_lacp_neg.js:8；test/r15_lacp_timeout.js:8；test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | stp edged-port enable | stp edged-port enable |  | 已覆盖 | 功能测试 | test/r2_l2.js:71；test/r2_l2.js:74；test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | port-security enable | port-security enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | port-security max-mac-num <n> | port-security max-mac-num |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | traffic-filter inbound acl <编号> | traffic-filter inbound acl |  | 已覆盖 | 功能测试 | test/acl_default.js:8；test/diag_int.js:54；test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | packet-filter <编号> inbound | packet-filter | 是 | 已覆盖 | 功能测试 | test/acl_default.js:9；test/cw_err.js:5；test/cmd_gap.js:77 |
| 华为 | vrp | interface-view | packet-filter <编号> outbound | packet-filter | 是 | 已覆盖 | 功能测试 | test/acl_default.js:9；test/cw_err.js:5；test/cmd_gap.js:77 |
| 华为 | vrp | interface-view | nat outbound <ACL编号> | nat outbound |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:17；test/r4_acl_nat.js:35；test/cmd_gap.js:53 |
| 华为 | vrp | portgroup-view | group-member <起> to <止> | group-member | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:69 |
| 华为 | vrp | portgroup-view | port link-type access\|trunk | port link-type (access\|trunk) |  | 已覆盖 | 功能测试 | test/a6_check.js:15；test/e2e_web.py:55；test/cmd_ext.js:99 |
| 华为 | vrp | vlanif-view | dhcp select global | dhcp select global |  | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:16；test/cmd_gap.js:51；LABLIB.answers['dhcp'].R1[8]（未提供实验核对报告） |
| 华为 | vrp | vlanif-view | dhcp select relay | dhcp select relay |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:51；LABLIB.answers['dhcp-relay'].R1[4]（未提供实验核对报告） |
| 华为 | vrp | vlanif-view | dhcp relay server-ip <地址> | dhcp relay server-ip |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:51；LABLIB.answers['dhcp-relay'].R1[5]（未提供实验核对报告） |
| 华为 | vrp | subif-view | arp broadcast enable | arp broadcast enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:54；LABLIB.answers['one-arm'].R1[4]（未提供实验核对报告） |
| 华为 | vrp | trunk-view | mode lacp-static | mode lacp-static |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:52 |
| 华为 | vrp | trunk-view | mode manual load-balance | mode manual load-balance |  | 已覆盖 | 功能测试 | test/r15_lacp_neg.js:14；test/r15_lacp_neg.js:19；test/cmd_gap.js:52 |
| 华为 | vrp | pool-view | network <网段> mask <掩码> | network | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:6；test/cmd_ext.js:122 |
| 华为 | vrp | pool-view | gateway-list <ip> | gateway-list | 是 | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/cmd_gap.js:62；LABLIB.answers['dhcp'].R1[4]（未提供实验核对报告） |
| 华为 | vrp | pool-view | dns-list <ip> | dns-list | 是 | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/cmd_gap.js:62；LABLIB.answers['dhcp'].R1[5]（未提供实验核对报告） |
| 华为 | vrp | pool-view | excluded-ip-address <ip> | excluded-ip-address | 是 | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/r5_dhcp_vrrp_lag.js:23；test/cmd_gap.js:62 |
| 华为 | vrp | pool-view | lease day <n> | lease day |  | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/cmd_gap.js:62 |
| 华为 | vrp | acl-view | rule 10 permit ip | rule | 是 | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:18 |
| 华为 | vrp | acl-view | undo rule <序号> \| undo rule all | undo rule |  | 部分覆盖 | 实验成品配置（核对有失败） | LABLIB.answers['fault-acl'].R1[2]（未提供实验核对报告） |
| 华为 | vrp | nat-group-view | section <序号> <起始IP> <结束IP> | section | 是 | 已覆盖 | 功能测试 | test/r4_acl_nat.js:51 |
| 华为 | vrp | ospf-view | router-id <ip> | router-id | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:7；test/cmd_gap.js:59 |
| 华为 | vrp | ospf-view | area 0 | area | 是 | 已覆盖 | 功能测试 | test/dbg_t.js:6；test/dbg_t.js:8；test/cmd_ext.js:15 |
| 华为 | vrp | ospf-area-view | network <网段> <反掩码> | network | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:6；test/cmd_ext.js:122 |
| 华为 | vrp | rip-view | version 1\|2 | version | 是 | 已覆盖 | 功能测试 | test/e2e_cli.py:20；test/e2e_dblclick.py:44；test/cmd_ext.js:123 |
| 华为 | vrp | rip-view | network <网段> | network | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:6；test/cmd_ext.js:122 |
| 华为 | vrp | rip-view | undo network <网段> | undo network |  | 未覆盖 |  |  |
| 华为 | vrp | rip-view | silent-interface <接口\|all> | silent-interface | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:56 |
| 华为 | vrp | * | display vlan <id> | display vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:47 |
| 华为 | vrp | * | display current-configuration interface <接口名> | display current-configuration interface |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:47 |
| 华为 | vrp | * | display firewall zone | display firewall zone |  | 未覆盖 |  |  |
| 华为 | vrp | * | display firewall session table | display firewall session table |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:62 |
| 华为 | vrp | * | display security-policy rule all | display security-policy rule all |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:53；test/r4_acl_nat.js:54；test/cmd_ext.js:62 |
| 华为 | vrp | * | display vrrp brief | display vrrp brief |  | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:27；test/r5_dhcp_vrrp_lag.js:28；test/cmd_gap.js:67 |
| 华为 | vrp | * | display ipsec sa | display ipsec sa |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:67 |
| 华为 | vrp | * | display nat server | display nat server |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:33；test/r4_acl_nat.js:34 |
| 华为 | vrp | * | display ospf peer | display ospf peer |  | 已覆盖 | 功能测试 | test/cw_err.js:5；test/r14_ospf.js:8；test/cmd_gap.js:67 |
| 华为 | vrp | * | display ipv6 neighbors | display ipv6 neighbors |  | 未覆盖 |  |  |
| 华为 | vrp | * | display acl <编号> | display acl |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:20；test/r4_acl_nat.js:22；test/cmd_gap.js:67 |
| 华为 | vrp | * | startup saved-configuration vrpcfg.zip | startup saved-configuration vrpcfg.zip |  | 未覆盖 |  |  |
| 华为 | vrp | * | display startup | display startup |  | 已覆盖 | 功能测试 | test/r9b_startup.js:13；test/r9b_startup.js:16；test/cmd_ext.js:47 |
| 华为 | vrp | system-view | interface vlanif <id> | interface vlanif |  | 已覆盖 | 功能测试 | test/r_h1_doc.js:12 |
| 华为 | vrp | system-view | undo interface vlanif <id> | undo interface vlanif |  | 未覆盖 |  |  |
| 华为 | vrp | system-view | undo ip route-static <目的> <掩码> <下一跳> | undo ip route-static |  | 已覆盖 | 功能测试 | test/r15_bgp_timer.js:22；test/r15_bgp_timer.js:30 |
| 华为 | vrp | system-view | stp mode stp\|rstp\|mstp | stp mode (stp\|rstp\|mstp) |  | 已覆盖 | 功能测试 | test/r15_stp.js:14；test/r15_stp.js:31；test/cmd_gap.js:48 |
| 华为 | vrp | system-view | stp enable / undo stp enable | stp enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:66 |
| 华为 | vrp | system-view | user-interface vty <起> <止> | user-interface vty |  | 已覆盖 | 功能测试 | test/r_h1_doc.js:27；test/r_h1_doc.js:28；test/cmd_ext.js:17 |
| 华为 | vrp | system-view | user-interface console 0 | user-interface console |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:65 |
| 华为 | vrp | system-view | ospf <进程号> router-id <ip> | ospf | 是 | 已覆盖 | 功能测试 | test/cw_err.js:5；test/dbg_t.js:6；test/cmd_ext.js:15 |
| 华为 | vrp | system-view | ospf <进程号> | ospf | 是 | 已覆盖 | 功能测试 | test/cw_err.js:5；test/dbg_t.js:6；test/cmd_ext.js:15 |
| 华为 | vrp | system-view | undo ospf <进程号> | undo ospf |  | 已覆盖 | 功能测试 | test/r14_ospf.js:29；test/r14_ospf.js:59 |
| 华为 | vrp | system-view | interface eth-trunk <编号> | interface eth-trunk |  | 未覆盖 |  |  |
| 华为 | vrp | system-view | ipv6 | ipv6 | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:48；LABLIB.answers['ipv6'].R1[1]（未提供实验核对报告） |
| 华为 | vrp | system-view | ipv6 route-static <目的> <前缀长度> <下一跳> | ipv6 route-static |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:48；LABLIB.answers['ipv6'].R1[10]（未提供实验核对报告） |
| 华为 | vrp | system-view | firewall zone trust\|untrust\|dmz\|local | firewall zone (trust\|untrust\|dmz\|local) |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:49；test/cmd_ext.js:18；LABLIB.answers['fw-policy'].FW1[7]（未提供实验核对报告） |
| 华为 | vrp | system-view | security-policy | security-policy | 是 | 已覆盖 | 功能测试 | test/r4_acl_nat.js:51；test/cmd_ext.js:18；LABLIB.answers['fw-policy'].FW1[13]（未提供实验核对报告） |
| 华为 | vrp | system-view | nat-policy | nat-policy | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:19 |
| 华为 | vrp | system-view | nat server <名字> protocol tcp global <公网IP> <端口> inside <内网IP> <端口> | nat server |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:17；test/cmd_gap.js:53；LABLIB.answers['nat-server'].R1[2]（未提供实验核对报告） |
| 华为 | vrp | system-view | ipsec proposal <名字> | ipsec proposal |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:19；LABLIB.answers['ipsec'].R1[11]（未提供实验核对报告） |
| 华为 | vrp | system-view | ike peer <名字> v2 | ike peer |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:20；LABLIB.answers['ipsec'].R1[13]（未提供实验核对报告） |
| 华为 | vrp | system-view | ipsec policy <名字> <序号> isakmp | ipsec policy |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:87；LABLIB.answers['ipsec'].R1[17]（未提供实验核对报告） |
| 华为 | vrp | system-view | acl number <编号> | acl number |  | 已覆盖 | 功能测试 | test/acl_default.js:8；test/cw_err.js:5；test/cmd_gap.js:76 |
| 华为 | vrp | system-view | http server enable | http server enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:111；LABLIB.answers['srv-dns'].SRV1[0]（未提供实验核对报告） |
| 华为 | vrp | system-view | dns server enable | dns server enable |  | 部分覆盖 | 实验成品配置（核对有失败） | LABLIB.answers['srv-dns'].SRV1[1]（未提供实验核对报告） |
| 华为 | vrp | * | dns add <域名> <ip> | dns add |  | 部分覆盖 | 实验成品配置（核对有失败） | LABLIB.answers['srv-dns'].SRV1[2]（未提供实验核对报告） |
| 华为 | vrp | * | dns <ip> | dns | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:48；LABLIB.answers['srv-dns'].SRV1[1]（未提供实验核对报告） |
| 华为 | vrp | * | ip <ip> <掩码> [网关] | ip | 是 | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:17 |
| 华为 | vrp | * | dhcp | dhcp | 是 | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/r5_dhcp_vrrp_lag.js:16；test/cmd_ext.js:17 |
| 华为 | vrp | * | ipconfig | ipconfig | 是 | 已覆盖 | 功能测试 | test/e2e_cli.py:26；test/r5_dhcp_vrrp_lag.js:18；LABLIB.answers['dhcp'].PC1[0]（未提供实验核对报告） |
| 华为 | vrp | * | ipconfig /renew | ipconfig /renew |  | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:18；test/r5_dhcp_vrrp_lag.js:20；LABLIB.answers['dhcp'].PC1[0]（未提供实验核对报告） |
| 华为 | vrp | * | http get <地址> | http get |  | 已覆盖 | 功能测试 | test/func_partial.js:23 |
| 华为 | vrp | * | telnet <ip> | telnet | 是 | 已覆盖 | 功能测试 | test/r7_errors.js:22；test/r7_errors.js:31；test/cmd_ext.js:85 |
| 华为 | vrp | * | ping ipv6 <地址> | ping ipv6 |  | 未覆盖 |  |  |
| 华为 | vrp | * | systemctl start\|restart\|stop <服务> | systemctl (start\|restart\|stop) |  | 未覆盖 |  |  |
| 华为 | vrp | interface-view | undo port trunk allow-pass vlan <列表> | undo port trunk allow-pass |  | 已覆盖 | 功能测试 | test/r2_l2.js:28；test/r2_l2.js:31 |
| 华为 | vrp | interface-view | port trunk pvid vlan <id> | port trunk pvid vlan |  | 已覆盖 | 功能测试 | test/r1_l2.js:9；test/r1_l2.js:15；test/cmd_gap.js:49 |
| 华为 | vrp | interface-view | portswitch | portswitch | 是 | 未覆盖 |  |  |
| 华为 | vrp | interface-view | traffic-filter outbound acl <编号> | traffic-filter outbound acl |  | 未覆盖 |  |  |
| 华为 | vrp | interface-view | nat server global <公网IP> inside <内网IP> | nat server global |  | 部分覆盖 | 实验成品配置（核对有失败） | LABLIB.answers['nat-server'].R1[2]（未提供实验核对报告） |
| 华为 | vrp | interface-view | nat server protocol tcp global <公网IP> <端口> inside <内网IP> <端口> | nat server protocol tcp |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:17；test/cmd_gap.js:53；LABLIB.answers['srv-dns'].R1[2]（未提供实验核对报告） |
| 华为 | vrp | interface-view | dot1q termination vid <id> | dot1q termination vid |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:54；LABLIB.answers['one-arm'].R1[2]（未提供实验核对报告） |
| 华为 | vrp | interface-view | vrrp vrid <编号> virtual-ip <ip> | vrrp vrid |  | 已覆盖 | 功能测试 | test/r15_vrrp.js:13；test/r15_vrrp.js:14；test/cmd_ext.js:97 |
| 华为 | vrp | interface-view | vrrp vrid <编号> priority <值> | vrrp vrid |  | 已覆盖 | 功能测试 | test/r15_vrrp.js:13；test/r15_vrrp.js:14；test/cmd_ext.js:97 |
| 华为 | vrp | interface-view | ipv6 enable | ipv6 enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:49；LABLIB.answers['ipv6'].R1[3]（未提供实验核对报告） |
| 华为 | vrp | interface-view | ipv6 address <地址> <前缀长度> | ipv6 address |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:49；LABLIB.answers['ipv6'].R1[4]（未提供实验核对报告） |
| 华为 | vrp | interface-view | ipsec policy <名字> | ipsec policy |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:87；LABLIB.answers['ipsec'].R1[17]（未提供实验核对报告） |
| 华为 | vrp | interface-view | service-manage ping permit | service-manage ping permit |  | 未覆盖 |  |  |
| 华为 | vrp | interface-view | stp disable | stp disable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:49 |
| 华为 | vrp | aaa | local-user <用户名> password irreversible-cipher <密码> | local-user | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:27；LABLIB.answers['mgmt'].R1[3]（未提供实验核对报告） |
| 华为 | vrp | aaa | local-user <用户名> privilege level <0-15> | local-user | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:27；LABLIB.answers['mgmt'].R1[3]（未提供实验核对报告） |
| 华为 | vrp | aaa | local-user <用户名> service-type telnet\|ssh\|terminal\|http | local-user | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:27；LABLIB.answers['mgmt'].R1[3]（未提供实验核对报告） |
| 华为 | vrp | aaa | undo local-user <用户名> | undo local-user |  | 未覆盖 |  |  |
| 华为 | vrp | vty | set authentication password cipher <密码> | set authentication password cipher |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | vrp | vty | protocol inbound ssh\|telnet\|all | protocol inbound (ssh\|telnet\|all) |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | vrp | vty | user privilege level <0-15> | user privilege level |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | vrp | vty | idle-timeout <分钟> | idle-timeout | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:64 |
| 华为 | vrp | acl-view | rule <序号> permit\|deny ip source <源> <反掩码> destination <目的> <反掩码> | rule | 是 | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:18 |
| 华为 | vrp | acl-view | rule <序号> permit\|deny source <源> <反掩码> | rule | 是 | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:18 |
| 华为 | vrp | acl-view | rule permit\|deny source <源> <反掩码> | rule (permit\|deny) source |  | 已覆盖 | 功能测试 | test/r8_selfcheck.js:27 |
| 华为 | vrp | acl-view | rule permit\|deny ip source <源> <反掩码> destination <目的> <反掩码> | rule (permit\|deny) ip source |  | 部分覆盖 | 实验成品配置（核对有失败） | LABLIB.answers['ipsec'].R1[9]（未提供实验核对报告） |
| 华为 | vrp | acl-view | rule <序号> permit\|deny ip | rule | 是 | 已覆盖 | 功能测试 | test/acl_default.js:8；test/acl_default.js:9；test/cmd_ext.js:18 |
| 华为 | vrp | ospf-view | area <区域号> | area | 是 | 已覆盖 | 功能测试 | test/dbg_t.js:6；test/dbg_t.js:8；test/cmd_ext.js:15 |
| 华为 | vrp | ospf-view | undo area <区域号> | undo area |  | 部分覆盖 | 实验成品配置（核对有失败） | LABLIB.answers['fault-ospf'].R2[2]（未提供实验核对报告） |
| 华为 | vrp | ospf-view | default-route-advertise | default-route-advertise | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:56 |
| 华为 | vrp | zone | add interface <接口名> | add interface |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:49；test/cmd_gap.js:71；LABLIB.answers['fw-policy'].FW1[8]（未提供实验核对报告） |
| 华为 | vrp | zone | undo add interface <接口名> | undo add interface |  | 未覆盖 |  |  |
| 华为 | vrp | zone | set priority <值> | set priority |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:71 |
| 华为 | vrp | policy | rule name <名字> | rule name |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:51；test/cmd_ext.js:18；LABLIB.answers['fw-policy'].FW1[14]（未提供实验核对报告） |
| 华为 | vrp | policy | source-zone <区域> | source-zone | 是 | 已覆盖 | 功能测试 | test/r4_acl_nat.js:51；test/cmd_gap.js:72；LABLIB.answers['fw-policy'].FW1[15]（未提供实验核对报告） |
| 华为 | vrp | policy | destination-zone <区域> | destination-zone | 是 | 已覆盖 | 功能测试 | test/r4_acl_nat.js:51；test/cmd_gap.js:72；LABLIB.answers['fw-policy'].FW1[16]（未提供实验核对报告） |
| 华为 | vrp | policy | source-address <ip> <掩码> | source-address | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:72 |
| 华为 | vrp | policy | destination-address <ip> <掩码> | destination-address | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:72 |
| 华为 | vrp | policy | service <服务> | service | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:55；LABLIB.answers['fw-policy'].FW1[17]（未提供实验核对报告） |
| 华为 | vrp | policy | action permit | action permit |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:51；test/cmd_gap.js:72；LABLIB.answers['fw-policy'].FW1[18]（未提供实验核对报告） |
| 华为 | vrp | policy | action deny | action deny |  | 已覆盖 | 功能测试 | test/r4_acl_nat.js:51；test/cmd_gap.js:72 |
| 华为 | vrp | policy | action source-nat easy-ip | action source-nat easy-ip |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:73 |
| 华为 | vrp | ipsec | esp encryption-algorithm <算法> | esp encryption-algorithm |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:65 |
| 华为 | vrp | ipsec | pre-shared-key cipher <密钥> | pre-shared-key cipher |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:87；LABLIB.answers['ipsec'].R1[14]（未提供实验核对报告） |
| 华为 | vrp | ipsec | remote-address <ip> | remote-address | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:87；LABLIB.answers['ipsec'].R1[15]（未提供实验核对报告） |
| 华为 | vrp | ipsec | security acl <编号> | security acl |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:87；LABLIB.answers['ipsec'].R1[18]（未提供实验核对报告） |
| 华为 | vrp | ipsec | ike-peer <名字> | ike-peer | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:87；LABLIB.answers['ipsec'].R1[19]（未提供实验核对报告） |
| 华为 | vrp | ipsec | proposal <名字> | proposal | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:87；LABLIB.answers['ipsec'].R1[20]（未提供实验核对报告） |
| 华为 | vrp | cfg | # | # | 是 | 已覆盖 | 功能测试 | test/r8_selfcheck.js:30 |
| 华为 | vrp | cfg | port trunk allow-pass vlan <列表> | port trunk allow-pass vlan |  | 已覆盖 | 功能测试 | test/r1_l2.js:9；test/r1_l2.js:14；test/cmd_gap.js:49 |
| 华为 | vrp | cfg | undo port trunk allow-pass vlan 1 | undo port trunk allow-pass |  | 已覆盖 | 功能测试 | test/r2_l2.js:28；test/r2_l2.js:31 |
| 华为 | vrp | cfg | user-interface con 0 | user-interface con |  | 未覆盖 |  |  |
| 华为 | vrp | cfg | !Software Version <版本> | !Software | 是 | 未覆盖 |  |  |
| 思科 | cisco | user,priv | logout | logout | 是 | 未覆盖 |  |  |
| 思科 | cisco | priv | copy running-config <w> | copy running-config |  | 已覆盖 | 功能测试 | test/r7_errors.js:45；test/r9b_startup.js:58；test/cmd_ext.js:71 |
| 思科 | cisco | config | boot config <w> | boot config |  | 已覆盖 | 功能测试 | test/r9b_startup.js:62 |
| 思科 | cisco | config | no boot config | no boot config |  | 已覆盖 | 功能测试 | test/r9b_startup.js:69 |
| 思科 | cisco | priv | write erase | write erase |  | 未覆盖 |  |  |
| 思科 | cisco | user,priv | traceroute <ip> | traceroute | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:91 |
| 思科 | cisco | user,priv | telnet <ip> | telnet | 是 | 已覆盖 | 功能测试 | test/r7_errors.js:22；test/r7_errors.js:31；test/cmd_ext.js:85 |
| 思科 | cisco | user,priv | show history | show history |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:71 |
| 思科 | cisco | user,priv | show interfaces <if> | show interfaces |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:54 |
| 思科 | cisco | user,priv | show vlan | show vlan |  | 已覆盖 | 功能测试 | test/r6_cisco.js:29；test/r6_cisco.js:30；test/cmd_ext.js:54 |
| 思科 | cisco | user,priv | show ip arp | show ip arp |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:59 |
| 思科 | cisco | user,priv | show ip ospf neighbor | show ip ospf neighbor |  | 已覆盖 | 功能测试 | test/r14_ospf.js:102；test/r14_ospf.js:105；test/cmd_gap.js:92 |
| 思科 | cisco | user,priv | show ip protocols | show ip protocols |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 思科 | cisco | user,priv | show access-lists | show access-lists |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 思科 | cisco | user,priv | show ip access-lists | show ip access-lists |  | 未覆盖 |  |  |
| 思科 | cisco | user,priv | show ip nat translations | show ip nat translations |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:59 |
| 思科 | cisco | user,priv | show ip dhcp binding | show ip dhcp binding |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 思科 | cisco | user,priv | show ip dhcp pool | show ip dhcp pool |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:110 |
| 思科 | cisco | user,priv | show etherchannel summary | show etherchannel summary |  | 已覆盖 | 功能测试 | test/func_partial.js:44；test/cmd_ext.js:71 |
| 思科 | cisco | user,priv | show vrrp brief | show vrrp brief |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 思科 | cisco | user,priv | show standby brief | show standby brief |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:92 |
| 思科 | cisco | user,priv | show cdp neighbors | show cdp neighbors |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:54 |
| 思科 | cisco | user,priv | show ipv6 interface brief | show ipv6 interface brief |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:54 |
| 思科 | cisco | user,priv | show ipv6 route | show ipv6 route |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:110 |
| 思科 | cisco | user,priv | show interface ip brief | show interface ip brief |  | 已覆盖 | 功能测试 | test/r6_cisco.js:32；test/cmd_gap.js:111 |
| 思科 | cisco | user,priv | show route | show route |  | 已覆盖 | 功能测试 | test/r6_cisco.js:36；test/cmd_ext.js:59 |
| 思科 | cisco | user,priv | show nameif | show nameif |  | 已覆盖 | 功能测试 | test/r6_cisco.js:34；test/cmd_ext.js:60 |
| 思科 | cisco | user,priv | show xlate | show xlate |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:111 |
| 思科 | cisco | user,priv | show nat | show nat |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:111 |
| 思科 | cisco | user,priv | show access-list | show access-list |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:111 |
| 思科 | cisco | user,priv | show conn | show conn |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:111 |
| 思科 | cisco | config,if,subif,range,vlan,line,router,dhcp,nacl,obj | do <rest> | do | 是 | 已覆盖 | 功能测试 | test/r7_errors.js:42；test/cmd_gap.js:93 |
| 思科 | cisco | config | hostname <w> | hostname | 是 | 已覆盖 | 功能测试 | test/e2e_web.py:57；test/ext_rt.js:10；test/cmd_ext.js:115 |
| 思科 | cisco | config | enable secret <w> | enable secret |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93；LABLIB.answers['c-ssh'].R1[10]（未提供实验核对报告） |
| 思科 | cisco | config | enable password <w> | enable password |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93 |
| 思科 | cisco | config | username <w> privilege <n> secret <w> | username | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[9]（未提供实验核对报告） |
| 思科 | cisco | config | username <w> secret <w> | username | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[9]（未提供实验核对报告） |
| 思科 | cisco | config | username <w> password <w> | username | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[9]（未提供实验核对报告） |
| 思科 | cisco | config | username <w> password <w> privilege <n> | username | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[9]（未提供实验核对报告） |
| 思科 | cisco | config | no username <w> | no username |  | 未覆盖 |  |  |
| 思科 | cisco | config | ip domain-name <w> | ip domain-name |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[6]（未提供实验核对报告） |
| 思科 | cisco | config | ip domain name <w> | ip domain name |  | 未覆盖 |  |  |
| 思科 | cisco | config | domain-name <w> | domain-name | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:105 |
| 思科 | cisco | config | no ip domain-lookup | no ip domain-lookup |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | config | no ip domain lookup | no ip domain lookup |  | 未覆盖 |  |  |
| 思科 | cisco | config | service password-encryption | service password-encryption |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | config | banner motd <rest> | banner motd |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | config | crypto key generate rsa general-keys modulus <n> | crypto key generate rsa |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[7]（未提供实验核对报告） |
| 思科 | cisco | config | crypto key generate rsa modulus <n> | crypto key generate rsa |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[7]（未提供实验核对报告） |
| 思科 | cisco | config | vlan <vl> | vlan | 是 | 已覆盖 | 功能测试 | test/a6_check.js:13；test/a6_check.js:16；test/cmd_ext.js:13 |
| 思科 | cisco | config | no vlan <vl> | no vlan |  | 已覆盖 | 功能测试 | test/r7_errors.js:47 |
| 思科 | cisco | config | interface vlan <n> | interface vlan |  | 已覆盖 | 功能测试 | test/cw_err.js:5；test/r14_ospf.js:90；test/cmd_ext.js:24 |
| 思科 | cisco | config | no interface vlan <n> | no interface vlan |  | 未覆盖 |  |  |
| 思科 | cisco | config | interface range <rest> | interface range |  | 已覆盖 | 功能测试 | test/func_partial.js:43；test/cmd_gap.js:48 |
| 思科 | cisco | config | ip routing | ip routing |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93 |
| 思科 | cisco | config | no ip routing | no ip routing |  | 未覆盖 |  |  |
| 思科 | cisco | config | route <w> <ip> <mask> <ip> | route | 是 | 已覆盖 | 功能测试 | test/r6_cisco.js:17；test/r8_selfcheck.js:22；test/cmd_gap.js:111 |
| 思科 | cisco | config | route <w> <ip> <mask> <ip> <n> | route | 是 | 已覆盖 | 功能测试 | test/r6_cisco.js:17；test/r8_selfcheck.js:22；test/cmd_gap.js:111 |
| 思科 | cisco | config | no route <w> <ip> <mask> <ip> | no route |  | 未覆盖 |  |  |
| 思科 | cisco | config | router ospf <n> | router ospf |  | 已覆盖 | 功能测试 | test/dbg_t.js:7；test/r14_ospf.js:101；test/cmd_ext.js:35 |
| 思科 | cisco | config | no router ospf <n> | no router ospf |  | 未覆盖 |  |  |
| 思科 | cisco | config | router rip | router rip |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:35 |
| 思科 | cisco | config | no router rip | no router rip |  | 未覆盖 |  |  |
| 思科 | cisco | config | ip dhcp pool <w> | ip dhcp pool |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:36；LABLIB.answers['c-nat-dhcp'].CORE[17]（未提供实验核对报告） |
| 思科 | cisco | config | no ip dhcp pool <w> | no ip dhcp pool |  | 未覆盖 |  |  |
| 思科 | cisco | config | ip dhcp excluded-address <ip> <ip> | ip dhcp excluded-address |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93；LABLIB.answers['c-nat-dhcp'].CORE[15]（未提供实验核对报告） |
| 思科 | cisco | config | ip dhcp excluded-address <ip> | ip dhcp excluded-address |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:93；LABLIB.answers['c-nat-dhcp'].CORE[15]（未提供实验核对报告） |
| 思科 | cisco | config | access-list <n> permit\|deny <rest> | access-list | 是 | 已覆盖 | 功能测试 | test/acl_default.js:10；test/func_partial.js:19；test/cmd_ext.js:60 |
| 思科 | cisco | config | no access-list <n> | no access-list |  | 未覆盖 |  |  |
| 思科 | cisco | config | ip access-list standard\|extended <w> | ip access-list (standard\|extended) |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:37 |
| 思科 | cisco | config | no ip access-list standard\|extended <w> | no ip access-list (standard\|extended) |  | 未覆盖 |  |  |
| 思科 | cisco | config | ip nat inside source list <w> interface <if> overload | ip nat inside source |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:100；LABLIB.answers['c-nat-dhcp'].EDGE[12]（未提供实验核对报告） |
| 思科 | cisco | config | ip nat inside source static tcp\|udp <ip> <n> <ip> <n> | ip nat inside source |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:100；LABLIB.answers['c-nat-dhcp'].EDGE[12]（未提供实验核对报告） |
| 思科 | cisco | config | ip nat inside source static <ip> <ip> | ip nat inside source |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:100；LABLIB.answers['c-nat-dhcp'].EDGE[12]（未提供实验核对报告） |
| 思科 | cisco | config | no ip nat inside source list <w> interface <if> overload | no ip nat inside |  | 未覆盖 |  |  |
| 思科 | cisco | config | spanning-tree mode pvst\|rapid-pvst\|mst | spanning-tree mode (pvst\|rapid-pvst\|mst) |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | config | spanning-tree vlan <vl> priority <n> | spanning-tree vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | config | spanning-tree vlan <vl> root primary | spanning-tree vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | config | line vty <n> <n> | line vty |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:28；LABLIB.answers['c-ssh'].R1[11]（未提供实验核对报告） |
| 思科 | cisco | config | line console <n> | line console |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:38 |
| 思科 | cisco | config | ipv6 unicast-routing | ipv6 unicast-routing |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:100 |
| 思科 | cisco | config | ipv6 route <w> <w> | ipv6 route |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:48；LABLIB.answers['ipv6'].R1[10]（未提供实验核对报告） |
| 思科 | cisco | config | cdp run | cdp run |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | config | access-list <w> extended permit\|deny <rest> | access-list | 是 | 已覆盖 | 功能测试 | test/acl_default.js:10；test/func_partial.js:19；test/cmd_ext.js:60 |
| 思科 | cisco | config | no access-list <w> extended permit\|deny <rest> | no access-list |  | 未覆盖 |  |  |
| 思科 | cisco | config | access-group <w> in interface <w> | access-group | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:111；LABLIB.answers['c-asa'].ASA[25]（未提供实验核对报告） |
| 思科 | cisco | config | no access-group <w> in interface <w> | no access-group |  | 未覆盖 |  |  |
| 思科 | cisco | config | object network <w> | object network |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:39；LABLIB.answers['c-asa'].ASA[17]（未提供实验核对报告） |
| 思科 | cisco | config | same-security-traffic permit inter-interface | same-security-traffic permit inter-interface |  | 未覆盖 |  |  |
| 思科 | cisco | config | ssh <ip> <mask> <w> | ssh | 是 | 已覆盖 | 功能测试 | test/ext_rt.js:8；test/ext_rt.js:9；test/cmd_ext.js:48 |
| 思科 | cisco | config | telnet <ip> <mask> <w> | telnet | 是 | 已覆盖 | 功能测试 | test/r7_errors.js:22；test/r7_errors.js:31；test/cmd_ext.js:85 |
| 思科 | cisco | config | icmp permit any <w> | icmp permit any |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:60 |
| 思科 | cisco | if,subif,range | description <rest> | description | 是 | 已覆盖 | 功能测试 | test/package.json:4；test/cmd_ext.js:49 |
| 思科 | cisco | if,range | switchport access vlan <n> | switchport access vlan |  | 已覆盖 | 功能测试 | test/func_partial.js:43；test/r6_cisco.js:15；test/cmd_gap.js:94 |
| 思科 | cisco | if,range | switchport trunk allowed vlan add <vl> | switchport trunk allowed vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[12]（未提供实验核对报告） |
| 思科 | cisco | if,range | switchport trunk allowed vlan remove <vl> | switchport trunk allowed vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[12]（未提供实验核对报告） |
| 思科 | cisco | if,range | switchport trunk allowed vlan <vl> | switchport trunk allowed vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-vlan'].SW1[12]（未提供实验核对报告） |
| 思科 | cisco | if,range | switchport trunk native vlan <n> | switchport trunk native vlan |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:73 |
| 思科 | cisco | if,range | switchport trunk encapsulation dot1q | switchport trunk encapsulation dot1q |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94 |
| 思科 | cisco | if,range | switchport nonegotiate | switchport nonegotiate |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:73 |
| 思科 | cisco | if,range | no switchport | no switchport |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:94；LABLIB.answers['c-nat-dhcp'].CORE[11]（未提供实验核对报告） |
| 思科 | cisco | if,range | switchport | switchport | 是 | 已覆盖 | 功能测试 | test/func_partial.js:43；test/r6_cisco.js:15；test/cmd_ext.js:56 |
| 思科 | cisco | if,range | spanning-tree portfast | spanning-tree portfast |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:72 |
| 思科 | cisco | if,range | channel-group <n> mode on\|active\|passive | channel-group | 是 | 已覆盖 | 功能测试 | test/func_partial.js:43；test/cmd_ext.js:73 |
| 思科 | cisco | if,subif | ip nat inside | ip nat inside |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:98；LABLIB.answers['c-nat-dhcp'].EDGE[4]（未提供实验核对报告） |
| 思科 | cisco | if,subif | ip nat outside | ip nat outside |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:98；LABLIB.answers['c-nat-dhcp'].EDGE[8]（未提供实验核对报告） |
| 思科 | cisco | if,subif | ip access-group <w> in\|out | ip access-group |  | 已覆盖 | 功能测试 | test/acl_default.js:10；test/func_partial.js:19；test/cmd_gap.js:94 |
| 思科 | cisco | if,subif | no ip access-group <w> in\|out | no ip access-group |  | 未覆盖 |  |  |
| 思科 | cisco | if,subif | ip helper-address <ip> | ip helper-address |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:96 |
| 思科 | cisco | subif | encapsulation dot1q <n> | encapsulation dot1q |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:99；LABLIB.answers['c-roas'].R1[5]（未提供实验核对报告） |
| 思科 | cisco | if | vrrp <n> ip <ip> | vrrp | 是 | 已覆盖 | 功能测试 | test/r15_vrrp.js:13；test/r15_vrrp.js:14；test/cmd_ext.js:97 |
| 思科 | cisco | if | vrrp <n> priority <n> | vrrp | 是 | 已覆盖 | 功能测试 | test/r15_vrrp.js:13；test/r15_vrrp.js:14；test/cmd_ext.js:97 |
| 思科 | cisco | if | standby <n> ip <ip> | standby | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:58 |
| 思科 | cisco | if | standby <n> priority <n> | standby | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:58 |
| 思科 | cisco | if | standby <n> preempt | standby | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:58 |
| 思科 | cisco | if,subif | ipv6 address <w> | ipv6 address |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:49；LABLIB.answers['ipv6'].R1[4]（未提供实验核对报告） |
| 思科 | cisco | if,subif | ipv6 enable | ipv6 enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:49；LABLIB.answers['ipv6'].R1[3]（未提供实验核对报告） |
| 思科 | cisco | if,range | speed <w> | speed | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:58 |
| 思科 | cisco | if,range | duplex <w> | duplex | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:58 |
| 思科 | cisco | if | nameif <w> | nameif | 是 | 已覆盖 | 功能测试 | test/r6_cisco.js:16；test/r8_selfcheck.js:22；test/cmd_ext.js:61 |
| 思科 | cisco | if | security-level <n> | security-level | 是 | 已覆盖 | 功能测试 | test/r6_cisco.js:17；test/cmd_ext.js:61；LABLIB.answers['c-asa'].ASA[13]（未提供实验核对报告） |
| 思科 | cisco | vlan | name <w> | name | 是 | 已覆盖 | 功能测试 | test/e2e_topo_mod.py:61；test/e2e_topo_mod.py:137；test/cmd_gap.js:50 |
| 思科 | cisco | line | password <w> | password | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:87 |
| 思科 | cisco | line | transport input ssh\|telnet\|all\|none | transport input (ssh\|telnet\|all\|none) |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:115；LABLIB.answers['c-ssh'].R1[13]（未提供实验核对报告） |
| 思科 | cisco | line | exec-timeout <n> <n> | exec-timeout | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:108 |
| 思科 | cisco | line | logging synchronous | logging synchronous |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:108 |
| 思科 | cisco | router | router-id <ip> | router-id | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:7；test/cmd_gap.js:59 |
| 思科 | cisco | router | network <ip> <wc> area <n> | network | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:6；test/cmd_ext.js:122 |
| 思科 | cisco | router | no network <ip> <wc> area <n> | no network |  | 未覆盖 |  |  |
| 思科 | cisco | router | default-information originate | default-information originate |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:101 |
| 思科 | cisco | router | passive-interface <if> | passive-interface | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:101 |
| 思科 | cisco | router | version 1\|2 | version | 是 | 已覆盖 | 功能测试 | test/e2e_cli.py:20；test/e2e_dblclick.py:44；test/cmd_ext.js:123 |
| 思科 | cisco | router | network <ip> | network | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:6；test/cmd_ext.js:122 |
| 思科 | cisco | router | no auto-summary | no auto-summary |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:102 |
| 思科 | cisco | dhcp | network <ip> <mask> | network | 是 | 已覆盖 | 功能测试 | test/bgp_t.js:9；test/dbg_t.js:6；test/cmd_ext.js:122 |
| 思科 | cisco | dhcp | default-router <ip> | default-router | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:105；LABLIB.answers['c-nat-dhcp'].CORE[19]（未提供实验核对报告） |
| 思科 | cisco | dhcp | dns-server <ip> | dns-server | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:105；LABLIB.answers['c-nat-dhcp'].CORE[20]（未提供实验核对报告） |
| 思科 | cisco | dhcp | lease <n> | lease | 是 | 已覆盖 | 功能测试 | test/r5_dhcp_vrrp_lag.js:15；test/cmd_gap.js:62 |
| 思科 | cisco | nacl | permit\|deny <rest> | (permit\|deny) | 是 | 已覆盖 | 功能测试 | test/diag_int.js:34；test/diag_int.js:56；test/cmd_ext.js:117 |
| 思科 | cisco | nacl | <n> permit\|deny <rest> |  | 是 | 未覆盖 |  |  |
| 思科 | cisco | nacl | no <n> | no | 是 | 已覆盖 | 功能测试 | test/acl_default.js:10；test/dbg_t.js:7；test/cmd_ext.js:72 |
| 思科 | cisco | obj | host <ip> | host | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:113；LABLIB.answers['c-asa'].ASA[21]（未提供实验核对报告） |
| 思科 | cisco | obj | subnet <ip> <mask> | subnet | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_gap.js:113；LABLIB.answers['c-asa'].ASA[18]（未提供实验核对报告） |
| 思科 | cisco | obj | nat <w> dynamic interface | nat | 是 | 已覆盖 | 功能测试 | test/r4_acl_nat.js:17；test/r4_acl_nat.js:18；test/cmd_ext.js:86 |
| 思科 | cisco | obj | nat <w> static <ip> service tcp <w> <w> | nat | 是 | 已覆盖 | 功能测试 | test/r4_acl_nat.js:17；test/r4_acl_nat.js:18；test/cmd_ext.js:86 |
| 思科 | cisco | obj | nat <w> static <ip> | nat | 是 | 已覆盖 | 功能测试 | test/r4_acl_nat.js:17；test/r4_acl_nat.js:18；test/cmd_ext.js:86 |
| 思科 | cisco | config | service timestamps debug\|log <rest> | service timestamps (debug\|log) |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:55 |
| 思科 | cisco | config | platform <rest> | platform | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | boot-start-marker | boot-start-marker | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | boot-end-marker | boot-end-marker | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | no aaa new-model | no aaa new-model |  | 未覆盖 |  |  |
| 思科 | cisco | config | spanning-tree extend system-id | spanning-tree extend system-id |  | 未覆盖 |  |  |
| 思科 | cisco | config | ip forward-protocol nd | ip forward-protocol nd |  | 已覆盖 | 功能测试 | test/r6_cisco.js:21 |
| 思科 | cisco | config | ip http server | ip http server |  | 未覆盖 |  |  |
| 思科 | cisco | config | ip http secure-server | ip http secure-server |  | 未覆盖 |  |  |
| 思科 | cisco | config | no ip http server | no ip http server |  | 未覆盖 |  |  |
| 思科 | cisco | config | no ip http secure-server | no ip http secure-server |  | 未覆盖 |  |  |
| 思科 | cisco | config | license <rest> | license | 是 | 已覆盖 | 功能测试 | test/e2e_lic_ui.py:33；test/package-lock.json:10 |
| 思科 | cisco | config | diagnostic <rest> | diagnostic | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | memory <rest> | memory | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | redundancy | redundancy | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | control-plane | control-plane | 是 | 已覆盖 | 功能测试 | test/r6_cisco.js:21 |
| 思科 | cisco | if,subif | negotiation auto | negotiation auto |  | 未覆盖 |  |  |
| 思科 | cisco | line | stopbits <n> | stopbits | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | names | names | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | no mac-address auto | no mac-address auto |  | 未覆盖 |  |  |
| 思科 | cisco | config | pager lines <n> | pager lines |  | 未覆盖 |  |  |
| 思科 | cisco | config | logging enable | logging enable |  | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:60 |
| 思科 | cisco | config | mtu <w> <n> | mtu | 是 | 已覆盖 | 功能测试 | test/r14_ospf.js:39；test/r14_ospf.js:45；test/cmd_gap.js:53 |
| 思科 | cisco | config | timeout <rest> | timeout | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | user-identity <rest> | user-identity | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | ftp mode passive | ftp mode passive |  | 未覆盖 |  |  |
| 思科 | cisco | config | class-map <w> | class-map | 是 | 已覆盖 | 功能测试 | test/ext_rt.js:10；test/cmd_ext.js:57 |
| 思科 | cisco | config | policy-map <rest> | policy-map | 是 | 已覆盖 | 功能测试 | test/ext_rt.js:10；test/cmd_ext.js:57 |
| 思科 | cisco | config | service-policy <rest> | service-policy | 是 | 已覆盖 | 功能测试 | test/ext_rt.js:10；test/cmd_ext.js:56 |
| 思科 | cisco | config | match <rest> | match | 是 | 已覆盖 | 功能测试 | test/ext_rt.js:10；test/cmd_ext.js:119 |
| 思科 | cisco | config | class <w> | class | 是 | 已覆盖 | 功能测试 | test/ext_rt.js:10 |
| 思科 | cisco | config | inspect <rest> | inspect | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | parameters | parameters | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | message-length <rest> | message-length | 是 | 未覆盖 |  |  |
| 思科 | cisco | config | policy-map type inspect <rest> | policy-map type inspect |  | 未覆盖 |  |  |
| 思科 | cisco | mgmt | management-only | management-only | 是 | 部分覆盖 | 识别扫描（只看认不认） | test/cmd_ext.js:61 |
| 思科 | cisco | mgmt | no nameif\|security-level\|shutdown | no (nameif\|security-level\|shutdown) |  | 已覆盖 | 功能测试 | test/acl_default.js:10；test/dbg_t.js:7；test/cmd_ext.js:122 |
| 思科 | cisco | if | no nameif | no nameif |  | 未覆盖 |  |  |
| 思科 | cisco | if | no security-level | no security-level |  | 未覆盖 |  |  |
