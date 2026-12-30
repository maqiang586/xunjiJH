# INTERFACE · NEX_BADINPUT 异常 / 畸形输入预检与矩阵（2026-12-30 第 2 批）· 小哈

## 入口
| 入口 | 作用 |
|---|---|
| `require('nex_badinput/badinput.js')`（浏览器里是全局 `NEX_BADINPUT`） | 纯函数，不依赖 UI，不改输入，不抛异常 |
| `NEX_BADINPUT.classify(input, opts?)` | 输入为字符串 / Buffer / Uint8Array / null；返回 `{ status, codes, anomalies[{code, severity, count, evidence[], omitted}], lines{total, blank, content}, eol{crlf, lf, cr}, chars_bad{nul, control, replacement, nonprint}, reconcile{lines, eol, evidence}, chars, bytes, from }` |
| `NEX_BADINPUT.normalize(input)` | 参考用的规范化（去 BOM、统一 LF、去 NUL / 控制字符 / ANSI），返回 `{ text, changes[] }`；本批**没接入**任何既有解析器 |
| `NEX_BADINPUT.esc(s, n)` | 证据片段转义（\t \r \0 \uFEFF \xNN）与截断 |
| `node nex_badinput/matrix.js <网络设备模拟器.html> [--out 目录] [--name 名] [--timeout 秒]` | 异常样例 × 5 个解析器矩阵；在子进程里跑，超时判挂起并报最后开始的样例；退出码 0 / 2 |
| `node nex_badinput/selftest/selftest.js [网络设备模拟器.html]` | 自测；不给页面只跑离线部分 |

`opts`：`longLine`（默认 4096 字符）、`manyLines`（20000 行）、`evidence`（每种异常最多留 20 条证据，其余计入 omitted）、`snippet`（80 字符）、`binaryRatio`（0.10）。

## 异常代码与严重程度
| 代码 | 严重 | 含义 |
|---|---|---|
| EMPTY / WHITESPACE_ONLY / ONLY_BOM | error | 空 / null、只有空白、只有 BOM |
| BOM | warn | 开头有 BOM |
| MIXED_EOL / CR_ONLY | warn | CRLF / LF / CR 混用；只用 CR |
| NUL | error | 含 NUL |
| CONTROL | warn | 其他控制字符（含 ANSI 转义） |
| REPLACEMENT | warn | 含 U+FFFD |
| BINARY_LIKE | error | 不可打印字符 ≥ 10%（之后不再做结构判断，避免满屏误报） |
| LONG_LINE / MANY_LINES | warn / info | 超长行 / 行数过多 |
| TRUNCATED_LINE / TRUNCATED_BLOCK | warn | 末行像被截断；ASA 段有 `: Saved` 无 `: end`、IOS 段有 `Building configuration` 无 `end`、表头后没内容 |
| DUP_HEADER / HEADER_CONFLICT / BROKEN_HEADER | warn / error / warn | 同名同型号表头重复；同名不同型号；像表头但不完整（表头写法同 cfg_io.js） |
| UNBALANCED_QUOTE | warn | 一行里双引号为奇数 |
| MIXED_INDENT / ORPHAN_INDENT | warn | Tab 与空格混用；第一条顶格行前就有缩进行 |
| TRAILING_GARBAGE / TRAILING_NOTE | warn / info | 结束标记（`: end` / `end` / `return`）后有内容；只是模拟器的「# 备注」教学行 |

## 矩阵里的解析器
P1 `NEX_BADINPUT.classify`（本批）、P2 `NEX_ASAMARK.inspectFile`（第 1 批）、P3 `NE.CfgCheck.checkText`（既有 R8 自检）、P4 `NE.Import.parse`（既有配置解析，本身没有报错通道）、P5 `NE.Import.applyConfigText`（既有导入，每次先清空画布）。
每格记：ok / 抛异常（原文）/ 超时、耗时、结果摘要，跑两遍比对。≥ 30 秒算挂起（自测失败），≥ 3 秒记「慢」（发现）。
发现分类：抛异常；**静默**（结果与正常导出 B0 不同，且问题数没增加）；**容忍**（结果与 B0 相同、无提示，如 BOM、CRLF 被正确吃下）；慢；严重异常仍报导入成功。

## 依赖
`badinput.js` 无依赖；`matrix.js` 需 Node ≥ 18 + jsdom，并读取 `../nex_asamark/asamark.js`（第 1 批）。
