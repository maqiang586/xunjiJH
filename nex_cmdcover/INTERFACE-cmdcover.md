# INTERFACE · NEX_CMDCOVER 命令覆盖清单（第三批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_cmdcover/cmd_coverage.js <网络设备模拟器.html> --repo <仓库根> [--src 目录1,目录2] [--labreport 实验核对.json] [--out 目录] [--name 名]` | 盘点命令并映射覆盖，写 md / json / csv；退出码 0 = 完成，2 = 运行出错 |
| `node nex_cmdcover/selftest/selftest.js <html> <仓库根> [实验核对.json]` | 自测本模块 |

## 盘点
页面运行时的命令库 `CMDLIB`：`cmds`（华为 / 思科基础库）+ `vrp`（华为 VRP 扩展）+ `cisco`（思科扩展），按「厂商 + 写法」去重。H3C（Comware）没有命令库，不在盘点内（见 HANDOFF 已知限制）。

## 覆盖映射
- 取每条命令开头的关键字序列（遇到参数 `<…>`、`[…]`、中文、数字就停，几选一写成分组，「A / B」取 A），在覆盖来源的**字符串字面量**里找以它开头的命令。
- 覆盖来源：`<仓库>/test/` 全部 .js / .py / .json（node_modules 除外）；`--src` 额外目录（例：本日新增的 nex_pretest、nex_labverify、nex_ioverify、nex_trialpath）；LABLIB 成品配置。
- 状态：**已覆盖** = 出现在功能测试，或出现在「实验核对全过」的成品配置里；**部分覆盖** = 只在识别扫描（test/cmd_gap.js、test/cmd_ext.js 只看认不认）、人工清单（checklist.json），或「实验核对有失败」的成品配置里；**未覆盖** = 都没有。不给 `--labreport` 时 LABLIB 一律算部分覆盖。
- 缺口排序：未覆盖在前；实验目标里提到的优先；会改动 / 删除配置的（undo / no / reset / save…）次之；每条给建议检查（显示类断言表头字段，配置类断言 running-config 出现 / 消失，视图类断言提示符）。

## 输出
`<名>.md`（合计、分组合计、缺口按优先级、全部命令）、`<名>.csv`（Excel 可开）、`<名>.json`（`totals`、`byGroup`、`sources`、`rows[{vendor, src, view, cmd, key, generic, status, where, evidence, inGoals}]`、`gaps[{rank, level, suggest, …}]`）。

## 依赖
Node ≥ 18 + jsdom。可选读取第一批的实验核对 json（只当输入，不依赖第一批代码）。
