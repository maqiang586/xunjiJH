# HANDOFF · NEX_LABSTEPS 实验步骤说明核对（第二批）· 小哈 2026-12-29

- 基线：main **82c68a8**；集成页 = 82c68a8 + 小哈 UI 八项合装。两者结果相同（277 项，通过 275，失败 2）。
- 建议分支：`xiaha/labsteps-verify-20261229`。只新增 `nex_labsteps/`，没改实验说明、UI、引擎或任何现有文件。

## 文件清单
| 文件 | 内容 |
|---|---|
| labsteps_verify.js | 核对脚本 |
| selftest/selftest.js、selftest/selftest_result.md | 自测及实际结果 |
| out/labsteps_report_integrated.md/.json、out/labsteps_report_base.md/.json | 本次实际报告 |
| INTERFACE-labsteps.md、HANDOFF-labsteps.md | 接口说明与本文件 |

## 覆盖
- 实验 **32** 个，全部核对；步骤 **167** 条、提示 **120** 条（每个实验至少 4 步、2 条提示，都有简介）。
- 说明里的命令 **212** 条：执行核对 208 条，认得 207 条（其中 12 条只写了命令名、缺参数，注明）；跳过 4 条占位写法（`ospf 1 router-id x.x.x.x`、`network 网段 反掩码`、`ip route-static 目标网段 掩码 下一跳地址`、`echo ... >> zone文件`）。
- 各项：S2 点名设备 111/111、S4 ping 目标 31/31、S5 顺序 19/19（其中 7 处是排错实验或初始已配好，先查看合理）、S3 互联 3/3、S7 界面文字 1/1、S6 数量 21/22、S8 / S8b 各 32/32。
- 未核对及原因：说明里描述的预期现象（如「Master 失效后 Backup 接管」）属于结果，上一轮 labverify 已核对；提示符写法（如 `[R1-ospf-1]`）只计不执行（第三批帮助核对已覆盖视图树）；纯文字指示（「观察」「对比路径」）无法自动判定。

## 实际结果：277 项，通过 275，失败 2（只记录未修）
| 实验 | 位置 | 问题 |
|---|---|---|
| vrrp | 简介 | 写「两台路由器共用一个虚拟网关」，拓扑里有 3 台路由器（多出的一台推测是上游 / 外网路由器）。建议简介改成「两台网关路由器 + 一台上游路由器」，避免学生以为多了设备 |
| fault-acl | 提示 2 | 写了 `<code>deny ip</code>`，单独敲在任何视图都不认（它是 `rule 5 deny ip …` 的一部分）。建议写全 `rule 5 deny ip source … 0` |

## 建议更正（按优先级，本批未改）
1. **P2** vrrp 简介设备数量写清楚（上条）。
2. **P3** fault-acl 提示 2 把 `deny ip` 写成完整 rule 命令。
3. **P3** 12 处提示只写命令名（如 `nat outbound`、`dot1q termination vid`、`nat address-group`），能认但敲了报 Incomplete；建议给出一个完整示例。
4. **P4** 4 处占位写法建议统一样式（如 `<目标网段>`），便于区分「照抄」与「替换」。

## 自测
**13/13 通过**（codesOf、strip、占位判断、全量运行、实验全覆盖、每个实验有 S8 / S8b、检查类齐全、逐行字段、汇总一致、命令表状态合法、--only、页面不存在退出码 2、只读）。

## 已知限制
- 命令「认得」只判语法，用新建的同型号设备试，不带实验现场状态。
- S6 / S7 靠文字规则，写法特殊的会漏判。

## 后续集成步骤（给 H）
1. 推分支（纯新增）。
2. 改实验说明后跑：`node nex_labsteps/labsteps_verify.js dist/网络设备模拟器.html`，或 `--only <id>` 只跑改过的实验。
