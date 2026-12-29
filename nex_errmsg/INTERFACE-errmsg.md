# INTERFACE · NEX_ERRMSG 报错信息核对（第一批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_errmsg/err_verify.js <网络设备模拟器.html> [--out 目录] [--name 名] [--repeat N]` | 静态盘点 + 动态触发核对，写 md / json；退出码 0 = 跑完（失败看报告），2 = 运行出错 |
| `nex_errmsg/fixtures/cases.js` | 触发用例（命令行：设备型号 / 前置命令 / 触发命令 / 预期正则；界面：触发函数 / 预期正则） |
| `node nex_errmsg/selftest/selftest.js <网络设备模拟器.html>` | 自测本模块 |

## ① 静态盘点（被测页面源码里用户看得到的报错落点）
界面提示 `toast(…, 'bad')`、命令行 `Error: …`（华为 / 华三）、`% …`（思科 / 华三）、导入 / 操作结果 `message:`（含「没 / 不 / 失败 / 认不出 / 缺」）、ping「失败原因：」、`alert(…)`。每处记类别、源码原文、行号；再和动态用例的实际输出比对，标出「已触发核对」。

## ② 动态核对（每条用例新开内存页面）
- 命令行用例：新建设备（或载入实验）→ 前置命令 → 触发命令，取命令行输出（去掉「# 备注」与时延说明行）。
- 界面用例：调用界面同一函数 / 点同一按钮；提示条用 #toast 观察器记录，弹窗读 #mask，函数返回的 msg 也记；未捕获异常记成「（未捕获异常：…）」。
- 结果：实际显示是否匹配预期正则 = 通过 / 失败（即「准确」）。

## 质量标记（自动规则）
| 标记 | 规则 |
|---|---|
| 无提示（静默） | 输出、提示条、弹窗、返回消息都为空 |
| 原始 / 内部样式 | 含 undefined / null / [object / TypeError / Cannot read properties / ${ / NaN 等 |
| 未翻译 | 有英文报错行（Error: / % / Bad mask / overlaps …），整段没有任何中文 |
| 无下一步 | 去掉英文报错行后，没有「检查 / 先 / 请 / 改 / 换 / 配置 / 执行 / 再 / 需要 / 可以 …」这类动作词 |
| 重复 | 同一句（ping 超时、^ 指示行除外）出现两次以上 |
| 与预期不符 | 预期正则没匹配上 |
「清楚」= 无静默且无原始样式；「有下一步」= 无「无下一步 / 静默」标记。规则偏严，属提示性，最终以人工判断为准。

## 输出
`<名>.json`：`summary{cases, pass, fail, flagged, inventory, inventoryChecked, flagCount}`、`kinds`（盘点分类）、`rows[{id, area, why, trigger, expect, actual, where, pass, flags[], clear, accurate, actionable}]`、`inventory[{kind, text, line, checked}]`。

## 依赖
Node ≥ 18 + jsdom。不依赖第二、三批。
