# INTERFACE · NEX_HOTKEYS 键盘快捷键核对（第三批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_hotkeys/hotkeys_verify.js <网络设备模拟器.html> [--out 目录] [--name 名]` | 宣称清单 + 实现清单 + 动态核对 + 冲突，写 md / json；退出码 0 = 跑完，2 = 运行出错 |
| `nex_hotkeys/fixtures/implemented.js` | 人工整理的实现清单（来自页面源码里全部 keydown 监听），每条带动作、上下文、不该生效的上下文、冲突说明和动态测试 |
| `node nex_hotkeys/selftest/selftest.js <网络设备模拟器.html>` | 自测本模块 |

## 做法
1. **宣称**：扫描页面源码里带中文的字符串（按钮 title、帮助、提示语、toast），加上运行时「使用帮助」、顶栏「?」面板、所有 title、对齐工具条的文字，抓按键写法（Ctrl / ⌘ / Alt / Shift 组合、Esc、Tab、Enter / 回车、Delete、Backspace / 退格、↑ ↓、按住 Shift），统一成 `ctrl+z`、`esc` 这类写法。
2. **实现**：静态扫描所有 keydown 监听里判断的按键，与 implemented.js 对照（报告里列出「源码里有、清单没收」的按键，本次为空）。
3. **动态核对**：每个快捷键、每个上下文都新开一个内存页面，按一次键看效果。上下文：画布（焦点在 body）、命令行输入框 #cmd、弹窗打开时、普通文本框（设备面板备注框）、备注编辑框、实验搜索框；另在「不该生效」的上下文里按，看会不会误触发。
4. **文档**：实现了却没有任何地方写的快捷键 / 写了却没实现的。指针操作修饰键（按住 Shift 拖）记为未核对，不计入通过或失败。
5. **冲突**：清单里登记的浏览器 / 系统 / 文字编辑键重叠（已处理的写明处理方式），以及同一按键在同一上下文里有几处处理。

## 输出
`<名>.json`：`summary{claimed, implemented, staticKeys, checks, pass, fail, skipped, dynamicChecked}`、`byPart`、`claims[{key, count, srcs, examples}]`、`staticKeys`、`staticOnly`、`rows[{part, key, claimed, context, expect, actual, pass(true/false/null), note}]`。

## 依赖
Node ≥ 18 + jsdom。
