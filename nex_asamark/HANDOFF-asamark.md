# HANDOFF · NEX_ASAMARK 配置保存 / 版本标记清单（2026-12-30 第 1 批）· 小哈

- 基线：main **82c68a8**；集成页 = 82c68a8 + 小哈 UI 八项合装。实测两者结果一致。
- 建议分支：`xiaha/asamark-20261230`。只新增 `nex_asamark/`，没改引擎、UI、cfg_check.js / cfg_io.js / hark_cisco.js 或任何现有文件。

## 先核对：已有覆盖 vs 本批新增
| 内容 | 已有（谁做的） | 本批新增 |
|---|---|---|
| 判 ASA | cfg_check.js（R8 自检）：首行 `: Saved` 或有 `ASA Version` 行 | 按全部 6 种 ASA 标记判；ASA 与 IOS 强标记混在一份时报 FAMILY_CONFLICT |
| 首尾行 | cfg_check.js：ASA 首行 `: Saved`、末行 `: end`；IOS 首行 `Building configuration`、末行 `end` | 同样的首尾规则（POSITION）＋标记之间的先后（ORDER） |
| 版本行 | 只用来判家族，不取值、不查缺失 / 重复 / 冲突 | 取规范化版本号与拆分；missing / malformed / conflict 明确标注，不推断 |
| Cryptochecksum | cfg_io.js 导入时跳过；不检查 | 规范化（write memory 带空格分组 = running-config 不分组）、查缺失 / 重复 / 冲突 / 位数不对 |
| Serial / Hardware 行 | 不检查（cfg_io.js 导入跳过所有 `: ` 行） | 登记原文；序列号写着「模拟」时报 SIMULATED |
| IOS version / boot 标记 | hark_cisco.js 生成；rollback_check.js 当作噪声；upgrade_judge.js 给出 `boot system` 写法 | 登记、查缺失 / 冲突、boot 标记成对、boot 行是否在块内 |
| PIX / FWSM / asdm image / : Written | 既有上下文**没有出现** | 只原样登记为 unrecognized，值 unknown，不解析 |

对照表（20 个样例，R8 自检「结构」规则 vs 本批）在 `out/asamark_report_*.md` 末尾：R8 判为 ASA / IOS 的 18 个样例里，有 10 个 R8 没有任何结构类提示（缺版本 A3、版本重复 A5、版本冲突 A6、两个校验和 A7、版本号写成 9.16.4 A9、未识别标记 A13、家族冲突 A14、boot 不成对 I2、boot system 在块外 I3、IOS 版本冲突 I4），本批都能报出；另 2 个（只有配置行 A2、只有 boot 行 I5）R8 判成华为 VRP 并报「缺 sysname」等，本批判 unknown、不猜家族。

## 文件清单
| 文件 | 内容 |
|---|---|
| asamark.js | 标记清单库（NEX_ASAMARK） |
| live_inventory.js | 实测清单 + 与 R8 自检的对照 |
| fixtures/cases.js | 20 个样例（ASA 14、IOS 6） |
| selftest/selftest.js、selftest/selftest_result.md | 自测及实际结果 |
| out/asamark_report_integrated.md/.json、out/asamark_report_base.md/.json | 本次实测报告 |
| INTERFACE-asamark.md、HANDOFF-asamark.md | 接口说明与本文件 |

## 实测发现（只记录未修）
| # | 现象 | 说明 |
|---|---|---|
| 1 | 命令行里 show running-config 的输出，`: end`（ASA）/ `end`（IOS）后面还多一行教学备注「# 备注：查看当前运行的配置（华为 display current-configuration）」 | 从终端整段复制粘贴时，末行不再是 `: end` / `end`，R8 自检也会报「最后一行应为 : end」；导出文件里没有这一行（导出的 4 台均正常） |
| 2 | ASA 的 Cryptochecksum 是写死的固定值 `3f1c9a2b7d04e5c19a6b2f8011d3c7e4`，改名并 write memory 后不变 | hark_cisco.js 第 531、1661 行写死；write memory 回显与 running-config 两处一致（规范化后相同） |
| 3 | ASA 序列号是 `JAD2147ABCD（模拟）` | 已标 SIMULATED（info），不判对错 |
| 4 | ASA 只有一个版本 9.16(4)，IOS 只有 17.9（ISR4331、C9300 相同） | 只读取，不评价是否合理 |
| 5 | write memory 回显只有 `Building configuration...` + Cryptochecksum，按配置看会缺 saved / version / end | 这是回显不是配置，记录；调用方对回显只看 checksum |
| 6 | 华为 AR6121 的 display current-configuration 没有这些标记 | 判 unknown，不误判成 ASA / IOS（华为版本标记不在本批范围） |

## 自测
**38/38 通过**：20 个样例各 1 项（齐全、无标记、缺版本、缺 saved 与 checksum、同值重复、版本冲突、校验和冲突、三种畸形、版本号写成 9.16.4、顺序与位置、: end 后有内容、write memory 回显、上下文未出现的 4 种标记、家族冲突、IOS 齐全、boot 不成对、boot system 在块外、IOS 版本冲突、只有 boot 行、Last change / NVRAM 行）；通用 10 项（字段齐全且顺序连续、ASA 6 种标记按序、版本拆分、带后缀版本号、不推断、空输入、只读、多设备拆分、校验和规范化、来源齐全）；实测 8 项（退出码、ASA 版本 9.16(4)、校验和一致、ISR4331 判 IOS、华为判 unknown、对照覆盖全部样例、页面不存在退出码 2、页面只读）。

## 已知限制 / 未决
- 只覆盖既有上下文出现过的 ASA / IOS 写法；PIX、FWSM、asdm image、: Written 的真实格式未在仓库出现，标 unknown，需主人或 H 给出依据后再加。
- 华为 / 华三的版本、保存标记不在本批。
- 时间格式（Last configuration change、NVRAM）原样保留，不解析。
- 未决给主人 / H：第 1 条（终端输出尾部的教学备注）是否要在「复制配置」时去掉；第 2 条固定校验和是否保持。

## 后续集成步骤（给 H）
1. 推分支（纯新增）。
2. 如要在 R8 自检里用：`NEX_ASAMARK.inspect(blockText).issues` 可直接并入 cfg_check 的问题列表（本批没改 cfg_check.js）。
3. 回归：`node nex_asamark/selftest/selftest.js dist/网络设备模拟器.html`。
