/* NEX_DIAG · troubleshoot（排错模式）
 * diagnose(topo, query, opts) —— 从源到目的逐跳推演（含回程），定位第一处故障并给出修复建议。
 * 覆盖：接口 down、VLAN 不一致、网关/路由缺失、ACL 拦截（另有：目的不存在、没有连线、路由环路）。
 * 只读，不改设备，不依赖 UI；任何输入都不抛异常，错误以 { ok:false, error } 返回。
 */
(function (root, factory) {
  const C = typeof require === 'function' ? require('./common') : root.NEX_DIAG.common;
  const F = typeof require === 'function' ? require('./forward') : root.NEX_DIAG.forward;
  const mod = factory(C, F);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.NEX_DIAG = root.NEX_DIAG || {}; root.NEX_DIAG.troubleshoot = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, F) {
  'use strict';
  const D = F.DROP;

  const CATALOG = {
    [D.IF_DOWN]: { title: '接口 down', fix: '在对应接口下执行 undo shutdown；没接线的先连线；确认对端接口也已 undo shutdown。' },
    [D.VLAN_MISMATCH]: { title: 'VLAN 不一致', fix: '核对两端 VLAN：access 口用 port default vlan <id> 划进同一 VLAN；Trunk 口用 port trunk allow-pass vlan <id> 放行；先 vlan <id> 创建 VLAN。' },
    [D.NO_GATEWAY]: { title: '网关缺失', fix: '主机配置同网段的默认网关（如 PC：ip <地址> <掩码> <网关>），并确认网关地址确实配在三层接口上。' },
    [D.NO_ROUTE]: { title: '路由缺失', fix: '在该设备上补路由：ip route-static <目的网段> <掩码> <下一跳>，或配置缺省路由 / 动态路由；确认下一跳在直连网段且接口 up。' },
    [D.ACL_DENY]: { title: 'ACL 拦截', fix: '检查命中的 ACL 规则：调整为 permit、在 deny 之前加放行规则，或取消接口上的 traffic-filter 绑定。' },
    [D.HOST_UNREACHABLE]: { title: '目的/下一跳不可达', fix: '确认目的或下一跳 IP 真实存在且与出接口在同一网段、同一 VLAN。' },
    [D.NO_PATH]: { title: '没有连线', fix: '检查拓扑连线：两台设备之间需要一条只经过交换机的二层路径。' },
    [D.TTL_EXPIRED]: { title: '路由环路', fix: '检查沿途静态路由的下一跳，避免两台设备互指。' },
    [D.FW_POLICY_DENY]: { title: '防火墙安全策略拒绝', fix: '接口先加入安全区域（firewall zone trust/untrust → add interface）；区域间缺省 deny，在 security-policy 里按「源区域→目的区域」加 action permit 的规则，并放在 deny 规则之前。' },
    [D.LINK_FAULT]: { title: '链路故障', fix: '两端都没 shutdown 但链路不通：检查线缆/光模块/光功率，换线或换口；链路震荡时查双工、速率是否一致，必要时配置 BFD 或 carrier up-hold-time 抑制震荡。' },
    [D.AGG_DOWN]: { title: '聚合口成员 down', fix: '逐个恢复成员口（undo shutdown、换线、修 LACP 模式），或在 Eth-Trunk 下调低 least active-linknumber；display eth-trunk 看各成员 Selected 状态。' },
    [D.BFD_DOWN]: { title: 'BFD 会话 down', fix: '系统视图 bfd 开启全局 BFD；bfd <名> bind peer-ip <对端> 两端都配，discriminator local/remote 两端交叉一致后 commit；先保证到 peer-ip 可达；需要冗余就再配一条不绑 BFD 的备份路由（preference 大一些）。' },
    [D.QOS_RATE_LIMIT]: { title: 'QoS 限速丢包', fix: '流量超过接口 CAR/LR 的 CIR，超出部分被丢：调大 qos car/qos lr 的 cir，或在流策略 behavior 里调大 car cir；重要业务用 remark dscp + 队列调度保障，别和大流量共用一个限速。' },
    [D.QOS_POLICY_DENY]: { title: 'QoS 流策略丢弃', fix: '流策略的 behavior 是 deny：检查 traffic classifier 的 if-match 是否把这类流量误匹配进来，或把 behavior 改成 permit / 限速。' },
    [D.VRF_ISOLATED]: { title: 'VRF 路由隔离', fix: '两个网段在不同 VPN 实例里，路由表互不相通：需要互通就把接口绑到同一 vpn-instance（ip binding vpn-instance，绑定后要重配 IP），或配 VPN 实例间路由泄露（ip route-static vpn-instance A … vpn-instance B / 互引 vpn-target）。' },
    [D.IPSEC_DOWN]: { title: 'IPSec 隧道未建立', fix: '' },
    [D.BGP_PEER_DOWN]: { title: 'BGP 邻居未建立', fix: '' },
    [D.MPLS_LDP_DOWN]: { title: 'MPLS LDP 会话未建立', fix: '' },
    [D.MPLS_LABEL_MISSING]: { title: 'MPLS 标签未分配', fix: '' },
    [D.DOT1X_AUTH_FAIL]: { title: '802.1X 认证失败', fix: '' },
    [D.ISIS_ADJ_DOWN]: { title: 'IS-IS 邻居未建立', fix: '' },
    [D.VXLAN_DOWN]: { title: 'VXLAN 隧道不通', fix: '' },
    [D.STACK_SPLIT]: { title: '堆叠分裂', fix: '' },
    VXLAN_MTU: { title: 'VXLAN 底层 MTU 偏小', fix: 'VXLAN 封装多 50 字节：底层接口 MTU 调到 1550 以上（常用 9000），或终端 MTU 降到 1450。' },
    STACK_DEGRADED: { title: '堆叠链路冗余丢失', fix: '' },
    DHCP_NO_SERVER: { title: 'DHCP 没有服务器', fix: '同网段放一台 DHCP 服务器（dhcp enable，ip pool 配 network/gateway-list，接口 dhcp select global），或在网关接口配 dhcp select relay + dhcp relay server-ip <服务器>。' },
    DHCP_RELAY_NOT_ENABLED: { title: 'DHCP 中继未启用', fix: '在网关接口（Vlanif 或路由口）下执行 dhcp select relay；只配 dhcp relay server-ip 不会生效。' },
    DHCP_RELAY_NO_SERVER: { title: 'DHCP 中继没指定服务器', fix: '在网关接口下执行 dhcp relay server-ip <DHCP 服务器地址>。' },
    DHCP_RELAY_DHCP_DISABLED: { title: '中继设备没开 DHCP', fix: '在中继设备系统视图执行 dhcp enable（华为中继也要先全局开 DHCP）。' },
    DHCP_RELAY_UNREACHABLE: { title: '中继到服务器不通', fix: '让中继设备能路由到 server-ip：补静态路由或动态路由，检查沿途接口、ACL、防火墙。' },
    DHCP_SERVER_NOT_FOUND: { title: 'DHCP 服务器地址不存在', fix: '核对 dhcp relay server-ip，必须是真实 DHCP 服务器上的接口地址。' },
    DHCP_SERVER_DISABLED: { title: 'DHCP 服务器没开 DHCP', fix: '在服务器（路由器/交换机）上执行 dhcp enable；服务器型设备打开 DHCP 服务。' },
    DHCP_POOL_MISMATCH: { title: 'DHCP 服务器没有匹配网段的地址池', fix: '服务器按中继接口地址（giaddr）选池：新建 ip pool，network 与客户端网关同网段，并配 gateway-list 为该网关地址。' },
    DHCP_RELAY_NO_RETURN: { title: 'DHCP 服务器回不到中继', fix: '在 DHCP 服务器上补到客户端网段（中继接口地址）的回程路由，否则请求能到、回应回不来。' },
    [D.LACP_DOWN]: { title: '链路聚合协商失败', fix: '两端聚合模式要配得上：华为 mode lacp-static 两端一致（或都 manual）；思科 channel-group mode active 对 active/passive、desirable 对 desirable/auto、on 对 on；两端成员口都要加入 Eth-Trunk/Port-channel。' },
    [D.NAT_DENY]: { title: 'NAT 未转换', fix: '私网访问公网要在出接口配 nat outbound <ACL> [address-group]：ACL 用 permit 写对内网源网段；Easy IP 需要出接口有地址，地址池需要有可用地址。' }
  };

  function fwHint(fw) {
    if (fw.reason === 'NO_ZONE_IN' || fw.reason === 'NO_ZONE_OUT') return `（本次：${fw.iface} 没加入任何区域）`;
    if (fw.reason === 'POLICY_DENY') return `（本次：命中 deny 策略 ${fw.policy}，${fw.srcZone}→${fw.dstZone}）`;
    return `（本次：${fw.srcZone}→${fw.dstZone} 没有匹配的 permit 策略）`;
  }

  const IPSEC_FIX = {
    ACL_MISSING: '先 acl number <N> 写感兴趣流（permit 源网段 目的网段），再在 ipsec policy 里 security acl <N>。',
    PEER_MISSING: 'ike peer <名> 建好对端，ipsec policy 下 ike-peer <名> 引用。',
    NO_REMOTE: 'ike peer 视图下 remote-address <对端公网口地址>。',
    NO_PSK: 'ike peer 视图下 pre-shared-key cipher <密钥>，两端一致。',
    PEER_NOT_FOUND: 'remote-address 要写对端设备公网接口的真实地址。',
    NO_REVERSE_POLICY: '对端也要配镜像的 IPSec：反向 ACL（源目的对调）、ike peer 指回本端、ipsec policy 应用到公网口（ipsec policy <名> 在接口下）。',
    PSK_MISMATCH: '两端 ike peer 的 pre-shared-key 改成一致。',
    REMOTE_MISMATCH: '对端 ike peer 的 remote-address 要写本端公网口地址。',
    PROPOSAL_MISSING: 'ipsec proposal <名> 建好提议，ipsec policy 下 proposal <名> 引用，两端都要有。',
    PROPOSAL_MISMATCH: '两端 ipsec proposal 的 esp encryption-algorithm / esp authentication-algorithm 改成一致。',
    VERSION_MISMATCH: '两端 ike peer 用同一个 IKE 版本（v1 或 v2）。',
    UNDERLAY_DOWN: '先保证两端公网口互通：补到对端公网地址的路由（常见是缺缺省路由），放行沿途 ACL/防火墙的 UDP 500/4500 和 ESP。'
  };
  const BGP_FIX = {
    PEER_NOT_FOUND: '核对 peer 地址，必须是对端设备真实的接口地址（建 IBGP 一般用对端 LoopBack）。',
    PEER_NO_BGP: '对端执行 bgp <AS> 启用 BGP，并配置指向本端的 peer。',
    AS_MISMATCH: 'peer <地址> as-number 写成对端真实的 AS 号。',
    NO_BACK_PEER: '对端 bgp 视图下 peer <本端地址> as-number <本端 AS>，两端都要配。',
    BACK_AS_MISMATCH: '对端 peer 里的 as-number 改成本端的 AS 号。',
    NO_ROUTE: '先打通到邻居地址的路由（LoopBack 建邻居时 IGP 或静态路由要能到对端 LoopBack）。',
    EBGP_MULTIHOP: 'EBGP 用非直连地址建邻居时，两端 peer <地址> ebgp-max-hop <跳数>（思科 neighbor … ebgp-multihop）。',
    PEER_UNREACHABLE: '到邻居的 TCP 179 被拦：检查沿途 ACL / 防火墙安全策略，放行 TCP 179。',
    BACK_UNREACHABLE: '对端回到本端的路由或 ACL 有问题：补回程路由，放行 TCP 179。',
    SOURCE_MISMATCH: '用 LoopBack 建邻居时，本端 peer <地址> connect-interface LoopBack<N>（思科 neighbor … update-source Loopback<N>），让源地址等于对端 peer 里写的地址。',
    PASSWORD_MISMATCH: '两端 peer <地址> password cipher <密码> 改成一致（或两端都不配）。',
    RID_CONFLICT: '两端 router-id 改成不同的值（一般用各自 LoopBack 地址），然后 reset bgp。'
  };
  const MPLS_FIX = {
    NO_LSR_ID: '系统视图 mpls lsr-id <本机 LoopBack 地址>，再 mpls、mpls ldp。',
    LSR_ID_NOT_LOCAL: 'mpls lsr-id 用本机已配置的 LoopBack 地址（改 LSR ID 要先 undo mpls）。',
    GLOBAL_LDP_OFF: '系统视图执行 mpls ldp。',
    IF_MPLS_OFF: '在相连的接口下执行 mpls（两端都要）。',
    IF_LDP_OFF: '在相连的接口下执行 mpls ldp（两端都要）。',
    LSR_ID_UNREACHABLE: 'LDP 会话用 LSR ID 建 TCP：IGP 要发布 LoopBack 的 32 位路由，确保能互相 ping 通 LSR ID。',
    LSR_ID_CONFLICT: '两台 LSR 的 mpls lsr-id 改成不同的 LoopBack 地址。',
    FEC_NOT_HOST: 'LDP 缺省只给 32 位主机路由分标签：业务目的用 LoopBack /32，或在 mpls 视图下 lsp-trigger all。'
  };
  const DOT1X_FIX = {
    NO_SUPPLICANT: '终端开启 802.1X 客户端并填用户名密码；不需要认证的终端（打印机等）可在接口配 MAC 认证或加入免认证。',
    NO_RADIUS: '交换机配置 RADIUS 服务器模板（radius-server template … authentication <服务器> 1812，radius-server shared-key …），并在认证域里引用。',
    RADIUS_NOT_FOUND: '核对 RADIUS 服务器地址。', RADIUS_UNREACHABLE: '打通交换机到 RADIUS 服务器的路由，放行 UDP 1812/1813。',
    RADIUS_NO_RETURN: 'RADIUS 服务器上补到交换机（NAS 地址）的回程路由。', RADIUS_DISABLED: '服务器上启用 RADIUS 服务。',
    NAS_NOT_CLIENT: '在 RADIUS 服务器上把交换机的 NAS 地址加成客户端，设置共享密钥。', KEY_MISMATCH: '交换机 radius-server shared-key 与服务器上该客户端的密钥改成一致。',
    USER_NOT_FOUND: '在认证服务器上新建该用户（或核对终端填的用户名）。', BAD_CREDENTIAL: '核对终端填的密码。', SERVICE_TYPE: 'local-user <用户> service-type 8021x。'
  };
  const ISIS_FIX = {
    LINK_DOWN: '先恢复互联链路（线缆、shutdown、两端速率双工）。', NOT_ENABLED: '对端系统视图 isis 1，配置 network-entity，并在互联口 isis enable 1。',
    IF_NOT_ENABLED: '互联接口下执行 isis enable 1（两端都要）。', NO_NET: 'isis 视图下 network-entity <区域>.<System ID>.00，例如 49.0001.0000.0000.0001.00。',
    PASSIVE: '互联口去掉 isis silent（silent 只用于连终端的口）。', SUBNET_MISMATCH: '两端接口地址改到同一网段（或 p2p 口配 isis peer-ip-ignore）。',
    CIRCUIT_MISMATCH: '两端统一网络类型：都配 isis circuit-type p2p，或都不配。', SYSTEM_ID_DUP: '修改其中一台的 network-entity，保证 System ID 全网唯一（常用 LoopBack 地址换算）。',
    LEVEL_MISMATCH: '统一级别：is-level 或 isis circuit-level 让两端至少有一个相同级别（Level-2 骨干互联常用 level-2 / level-1-2）。',
    AREA_MISMATCH: '同区域就把区域号改成一致；跨区域互联要跑 Level-2（is-level level-1-2 或 level-2）。',
    AUTH_MISMATCH: '两端 isis authentication-mode <md5|simple> <密码> 改成一致，或两端都不配。', MTU_MISMATCH: '两端接口 MTU 改成一致（IS-IS Hello 会填充到接口 MTU）。'
  };
  const VX_FIX = {
    NO_LOCAL_VTEP: '本端 VTEP 上 bridge-domain <BD> + vxlan vni <VNI>，并把接入 VLAN 绑到这个 BD（l2 binding vlan / 二层子接口）。', NO_REMOTE_VTEP: '对端 VTEP 同样把接入 VLAN 映射到同一个 VNI。',
    VNI_MISMATCH: '两端的 VLAN 映射到同一个 VNI（bridge-domain 下 vxlan vni 改成一致）。', NO_SOURCE: 'interface Nve1 下 source <本机 LoopBack 地址>，LoopBack 要在底层路由里可达。',
    PEER_LIST: 'interface Nve1 下 vni <VNI> head-end peer-list <对端 VTEP 地址>（两端互指），或改用 BGP EVPN 自动发现。',
    UNDERLAY_DOWN: '先打通两台 VTEP 的 NVE 源地址（LoopBack）之间的路由，放行 UDP 4789。', SAME_VTEP: '同一台 VTEP 下的终端应在本地二层互通：检查接入 VLAN 与 BD 绑定。'
  };
  const STACK_FIX = {
    DUAL_MASTER: '立即恢复堆叠线（检查堆叠口、线缆、光模块）；同时配置 MAD（dual-active detect mode direct/relay，或 BFD MAD），避免两台主用同一套 IP、MAC 造成冲突。',
    MAD_RECOVERY: '恢复堆叠线后，Recovery 状态的成员会重启并重新加入堆叠，业务口自动恢复；排查堆叠口故障原因。',
    MEMBER_ID_CONFLICT: '修改冲突成员的 stack slot <ID> renumber <新 ID>（成员 ID 全堆叠唯一），重启后生效。',
    VERSION_MISMATCH: '把所有成员升级到同一软件版本后再组堆叠（版本不一致的成员无法加入）。',
    DEGRADED: '堆叠环已断一处，变成链形，再断一处就会分裂：尽快恢复故障的堆叠线。'
  };
  function finding(drop, direction) {
    const cat = drop.code === D.IPSEC_DOWN && drop.ipsec ? { title: CATALOG[D.IPSEC_DOWN].title, fix: IPSEC_FIX[drop.ipsec.reason] || '' }
      : drop.code === D.BGP_PEER_DOWN && drop.bgp ? { title: CATALOG[D.BGP_PEER_DOWN].title, fix: BGP_FIX[drop.bgp.reason] || '' }
      : drop.code === D.ISIS_ADJ_DOWN && drop.isis ? { title: CATALOG[D.ISIS_ADJ_DOWN].title, fix: ISIS_FIX[drop.isis.reason] || '' }
      : drop.code === D.VXLAN_DOWN && drop.vxlan ? { title: CATALOG[D.VXLAN_DOWN].title, fix: VX_FIX[drop.vxlan.reason] || '' }
      : drop.code === D.DOT1X_AUTH_FAIL && drop.dot1x ? { title: CATALOG[D.DOT1X_AUTH_FAIL].title, fix: DOT1X_FIX[drop.dot1x.reason] || '' }
      : (CATALOG[drop.code] || { title: drop.code, fix: '' });
    return {
      code: drop.code,
      severity: 'error',
      direction, // 'forward' 去程 | 'return' 回程
      title: cat.title + (direction === 'return' ? '（回程）' : ''),
      message: drop.detail || cat.title,
      at: drop.at || null,
      vlan: drop.vlan == null ? null : drop.vlan,
      acl: drop.acl || null,
      lacp: drop.lacp || null, // LACP_DOWN：{ local, peer, reason }（第三批）
      route: drop.route || null, // NO_ROUTE 且路由在表里但下一跳不可达时：{ dest, prefix, nextHop, proto, pre }（第三批）
      fault: drop.fault || null, // LINK_FAULT：故障类型，如 'down'|'cut'|'flapping'（第四批）
      agg: drop.agg || null,     // AGG_DOWN：{ hostname, trunkId, active, total, least, members:[{ name, up, reason, fault }] }（第四批）
      bfd: drop.bfd || null,     // BFD_DOWN：{ name, peerIp, up:false, reason, reasonText, peer? }（第四批）
      qos: drop.qos || null,     // QOS_*：{ iface, dir, cir, rateIn, rateOut, lossPct, queue, source }（第五批）
      vrf: drop.vrf || null,     // VRF_ISOLATED：{ current, target, via:'connected'|'route'|'local' }（第五批，null 表示全局表）
      ipsec: drop.ipsec || null, // IPSEC_DOWN：{ reason, reasonText, policy, iface, peer?, remote?, peerDevice?, inner? }（第五批）
      bgp: drop.bgp || null,     // BGP_PEER_DOWN：{ hostname, peerIp, peerHostname, localAs, peerAs, ebgp, state, reason, reasonText, fsm:[{ state, msg }], inner? }（第六批）
      isis: drop.isis || null,   // ISIS_ADJ_DOWN：{ hostname, iface, peerHostname, peerIface, state:'Down'|'Init', reason, reasonText, side? }（第七批）
      vxlan: drop.vxlan || null, // VXLAN_DOWN：{ reason, reasonText, at, vtep?, peerVtep?, vni?, peerVni?, side?, missing?, inner? }（第七批）
      dot1x: drop.dot1x || null, // DOT1X_AUTH_FAIL：{ reason, reasonText, switch, port, server?, nasIp?, user?, guestVlan?, inner? }（第六批）
      dhcp: drop.dhcp || null,   // DHCP_*：{ relay, iface, serverIp, server, pool, inner? }（第四批）
      fw: drop.fw || null,     // FW_POLICY_DENY：{ reason, srcZone, dstZone, policy, iface? }
      nat: drop.nat || null,   // NAT_DENY：{ reason, aclId, iface, before:{src,dst}, detail }
      fix: cat.fix + (drop.fw ? fwHint(drop.fw) : '')
    };
  }

  /**
   * query: { src: 设备id|主机名|IP, dst: IP|设备id|主机名, service?: 'icmp'|'http'|..., return?: true }
   * 返回 { ok:true, reachable, summary, findings[], forward:{events,drop}, back:{events,drop}|null }
   */
  function diagnose(topo, query, opts) {
    opts = opts || {};
    const idx = C.indexTopology(topo);
    if (!query || typeof query !== 'object') throw new C.DiagError('BAD_INPUT', 'query 必须是 { src, dst }');
    const src = idx.findDevice(query.src);
    if (!src) throw new C.DiagError('BAD_INPUT', `找不到源设备：${query.src}`);
    // 第三批：IPv6。目的写 IPv6 地址，或 query.family='v6' 时按设备的 IPv6 地址
    let dstIp = null;
    let fam = query.family === 'v6' ? 'v6' : 'v4';
    if (C.isValidAddr(query.dst)) { dstIp = C.normAddr(query.dst); fam = C.familyOf(dstIp); }
    else {
      const d = idx.findDevice(query.dst);
      if (!d) throw new C.DiagError('BAD_INPUT', `找不到目的：${query.dst}`);
      const itf = C.l3Interfaces(idx, d, fam)[0];
      if (!itf) throw new C.DiagError('BAD_INPUT', `目的设备 ${d.hostname || d.id} 没有配置 ${fam === 'v6' ? 'IPv6' : 'IP'} 地址`);
      dstIp = itf.ip;
    }
    const srcItf = C.l3Interfaces(idx, src, fam)[0];
    const findings = [];
    if (!srcItf && fam === 'v4' && C.isHost(src) && (src.ports || []).some((p) => p && p.dhcp === true)) {
      // 第四批：DHCP 客户端还没拿到地址 → 直接做 DHCP 排错
      var dr0 = dhcpCore(idx, src);
      const dr = dr0;
      if (!dr.ok) return { ok: true, reachable: false, summary: `${dr.findings[0].title}：${dr.findings[0].message}`, findings: dr.findings, forward: null, back: null, dstIp, dhcp: dr, alerts: [], warnings: idx.warnings };
    }
    if (!srcItf) {
      findings.push({ code: D.NO_GATEWAY, severity: 'error', direction: 'forward', title: '源没有 IP', message: typeof dr0 !== 'undefined' && dr0 && dr0.ok ? `${src.hostname || src.id} 开了 DHCP 但还没拿到地址；DHCP 是通的（${dr0.mode === 'relay' ? '经 ' + dr0.relay.hostname + ' 中继到 ' + dr0.server.hostname : '本网段 ' + dr0.server.hostname}），在主机上重新获取地址即可` : `${src.hostname || src.id} 没有配置 ${fam === 'v6' ? 'IPv6' : 'IP'} 地址`, at: { deviceId: src.id, hostname: src.hostname }, vlan: null, acl: null, fix: '先给源设备配置 IP 地址和网关。' });
      return { ok: true, reachable: false, summary: findings[0].message, findings, forward: null, back: null, dstIp, warnings: idx.warnings };
    }
    const svc = query.service || 'icmp';
    const rateKbps = query.rateKbps != null ? query.rateKbps : opts.rateKbps; // 第五批：QoS 用的流量速率（kbps）
    const dscp = query.dscp != null ? query.dscp : opts.dscp;
    const fwd = F.trace(idx, src, dstIp, { service: svc, aclDefault: opts.aclDefault, maxHops: opts.maxHops, stp: opts.stp, rateKbps, dscp });
    let back = null;
    if (fwd.drop) findings.push(finding(fwd.drop, 'forward'));
    else if (query.return !== false) {
      const dstDev = fwd.l3Path.length ? idx.getDevice(fwd.l3Path[fwd.l3Path.length - 1].deviceId) : null;
      if (dstDev && dstDev.id !== src.id) {
        // 回程：目的是源地址转换后的地址（到 NAT 设备再还原）；源是实际收到报文的地址（NAT Server 后为内网地址）
        const lastSnat = fwd.nat.filter((n) => n.type === 'snat').pop();
        const backDst = fwd.finalSrc || (lastSnat ? lastSnat.after.src : srcItf.ip);
        back = F.trace(idx, dstDev, backDst, {
          service: svc, srcIp: fwd.finalDst || dstIp, aclDefault: opts.aclDefault, maxHops: opts.maxHops,
          reverseNat: fwd.nat, fwSessions: opts.fwStateful === false ? [] : fwd.fwPassed, returnPath: true, stp: opts.stp, rateKbps, dscp
        });
        if (back.drop) findings.push(finding(back.drop, 'return'));
      }
    }
    // 第五批：QoS 限速部分丢包 → warn 级 Finding（报文还能过，reachable 仍为 true）
    const qosAll = (fwd.qos || []).map((q) => Object.assign({ direction: 'forward' }, q)).concat(back ? (back.qos || []).map((q) => Object.assign({ direction: 'return' }, q)) : []);
    if (findings.length === 0) qosAll.filter((q) => q.lossPct > 0).forEach((q) => findings.push({
      code: D.QOS_RATE_LIMIT, severity: 'warn', direction: q.direction, title: CATALOG[D.QOS_RATE_LIMIT].title + (q.direction === 'return' ? '（回程）' : ''),
      message: `${q.hostname} ${q.iface} ${q.dir === 'inbound' ? '入' : '出'}方向限速 CIR ${q.cir} kbps，流量 ${q.rateIn} kbps，约 ${q.lossPct}% 被丢弃（${q.queue} 队列）`,
      at: { deviceId: q.deviceId, hostname: q.hostname, portId: null, portName: q.iface }, vlan: null, acl: null, qos: q, fix: CATALOG[D.QOS_RATE_LIMIT].fix }));
    // 第六批：MPLS LDP / 标签问题。缺省 warn（流量退回 IP 转发仍能通，但 MPLS VPN 等依赖标签的业务会断）；query.mpls==='required' 时为 error
    const mplsReq = query.mpls === 'required' || opts.mpls === 'required';
    const mplsFaults = (fwd.mpls ? fwd.mpls.faults : []).map((x) => Object.assign({ direction: 'forward' }, x)).concat(back && back.mpls ? back.mpls.faults.map((x) => Object.assign({ direction: 'return' }, x)) : []);
    const seenM = new Set();
    mplsFaults.forEach((m) => {
      const k = m.code + m.reason + m.at.deviceId; if (seenM.has(k)) return; seenM.add(k);
      findings.push({ code: m.code, severity: mplsReq ? 'error' : 'warn', direction: m.direction, title: CATALOG[m.code].title + (m.direction === 'return' ? '（回程）' : ''),
        message: m.code === D.MPLS_LDP_DOWN ? `${m.at.hostname}${m.at.portName ? ' ' + m.at.portName : ''} 与 ${m.peer} 之间 LDP 起不来：${m.reasonText}${m.inner ? '（' + m.inner.detail + '）' : ''}` : `出口 LSR ${m.egress} 没给 FEC ${m.fec} 分配标签：${m.reasonText}`,
        at: m.at, vlan: null, acl: null, mpls: m, fix: MPLS_FIX[m.reason] || '' });
    });
    // 第七批：路径上的堆叠问题、VXLAN 底层 MTU
    const seenS = new Set();
    (fwd.stacks || []).concat(back && back.stacks ? back.stacks : []).forEach((st) => {
      if (seenS.has(st.domain)) return; seenS.add(st.domain);
      const code = st.reason === 'DEGRADED' ? 'STACK_DEGRADED' : D.STACK_SPLIT;
      const sev = st.reason === 'DEGRADED' ? 'warn' : 'error';
      const down = st.links.filter((l) => !l.up).map((l) => `${l.a} ${l.aPort}↔${l.b} ${l.bPort}`).join('、');
      const msg = st.reason === 'DUAL_MASTER' ? `堆叠 ${st.domain} 已分裂成 ${st.groups.length} 组且没有 MAD，出现双主：${st.groups.map((g) => g.master).join('、')} 同时当主，IP / MAC 冲突${down ? '（断开的堆叠线：' + down + '）' : ''}`
        : st.reason === 'MAD_RECOVERY' ? `堆叠 ${st.domain} 已分裂，MAD（${st.mad}）把 ${st.recovery.join('、')} 置为 Recovery，业务口全部关闭${down ? '（断开的堆叠线：' + down + '）' : ''}`
        : st.reason === 'MEMBER_ID_CONFLICT' ? `堆叠 ${st.domain} 成员 ID ${st.idConflict} 重复，冲突成员无法加入`
        : st.reason === 'VERSION_MISMATCH' ? `堆叠 ${st.domain} 成员软件版本不一致（${st.versionMismatch.join(' / ')}），无法正常组堆叠`
        : `堆叠 ${st.domain} 有堆叠线断开（${down}），已失去冗余`;
      const m0 = st.memberIds[0];
      const sf = { code, severity: sev, direction: 'forward', title: CATALOG[code].title, message: msg, at: { deviceId: m0, hostname: st.members[0], portId: null, portName: null }, vlan: null, acl: null, stack: st, fix: STACK_FIX[st.reason] || '' };
      // 分裂 / 冲突是根因：排在最前（链路故障等现象排在它后面）
      if (sev === 'error') findings.unshift(sf); else findings.push(sf);
    });
    (fwd.vxlans || []).concat(back && back.vxlans ? back.vxlans : []).filter((v) => v.mtuLow).slice(0, 1).forEach((v) => {
      findings.push({ code: 'VXLAN_MTU', severity: 'warn', direction: 'forward', title: CATALOG.VXLAN_MTU.title, message: `${v.vtep} ↔ ${v.peerVtep} 底层最小 MTU ${v.minMtu}，VXLAN 封装后 1500 字节的报文会被分片或丢弃`, at: { deviceId: null, hostname: v.vtep, portId: null, portName: null }, vlan: null, acl: null, vxlan: v, fix: CATALOG.VXLAN_MTU.fix });
    });
    const errors = findings.filter((x) => x.severity !== 'warn');
    const reachable = errors.length === 0;
    const lossPct = qosAll.length ? Math.round((1 - qosAll.reduce((k, q) => k * (1 - q.lossPct / 100), 1)) * 1000) / 10 : 0;
    const summary = reachable
      ? `${src.hostname || src.id} → ${dstIp} 去程回程都通（${fwd.l3Path.length - 1} 跳三层）${lossPct > 0 ? `，但 QoS 限速丢包约 ${lossPct}%` : ''}`
      : `${errors[0].title}：${errors[0].message}`;
    return {
      ok: true, reachable, summary, findings, dstIp,
      forward: { events: fwd.events, drop: fwd.drop || null, nat: fwd.nat, finalDst: fwd.finalDst },
      back: back ? { events: back.events, drop: back.drop || null, nat: back.nat } : null,
      family: fam, // 第三批：'v4' | 'v6'
      path: pathOf(fwd), // 第三批：逐跳三层路径 [{ hostname, egress, nextHop, via, route }]
      nat: fwd.nat, // 新增（第二批）：去程地址转换记录 [{ type:'snat'|'dnat', deviceId, iface, before, after }]
      qos: qosAll, lossPct, // 第五批：沿途限速点与估算丢包率
      tunnels: (fwd.tunnels || []).concat(back ? back.tunnels || [] : []), // 第五批：经过的 IPSec 隧道
      vxlans: (fwd.vxlans || []).concat(back ? back.vxlans || [] : []), // 第七批：经过的 VXLAN 隧道
      mpls: { lsps: (fwd.mpls ? fwd.mpls.lsps : []).concat(back && back.mpls ? back.mpls.lsps : []) }, // 第六批：建成的 LSP 与标签操作
      alerts: alertsOf(idx, [fwd, back]), // 第四批：不影响连通、但值得提醒的情况（聚合口部分成员 down、BFD 撤销主路由走了备份）
      warnings: idx.warnings
    };
  }

  /* ---------------- 第四批：提醒（不算故障） ---------------- */
  function alertsOf(idx, traces) {
    const out = [], seen = new Set();
    traces.forEach((tr, ti) => {
      if (!tr) return;
      const dir = ti === 0 ? 'forward' : 'return';
      tr.events.forEach((e) => {
        if ((e.type !== 'l2' && e.type !== 'l3') || !e.from || e.from.portId == null) return;
        const d = idx.getDevice(e.from.deviceId); const p = idx.getPort(d, e.from.portId);
        if (!p || p.trunkId == null) return;
        const b = C.aggBundle(idx, d, p.trunkId);
        const k = d.id + '|' + p.trunkId;
        if (b.active < b.total && !seen.has(k)) {
          seen.add(k);
          const pb = idx.peerOf(d, p);
          if (pb) seen.add(pb.device.id + '|' + pb.port.trunkId);
          out.push({ code: 'AGG_MEMBER_DOWN', severity: 'warn', direction: dir, at: { deviceId: d.id, hostname: d.hostname || d.id }, agg: F.bundleBrief(b),
            message: `${d.hostname || d.id} Eth-Trunk ${p.trunkId} 只有 ${b.active}/${b.total} 个成员在转发（${b.members.filter((m) => !m.up).map((m) => m.name).join('、')} down），带宽下降、没有冗余`,
            fix: CATALOG[D.AGG_DOWN].fix });
        }
      });
      (tr.bfdWithdrawn || []).forEach((w) => {
        const k = 'bfd|' + w.deviceId + '|' + w.route.text;
        if (seen.has(k)) return; seen.add(k);
        out.push({ code: 'BFD_ROUTE_WITHDRAWN', severity: 'info', direction: dir, at: { deviceId: w.deviceId, hostname: w.hostname }, bfd: w.session, route: w.route,
          message: `${w.hostname} 的路由 ${w.route.text}（下一跳 ${w.route.nextHop || '-'}）因 BFD 会话 ${w.session.name || ''} down 被撤销（${w.session.reasonText || w.session.reason}）`, fix: CATALOG[D.BFD_DOWN].fix });
      });
    });
    return out;
  }

  /** 第七批：全网 IS-IS 邻接状态（每条直连链路一条） */
  function isisView(topo) {
    const idx = C.indexTopology(topo);
    const adj = []; const seen = new Set();
    idx.devices.forEach((d) => F.isisLinks(idx, d).forEach((l) => {
      const k = [l.a.id + l.ia.name, l.b.id + l.ib.name].sort().join('|'); if (seen.has(k)) return; seen.add(k);
      const x = F.isisAdj(idx, l.a, l.ia, l.b, l.ib); adj.push(Object.assign({}, x, { fix: x.reason ? ISIS_FIX[x.reason] || '' : '' }));
    }));
    return { ok: true, adjacencies: adj };
  }
  /** 第七批：全部堆叠的状态 */
  function stackView(topo) {
    const idx = C.indexTopology(topo);
    const doms = [...new Set(idx.devices.map((d) => F.stackOf(d)).filter(Boolean).map((s) => String(s.domain)))];
    return { ok: true, stacks: doms.map((k) => { const st = F.stackState(idx, k); return Object.assign({}, st, { fix: st.reason ? STACK_FIX[st.reason] || '' : '' }); }) };
  }
  /** 第六批：全网 BGP 邻居状态 */
  function bgpView(topo) {
    const idx = C.indexTopology(topo);
    const sessions = [];
    idx.devices.forEach((d) => { const b = F.bgpOf(d); if (!b) return; Object.keys(b.peers && typeof b.peers === 'object' ? b.peers : {}).forEach((ip) => { const ss = F.bgpSession(idx, d, ip); sessions.push(Object.assign({}, ss, { fix: ss.reason ? BGP_FIX[ss.reason] || '' : '' })); }); });
    return { ok: true, sessions };
  }
  /** 第四批：全网 BFD 会话状态 */
  function bfdView(topo) {
    const idx = C.indexTopology(topo);
    const sessions = [];
    idx.devices.forEach((d) => C.bfdSessions(d).forEach((ss) => {
      const st = F.bfdState(idx, d, ss.name);
      sessions.push({ deviceId: d.id, hostname: d.hostname || d.id, name: ss.name, peerIp: ss.peerIp || null, localDisc: ss.localDisc, remoteDisc: ss.remoteDisc, up: st.up, state: st.up ? 'up' : 'down', reason: st.reason, reasonText: st.reasonText, peer: st.peer || null, drop: st.drop || null });
    }));
    return { ok: true, sessions };
  }

  /* ---------------- 第四批：DHCP（含中继）排错，规则对齐引擎 14_dhcp findDhcpServer / resolveRelayedServer ---------------- */
  function dfind(code, message, at, dhcp, extra) {
    const cat = CATALOG[code] || { title: code, fix: '' };
    return Object.assign({ code, severity: 'error', direction: 'forward', title: cat.title, message, at: at || null, vlan: null, acl: null, dhcp: dhcp || null, fix: cat.fix }, extra || {});
  }
  const dref = (d, p) => ({ deviceId: d.id, hostname: d.hostname || d.id, portId: p ? p.id : null, portName: p ? p.name : null });
  function dhcpCore(idx, pc) {
    const port = (pc.ports || []).find((p) => p && idx.peerOf(pc, p));
    if (!port) return { ok: false, findings: [dfind(D.IF_DOWN, `${pc.hostname || pc.id} 没有接线`, dref(pc, null))] };
    const ls0 = C.linkState(idx, pc, port);
    if (!ls0.up) return { ok: false, findings: [dfind(ls0.reason === 'LINK_FAULT' ? D.LINK_FAULT : D.IF_DOWN, `${pc.hostname || pc.id} ${port.name} 链路不通（${ls0.reason}）`, dref(pc, port))] };
    const first = ls0.peer;
    const l2 = C.isSwitch(first.device) && first.port.mode !== 'routed';
    const vlan = l2 ? ((first.port.mode === 'trunk' || first.port.mode === 'hybrid') ? (first.port.pvid == null ? 1 : +first.port.pvid) : (first.port.vlan == null ? 1 : +first.port.vlan)) : null;
    const visited = new Set([pc.id, first.device.id]);
    const q = [first.device];
    const relays = [];
    let gatewayIf = null;
    while (q.length) {
      const d = q.shift();
      const dh = d.dhcp && typeof d.dhcp === 'object' ? d.dhcp : {};
      const pools = Array.isArray(dh.pools) ? dh.pools : [];
      const servingIfs = [];
      (d.vlanifs || []).forEach((vi) => { if (vi && vi.enabled !== false && C.isValidIp(vi.ip) && (vlan == null ? false : vi.vlanId === vlan)) servingIfs.push({ name: 'Vlanif' + vi.vlanId, ip: vi.ip, prefix: C.toPrefix(vi.mask), obj: vi, port: null }); });
      if (vlan == null || !C.isSwitch(d)) (d.ports || []).forEach((p) => { if (p && p.mode === 'routed' && C.isValidIp(p.ip) && (vlan == null ? p === first.port : true)) servingIfs.push({ name: p.name, ip: p.ip, prefix: C.toPrefix(p.mask), obj: p, port: p }); });
      if (!C.isHost(d)) servingIfs.forEach((i) => { if (!gatewayIf) gatewayIf = { dev: d, iface: i }; });
      if (dh.enabled) {
        const loc = servingIfs.filter((i) => i.obj.dhcpSelect);
        const pool = pools.find((pl) => pl && pl.network && pl.mask != null && loc.some((i) => C.sameSubnet(i.ip, i.prefix, pl.network)));
        if (pool) return { ok: true, mode: 'local', server: { deviceId: d.id, hostname: d.hostname || d.id }, pool: pool.name || null, gateway: pool.gateway || null, findings: [] };
      }
      servingIfs.forEach((i) => { const rl = i.obj.dhcpRelay; if (rl && typeof rl === 'object' && (rl.enabled || (Array.isArray(rl.servers) && rl.servers.length))) relays.push({ dev: d, iface: i, rl }); });
      // 同 VLAN 内继续扩散（不经过主机）
      for (const p of d.ports || []) {
        const ls = C.linkState(idx, d, p);
        if (!ls.up) continue;
        if (C.isSwitch(d) && p.mode !== 'routed' && vlan != null && !C.portCarriesVlan(p, vlan)) continue;
        if (C.isSwitch(d) && p.mode === 'routed') continue;
        if (!C.isSwitch(d)) continue; // 三层设备不再往外扩散广播
        const np = ls.peer;
        if (visited.has(np.device.id) || C.isHost(np.device)) continue;
        if (C.isSwitch(np.device) && np.port.mode !== 'routed' && vlan != null && !C.portCarriesVlan(np.port, vlan)) continue;
        visited.add(np.device.id); q.push(np.device);
      }
    }
    if (!relays.length) {
      const msg = gatewayIf
        ? `${pc.hostname || pc.id} 所在网段没有 DHCP 服务器，网关 ${gatewayIf.dev.hostname || gatewayIf.dev.id} ${gatewayIf.iface.name} 也没配 DHCP 中继`
        : `${pc.hostname || pc.id} 所在二层域里没有 DHCP 服务器，也没有可做中继的三层接口`;
      return { ok: false, findings: [dfind('DHCP_NO_SERVER', msg, gatewayIf ? dref(gatewayIf.dev, gatewayIf.iface.port) : dref(pc, port), gatewayIf ? { relay: gatewayIf.dev.hostname || gatewayIf.dev.id, iface: gatewayIf.iface.name } : null)] };
    }
    const fails = [];
    for (const r of relays) {
      const d = r.dev, at = dref(d, r.iface.port), base = { relay: d.hostname || d.id, iface: r.iface.name, giaddr: r.iface.ip };
      const servers = Array.isArray(r.rl.servers) ? r.rl.servers.filter((x) => typeof x === 'string') : [];
      if (!r.rl.enabled) { fails.push(dfind('DHCP_RELAY_NOT_ENABLED', `${base.relay} ${base.iface} 填了 server-ip，但没有 dhcp select relay`, at, base)); continue; }
      if (!servers.length) { fails.push(dfind('DHCP_RELAY_NO_SERVER', `${base.relay} ${base.iface} 开了中继，但没配 dhcp relay server-ip`, at, base)); continue; }
      if (!(d.dhcp && d.dhcp.enabled)) { fails.push(dfind('DHCP_RELAY_DHCP_DISABLED', `中继设备 ${base.relay} 没有执行 dhcp enable`, at, base)); continue; }
      for (const sip of servers) {
        const info = Object.assign({ serverIp: sip }, base);
        if (!C.isValidIp(sip)) { fails.push(dfind('DHCP_SERVER_NOT_FOUND', `${base.relay} ${base.iface} 的 server-ip ${sip} 不是合法地址`, at, info)); continue; }
        const owner = C.ownerOfIp(idx, sip);
        if (!owner) { fails.push(dfind('DHCP_SERVER_NOT_FOUND', `server-ip ${sip} 在拓扑里没有设备持有`, at, info)); continue; }
        const go = F.trace(idx, d, sip, { service: 'dhcp', srcIp: r.iface.ip });
        if (!go.delivered) { fails.push(dfind('DHCP_RELAY_UNREACHABLE', `${base.relay} 到 DHCP 服务器 ${sip} 不通：${go.drop ? go.drop.detail : ''}`, go.drop ? go.drop.at : at, Object.assign(info, { inner: go.drop ? { code: go.drop.code, detail: go.drop.detail } : null }))); continue; }
        const srv = owner.device; info.server = srv.hostname || srv.id;
        if (!(srv.dhcp && srv.dhcp.enabled)) { fails.push(dfind('DHCP_SERVER_DISABLED', `DHCP 服务器 ${info.server} 没有开启 DHCP`, dref(srv, null), info)); continue; }
        const pool = (Array.isArray(srv.dhcp.pools) ? srv.dhcp.pools : []).find((pl) => pl && pl.network && pl.mask != null && C.sameSubnet(r.iface.ip, r.iface.prefix, pl.network));
        if (!pool) { fails.push(dfind('DHCP_POOL_MISMATCH', `${info.server} 没有与中继接口 ${base.iface}（${r.iface.ip}/${r.iface.prefix}）同网段的地址池`, dref(srv, null), info)); continue; }
        info.pool = pool.name || null;
        const back = F.trace(idx, srv, r.iface.ip, { service: 'dhcp', srcIp: sip, returnPath: true });
        if (!back.delivered) { fails.push(dfind('DHCP_RELAY_NO_RETURN', `${info.server} 回不到中继 ${base.relay} ${r.iface.ip}：${back.drop ? back.drop.detail : ''}`, back.drop ? back.drop.at : dref(srv, null), Object.assign(info, { inner: back.drop ? { code: back.drop.code, detail: back.drop.detail } : null }))); continue; }
        return { ok: true, mode: 'relay', relay: { deviceId: d.id, hostname: base.relay, iface: base.iface, giaddr: r.iface.ip }, server: { deviceId: srv.id, hostname: info.server, ip: sip }, pool: info.pool, gateway: pool.gateway || null, findings: [] };
      }
    }
    return { ok: false, findings: fails.slice(0, 1).concat(fails.slice(1).map((x) => Object.assign(x, { severity: 'warn' }))) };
  }
  /** 第四批：DHCP 排错入口。query = { src }（DHCP 客户端，PC/Server） */
  function diagnoseDhcp(topo, query) {
    const idx = C.indexTopology(topo);
    if (!query || typeof query !== 'object') throw new C.DiagError('BAD_INPUT', 'query 必须是 { src }');
    const src = idx.findDevice(query.src);
    if (!src) throw new C.DiagError('BAD_INPUT', `找不到客户端：${query.src}`);
    if (!C.isHost(src)) throw new C.DiagError('BAD_INPUT', `${src.hostname || src.id} 不是终端，DHCP 排错只对 PC / Server`);
    const r = dhcpCore(idx, src);
    return Object.assign({ ok: true, obtained: r.ok, summary: r.ok ? (r.mode === 'relay' ? `${src.hostname || src.id} 能经中继 ${r.relay.hostname} ${r.relay.iface} 从 ${r.server.hostname} 的地址池 ${r.pool} 拿到地址` : `${src.hostname || src.id} 能从本网段 ${r.server.hostname} 的地址池 ${r.pool} 拿到地址`) : `${r.findings[0].title}：${r.findings[0].message}` }, r, { ok: true, warnings: idx.warnings });
  }

  function pathOf(tr) {
    return tr.events.filter((e) => e.type === 'l3').map((e) => ({ hostname: e.from.hostname, deviceId: e.from.deviceId, egress: e.egress, nextHop: e.nextHop, via: e.via, route: e.route || null, to: e.to.hostname }));
  }

  /** 第三批：某 VLAN 的 STP 计算结果（根桥、各端口角色、阻塞口、是否风暴）。vlan 缺省=全部用到的 VLAN */
  function stpView(topo, opts) {
    opts = opts || {};
    const idx = C.indexTopology(topo);
    const vids = new Set();
    if (opts.vlan != null) vids.add(+opts.vlan);
    else idx.devices.filter(C.isSwitch).forEach((d) => d.ports.forEach((p) => {
      if (p.mode === 'routed') return;
      if (p.mode === 'trunk' || p.mode === 'hybrid') { if (Array.isArray(p.allowedVlans)) p.allowedVlans.forEach((v) => vids.add(v)); else (d.vlans || [1]).forEach((v) => vids.add(v)); }
      else vids.add(p.vlan == null ? 1 : p.vlan);
    }));
    const vlans = [...vids].filter((v) => Number.isInteger(v)).sort((a, b) => a - b).map((v) => {
      const st = C.stpState(idx, v);
      const ports = [];
      st.roles.forEach((role, k) => {
        const [did, pid] = k.split('\u0000');
        const d = idx.getDevice(did); const p = idx.getPort(d, pid);
        ports.push({ deviceId: did, hostname: d.hostname || did, portId: pid, portName: p ? p.name : pid, role, state: role === 'alternate' ? 'discarding' : 'forwarding' });
      });
      return { vlan: v, roots: st.roots, blocked: st.blocked, storm: st.storm, ports };
    });
    return { ok: true, vlans };
  }

  /** 对所有主机两两排错（可选限定 hosts），返回每对结果的简表 */
  function diagnoseAll(topo, opts) {
    opts = opts || {};
    const idx = C.indexTopology(topo);
    const hosts = idx.devices.filter((d) => C.isHost(d) && C.l3Interfaces(idx, d).length);
    const rows = [];
    for (const a of hosts) for (const b of hosts) {
      if (a === b) continue;
      const r = diagnose(topo, { src: a.id, dst: C.l3Interfaces(idx, b)[0].ip }, opts);
      rows.push({ src: a.hostname || a.id, dst: b.hostname || b.id, reachable: r.reachable, code: r.findings[0] ? r.findings[0].code : null, summary: r.summary });
    }
    return { ok: true, rows, failed: rows.filter((r) => !r.reachable).length };
  }

  return { diagnose: C.safe(diagnose), diagnoseAll: C.safe(diagnoseAll), stpView: C.safe(stpView), bfdView: C.safe(bfdView), bgpView: C.safe(bgpView), isisView: C.safe(isisView), stackView: C.safe(stackView), diagnoseDhcp: C.safe(diagnoseDhcp), CATALOG, CODES: D };
});
