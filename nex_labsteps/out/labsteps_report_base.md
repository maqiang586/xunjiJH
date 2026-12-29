# 实验步骤说明核对

- 运行时间：2026-12-29T09:47:09.044Z
- 被测页面：/workspace/work/w82/dist/网络设备模拟器.html
- 实验 32（核对 32）；步骤 167 条、提示 120 条；检查 277 项，通过 275，失败 2
- 说明里的命令 212 条：执行核对 208（认得 207），占位跳过 4

| 检查 | 项数 | 通过 |
|---|---|---|
| S8 说明完整 | 32 | 32 |
| S8b 实验简介弹窗 | 32 | 32 |
| S6 简介里的设备数量 | 22 | 21 |
| S2 点名的设备存在 | 111 | 111 |
| S4 ping / tracert 目标在实验里存在 | 31 | 31 |
| S5 查看之前先配置 | 19 | 19 |
| S3 写到的互联有连线 | 3 | 3 |
| S7 引用的界面文字存在 | 1 | 1 |
| S1 说明里的命令能用 | 26 | 25 |

## 失败项

| 实验 | 位置 | 检查 | 说明里写的 | 预期 | 实际 | 说明 |
|---|---|---|---|---|---|---|
| vrrp | 简介 | S6 简介里的设备数量 | 两台路由器 | 2 台路由器 | 拓扑里 3 台 |  |
| fault-acl | 全部 | S1 说明里的命令能用 | 4 条命令（另有占位 / 未判定 0 条） | 实验用到的设备型号上认得 | 3/4 认得；不认：提示 2「deny ip」 |  |

## 逐项

| 实验 | 位置 | 检查 | 说明里写的 | 实际 | 结果 |
|---|---|---|---|---|---|
| vlan-basic | — | S8 说明完整 | 简介 有；步骤 4 条；提示 3 条 | 齐全 | 通过 |
| vlan-basic | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 4/4，提示 3/3，有「开始配置」 | 通过 |
| vlan-basic | 简介 | S6 简介里的设备数量 | 1 台交换机 | 拓扑里 1 台 | 通过 |
| vlan-basic | 简介 | S6 简介里的设备数量 | 2 台 PC | 拓扑里 2 台 | 通过 |
| vlan-basic | 步骤 3 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| vlan-basic | 步骤 3 | S4 ping / tracert 目标在实验里存在 | ping 192.168.10.2 | 初始拓扑里就有 | 通过 |
| vlan-basic | 步骤 4 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| vlan-basic | 提示 3 | S2 点名的设备存在 | SW1 | 都有 | 通过 |
| trunk | — | S8 说明完整 | 简介 有；步骤 4 条；提示 2 条 | 齐全 | 通过 |
| trunk | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 4/4，提示 2/2，有「开始配置」 | 通过 |
| trunk | 简介 | S6 简介里的设备数量 | 2 台交换机 | 拓扑里 2 台 | 通过 |
| trunk | 简介 | S6 简介里的设备数量 | 两台 PC | 拓扑里 2 台 | 通过 |
| trunk | 步骤 4 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| trunk | 步骤 4 | S4 ping / tracert 目标在实验里存在 | ping 192.168.10.2 | 初始拓扑里就有 | 通过 |
| intervlan | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| intervlan | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| intervlan | 简介 | S6 简介里的设备数量 | 2 台 PC | 拓扑里 2 台 | 通过 |
| intervlan | 步骤 1 | S5 查看之前先配置 | display vlan | 前面没有配置步骤，但实验初始配置里已有 | 通过 |
| intervlan | 步骤 4 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| intervlan | 步骤 4 | S4 ping / tracert 目标在实验里存在 | ping 192.168.20.10 | 初始拓扑里就有 | 通过 |
| one-arm | — | S8 说明完整 | 简介 有；步骤 5 条；提示 5 条 | 齐全 | 通过 |
| one-arm | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 5/5，有「开始配置」 | 通过 |
| one-arm | 简介 | S6 简介里的设备数量 | 1 台路由器 | 拓扑里 1 台 | 通过 |
| one-arm | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| one-arm | 步骤 5 | S4 ping / tracert 目标在实验里存在 | ping 192.168.20.10 | 初始拓扑里就有 | 通过 |
| static | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| static | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| static | 简介 | S6 简介里的设备数量 | 2 台路由器 | 拓扑里 2 台 | 通过 |
| static | 简介 | S6 简介里的设备数量 | 2 台 PC | 拓扑里 2 台 | 通过 |
| static | 步骤 1 | S2 点名的设备存在 | R1、R2 | 都有 | 通过 |
| static | 步骤 2 | S2 点名的设备存在 | R1、R2 | 都有 | 通过 |
| static | 步骤 3 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| static | 步骤 4 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| static | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| static | 步骤 5 | S4 ping / tracert 目标在实验里存在 | ping 192.168.2.10 | 初始拓扑里就有 | 通过 |
| ospf | — | S8 说明完整 | 简介 有；步骤 5 条；提示 4 条 | 齐全 | 通过 |
| ospf | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 4/4，有「开始配置」 | 通过 |
| ospf | 简介 | S6 简介里的设备数量 | 3 台路由器 | 拓扑里 3 台 | 通过 |
| ospf | 步骤 1 | S2 点名的设备存在 | R1、R2、R3 | 都有 | 通过 |
| ospf | 步骤 1 | S3 写到的互联有连线 | R1-R2 | 有 | 通过 |
| ospf | 步骤 1 | S3 写到的互联有连线 | R1-R3 | 有 | 通过 |
| ospf | 步骤 1 | S3 写到的互联有连线 | R2-R3 | 有 | 通过 |
| ospf | 步骤 3 | S5 查看之前先配置 | display ospf peer brief | 有 | 通过 |
| ospf | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| ospf | 步骤 5 | S4 ping / tracert 目标在实验里存在 | ping 192.168.2.10 | 初始拓扑里就有 | 通过 |
| ospf | 提示 4 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ospf-multi | — | S8 说明完整 | 简介 有；步骤 7 条；提示 5 条 | 齐全 | 通过 |
| ospf-multi | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 7/7，提示 5/5，有「开始配置」 | 通过 |
| ospf-multi | 简介 | S6 简介里的设备数量 | 3 台路由器 | 拓扑里 3 台 | 通过 |
| ospf-multi | 简介 | S6 简介里的设备数量 | 2 台 PC | 拓扑里 2 台 | 通过 |
| ospf-multi | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ospf-multi | 步骤 3 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| ospf-multi | 步骤 4 | S2 点名的设备存在 | R3 | 都有 | 通过 |
| ospf-multi | 步骤 5 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| ospf-multi | 步骤 5 | S5 查看之前先配置 | display ospf peer | 有 | 通过 |
| ospf-multi | 步骤 6 | S2 点名的设备存在 | R1、PC1、PC2 | 都有 | 通过 |
| ospf-multi | 步骤 7 | S2 点名的设备存在 | R2、PC1、PC2 | 都有 | 通过 |
| ospf-multi | 提示 5 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| rip | — | S8 说明完整 | 简介 有；步骤 5 条；提示 5 条 | 齐全 | 通过 |
| rip | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 5/5，有「开始配置」 | 通过 |
| rip | 简介 | S6 简介里的设备数量 | 两台路由器 | 拓扑里 2 台 | 通过 |
| rip | 简介 | S6 简介里的设备数量 | 两台 PC | 拓扑里 2 台 | 通过 |
| rip | 步骤 1 | S2 点名的设备存在 | R1、R2 | 都有 | 通过 |
| rip | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| rip | 步骤 3 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| rip | 步骤 4 | S5 查看之前先配置 | display rip neighbor | 有 | 通过 |
| rip | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| rip | 步骤 5 | S4 ping / tracert 目标在实验里存在 | ping 192.168.2.10 | 初始拓扑里就有 | 通过 |
| dhcp | — | S8 说明完整 | 简介 有；步骤 6 条；提示 2 条 | 齐全 | 通过 |
| dhcp | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 6/6，提示 2/2，有「开始配置」 | 通过 |
| dhcp | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| dhcp | 步骤 4 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| dhcp | 步骤 5 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| dhcp | 步骤 5 | S5 查看之前先配置 | display ip pool | 有 | 通过 |
| dhcp | 步骤 6 | S2 点名的设备存在 | PC1、PC2 | 都有 | 通过 |
| dhcp-relay | — | S8 说明完整 | 简介 有；步骤 5 条；提示 6 条 | 齐全 | 通过 |
| dhcp-relay | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 6/6，有「开始配置」 | 通过 |
| dhcp-relay | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| dhcp-relay | 步骤 3 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| dhcp-relay | 步骤 4 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| dhcp-relay | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| acl | — | S8 说明完整 | 简介 有；步骤 6 条；提示 5 条 | 齐全 | 通过 |
| acl | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 6/6，提示 5/5，有「开始配置」 | 通过 |
| acl | 简介 | S6 简介里的设备数量 | 3 台 PC | 拓扑里 3 台 | 通过 |
| acl | 步骤 1 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| acl | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 192.168.20.10 | 初始拓扑里就有 | 通过 |
| acl | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 192.168.30.10 | 初始拓扑里就有 | 通过 |
| acl | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| acl | 步骤 6 | S5 查看之前先配置 | display acl 3000 | 有 | 通过 |
| nat | — | S8 说明完整 | 简介 有；步骤 6 条；提示 5 条 | 齐全 | 通过 |
| nat | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 6/6，提示 5/5，有「开始配置」 | 通过 |
| nat | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| nat | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| nat | 步骤 3 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| nat | 步骤 3 | S4 ping / tracert 目标在实验里存在 | ping 8.8.8.2 | 初始拓扑里就有 | 通过 |
| nat | 步骤 6 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| nat | 步骤 6 | S5 查看之前先配置 | display nat session all | 有 | 通过 |
| nat | 提示 4 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| nat-server | — | S8 说明完整 | 简介 有；步骤 5 条；提示 5 条 | 齐全 | 通过 |
| nat-server | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 5/5，有「开始配置」 | 通过 |
| nat-server | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| nat-server | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 100.1.1.2 | 初始拓扑里就有 | 通过 |
| nat-server | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| nat-server | 步骤 4 | S4 ping / tracert 目标在实验里存在 | ping 100.1.1.2 | 初始拓扑里就有 | 通过 |
| nat-server | 步骤 5 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| nat-server | 步骤 5 | S5 查看之前先配置 | display nat server | 有 | 通过 |
| nat-server | 步骤 5 | S5 查看之前先配置 | display nat session all | 有 | 通过 |
| nat-server | 提示 3 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| mgmt | — | S8 说明完整 | 简介 有；步骤 5 条；提示 5 条 | 齐全 | 通过 |
| mgmt | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 5/5，有「开始配置」 | 通过 |
| mgmt | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| mgmt | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| mgmt | 步骤 3 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| mgmt | 步骤 4 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| mgmt | 步骤 5 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ipv6 | — | S8 说明完整 | 简介 有；步骤 6 条；提示 5 条 | 齐全 | 通过 |
| ipv6 | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 6/6，提示 5/5，有「开始配置」 | 通过 |
| ipv6 | 简介 | S6 简介里的设备数量 | 两台路由器 | 拓扑里 2 台 | 通过 |
| ipv6 | 简介 | S6 简介里的设备数量 | 两台 PC | 拓扑里 2 台 | 通过 |
| ipv6 | 步骤 1 | S2 点名的设备存在 | R1、R2 | 都有 | 通过 |
| ipv6 | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ipv6 | 步骤 3 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| ipv6 | 步骤 4 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ipv6 | 步骤 5 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| ipv6 | 步骤 6 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| ipv6 | 步骤 6 | S4 ping / tracert 目标在实验里存在 | ping ipv6 2001:db8:2::10 | 初始拓扑里就有 | 通过 |
| ipv6 | 步骤 6 | S5 查看之前先配置 | display ipv6 neighbors | 有 | 通过 |
| srv-dns | — | S8 说明完整 | 简介 有；步骤 5 条；提示 4 条 | 齐全 | 通过 |
| srv-dns | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 4/4，有「开始配置」 | 通过 |
| srv-dns | 步骤 1 | S2 点名的设备存在 | SRV1 | 都有 | 通过 |
| srv-dns | 步骤 3 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| srv-dns | 步骤 4 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| srv-dns | 步骤 5 | S2 点名的设备存在 | PC2 | 都有 | 通过 |
| srv-dns | 提示 4 | S2 点名的设备存在 | PC2、R1 | 都有 | 通过 |
| fw-policy | — | S8 说明完整 | 简介 有；步骤 6 条；提示 5 条 | 齐全 | 通过 |
| fw-policy | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 6/6，提示 5/5，有「开始配置」 | 通过 |
| fw-policy | 简介 | S6 简介里的设备数量 | 两台 PC | 拓扑里 2 台 | 通过 |
| fw-policy | 步骤 3 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| fw-policy | 步骤 3 | S4 ping / tracert 目标在实验里存在 | ping 10.1.1.10 | 初始拓扑里就有 | 通过 |
| fw-policy | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| vrrp | — | S8 说明完整 | 简介 有；步骤 7 条；提示 6 条 | 齐全 | 通过 |
| vrrp | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 7/7，提示 6/6，有「开始配置」 | 通过 |
| vrrp | 简介 | S6 简介里的设备数量 | 两台路由器 | 拓扑里 3 台 | 失败 |
| vrrp | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| vrrp | 步骤 2 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| vrrp | 步骤 3 | S2 点名的设备存在 | R3 | 都有 | 通过 |
| vrrp | 步骤 4 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| vrrp | 步骤 5 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| vrrp | 步骤 6 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| vrrp | 步骤 6 | S4 ping / tracert 目标在实验里存在 | ping 10.0.0.3 | 成品配置里有 | 通过 |
| vrrp | 步骤 6 | S5 查看之前先配置 | display vrrp brief | 有 | 通过 |
| vrrp | 步骤 7 | S2 点名的设备存在 | R1、R2 | 都有 | 通过 |
| vrrp | 步骤 7 | S5 查看之前先配置 | display vrrp brief | 有 | 通过 |
| vrrp | 提示 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| linux-srv | — | S8 说明完整 | 简介 有；步骤 7 条；提示 6 条 | 齐全 | 通过 |
| linux-srv | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 7/7，提示 6/6，有「开始配置」 | 通过 |
| linux-srv | 步骤 1 | S2 点名的设备存在 | SRV1 | 都有 | 通过 |
| linux-srv | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| linux-srv | 步骤 6 | S2 点名的设备存在 | SRV1 | 都有 | 通过 |
| ipsec | — | S8 说明完整 | 简介 有；步骤 8 条；提示 7 条 | 齐全 | 通过 |
| ipsec | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 8/8，提示 7/7，有「开始配置」 | 通过 |
| ipsec | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ipsec | 步骤 2 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| ipsec | 步骤 3 | S2 点名的设备存在 | R1、R2 | 都有 | 通过 |
| ipsec | 步骤 4 | S2 点名的设备存在 | R1、R2 | 都有 | 通过 |
| ipsec | 步骤 5 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ipsec | 步骤 6 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| ipsec | 步骤 7 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| ipsec | 步骤 8 | S2 点名的设备存在 | PC1、R1 | 都有 | 通过 |
| ipsec | 步骤 8 | S4 ping / tracert 目标在实验里存在 | ping 192.168.2.10 | 初始拓扑里就有 | 通过 |
| ipsec | 步骤 8 | S5 查看之前先配置 | display ipsec sa | 有 | 通过 |
| fault-trunk | — | S8 说明完整 | 简介 有；步骤 4 条；提示 3 条 | 齐全 | 通过 |
| fault-trunk | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 4/4，提示 3/3，有「开始配置」 | 通过 |
| fault-trunk | 简介 | S6 简介里的设备数量 | 两台交换机 | 拓扑里 2 台 | 通过 |
| fault-trunk | 步骤 1 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| fault-trunk | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 192.168.1.20 | 初始拓扑里就有 | 通过 |
| fault-trunk | 步骤 2 | S2 点名的设备存在 | SW1 | 都有 | 通过 |
| fault-trunk | 步骤 2 | S5 查看之前先配置 | display vlan | 前面没有配置步骤，但实验初始配置里已有 | 通过 |
| fault-trunk | 步骤 3 | S2 点名的设备存在 | SW1 | 都有 | 通过 |
| fault-trunk | 步骤 4 | S2 点名的设备存在 | SW1、SW2 | 都有 | 通过 |
| fault-arp | — | S8 说明完整 | 简介 有；步骤 5 条；提示 3 条 | 齐全 | 通过 |
| fault-arp | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 3/3，有「开始配置」 | 通过 |
| fault-arp | 简介 | S6 简介里的设备数量 | 两台 PC | 拓扑里 2 台 | 通过 |
| fault-arp | 步骤 1 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| fault-arp | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 192.168.10.254 | 初始拓扑里就有 | 通过 |
| fault-arp | 步骤 2 | S2 点名的设备存在 | PC2 | 都有 | 通过 |
| fault-arp | 步骤 2 | S4 ping / tracert 目标在实验里存在 | ping 192.168.20.10 | 初始拓扑里就有 | 通过 |
| fault-arp | 步骤 3 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| fault-arp | 步骤 4 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| fault-acl | — | S8 说明完整 | 简介 有；步骤 4 条；提示 4 条 | 齐全 | 通过 |
| fault-acl | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 4/4，提示 4/4，有「开始配置」 | 通过 |
| fault-acl | 步骤 1 | S2 点名的设备存在 | PC1、PC2 | 都有 | 通过 |
| fault-acl | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 192.168.2.100 | 初始拓扑里就有 | 通过 |
| fault-acl | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| fault-acl | 步骤 2 | S5 查看之前先配置 | display acl all | 前面没有配置步骤，但实验初始配置里已有 | 通过 |
| fault-acl | 提示 2 | S7 引用的界面文字存在 | 「拒绝所有」 | 有 | 通过 |
| fault-nat | — | S8 说明完整 | 简介 有；步骤 4 条；提示 3 条 | 齐全 | 通过 |
| fault-nat | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 4/4，提示 3/3，有「开始配置」 | 通过 |
| fault-nat | 步骤 1 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| fault-nat | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 200.1.1.10 | 初始拓扑里就有 | 通过 |
| fault-nat | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 192.168.10.1 | 初始拓扑里就有 | 通过 |
| fault-nat | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| fault-nat | 步骤 2 | S5 查看之前先配置 | display acl all | 前面没有配置步骤，但实验初始配置里已有 | 通过 |
| fault-nat | 步骤 4 | S5 查看之前先配置 | display nat session all | 前面没有配置步骤，但实验初始配置里已有 | 通过 |
| fault-fw | — | S8 说明完整 | 简介 有；步骤 4 条；提示 3 条 | 齐全 | 通过 |
| fault-fw | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 4/4，提示 3/3，有「开始配置」 | 通过 |
| fault-fw | 步骤 1 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| fault-fw | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 10.1.1.10 | 初始拓扑里就有 | 通过 |
| fault-fw | 步骤 2 | S2 点名的设备存在 | FW1 | 都有 | 通过 |
| fault-ospf | — | S8 说明完整 | 简介 有；步骤 4 条；提示 3 条 | 齐全 | 通过 |
| fault-ospf | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 4/4，提示 3/3，有「开始配置」 | 通过 |
| fault-ospf | 简介 | S6 简介里的设备数量 | 两台路由器 | 拓扑里 2 台 | 通过 |
| fault-ospf | 步骤 1 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| fault-ospf | 步骤 1 | S4 ping / tracert 目标在实验里存在 | ping 192.168.2.10 | 初始拓扑里就有 | 通过 |
| fault-ospf | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| fault-ospf | 步骤 2 | S5 查看之前先配置 | display ospf peer | 前面没有配置步骤，但实验初始配置里已有 | 通过 |
| fault-ospf | 步骤 2 | S5 查看之前先配置 | display ospf interface | 前面没有配置步骤，但实验初始配置里已有 | 通过 |
| fault-ospf | 步骤 3 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| c-vlan | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| c-vlan | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| c-vlan | 简介 | S6 简介里的设备数量 | 两台交换机 | 拓扑里 2 台 | 通过 |
| c-vlan | 步骤 4 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| c-vlan | 步骤 4 | S4 ping / tracert 目标在实验里存在 | ping 192.168.10.2 | 初始拓扑里就有 | 通过 |
| c-vlan | 步骤 4 | S4 ping / tracert 目标在实验里存在 | ping 192.168.20.2 | 初始拓扑里就有 | 通过 |
| c-roas | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| c-roas | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| c-roas | 步骤 1 | S2 点名的设备存在 | SW1 | 都有 | 通过 |
| c-roas | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| c-roas | 步骤 3 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| c-roas | 步骤 4 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| c-roas | 步骤 4 | S4 ping / tracert 目标在实验里存在 | ping 192.168.20.10 | 初始拓扑里就有 | 通过 |
| c-ospf | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| c-ospf | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| c-ospf | 步骤 1 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| c-ospf | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| c-ospf | 步骤 3 | S2 点名的设备存在 | R2 | 都有 | 通过 |
| c-ospf | 步骤 4 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| c-ospf | 步骤 4 | S4 ping / tracert 目标在实验里存在 | ping 192.168.2.10 | 初始拓扑里就有 | 通过 |
| c-nat-dhcp | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| c-nat-dhcp | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| c-nat-dhcp | 步骤 5 | S2 点名的设备存在 | PC1、PC2 | 都有 | 通过 |
| c-nat-dhcp | 步骤 5 | S4 ping / tracert 目标在实验里存在 | ping 203.0.113.10 | 初始拓扑里就有 | 通过 |
| c-asa | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| c-asa | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| c-asa | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| c-asa | 步骤 5 | S4 ping / tracert 目标在实验里存在 | ping 203.0.113.10 | 初始拓扑里就有 | 通过 |
| c-asa | 步骤 5 | S4 ping / tracert 目标在实验里存在 | ping 192.168.1.10 | 初始拓扑里就有 | 通过 |
| c-ssh | — | S8 说明完整 | 简介 有；步骤 5 条；提示 2 条 | 齐全 | 通过 |
| c-ssh | — | S8b 实验简介弹窗 | 弹窗显示步骤与提示 | 步骤 5/5，提示 2/2，有「开始配置」 | 通过 |
| c-ssh | 步骤 2 | S2 点名的设备存在 | R1 | 都有 | 通过 |
| c-ssh | 步骤 5 | S2 点名的设备存在 | PC1 | 都有 | 通过 |
| vlan-basic | 全部 | S1 说明里的命令能用 | 6 条命令（另有占位 / 未判定 0 条） | 6/6 认得 | 通过 |
| trunk | 全部 | S1 说明里的命令能用 | 3 条命令（另有占位 / 未判定 0 条） | 3/3 认得 | 通过 |
| intervlan | 全部 | S1 说明里的命令能用 | 6 条命令（另有占位 / 未判定 0 条） | 6/6 认得 | 通过 |
| one-arm | 全部 | S1 说明里的命令能用 | 9 条命令（另有占位 / 未判定 0 条） | 9/9 认得 | 通过 |
| static | 全部 | S1 说明里的命令能用 | 2 条命令（另有占位 / 未判定 1 条） | 2/2 认得 | 通过 |
| ospf | 全部 | S1 说明里的命令能用 | 4 条命令（另有占位 / 未判定 2 条） | 4/4 认得 | 通过 |
| ospf-multi | 全部 | S1 说明里的命令能用 | 13 条命令（另有占位 / 未判定 0 条） | 13/13 认得 | 通过 |
| rip | 全部 | S1 说明里的命令能用 | 7 条命令（另有占位 / 未判定 0 条） | 7/7 认得 | 通过 |
| dhcp | 全部 | S1 说明里的命令能用 | 9 条命令（另有占位 / 未判定 0 条） | 9/9 认得 | 通过 |
| dhcp-relay | 全部 | S1 说明里的命令能用 | 9 条命令（另有占位 / 未判定 0 条） | 9/9 认得 | 通过 |
| acl | 全部 | S1 说明里的命令能用 | 8 条命令（另有占位 / 未判定 0 条） | 8/8 认得 | 通过 |
| nat | 全部 | S1 说明里的命令能用 | 8 条命令（另有占位 / 未判定 0 条） | 8/8 认得 | 通过 |
| nat-server | 全部 | S1 说明里的命令能用 | 6 条命令（另有占位 / 未判定 0 条） | 6/6 认得 | 通过 |
| mgmt | 全部 | S1 说明里的命令能用 | 9 条命令（另有占位 / 未判定 0 条） | 9/9 认得 | 通过 |
| ipv6 | 全部 | S1 说明里的命令能用 | 9 条命令（另有占位 / 未判定 0 条） | 9/9 认得 | 通过 |
| srv-dns | 全部 | S1 说明里的命令能用 | 8 条命令（另有占位 / 未判定 0 条） | 8/8 认得 | 通过 |
| fw-policy | 全部 | S1 说明里的命令能用 | 14 条命令（另有占位 / 未判定 0 条） | 14/14 认得 | 通过 |
| vrrp | 全部 | S1 说明里的命令能用 | 12 条命令（另有占位 / 未判定 0 条） | 12/12 认得 | 通过 |
| linux-srv | 全部 | S1 说明里的命令能用 | 17 条命令（另有占位 / 未判定 1 条） | 17/17 认得 | 通过 |
| ipsec | 全部 | S1 说明里的命令能用 | 20 条命令（另有占位 / 未判定 0 条） | 20/20 认得 | 通过 |
| fault-trunk | 全部 | S1 说明里的命令能用 | 4 条命令（另有占位 / 未判定 0 条） | 4/4 认得 | 通过 |
| fault-arp | 全部 | S1 说明里的命令能用 | 6 条命令（另有占位 / 未判定 0 条） | 6/6 认得 | 通过 |
| fault-acl | 全部 | S1 说明里的命令能用 | 4 条命令（另有占位 / 未判定 0 条） | 3/4 认得；不认：提示 2「deny ip」 | 失败 |
| fault-nat | 全部 | S1 说明里的命令能用 | 6 条命令（另有占位 / 未判定 0 条） | 6/6 认得 | 通过 |
| fault-fw | 全部 | S1 说明里的命令能用 | 4 条命令（另有占位 / 未判定 0 条） | 4/4 认得 | 通过 |
| fault-ospf | 全部 | S1 说明里的命令能用 | 5 条命令（另有占位 / 未判定 0 条） | 5/5 认得 | 通过 |

## 说明里的命令（逐条）

| 实验 | 位置 | 命令 | 认得 | 在哪认得 |
|---|---|---|---|---|
| vlan-basic | 步骤 1 | vlan batch 10 20 | 是 | S3700 system-view |
| vlan-basic | 步骤 2 | port link-type access | 是 | S3700 system-view → interface GigabitEthernet0/0/1 |
| vlan-basic | 步骤 2 | port default vlan 10 | 是 | S3700 system-view → interface GigabitEthernet0/0/1 |
| vlan-basic | 提示 2 | ip 192.168.10.1 24 | 是 | PC |
| vlan-basic | 提示 3 | vlan 10 | 是 | S3700 system-view |
| vlan-basic | 提示 3 | quit | 是 | S3700 |
| trunk | 步骤 3 | port link-type trunk | 是 | S3700 system-view → interface GigabitEthernet0/0/1 |
| trunk | 步骤 3 | port trunk allow-pass vlan 10 | 是 | S3700 system-view → interface GigabitEthernet0/0/1 |
| trunk | 提示 2 | display vlan 10 | 是 | S3700 |
| intervlan | 步骤 1 | display vlan | 是 | S5700 |
| intervlan | 步骤 2 | interface Vlanif10 | 是 | S5700 system-view |
| intervlan | 步骤 2 | ip address 192.168.10.1 24 | 是 | S5700 system-view → interface Vlanif10 |
| intervlan | 步骤 3 | interface Vlanif20 | 是 | S5700 system-view |
| intervlan | 步骤 3 | ip address 192.168.20.1 24 | 是 | S5700 system-view → interface Vlanif10 |
| intervlan | 步骤 5 | display ip routing-table | 是 | S5700 |
| one-arm | 步骤 1 | vlan batch 10 20 | 是 | AR6121 system-view |
| one-arm | 步骤 2 | port link-type trunk | 是 | AR6121 system-view → interface Eth-Trunk1 |
| one-arm | 步骤 2 | port trunk allow-pass vlan 10 20 | 是 | AR6121 system-view → interface Eth-Trunk1 |
| one-arm | 步骤 3 | interface GigabitEthernet0/0/0.10 | 是 | AR6121 system-view |
| one-arm | 步骤 3 | dot1q termination vid 10 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1.10 |
| one-arm | 步骤 3 | ip address 192.168.10.254 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| one-arm | 步骤 3 | arp broadcast enable | 是 | AR6121 system-view → interface GigabitEthernet0/0/1.10 |
| one-arm | 步骤 5 | display ip interface brief | 是 | AR6121 |
| one-arm | 提示 1 | dot1q termination vid | 是 | AR6121 system-view → interface GigabitEthernet0/0/1（命令名对；说明里只写了命令名，缺参数） |
| static | 步骤 3 | ip route-static 192.168.2.0 24 10.0.0.2 | 是 | AR6121 system-view |
| static | 步骤 4 | ip route-static 192.168.1.0 24 10.0.0.1 | 是 | AR6121 system-view |
| static | 提示 2 | ip route-static 目标网段 掩码 下一跳地址 | 跳过 | 占位写法，跳过 |
| ospf | 步骤 2 | ospf 1 router-id x.x.x.x | 跳过 | 占位写法，跳过 |
| ospf | 步骤 2 | area 0 | 是 | AR6121 system-view → ospf 1 |
| ospf | 步骤 2 | network 网段 反掩码 | 跳过 | 占位写法，跳过 |
| ospf | 步骤 3 | display ospf peer brief | 是 | AR6121 |
| ospf | 步骤 4 | display ip routing-table | 是 | AR6121 |
| ospf | 提示 4 | quit | 是 | AR6121 |
| ospf-multi | 步骤 1 | ospf 1 | 是 | AR6121 system-view |
| ospf-multi | 步骤 2 | area 1 | 是 | AR6121 system-view → ospf 1 |
| ospf-multi | 步骤 2 | network 192.168.10.0 0.0.0.255 | 是 | AR6121 system-view → ospf 1 → area 0 |
| ospf-multi | 步骤 2 | network 10.1.12.0 0.0.0.255 | 是 | AR6121 system-view → ospf 1 → area 0 |
| ospf-multi | 步骤 3 | area 0 | 是 | AR6121 system-view → ospf 1 |
| ospf-multi | 步骤 4 | network 10.1.23.0 0.0.0.255 | 是 | AR6121 system-view → ospf 1 → area 0 |
| ospf-multi | 步骤 4 | network 192.168.20.0 0.0.0.255 | 是 | AR6121 system-view → ospf 1 → area 0 |
| ospf-multi | 步骤 5 | display ospf peer | 是 | AR6121 |
| ospf-multi | 步骤 6 | display ip routing-table | 是 | AR6121 |
| ospf-multi | 步骤 7 | undo area 0 | 是 | AR6121 system-view → ospf 1 |
| ospf-multi | 步骤 7 | area 2 | 是 | AR6121 system-view → ospf 1 |
| ospf-multi | 提示 4 | area 0.0.0.0 | 是 | AR6121 system-view → ospf 1 |
| ospf-multi | 提示 5 | quit | 是 | AR6121 |
| rip | 步骤 2 | rip 1 | 是 | AR6121 system-view |
| rip | 步骤 2 | version 2 | 是 | AR6121 system-view → rip 1 |
| rip | 步骤 2 | network 192.168.1.0 | 是 | AR6121 system-view → ospf 1 → area 0（命令名对；说明里只写了命令名，缺参数） |
| rip | 步骤 2 | network 10.0.0.0 | 是 | AR6121 system-view → ospf 1 → area 0（命令名对；说明里只写了命令名，缺参数） |
| rip | 步骤 4 | display rip neighbor | 是 | AR6121 |
| rip | 步骤 4 | display ip routing-table | 是 | AR6121 |
| rip | 提示 2 | network 10.0.0.0 0.0.0.255 | 是 | AR6121 system-view → ospf 1 → area 0 |
| dhcp | 步骤 1 | dhcp enable | 是 | AR6121 system-view |
| dhcp | 步骤 2 | ip pool pool1 | 是 | AR6121 system-view |
| dhcp | 步骤 2 | network 192.168.10.0 mask 255.255.255.0 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| dhcp | 步骤 2 | gateway-list 192.168.10.1 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| dhcp | 步骤 2 | dns-list 8.8.8.8 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| dhcp | 步骤 3 | interface GigabitEthernet0/0/0 | 是 | AR6121 system-view |
| dhcp | 步骤 3 | dhcp select global | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| dhcp | 步骤 4 | ipconfig /renew | 是 | PC |
| dhcp | 步骤 5 | display ip pool | 是 | AR6121 |
| dhcp-relay | 步骤 1 | dhcp enable | 是 | AR6121 system-view |
| dhcp-relay | 步骤 1 | interface GigabitEthernet0/0/0 | 是 | AR6121 system-view |
| dhcp-relay | 步骤 1 | ip address 192.168.10.254 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| dhcp-relay | 步骤 2 | dhcp select relay | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| dhcp-relay | 步骤 2 | dhcp relay server-ip 10.0.0.2 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| dhcp-relay | 步骤 3 | ip pool p10 | 是 | AR6121 system-view |
| dhcp-relay | 步骤 3 | network 192.168.10.0 mask 255.255.255.0 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| dhcp-relay | 步骤 3 | gateway-list 192.168.10.254 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| dhcp-relay | 步骤 4 | ip route-static 192.168.10.0 24 10.0.0.1 | 是 | AR6121 system-view |
| acl | 步骤 1 | ping 192.168.20.10 | 是 | S5700 |
| acl | 步骤 1 | ping 192.168.30.10 | 是 | S5700 |
| acl | 步骤 2 | acl number 3000 | 是 | S5700 system-view |
| acl | 步骤 2 | rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255 | 是 | S5700 system-view → acl number 3000 |
| acl | 步骤 3 | rule 10 permit ip | 是 | S5700 system-view → acl number 3000 |
| acl | 步骤 4 | interface Vlanif10 | 是 | S5700 system-view |
| acl | 步骤 4 | traffic-filter inbound acl 3000 | 是 | S5700 system-view → interface GigabitEthernet0/0/1 |
| acl | 步骤 6 | display acl 3000 | 是 | S5700 |
| nat | 步骤 2 | ip route-static 0.0.0.0 0 200.1.1.2 | 是 | AR6121 system-view |
| nat | 步骤 3 | ping 8.8.8.2 | 是 | PC |
| nat | 步骤 4 | acl number 2000 | 是 | AR6121 system-view |
| nat | 步骤 4 | rule 5 permit source 192.168.1.0 0.0.0.255 | 是 | AR6121 system-view → acl number 3000 |
| nat | 步骤 5 | interface GigabitEthernet0/0/1 | 是 | AR6121 system-view |
| nat | 步骤 5 | nat outbound 2000 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| nat | 步骤 6 | display nat session all | 是 | AR6121 |
| nat | 提示 2 | nat address-group | 是 | AR6121 system-view（命令名对；说明里只写了命令名，缺参数） |
| nat-server | 步骤 1 | ping 100.1.1.2 | 是 | PC |
| nat-server | 步骤 2 | interface GigabitEthernet0/0/1 | 是 | AR6121 system-view |
| nat-server | 步骤 2 | nat server global 100.1.1.2 inside 192.168.10.10 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| nat-server | 步骤 3 | nat server protocol tcp global 100.1.1.2 8080 inside 192.168.10.10 80 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| nat-server | 步骤 5 | display nat server | 是 | AR6121 |
| nat-server | 步骤 5 | display nat session all | 是 | AR6121 |
| mgmt | 步骤 1 | telnet server enable | 是 | AR6121（命令名对；说明里只写了命令名，缺参数） |
| mgmt | 步骤 2 | local-user admin password irreversible-cipher Huawei@123 | 是 | AR6121 system-view → aaa |
| mgmt | 步骤 2 | local-user admin privilege level 15 | 是 | AR6121 system-view → aaa |
| mgmt | 步骤 2 | local-user admin service-type telnet | 是 | AR6121 system-view → aaa |
| mgmt | 步骤 3 | user-interface vty 0 4 | 是 | AR6121 system-view |
| mgmt | 步骤 3 | authentication-mode aaa | 是 | AR6121 system-view → user-interface vty 0 4 |
| mgmt | 步骤 4 | telnet 10.0.0.1 | 是 | AR6121 |
| mgmt | 步骤 5 | display ip interface brief | 是 | AR6121 |
| mgmt | 提示 3 | protocol inbound ssh | 是 | AR6121 system-view → user-interface vty 0 4 |
| ipv6 | 步骤 2 | ipv6 address 2001:db8:1::1 64 | 是 | AR6121 system-view |
| ipv6 | 步骤 2 | ipv6 address 2001:db8:12::1 64 | 是 | AR6121 system-view |
| ipv6 | 步骤 3 | ipv6 address 2001:db8:2::1 64 | 是 | AR6121 system-view |
| ipv6 | 步骤 3 | ipv6 address 2001:db8:12::2 64 | 是 | AR6121 system-view |
| ipv6 | 步骤 4 | ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2 | 是 | AR6121 system-view |
| ipv6 | 步骤 5 | ipv6 route-static 2001:db8:1:: 64 2001:db8:12::1 | 是 | AR6121 system-view |
| ipv6 | 步骤 6 | ping ipv6 2001:db8:2::10 | 是 | PC |
| ipv6 | 步骤 6 | display ipv6 neighbors | 是 | AR6121 |
| ipv6 | 提示 2 | ipv6 address | 是 | AR6121 system-view |
| srv-dns | 步骤 1 | http server enable | 是 | Server |
| srv-dns | 步骤 1 | dns server enable | 是 | S3700 system-view |
| srv-dns | 步骤 2 | dns add www.lab.cn 192.168.1.100 | 是 | Server |
| srv-dns | 步骤 3 | dns 192.168.1.100 | 是 | S3700 system-view → dhcp enable → ip pool pool1 |
| srv-dns | 步骤 3 | ping www.lab.cn | 是 | S3700 |
| srv-dns | 步骤 4 | nat server protocol tcp global 200.1.1.1 80 inside 192.168.1.100 80 | 是 | S3700 system-view → interface GigabitEthernet0/0/1 |
| srv-dns | 步骤 5 | http get 200.1.1.1 | 是 | Server |
| srv-dns | 提示 3 | nat outbound | 是 | S3700 system-view → interface GigabitEthernet0/0/1（命令名对；说明里只写了命令名，缺参数） |
| fw-policy | 步骤 1 | interface GigabitEthernet1/0/1 | 是 | USG6000V system-view |
| fw-policy | 步骤 1 | ip address 192.168.1.254 24 | 是 | USG6000V system-view → interface GigabitEthernet0/0/1 |
| fw-policy | 步骤 1 | ip address 10.1.1.254 24 | 是 | USG6000V system-view → interface GigabitEthernet0/0/1 |
| fw-policy | 步骤 2 | firewall zone trust | 是 | USG6000V system-view |
| fw-policy | 步骤 2 | add interface GigabitEthernet1/0/1 | 是 | USG6000V system-view → firewall zone trust |
| fw-policy | 步骤 2 | firewall zone untrust | 是 | USG6000V system-view |
| fw-policy | 步骤 2 | add interface GigabitEthernet1/0/0 | 是 | USG6000V system-view → firewall zone trust |
| fw-policy | 步骤 3 | ping 10.1.1.10 | 是 | PC |
| fw-policy | 步骤 4 | rule name allow-icmp | 是 | USG6000V system-view → security-policy |
| fw-policy | 步骤 4 | source-zone trust | 是 | USG6000V system-view → security-policy → rule name r1 |
| fw-policy | 步骤 4 | destination-zone untrust | 是 | USG6000V system-view → security-policy → rule name r1 |
| fw-policy | 步骤 4 | service icmp | 是 | USG6000V system-view → security-policy → rule name r1 |
| fw-policy | 步骤 4 | action permit | 是 | USG6000V system-view → security-policy → rule name r1 |
| fw-policy | 步骤 5 | display firewall session table | 是 | USG6000V |
| vrrp | 步骤 1 | interface GigabitEthernet0/0/2 | 是 | AR6121 system-view |
| vrrp | 步骤 1 | ip address 192.168.1.1 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| vrrp | 步骤 1 | ip address 10.0.0.1 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| vrrp | 步骤 2 | ip address 192.168.1.2 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| vrrp | 步骤 2 | ip address 10.0.1.2 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| vrrp | 步骤 3 | ip address 10.0.0.3 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| vrrp | 步骤 3 | ip address 10.0.1.3 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| vrrp | 步骤 4 | vrrp vrid 1 virtual-ip 192.168.1.254 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1（命令名对；说明里只写了命令名，缺参数） |
| vrrp | 步骤 4 | vrrp vrid 1 priority 120 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1（命令名对；说明里只写了命令名，缺参数） |
| vrrp | 步骤 6 | ping 10.0.0.3 | 是 | AR6121 |
| vrrp | 步骤 6 | display vrrp brief | 是 | AR6121 |
| vrrp | 提示 5 | vrrp vrid 1 track interface GigabitEthernet0/0/0 reduced 30 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1（命令名对；说明里只写了命令名，缺参数） |
| linux-srv | 步骤 1 | ls /etc | 是 | LINUX |
| linux-srv | 步骤 1 | cd /etc/httpd/conf | 是 | LINUX |
| linux-srv | 步骤 1 | cat httpd.conf | 是 | LINUX |
| linux-srv | 步骤 2 | systemctl start named | 是 | LINUX |
| linux-srv | 步骤 2 | systemctl start httpd | 是 | LINUX |
| linux-srv | 步骤 3 | vi /var/named/lab.cn.zone | 是 | LINUX |
| linux-srv | 步骤 4 | systemctl restart named | 是 | LINUX |
| linux-srv | 步骤 5 | dns 192.168.1.100 | 是 | S3700 system-view → dhcp enable → ip pool pool1 |
| linux-srv | 步骤 5 | ping www.lab.cn | 是 | S3700 |
| linux-srv | 步骤 6 | http get www.lab.cn | 是 | LINUX |
| linux-srv | 步骤 6 | ps aux | 是 | LINUX |
| linux-srv | 步骤 6 | netstat -tunlp | 是 | LINUX |
| linux-srv | 步骤 7 | vi /etc/httpd/conf/httpd.conf | 是 | LINUX |
| linux-srv | 提示 5 | net start w3svc | 是 | Server |
| linux-srv | 提示 5 | dnscmd /recordadd | 是 | Server |
| linux-srv | 提示 5 | ipconfig | 是 | LINUX |
| linux-srv | 提示 5 | os windows | 是 | LINUX |
| linux-srv | 提示 6 | echo ... >> zone文件 | 跳过 | 占位写法，跳过 |
| ipsec | 步骤 1 | ip address 192.168.1.1 24 | 是 | S3700 system-view → interface Vlanif10 |
| ipsec | 步骤 1 | ip address 200.1.1.1 24 | 是 | S3700 system-view → interface Vlanif10 |
| ipsec | 步骤 2 | ip address 192.168.2.1 24 | 是 | S3700 system-view → interface Vlanif10 |
| ipsec | 步骤 2 | ip address 200.1.1.2 24 | 是 | S3700 system-view → interface Vlanif10 |
| ipsec | 步骤 3 | ip route-static 192.168.2.0 24 200.1.1.2 | 是 | S3700 system-view |
| ipsec | 步骤 3 | ip route-static 192.168.1.0 24 200.1.1.1 | 是 | S3700 system-view |
| ipsec | 步骤 4 | acl number 3000 | 是 | S3700 system-view |
| ipsec | 步骤 4 | rule permit ip source 192.168.1.0 0.0.0.255 destination 192.168.2.0 0.0.0.255 | 是 | S3700 system-view → acl number 3000 |
| ipsec | 步骤 5 | ipsec proposal prop1 | 是 | S3700 system-view |
| ipsec | 步骤 5 | esp encryption-algorithm aes-256 | 是 | S3700 system-view → ipsec proposal p1 |
| ipsec | 步骤 5 | ike peer peer1 v2 | 是 | S3700 system-view |
| ipsec | 步骤 5 | pre-shared-key cipher Huawei@123 | 是 | S3700 system-view → ike peer peer1 v2 |
| ipsec | 步骤 5 | remote-address 200.1.1.2 | 是 | S3700 system-view → ike peer peer1 v2 |
| ipsec | 步骤 6 | ipsec policy p1 10 isakmp | 是 | S3700 system-view |
| ipsec | 步骤 6 | security acl 3000 | 是 | S3700 system-view → ipsec policy p1 10 isakmp |
| ipsec | 步骤 6 | ike-peer peer1 | 是 | S3700 system-view → ipsec policy p1 10 isakmp |
| ipsec | 步骤 6 | proposal prop1 | 是 | S3700 system-view → ipsec policy p1 10 isakmp |
| ipsec | 步骤 6 | ipsec policy p1 | 是 | S3700 system-view（命令名对；说明里只写了命令名，缺参数） |
| ipsec | 步骤 8 | ping 192.168.2.10 | 是 | S3700 |
| ipsec | 步骤 8 | display ipsec sa | 是 | S3700 |
| fault-trunk | 步骤 1 | ping 192.168.1.20 | 是 | S3700 |
| fault-trunk | 步骤 2 | display vlan | 是 | S3700 |
| fault-trunk | 步骤 3 | display interface GigabitEthernet0/0/1 | 是 | S3700 |
| fault-trunk | 提示 1 | port trunk allow-pass vlan 20 | 是 | S3700 system-view → interface GigabitEthernet0/0/1 |
| fault-arp | 步骤 1 | ping 192.168.10.254 | 是 | S3700 |
| fault-arp | 步骤 2 | ping 192.168.20.10 | 是 | S3700 |
| fault-arp | 步骤 3 | display ip interface brief | 是 | S3700 |
| fault-arp | 步骤 4 | display current-configuration interface GigabitEthernet0/0/2.10 | 是 | S3700 |
| fault-arp | 提示 1 | dot1q termination vid | 是 | S3700 system-view → interface GigabitEthernet0/0/1（命令名对；说明里只写了命令名，缺参数） |
| fault-arp | 提示 1 | arp broadcast enable | 是 | AR6121 system-view → interface GigabitEthernet0/0/1.10 |
| fault-acl | 步骤 1 | ping 192.168.2.100 | 是 | S3700 |
| fault-acl | 步骤 2 | display acl all | 是 | S3700 |
| fault-acl | 步骤 3 | rule 5 deny ip | 是 | S3700 system-view → acl number 3000 |
| fault-acl | 提示 2 | deny ip | 否 | 实验里用到的设备型号都不认（S3700、AR6121、PC、Server） |
| fault-nat | 步骤 1 | ping 200.1.1.10 | 是 | S3700 |
| fault-nat | 步骤 1 | ping 192.168.10.1 | 是 | S3700 |
| fault-nat | 步骤 2 | display acl all | 是 | S3700 |
| fault-nat | 步骤 3 | display ip interface brief | 是 | S3700 |
| fault-nat | 步骤 4 | display nat session all | 是 | S3700 |
| fault-nat | 提示 2 | nat outbound | 是 | S3700 system-view → interface GigabitEthernet0/0/1（命令名对；说明里只写了命令名，缺参数） |
| fault-fw | 步骤 1 | ping 10.1.1.10 | 是 | PC |
| fault-fw | 步骤 2 | display firewall zone | 是 | USG6000V |
| fault-fw | 步骤 3 | display security-policy rule all | 是 | USG6000V |
| fault-fw | 提示 3 | display firewall session table | 是 | USG6000V |
| fault-ospf | 步骤 1 | ping 192.168.2.10 | 是 | AR6121 |
| fault-ospf | 步骤 2 | display ospf peer | 是 | AR6121 |
| fault-ospf | 步骤 2 | display ospf interface | 是 | AR6121 |
| fault-ospf | 提示 2 | area 0 | 是 | AR6121 system-view → ospf 1 |
| fault-ospf | 提示 2 | area 1 | 是 | AR6121 system-view → ospf 1 |
