# INTERFACE · NEX_SAVEOPEN 拓扑保存 / 重新打开核对（第二批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_saveopen/saveopen_verify.js <网络设备模拟器.html> [--out 目录] [--name 名] [--repeat N]` | 跑全部场景，写 md / json；退出码 0 = 跑完（失败看报告），2 = 运行出错 |
| `node nex_saveopen/selftest/selftest.js <网络设备模拟器.html>` | 自测本模块 |

## 走的入口（与用户操作一致）
编辑工具条「保存 / 另存为」= `NEX_EDIT.save / saveAs`（名字框 prompt 由脚本应答）；图库打开 = `NEX_TOPO.load`；图库新建 = `NEX_TOPO.create`；改名 / 备注 / 删除 = `NEX_TOPO.rename / setNote / remove`；当前拓扑自动写回 = `UI.persist` 钩子；刷新页面 = 带上原 localStorage 新开页面。损坏 / 不完整 / 旧版用例直接改写浏览器存储（`nex-topolib-v2`、`nex-topos-v1`、`hw-netsim-lite-v1`）后启动。jsdom 没有 IndexedDB，图库走 localStorage 分支（与关闭 IndexedDB 的浏览器相同）。

## 比对内容
设备（数量 / 顺序 / 名称 / 型号 / 坐标 / 运行配置 / PC 地址）、连线（端点 / 连线质量 / 模拟故障）、文字备注、分区框、画布视图、命令行状态（提示符所在视图、终端记录条数、历史命令条数）、图库条目（名称 / 备注 / 时间 / 设备数 / 顺序）、打开后 ping。差异分丢失 / 多出（含改名）/ 重复 / 顺序变化 / 内容变化。

## 输出
`<名>.json`：`summary{total, pass, fail, recorded}`、`rows[{id, case, input, expect, actual, pass, note}]`。预期写「记录」的只登记行为，记通过。

## 依赖
Node ≥ 18 + jsdom。不依赖第一、三批。
