# HANDOFF · NEX_DIAG 诊断模块（排错模式 / 配置体检 / 数据包动画）

最后更新：2026-12-24（北京时间）· 作者：小哈（Hark）· 第七批（含第二至六批，未集成的六批一起交）
源码依据：GitHub 公开仓库 maqiang586/xunjiJH 最新（a1a1ac3「第十一批」），只读参考，未提交任何改动。

## 00000. 第七批摘要（本次新增；第六批见第 0000 节）
四项全部完成：
1. **排错补三类故障**（引擎没有这三块，都以新的可选字段定义，见 INTERFACE 第 12 节）：
   - IS-IS：逐条直连邻接查 12 种原因（链路、启用、NET、silent、网段、网络类型、System ID、级别、区域、认证、MTU）。没有路由时，沿物理拓扑找到第一条没起来的邻接，报 `ISIS_ADJ_DOWN`；新增 `isisView()`。
   - VXLAN：同网段的两台终端跨 VTEP 时，查 VNI 映射、NVE 源地址、静态头端复制列表、底层 UDP 4789 可达，报 `VXLAN_DOWN`（7 种原因）。通了时走隧道并列出 `vxlans`，底层 MTU 小于 1550 时提醒 `VXLAN_MTU`。
   - 堆叠：按堆叠线连通性分组。分裂时有 MAD 就是 Recovery，没有 MAD 就是双主；还查成员 ID 冲突、版本不一致，报 `STACK_SPLIT`（作为根因排在最前），只剩单链时报 `STACK_DEGRADED`；新增 `stackView()`。
2. **体检补规则**：
   - 配置未保存：在第一批 CONFIG_UNSAVED 基础上补充，不重复报。新增未保存超时（`CONFIG_UNSAVED_LONG`）、下次启动文件不一致、备份过期。
   - 软件版本：已停止维护、低于基线或发布超过 5 年、同型号版本不一致、没打补丁。基线覆盖 VRP、IOS、Comware 三种写法。
   - 电源/风扇：电源故障（还有冗余报 warn，没有冗余报 error）、无冗余、风扇故障、温度过高。
   - `rules7:false` 可关。
3. **动画补帧**：
   - VXLAN 封装帧带四层头和 50 字节开销，外层报文沿底层移动，到对端解封装。
   - 新场景 `type:'stack'` 画堆叠心跳：hb、hb-lost、各组选主、MAD 检测、最终结果。
4. **回归**：新增 62 个用例（faults7 27、cfgcheck7 21、anim7 14），前六批 458 不回退。

验收（都真实跑过）：
- `node test/run_all.js` → 退出码 0：107/107、79/79、81/81、66/66、62/62、63/63、62/62，合计 520/520，浏览器冒烟通过。
- `node demo.js` → 退出码 0。
- 仓库 a1a1ac3 + 本包 diag/，`python3 build.py`，`node test/diag_int.js` → 退出码 0，82/84（只差 acl-return 2），未解释 0，出错 0。
- `node test/engine_compare.js` → 退出码 0：IPv6 2/2、VRRP 1/1、STP 根桥 20/20、IPSec 2/2、BGP 邻居 10/10。

第七批改动：diag/forward.js、troubleshoot.js、cfgcheck.js、packetanim.js；test/fixtures.js（isisTopo、isisBreak、vxlanTopo、stackTopo）、run_all.js；新增 test/faults7|cfgcheck7|anim7.test.js；demo.js；INTERFACE 第 12 节。

第七批假设（待确认）：
- H1 IS-IS 只看直连三层口（不含 Vlanif 跨交换机的邻接），不模拟 DIS 选举、LSP 泛洪和路由计算；路由仍由 dev.routes 提供，包只做归因。
- H2 Level 规则：两端级别取交集；Level-1 还要求区域相同。广播口要求两端同网段（华为 p2p 也一样，除非配 peer-ip-ignore，这一项本批没做）。
- H3 VXLAN 只做二层 VXLAN（同网段跨 VTEP），不做分布式网关 / 三层 VNI。EVPN 模式视为控制面正常，只查 VNI、源地址和底层。
- H4 堆叠成员在拓扑里是独立的设备，按 stack.domain 归组；堆叠口按 trunk 透传业务 VLAN。选主规则：优先级高者为主，同优先级时成员 ID 小者为主；MAD 生效时保留优先级最高那组。
- H5 堆叠问题只在路径经过该堆叠的成员时报；整体状态用 stackView 查看。
- H6 版本基线是缺省的保守值，实际按主人或厂商推荐版本用 versionBaseline 覆盖。
- H7 电源、风扇、温度只读给定的状态字段，不模拟 DDM 采样。

第七批没做：IS-IS 路由计算 / 路由渗透 / DIS；VXLAN 三层网关、EVPN 路由类型；堆叠成员故障切换的业务影响时长；风扇转速阈值。

---

## 0000. 第六批摘要（本次新增；第五批见第 000 节）
四项全部完成：
1. **排错补三类故障**：
   - BGP：邻居状态按引擎 route_plus 的 7 条规则判断，另补 5 项真机检查：TCP 179 双向可达、源地址与对端 peer 地址一致（connect-interface）、认证密码、Router ID 冲突。没有路由时归因到没建立的邻居，报 `BGP_PEER_DOWN`，附状态机路径和修复建议；新增 `bgpView()`。
   - MPLS：路径上连续的 MPLS 路由器逐跳查 LDP（7 种原因）以及 FEC 标签分配（缺省 host 触发），分别报 `MPLS_LDP_DOWN` / `MPLS_LABEL_MISSING`。缺省按 warn 报（流量退回 IP 转发），`mpls:'required'` 时按 error；LSP 正常时列出 push/swap/pop 和标签值（PHP）。
   - 802.1X：终端所在接入口开了 802.1X 时，先查客户端，再查 RADIUS（可达、回程、服务、NAS 客户端、共享密钥、用户、密码）或本地用户，报 `DOT1X_AUTH_FAIL`（11 种原因）。目的终端没认证时，在回程报出。
   - 顺带：LoopBack 虚拟接口按 up 处理；ACL 能按 BGP/LDP/IKE/RADIUS/CAPWAP/DHCP 端口匹配。
2. **体检补规则**：
   - 端口安全：同交换机部分接入口开了、其余没开时报 warn，`portSecurity:'required'` 时全部接入口都报；802.1X 也算有接入控制；maxMac 过大报 info。
   - 风暴控制：关了 STP 又有多条互联链路时报 warn，接入口配置不一致报 info，`required` 时报 warn。
   - 光模块：无光、收光过低（含余量不足）、过载、两端类型或波长不匹配；cable.fault=optic-down 也算无光。
   - `rules6:false` 可关。
3. **动画补帧**：MPLS `label`（push/swap/pop，插在该跳出发之前）；新场景 `type:'bgp'`，画状态机，每帧有 `bgp-state` 和 `bgp-msg`（SYN、OPEN、KEEPALIVE、NOTIFICATION），最后一帧是 `bgp-result`。
4. **回归**：新增 63 个用例（faults6 29、cfgcheck6 20、anim6 14），前五批 395 不回退；engine_compare 新增 BGP 对照（用引擎 CLI 在一对直连华为路由器上现场配 6 组场景，10/10 一致）。

验收（都真实跑过）：
- `node test/run_all.js` → 退出码 0：107/107、79/79、81/81、66/66、62/62、63/63，合计 458/458，浏览器冒烟通过。
- `node demo.js` → 退出码 0。
- 仓库 a1a1ac3 + 本包 diag/，`python3 build.py`，`node test/diag_int.js` → 退出码 0，82/84（只差 acl-return 2），未解释 0，出错 0。
- `node test/engine_compare.js` → 退出码 0：IPv6 2/2、VRRP 1/1、STP 根桥 20/20、IPSec 2/2（都走隧道）、BGP 邻居 10/10（CLI 场景，实验 static）。

第六批改动：diag/common.js（isVirtualPort、stormControlOf 从 packetanim 挪过来）、forward.js、troubleshoot.js、cfgcheck.js、packetanim.js；test/fixtures.js（bgpTopo、bgpBreak、mplsTopo、dot1xTopo、loop）、run_all.js、engine_compare.js；新增 test/faults6|cfgcheck6|anim6.test.js；demo.js；INTERFACE 第 11 节。

第六批假设（待确认）：
- G1 端口安全 / 风暴控制「未配置」不对所有接入口一刀切，只在同交换机配置不一致、关了 STP 有环路风险，或 opts 要求 required 时才报；否则教学拓扑每个 PC 口都会报。
- G2 BGP 比引擎多查 TCP 可达、源地址、密码、Router ID；现有 CLI 场景 10/10 一致。如果有实验故意用 LoopBack 建邻居却不配 connect-interface，包会比引擎更严格。
- G3 BGP 状态机只是示意，不模拟定时器、重传、碰撞检测；失败停留的状态按常见现象取（TCP 不通停 Active，OPEN 被拒回到 Idle）。
- G4 MPLS 只做 LDP 加 PHP（隐式空标签 3），标签值是按设备和 FEC 算出的稳定伪随机数；不做 RSVP-TE、L3VPN 双层标签、标签保留模式。FEC 用目的地址显示。
- G5 MPLS 问题缺省按 warn 报（不影响 reachable），需要标签的业务用 mpls:'required'。
- G6 802.1X 只做端口模式下的认证结果，不模拟 EAP 报文交互、MAC 旁路、动态 VLAN 下发；广播扩散（flood）不受 802.1X 影响。
- G7 光模块阈值用常见厂商规格的近似值，可用 rxLow/rxHigh 覆盖。

第六批没做：BGP 路由策略、路由反射器、联盟；MPLS L3VPN / TE；802.1X 动态 VLAN、MAB、Portal；DDM 温度、电压、偏置电流告警。

---

## 000. 第五批摘要（本次新增；第四批见第 00 节）
四项全部完成：
1. **排错补三类故障**：
   - QoS：读 port.qos 和接口下的 qos car/lr、traffic-policy（classifier if-match acl/any/dscp → behavior car cir / deny）。给了流量速率（query.rateKbps）时算丢包比例：超限部分丢包 → `QOS_RATE_LIMIT`（warn，仍可达，summary 写丢包率）；CIR 0 → error；behavior deny → `QOS_POLICY_DENY`。
   - VRF：接口按 vrf / ip binding vpn-instance 分表，路由按 route.vrf 分表；目的只在别的 VRF 里（直连、路由或本机接口）→ `VRF_ISOLATED`，写明两个 VRF。
   - IPSec：对齐引擎 06_ipsec（感兴趣流命中后直达对端），再补真机必需的检查：PSK 一致、对端 remote-address 指回本端、IKE 版本、安全提议算法一致、公网底层可达。12 种原因，修复建议一一对应 → `IPSEC_DOWN`；隧道通时结果里列出 tunnels（内外层地址、SPI）。
2. **体检补规则**：无线 AP 未上线（8 种原因：离线记录、没 AC、没接线、拿不到地址、找不到 AC 地址/option 43、AC 没 CAPWAP 源、到 AC 不通、白名单认证失败）、AC 没配 CAPWAP 源；DHCP 地址池耗尽 error / 使用率 ≥80% warn（容量扣网关和 excluded，用量 = 租约 + 还在等地址的客户端）；接口错包率高、链路震荡。`rules5:false` 可关。
3. **动画补帧**：VPN `encap` → 外层报文沿公网 `move(layer:tunnel)` → `decap`；QoS `queue` + `qdrop`（按 DSCP 选 EF/AF/CS/BE 队列，原报文继续）。
4. **回归**：新增 62 个用例（faults5 26、cfgcheck5 22、anim5 14），前四批 333 不回退；engine_compare 新增 IPSec 对照。

验收（都真实跑过）：
- `node test/run_all.js` → 退出码 0：107/107、79/79、81/81、66/66、62/62，合计 395/395，浏览器冒烟通过。
- `node demo.js` → 退出码 0。
- 仓库 a1a1ac3 + 本包 diag/，`python3 build.py`，`node test/diag_int.js` → 退出码 0，82/84（只差 acl-return 2），未解释 0，出错 0。
- `node test/engine_compare.js` → 退出码 0：IPv6 2/2、VRRP 1/1、STP 根桥 20/20、IPSec 2/2（2 条都走了隧道）。

第五批改动：diag/common.js（ifcLines/ifVrf/routeVrf/vrfDefined，HOST_TYPES 加 ap，三层接口带 vrf）、forward.js、troubleshoot.js、cfgcheck.js（依赖加 forward/troubleshoot）、packetanim.js；test/fixtures.js（ipsecTopo、wlanTopo）、run_all.js、engine_compare.js；新增 test/faults5|cfgcheck5|anim5.test.js；demo.js；INTERFACE 第 10 节。
**行为变化（请 H 注意）**：diagnose 的 reachable 改为「没有 error 级 Finding」。只有新加的 warn 级 QoS Finding 会受影响，前四批用例不变。

第五批假设（待确认）：
- F1 QoS 只按 CIR 算稳态丢包比例，不模拟 CBS 突发、令牌桶时序、队列调度权重；队列只按 DSCP 命名，用于展示。
- F2 VRF 不做路由泄露、MP-BGP、RD/RT；只要接口和路由的 VRF 不一致就隔离。
- F3 IPSec 比引擎多查 PSK / remote-address / 版本 / 提议 / 底层可达。现有实验 2/2 一致；如果有实验故意只配一半，包会比引擎更严格。
- F4 IPSec 不做 NAT 穿越，也不模拟 IKE 两阶段时序和 SA 生命周期。
- F5 AP/AC 是新的可选设备类型。AP 用 DHCP 时，到 AC 的可达性从地址池网关出发推演。
- F6 地址池用量只算租约数加还在等地址的 DHCP 客户端，不看租期是否到期。
- F7 接口错误阈值：≥1% 报 error，≥0.1% 或 CRC ≥100 报 warn，flaps ≥5 报震荡；opts.ifErrorPct 可调。

第五批没做：VRF 路由泄露与 MPLS VPN、IPSec 野蛮模式 / NAT-T / GRE over IPSec、QoS 队列调度（WFQ/PQ）的实际排队效果、无线射频与漫游、DHCP 租期老化。

---

## 00. 第四批摘要（本次新增；第三批见第 0 节，第二批见第 1 节起）
四项全部完成：
1. **排错补三类故障**：
   - 链路故障 `LINK_FAULT`：读新可选字段 cable.fault / cable.down（两端都没 shutdown 但物理断了）。
   - BFD：会话状态逐条算（全局开关、commit、peer 可达、对端会话、描述符交叉一致）；路由绑定的会话 down 时撤销该路由、走次优，提醒 `BFD_ROUTE_WITHDRAWN`；没有可用路由时报 `BFD_DOWN`。新增 `bfdView()`。
   - 聚合口成员 down：全部成员 down（原因不全是 LACP）或低于 least active-linknumber 时报 `AGG_DOWN`，列出每个成员的原因；部分成员 down 但还通时提醒 `AGG_MEMBER_DOWN`。
   - DHCP 中继：新增 `diagnoseDhcp()`，规则对齐引擎 14_dhcp，9 个故障码（未启用中继、没 server-ip、中继没 dhcp enable、到服务器不通、服务器不存在、服务器没开 DHCP、地址池网段不对、没有回程）；diagnose 遇到没拿到地址的 DHCP 客户端直接给结论。
   - 顺带：下一跳所在直连接口 down 时改报接口本身的原因（原来报 NO_ROUTE）。
2. **体检补规则**：SNMP 弱团体字（读写 error、只读 warn，读写强团体字 info）、NTP 未配置/服务器不在拓扑、Syslog 未配置/被关闭/服务器不在拓扑、AAA 未启用/AAA 无本地用户。格式、严重级别、评分沿用；`rules4:false` 可关。
3. **风暴防护示意帧**：`build(topo, { type:'storm', kind:'broadcast'|'multicast' })`，标阻塞口、根桥、风暴抑制口、IGMP Snooping；阻塞口画 ghost 虚影；STP 全关仍成环时提示 storm-risk。只示意，不复制报文。
4. **回归**：新增 66 个用例（faults 29、cfgcheck4 21、storm 16），前三批 267 不回退。

验收（都真实跑过）：
- `node test/run_all.js` → 退出码 0：第一批 107/107、第二批 79/79、第三批 81/81、第四批 66/66，合计 333/333，浏览器冒烟通过。
- `node demo.js` → 退出码 0。
- 仓库：本包 diag/ 换进 xunjiJH a1a1ac3，`python3 build.py`，`node test/diag_int.js` → 退出码 0，一致 82/84（只差 acl-return 2），未解释 0，出错 0。
- `node test/engine_compare.js`（在 xunjiJH/test 下运行）→ 退出码 0，IPv6 2/2、VRRP 1/1、STP 根桥 20/20。

第四批改动文件：diag/common.js、forward.js、troubleshoot.js、cfgcheck.js、packetanim.js；test/fixtures.js（bfdTopo、relayTopo、cableOf；hardened 补 NTP/日志服务器配置）、run_all.js；新增 test/faults|cfgcheck4|storm.test.js；demo.js；INTERFACE.md 第 9 节。

第四批假设（待确认）：
- E1 NTP/Syslog/AAA「未配置」只对受管设备报（配了远程登录或 SNMP/NTP/Syslog 任一项），否则每台裸设备都会报，教学拓扑噪声太大。
- E2 SNMP 弱团体字：默认词表（public/private 等）+ 复用弱口令判定；cipher 密文不判。
- E3 cable.fault / bfd / trunkLeast / stormControl / igmpSnooping 是新可选字段，引擎还没有；不填时行为与第三批完全一样。
- E4 BFD 只做单跳静态会话（描述符两端交叉一致即 up），不模拟检测时间、echo、多跳。
- E5 DHCP 服务器没有回程按失败报（引擎会分配地址但提示真机拿不到，这里按真机）。
- E6 中继要求中继设备 dhcp enable（与引擎 findDhcpServer 一致）。
- E7 组播在 VLAN 内按广播扩散；IGMP Snooping 只打标记不裁剪。

第四批没做：BFD 检测时间/echo/多跳、BFD 联动 OSPF/VRRP；DHCP Option 82、DHCP Snooping；SNMPv3 用户强度；storm-control 限速数值效果；真正的风暴复制模拟（按要求不做）。

下一步：① H 集成第二至四批（覆盖 nex_diag/diag/，复跑 diag_int 与 engine_compare）；UI 可展示 findings[].agg/bfd/dhcp、alerts，加 DHCP 排错、BFD 视图入口和「风暴防护」动画场景；② 主人定回程 ACL；③ 如果 UI 要演示拔线，给 cable 加 fault 字段即可。

---

## 0. 第三批摘要（本次新增，原第二批内容见第 1 节起）
五项全部完成：
1. **VRRP**：Master 选举（优先级、同优先级比接口 IP、接口 up、虚拟地址同网段，与引擎 05_vrrp 一致）；只有 Master 应答虚拟地址；Master 失效 Backup 接管。体检不再把虚拟地址误报为网段重叠，DHCP 网关写虚拟地址不误报。
2. **动态路由表**：OSPF/RIP/BGP 路由由引擎写进 dev.routes，包按引擎规则选：最长前缀 → 同长度 pre 小 → 只解析最优一条（出接口名、直连下一跳、递归最多 4 层），不可达不回退；l2only 交换机的 Vlanif 不当网关。路径里标出 via=ospf/rip/bgp 和路由信息。
3. **IPv6**：直连 + 路由表，地址规范化，主机 ipv6.gw，非主机需 ipv6Enabled；不做 ACL/防火墙/NAT（与引擎 forward6 一致）；排错、动画都支持，双栈互不影响。
4. **聚合口 LACP 状态**：成员口协商规则与 cisco_plus.js NEX_AGG.memberUp 一致；协商失败报 `LACP_DOWN`（两端模式 + 原因）；广播里也标出来。
5. **STP 阻塞计算**：逐 VLAN 选根、算根端口/指定端口/替代端口；转发和广播都避开阻塞口（`stp:false` 可关）；Eth-Trunk 算一条链路；关闭 STP 的交换机当共享网段处理，全关仍成环时标风暴；新增 `troubleshoot.stpView()`。

验收（都真实跑过）：
- `node test/run_all.js` → 退出码 0：第一批 107/107、第二批 79/79、第三批 81/81，合计 267/267，浏览器冒烟通过。
- `node demo.js` → 退出码 0。
- 仓库真实页面：本包 diag/ 换进 xunjiJH a1a1ac3，`python3 build.py`，`node test/diag_int.js` → 退出码 0，一致 82/84，已知差异只剩 acl-return 2，未解释 0，出错 0。
- 新增 `test/engine_compare.js`（在 xunjiJH/test 下运行，需 jsdom）→ 退出码 0：IPv6 2/2、VRRP Master 1/1、STP 根桥 20/20 与引擎一致；现有实验里没有聚合口，LACP 0/0（规则逐条照抄引擎，并有 15 个单测）。

第三批改动文件：diag/common.js、diag/forward.js、diag/troubleshoot.js、diag/packetanim.js、diag/cfgcheck.js（两处防误报）；test/fixtures.js（vrrpTopo、v6Topo、lacpTopo、stpTopo）、test/run_all.js；新增 test/vrrp|routing|ipv6|lacp|stp.test.js、test/engine_compare.js；demo.js；INTERFACE.md 第 8 节。

第三批假设（待确认）：
- D1 VRRP 不模拟抢占延时、认证、接口跟踪；preempt 字段只读不影响（引擎也只用优先级 + 接口状态）。
- D2 STP 桥 ID = (优先级, dev._mac 或 dev.mac，缺省设备 id)；路径代价按跳数，不按带宽。
- D3 STP 端口角色按标准规则算（根端口比上游桥 ID、端口名）；引擎 13_stp 用 BFS 顺序且只用于显示，个别平局时阻塞口位置可能和引擎显示不同，根桥一致。
- D4 关闭 STP 的交换机会转发 BPDU（当共享网段），所以只要环上还有开 STP 的交换机就不算风暴。
- D5 IPv6 不查 ACL/防火墙/NAT；IPv6 回程同样查（与 IPv4 一致）。
- D6 最优路由下一跳不可达时不回退次优（与引擎一致，真机静态路由同理）。

第三批没做：VRRP 抢占延时/跟踪、OSPF 邻居/LSDB 级诊断（只用引擎算好的路由表）、IPv6 ACL/NAT64/邻居发现细节、MSTP 实例映射（按 VLAN 各算一棵）、STP 按带宽计算代价。

下一步先改什么：① H 集成两批（覆盖 nex_diag/diag/，复跑 diag_int.js 与 engine_compare.js）；可在弹窗展示 `path[].via/route`、`findings[].lacp`，并加一个 STP 视图入口调用 `stpView`；② 主人定回程 ACL；③ 引擎若要让 ping 也避开 STP 阻塞口/检查 LACP，可直接复用包里的规则。

---
## 1. 做到哪
第一批（已集成，第十批）：三个模块 + 共用转发推演 + 107 用例。
第二批（本包）四项全部完成：
1. 防火墙安全策略 `FW_POLICY_DENY`：入/出接口不在区域、deny 策略、缺省 deny，带区域、策略名、接口定位；回程按会话放行（可关）。
2. NAT：源转换（Easy IP / 地址池）、NAT Server 目的转换、回程还原；`NAT_DENY` 三种原因；转换前后地址写进结果和动画事件。接口与原 forward.trace 兼容（只加字段）。
3. 体检补规则：SSH 4 条、Telnet 3 条、STP 5 条、DHCP 8 条，沿用原报告格式和严重级别。
4. 回归扩充：新增 79 个用例（防火墙 20、NAT 21、体检新规则 32、ACL 缺省 deny 6），原 107 个全部通过。
另：包内 ACL 缺省改成 deny（与引擎、集成层一致），动画也透传 `aclDefault`。

改动文件：diag/common.js（isPrivateIp、ownerOfIp 认 nat server 公网地址）、diag/forward.js（防火墙、NAT、缺省 deny）、diag/troubleshoot.js（新故障码、回程 NAT/会话）、diag/cfgcheck.js（四类规则、users 含 null 的健壮性修复）、diag/packetanim.js（nat 事件、aclDefault）；test/fixtures.js（新增 fwTopo、natTopo；hardened 补 SSH 与根桥）、test/troubleshoot.test.js（两条 ACL 补末尾 permit，断言不变）、test/run_all.js；新增 test/fw.test.js、test/nat.test.js、test/cfgcheck2.test.js、test/acldefault.test.js；demo.js；INTERFACE.md 第 7 节。

## 2. 验收过哪些（都真实运行过，原文见 test_output.txt / demo_output.txt）
- `node test/run_all.js` → 退出码 0：第一批 107/107，第二批 79/79，合计 186/186，浏览器全局加载冒烟通过。
- `node demo.js` → 退出码 0。
- **在仓库真实页面里核对**（把本包 diag/ 换进 xunjiJH 最新代码，`python3 build.py` 后跑仓库的 `test/diag_int.js`）：
  - 替换前（第一批包）：排错与引擎真 ping 一致 73/84，已知差异 acl-return 2、fw-nat 7、private-src 2，结论「通过」。
  - 替换后（本包）：一致 **82/84**，已知差异只剩 **acl-return 2**（回程 ACL，按约束不改），未解释差异 0，出错 0，ACL 默认拒绝三项 true，结论「诊断集成：通过」，退出码 0。
  - 说明：diag_int.js 里 fw-nat、private-src 两类差异已消失，H 可以把这两类从「已知差异」说明里去掉。

## 3. 没做哪些
- 没改回程 ACL 基线：包仍查回程接口 ACL，引擎 ping 只查去程（待主人定）。
- 防火墙：没做 ASPF / 应用层、地址集/服务集对象、按端口号的自定义服务；会话只按「去程放行过的防火墙」整体放行，不按五元组。
- NAT：没做 NAT 端口号（PAT 端口）细分、twice NAT、思科 ASA object NAT 的单独语义；nat server 不区分协议/端口（与引擎一致）。
- 体检：没做 SSH RSA 密钥是否生成、STP 根桥实际计算、DHCP 中继（dhcp relay）专项检查。
- 不改 UI、不做集成：diag_ui.js 不需要改也能用；如要展示 NAT 前后地址、防火墙区域，需要 H 在弹窗里读 `findings[].fw / .nat` 和 `nat[]`。

## 4. 假设（待 H / 主人确认）
- A3（已按主人定改）ACL 未命中 = deny，包内缺省即 deny；绑定不存在的 ACL 仍放行（与引擎一致）。
- A7 防火墙回程按会话放行（真机有状态）；`fwStateful:false` 可改成无状态。
- A8 回程不做「私网源出公网须 NAT」丢弃（引擎 ping 只查去程 NAT，否则 srv-dns 实验会出现 2 处误报）。
- A9 NAT ACL 判定按「有 permit 规则命中」（与引擎一致，不看 deny 规则顺序）。
- A10 安全区域成员按接口名精确匹配，同时认物理口名和三层接口名（Vlanif 名）。
- B6 local-user 没写 service-type 时按 telnet（引擎新建用户的缺省）。
- B7 STP 关闭只在二层有环路时报 error，否则 warn；Eth-Trunk 成员链路不算环路。
- B8 DHCP 网关不是本机接口地址报 warn（中继场景可忽略）。
- 其余第一批假设（A1、A2、A4、A6、B1–B5、C1）不变；A5 已由 H 确认动态路由在 dev.routes 里，无需改。

## 5. 下一步先改什么（按顺序）
1. H 集成：用本包 diag/ 覆盖仓库 nex_diag/diag/，跑 `test/diag_int.js`（应 82/84、已知差异只剩 acl-return 2）；diag_int.js 的已知差异表可去掉 fw-nat、private-src。
2. 主人定回程 ACL：若引擎 ping 改成也查回程，acl-return 2 条自然一致；若决定包不查回程，改 troubleshoot.diagnose 回程 trace 传一个跳过 ACL 的开关即可（一处）。
3. 防火墙补地址集/服务集与端口号服务（forward.fwCheck）。
4. 体检补 SSH 密钥、DHCP 中继规则。

## 6. 验收标准
- `node test/run_all.js` 退出码 0：第一批 107/107 不回退，第二批全部通过，浏览器冒烟通过。
- `node demo.js` 退出码 0。
- 三个模块单独 require 能跑，不依赖 DOM/UI；任何异常输入只返回 `{ ok:false, error }`。
- 集成后：仓库 `test/diag_int.js` 通过，未解释差异 0；原有回归（run.js 33/33、scenes.js 10/10、ui_check.js、e2e）不变。

## 7. 自测命令
```
node test/run_all.js        # 全部回归 + 统计
node test/fw.test.js        # 单套件：fw / nat / cfgcheck2 / acldefault / troubleshoot / cfgcheck / packetanim
node demo.js                # 独立样例
cd <xunjiJH>/test && node <本包>/test/engine_compare.js ../dist/网络设备模拟器.html   # 与引擎对照（可选）
```
环境：Node 22.24.0，无第三方依赖。
