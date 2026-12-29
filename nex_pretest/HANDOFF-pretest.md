# HANDOFF · NEX_PRETEST 集成前对照测试（第一批）· 小哈 2026-12-29

- 基线：main **82c68a8**。集成页：82c68a8 + 小哈 UI 八项（含 PR6 四处改，即 PR #6 内容）合装构建。
- 建议分支：`xiaha/pretest-compare-20261229`（由 H 推）。
- 改动：**只新增** `nex_pretest/`；引擎、UI、shell.html、现有文件都没改；不需要 @mod 拼进页面（是外部测试工具）。

## 文件清单
| 文件 | 内容 |
|---|---|
| run_all.sh | 一键运行 |
| crc/crc_compare.js | crc 对照 18 项（CRC-00…17） |
| ipsec/ipsec_evidence.js | IPsec 现状取证 7 种情形 |
| ipsec/PROPOSAL-ipsec.md | IPsec PSK / 提议一致性判定提议 |
| ui/ui_compare.py | 启动页 / 诊断 / 顶栏对照 25 项 + 页面无报错 |
| lib/report.js、lib/merge.py | 报告格式与汇总 |
| selftest/selftest.py、selftest/selftest_result.md | 自测及其实际结果 |
| out/*.md、out/*.json、out/SUMMARY.md | 本次在集成页与基线页上的实际运行报告 |
| INTERFACE-pretest.md、HANDOFF-pretest.md | 本文件与接口说明 |

## 实际运行结果（2026-12-29，集成页 + 基线页）
- **crc**：18 项，通过 13，失败 5，全部为已知差异，新失败 0；重复 2 次一致；基线页逐项相同（集成没有改变 crc 行为）。
  - 引擎侧全部符合 R19 约定：crc 不断链、接口 UP、ping 通、OSPF Full、选路不变、端到端通、连线不标红、恢复后回基准、对照组 cut 断链标红。
  - CRC-09 / 10 / 11（已知差异）：诊断包 NEX_DIAG 的 cableFault 没排除 crc，排错与数据包动画判 LINK_FAULT 不可达，与引擎 ping 通矛盾（主体待办第 6 项）。
  - CRC-15 / 16（本批新发现，基线同样存在，登记为已知差异，根因推断/未验证）：线缆 cut 并推进 60 s 后，PC 直接 ping 仍走断链前的路由；只有在 R1 上执行 display ospf peer（触发 KillNbr 邻居老化）后才收敛（CRC-17 通过佐证）。推进时钟、display ip routing-table、路由器自身 ping 都不触发。
- **IPsec 取证**：7 种情形，引擎与真实设备一致 1（基准），不一致 6：PSK 不同、ESP 加密 / 认证算法不同、IKE 版本不同、对端 remote-address 写错、对端没配 PSK，引擎都照样通且建 SA；诊断包对这 6 种都判不可达（PSK_MISMATCH 等）。据此写了 PROPOSAL-ipsec.md，**未改引擎或 UI**。
- **启动页 / 诊断 / 顶栏**：26 项（含页面无报错），通过 25，失败 1（新失败）；重复 2 次一致。
  - UI-08（本批新发现）：首次启动后取消「启动时显示开始页」再刷新（保留自动存档的真实路径），开始页不弹，但拓扑图库与设备库**没有隐藏**。原因：刷新后恢复的是自动存档画布，NE.UI.currentLab 为空，lib_hide 规则判为「非样例」。此前 startlib_test 刷新前清空了 localStorage，没覆盖这条路径；UI-08B（清空存储后启动）通过佐证。按要求**只记录不改**；修法待定（主体在自动存档里带上 currentLab，或 lib_hide 改判画布内容）。
  - 与基线差异：开始页、顶栏诊断 / 设置、工具条去重、左栏保存、立体图入口等在基线页都不存在，表中标「新增 / 改变的行为（此前交付的 UI 项，预期内）」；无「基线满足、集成不满足」的回归。
- **自测**：26/26 通过（详见 selftest/selftest_result.md）。

## 已知限制
- UI 对照在无头 Chromium + file:// 下运行；刷新偶发整批丢 localStorage（82c68a8 也复现），UI-08 用探针键识别并重试一次。真实桌面浏览器 / Windows 软件未验证。
- 「真实设备上的表现」一列（IPsec）为推断，依据实验 tips 与通用协议行为，未上真机。
- crc 用例只覆盖华为 AR6121 三角拓扑；交换机、思科 / 华三设备上的 crc 未覆盖。
- UI 对照的预期以 1440×900 与 700×800 两种窗口为准。

## 后续集成步骤（给 H）
1. 推分支 `xiaha/pretest-compare-20261229`（纯新增目录）。
2. 合入 PR #5、#6 后 `python3 build.py`，再 `bash nex_pretest/run_all.sh dist/网络设备模拟器.html <82c68a8 构建>`；以 SUMMARY.md 的「新失败」为准。
3. 修掉 CRC-09/10/11 或 UI-08 后，把 `KNOWN` / `CAUSE` 里对应条目删掉，让它们回到普通用例。
4. IPsec：请先定 PROPOSAL-ipsec.md 第 5 节待确认项；落地后把 ipsec_evidence 的情形改成断言并入本模块。
