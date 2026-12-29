# INTERFACE · NEX_IOVERIFY 导出 / 导入往返核对（第二批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_ioverify/io_verify.js <网络设备模拟器.html> [--out 目录] [--name 名] [--repeat N]` | 跑全部往返与错误用例，写 md + json；退出码 0 = 跑完（失败看报告），2 = 运行出错 |
| `nex_ioverify/fixtures/cases.js` | 夹具：往返场景（scenarios）、多份文件（multi）、错误用例（errors，每条带判定函数） |
| `node nex_ioverify/selftest/selftest.js <网络设备模拟器.html>` | 自测本模块 |

## 覆盖的两条路径
- **A 拓扑文件 .nettopo.json**：`NEX_TOPO.pack`（= 图库管理「导出 / 导出当前画布 / 全部导出」用的同一函数）→ `NEX_TOPO.importText`（= 「从文件导入」）。格式标记 `format: "nex-topo"`、`version: 2`、`exported`、`topologies[{name, note, time, data}]`。
- **B 配置文本**：`NE.Import.buildText`（= 工具条「导出配置」）→ `UI.importConfigText`（= 「导入配置」）。格式标记 `@topology v1` … `@end`，每台「设备：名字（型号）」段落。

## 比对内容（往返前后指纹）
设备（数量、顺序、主机名、型号、厂商、坐标、PC 地址、运行配置逐行）、连线（端点、连线质量 netq、模拟故障）、文字备注、分区框、画布平移缩放、图库条目的名称 / 备注 / 时间，以及导入后 ping 是否与导出前一致。差异分为：丢失 / 多出（含改名）/ 重复 / 顺序变化 / 内容变化。

## 输出
`<名>.json`：`summary{total, pass, fail, A, B, errors}`、`rows[{id, route, case, input, expect, actual, pass, evidence, note}]`。「记录」类用例只登记实际行为，记通过，结论在 note。

## 依赖
Node ≥ 18 + jsdom。下载用拦截 `<a download>` 取文本，提示用 #toast 观察器记录，弹窗读 #mask 文本；都只在内存页面里，不改页面代码。不依赖第一、三批。
