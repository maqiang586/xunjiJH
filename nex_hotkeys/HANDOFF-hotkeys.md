# HANDOFF · NEX_HOTKEYS 键盘快捷键核对（第三批）· 小哈 2026-12-29

- 基线：main **82c68a8**（75 项：通过 62、失败 12、未核对 1）；集成页 = 82c68a8 + 小哈 UI 八项合装（75 项：通过 65、失败 9、未核对 1）。差别都在 **Ctrl+S**：保存拓扑的 Ctrl+S 是 UI 合装里 NEX_TOPBTN 加的，基线没有，所以基线按了不保存、浏览器默认的保存网页也没拦。
- 建议分支：`xiaha/hotkeys-verify-20261229`。只新增 `nex_hotkeys/`，没改快捷键、帮助、UI、引擎或任何现有文件。

## 文件清单
| 文件 | 内容 |
|---|---|
| hotkeys_verify.js | 核对脚本 |
| fixtures/implemented.js | 实现清单 + 动态测试（26 个快捷键 + 1 条宣称核对） |
| selftest/selftest.js、selftest/selftest_result.md | 自测及实际结果 |
| out/hotkeys_report_integrated.md/.json、out/hotkeys_report_base.md/.json | 本次实际报告 |
| INTERFACE-hotkeys.md、HANDOFF-hotkeys.md | 接口说明与本文件 |

## 覆盖（集成页）
- **宣称**的按键 17 种：Ctrl+`、Ctrl+Z、Ctrl+Y、Ctrl+S、Enter、Delete、Esc、Tab、↑、↓、按住 Shift 拖、Alt+Shift+L/C/R/T/M/B。
- **实现**的快捷键 26 个（源码里 14 个 keydown 监听 + 5 个 onkeydown 全部收录，没有遗漏）：画布 Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z / Ctrl+A / Esc / Delete / Backspace / 多选 Delete（带确认）/ Alt+Shift+L C R T M B H V / Ctrl+S / Ctrl+`；命令行 Enter / ↑ / ↓ / Tab / 空输入框 ?；备注编辑 Ctrl+Enter / Esc；实验搜索框 Enter；确认框 Enter / Esc（在多选删除用例里核对）。
- **动态核对** 26 个全部跑过，38 个「快捷键 × 上下文」组合全部符合预期（含 10 个「不该生效」组合：命令行 / 文本框里 Ctrl+Z、Ctrl+A、Delete、Backspace 都不误触发）。
- 未核对：按住 Shift 拖动框选（指针操作）；窄屏 / 触摸设备；真实浏览器与操作系统层面的按键截获（Alt+Shift 切输入法只能按规则登记）；立体图、诊断浮层、服务器系统菜单、分区框改名里的 Esc / Enter（代码已收录，未单独动态核对）。

## 实际结果（集成页）：75 项，通过 65，失败 9，未核对 1（只记录未修）
| 类别 | 按键 | 问题 |
|---|---|---|
| 宣称未实现 | Ctrl+Z（命令行） | 进系统视图时提示「按 Ctrl+Z 或输入 return 回用户视图」，但命令行输入框不处理 Ctrl+Z（提示符仍 [R1]）。真机 VRP 确有此键 |
| 没写进文档 | Ctrl+Shift+Z | 重做的另一组合，只写了 Ctrl+Y |
| 没写进文档 | Ctrl+A | 画布全选，没有任何说明 |
| 没写进文档 | Backspace | 与 Delete 同效，没说明 |
| 没写进文档 | Alt+Shift+H / V | 等间距；对齐工具条只写了 L C R T M B |
| 没写进文档 | 命令行空输入框按 ? | 直接列出命令，帮助只说「输入 ?」 |
| 冲突 | Alt+Shift+字母 | Windows 默认 Alt+Shift 切换输入法 / 键盘布局，中文用户按下可能先切输入法；未处理 |
| 冲突 | Tab（命令行） | 被补全占用，键盘用户无法用 Tab 离开命令行输入框；未处理 |

记录（不计失败，请 H 判断）：
- **一次 Esc 做多件事**：弹窗开着又有画布选择时，按一次 Esc 同时关弹窗、清掉选择（9 处 Esc 监听各管各的）；选中的连线不受影响。
- **命令行输入框里按 Ctrl+S 也会保存拓扑**（只排除了 textarea），且有效拦下浏览器的「保存网页」。
- 载入实验后焦点默认停在命令行输入框，此时 Delete / Esc 不作用于画布，要先点一下画布（真实浏览器里点画布就会移开焦点）。

## 建议（按优先级，本批未改）
1. **P1** 命令行补 Ctrl+Z 回用户视图，或把系统视图那句提示里的「按 Ctrl+Z」删掉。
2. **P2** 对齐快捷键换成不与输入法切换冲突的组合（如 Ctrl+Alt+字母），或至少在说明里提醒。
3. **P2** 帮助的「小技巧」里补：Ctrl+A 全选、Ctrl+Y / Ctrl+Shift+Z 重做、Backspace 删除、Alt+Shift+H / V 等间距、Ctrl+S 保存（集成后）。
4. **P3** 命令行里 Tab 被占用：可用 Esc 后 Tab 离开，或在帮助里写明。

## 自测
**12/12 通过**（canon、KEYRE 抓取、KEYRE 不误抓英文单词、实现清单格式、全量运行、每个上下文都跑过、不该生效的上下文都跑过、四部分齐全、参照物通过、汇总一致、页面不存在退出码 2、只读）。

## 已知限制
- 宣称清单靠文字规则，写法特殊的按键会漏抓；「Enter」「Delete」在行文里出现也算宣称。
- 冲突只按登记的规则判，不检测真实操作系统。

## 后续集成步骤（给 H）
1. 推分支（纯新增）。
2. 改快捷键或帮助后跑：`node nex_hotkeys/hotkeys_verify.js dist/网络设备模拟器.html`；新增快捷键时在 fixtures/implemented.js 加一条（报告的「源码里有、清单没收」会提醒）。
