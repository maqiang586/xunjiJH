# INTERFACE · NEX_PRETEST 集成前对照测试（第一批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `bash nex_pretest/run_all.sh <集成后的 html> [基线 html] [输出目录]` | 一键跑三部分 + 汇总；退出码 0 = 无新失败，1 = 有新失败，2 = 运行出错 |
| `node nex_pretest/crc/crc_compare.js <html> [--out 目录] [--repeat N] [--name 名]` | crc 对照（18 项） |
| `node nex_pretest/ipsec/ipsec_evidence.js <html> [--out 目录] [--name 名]` | IPsec PSK / 提议现状取证（7 种情形，提议依据，不计通过/失败） |
| `python3 nex_pretest/ui/ui_compare.py <集成后 html> [--base 基线 html] [--out 目录] [--repeat N] [--name 名]` | 启动页 / 诊断 / 顶栏对照（25 项 + 页面无报错） |
| `python3 nex_pretest/lib/merge.py <输出目录>` | 把各 JSON 汇总成 SUMMARY.md |
| `python3 nex_pretest/selftest/selftest.py <集成后 html> <基线 html>` | 自测本模块（26 项） |
| `nex_pretest/ipsec/PROPOSAL-ipsec.md` | IPsec PSK 提议（方案、接口影响、风险、待确认项） |

## 输入
- 被测页面：`build.py` 生成的单文件 `dist/网络设备模拟器.html`。集成页 = 合入 PR #5、#6 后的构建；基线页 = main 82c68a8 的构建。
- 只读：所有脚本只在内存 / 无头浏览器里操作页面，不写回 html，不改仓库任何文件（自测里有 sha256 校验）。

## 输出（写到 --out，缺省 `nex_pretest/out/`）
- `<名>.md`：逐项表格，列为 编号 / 项目 / 基线 / 输入·前置 / 预期 / 实际 / 结果 / 与基线差异及归因。
- `<名>.json`：`{ meta:{time,target,baseline,repeat,stable}, summary:{total,pass,fail,knownFail,newFail}, rows:[{id,part,title,baseline,pre,input,expect,actual,pass,diff,cause,known}], runs:[...] }`。
- 结果三态：通过 / 失败（已知差异：已登记归因，不算新回归）/ 失败（新失败）。登记表：crc 在 `crc_compare.js` 的 `KNOWN`，UI 在 `ui_compare.py` 的 `KNOWN`（新发现但未登记的写在 `CAUSE`，仍算新失败）。
- `SUMMARY.md`：各报告汇总与失败明细。

## 依赖
- Node ≥ 18 + `jsdom`（`npm i jsdom` 于仓库根，或设 `NODE_PATH`）。脚本内补了 jsdom 缺的 `matchMedia` 桩，避免环境差异报错混进结果。
- Python 3.10+ + `playwright`（`pip install playwright && python3 -m playwright install chromium`）。
- 不依赖第二批，不依赖小哈其他模块的源码目录。

## 自测方法
`NODE_PATH=<含 jsdom 的 node_modules> python3 nex_pretest/selftest/selftest.py <集成后 html> <基线 html>`，结果写 `selftest/selftest_result.md`。
