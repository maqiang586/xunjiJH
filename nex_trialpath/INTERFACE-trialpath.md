# INTERFACE · NEX_TRIALPATH 用户试用路径清单（第二批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `CHECKLIST.md` | 可勾选清单（Markdown 复选框），八步：下载 → 打开 → 新建 → 加设备 → 连线 → 命令行 → 保存 → 重开 |
| `checklist.html` | 同一内容的单文件网页：浏览器里勾选，显示每步与总进度，勾选状态存本机（localStorage 键 nex-trialpath-v1），可打印 |
| `records/试用记录表.csv`（Excel 直接打开）、`records/试用记录表.md` | 试用记录表：每个检查点一行 + 整条路径判定一行 |
| `checklist.json` | 唯一数据源：每步的 前置条件 / 操作 / 预期 / 检查点 / 失败时记录 / 回退重试 / 承接与产出，及记录表列、严重程度、整条路径判定标准 |
| `python3 render.py [checklist.json] [输出目录]` | 由 json 重新生成上面四个文件 |
| `python3 selftest/validate.py [checklist.json]` | 自测：完整性、顺序、断链、检查点可判定，外加 7 个故意改坏的反例 |
| `python3 selftest/dryrun_web.py <网络设备模拟器.html>` | 可选走查：在网页版上按第 2–8 步实际走一遍，核对检查点写的界面文字 / 数量 / 输出是否真的出现 |

## 输入 / 输出
- 输入：`checklist.json`（改清单只改它）；走查需要构建好的 `dist/网络设备模拟器.html`。
- 输出：CHECKLIST.md、checklist.html、records/*；自测写 `selftest/selftest_result.md`，走查写 `selftest/dryrun_result.md`。
- checklist.json 结构：`steps[]` 每项 `{id, no, name, requires[], produces[], pre[], actions[], expect, checkpoints[{id, what, how, pass_rule}], on_fail_record[], fallback[]}`；顶层 `order, record_columns, result_values, severity{P0..P3}, path_pass_criteria[]`。
- 「无断链」的定义：第 n 步的 `requires` 必须全部出现在前面步骤的 `produces` 里，且与紧邻上一步的产出有交集；第 1–7 步的产出都被后面某步承接。

## 依赖
- Python 3.8+（render / validate 只用标准库）；走查另需 playwright + chromium。
- 不依赖第一批，不依赖模拟器源码；不改任何现有文件。
