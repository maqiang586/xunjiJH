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
  opts  = { aclDefault?: 'permit'|'deny'(默认 deny，第二批起与引擎一致；只有明确传 'permit' 才放行), maxHops?: number(默认 16), fwStateful?: boolean(默认 true) }
DiagnoseResult = { ok:true, reachable, summary, dstIp, findings: Finding[],
                   forward:{ events: TraceEvent[], drop }, back:{...}|null, warnings }
Finding = { code, severity:'error', direction:'forward'|'return', title, message, at: Ref, vlan, acl, fix }
diagnoseAll(topo, opts?) → { ok:true, rows:[{ src, dst, reachable, code, summary }], failed }
CODES / CATALOG：故障码表与修复建议
```
故障码：`FW_POLICY_DENY` 防火墙安全策略拒绝（第二批）｜`NAT_DENY` NAT 未转换（第二批）｜`IF_DOWN` 接口 down｜`VLAN_MISMATCH` VLAN 不一致｜`NO_GATEWAY` 网关缺失｜`NO_ROUTE` 路由缺失｜`ACL_DENY` ACL 拦截｜`HOST_UNREACHABLE` 目的/下一跳不可达｜`NO_PATH` 没有连线｜`TTL_EXPIRED` 路由环路。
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

## 7. 第二批新增（2026-12-24，全部向后兼容：只加字段/加码，不删不改旧字段）

### 7.1 拓扑新读取的字段（沿用引擎同名字段，缺了按没配置处理）
```
Device（防火墙）: zones: { trust|untrust|dmz|local|自定义: [接口名] }, securityPolicies: [{ name, srcZone, dstZone, action, service, srcAddr, dstAddr }]
                  srcAddr/dstAddr = 'any' | { ip, prefix? }（prefix 缺省=精确匹配，与引擎 07_firewall 一致）
Port（NAT）:      nat: { aclId, addrGroup? } | null, natServers: [{ globalIp, insideIp, proto?, globalPort?, insidePort? }]
Device（NAT）:    natAddrGroups: [{ id, sections: [{ index, start, end }] }]
Device（体检）:   sshServer, telnetServer, vty.protocol('all'|'ssh'|'telnet'), aaa.users[].serviceType（缺省按 telnet）,
                  stp: { mode, priority, disabled? }, ports[].stpEdged / bpduProtect / trunkId,
                  dhcp: { enabled, pools: [{ name, network, mask, gateway, dns }] }, vlanifs[].dhcpSelect / ports[].dhcpSelect
```

### 7.2 排错 / 转发推演
- 新故障码 `FW_POLICY_DENY`：Finding 多一个 `fw = { reason, srcZone, dstZone, policy, iface? }`
  - `reason`：`NO_ZONE_IN` 入接口不在安全区域｜`NO_ZONE_OUT` 出接口不在安全区域｜`POLICY_DENY` 命中 deny 策略（`policy` 为策略名）｜`DEFAULT_DENY` 没有匹配策略按缺省 deny
  - `at` 定位：NO_ZONE_IN 指入接口，其余指出接口。访问防火墙自身（local）不查策略。
  - 判定顺序与引擎一致：路由 → 出方向 ACL → **安全策略（用 NAT 前地址）** → NAT。
  - 回程按会话放行（`fwStateful` 默认 true，去程放行过的防火墙回程不再查策略）；传 `fwStateful:false` 则回程也按策略查。
- 新故障码 `NAT_DENY`：Finding 多一个 `nat = { reason, aclId, iface, before:{src,dst}, detail }`
  - `reason`：`NO_NAT_CONFIG` 私网源出公网、出口没配 nat outbound｜`ACL_MISS` 源地址没命中 NAT ACL 的 permit｜`NO_PUBLIC_ADDR` Easy IP/地址池都给不出公网地址
  - 只有「私网源 → 公网目的」才需要转换；出口本身是私网地址且没配 NAT 时不拦（与引擎 08_nat 一致）。
- 地址转换前后：DiagnoseResult 新增 `nat[]`，`forward.nat`、`forward.finalDst`、`back.nat`：
  `{ type:'snat'|'dnat'|'un-snat'|'un-dnat', deviceId, hostname, iface, before:{src,dst}, after:{src,dst}, aclId?, pool?, global?, inside? }`
  - snat：Easy IP（出口地址）或地址池第一个地址；dnat：nat server 公网地址 → 内网地址（设备自己发起的不转）。
  - 回程目的取转换后的地址，到做 NAT 的设备再还原（un-snat / un-dnat）；地址池地址和 nat server 公网地址由该设备代答。
- `forward.trace` 新增 opts：`reverseNat`、`fwSessions`、`returnPath`；返回新增 `finalSrc`、`finalDst`、`nat[]`、`fwPassed[]`；事件新增 `type:'nat'`、`type:'fw'`。
- `forward` 新导出：`DEFAULT_ACL`（'deny'）、`fwCheck`、`natEgress`、`zoneOfIface`。

### 7.3 数据包动画
- `build(topo, scenario, opts)` 的 opts 新增 `aclDefault`（默认 deny，集成层原来给 trace 打的补丁可以去掉，保留也不冲突）。
- 新事件 `{ type:'nat', packetId, at, kind:'snat'|'dnat', before:{src,dst}, after:{src,dst}, iface }`，与报文当时所在帧同帧；UI 不认识可以忽略。
- 单播 `summary.nat = [{ kind, deviceId, hostname, before, after }]`；drop 的 `dropCode` 可能是 `FW_POLICY_DENY` / `NAT_DENY`。

### 7.4 配置体检
- 报告格式、严重级别、评分规则不变；`category` 新增 `SSH`、`Telnet`、`STP`、`DHCP`。
- `opts.rules2 === false` 时关闭第二批规则（只出第一批结果）。

| 类别 | code | 级别 | 触发条件 |
|---|---|---|---|
| SSH | SSH_VTY_PROTOCOL | error | 开了 SSH，VTY protocol 只允许 telnet |
| SSH | SSH_AUTH_MODE | error | 开了 SSH，VTY 认证不是 aaa |
| SSH | SSH_NO_USER | error | 开了 SSH，没有 service-type 含 ssh 的本地用户 |
| SSH | SSH_NOT_ENABLED | warn | 配了远程登录（telnet/本地用户/VTY 密码）但没开 SSH |
| Telnet | TELNET_ENABLED | warn | Telnet 开着且可登录（明文） |
| Telnet | TELNET_NO_USER | warn | Telnet 走 AAA 但没有 telnet 用户 |
| Telnet | TELNET_UNUSABLE | info | Telnet 开着但 VTY 只允许 SSH |
| STP | STP_DISABLED | error/warn | 关了 STP：所在二层网络有环路为 error，否则 warn |
| STP | STP_EDGE_TO_SWITCH | error | 边缘端口对端是交换机 |
| STP | STP_MODE_MISMATCH | warn | 交换机 STP 模式不一致 |
| STP | STP_EDGE_NO_BPDU_PROTECT | info | 有边缘端口没开 BPDU 保护 |
| STP | STP_ROOT_DEFAULT | info | ≥2 台交换机且全是缺省优先级 32768 |
| DHCP | DHCP_NOT_ENABLED | error | 有地址池或 dhcp select 但没 dhcp enable |
| DHCP | DHCP_POOL_INCOMPLETE | error | 地址池没 network |
| DHCP | DHCP_GATEWAY_OUTSIDE | error | 网关不在地址池网段 |
| DHCP | DHCP_SELECT_NO_POOL | error | 接口开 dhcp select global 但没有该网段地址池 |
| DHCP | DHCP_NO_GATEWAY | warn | 地址池没网关 |
| DHCP | DHCP_GATEWAY_NOT_LOCAL | warn | 网关不是本机接口地址（中继可忽略） |
| DHCP | DHCP_POOL_UNUSED | warn | 地址池网段没有接口开 dhcp select global |
| DHCP | DHCP_NO_DNS | info | 地址池没 DNS |

环路判定：交换机之间的二层链路（不含 shutdown、路由口；同一 Eth-Trunk 的多条成员链路算一条）成环。

## 8. 第三批新增（2026-12-24，全部向后兼容：只加字段/加码/加函数，旧调用不变）

### 8.1 拓扑新读取的字段（引擎同名字段）
```
Device: vrrp: [{ vrid, virtualIp, priority?(缺省 100), preempt?, portId | vlanifId }]   vlanifId 认 vi.id / vi.vlanId / 'vif-<devId>-<vlanId>'
        routes[]: { dest, mask | prefix, nextHop?, ifaceName?, proto?('Static'|'OSPF'|'RIP'|'BGP'), pre?(缺省 0), family?('v6') }
        ipv6Enabled（非主机要开才有 IPv6 接口）, l2only（二层交换机：Vlanif 不当网关）
        stp: { priority?, disabled? }, _mac / mac（STP 桥 ID；没有就用设备 id）
Port:   ipv6: { addr, prefix, gw?(主机) }, trunkId, trunkMode('lacp'|'manual'), lacpRole?('active'|'passive'|'on'|'manual'|'desirable'|'auto')
Vlanif / Subif: ipv6: { addr, prefix }
```

### 8.2 排错 diagnose
- query 新增 `family?: 'v4'|'v6'`：dst 写 IPv6 地址时自动按 IPv6；dst 写设备名时用 family 选地址族（缺省 v4）。
- opts 新增 `stp?: boolean`（缺省 true：转发避开 STP 阻塞口；false 不考虑 STP）。
- DiagnoseResult 新增 `family`、`path: [{ hostname, deviceId, egress, nextHop, via, route, to }]`；
  `via`：connected | gateway | static | ospf | rip | bgp | direct；`route = { dest, prefix, nextHop, proto, pre, text }`。
- 新故障码 `LACP_DOWN`：Finding 多 `lacp = { up:false, local, peer, reason }`（local/peer：active|passive|on|desirable|auto|none）。
- `NO_ROUTE` 在「路由在表里但下一跳不可达」时多 `route`（同上），消息里写明协议。
- 新函数 `troubleshoot.stpView(topo, { vlan? }) → { ok, vlans: [{ vlan, roots:[{deviceId,hostname,bridgeId}], blocked:[{deviceId,hostname,ports}], storm, ports:[{deviceId,hostname,portId,portName,role:'root'|'designated'|'alternate',state:'forwarding'|'discarding'}] }] }`。

### 8.3 选路规则（对齐引擎 05_vrrp bestRouteTo / resolveRoute / routeLookup、10_ipv6 routeLookup6）
直连（接口 up）→ 路由表最长前缀，同长度取 pre 小的 → 只解析这一条（ifaceName 优先，其次下一跳所在直连网段，否则按路由表递归最多 4 层）；
解析不出来**不回退到次优路由**（与引擎一致）。主机：直连 → 网关（IPv6 用 ipv6.gw）。
VRRP：Master 的虚拟地址作为附加接口出现在 `l3Interfaces`（带 `vrrp:{vrid,role,priority}`），Backup 不列，所以只有 Master 应答。

### 8.4 IPv6
只做直连 + 路由表（与引擎 forward6 一致）：**不查 ACL、防火墙、NAT**；VLAN、Trunk、接口 down、二层不通的判定与 IPv4 相同。
地址一律规范化后比较（`common.normIp6`）。

### 8.5 数据包动画
- 广播事件新增 drop `code:'STP_BLOCKED'`（报文到阻塞口被丢弃，不是故障）与 `code:'LACP_DOWN'`。
- 广播 `summary.storm`（关闭 STP 后二层仍成环）、`summary.stpBlocked`。
- 单播支持 IPv6 目的；`build(topo, scenario, { stp:false })` 或 `scenario.stp:false` 关闭 STP 阻塞。

### 8.6 common 新导出
`isValidIp6, normIp6, toPrefix6, sameSubnet6, isValidAddr, familyOf, normAddr, withFamily, currentFamily, aggState, aggRole, stpState, stpBlocked, bridgeKey, vrrpMembers, vrrpMaster, vrrpBase, l3Interfaces6`；
`sameSubnet` 遇到 IPv6 地址自动按 IPv6 算；`l3Interfaces(idx, dev, fam?)` 第三个参数可选。

## 9. 第四批新增（2026-12-24，全部向后兼容）

### 9.1 拓扑新读取的字段
已有引擎字段（不新增）：`port.dhcp`（主机走 DHCP）、`vlanif/port.dhcpRelay = { enabled, servers[] }`、`dev.dhcp = { enabled, pools[] }`、
`dev.xcfg.g / blk / ifc`（扩展命令写下的配置行，含 snmp-agent / ntp-service / info-center / bfd / least active-linknumber / storm-control）、
`dev.cisco.snmp / ntp / ntpMaster / loghost / x.g`、`dev.aaa`、`dev.vty`。
**新增的可选字段**（引擎没有，UI 可选用；缺省都等于「没有」）：
```
Cable:  fault?: true | 'down'|'cut'|'flapping'|'crc'|'optic-down'|'peer-power-off'|其它字符串（'none'/'ok'/'up'/false 视为正常）
        down?: true                             同 fault:true
Device: bfdEnabled?: boolean                    全局 BFD（也认 xcfg 里单独一行 bfd；有 dev.bfd 时视为已开）
        bfd?: [{ name, peerIp, ifaceName?, localDisc?, remoteDisc?, commit?(缺省 true) }]   也认 xcfg 块「bfd <名> bind peer-ip <IP>」
        trunkLeast?: { [trunkId]: n }           聚合口活动成员下限（也认 xcfg.ifc['Eth-Trunk<N>'] 里 least active-linknumber N）
        igmpSnooping?: boolean                  只用于动画示意
Route:  trackBfd?: '<会话名>' | track?: 'bfd-session <会话名>' | bfd?: true（按下一跳找会话）
Port:   stormControl?: true | { broadcast?, multicast?, unicast? }   也认 xcfg.ifc[端口名] 里的 storm-control 行；只用于动画示意
```

### 9.2 排错
- 新故障码：`LINK_FAULT`（Finding.fault）、`AGG_DOWN`（Finding.agg = { hostname, trunkId, active, total, least, members:[{ name, up, reason, fault }] }）、
  `BFD_DOWN`（Finding.bfd = { name, peerIp, reason, reasonText, peer? }，Finding.route）。
  BFD reason：BFD_DISABLED | NOT_COMMITTED | NO_SESSION | BAD_PEER | PEER_NOT_FOUND | PEER_UNREACHABLE | NO_PEER_SESSION | PEER_DISABLED | PEER_NOT_COMMITTED | DISC_MISMATCH。
- 路由绑定的 BFD 会话 down → 该路由撤销，改用次优路由；没有可用路由才报 BFD_DOWN。
- 下一跳所在直连接口 down 时，NO_ROUTE 改报接口本身的原因（IF_DOWN / LINK_FAULT / LACP_DOWN / AGG_DOWN），并带 route。
- DiagnoseResult 新增 `alerts: [{ code, severity, direction, at, message, fix, agg?|bfd?,route? }]`：不影响连通的提醒。
  code：`AGG_MEMBER_DOWN`（warn，聚合口部分成员 down）、`BFD_ROUTE_WITHDRAWN`（info，BFD 撤销主路由走了备份）。
- 源是 DHCP 客户端（port.dhcp === true）且还没有地址时，diagnose 直接返回 DHCP 排错结论（多 `dhcp` 字段）。
- 新函数 `troubleshoot.diagnoseDhcp(topo, { src }) → { ok, obtained, summary, mode:'local'|'relay', relay?, server?, pool?, gateway?, findings }`；
  DHCP 故障码：DHCP_NO_SERVER、DHCP_RELAY_NOT_ENABLED、DHCP_RELAY_NO_SERVER、DHCP_RELAY_DHCP_DISABLED、DHCP_RELAY_UNREACHABLE、DHCP_SERVER_NOT_FOUND、
  DHCP_SERVER_DISABLED、DHCP_POOL_MISMATCH、DHCP_RELAY_NO_RETURN（Finding.dhcp = { relay, iface, giaddr, serverIp?, server?, pool?, inner?:{ code, detail } }）。
- 新函数 `troubleshoot.bfdView(topo) → { ok, sessions:[{ deviceId, hostname, name, peerIp, localDisc, remoteDisc, up, state, reason, reasonText, peer, drop }] }`。

### 9.3 配置体检（格式、严重级别、评分规则不变）
新 code（类别）：SNMP_WEAK_COMMUNITY（SNMP，读写 error / 只读 warn，多 community/access/reason）、SNMP_RW_COMMUNITY（SNMP，info）、
NTP_NOT_CONFIGURED（NTP，warn）、NTP_SERVER_UNKNOWN（NTP，info）、SYSLOG_NOT_CONFIGURED（Syslog，warn）、SYSLOG_DISABLED（Syslog，warn）、
SYSLOG_HOST_UNKNOWN（Syslog，info）、AAA_NOT_ENABLED（AAA，warn）、AAA_NO_LOCAL_USER（AAA，error）。
`opts.rules4:false` 关闭第四批规则；`rules2:false`（只看第一批）也一并关闭。「未配置」类只对受管设备报（见 HANDOFF 假设 E1）。

### 9.4 数据包动画：风暴防护示意
`build(topo, { type:'storm'|'stormguard', src, kind?:'broadcast'|'multicast', group?, vlan?, portId? })`：
- 第 0 帧：`emit` + `mark` 事件（mark：'stp-blocked' | 'stp-root' | 'storm-control'(limit) | 'igmp-snooping'）。
- 扩散帧：沿生成树正常 `move` / `receive`；到阻塞口为 `guard`（guard:'stp', code:'STP_BLOCKED'）。
- 最后一帧（illustrative:true）：每个阻塞口一个 `ghost`（若没有 STP 会回绕的示意，不复制）+ 一个 `guard` 结论（guard:'stp'|'none'|'none-needed'）。
- summary：`result:'guarded'|'storm-risk'|'no-loop'`、storm、stpBlocked、roots、stormControl、copies、illustrative:true。
旧的 unicast / broadcast 场景不变。

## 10. 第五批新增（2026-12-24，全部向后兼容）

### 10.1 拓扑新读取的字段
引擎已有、本批开始读：`dev.ipsec = { proposals[{name,enc,auth}], ikePeers[{name,remoteAddress,psk,version}], policies[{name,aclId,peerName,proposalName,ifaceName,applied}] }`；
`dev.xcfg.ifc[接口]` 里的 `qos car|lr inbound|outbound cir N`、`traffic-policy P inbound|outbound`、`ip binding vpn-instance X`；`dev.xcfg.blk` 里的 traffic classifier / behavior / policy、ip vpn-instance 块；`dev.dhcp.leases[{poolName}]`。
**新增可选字段**（引擎没有；不填等于没有）：
```
Port/Vlanif: qos?: { inbound?|outbound?: { cir?:kbps, deny?:true, match?:{ aclId } } }
             vrf?: '<vpn-instance>'（也认 vpnInstance）
             counters?: { inPackets?, outPackets?, inErrors?, outErrors?, crc?, flaps? }   duplex?/speed?（只用于修复建议）
Route:       vrf?: '<vpn-instance>'（缺省全局表）
Device:      vrfs?: ['A', …]
             type 'ap' | 'ac'（或 wlan.role）
             AC: wlan = { capwapSource: IP|接口名, authMode: 'mac'|'sn'|'none', aps: [{ mac?, sn?, name? }] }
             AP: wlan = { acIp?, mac?, sn?, state?: 'offline' }；地址用端口 ip 或 port.dhcp
DhcpPool:    option43?: 'AC 地址'（也认 acIp）；leases?: [...]
```
`type:'ap'` 按终端处理（HOST_TYPES 增加 'ap'）。

### 10.2 排错
- 新 query 参数：`rateKbps`（流量速率，算限速丢包用）、`dscp`（选队列）。也可放在 opts 里。
- 新故障码：`QOS_RATE_LIMIT`（CIR 为 0 时 error；超限部分丢包时 severity:'warn'，reachable 仍为 true）、`QOS_POLICY_DENY`、`VRF_ISOLATED`（Finding.vrf = { current, target, via:'connected'|'route'|'local' }，null 表示全局表）、
  `IPSEC_DOWN`（Finding.ipsec = { reason, reasonText, policy, iface, peer?, remote?, peerDevice?, inner? }）。
  IPSec reason：ACL_MISSING | PEER_MISSING | NO_REMOTE | NO_PSK | PEER_NOT_FOUND | NO_REVERSE_POLICY | PSK_MISMATCH | REMOTE_MISMATCH | VERSION_MISMATCH | PROPOSAL_MISSING | PROPOSAL_MISMATCH | UNDERLAY_DOWN；fix 按 reason 给。
- **reachable 改为「没有 error 级 Finding」**（以前是 findings 为空；只有新加的 warn 级 QoS Finding 会让两者不同）。
- DiagnoseResult 新增：`qos: [{ deviceId, hostname, iface, dir, cir, rateIn, rateOut, lossPct, queue, source, direction }]`、`lossPct`（串联估算）、`tunnels: [{ hostname, peerHostname, iface, peerIface, policy, peer, outer:{src,dst}, inner:{src,dst}, spi, proto, mode }]`。
- 转发事件新增 `qos`、`tunnel`（phase:'encap'|'decap'，encap 带 underlay 逐段事件）。
- `lookup(idx, dev, dst, vrf?)` 多一个可选参数；不传时与以前一样。

### 10.3 配置体检（格式、严重级别、评分不变）
新 code（类别）：WLAN_AP_OFFLINE（无线，error，多 reason/ac/inner；reason：REPORTED_OFFLINE | NO_AC | NO_LINK | NO_IP | NO_AC_ADDR | AC_NO_SOURCE | AC_UNREACHABLE | AUTH_FAIL）、
WLAN_AC_NO_SOURCE（无线，error）、DHCP_POOL_EXHAUSTED（DHCP，error）、DHCP_POOL_LOW（DHCP，warn；多 pool/capacity/used/waiting/usagePct/free）、
IF_ERRORS_HIGH（接口错误，错包率 ≥1% error，≥0.1% 或 CRC ≥100 warn；多 errors/crc/packets/errorPct）、IF_FLAPPING（接口错误，warn）。
opts：`rules5:false` 关闭；`dhcpWarnPct`（缺省 80）、`ifErrorPct`（缺省 1）。cfgcheck 现在会用 forward / troubleshoot（shell.html 里本来就先加载）。

### 10.4 数据包动画
unicast 场景新增参数 `rateKbps`、`dscp`；新事件：
- `encap { packetId, outerPacketId, at, proto, mode, spi, policy, inner, outer }` → 若干 `move { packetId: outerPacketId, layer:'tunnel', outer }` → `decap { packetId, outerPacketId, at, spi, inner, outer }`
- `queue { packetId, at, dir, queue:'EF'|'AFn'|'CSn'|'BE', cir, rateIn, rateOut, lossPct, source }`；超限时同一帧跟一个 `qdrop { packetId, parent, at, queue, lossPct, code:'QOS_RATE_LIMIT', reason }`（原报文继续）；CIR 0 / 策略 deny 时 `qdrop` 后接 `drop`。
- summary 新增 `tunnels`、`qos`、`lossPct`。

## 11. 第六批新增（2026-12-24，全部向后兼容）

### 11.1 拓扑新读取的字段
引擎已有、本批开始读：`dev.xcfg.bgp = { as, rid, peers: { ip: { as, multihop, connectIf } }, networks }`（route_plus / cisco_plus）、BGP 认证行 `peer X password …` / `neighbor X password …`（含 `dev.cisco.x.sec`）；
`port.portSec = { enabled, maxMac }`（引擎端口字段）、接口下 `port-security …` / `switchport port-security …` / `storm-control …`；LoopBack 接口（`virtual:true` 或 `cableId:'loopback'`）现在按「没 shutdown 就 up」处理。
**新增可选字段**（引擎没有；不填等于没有）：
```
Device:  mpls?: { lsrId, enabled?(缺省 true), ldp?(缺省 true), lspTrigger?: 'host'|'all' }   也认配置行 mpls lsr-id X / mpls / mpls ldp / lsp-trigger all
         dot1x?: { enabled, authMode?: 'radius'|'local', radius?: { server, key }, nasIp? }   也认 dot1x enable / dot1x system-auth-control
         radius?: { enabled, clients: [{ ip, key }], users: [{ user, password }] }           （RADIUS 服务器）
         终端 dot1x?: { user, password }                                                    （802.1X 客户端）
Port/Vlanif: mpls?: true | { enabled, ldp }                                                也认接口下 mpls / mpls ldp
         dot1x?: true | { enabled, guestVlan? }                                             也认接口下 dot1x enable / authentication dot1x / dot1x port-control auto
         portSecurity?: true | { enabled, maxMac }（与引擎 portSec 等价）
         transceiver?: { present?, type?, wavelength?, rxPower?(dBm), txPower?, rxLow?, rxHigh? }
```
SERVICE 新增 bgp(tcp 179)、ldp(tcp 646)、ike(udp 500)、radius(udp 1812)、capwap(udp 5246)、dhcp(udp 67)，ACL 能按端口匹配控制面报文。

### 11.2 排错
- `BGP_PEER_DOWN`：没有路由、且该设备跑 BGP、有邻居没建立时，把 NO_ROUTE 归因到 BGP（优先挑发布了覆盖目的网段的那个邻居）。Finding.bgp = { hostname, peerIp, peerHostname, localAs, peerAs, ebgp, state, reason, reasonText, fsm:[{ state, msg }], source?, inner? }。
  reason（前 7 个与引擎 route_plus 一致）：PEER_NOT_FOUND | PEER_NO_BGP | AS_MISMATCH | NO_BACK_PEER | BACK_AS_MISMATCH | NO_ROUTE | EBGP_MULTIHOP，
  以及真机补充：PEER_UNREACHABLE | BACK_UNREACHABLE（TCP 179 被 ACL/防火墙拦）| SOURCE_MISMATCH | PASSWORD_MISMATCH | RID_CONFLICT。fix 按 reason 给。
- `MPLS_LDP_DOWN` / `MPLS_LABEL_MISSING`：路径上连续的 MPLS 路由器组成 LSP 段，逐跳查 LDP（NO_LSR_ID | LSR_ID_NOT_LOCAL | GLOBAL_LDP_OFF | IF_MPLS_OFF | IF_LDP_OFF | LSR_ID_UNREACHABLE | LSR_ID_CONFLICT），再查出口 LSR 是否给 FEC 分标签（FEC_NOT_HOST）。
  缺省 severity:'warn'（流量退回 IP 转发仍通）；query.mpls === 'required'（或 opts.mpls）时为 error。Finding.mpls = { code, reason, reasonText, at, peer?, lsrId?, fec?, egress?, inner? }。
- `DOT1X_AUTH_FAIL`：终端所在接入口开了 802.1X（且交换机全局开）时先认证，失败丢在接入口。Finding.dot1x = { reason, reasonText, switch, port, server?, nasIp?, user?, guestVlan?, inner? }。
  reason：NO_SUPPLICANT | NO_RADIUS | RADIUS_NOT_FOUND | RADIUS_UNREACHABLE | RADIUS_NO_RETURN | RADIUS_DISABLED | NAS_NOT_CLIENT | KEY_MISMATCH | USER_NOT_FOUND | BAD_CREDENTIAL | SERVICE_TYPE。
- DiagnoseResult 新增 `mpls: { lsps: [{ ingress, egress, fec, hops, ops:[{ op:'push'|'swap'|'pop', hostname, label, inLabel?, outLabel? }], php }] }`。
- 转发事件新增 `label { op, at, label, inLabel, outLabel, fec }`。
- 新函数 `troubleshoot.bgpView(topo) → { ok, sessions: [{ …同 Finding.bgp, fix }] }`；forward 导出 bgpSession / bgpOf / mplsOf / dot1xCheck。

### 11.3 配置体检（格式、严重级别、评分不变）
新 code（类别）：PORT_SECURITY_DISABLED（端口安全，warn）、PORT_SECURITY_MAX_HIGH（端口安全，info，maxMac > 16）、
STORM_CONTROL_MISSING（风暴控制；reason STP_OFF warn、REQUIRED warn、INCONSISTENT info）、
OPTIC_NO_LIGHT（光模块，error）、OPTIC_RX_LOW（error 低于下限 / warn 余量 < 2 dB）、OPTIC_RX_HIGH（warn；超上限 3 dB 以上 error）、OPTIC_MISMATCH（warn）。
opts：`rules6:false` 关闭；`portSecurity:'required'`、`stormControl:'required'` 让所有接入口都必须配。
收光阈值缺省按模块类型：SR −11.1~2.4、LR −14.4~0.5、ER −15.8~−1、ZR −24~−7、SX −17~0、LX −19~−3，其它 −14~0.5 dBm；rxLow/rxHigh 可覆盖。

### 11.4 数据包动画
- unicast：`label { packetId, op, at, label, inLabel, outLabel, fec, stack }`，各占一帧，插在该跳上链路之前；`mpls:false` 关闭；summary 新增 `mpls`。
- 新场景 `build(topo, { type:'bgp', src, peer? })`：每帧一个 `bgp-state { at, peerIp, from, state }`，配 `bgp-msg { from, to, msg, error?, failed? }`，最后一帧 `bgp-result { state, established, reason }`；
  summary：`result:'established'|'down'`、state、reason、reasonText、states、ebgp；illustrative:true。

## 12. 第七批新增（2026-12-24，全部向后兼容）

### 12.1 新可选字段（引擎没有 IS-IS / VXLAN / 堆叠 / 版本 / 硬件状态，不填就等于没有）
```
Device:  isis?: { enabled?, net, level?: 'level-1'|'level-2'|'level-1-2'(缺省), ifaces?: { 接口名: 同下 } }
           也认配置行 isis <进程> / network-entity X / is-level …
         vxlan?: { sourceIp? | source?(接口名，如 LoopBack0), mode?: 'static'(缺省)|'evpn', vnis: [{ vni, vlan, peers?: [远端 VTEP 地址] }] }
         stack?: { domain, memberId, priority?(缺省 100), version?, mad?: { mode: 'none'|'direct'|'lacp'|'bfd' } }
         unsavedSince? / savedAt? / lastChangeAt?（ISO 时间或毫秒）   startup?: { current, next }   backup?: { enabled?, lastAt? }
         version?: 'V200R019C10SPC800' | { software, patch?(null 表示没打补丁), releaseDate?, eol?, eos? }   model?
         hardware?: { power: [{ slot, state }], powerSlots?, fans: [{ id, state }], temperature: { current, warn?(60), alarm?(75) } }
           state 取 normal/ok/supply 为正常；abnormal/fault/failed/down/alarm/… 为故障；absent 为不在位（风扇按故障算）
Port/Vlanif: isis?: true | { enabled, circuitType?: 'p2p'|'broadcast', passive?, level?, auth?: { mode, key } }
           也认接口下 isis enable / isis circuit-type p2p / isis silent / isis circuit-level … / isis authentication-mode …
         stack?: true（堆叠口）；mtu?（IS-IS MTU 比对、VXLAN 底层 MTU 提醒）
Cable:   stack?: true（堆叠线；也可两端口 stack:true）
```
SERVICE 新增 vxlan(udp 4789)。

### 12.2 排错
- `ISIS_ADJ_DOWN`：没有路由且该设备跑 IS-IS 时（在 BGP 归因之后），沿物理拓扑找到直连目的网段的设备，路上第一条没起来的邻接就是原因。
  Finding.isis = { hostname, iface, peerHostname, peerIface, state:'Down'|'Init', reason, reasonText, side?, sysId?, levels?, areas?, mtu? }。
  reason：LINK_DOWN | NOT_ENABLED | IF_NOT_ENABLED | NO_NET | PASSIVE | SUBNET_MISMATCH | CIRCUIT_MISMATCH | SYSTEM_ID_DUP | LEVEL_MISMATCH | AREA_MISMATCH | AUTH_MISMATCH | MTU_MISMATCH。
- `VXLAN_DOWN`：同网段的两台终端二层不通、且至少一边有 VTEP 时按 VXLAN 推演。Finding.vxlan = { reason, reasonText, at, vtep?, peerVtep?, vni?, peerVni?, side?, missing?, inner? }。
  reason：NO_LOCAL_VTEP | NO_REMOTE_VTEP | SAME_VTEP | VNI_MISMATCH | NO_SOURCE | PEER_LIST | UNDERLAY_DOWN。通了时 DiagnoseResult 新增 `vxlans: [{ vtep, peerVtep, vni, outer:{src,dst,udp}, inner, minMtu, mtuLow }]`；
  底层 MTU < 1550 时多一条 `VXLAN_MTU`（warn，不影响 reachable）。转发事件新增 `vxlan { phase:'encap'|'decap', at, vxlan, underlay? }`。
- `STACK_SPLIT`（error，排在 findings 最前）/ `STACK_DEGRADED`（warn）：路径经过的设备属于有问题的堆叠时报出。Finding.stack = stackState 结果：
  { domain, members, links:[{ a, aPort, b, bPort, up, reason }], groups:[{ members, master }], split, mad, dualMaster, recovery:[成员名], degraded, idConflict, versionMismatch, reason }，
  reason：DUAL_MASTER | MAD_RECOVERY | MEMBER_ID_CONFLICT | VERSION_MISMATCH | DEGRADED。
- 新函数 `troubleshoot.isisView(topo) → { ok, adjacencies }`、`troubleshoot.stackView(topo) → { ok, stacks }`；forward 导出 isisOf / isisAdj / isisLinks / vxlanBridge / stackOf / stackState。

### 12.3 配置体检（格式、严重级别、评分不变）
- 类别「配置未保存」（第一批 CONFIG_UNSAVED 不变）新增：CONFIG_UNSAVED_LONG（超过 unsavedHours，缺省 24 小时，报 warn；超过 7 天报 error）、CONFIG_STARTUP_MISMATCH（warn）、CONFIG_NO_BACKUP（info；设备有 backup 字段或 opts.backup:'required' 时检查，备份超过 backupDays 缺省 30 天）。
- 类别「软件版本」：VERSION_EOL（error）、VERSION_OLD（warn；低于基线，或发布超过 versionMaxYears 缺省 5 年）、VERSION_INCONSISTENT（info，同 model）、PATCH_MISSING（info，VRP 且 patch:null）。
  缺省基线 { vrp:'V200R019C10', ios:'15.2(4)', comware:'7.1.064' }，可用 opts.versionBaseline 覆盖。
- 类别「电源/风扇」：POWER_FAULT（还有正常电源报 warn，没有报 error）、POWER_NO_REDUNDANCY（warn）、FAN_FAULT（部分 warn / 全部 error）、TEMP_HIGH（warn / error）。
- opts：`rules7:false` 关闭；`now`（判断时间，缺省当前时间）。

### 12.4 数据包动画
- unicast：VXLAN 用 `encap { proto:'vxlan', vni, inner, outer, headers:[4 层], overhead:50 }`，外层 `move { layer:'tunnel', vni }` 沿底层移动，`decap { proto:'vxlan' }`；summary 新增 `vxlans`。
- 新场景 `build(topo, { type:'stack', domain? | src?, rounds?: 1~5(缺省 2) })`：每轮一帧 `hb`（每根正常堆叠线双向）/ `hb-lost`；然后 `stack-elect`（每组一个），
  配了 MAD 且分裂时加一帧 `mad`，最后 `stack-result { split, dualMaster, recovery, degraded, reason }`。summary：result 'ok'|'degraded'|'split'、masters、dualMaster、recovery、mad、linksUp、linksDown；illustrative:true。
