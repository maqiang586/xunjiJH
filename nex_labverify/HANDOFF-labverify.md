# HANDOFF · NEX_LABVERIFY 实验预期答案核对（第一批）· 小哈 2026-12-29

- 基线：main **82c68a8**；集成页 = 82c68a8 + 小哈 UI 八项合装。两者结果逐项相同。
- 建议分支：`xiaha/lab-answer-verify-20261229`（由 H 推）。只新增 `nex_labverify/`，没改引擎、UI、方案库或任何现有文件。

## 文件清单
| 文件 | 内容 |
|---|---|
| lab_verify.js | 核对脚本 |
| expect.js | 32 个实验的预期表 |
| selftest/selftest.js、selftest/selftest_result.md | 自测及实际结果 |
| out/lab_report_integrated.md/.json、out/lab_report_base.md/.json | 本次在集成页与基线页上的实际报告 |
| INTERFACE-labverify.md、HANDOFF-labverify.md | 接口说明与本文件 |

## 覆盖
- 实验共 **32** 个（华为 26、思科 6），核对 **31** 个；没核对 1 个：linux-srv（方案库没有成品配置，目标需要 vi 编辑区域文件）。
- 检查 **109** 条 = 31 条「套用成品配置无报错」+ 78 条目标验证（套用前 18、套用后 60）。
- 未核对的目标（写在 expect.js skip 与报告覆盖率表）：观察 / 思考题 4 条（vlan-basic 改 VLAN 再 ping、ospf-multi 区域 2 反例、fw-policy 改 deny、vrrp shutdown 接管）、mgmt 登录后在 R1 上执行命令（界面终端切标签，脚本内无法跟随）、ipv6 的 display ipv6 neighbors 内容。fault-acl 修复后的预期取自实验说明（goals 没写）。

## 实际结果（集成页，2026-12-29）
**109 条：通过 105，失败 4；全部通过的实验 27 个；重复 2 次一致；31 个成品配置全部无报错。**

| 实验 | 检查 | 预期 | 实际 | 可能原因（推断/未验证，只记录未修） |
|---|---|---|---|---|
| dhcp-relay | PC1 ipconfig（成品配置已含 PC1 dhcp） | 拿到 192.168.10.x、网关 192.168.10.254 | 未配置地址；PC1 dhcp 回「没有找到可用的 DHCP 服务器」 | 中继没在路由器物理三层口（R1 GE0/0/0 dhcp select relay）生效，或请求没转到 R2 地址池 |
| ipv6 | PC1 ping ipv6 2001:db8:2::10 | 通 | 不通：「R1 上没有到达 2001:db8:2::10 的 IPv6 路由」 | 成品配置执行了 ipv6 route-static 无报错，但 R1 路由表只有两条直连；推断下一跳 2001:db8:12::2 未解析而没装表 |
| fw-policy | FW1 display firewall session table | 看到 PC1→10.1.1.10 的会话 | Current Total Sessions : 0（ping 已通） | ICMP 放行没记会话，或显示读的不是转发写的会话表 |
| c-nat-dhcp | EDGE show ip nat translations | 有 203.0.113.x 转换 | Total number of translations: 0（ping 已通） | 思科 NAT 转发写的会话没进 show 读取的表 |

过程中修正的预期表错误（不是引擎问题）：fault-acl 起初推断「修复后 PC1 能访问」，按实验说明「本来只想禁止一台 PC」改为修复后 PC1 仍拒、PC2 恢复；mgmt 的登录判定改为密码后出现 `<R1>`。

## 自测
**15/15 通过**（预期表格式、实验一一对应、逐行字段齐全、失败行都有原因、排错实验都有「套用前不通」、重复一致、汇总一致、不存在的实验 id、页面文件不存在、把预期改反必须判失败、只读）。

## 已知限制
- jsdom 内存运行，命令经 `NE.execute`，不经界面终端；界面交互（PC 桌面、终端切标签）不在范围。
- 「推进 60 s + display ospf peer」是为了收敛；若引擎修了 CRC-15 的收敛触发，可以去掉这一步再跑一次对比。
- 预期来自实验 goals / desc 原文，不是真机实测。

## 后续集成步骤（给 H）
1. 推分支（纯新增）。
2. 集成前：`node nex_labverify/lab_verify.js dist/网络设备模拟器.html --repeat 2`，以「失败」数为准（当前基线 4）。
3. 4 项不一致请 H 判断归属（引擎还是方案库）；修好后对应行会自动转为通过，无需改脚本。
