# NEX_FCHK 接口（第 1 批 故障注入收窄 · 纯判定）

全局 `window.NEX_FCHK`（Node：`module.exports`）。**不注入、不改引擎**：故障字段与语义沿用 H 的 `cable.fault`（`NE.Net.cableFault / cableBroken / setCableFault`）；本模块只产出 `actions = [{ cableId, fault }]`，由调用方逐条交给 `NE.Net.setCableFault`（或界面 `NEX_FAULT.set`，会顺带重算、保存、重画）。全部函数确定性：不读墙钟、不用 `Math.random`（抽样用带种子的 mulberry32）。

| 函数 | 说明 |
|---|---|
| `normalize(cable｜fault)` → 类型｜null | 与引擎 `Net.cableFault` 同一语义（down/true→'down'；'none'/'ok'/'up'/空 → null） |
| `broken(cable｜fault)` → bool | 与引擎 `Net.cableBroken` 一致：crc 不断链 |
| `topoOf(NE｜{devices,cables})` | 只读拓扑：`{ devices:[{id,name,model}], cables:[{id,a,b,aPort,bPort,fiber,fault}] }`；fiber 按两端口 kind 含 SFP/QSFP/XFP |
| `validate(topo, req)` | 参数校验。`req = { op:'inject'｜'clear', target:'cable'｜'device'｜'all', id, fault, params }` → `{ ok, errors, warnings, actions }` |
| `scenarios(topo, { seed=1, kinds, pairs=3, max=200 })` | 场景生成：cut×每条健康线、optic-down×每条光纤线、crc×每条、power-off×每台有连线的设备、double-cut×pairs（种子抽样）。每个场景带 `actions`、`clear`（恢复到注入前）和 `expect:{ partitioned, lostPairs, broken }` |
| `predict(topo, actions?)` | 物理连通推算（只看连线断不断，不看配置）：`{ broken, components, compOf, isolated }` |
| `impact(topo, actions)` | 与当前相比新失联的设备对：`{ lostPairs, partitioned, hasBackupPath, before, after }` |
| `snapshot(NE, probes?)` | `{ faults, links, probes }`；probes 是调用方给的取值函数（ping 矩阵、邻居、路由…），抛错记 `{error}` 不中断 |
| `recovery(before, after)` | 恢复判定：`{ recovered, residualFaults, diffs:[{kind:'link'｜'probe', key, before, after}] }`；probe 为对象时逐键比较 |
| `diagCompare(pred, observed, diag?)` | 诊断对照：observed=`{'devA>devB': bool}`（实测），diag=`{'devA>devB': {reachable, code}}`（排错模式）。verdict：一致 / 不一致（物理断却实测通，故障未生效）/ 非故障所致（物理通实测不通）/ 诊断不一致 |
| `semanticsCheck({名称: fn})` | 17 个样例逐值对照各实现的故障类型识别 |

## 校验码
错误（actions 为空）：`E_OP` 操作名错｜`E_TARGET` 目标错或对 all 注入｜`E_NOT_FOUND` 连线/设备不存在｜`E_TYPE` 未知类型、注入给 none、设备级不是 power-off｜`E_FIBER_ONLY` 电口注入光模块无光｜`E_PARAM` crc.rate 0–100、flapping.period 1–3600 越界/非数字/不认的参数｜`E_NO_LINK` 掉电的设备没有连线。
警告（照常给 actions）：`W_DUP` 重复注入（0 动作）｜`W_REPLACE` 覆盖原有故障｜`W_NOOP_CLEAR` 清除无故障（0 动作）。

## 设备掉电
`{op:'inject', target:'device', id, fault:'power-off'}` → 该设备全部连线记 `peer-power-off`（引擎已按断链处理）；`{op:'clear', target:'device', id}` 只清它带上的 `peer-power-off`。
