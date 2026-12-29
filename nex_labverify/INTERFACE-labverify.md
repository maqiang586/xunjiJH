# INTERFACE · NEX_LABVERIFY 实验预期答案核对（第一批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_labverify/lab_verify.js <网络设备模拟器.html> [--out 目录] [--name 名] [--only id1,id2] [--repeat N]` | 逐个实验核对预期答案，写 md + json 报告；退出码 0 = 跑完（失败项看报告），2 = 运行出错 |
| `nex_labverify/expect.js` | 预期表：32 个实验，每个实验的「套用前 / 套用后」检查，均注明对应的实验目标原文；不核对的部分写在 skip 里并给出原因 |
| `node nex_labverify/selftest/selftest.js <网络设备模拟器.html>` | 自测本模块 |

## 方法（每个实验）
新开内存页面 → `NE.UI.loadLab(id)` → 推进 60 s → 跑「套用前」检查（主要是排错实验的「先不通」）→ `NEX.applyAnswer(id)`（= 界面「一键载入成品配置」，记一行「套用无报错」）→ 推进时钟、重算 OSPF / RIP / STP，每台路由器 / 交换机执行一次 `display ospf peer`（第一批对照测试发现 OSPF 断链只在这条命令后收敛）→ 跑「套用后」检查。

## 输入 / 输出
- 输入：build.py 生成的单文件页面（只读，自测里校验 sha256 不变）。
- 输出 `<名>.json`：`summary{labs, labsChecked, labsNoAnswer[], checks, pass, fail, labsAllPass}`、`coverage[]`（每个实验：目标条数、是否有成品配置、检查数、通过、失败、未核对部分及原因）、`rows[]`（lab, labName, phase, host, cmd, goal, expect, actual, pass, cause）。`<名>.md`：逐条结果表 + 覆盖率表。
- 检查的预期写法：`'ok'` ping 通、`'fail'` ping 不通、`{re}` 输出匹配；`@PC2` 取设备 PC2 的 IP。

## 依赖
Node ≥ 18 + jsdom（NODE_PATH 或仓库根 `npm i jsdom`）。不依赖第二、三批。

## 增改实验时
新实验在 expect.js 加一条（从实验 goals 里挑可判定的验证句）；`selftest.js` 会检查页面实验与预期表一一对应。
