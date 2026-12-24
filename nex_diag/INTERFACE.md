# NEX_DIAG 接口定义（排错模式 / 配置体检 / 数据包动画）

三个模块都是纯 JS、只读、无依赖、不碰 UI。Node 下 `require('./diag/xxx')`；浏览器里按顺序加载
`common.js → forward.js → troubleshoot.js / cfgcheck.js / packetanim.js`，得到全局 `NEX_DIAG.troubleshoot / .cfgcheck / .packetanim`。

## 1. 输入：拓扑 Topology
直接吃 xunjiJH 引擎的对象（`Net.devices` / `Net.cables`，或 `NEX_SIDE` 的 `ctx`，字段同名），不需要转换：

```
Topology = { devices: Device[], cables?: Cable[] }
Device = {
  id, hostname, type: 'switch'|'router'|'firewall'|'pc'|'server',
  ports: Port[],
  vlans?: number[],                         // 已创建的 VLAN（1 恒存在）
  vlanifs?: { vlanId, ip, mask, enabled?, desc? }[],
  subifs?: { parentPortId, num, vid, ip, mask, enabled? }[],
  routes?: { dest, mask, nextHop, family? }[],       // mask 可为前缀长度或点分
  acl?: { id, rules: AclRule[] }[],
  aclBindings?: { portId? | vlanifId?, direction: 'inbound'|'outbound', aclId }[],
  aaa?: { users: { name, password }[] }, vty?: { authMode, password },
  telnetServer?, sshServer?, savedConfig?: string|null, unsaved?: boolean,
  vlanMeta?: { [vid]: { name } }, passwords?: { [name]: string }
}
Port = { id, name, mode: 'access'|'trunk'|'hybrid'|'routed', vlan?, allowedVlans?: 'all'|number[],
         ip?, mask?, gateway?(主机), shutdown?, desc?, cableId? }
Cable = { id, aDeviceId, aPortId, bDeviceId, bPortId }
AclRule = { ruleId, action:'permit'|'deny', proto?, src?, srcWildcard?|srcPrefix?, dst?, dstWildcard?|dstPrefix?, dport?, sport? }
```
设备引用（src/dst）可写：设备 id、主机名、或设备上的任一 IP。

## 2. 错误约定（三个模块一致）
- 对外函数**从不抛异常**。成功返回 `{ ok:true, ... }`；失败返回 `{ ok:false, error:{ code, message, detail? } }`。
- `code`：`BAD_INPUT`（拓扑/参数不合法、找不到设备）、`INTERNAL`（意外错误，应视为 bug）。
- 连线指向不存在的设备/端口：不报错，忽略该线并写进结果的 `warnings[]`。
- 非法 IP、非法掩码、非数组的 allowedVlans 等脏字段：按「没配置」处理，不崩溃。

## 3. 排错模式 troubleshoot
```
diagnose(topo, query, opts?) → DiagnoseResult
  query = { src, dst, service?: 'icmp'|'http'|'https'|'dns'|'ssh'|'telnet'|'ftp', return?: boolean(默认 true，查回程) }
  opts  = { aclDefault?: 'permit'|'deny'(默认 permit), maxHops?: number(默认 16) }
DiagnoseResult = { ok:true, reachable, summary, dstIp, findings: Finding[],
                   forward:{ events: TraceEvent[], drop }, back:{...}|null, warnings }
Finding = { code, severity:'error', direction:'forward'|'return', title, message, at: Ref, vlan, acl, fix }
diagnoseAll(topo, opts?) → { ok:true, rows:[{ src, dst, reachable, code, summary }], failed }
CODES / CATALOG：故障码表与修复建议
```
故障码：`IF_DOWN` 接口 down｜`VLAN_MISMATCH` VLAN 不一致｜`NO_GATEWAY` 网关缺失｜`NO_ROUTE` 路由缺失｜`ACL_DENY` ACL 拦截｜`HOST_UNREACHABLE` 目的/下一跳不可达｜`NO_PATH` 没有连线｜`TTL_EXPIRED` 路由环路。
`Ref = { deviceId, hostname, portId, portName }`（UI 用来高亮设备/端口）。

## 4. 配置体检 cfgcheck
```
check(topo, opts?) → { ok:true, score(0-100), counts:{error,warn,info}, byCategory:{类别:数量}, issues: Issue[], warnings }
  opts = { runningConfig?(dev)→string, checkVlanifDesc?: boolean, only?: code[] }
Issue = { code, category, severity:'error'|'warn'|'info', deviceId, hostname, target, message, fix, ...附加字段 }
weakReason(password, { user?, host? }) → 原因字符串 | null
```
| 类别 | code | 级别 |
|---|---|---|
| 弱口令 | WEAK_PASSWORD | error |
| 接口未描述 | IF_NO_DESC | warn（Vlanif 可选 info） |
| 配置未保存 | CONFIG_UNSAVED | warn |
| 地址冲突 | IP_CONFLICT / IP_RESERVED | error；SUBNET_OVERLAP warn |
| VLAN 冲突 | VLAN_UNDEFINED / VLAN_LINK_MISMATCH | error 或 warn；VLAN_NAME_CONFLICT info |
评分：100 − 15×error − 5×warn − 1×info，最低 0；issues 按 error→warn→info 排序。

## 5. 数据包动画 packetanim
```
build(topo, scenario, opts?) → Animation
  scenario = { type:'unicast', src, dst, service? } | { type:'broadcast', src, vlan?, portId?, label? }
  opts = { stepMs?: number(默认 600) }
Animation = { ok:true, version:1, kind, stepMs, frames: Frame[], summary, dstIp?, vlan?, warnings }
Frame = { index, t(ms) = index*stepMs, events: Event[] }
Event:
  { type:'emit',    packetId, at, label }
  { type:'move',    packetId, from:Ref, to:Ref, layer:'l2', vlan, parent?(广播拷贝的来源) }
  { type:'route',   packetId, at, egress, ingress, nextHop, via:'connected'|'gateway'|'static', toDevice }
  { type:'drop',    packetId, at, code(同排错故障码), reason }
  { type:'arrive',  packetId, at, label }
  { type:'receive', packetId, at, vlan }        // 广播被终端/三层接口收到
summary（单播）= { result:'delivered'|'dropped', durationMs, hops? , dropAt?, dropCode?, reason? }
summary（广播）= { result:'flooded', durationMs, reached: Ref[], copies, drops }
frameAt(anim, ms) → 帧下标（播放辅助，越界夹住，空返回 -1）
```
UI 只需按 `frames` 顺序、按 `t` 播放；同一帧内的事件同时发生。整个结果可 JSON 序列化。

## 6. 接到 NEX_SIDE（集成归 H，这里只给示意，未实现、未测）
```
NEX_SIDE.register('troubleshoot', { title:'排错模式', open(ctx){ const r = NEX_DIAG.troubleshoot.diagnose(ctx, { src, dst }); /* UI 渲染 r */ } });
NEX_SIDE.register('cfgcheck',     { title:'配置体检', open(ctx){ const r = NEX_DIAG.cfgcheck.check(ctx, { runningConfig: ctx.runningConfig }); } });
NEX_SIDE.register('packetanim',   { title:'数据包动画', open(ctx){ const a = NEX_DIAG.packetanim.build(ctx, { type:'unicast', src, dst }); } });
```
