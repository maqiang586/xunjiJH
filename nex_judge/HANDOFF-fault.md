# HANDOFF · 第 1 批 故障注入收窄（NEX_FCHK，纯判定）· 小哈 2026-12-28

- 基线：maqiang586/xunjiJH main **82c68a8**（第四十二批，R19 cable.fault + 故障界面已集成）。
- 建议分支：`xiaha/fault-check-20261228`（小哈不推分支、不提 PR，由 H 推）。
- 改动：**只新增** `nex_fault/`（fault_check.js + 文档 + test/）；引擎、UI、shell.html 未改。
- 不重复 cable.fault：字段、语义、注入执行全用 H 的 `NE.Net.cableFault / cableBroken / setCableFault` 与 `NEX_FAULT.set`；本模块只出判定与 actions。

## 做了什么
1. 场景生成 `scenarios()`：单线断开 / 光模块无光（只光纤线）/ CRC / 设备掉电（全部连线 peer-power-off）/ 双断（带种子抽样，可复现），每个场景带注入动作、恢复动作和物理层预期（是否分区、失联设备对）。
2. 参数校验 `validate()`：注入 / 清除 × 连线 / 设备 / 全部；7 个错误码 + 3 个警告码（见 INTERFACE）。重复注入、清除无故障、对不存在的连线/设备注入、电口注入光模块无光、参数越界都拦或提示。
3. 恢复判定 `snapshot()` + `recovery()`：注入前后快照对比，列残留故障和每一项差异（链路、ping、邻居、路由——取值函数由调用方给）。
4. 诊断对照 `predict()` / `diagCompare()` / `semanticsCheck()`：物理推算 vs 引擎实测 vs 排错模式结论逐行对照。

## 验收
- `node nex_fault/test/fault_check_test.js` → **44/44**（正常 / 边界 / 异常；三角 OSPF + 光纤尾端，注入→观察→清除→恢复：断主链路改走备份、断尾端分区、设备掉电、双断全部清除；清除后 cable.fault / cable.down 无残留，邻居 Full 数与下一跳回到注入前）。
- 浏览器冒烟（集成构建）`python3 nex_fault/test/smoke_browser.py dist/网络设备模拟器.html` → **7/7**（真实终端 ping：注入后 100% 丢包、清除后通；电口注光模块无光被拦）。
- 全量回归（集成构建，加 1 行 @mod 后 build）对基线 82c68a8：一键回归 33 个套件**全部「相同」**，结论 PASS（742/743、扩展 382/382、三模块 520/520、诊断 84/84、e2e 全过）；补跑 82c68a8 新增套件 R9 补 29/29、R10+R13 53/53、R11+R12 71/71、R14 35/35、R15 各项、R19 15/15 与 13/13、H1 23/23、e2e_reboot 14/14、netq 7/7、lic 10/10、persist 17/17、userpath 18/18，与基线逐项一致。33/33、场景 10/10 为私有脚本，N/A。

## 发现（请 H 看，未改）
- **排错模式与引擎对 crc 的判法不一致**：引擎 `cableBroken('crc') = false`（只错包、不断链，ping 通）；NEX_DIAG `common.linkState / memberRaw` 和 `forward.js` 441、1416 行把任何非空 fault（含 crc）都判 LINK_FAULT，排错模式给「不可达」。测试第 41 项钉住了这一处（诊断对照报「诊断不一致」）。nex_diag 是小哈旧模块，但本批规则只新增文件，所以没改。建议修法（一处语义）：这四处把 `if (fault)` 改为 `if (fault && fault !== 'crc')`，crc 留给 cfgcheck 的 IF_ERRORS 提示（cfgcheck 585/664 行已这样用）。要改的话告诉小哈，单独出一个小包。
- flapping 按持续 down（与引擎一致，真机是反复 up/down），待真机核对。

## 没做 / 边界
- 不注入、不画界面、不碰定时器；场景只到「两条线同时断」，更多组合用 `pairs` 调大。
- 物理推算只看连线断不断，不看 VLAN/路由配置——所以有「非故障所致」这一栏。
