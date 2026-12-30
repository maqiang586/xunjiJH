# HANDOFF · NEX_ASAPORTS ASA 端口名清单（2026-12-30 第 3 批）· 小哈

- 基线：main **82c68a8**；集成页 = 82c68a8 + 小哈 UI 八项合装。两页结果相同（端口 8，上下文 12，出现 124 次，条目 111，不一致 33，对账全对）。
- 建议分支：`xiaha/asaports-20261230`。只新增 `nex_asaports/`，没有改名或统一任何端口名，没改引擎、UI、hark_cisco.js、实验或既有报告（2026-12-29 的 HANDOFF-devpanel.md 原样未动，勘误写在本文件）。

## 先核对：已有覆盖
| 已有 | 内容 |
|---|---|
| hark_cisco.js（引擎，82c68a8） | ASA5506 模板内部名 GigabitEthernet1/0/1–8；`cName()` 把 ASA 的 1/0/N 显示成 1/N；`normIf()` 对 ASA 同时接受两段式 1/N 和三段式 1/0/N 输入（两段式只对 ASA 放行） |
| nb_devpanel（2026-12-29） | ASA5506 失败 5 项：P2b、P8、D8、D10、D11，当时归因「端口名不一致」，说统一后可消掉 5 项 |
| nb_labsteps / nb_labverify | 实验 c-asa 的步骤与成品配置核对过命令能用、结果对，没有按端口名逐处清点 |

## 本批新增
按端口号把 12 类上下文里的每处写法列出来（124 次出现 → 111 条「端口 × 上下文 × 写法」），给出提案规范名与映射表，标出不一致，逐项复核那 5 项。

## 实测清单（集成页与基线相同）
| 上下文 | 出现 | 三段式 1/0/N | 两段式 1/N |
|---|---|---|---|
| 引擎模板（内部名） | 8 | 8 | 0 |
| 模板说明 desc | 2 | 0 | 2（字面 1/1 与 1/8） |
| 画布真机面板（标签 GE1/0/N + title） | 16 | 16 | 0 |
| 查看 / 编辑设备面板 | 8 | 8 | 0 |
| CLI show interface | 8 | 0 | 8 |
| CLI show running-config | 8 | 0 | 8 |
| CLI show nameif | 3 | 0 | 3 |
| CLI 输入（三种写法 × 8 口，全部被接受） | 24 | 8 | 16 |
| 导出文本（@cable 3 行三段式；ASA 设备段 interface 8 行两段式） | 11 | 3 | 8 |
| 导入（@cable 三段式 3 次；改两段式 3 次） | 6 | 3 | 3 |
| 实验 c-asa（步骤 Gi1/1–3、成品配置 g1/1–3、拓扑连线 1/0/1–3） | 9 | 3 | 6 |
| 仓库源码 / 测试（两段式：labs_cisco.js 6、test/cmd_ext.js 3、test/cmd_gap.js 3、cmdlib_cisco.js 2、hark_cisco.js 2、nex_cli 副本 2、r8_selfcheck 2、r9_reboot 1） | 21 | 0 | 21 |
| **合计** | **124** | **49** | **75** |

用户可见上下文里两段式 1/N 出现 54 次，三段式 1/0/N 41 次（合计行的 49 / 75 另含不可见的引擎模板 8 次三段式与源码 21 次两段式） → **提案规范名 GigabitEthernet1/N**（与说明、CLI、配置、实验文字、测试一致），引擎内部名 1/0/N 保留作内部 id。

nameif 关联（实际存在的只有实验 c-asa）：1 = outside（安全级别 0，接 NET）、2 = inside（100，接 PC1）、3 = dmz（50，接 WEB）。实验步骤、成品配置、show nameif、拓扑连线四处一致。端口 4–8 没有 nameif（没见到的不补）。

## 映射表（提案，只记录，未改任何代码 / 数据）
| 端口 | 提案规范名 | 引擎内部名 | CLI 显示 | CLI 缩写 | 画布标签 |
|---|---|---|---|---|---|
| 1–8 | GigabitEthernet1/N | GigabitEthernet1/0/N | GigabitEthernet1/N | Gi1/N | GE1/0/N |

## 不一致项：33（= 每个端口 × 上下文的违规格，对账一致）
- 画布真机面板显示三段式：8（端口 1–8）
- 查看 / 编辑设备面板显示三段式：8
- CLI 输入也接受三段式（宽松）：8
- 导出 @cable 写三段式：3（端口 1–3，c-asa 拓扑只连了这 3 个）
- 导入只认三段式 @cable：3 —— **改成两段式（与 CLI / 配置同名）导入，3 条连线一条也还原不了**，警告「ASA GigabitEthernet1/2：端口不存在」
- 实验 c-asa 拓扑连线（引擎名，经画布显示）：3

## 复核「统一后可消掉 5 项」（勘误）
| 项 | 牵涉 | 复核结论 |
|---|---|---|
| P2b 说明里点名的端口名存在 | 说明 ↔ 引擎 | 显示不一致：说明 1/1–1/8，画布 / 面板 1/0/N。不是功能错误 |
| P8 命令行接口列表 = 引擎端口 | CLI show interface ↔ 引擎 | **核对脚本的问题**：CLI 按 cName() 有意显示 1/1…1/8，8 口一个不缺；脚本按内部名找所以 0/8 |
| D8 新设备端口开关：面板 = 命令行 | 面板 ↔ CLI | **无行为问题**：按端口号对齐后 8 口全部一致（面板「关」、CLI administratively down）；脚本按内部名找不到行 |
| D10 面板改描述 → 配置 description | 面板 ↔ running-config | **无行为问题**：描述写进了 interface GigabitEthernet1/4 段 |
| D11 面板关端口 → 配置 shutdown | 面板 ↔ running-config | **无行为问题**：shutdown 写进了 interface GigabitEthernet1/5 段 |

结论：5 项都源于同一件事 —— 引擎内部名 1/0/N 直接出现在画布、面板、导出 @cable 上，而 CLI / 配置 / 说明 / 实验文字用 1/N。其中 P8、D8、D10、D11 四项是 2026-12-29 核对脚本按内部名比对造成的，产品行为本身是对的；真正的用户可见问题是「两套名字」（P2b）以及本批新发现的「导入不认两段式 @cable」。昨天说「统一后可消掉 5 项」不准确：统一显示名能消掉 P2b；其余 4 项改核对脚本按显示名比对即可消掉，不需要改产品。

## 文件清单
| 文件 | 内容 |
|---|---|
| asaports_inventory.js | 清单脚本 |
| selftest/selftest.js、selftest/selftest_result.md | 自测及实际结果 |
| out/asaports_report_integrated.md/.json、out/asaports_report_base.md/.json | 本次实测报告（清单、映射、不一致、复核、对账） |
| INTERFACE-asaports.md、HANDOFF-asaports.md | 接口说明与本文件 |

## 自测
**16/16 通过**：parsePort 3 项；analyze 合成数据 2 项（规范形式、不一致计数、对账、内部名不计）；实测 9 项（退出码、只列 1–8、对账全对、11 类上下文齐、画布 / 面板三段式与 CLI 两段式、nameif 三处一致、5 项都有结论、与昨天失败项一一对应、映射表字段齐）；页面不存在退出码 2；页面与仓库 hark_cisco.js 只读。

## 已知限制 / 未决
- 只看 ASA5506 一种型号；只有实验 c-asa 用到 ASA，nameif 只覆盖端口 1–3。
- 源码只统计两段式写法；三段式 1/0/N 与 C9300 混用，无法归到 ASA，没计。
- 未决给主人 / H：要不要统一显示名（画布、面板、导出 @cable 改显示 1/N，或反过来）；导入要不要接受两段式 @cable；CLI 是否继续接受 1/0/N 输入；nb_devpanel 的 P8 / D8 / D10 / D11 是否改脚本按显示名比对（本批未改）。

## 后续集成步骤（给 H）
1. 推分支（纯新增）。
2. 回归：`node nex_asaports/selftest/selftest.js dist/网络设备模拟器.html . nex_devpanel/out/devpanel_report_integrated.json`。
