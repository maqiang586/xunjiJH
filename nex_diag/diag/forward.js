/* NEX_DIAG · forward —— 只读转发推演：单播逐跳（trace）与广播扩散（flood）。
 * 排错模式与数据包动画共用。产出的是事件序列，不画图。
 */
(function (root, factory) {
  const C = typeof require === 'function' ? require('./common') : root.NEX_DIAG.common;
  const mod = factory(C);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.NEX_DIAG = root.NEX_DIAG || {}; root.NEX_DIAG.forward = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const DROP = {
    IF_DOWN: 'IF_DOWN',               // 接口 shutdown / 没接线 / 对端 shutdown
    VLAN_MISMATCH: 'VLAN_MISMATCH',   // VLAN 不一致、Trunk 不放行、VLAN 未创建
    NO_GATEWAY: 'NO_GATEWAY',         // 主机没配网关 / 网关不在本网段
    NO_ROUTE: 'NO_ROUTE',             // 没有到目的的路由
    ACL_DENY: 'ACL_DENY',             // ACL 拦截
    HOST_UNREACHABLE: 'HOST_UNREACHABLE', // 二层找不到下一跳/目的（ARP 不通、IP 无人持有）
    NO_PATH: 'NO_PATH',               // 物理上就没连到
    TTL_EXPIRED: 'TTL_EXPIRED',       // 路由环路，TTL 耗尽
    FW_POLICY_DENY: 'FW_POLICY_DENY', // 防火墙：接口不在安全区域 / 安全策略 deny / 缺省 deny
    NAT_DENY: 'NAT_DENY',             // NAT：私网源地址出公网没有可用的地址转换
    LACP_DOWN: 'LACP_DOWN',           // 第三批：聚合成员口 LACP/PAgP 协商不起来
    STP_BLOCKED: 'STP_BLOCKED',       // 第三批：广播在 STP 阻塞口停下（只出现在广播扩散里，不是故障）
    LINK_FAULT: 'LINK_FAULT',         // 第四批：线缆/物理链路故障（两端都没 shutdown）
    AGG_DOWN: 'AGG_DOWN',             // 第四批：聚合口成员全部 down，或活动成员数低于下限
    BFD_DOWN: 'BFD_DOWN',             // 第四批：路由绑定的 BFD 会话 down，路由被撤销后没有可用路由
    QOS_RATE_LIMIT: 'QOS_RATE_LIMIT', // 第五批：QoS 限速（CAR/LR）超出部分丢弃；CIR 为 0 时全丢
    QOS_POLICY_DENY: 'QOS_POLICY_DENY', // 第五批：流策略 behavior deny 把这类流量丢弃
    VRF_ISOLATED: 'VRF_ISOLATED',     // 第五批：目的在另一个 VRF（vpn-instance）里，当前 VRF 路由表没有
    IPSEC_DOWN: 'IPSEC_DOWN',         // 第五批：命中感兴趣流但 IPSec 隧道建不起来
    BGP_PEER_DOWN: 'BGP_PEER_DOWN',   // 第六批：没有路由，原因是 BGP 邻居没建立（路由学不到）
    MPLS_LDP_DOWN: 'MPLS_LDP_DOWN',   // 第六批：MPLS 域内相邻 LSR 的 LDP 会话起不来
    MPLS_LABEL_MISSING: 'MPLS_LABEL_MISSING', // 第六批：LDP 正常但目的 FEC 没有分配标签
    DOT1X_AUTH_FAIL: 'DOT1X_AUTH_FAIL', // 第六批：接入口开了 802.1X，终端认证不过，端口未授权
    ISIS_ADJ_DOWN: 'ISIS_ADJ_DOWN',   // 第七批：没有路由，原因是 IS-IS 邻居没起来
    VXLAN_DOWN: 'VXLAN_DOWN',         // 第七批：同网段跨 VTEP 需要走 VXLAN，但隧道建不起来
    STACK_SPLIT: 'STACK_SPLIT'        // 第七批：路径上的堆叠已分裂（双主或 MAD 把一部分成员关了口）
  };
  function lsCode(reason) { return reason === 'LACP_DOWN' ? DROP.LACP_DOWN : reason === 'LINK_FAULT' ? DROP.LINK_FAULT : reason === 'AGG_BELOW_MIN' ? DROP.AGG_DOWN : DROP.IF_DOWN; }

  // ACL 没命中任何规则时的动作：与引擎一致为 deny（06_ipsec.checkAclBound「未命中即拒绝」；主人 2026-12-24 定）
  const DEFAULT_ACL = 'deny';

  function ref(dev, port) {
    return { deviceId: dev.id, hostname: dev.hostname || dev.id, portId: port ? port.id : null, portName: port ? port.name : null };
  }

  /* ---------------- ACL ---------------- */
  const SERVICE = { icmp: { proto: 'icmp' }, http: { proto: 'tcp', dport: 80 }, https: { proto: 'tcp', dport: 443 }, dns: { proto: 'udp', dport: 53 }, ssh: { proto: 'tcp', dport: 22 }, telnet: { proto: 'tcp', dport: 23 }, ftp: { proto: 'tcp', dport: 21 },
    // 第六批：控制面报文（BGP、LDP、IKE、RADIUS、CAPWAP、DHCP），让 ACL 能按端口匹配
    bgp: { proto: 'tcp', dport: 179 }, vxlan: { proto: 'udp', dport: 4789 }, ldp: { proto: 'tcp', dport: 646 }, ike: { proto: 'udp', dport: 500 }, radius: { proto: 'udp', dport: 1812 }, capwap: { proto: 'udp', dport: 5246 }, dhcp: { proto: 'udp', dport: 67 } };
  const PROTO_NUM = { icmp: 1, tcp: 6, udp: 17 };

  function portCond(cond, port) {
    if (!cond) return true;
    if (port == null) return false;
    switch (cond.op) {
      case 'eq': return port === cond.a;
      case 'neq': return port !== cond.a;
      case 'gt': return port > cond.a;
      case 'lt': return port < cond.a;
      case 'range': return port >= cond.a && port <= cond.b;
      default: return true;
    }
  }
  function addrMatch(addr, prefix, wildcard, ip) {
    if (!addr || addr === 'any') return true;
    let pfx = prefix;
    if (pfx == null) pfx = (wildcard == null || wildcard === 0 || wildcard === '0') ? 32 : C.wildcardToPrefix(String(wildcard));
    if (pfx == null) return false; // 不连续反掩码：本模块不支持，按不匹配处理（见假设 A4）
    return C.sameSubnet(addr, pfx, ip);
  }
  function ruleMatches(rule, flow) {
    const f = SERVICE[flow.service] || SERVICE.icmp;
    const rp = rule.proto && rule.proto !== 'ip' ? String(rule.proto) : null;
    if (rp) {
      if (/^\d+$/.test(rp)) { if (PROTO_NUM[f.proto] !== +rp) return false; }
      else if (rp !== f.proto) return false;
    }
    if (rule.dport && !portCond(rule.dport, f.dport)) return false;
    if (rule.sport && !portCond(rule.sport, f.sport)) return false;
    if (!addrMatch(rule.src, rule.srcPrefix, rule.srcWildcard, flow.srcIp)) return false;
    if (!addrMatch(rule.dst, rule.dstPrefix, rule.dstWildcard, flow.dstIp)) return false;
    return true;
  }
  /** 返回 null（放行）或 { aclId, ruleId, direction, iface } */
  function aclCheck(dev, itf, direction, flow, opts) {
    const binds = (dev.aclBindings || []).filter((b) => (b.direction || 'inbound') === direction && (
      (itf.kind === 'vlanif' && b.vlanifId === itf.vlanId) ||
      (itf.kind !== 'vlanif' && itf.port && b.portId === itf.port.id)));
    for (const b of binds) {
      const acl = (dev.acl || []).find((a) => String(a.id) === String(b.aclId));
      if (!acl) continue; // 引用了不存在的 ACL：真机按放行
      const rules = (acl.rules || []).slice().sort((x, y) => (x.ruleId || 0) - (y.ruleId || 0));
      const hit = rules.find((r) => ruleMatches(r, flow));
      const action = hit ? hit.action : (opts.aclDefault === 'permit' ? 'permit' : DEFAULT_ACL); // 只有明确传 'permit' 才放行
      if (action === 'deny') return { aclId: acl.id, ruleId: hit ? hit.ruleId : null, direction, iface: itf.name, implicit: !hit };
    }
    return null;
  }

  function hostDownText(idx, dev, port) {
    const ls = C.linkState(idx, dev, port);
    return linkReasonText(ls.reason, dev, port, ls.peer);
  }

  /* ---------------- 选路 ---------------- */
  function longest(list) { return list.sort((a, b) => b.prefix - a.prefix)[0] || null; }

  /** 返回 { egress, nextHop } 或 { drop:{code,...} } */
  function lookup(idx, dev, dstIp, vrf) {
    const prevV = idx._curVrf; idx._curVrf = vrf;
    try {
      const r = lookupCore(idx, dev, dstIp, vrf);
      // 第五批：当前 VRF 里没路由，但目的在本设备另一个 VRF 的直连网段或路由表里 → 路由隔离
      if (vrf !== undefined && r.drop && r.drop.code === DROP.NO_ROUTE && !C.isHost(dev)) {
        const other = otherVrfHit(idx, dev, dstIp, vrf);
        if (other) return { drop: { code: DROP.VRF_ISOLATED, at: ref(dev, null), vrf: { current: vrf, target: other.vrf, via: other.via },
          detail: `${dev.hostname || dev.id} 上报文在 ${vrfName(vrf)}，而 ${dstIp} 只在${vrfName(other.vrf)}的${other.via === 'connected' ? '直连网段' : '路由表'}里（${other.text}），VRF 之间路由隔离` } };
      }
      return r;
    } finally { idx._curVrf = prevV; }
  }
  function vrfName(v) { return v == null ? '全局路由表' : `VPN 实例 ${v}`; }
  function otherVrfHit(idx, dev, dstIp, vrf) {
    const v6 = C.currentFamily() === 'v6';
    if (v6) return null;
    const itf = C.l3Interfaces(idx, dev).find((i) => (i.vrf || null) !== (vrf || null) && i.prefix != null && C.sameSubnet(i.ip, i.prefix, dstIp));
    if (itf) return { vrf: itf.vrf || null, via: 'connected', text: `${itf.name} ${itf.ip}/${itf.prefix}` };
    const r = (Array.isArray(dev.routes) ? dev.routes : []).find((x) => x && x.family !== 'v6' && C.routeVrf(x) !== (vrf || null) && C.toPrefix(x.mask) != null && C.sameSubnet(x.dest, C.toPrefix(x.mask), dstIp));
    if (r) return { vrf: C.routeVrf(r), via: 'route', text: `${r.dest}/${C.toPrefix(r.mask)}` };
    return null;
  }

  function lookupCore(idx, dev, dstIp, vrf) {
    const v6 = C.currentFamily() === 'v6';
    let itfs = C.l3Interfaces(idx, dev);
    if (vrf !== undefined && !v6 && !C.isHost(dev)) itfs = itfs.filter((i) => (i.vrf || null) === (vrf || null));
    // 二层交换机（l2only，如 S3700）的 Vlanif 只是管理地址，不能当网关出接口（与引擎 routeLookup 一致）
    if (dev.l2only && !C.isHost(dev)) itfs = itfs.filter((i) => i.kind !== 'vlanif' || i.ip === dstIp);
    const onLink = itfs.filter((i) => i.prefix != null && C.sameSubnet(i.ip, i.prefix, dstIp));
    if (C.isHost(dev)) {
      const direct = longest(onLink.slice());
      if (direct) {
        if (!direct.up) return { drop: { code: DROP.IF_DOWN, at: ref(dev, direct.port), iface: direct.name, detail: hostDownText(idx, dev, direct.port) } };
        return { egress: direct, nextHop: dstIp, via: 'connected' };
      }
      const main = itfs[0];
      if (!main) return { drop: { code: DROP.NO_GATEWAY, at: ref(dev, null), detail: v6 ? '主机没有配置 IPv6 地址' : '主机没有配置 IP 地址' } };
      if (!main.gateway) return { drop: { code: DROP.NO_GATEWAY, at: ref(dev, main.port), detail: v6 ? '目的不在本网段，且主机没有配置 IPv6 网关' : '目的不在本网段，且主机没有配置网关' } };
      if (!C.isValidAddr(main.gateway) || !C.sameSubnet(main.ip, main.prefix, main.gateway)) {
        return { drop: { code: DROP.NO_GATEWAY, at: ref(dev, main.port), detail: `网关 ${main.gateway} 不在本网段 ${main.ip}/${main.prefix}` } };
      }
      if (!main.up) return { drop: { code: DROP.IF_DOWN, at: ref(dev, main.port), iface: main.name, detail: hostDownText(idx, dev, main.port) } };
      return { egress: main, nextHop: main.gateway, via: 'gateway' };
    }
    const upLink = onLink.filter((i) => i.up);
    if (upLink.length) return { egress: longest(upLink), nextHop: dstIp, via: 'connected' };
    // 路由表（静态 / OSPF / RIP / BGP 都在 dev.routes，引擎写入）：最长前缀，同长度取优先级 pre 小的（与引擎 bestRouteTo 一致）
    const best = bestRoute(dev, dstIp, v6, idx);
    if (best) {
      const res = resolveRoute(idx, dev, itfs, best, 0, v6);
      const proto = protoOf(best);
      if (res) return { egress: res.egress, nextHop: res.nextHop || dstIp, via: proto === 'static' ? 'static' : proto, route: best, recursed: !!res.recursed };
      if (onLink.length) {
        const d = longest(onLink.slice());
        return { drop: { code: DROP.IF_DOWN, at: ref(dev, d.port || null), iface: d.name, detail: `去往 ${dstIp} 的直连接口 ${d.name} 不通` } };
      }
      // 第四批：下一跳所在直连接口存在但 down —— 报接口 / 链路问题，比「下一跳不可达」更准
      const nhv = best.nextHop ? (v6 ? C.normIp6(best.nextHop) : best.nextHop) : null;
      const nhIf = nhv && longest(itfs.filter((i) => !i.up && i.prefix != null && C.sameSubnet(i.ip, i.prefix, nhv)));
      if (nhIf && nhIf.port) {
        const ls = C.linkState(idx, dev, nhIf.port);
        return { drop: { code: lsCode(ls.reason), at: ref(dev, nhIf.port), iface: nhIf.name, route: routeBrief(best, v6), fault: ls.fault || null, lacp: ls.agg || null, agg: ls.bundle ? bundleBrief(ls.bundle) : null,
          detail: `${dev.hostname || dev.id} 去往 ${dstIp} 的路由 ${routeBrief(best, v6).text} 下一跳 ${nhv} 在接口 ${nhIf.name} 上，但该接口不通：${linkReasonText(ls.reason, dev, nhIf.port, ls.peer, ls.agg, ls)}` } };
      }
      return { drop: { code: DROP.NO_ROUTE, at: ref(dev, null), route: routeBrief(best, v6), detail: `${dev.hostname || dev.id} 上去往 ${dstIp} 的${protoName(proto)}路由 ${routeBrief(best, v6).text} 下一跳 ${best.nextHop || best.ifaceName || '?'} 不可达（没有可用出接口）` } };
    }
    // 直连网段的接口是 down 的：报接口问题，比报「没路由」更准
    if (onLink.length) {
      const d = longest(onLink.slice());
      return { drop: { code: DROP.IF_DOWN, at: ref(dev, d.port || null), iface: d.name, detail: `去往 ${dstIp} 的直连接口 ${d.name} 不通` } };
    }
    return { drop: { code: DROP.NO_ROUTE, at: ref(dev, null), detail: v6 ? `${dev.hostname || dev.id} 没有去往 ${dstIp} 的 IPv6 路由（也没有缺省路由；非主机还要先开全局 ipv6）` : `${dev.hostname || dev.id} 没有去往 ${dstIp} 的路由（也没有缺省路由）` } };
  }

  function viaText(r) {
    if (r.via === 'connected') return '直连';
    if (r.via === 'gateway') return '网关';
    return { static: '静态路由', ospf: 'OSPF 路由', rip: 'RIP 路由', bgp: 'BGP 路由', direct: '直连路由' }[r.via] + (r.recursed ? '，递归' : '');
  }

  /* ---------------- 路由表（第三批：动态路由 / 优先级 / 递归，对齐引擎 05_vrrp bestRouteTo / resolveRoute） ---------------- */
  function protoOf(r) { const p = String((r && r.proto) || 'static').toLowerCase(); return /^ospf/.test(p) ? 'ospf' : /^rip/.test(p) ? 'rip' : /^bgp/.test(p) ? 'bgp' : /^direct/.test(p) ? 'direct' : 'static'; }
  function protoName(p) { return { ospf: ' OSPF ', rip: ' RIP ', bgp: ' BGP ', direct: '直连', static: '静态' }[p] || ''; }
  function routePrefix(r, v6) { return v6 ? C.toPrefix6(r.prefix != null ? r.prefix : r.mask) : C.toPrefix(r.mask); }
  function routeBrief(r, v6) { return { dest: r.dest, prefix: routePrefix(r, v6), nextHop: r.nextHop || null, proto: protoOf(r), pre: r.pre == null ? null : r.pre, text: `${r.dest}/${routePrefix(r, v6)}` }; }
  /* ---------------- 第四批：BFD ----------------
   * 路由绑定 BFD：route.trackBfd = '<会话名>'，或 route.track = 'bfd-session <会话名>'，或 route.bfd = true（按下一跳找会话）。
   * 会话 down 时该路由被撤销（与真机 ip route-static … track bfd-session 一致），转发改用次优路由；都没有则报 BFD_DOWN。 */
  function routeBfdName(dev, r) {
    if (r.trackBfd != null && r.trackBfd !== '') return String(r.trackBfd);
    if (typeof r.track === 'string') { const m = /^bfd(?:-session)?\s+(\S+)/i.exec(r.track.trim()); if (m) return m[1]; }
    if (r.bfd === true && r.nextHop) { const ss = C.bfdSessions(dev).find((x) => x.peerIp === r.nextHop); return ss ? ss.name : '?nexthop:' + r.nextHop; }
    return null;
  }
  const BFD_TEXT = {
    BFD_DISABLED: '本端没有全局开启 BFD（系统视图 bfd）', NOT_COMMITTED: '会话没有 commit', NO_SESSION: '路由引用的 BFD 会话不存在',
    BAD_PEER: 'peer-ip 不是合法地址', PEER_NOT_FOUND: 'peer-ip 在拓扑里找不到对应设备', PEER_UNREACHABLE: '到 peer-ip 不通',
    NO_PEER_SESSION: '对端没有配置指向本端的 BFD 会话', PEER_DISABLED: '对端没有全局开启 BFD', PEER_NOT_COMMITTED: '对端会话没有 commit',
    DISC_MISMATCH: '两端描述符不匹配（本端 local 要等于对端 remote，反之亦然）'
  };
  /** BFD 会话状态：{ name, peerIp, up, reason, reasonText, peer?, drop? } */
  function bfdState(idx, dev, name) {
    if (!idx._bfd) idx._bfd = new Map();
    const key = dev.id + '\u0000' + name;
    if (idx._bfd.has(key)) return idx._bfd.get(key);
    idx._bfd.set(key, { name, up: true, reason: null }); // 防递归：计算期间视为 up
    const sess = C.bfdSessions(dev).find((x) => x.name === name);
    const done = (up, reason, extra) => { const r = Object.assign({ name, peerIp: sess ? sess.peerIp : null, up, reason, reasonText: reason ? BFD_TEXT[reason] : null }, extra || {}); idx._bfd.set(key, r); return r; };
    if (!sess) return done(false, 'NO_SESSION');
    if (!C.bfdEnabled(dev)) return done(false, 'BFD_DISABLED');
    if (!sess.commit) return done(false, 'NOT_COMMITTED');
    if (!C.isValidIp(sess.peerIp)) return done(false, 'BAD_PEER');
    const owner = C.withFamily('v4', () => C.ownerOfIp(idx, sess.peerIp));
    if (!owner) return done(false, 'PEER_NOT_FOUND');
    const tr = C.withFamily('v4', () => traceInner(idx, dev, sess.peerIp, { service: 'icmp', noBfd: true }, 'v4'));
    if (!tr.delivered) return done(false, 'PEER_UNREACHABLE', { peer: owner.device.hostname || owner.device.id, drop: tr.drop ? { code: tr.drop.code, detail: tr.drop.detail, at: tr.drop.at } : null });
    const mine = C.withFamily('v4', () => C.l3Interfaces(idx, dev)).map((i) => i.ip);
    const ps = C.bfdSessions(owner.device).find((x) => mine.includes(x.peerIp));
    const peer = owner.device.hostname || owner.device.id;
    if (!ps) return done(false, 'NO_PEER_SESSION', { peer });
    if (!C.bfdEnabled(owner.device)) return done(false, 'PEER_DISABLED', { peer });
    if (!ps.commit) return done(false, 'PEER_NOT_COMMITTED', { peer });
    const okDisc = (a, b) => a == null || b == null || a === b;
    if (!okDisc(sess.localDisc, ps.remoteDisc) || !okDisc(sess.remoteDisc, ps.localDisc)) return done(false, 'DISC_MISMATCH', { peer, local: sess.localDisc, remote: sess.remoteDisc, peerLocal: ps.localDisc, peerRemote: ps.remoteDisc });
    return done(true, null, { peer });
  }
  function routeWithdrawn(idx, dev, r) {
    if (!idx || idx._noBfd) return null;
    const n = routeBfdName(dev, r);
    if (!n) return null;
    const st = n.indexOf('?nexthop:') === 0 ? { name: null, peerIp: r.nextHop, up: false, reason: 'NO_SESSION', reasonText: BFD_TEXT.NO_SESSION } : bfdState(idx, dev, n);
    return st.up ? null : st;
  }

  function bestRoute(dev, dstIp, v6, idx) {
    let best = null, bp = -1;
    for (const r of (Array.isArray(dev.routes) ? dev.routes : [])) {
      if (!r || r.dest == null) continue;
      if (v6 ? r.family !== 'v6' : r.family === 'v6') continue;
      if (idx && idx._curVrf !== undefined && !v6 && C.routeVrf(r) !== (idx._curVrf || null)) continue;
      const p = routePrefix(r, v6);
      if (p == null || !C.sameSubnet(r.dest, p, dstIp)) continue;
      const wd = !v6 && routeWithdrawn(idx, dev, r);
      if (wd) { if (idx._bfdLog) idx._bfdLog.push({ deviceId: dev.id, hostname: dev.hostname || dev.id, dst: dstIp, route: routeBrief(r, v6), session: wd }); continue; }
      if (!best || p > bp || (p === bp && (+r.pre || 0) < (+best.pre || 0))) { best = r; bp = p; }
    }
    return best;
  }
  /** 路由 → { egress, nextHop, recursed }；下一跳不在直连网段时按路由表递归（最多 4 层）；解析不出返回 null */
  function resolveRoute(idx, dev, itfs, r, depth, v6) {
    const nh = r.nextHop ? (v6 ? C.normIp6(r.nextHop) : r.nextHop) : null;
    if (r.ifaceName) {
      const byName = itfs.find((i) => i.name === r.ifaceName && i.up);
      if (byName) return { egress: byName, nextHop: nh };
    }
    if (nh) {
      const via = longest(itfs.filter((i) => i.up && i.prefix != null && C.sameSubnet(i.ip, i.prefix, nh)));
      if (via) return { egress: via, nextHop: nh };
    }
    if (depth >= 4 || !nh) return null;
    const rec = bestRoute(dev, nh, v6, idx);
    if (!rec || rec === r) return null;
    const sub = resolveRoute(idx, dev, itfs, rec, depth + 1, v6);
    return sub ? { egress: sub.egress, nextHop: sub.nextHop || nh, recursed: true } : null;
  }

  /* ---------------- 二层送达 ---------------- */
  /** 某设备是否在 (vid 或 p2p) 域里持有 ip；返回对应的三层接口 */
  function ownerIface(idx, dev, port, vid, ip, aux) {
    const itfs = C.l3Interfaces(idx, dev);
    // NAT 代答：nat server 的公网地址、回程时 NAT 地址池里的地址，由做 NAT 的设备收下
    if (port && port.mode === 'routed' && !C.isHost(dev) && !port.shutdown &&
        Array.isArray(port.natServers) && port.natServers.some((ns) => ns && ns.globalIp === ip)) {
      return { name: port.name, kind: 'port', port, ip, prefix: C.toPrefix(port.mask), up: true, natGlobal: true };
    }
    if (aux && aux.owners && aux.owners.get(ip) === dev.id && !C.isHost(dev)) {
      return { name: port ? port.name : 'NAT', kind: 'port', port: port || null, ip, prefix: 32, up: true, natPool: true };
    }
    if (C.isHost(dev) || (port && port.mode === 'routed')) {
      return itfs.find((i) => i.kind === 'port' && i.port === port && i.ip === ip) ||
        itfs.find((i) => i.kind === 'subif' && i.port === port && i.ip === ip && (vid == null || i.vlanId === vid)) || null;
    }
    if (vid != null) return itfs.find((i) => i.kind === 'vlanif' && i.vlanId === vid && i.ip === ip && i.up) || null;
    return null;
  }

  /** 端口的接入 VLAN（access 用 vlan，trunk 未打标签的按 1，见假设 A2） */
  function accessVid(port) { return port.mode === 'access' || port.mode == null ? (port.vlan == null ? 1 : port.vlan) : 1; }

  /**
   * 从 dev 的出接口 egress 出发，在二层域里找持有 targetIp 的设备。
   * 成功：{ ok:true, device, iface, hops:[{from,to,vlan}] }
   * 失败：{ ok:false, drop:{ code, at, detail, vlan } , hops }
   */
  function l2Deliver(idx, dev, egress, targetIp, aux) {
    const useStp = !(aux && aux.stp === false);
    let vid = null;
    let start = []; // 起点：[{ device, viaPort(入端口,可空), onlyPort(只从这个端口出,可空), hops }]
    if (egress.kind === 'vlanif') {
      vid = egress.vlanId;
      start.push({ device: dev, viaPort: null, onlyPort: null, hops: [] });
    } else {
      const p = egress.port;
      const ls = C.linkState(idx, dev, p);
      if (!ls.up) return { ok: false, drop: { code: lsCode(ls.reason), at: ref(dev, p), lacp: ls.agg || null, fault: ls.fault || null, agg: ls.bundle ? bundleBrief(ls.bundle) : null, detail: linkReasonText(ls.reason, dev, p, ls.peer, ls.agg, ls) }, hops: [] };
      const peer = ls.peer;
      const tag = egress.kind === 'subif' ? egress.vlanId : null;
      const hop = { from: ref(dev, p), to: ref(peer.device, peer.port), vlan: tag };
      if (!C.isSwitch(peer.device) || peer.port.mode === 'routed') {
        const own = ownerIface(idx, peer.device, peer.port, tag, targetIp, aux);
        if (own) return { ok: true, device: peer.device, iface: own, hops: [hop], vlan: tag };
        return { ok: false, drop: explainMiss(idx, dev, egress, targetIp, null), hops: [] };
      }
      vid = tag != null ? tag : accessVid(peer.port);
      if (!C.portCarriesVlan(peer.port, vid) || !C.vlanExists(peer.device, vid)) {
        return { ok: false, drop: explainMiss(idx, dev, egress, targetIp, vid), hops: [] };
      }
      hop.vlan = vid;
      start.push({ device: peer.device, viaPort: peer.port, onlyPort: null, hops: [hop] });
      const own0 = ownerIface(idx, peer.device, null, vid, targetIp, aux);
      if (own0) return { ok: true, device: peer.device, iface: own0, hops: [hop], vlan: vid };
    }
    const visited = new Set([dev.id]);
    start.forEach((s) => visited.add(s.device.id));
    const queue = start.slice();
    while (queue.length) {
      const cur = queue.shift();
      for (const p of cur.device.ports) {
        if (cur.viaPort && p.id === cur.viaPort.id) continue;
        if (!C.portCarriesVlan(p, vid)) continue;
        const ls = C.linkState(idx, cur.device, p);
        if (!ls.up) continue;
        const peer = ls.peer;
        if (visited.has(peer.device.id)) continue;
        if (useStp && (C.stpBlocked(idx, cur.device, p, vid) || C.stpBlocked(idx, peer.device, peer.port, vid))) continue;
        const hop = { from: ref(cur.device, p), to: ref(peer.device, peer.port), vlan: vid };
        const hops = cur.hops.concat([hop]);
        if (C.isSwitch(peer.device) && peer.port.mode !== 'routed') {
          if (!C.portCarriesVlan(peer.port, vid) || !C.vlanExists(peer.device, vid)) continue;
          visited.add(peer.device.id);
          const own = ownerIface(idx, peer.device, null, vid, targetIp, aux);
          if (own) return { ok: true, device: peer.device, iface: own, hops, vlan: vid };
          queue.push({ device: peer.device, viaPort: peer.port, hops });
        } else {
          // 主机 / 路由口：二层到此为止。trunk 出去的带标签，对端必须是对应子接口（单臂路由）
          const tagged = p.mode === 'trunk' && vid !== 1;
          const own = ownerIface(idx, peer.device, peer.port, tagged ? vid : null, targetIp, aux);
          if (own && (!tagged || own.kind === 'subif') && (tagged || own.kind !== 'subif')) {
            return { ok: true, device: peer.device, iface: own, hops, vlan: vid };
          }
        }
      }
    }
    return { ok: false, drop: explainMiss(idx, dev, egress, targetIp, vid), hops: [] };
  }

  const RAW_TEXT = { ADMIN_DOWN: 'shutdown', PEER_ADMIN_DOWN: '对端 shutdown', NO_CABLE: '没接线', LINK_FAULT: '链路故障', LACP_DOWN: 'LACP 协商失败' };
  function bundleBrief(b) { return { deviceId: b.deviceId, hostname: b.hostname, trunkId: b.trunkId, active: b.active, total: b.total, least: b.least, members: b.members.map((m) => ({ name: m.name, up: m.up, reason: m.reason, fault: m.fault })) }; }
  function bundleText(b) {
    if (!b) return '聚合口 down';
    const bad = b.members.filter((m) => !m.up).map((m) => `${m.name} ${m.fault ? C.faultText(m.fault) : RAW_TEXT[m.reason] || m.reason}`).join('、');
    if (b.least != null && b.active < b.least && b.active > 0) return `${b.hostname} Eth-Trunk ${b.trunkId} 活动成员 ${b.active}/${b.total}，低于下限 ${b.least}，整组 down（${bad}）`;
    return `${b.hostname} Eth-Trunk ${b.trunkId} 的 ${b.total} 个成员全部 down：${bad}`;
  }
  function linkReasonText(reason, dev, port, peer, agg, ls) {
    const n = `${dev.hostname || dev.id} ${port ? port.name : ''}`.trim();
    if (reason === 'ADMIN_DOWN') return `${n} 被 shutdown`;
    if (reason === 'NO_CABLE') return `${n} 没有接线`;
    if (reason === 'PEER_ADMIN_DOWN') return `${n} 的对端 ${peer.device.hostname || peer.device.id} ${peer.port.name} 被 shutdown`;
    if (reason === 'LINK_FAULT') return `${n} 到 ${peer.device.hostname || peer.device.id} ${peer.port.name} 的${C.faultText((ls && ls.fault) || 'down')}（两端都没 shutdown）`;
    if (reason === 'AGG_BELOW_MIN') return bundleText(ls && ls.bundle);
    if (reason === 'LACP_DOWN') return `${n}（Eth-Trunk ${port.trunkId}）聚合协商失败：${agg && agg.reason ? agg.reason : '两端模式不兼容'}`;
    return `${n} 不通`;
  }

  /**
   * 送达失败时解释原因：不看端口状态 / VLAN，先找一条「物理连线」路径到目标，再沿路逐段检查第一处问题。
   */
  function explainMiss(idx, dev, egress, targetIp, vid) {
    const owner = C.ownerOfIp(idx, targetIp);
    if (!owner) return { code: DROP.HOST_UNREACHABLE, at: ref(dev, egress.port || null), vlan: vid, detail: `全网没有设备持有 ${targetIp}（ARP 无应答）` };
    const target = owner.device;
    // 物理 BFS：只穿过交换机
    const startPorts = egress.kind === 'vlanif' ? dev.ports.filter((p) => p.mode !== 'routed') : [egress.port];
    const prev = new Map();
    const q = [];
    const seen = new Set([dev.id]);
    startPorts.forEach((p) => {
      const peer = idx.peerOf(dev, p);
      if (!peer || seen.has(peer.device.id)) return;
      seen.add(peer.device.id);
      prev.set(peer.device.id, { from: dev, fromPort: p, toPort: peer.port });
      q.push(peer.device);
    });
    let found = dev.id === target.id;
    while (q.length && !found) {
      const d = q.shift();
      if (d.id === target.id) { found = true; break; }
      if (!C.isSwitch(d)) continue;
      for (const p of d.ports) {
        const peer = idx.peerOf(d, p);
        if (!peer || seen.has(peer.device.id)) continue;
        seen.add(peer.device.id);
        prev.set(peer.device.id, { from: d, fromPort: p, toPort: peer.port });
        q.push(peer.device);
      }
    }
    if (!found && !prev.has(target.id)) {
      return { code: DROP.NO_PATH, at: ref(dev, egress.port || null), vlan: vid, detail: `${dev.hostname || dev.id} 与 ${target.hostname || target.id} 之间没有二层连线（中间隔着三层设备或没接线）` };
    }
    // 还原路径
    const segs = [];
    let cur = target.id;
    while (cur !== dev.id && prev.has(cur)) { const s = prev.get(cur); segs.unshift({ a: s.from, ap: s.fromPort, b: idx.getDevice(cur), bp: s.toPort }); cur = s.from.id; }
    let v = vid;
    if (egress.kind === 'vlanif' && !C.vlanExists(dev, v)) return { code: DROP.VLAN_MISMATCH, at: ref(dev, null), vlan: v, detail: `${dev.hostname} 上没有创建 VLAN ${v}` };
    for (const s of segs) {
      if (s.ap.trunkId != null) {
        const b = C.aggBundle(idx, s.a, s.ap.trunkId);
        const pb = s.bp.trunkId != null ? C.aggBundle(idx, s.b, s.bp.trunkId) : null;
        const allLacp = b.members.every((m) => m.reason === 'LACP_DOWN');
        if (b.total >= 2 && b.active === 0 && !allLacp) return { code: DROP.AGG_DOWN, at: ref(s.a, s.ap), vlan: v, agg: bundleBrief(b), detail: bundleText(b) };
        const low = [b, pb].find((x) => x && x.least != null && x.active < x.least && x.active > 0);
        if (low) return { code: DROP.AGG_DOWN, at: { deviceId: low.deviceId, hostname: low.hostname, portId: null, portName: 'Eth-Trunk' + low.trunkId }, vlan: v, agg: bundleBrief(low), detail: bundleText(low) };
      }
      if (s.ap.shutdown) return { code: DROP.IF_DOWN, at: ref(s.a, s.ap), vlan: v, detail: `${s.a.hostname} ${s.ap.name} 被 shutdown` };
      if (s.bp.shutdown) return { code: DROP.IF_DOWN, at: ref(s.b, s.bp), vlan: v, detail: `${s.b.hostname} ${s.bp.name} 被 shutdown` };
      const flt = C.cableFault((idx.peerOf(s.a, s.ap) || {}).cable);
      if (flt) return { code: DROP.LINK_FAULT, at: ref(s.a, s.ap), vlan: v, fault: flt, detail: linkReasonText('LINK_FAULT', s.a, s.ap, idx.peerOf(s.a, s.ap), null, { fault: flt }) };
      const ag = C.aggState(idx, s.a, s.ap);
      if (ag && !ag.up) return { code: DROP.LACP_DOWN, at: ref(s.a, s.ap), vlan: v, lacp: ag, detail: linkReasonText('LACP_DOWN', s.a, s.ap, null, ag) };
      const aL2 = C.isSwitch(s.a) && s.ap.mode !== 'routed';
      const bL2 = C.isSwitch(s.b) && s.bp.mode !== 'routed';
      if (v == null && bL2) v = accessVid(s.bp);
      if (aL2 && !C.portCarriesVlan(s.ap, v)) return { code: DROP.VLAN_MISMATCH, at: ref(s.a, s.ap), vlan: v, detail: vlanText(s.a, s.ap, v) };
      if (bL2) {
        if (!C.vlanExists(s.b, v)) return { code: DROP.VLAN_MISMATCH, at: ref(s.b, s.bp), vlan: v, detail: `${s.b.hostname} 上没有创建 VLAN ${v}` };
        if (!C.portCarriesVlan(s.bp, v)) return { code: DROP.VLAN_MISMATCH, at: ref(s.b, s.bp), vlan: v, detail: vlanText(s.b, s.bp, v) };
      }
    }
    // 走到目标：目标接口在别的 VLAN / 网段
    const tItf = owner.iface;
    if (tItf.kind === 'vlanif' && v != null && tItf.vlanId !== v) {
      const first = segs.find((s) => C.isSwitch(s.b) && s.bp.mode !== 'routed' && s.bp.mode !== 'trunk' && s.bp.mode !== 'hybrid');
      const where = first ? `${first.b.hostname} ${first.bp.name} 属于 VLAN ${v}` : `报文在 VLAN ${v}`;
      return { code: DROP.VLAN_MISMATCH, at: first ? ref(first.b, first.bp) : ref(target, null), vlan: v, detail: `${where}，而 ${targetIp} 在 ${target.hostname} 的 Vlanif${tItf.vlanId}（VLAN ${tItf.vlanId}）` };
    }
    if (!tItf.up) return { code: DROP.IF_DOWN, at: ref(target, tItf.port || null), vlan: v, detail: `${target.hostname} 的 ${tItf.name} 不通` };
    return { code: DROP.HOST_UNREACHABLE, at: ref(target, tItf.port || null), vlan: v, detail: `二层能到 ${target.hostname}，但 ${targetIp} 不在出接口所在的二层域` };
  }

  function vlanText(dev, port, vid) {
    if (port.mode === 'trunk' || port.mode === 'hybrid') return `${dev.hostname} ${port.name} 是 Trunk，没有放行 VLAN ${vid}`;
    return `${dev.hostname} ${port.name} 属于 VLAN ${port.vlan == null ? 1 : port.vlan}，报文在 VLAN ${vid}`;
  }

  /* ---------------- 防火墙安全策略（对齐引擎 07_firewall.checkFirewall） ---------------- */
  const ZONE_NAMES = ['local', 'trust', 'untrust', 'dmz'];
  function zoneOfIface(dev, itf) {
    if (!dev.zones || !itf) return null;
    const names = [itf.name, itf.port && itf.port.name].filter(Boolean);
    const zs = Object.keys(dev.zones);
    const ordered = ZONE_NAMES.filter((z) => zs.includes(z)).concat(zs.filter((z) => !ZONE_NAMES.includes(z)));
    for (const z of ordered) {
      const members = Array.isArray(dev.zones[z]) ? dev.zones[z] : [];
      if (names.some((n) => members.indexOf(n) >= 0)) return z;
    }
    return null;
  }
  function fwAddrMatch(cond, ip) {
    if (!cond || cond === 'any' || !cond.ip) return true;
    if (!C.isValidIp(ip)) return false;
    if (cond.prefix == null) return ip === cond.ip;
    const p = C.toPrefix(cond.prefix);
    return p != null && C.sameSubnet(cond.ip, p, ip);
  }
  /** 放行返回 null；拒绝返回 { reason:'NO_ZONE_IN'|'NO_ZONE_OUT'|'POLICY_DENY'|'DEFAULT_DENY', srcZone, dstZone, policy, detail } */
  function fwCheck(dev, ingress, egress, flow) {
    const srcZone = ingress ? zoneOfIface(dev, ingress) : 'local';
    const dstZone = egress ? zoneOfIface(dev, egress) : 'local';
    const h = dev.hostname || dev.id;
    if (ingress && !srcZone) return { reason: 'NO_ZONE_IN', srcZone: null, dstZone, policy: null, iface: ingress.name, detail: `${h} 的入接口 ${ingress.name} 不属于任何安全区域，报文被丢弃` };
    if (egress && !dstZone) return { reason: 'NO_ZONE_OUT', srcZone, dstZone: null, policy: null, iface: egress.name, detail: `${h} 的出接口 ${egress.name} 不属于任何安全区域，报文被丢弃` };
    if (srcZone === 'local' || dstZone === 'local') return null;
    const svc = String(flow.service || 'icmp').toLowerCase();
    const pols = Array.isArray(dev.securityPolicies) ? dev.securityPolicies : [];
    for (const p of pols) {
      if (!p) continue;
      if (p.srcZone && p.srcZone !== 'any' && p.srcZone !== srcZone) continue;
      if (p.dstZone && p.dstZone !== 'any' && p.dstZone !== dstZone) continue;
      const want = String(p.service || 'any').toLowerCase();
      if (want !== 'any' && want !== svc) continue;
      if (!fwAddrMatch(p.srcAddr, flow.srcIp) || !fwAddrMatch(p.dstAddr, flow.dstIp)) continue;
      if (p.action === 'permit') return null;
      return { reason: 'POLICY_DENY', srcZone, dstZone, policy: p.name || null, detail: `${h} 的安全策略 ${p.name || '(未命名)'} 拒绝：${srcZone}(${flow.srcIp}) → ${dstZone}(${flow.dstIp}) ${svc}` };
    }
    return { reason: 'DEFAULT_DENY', srcZone, dstZone, policy: null, detail: `${h} 上没有匹配的安全策略，按缺省 deny 丢弃：${srcZone}(${flow.srcIp}) → ${dstZone}(${flow.dstIp}) ${svc}` };
  }

  /* ---------------- NAT（对齐引擎 08_nat.applyNatOnEgress / 06_ipsec.matchNatServer） ---------------- */
  /** 返回 {}（不需要转换）/ { translated, aclId, pool } / { blocked:{ reason, aclId, detail } } */
  function natEgress(dev, egress, srcIp, dstIp) {
    if (!srcIp || !dstIp || C.isHost(dev)) return {};
    if (!C.isPrivateIp(srcIp) || C.isPrivateIp(dstIp)) return {};
    const port = egress && egress.kind === 'port' ? egress.port : null;
    const name = egress ? egress.name : '出口';
    const cfg = port && port.nat && typeof port.nat === 'object' ? port.nat : null;
    if (cfg && cfg.aclId != null) {
      const acl = (dev.acl || []).find((a) => String(a.id) === String(cfg.aclId));
      const matched = acl && (acl.rules || []).some((r) => r && r.action === 'permit' &&
        addrMatch(r.src, r.srcPrefix, r.srcWildcard, srcIp) && addrMatch(r.dst, r.dstPrefix, r.dstWildcard, dstIp));
      if (matched) {
        let addr = null, pool = null;
        if (cfg.addrGroup != null) {
          const g = (dev.natAddrGroups || []).find((x) => x && String(x.id) === String(cfg.addrGroup));
          const sec = g && Array.isArray(g.sections) && g.sections[0];
          if (sec && C.isValidIp(sec.start)) { addr = sec.start; pool = g.id; }
        }
        if (!addr && C.isValidIp(port.ip)) addr = port.ip;
        if (addr) return { translated: addr, aclId: cfg.aclId, pool };
        return { blocked: { reason: 'NO_PUBLIC_ADDR', aclId: cfg.aclId, detail: `出口 ${name} 的 NAT 无法确定公网地址（Easy IP 需要接口有 IP，或地址池里要有地址）` } };
      }
      return { blocked: { reason: 'ACL_MISS', aclId: cfg.aclId, detail: `私网源地址 ${srcIp} 未匹配 ACL ${cfg.aclId}，出口 ${name} 不做 NAT，报文被丢弃` } };
    }
    if (port && C.isValidIp(port.ip) && C.isPrivateIp(port.ip)) return {};
    return { blocked: { reason: 'NO_NAT_CONFIG', aclId: null, detail: `私网源地址 ${srcIp} 去往公网 ${dstIp}，出口 ${name} 没有配置 nat outbound，报文被丢弃` } };
  }
  function natServerHit(dev, ip) {
    for (const p of dev.ports || []) {
      for (const ns of (Array.isArray(p.natServers) ? p.natServers : [])) {
        if (ns && ns.globalIp === ip && C.isValidIp(ns.insideIp)) return { ns, port: p };
      }
    }
    return null;
  }

  /* ---------------- 单播逐跳 ---------------- */
  /**
   * trace(idx, srcDev, dstIp, opts) → { delivered, events, drop, l3Path, flow, finalSrc, finalDst, nat[], fwPassed[] }
   * events: { seq, type:'l2'|'l3'|'nat'|'fw'|'deliver'|'drop', from, to, at, vlan, detail, code }
   * opts（都可选）：srcIp, service, maxHops, aclDefault(默认 'deny'),
   *   reverseNat: 去程 nat[]（查回程时传，做反向转换）, fwSessions: 去程放行过的防火墙 id[]（回程按会话放行）,
   *   returnPath: true 表示这是回程推演（不做「私网源出公网须 NAT」的丢弃判定）
   */
  function trace(idx, srcDev, dstIp, opts) {
    // 第三批：按目的地址自动选地址族；IPv6 只做直连 + 路由表（与引擎 forward6 一致：不做 ACL / 防火墙 / NAT）
    const fam = C.familyOf(dstIp) || 'v4';
    return C.withFamily(fam, () => traceInner(idx, srcDev, fam === 'v6' ? C.normIp6(dstIp) : dstIp, opts, fam));
  }

  /* ---------------- 第五批：QoS 限速 / 流策略 ----------------
   * 来源：port.qos = { inbound?, outbound? }，每项 { cir?(kbps), deny?:true, match?:{ aclId } }（新增可选字段）；
   *      或接口下 qos car|lr inbound|outbound cir N、traffic-policy P inbound|outbound（P → classifier/behavior 块，behavior 里 car cir N 或 deny）。
   * 只有给了流量速率（opts.rateKbps）才算丢包比例；没给就只记录限速点。 */
  function blkByHead(dev, re) {
    const blk = dev.xcfg && dev.xcfg.blk;
    if (!blk || typeof blk !== 'object') return null;
    for (const k of Object.keys(blk)) { const b = blk[k]; if (b && typeof b.head === 'string' && re.test(b.head.trim())) return b; }
    return null;
  }
  const subLines = (b) => (b && Array.isArray(b.sub) ? b.sub : []).map((e) => String((e && (e.t || e.k)) || '').trim());
  function classifierMatches(dev, cname, flow) {
    const b = blkByHead(dev, new RegExp('^traffic classifier ' + cname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)', 'i'));
    if (!b) return false;
    const and = /operator and/i.test(b.head);
    const conds = subLines(b).filter((l) => /^if-match /i.test(l)).map((l) => {
      if (/^if-match any$/i.test(l)) return true;
      const m = /^if-match acl (\S+)/i.exec(l);
      if (m) { const acl = (dev.acl || []).find((a) => String(a.id) === m[1]); if (!acl) return false; const r = (acl.rules || []).find((x) => x && ruleMatches(x, flow)); return !!r && r.action === 'permit'; }
      const d = /^if-match dscp (\d+)/i.exec(l);
      if (d) return flow.dscp != null && +d[1] === +flow.dscp;
      return false;
    });
    if (!conds.length) return false;
    return and ? conds.every(Boolean) : conds.some(Boolean);
  }
  function qosRules(dev, itf, dir, flow) {
    const out = [];
    const obj = itf.kind === 'vlanif' ? itf.vlanif : itf.port;
    const q = obj && obj.qos && typeof obj.qos === 'object' ? obj.qos[dir] : null;
    if (q && typeof q === 'object') {
      let hit = true;
      if (q.match && q.match.aclId != null) { const acl = (dev.acl || []).find((a) => String(a.id) === String(q.match.aclId)); const r = acl && (acl.rules || []).find((x) => x && ruleMatches(x, flow)); hit = !!r && r.action === 'permit'; }
      if (hit) {
        if (q.deny === true) out.push({ kind: 'deny', source: 'port.qos' });
        const cir = q.cir != null ? +q.cir : q.car != null ? +q.car : null;
        if (cir != null && isFinite(cir) && cir >= 0) out.push({ kind: 'car', cir, source: 'port.qos', queueLimit: q.queueLimit != null ? +q.queueLimit : null });
      }
    }
    C.ifcLines(dev, itf.name).forEach((l) => {
      let m = /^qos (car|lr) (inbound|outbound) cir (\d+)/i.exec(l);
      if (m && m[2].toLowerCase() === dir) out.push({ kind: 'car', cir: +m[3], source: l });
      m = /^traffic-policy (\S+) (inbound|outbound)$/i.exec(l);
      if (m && m[2].toLowerCase() === dir) {
        const pol = blkByHead(dev, new RegExp('^(?:traffic|qos) policy ' + m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'));
        for (const cl of subLines(pol)) {
          const cb = /^classifier (\S+) behavior (\S+)/i.exec(cl);
          if (!cb || !classifierMatches(dev, cb[1], flow)) continue;
          const beh = blkByHead(dev, new RegExp('^traffic behavior ' + cb[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'));
          const bl = subLines(beh);
          if (bl.some((x) => /^deny$/i.test(x))) out.push({ kind: 'deny', source: `traffic-policy ${m[1]}（classifier ${cb[1]} behavior ${cb[2]}）` });
          const car = bl.map((x) => /^car cir (\d+)/i.exec(x)).find(Boolean);
          if (car) out.push({ kind: 'car', cir: +car[1], source: `traffic-policy ${m[1]}（classifier ${cb[1]} behavior ${cb[2]}）` });
          break; // 第一条命中的 classifier 生效
        }
      }
    });
    return out;
  }
  function queueOf(dscp) {
    const d = dscp == null ? 0 : +dscp;
    if (d === 46) return 'EF';
    if (d >= 48) return 'CS' + Math.floor(d / 8);
    if (d >= 10 && d <= 38 && d % 2 === 0) return 'AF' + Math.floor(d / 8);
    return 'BE';
  }

  /* ---------------- 第五批：IPSec 隧道（对齐引擎 06_ipsec.ipsecEgress，并补真机必需的协商检查） ---------------- */
  const IPSEC_TEXT = {
    ACL_MISSING: '策略引用的 ACL 不存在', PEER_MISSING: '策略引用的 IKE 对端不存在', NO_REMOTE: 'IKE 对端没配 remote-address',
    NO_PSK: 'IKE 对端没配 pre-shared-key', PEER_NOT_FOUND: 'remote-address 在拓扑里没有设备持有', NO_REVERSE_POLICY: '对端没有匹配反向流量的已应用 IPSec 策略',
    PSK_MISMATCH: '两端预共享密钥不一致，IKE 认证失败', REMOTE_MISMATCH: '对端的 remote-address 没指向本端', PROPOSAL_MISSING: '策略没引用安全提议或提议不存在',
    PROPOSAL_MISMATCH: '两端安全提议（加密/认证算法）不一致', VERSION_MISMATCH: '两端 IKE 版本不一致', UNDERLAY_DOWN: '到隧道对端公网地址不通，IKE 报文到不了'
  };
  function ipsecCheck(idx, dev, port, flow) {
    const ip = dev.ipsec;
    if (!ip || typeof ip !== 'object' || !port) return null;
    const pol = (Array.isArray(ip.policies) ? ip.policies : []).find((p) => p && p.applied && p.ifaceName === port.name);
    if (!pol) return null;
    const fail = (reason, extra) => ({ down: Object.assign({ reason, reasonText: IPSEC_TEXT[reason], policy: pol.name, iface: port.name }, extra || {}) });
    const acl = (dev.acl || []).find((a) => a && String(a.id) === String(pol.aclId));
    if (!acl) return fail('ACL_MISSING', { aclId: pol.aclId == null ? null : pol.aclId });
    const r = (Array.isArray(acl.rules) ? acl.rules : []).find((x) => x && ruleMatches(x, flow));
    if (!r || r.action !== 'permit') return null; // 不是感兴趣流：明文走
    const peers = Array.isArray(ip.ikePeers) ? ip.ikePeers : [];
    const peer = peers.find((x) => x && x.name === pol.peerName);
    if (!peer) return fail('PEER_MISSING', { peer: pol.peerName || null });
    if (!peer.remoteAddress) return fail('NO_REMOTE', { peer: peer.name });
    if (!peer.psk) return fail('NO_PSK', { peer: peer.name });
    const owner = C.isValidIp(peer.remoteAddress) ? C.ownerOfIp(idx, peer.remoteAddress) : null;
    if (!owner || owner.device === dev) return fail('PEER_NOT_FOUND', { peer: peer.name, remote: peer.remoteAddress });
    const pd = owner.device;
    const pip = pd.ipsec && typeof pd.ipsec === 'object' ? pd.ipsec : {};
    const rflow = { srcIp: flow.dstIp, dstIp: flow.srcIp, service: flow.service };
    let back = null;
    for (const bp of (Array.isArray(pip.policies) ? pip.policies : [])) {
      if (!bp || !bp.applied) continue;
      const bacl = (pd.acl || []).find((a) => a && String(a.id) === String(bp.aclId));
      const br = bacl && (bacl.rules || []).find((x) => x && ruleMatches(x, rflow));
      if (br && br.action === 'permit') { back = bp; break; }
    }
    const base = { peer: peer.name, remote: peer.remoteAddress, peerDevice: pd.hostname || pd.id };
    if (!back) return fail('NO_REVERSE_POLICY', base);
    const bpeer = (Array.isArray(pip.ikePeers) ? pip.ikePeers : []).find((x) => x && x.name === back.peerName);
    if (!bpeer || !bpeer.psk) return fail('NO_REVERSE_POLICY', Object.assign({ detail: '对端策略的 IKE 对端不完整' }, base));
    if (String(bpeer.psk) !== String(peer.psk)) return fail('PSK_MISMATCH', base);
    const myIps = C.l3Interfaces(idx, dev).map((i) => i.ip);
    if (bpeer.remoteAddress && !myIps.includes(bpeer.remoteAddress)) return fail('REMOTE_MISMATCH', Object.assign({ peerRemote: bpeer.remoteAddress }, base));
    if ((peer.version || 1) !== (bpeer.version || 1)) return fail('VERSION_MISMATCH', Object.assign({ local: peer.version || 1, remoteVersion: bpeer.version || 1 }, base));
    const props = (d, n) => (Array.isArray(d.ipsec.proposals) ? d.ipsec.proposals : []).find((x) => x && x.name === n);
    if (pol.proposalName != null || back.proposalName != null) {
      const a = pol.proposalName != null ? props(dev, pol.proposalName) : null, b = back.proposalName != null ? props(pd, back.proposalName) : null;
      if (!a || !b) return fail('PROPOSAL_MISSING', Object.assign({ proposal: !a ? pol.proposalName : back.proposalName }, base));
      if ((a.enc || '') !== (b.enc || '') || (a.auth || '') !== (b.auth || '')) return fail('PROPOSAL_MISMATCH', Object.assign({ local: { enc: a.enc, auth: a.auth }, remoteProposal: { enc: b.enc, auth: b.auth } }, base));
    }
    // 底层（公网）可达：IKE / ESP 外层报文从本端公网口到对端公网地址
    const outerSrc = C.isValidIp(port.ip) ? port.ip : (myIps[0] || null);
    const under = traceInner(idx, dev, peer.remoteAddress, { service: 'ike', srcIp: outerSrc, noIpsec: true, noBfd: true, returnPath: true }, 'v4');
    if (!under.delivered) return fail('UNDERLAY_DOWN', Object.assign({ inner: under.drop ? { code: under.drop.code, detail: under.drop.detail, at: under.drop.at } : null }, base));
    const bport = (pd.ports || []).find((x) => x.name === back.ifaceName) || null;
    const spi = (Math.abs([...(flow.srcIp + '|' + flow.dstIp + '|' + pol.name)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 0)) % 0xffffff).toString(16).toUpperCase().padStart(8, '0').slice(-8);
    return { up: { policy: pol.name, peer: peer.name, peerDev: pd, peerPort: bport, peerPolicy: back.name, outer: { src: outerSrc, dst: peer.remoteAddress }, spi, proto: 'ESP', mode: 'Tunnel', underlay: under.events.filter((e) => e.type === 'l2' || e.type === 'l3') } };
  }

  /* ================= 第六批：BGP 邻居（对齐引擎 route_plus.sessions，并补真机检查） =================
   * 读取：dev.xcfg.bgp = { as, rid, peers: { ip: { as, multihop, connectIf, password? } } }（引擎字段）；
   *      认证密码也认配置行 peer X password … / neighbor X password …（含思科 dev.cisco.x.sec）。 */
  function bgpOf(d) { const b = d && ((d.xcfg && d.xcfg.bgp) || d.bgp); return b && typeof b === 'object' && b.as != null && b.as !== '' ? b : null; }
  function bgpPeers(b) { return b && b.peers && typeof b.peers === 'object' && !Array.isArray(b.peers) ? b.peers : {}; }
  function allCfgLines(d) {
    const out = C.cfgLines(d);
    const sec = d && d.cisco && d.cisco.x && d.cisco.x.sec;
    if (sec && typeof sec === 'object') Object.keys(sec).forEach((h) => { out.push(h); (Array.isArray(sec[h]) ? sec[h] : []).forEach((e) => { const t = e && typeof e === 'object' ? e.t || e.k : e; if (typeof t === 'string') out.push(t.trim()); }); });
    return out;
  }
  function bgpPassword(d, ip, pr) {
    if (pr && pr.password != null && pr.password !== '') return String(pr.password);
    for (const l of allCfgLines(d)) { const m = /^(?:peer|neighbor) (\S+) password (?:cipher |simple |0 |7 )?(\S+)/i.exec(l); if (m && m[1] === ip) return m[2]; }
    return null;
  }
  const BGP_TEXT = {
    PEER_NOT_FOUND: '对端地址不属于任何设备', PEER_NO_BGP: '对端没有启用 BGP', AS_MISMATCH: 'peer 指定的 AS 与对端实际 AS 不一致',
    NO_BACK_PEER: '对端没有配置指向本端的 peer', BACK_AS_MISMATCH: '对端 peer 里写的本端 AS 不对', NO_ROUTE: '到对端地址没有路由',
    EBGP_MULTIHOP: 'EBGP 邻居不直连，没配 ebgp-max-hop', PEER_UNREACHABLE: '到对端 TCP 179 不通', BACK_UNREACHABLE: '对端回到本端 TCP 179 不通',
    SOURCE_MISMATCH: '本端发起连接用的源地址与对端 peer 配的地址不一致（缺 connect-interface / update-source）', PASSWORD_MISMATCH: '两端 BGP 认证密码不一致',
    RID_CONFLICT: '两端 Router ID 相同'
  };
  // 失败停在哪个状态、走过哪些状态（示意）
  const BGP_FSM = {
    PEER_NOT_FOUND: ['Idle'], PEER_NO_BGP: ['Idle', 'Connect', 'Active'], NO_ROUTE: ['Idle'], EBGP_MULTIHOP: ['Idle'],
    PEER_UNREACHABLE: ['Idle', 'Connect', 'Active'], BACK_UNREACHABLE: ['Idle', 'Connect', 'Active'], NO_BACK_PEER: ['Idle', 'Connect', 'Active'],
    SOURCE_MISMATCH: ['Idle', 'Connect', 'Active'], PASSWORD_MISMATCH: ['Idle', 'Connect', 'Active'],
    AS_MISMATCH: ['Idle', 'Connect', 'OpenSent', 'Idle'], BACK_AS_MISMATCH: ['Idle', 'Connect', 'OpenSent', 'Idle'], RID_CONFLICT: ['Idle', 'Connect', 'OpenSent', 'Idle']
  };
  const BGP_MSG = { Connect: 'TCP SYN → 179', OpenSent: 'OPEN', OpenConfirm: 'KEEPALIVE', Established: 'UPDATE / KEEPALIVE', Active: 'TCP 失败，重试' };
  function bgpSession(idx, a, pip) {
    if (!idx._bgp) idx._bgp = new Map();
    const key = a.id + '\u0000' + pip;
    if (idx._bgp.has(key)) return idx._bgp.get(key);
    const ba = bgpOf(a), pr = bgpPeers(ba)[pip] || {};
    const base = { deviceId: a.id, hostname: a.hostname || a.id, peerIp: pip, localAs: ba ? +ba.as : null, peerAs: pr.as != null ? +pr.as : null };
    idx._bgp.set(key, Object.assign({ state: 'Established', reason: null }, base)); // 防递归
    const done = (reason, extra) => {
      const fsm = reason ? BGP_FSM[reason] || ['Idle'] : ['Idle', 'Connect', 'OpenSent', 'OpenConfirm', 'Established'];
      const notif = reason === 'AS_MISMATCH' || reason === 'BACK_AS_MISMATCH' ? 'NOTIFICATION（Bad Peer AS）' : reason === 'RID_CONFLICT' ? 'NOTIFICATION（Bad BGP Identifier）' : null;
      const r = Object.assign(base, { state: fsm[fsm.length - 1], reason: reason || null, reasonText: reason ? BGP_TEXT[reason] : null, fsm: fsm.map((st, i) => ({ state: st, msg: i === fsm.length - 1 && notif ? notif : BGP_MSG[st] || null })) }, extra || {});
      idx._bgp.set(key, r); return r;
    };
    const own = C.isValidIp(pip) ? C.ownerOfIp(idx, pip) : null;
    if (!own || own.device === a) return done('PEER_NOT_FOUND');
    const b = own.device, bb = bgpOf(b);
    base.peerDeviceId = b.id; base.peerHostname = b.hostname || b.id; base.ebgp = !!bb && +ba.as !== +bb.as;
    if (!bb) return done('PEER_NO_BGP');
    if (+pr.as !== +bb.as) return done('AS_MISMATCH', { expectAs: +bb.as });
    const myIps = C.l3Interfaces(idx, a).map((i) => i.ip);
    const back = Object.keys(bgpPeers(bb)).find((ip) => myIps.includes(ip));
    if (!back) return done('NO_BACK_PEER');
    base.backIp = back;
    if (+bgpPeers(bb)[back].as !== +ba.as) return done('BACK_AS_MISMATCH', { backAs: +bgpPeers(bb)[back].as });
    const lk = C.withFamily('v4', () => lookup(idx, a, pip));
    if (lk.drop && lk.drop.code === DROP.NO_ROUTE) return done('NO_ROUTE');
    const direct = C.l3Interfaces(idx, a).some((i) => i.up && i.prefix != null && C.sameSubnet(i.ip, i.prefix, pip));
    if (base.ebgp && !direct && !pr.multihop) return done('EBGP_MULTIHOP');
    // 补充（真机）：源地址、TCP 可达、认证、Router ID
    let src = null;
    if (pr.connectIf) { const it = C.l3Interfaces(idx, a).find((i) => i.name.toLowerCase().replace(/\s/g, '') === String(pr.connectIf).toLowerCase().replace(/\s/g, '').replace(/^loopback/, 'loopback')); src = it ? it.ip : null; }
    if (!src && !lk.drop && lk.egress) src = lk.egress.ip || null;
    if (src && src !== back) return done('SOURCE_MISMATCH', { source: src });
    const go = C.withFamily('v4', () => traceInner(idx, a, pip, { service: 'bgp', srcIp: src || back, noBgp: true, noMpls: true, noDot1x: true }, 'v4'));
    if (!go.delivered) return done('PEER_UNREACHABLE', { inner: go.drop ? { code: go.drop.code, detail: go.drop.detail, at: go.drop.at } : null });
    const bk = C.withFamily('v4', () => traceInner(idx, b, back, { service: 'bgp', srcIp: pip, noBgp: true, noMpls: true, noDot1x: true, returnPath: true }, 'v4'));
    if (!bk.delivered) return done('BACK_UNREACHABLE', { inner: bk.drop ? { code: bk.drop.code, detail: bk.drop.detail, at: bk.drop.at } : null });
    const pa = bgpPassword(a, pip, pr), pb = bgpPassword(b, back, bgpPeers(bb)[back]);
    if ((pa || pb) && pa !== pb) return done('PASSWORD_MISMATCH');
    if (ba.rid && bb.rid && String(ba.rid) === String(bb.rid)) return done('RID_CONFLICT', { rid: String(ba.rid) });
    return done(null, { source: src || back });
  }
  /** 设备 bgp 里哪个对端「应该」给出去往 dst 的路由：对端（或其 BGP 邻居）发布了覆盖 dst 的网段 */
  function bgpAdvertiser(idx, dev, dstIp) {
    const covers = (d) => { const b = bgpOf(d); return !!b && (Array.isArray(b.networks) ? b.networks : []).some((n) => n && C.isValidIp(n.dest) && C.toPrefix(n.mask) != null && C.sameSubnet(n.dest, C.toPrefix(n.mask), dstIp)); };
    for (const ip of Object.keys(bgpPeers(bgpOf(dev)))) { const o = C.ownerOfIp(idx, ip); if (o && covers(o.device)) return ip; }
    return null;
  }

  /* ================= 第六批：MPLS LDP / 标签 =================
   * 新可选字段：dev.mpls = { lsrId, ldp?:true(缺省 true), lspTrigger?:'host'|'all' }；接口 port/vlanif.mpls = true | { enabled, ldp }。
   * 也认配置行：mpls lsr-id X、mpls、mpls ldp、lsp-trigger all；接口下 mpls、mpls ldp。 */
  function mplsOf(d) {
    if (!d || C.isHost(d) || C.isSwitch(d) && !(d.vlanifs || []).length && !d.mpls) return null;
    const m = d.mpls && typeof d.mpls === 'object' ? d.mpls : null;
    const lines = C.cfgLines(d);
    let lsr = m && m.lsrId != null ? String(m.lsrId) : null;
    lines.forEach((l) => { const x = /^mpls lsr-id (\S+)/i.exec(l); if (x && !lsr) x && (lsr = x[1]); });
    const on = (m && m.enabled !== false) || lines.some((l) => /^mpls$/i.test(l));
    if (!on && !m) return null;
    const ldp = m ? m.ldp !== false && (m.ldp === true || m.ldp == null || lines.some((l) => /^mpls ldp$/i.test(l))) : lines.some((l) => /^mpls ldp$/i.test(l));
    const trig = (m && m.lspTrigger) || (lines.some((l) => /^lsp-trigger all$/i.test(l)) ? 'all' : 'host');
    return { enabled: on, lsrId: lsr, ldp, lspTrigger: trig };
  }
  function ifMpls(d, itf) {
    const obj = itf.kind === 'vlanif' ? itf.vlanif : itf.port;
    const v = obj && obj.mpls;
    if (v === true) return { mpls: true, ldp: true };
    if (v && typeof v === 'object') return { mpls: v.enabled !== false, ldp: v.ldp !== false };
    const ls = C.ifcLines(d, itf.name);
    return { mpls: ls.some((l) => /^mpls$/i.test(l)), ldp: ls.some((l) => /^mpls ldp$/i.test(l)) };
  }
  const MPLS_TEXT = {
    NO_LSR_ID: '没有配置 mpls lsr-id', LSR_ID_NOT_LOCAL: 'LSR ID 不是本机接口地址（通常应是 LoopBack 地址）', GLOBAL_LDP_OFF: '系统视图没开 mpls ldp',
    IF_MPLS_OFF: '接口下没开 mpls', IF_LDP_OFF: '接口下没开 mpls ldp', LSR_ID_UNREACHABLE: '到对端 LSR ID 没有路由，LDP 会话（TCP 646）建不起来', LSR_ID_CONFLICT: '两端 LSR ID 相同',
    FEC_NOT_HOST: '目的不是 32 位主机路由，LDP 缺省（lsp-trigger host）不分配标签'
  };
  function hashLabel(dev, fec) { let h = 0; const s = dev.id + '|' + fec; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 1024 + (Math.abs(h) % 30000); }
  function mplsAnnotate(idx, res) {
    const l3 = res.events.filter((e) => e.type === 'l3');
    const out = { lsps: [], faults: [] };
    const hopOk = (e) => { const a = idx.getDevice(e.from.deviceId), b = idx.getDevice(e.to.deviceId); return a && b && mplsOf(a) && mplsOf(b) ? { a, b } : null; };
    const runs = []; let cur = [];
    l3.forEach((e) => { const h = hopOk(e); if (h) cur.push(Object.assign({ e }, h)); else { if (cur.length) runs.push(cur); cur = []; } });
    if (cur.length) runs.push(cur);
    const fec = res.finalDst || res.flow.dstIp;
    const itfOf = (d, name) => C.l3Interfaces(idx, d).find((i) => i.name === name) || null;
    for (const run of runs) {
      let bad = null;
      for (const h of run) {
        const ma = mplsOf(h.a), mb = mplsOf(h.b);
        const ia = itfOf(h.a, h.e.egress), ib = itfOf(h.b, h.e.ingress);
        const at = h.e.from, peer = h.b.hostname || h.b.id;
        const chk = [[h.a, ma, ia, h.e.from], [h.b, mb, ib, h.e.to]];
        for (const [d, m, itf, ref0] of chk) {
          const where = { deviceId: d.id, hostname: d.hostname || d.id, portId: ref0.portId, portName: itf ? itf.name : ref0.portName };
          if (!m.lsrId) { bad = { reason: 'NO_LSR_ID', at: where }; break; }
          if (!C.l3Interfaces(idx, d).some((i) => i.ip === m.lsrId)) { bad = { reason: 'LSR_ID_NOT_LOCAL', at: where, lsrId: m.lsrId }; break; }
          if (!m.ldp) { bad = { reason: 'GLOBAL_LDP_OFF', at: where }; break; }
          const im = itf ? ifMpls(d, itf) : { mpls: false, ldp: false };
          if (!im.mpls) { bad = { reason: 'IF_MPLS_OFF', at: where }; break; }
          if (!im.ldp) { bad = { reason: 'IF_LDP_OFF', at: where }; break; }
        }
        if (bad) { bad.peer = peer; break; }
        if (ma.lsrId === mb.lsrId) { bad = { reason: 'LSR_ID_CONFLICT', at: at, peer, lsrId: ma.lsrId }; break; }
        const t = C.withFamily('v4', () => traceInner(idx, h.a, mb.lsrId, { service: 'ldp', srcIp: ma.lsrId, noMpls: true, noBgp: true, noDot1x: true, noIpsec: true }, 'v4'));
        if (!t.delivered) { bad = { reason: 'LSR_ID_UNREACHABLE', at: at, peer, lsrId: mb.lsrId, inner: t.drop ? { code: t.drop.code, detail: t.drop.detail } : null }; break; }
      }
      if (bad) { out.faults.push(Object.assign({ code: DROP.MPLS_LDP_DOWN, reasonText: MPLS_TEXT[bad.reason] }, bad)); continue; }
      if (run.length < 2 && run[0].b === run[run.length - 1].b && false) continue;
      // 出口 LSR 给 FEC 分配标签：lsp-trigger all，或目的是它自己的地址，或它去往目的的路由是 /32
      const E = run[run.length - 1].b, mE = mplsOf(E);
      const ownsDst = C.l3Interfaces(idx, E).some((i) => i.ip === fec);
      const host32 = (Array.isArray(E.routes) ? E.routes : []).some((r) => r && r.dest === fec && C.toPrefix(r.mask) === 32);
      const nextIsLocal = idx.getDevice(res.l3Path[res.l3Path.length - 1].deviceId) === E || ownsDst;
      if (!(mE.lspTrigger === 'all' || ownsDst || host32)) {
        out.faults.push({ code: DROP.MPLS_LABEL_MISSING, reason: 'FEC_NOT_HOST', reasonText: MPLS_TEXT.FEC_NOT_HOST, at: { deviceId: E.id, hostname: E.hostname || E.id, portId: null, portName: null }, fec, egress: E.hostname || E.id });
        continue;
      }
      // 分配标签：出口 LSR 给隐式空标签 3（倒数第二跳弹出 PHP）
      const lab = (d) => (d === E ? 3 : hashLabel(d, fec));
      const ops = [];
      run.forEach((h, i) => {
        const outL = lab(h.b);
        if (i === 0) { if (outL !== 3) ops.push({ seq: h.e.seq, op: 'push', at: h.e.from, label: outL }); }
        else { const inL = lab(h.a); ops.push({ seq: h.e.seq, op: outL === 3 ? 'pop' : 'swap', at: h.e.from, inLabel: inL, outLabel: outL === 3 ? null : outL, label: outL === 3 ? inL : outL }); }
      });
      out.lsps.push({ ingress: run[0].a.hostname || run[0].a.id, egress: E.hostname || E.id, fec, hops: run.map((h) => h.a.hostname || h.a.id).concat([E.hostname || E.id]), ops: ops.map((o) => ({ op: o.op, hostname: o.at.hostname, label: o.label, inLabel: o.inLabel, outLabel: o.outLabel })), php: true, lastHopLocal: nextIsLocal });
      // 把标签事件插在对应 l3 事件后面
      ops.slice().reverse().forEach((o) => {
        const k = res.events.findIndex((e) => e.seq === o.seq);
        res.events.splice(k + 1, 0, { type: 'label', op: o.op, at: o.at, label: o.label, inLabel: o.inLabel == null ? null : o.inLabel, outLabel: o.outLabel == null ? null : o.outLabel, fec,
          detail: o.op === 'push' ? `${o.at.hostname} 压入标签 ${o.label}（FEC ${fec}）` : o.op === 'swap' ? `${o.at.hostname} 交换标签 ${o.inLabel} → ${o.outLabel}` : `${o.at.hostname} 弹出标签 ${o.inLabel}（倒数第二跳弹出）` });
      });
    }
    res.events.forEach((e, i) => { e.seq = i; });
    return out;
  }

  /* ================= 第六批：802.1X =================
   * 新可选字段：交换机 dev.dot1x = { enabled, authMode:'radius'|'local', radius:{ server, key }, nasIp? }；接入口 port.dot1x = true | { enabled, guestVlan? }
   *   也认配置行 dot1x enable（全局/接口）、dot1x system-auth-control、接口 authentication dot1x / dot1x port-control auto；
   *   终端 host.dot1x = { user, password }（没有就是没开客户端）；
   *   RADIUS 服务器 dev.radius = { enabled, clients:[{ ip, key }], users:[{ user, password }] }；本地认证用 dev.aaa.users（service-type 含 8021x/dot1x）。 */
  function portDot1x(d, p) {
    if (p.dot1x === true) return {};
    if (p.dot1x && typeof p.dot1x === 'object') return p.dot1x.enabled === false ? null : p.dot1x;
    return C.ifcLines(d, p.name).some((l) => /^dot1x enable$|^authentication dot1x|^dot1x port-control auto$/i.test(l)) ? {} : null;
  }
  function dot1xGlobal(d) { return !!(d.dot1x && d.dot1x.enabled) || C.cfgLines(d).some((l) => /^dot1x enable$|^dot1x system-auth-control$/i.test(l)); }
  const DOT1X_TEXT = {
    NO_SUPPLICANT: '终端没开 802.1X 客户端，不会发 EAPOL，端口一直未授权', NO_RADIUS: '交换机没指定 RADIUS 服务器', RADIUS_NOT_FOUND: 'RADIUS 服务器地址在拓扑里没有设备持有',
    RADIUS_UNREACHABLE: '交换机到 RADIUS 服务器不通', RADIUS_NO_RETURN: 'RADIUS 服务器回不到交换机', RADIUS_DISABLED: '服务器没开 RADIUS 服务',
    NAS_NOT_CLIENT: 'RADIUS 服务器没把交换机加成客户端（NAS）', KEY_MISMATCH: '交换机与 RADIUS 服务器的共享密钥不一致', USER_NOT_FOUND: '认证服务器上没有这个用户',
    BAD_CREDENTIAL: '用户名对但密码错', SERVICE_TYPE: '本地用户没有 802.1X 服务类型'
  };
  function dot1xCheck(idx, host) {
    const hp = (host.ports || []).find((p) => p && idx.peerOf(host, p));
    if (!hp) return null;
    const pr = idx.peerOf(host, hp);
    const sw = pr.device, sp = pr.port;
    const pc = portDot1x(sw, sp);
    if (!pc || !dot1xGlobal(sw)) return null; // 接口没开，或全局没开（华为：接口配置不生效）
    const at = ref(sw, sp);
    const base = { switch: sw.hostname || sw.id, port: sp.name, guestVlan: pc.guestVlan != null ? pc.guestVlan : null };
    const fail = (reason, extra) => ({ fail: Object.assign({ reason, reasonText: DOT1X_TEXT[reason], at }, base, extra || {}) });
    const sup = host.dot1x && typeof host.dot1x === 'object' ? host.dot1x : null;
    if (!sup || !sup.user) return fail('NO_SUPPLICANT');
    const cfg = sw.dot1x && typeof sw.dot1x === 'object' ? sw.dot1x : {};
    if (cfg.authMode === 'local') {
      const u = (sw.aaa && Array.isArray(sw.aaa.users) ? sw.aaa.users : []).find((x) => x && (x.name || x.user) === sup.user);
      if (!u) return fail('USER_NOT_FOUND', { user: sup.user, server: 'local' });
      if (String(u.password) !== String(sup.password)) return fail('BAD_CREDENTIAL', { user: sup.user, server: 'local' });
      if (u.serviceType != null && !/8021x|dot1x/i.test(String(u.serviceType))) return fail('SERVICE_TYPE', { user: sup.user });
      return { ok: Object.assign({ mode: 'local', user: sup.user }, base) };
    }
    const rad = cfg.radius && typeof cfg.radius === 'object' ? cfg.radius : null;
    if (!rad || !rad.server) return fail('NO_RADIUS');
    const own = C.isValidIp(rad.server) ? C.ownerOfIp(idx, rad.server) : null;
    if (!own) return fail('RADIUS_NOT_FOUND', { server: rad.server });
    const nas = C.isValidIp(cfg.nasIp) ? cfg.nasIp : null;
    const go = C.withFamily('v4', () => traceInner(idx, sw, rad.server, { service: 'radius', srcIp: nas || undefined, noDot1x: true, noMpls: true }, 'v4'));
    if (!go.delivered) return fail('RADIUS_UNREACHABLE', { server: rad.server, inner: go.drop ? { code: go.drop.code, detail: go.drop.detail } : null });
    const nasIp = nas || go.flow.srcIp;
    const srv = own.device, rs = srv.radius && typeof srv.radius === 'object' ? srv.radius : null;
    if (!rs || rs.enabled === false) return fail('RADIUS_DISABLED', { server: rad.server });
    const back = C.withFamily('v4', () => traceInner(idx, srv, nasIp, { service: 'radius', srcIp: rad.server, noDot1x: true, noMpls: true, returnPath: true }, 'v4'));
    if (!back.delivered) return fail('RADIUS_NO_RETURN', { server: rad.server, nasIp, inner: back.drop ? { code: back.drop.code, detail: back.drop.detail } : null });
    const cl = (Array.isArray(rs.clients) ? rs.clients : []).find((c) => c && c.ip === nasIp);
    if (!cl) return fail('NAS_NOT_CLIENT', { server: rad.server, nasIp });
    if (String(cl.key == null ? '' : cl.key) !== String(rad.key == null ? '' : rad.key)) return fail('KEY_MISMATCH', { server: rad.server, nasIp });
    const u = (Array.isArray(rs.users) ? rs.users : []).find((x) => x && (x.user || x.name) === sup.user);
    if (!u) return fail('USER_NOT_FOUND', { server: rad.server, user: sup.user });
    if (String(u.password) !== String(sup.password)) return fail('BAD_CREDENTIAL', { server: rad.server, user: sup.user });
    return { ok: Object.assign({ mode: 'radius', server: rad.server, nasIp, user: sup.user }, base) };
  }

  /* ================= 第七批：IS-IS 邻居 =================
   * 新可选字段：dev.isis = { enabled?, net, level?: 'level-1'|'level-2'|'level-1-2'(缺省), auth?: { mode, key } }；
   *   接口 port/vlanif.isis = true | { enabled, circuitType?: 'p2p'|'broadcast', passive?, level?, auth?: { mode, key } }；
   *   也认配置行 isis <进程>、network-entity X、is-level …；接口下 isis enable、isis circuit-type p2p、isis silent、isis circuit-level …、isis authentication-mode md5|simple X。 */
  function isisOf(d) {
    if (!d || C.isHost(d)) return null;
    const m = d.isis && typeof d.isis === 'object' ? d.isis : null;
    const lines = C.cfgLines(d);
    const on = (m && m.enabled !== false) || lines.some((l) => /^isis( \d+)?$/i.test(l));
    if (!on) return null;
    let net = m && m.net ? String(m.net) : null, level = m && m.level ? String(m.level) : null;
    lines.forEach((l) => { let x = /^network-entity (\S+)/i.exec(l); if (x && !net) net = x[1]; x = /^is-level (level-1-2|level-1|level-2)/i.exec(l); if (x && !level) level = x[1].toLowerCase(); });
    let sysId = null, area = null;
    if (net) { const g = net.split('.'); if (g.length >= 5) { sysId = g.slice(-4, -1).join('.'); area = g.slice(0, -4).join('.'); } }
    return { net, level: level || 'level-1-2', sysId, area, auth: m && m.auth && typeof m.auth === 'object' ? m.auth : null };
  }
  function isisIf(d, itf) {
    const obj = itf.kind === 'vlanif' ? itf.vlanif : itf.port;
    const v = obj && obj.isis;
    const st = d.isis && d.isis.ifaces && typeof d.isis.ifaces === 'object' ? d.isis.ifaces[itf.name] : null;
    const o = v === true ? {} : v && typeof v === 'object' ? v : st === true ? {} : st && typeof st === 'object' ? st : null;
    const ls = C.ifcLines(d, itf.name);
    const on = (o && o.enabled !== false) || ls.some((l) => /^isis enable/i.test(l));
    if (!on) return null;
    let ct = o && o.circuitType ? String(o.circuitType) : null, lv = o && o.level ? String(o.level) : null, passive = !!(o && o.passive), auth = o && o.auth && typeof o.auth === 'object' ? o.auth : null;
    ls.forEach((l) => {
      if (/^isis circuit-type p2p/i.test(l)) ct = ct || 'p2p';
      let x = /^isis circuit-level (level-1-2|level-1|level-2)/i.exec(l); if (x && !lv) lv = x[1].toLowerCase();
      if (/^isis silent/i.test(l)) passive = true;
      x = /^isis authentication-mode (md5|simple|hmac-sha256)(?: cipher| plain)? (\S+)/i.exec(l); if (x && !auth) auth = { mode: x[1].toLowerCase(), key: x[2] };
    });
    return { circuitType: ct || 'broadcast', level: lv, passive, auth };
  }
  const LV = (s) => (s === 'level-1' ? ['1'] : s === 'level-2' ? ['2'] : ['1', '2']);
  const ISIS_TEXT = {
    LINK_DOWN: '互联链路不通', NOT_ENABLED: '对端设备没有启用 IS-IS', IF_NOT_ENABLED: '接口下没有 isis enable', NO_NET: '没有配置 network-entity（NET）',
    PASSIVE: '接口被配成 silent，不发 Hello', SUBNET_MISMATCH: '两端接口地址不在同一网段', CIRCUIT_MISMATCH: '两端网络类型不一致（一端 p2p、一端 broadcast）',
    SYSTEM_ID_DUP: '两端 System ID 相同', LEVEL_MISMATCH: '两端级别没有交集（一端只跑 Level-1、一端只跑 Level-2）', AREA_MISMATCH: '只能建 Level-1 邻居，但两端区域号不同',
    AUTH_MISMATCH: '两端接口认证方式或密码不一致', MTU_MISMATCH: '两端接口 MTU 不一致，Hello 填充后对端收不下'
  };
  function isisAdj(idx, a, ia, b, ib) {
    const key = [a.id, ia.name, b.id, ib.name].join('|');
    if (!idx._isis) idx._isis = new Map();
    if (idx._isis.has(key)) return idx._isis.get(key);
    const base = { deviceId: a.id, hostname: a.hostname || a.id, iface: ia.name, peerDeviceId: b.id, peerHostname: b.hostname || b.id, peerIface: ib.name };
    const done = (reason, state, extra) => { const r = Object.assign(base, { state: reason ? state || 'Down' : 'Up', reason: reason || null, reasonText: reason ? ISIS_TEXT[reason] : null }, extra || {}); idx._isis.set(key, r); return r; };
    if (!ia.up || !ib.up) return done('LINK_DOWN');
    const xa = isisOf(a), xb = isisOf(b);
    if (!xa || !xb) return done('NOT_ENABLED', 'Down', { side: !xa ? base.hostname : base.peerHostname });
    const fa = isisIf(a, ia), fb = isisIf(b, ib);
    if (!fa || !fb) return done('IF_NOT_ENABLED', 'Down', { side: !fa ? `${base.hostname} ${ia.name}` : `${base.peerHostname} ${ib.name}` });
    if (!xa.net || !xb.net) return done('NO_NET', 'Down', { side: !xa.net ? base.hostname : base.peerHostname });
    if (fa.passive || fb.passive) return done('PASSIVE', 'Down', { side: fa.passive ? `${base.hostname} ${ia.name}` : `${base.peerHostname} ${ib.name}` });
    if (ia.prefix != null && !C.sameSubnet(ia.ip, ia.prefix, ib.ip)) return done('SUBNET_MISMATCH');
    if (fa.circuitType !== fb.circuitType) return done('CIRCUIT_MISMATCH', 'Init');
    if (xa.sysId && xa.sysId === xb.sysId) return done('SYSTEM_ID_DUP', 'Init', { sysId: xa.sysId });
    const la = LV(fa.level || xa.level).filter((x) => LV(xa.level).includes(x)), lb = LV(fb.level || xb.level).filter((x) => LV(xb.level).includes(x));
    let common = la.filter((x) => lb.includes(x));
    if (common.includes('1') && xa.area !== xb.area) common = common.filter((x) => x !== '1');
    if (!common.length) return done(la.filter((x) => lb.includes(x)).length ? 'AREA_MISMATCH' : 'LEVEL_MISMATCH', 'Init', { levels: [xa.level, xb.level], areas: [xa.area, xb.area] });
    const ka = fa.auth || null, kb = fb.auth || null;
    if ((ka || kb) && (!ka || !kb || String(ka.mode) !== String(kb.mode) || String(ka.key) !== String(kb.key))) return done('AUTH_MISMATCH', 'Init');
    const ma = ia.port && ia.port.mtu, mb = ib.port && ib.port.mtu;
    if (ma && mb && +ma !== +mb) return done('MTU_MISMATCH', 'Init', { mtu: [+ma, +mb] });
    return done(null, 'Up', { levels: common.map((x) => 'L' + x) });
  }
  /** 一台设备上所有 IS-IS 候选邻接（直连的三层口对） */
  function isisLinks(idx, d) {
    const out = [];
    if (!d || C.isHost(d)) return out;
    C.l3Interfaces(idx, d).forEach((ia) => {
      if (ia.kind !== 'port' || !ia.port || ia.virtual) return;
      const pr = idx.peerOf(d, ia.port);
      if (!pr || C.isHost(pr.device)) return;
      const ib = C.l3Interfaces(idx, pr.device).find((i) => i.kind === 'port' && i.port === pr.port);
      if (!ib) return;
      if (!isisOf(d) && !isisOf(pr.device)) return;
      if (!isisIf(d, ia) && !isisIf(pr.device, ib) && !(isisOf(d) && isisOf(pr.device))) return;
      out.push({ a: d, ia, b: pr.device, ib });
    });
    return out;
  }
  function isisBlame(idx, d, dstIp) {
    // 沿物理拓扑找一台直连目的网段的设备，路上第一条没起来的 IS-IS 邻接就是原因
    const prev = new Map([[d.id, null]]);
    const q = [d];
    let target = null;
    while (q.length && !target) {
      const x = q.shift();
      if (x !== d && C.l3Interfaces(idx, x).some((i) => i.prefix != null && C.sameSubnet(i.ip, i.prefix, dstIp))) { target = x; break; }
      isisLinks(idx, x).forEach((l) => { if (!prev.has(l.b.id)) { prev.set(l.b.id, l); q.push(l.b); } });
    }
    const path = [];
    for (let k = target ? target.id : null; k && prev.get(k); k = prev.get(k).a.id) path.unshift(prev.get(k));
    for (const l of path) { const adj = isisAdj(idx, l.a, l.ia, l.b, l.ib); if (adj.state !== 'Up') return adj; }
    if (target) return null;
    for (const l of isisLinks(idx, d)) { const adj = isisAdj(idx, l.a, l.ia, l.b, l.ib); if (adj.state !== 'Up') return adj; }
    return null;
  }

  /* ================= 第七批：VXLAN =================
   * 新可选字段：交换机 dev.vxlan = { sourceIp?|source?(接口名，如 LoopBack0), mode?: 'static'|'evpn', vnis: [{ vni, vlan, peers?: [远端 VTEP 地址] }] }。
   * 同网段的两台终端二层不通、且两边都有 VTEP 时按 VXLAN 推演：VNI 一致、源地址、静态头端复制列表、底层（UDP 4789）可达；底层 MTU < 1550 给提醒。 */
  function vxOf(d) {
    const v = d && d.vxlan && typeof d.vxlan === 'object' ? d.vxlan : null;
    if (!v || !Array.isArray(v.vnis)) return null;
    return v;
  }
  function vtepSource(idx, d, v) {
    if (C.isValidIp(v.sourceIp)) return v.sourceIp;
    if (v.source) { const it = C.l3Interfaces(idx, d).find((i) => i.name.toLowerCase() === String(v.source).toLowerCase()); return it ? it.ip : null; }
    return null;
  }
  function vlanDomainVtep(idx, sw, vid) {
    // 从接入交换机在该 VLAN 里找一台配了这个 VLAN 的 VTEP
    const seen = new Set([sw.id]); const q = [sw];
    while (q.length) {
      const d = q.shift();
      const v = vxOf(d);
      if (v && v.vnis.some((x) => x && +x.vlan === vid)) return d;
      (d.ports || []).forEach((p) => {
        if (!C.portCarriesVlan(p, vid)) return;
        const ls = C.linkState(idx, d, p); if (!ls.up) return;
        const nd = ls.peer.device;
        if (seen.has(nd.id) || !C.isSwitch(nd) || !C.portCarriesVlan(ls.peer.port, vid)) return;
        seen.add(nd.id); q.push(nd);
      });
    }
    return null;
  }
  function edgeOf(idx, host) {
    const hp = (host.ports || []).find((p) => p && idx.peerOf(host, p));
    if (!hp) return null;
    const ls = C.linkState(idx, host, hp);
    if (!ls.up || !C.isSwitch(ls.peer.device) || ls.peer.port.mode === 'routed') return null;
    return { sw: ls.peer.device, vid: accessVid(ls.peer.port) };
  }
  const VX_TEXT = {
    NO_LOCAL_VTEP: '本端二层域里没有 VTEP 把这个 VLAN 映射进 VNI', NO_REMOTE_VTEP: '对端二层域里没有 VTEP 把这个 VLAN 映射进 VNI',
    VNI_MISMATCH: '两端 VLAN 映射的 VNI 不一致', NO_SOURCE: 'VTEP 没配 NVE 源地址（source）或源地址不是本机地址', PEER_LIST: '静态头端复制列表里没有对端 VTEP（vni … head-end peer-list）',
    UNDERLAY_DOWN: '两台 VTEP 的源地址之间底层不通（UDP 4789）', SAME_VTEP: '两端是同一台 VTEP，却二层不通'
  };
  function vxlanBridge(idx, src, dstIp) {
    if (!C.isHost(src)) return null;
    const own = C.ownerOfIp(idx, dstIp);
    if (!own || !C.isHost(own.device)) return null;
    const ea = edgeOf(idx, src), eb = edgeOf(idx, own.device);
    if (!ea || !eb) return null;
    const va = vlanDomainVtep(idx, ea.sw, ea.vid), vb = vlanDomainVtep(idx, eb.sw, eb.vid);
    if (!va && !vb) return null; // 两边都没 VTEP：不是 VXLAN 场景
    const fail = (reason, at, extra) => ({ down: Object.assign({ reason, reasonText: VX_TEXT[reason], at }, extra || {}) });
    if (!va) return fail('NO_LOCAL_VTEP', ref(ea.sw, null), { vlan: ea.vid });
    if (!vb) return fail('NO_REMOTE_VTEP', ref(eb.sw, null), { vlan: eb.vid });
    if (va === vb) return fail('SAME_VTEP', ref(va, null));
    const xa = vxOf(va), xb = vxOf(vb);
    const na = xa.vnis.find((x) => x && +x.vlan === ea.vid), nb = xb.vnis.find((x) => x && +x.vlan === eb.vid);
    const base = { vtep: va.hostname || va.id, peerVtep: vb.hostname || vb.id, vni: +na.vni, peerVni: +nb.vni };
    if (+na.vni !== +nb.vni) return fail('VNI_MISMATCH', ref(va, null), base);
    const sa = vtepSource(idx, va, xa), sb = vtepSource(idx, vb, xb);
    if (!sa || !C.l3Interfaces(idx, va).some((i) => i.ip === sa)) return fail('NO_SOURCE', ref(va, null), Object.assign({ side: base.vtep }, base));
    if (!sb || !C.l3Interfaces(idx, vb).some((i) => i.ip === sb)) return fail('NO_SOURCE', ref(vb, null), Object.assign({ side: base.peerVtep }, base));
    const isStatic = (x) => (x.mode || 'static') !== 'evpn';
    if (isStatic(xa) && !(Array.isArray(na.peers) && na.peers.includes(sb))) return fail('PEER_LIST', ref(va, null), Object.assign({ side: base.vtep, missing: sb }, base));
    if (isStatic(xb) && !(Array.isArray(nb.peers) && nb.peers.includes(sa))) return fail('PEER_LIST', ref(vb, null), Object.assign({ side: base.peerVtep, missing: sa }, base));
    const u = traceInner(idx, va, sb, { service: 'vxlan', srcIp: sa, noVxlan: true, noMpls: true, noDot1x: true }, 'v4');
    if (!u.delivered) return fail('UNDERLAY_DOWN', ref(va, null), Object.assign({ inner: u.drop ? { code: u.drop.code, detail: u.drop.detail, at: u.drop.at } : null }, base));
    const mtus = u.events.filter((e) => e.type === 'l3').map((e) => { const d = idx.getDevice(e.from.deviceId); const p = d && idx.getPort(d, e.from.portId); return p && p.mtu ? +p.mtu : null; }).filter((x) => x != null);
    const minMtu = mtus.length ? Math.min.apply(null, mtus) : null;
    return { up: Object.assign(base, { vtepDev: va, peerDev: vb, peerVlan: eb.vid, outer: { src: sa, dst: sb, udp: 4789 }, underlay: u.events.filter((e) => e.type === 'l2' || e.type === 'l3'), minMtu, mtuLow: minMtu != null && minMtu < 1550 }) };
  }

  /* ================= 第七批：堆叠分裂 =================
   * 新可选字段：成员设备 dev.stack = { domain, memberId, priority?, version?, mad?: { mode: 'direct'|'lacp'|'bfd'|'none' } }；
   *   堆叠线：cable.stack === true，或两端口 port.stack === true。成员按堆叠线连通性分组，分成 ≥2 组就是分裂。 */
  function stackOf(d) { const s = d && d.stack && typeof d.stack === 'object' ? d.stack : null; return s && s.domain != null && s.domain !== '' ? s : null; }
  function stackState(idx, domain) {
    if (!idx._stack) idx._stack = new Map();
    const k = String(domain);
    if (idx._stack.has(k)) return idx._stack.get(k);
    const mem = idx.devices.filter((d) => { const s = stackOf(d); return s && String(s.domain) === k; });
    const links = [];
    idx.cables.forEach((c) => {
      if (!c) return;
      const a = idx.getDevice(c.aDeviceId), b = idx.getDevice(c.bDeviceId);
      if (!a || !b || !mem.includes(a) || !mem.includes(b)) return;
      const pa = idx.getPort(a, c.aPortId), pb = idx.getPort(b, c.bPortId);
      if (!(c.stack === true || (pa && pa.stack === true && pb && pb.stack === true))) return;
      const ls = C.linkState(idx, a, pa);
      links.push({ a, pa, b, pb, up: ls.up, reason: ls.up ? null : ls.reason, fault: ls.fault || null });
    });
    // 连通分量
    const comp = new Map(); let n = 0;
    mem.forEach((m) => {
      if (comp.has(m.id)) return;
      n++; const q = [m]; comp.set(m.id, n);
      while (q.length) { const x = q.shift(); links.filter((l) => l.up && (l.a === x || l.b === x)).forEach((l) => { const y = l.a === x ? l.b : l.a; if (!comp.has(y.id)) { comp.set(y.id, n); q.push(y); } }); }
    });
    const groups = [];
    for (let i = 1; i <= n; i++) {
      const ms = mem.filter((m) => comp.get(m.id) === i);
      const master = ms.slice().sort((x, y) => (+(stackOf(y).priority || 100)) - (+(stackOf(x).priority || 100)) || (+stackOf(x).memberId || 0) - (+stackOf(y).memberId || 0))[0];
      groups.push({ members: ms.map((m) => ({ deviceId: m.id, hostname: m.hostname || m.id, memberId: stackOf(m).memberId, priority: +(stackOf(m).priority || 100) })), master: master ? master.hostname || master.id : null, masterId: master ? master.id : null });
    }
    const ids = mem.map((m) => String(stackOf(m).memberId)); const dupId = ids.find((x, i) => x !== 'undefined' && ids.indexOf(x) !== i) || null;
    const vers = [...new Set(mem.map((m) => stackOf(m).version || (m.version && m.version.software) || null).filter(Boolean))];
    const madModes = [...new Set(mem.map((m) => (stackOf(m).mad && stackOf(m).mad.mode) || 'none'))];
    const mad = madModes.length === 1 ? madModes[0] : 'inconsistent';
    const split = groups.length > 1;
    // MAD 生效时，保留优先级最高（成员 ID 小）那组为主，其它组进入 Recovery 关业务口
    let active = groups[0];
    if (split) active = groups.slice().sort((x, y) => Math.max(...y.members.map((m) => m.priority)) - Math.max(...x.members.map((m) => m.priority)) || Math.min(...x.members.map((m) => +m.memberId || 0)) - Math.min(...y.members.map((m) => +m.memberId || 0)))[0];
    const ring = links.length >= mem.length && mem.length > 2;
    const downLinks = links.filter((l) => !l.up);
    const res = {
      domain: k, members: mem.map((m) => m.hostname || m.id), memberIds: mem.map((m) => m.id), links: links.map((l) => ({ a: l.a.hostname || l.a.id, aPort: l.pa ? l.pa.name : null, b: l.b.hostname || l.b.id, bPort: l.pb ? l.pb.name : null, up: l.up, reason: l.reason, fault: l.fault })),
      groups, split, mad, dualMaster: split && (mad === 'none' || mad === 'inconsistent'),
      recovery: split && !(mad === 'none' || mad === 'inconsistent') ? groups.filter((g) => g !== active).flatMap((g) => g.members.map((m) => m.hostname)) : [],
      degraded: !split && downLinks.length > 0, ring, idConflict: dupId, versionMismatch: vers.length > 1 ? vers : null
    };
    res.reason = res.idConflict ? 'MEMBER_ID_CONFLICT' : res.versionMismatch ? 'VERSION_MISMATCH' : split ? (res.dualMaster ? 'DUAL_MASTER' : 'MAD_RECOVERY') : res.degraded ? 'DEGRADED' : null;
    idx._stack.set(k, res);
    return res;
  }

  function traceInner(idx, srcDev, dstIp, opts, fam) {
    opts = opts || {};
    // 第六批：802.1X —— 终端所在接入口要求认证，认证不过就在接入口丢弃
    if (fam !== 'v6' && !opts.noDot1x && C.isHost(srcDev)) {
      const dx = dot1xCheck(idx, srcDev);
      if (dx && dx.fail) {
        const f = dx.fail;
        const ev = { seq: 0, type: 'drop', code: DROP.DOT1X_AUTH_FAIL, at: f.at, dot1x: f, detail: `${f.switch} ${f.port} 开了 802.1X，${srcDev.hostname || srcDev.id} 认证失败：${f.reasonText}${f.inner ? '（' + f.inner.detail + '）' : ''}，端口未授权${f.guestVlan != null ? `（只能进 Guest VLAN ${f.guestVlan}）` : ''}` };
        const si = C.l3Interfaces(idx, srcDev)[0];
        return { delivered: false, events: [ev], drop: ev, l3Path: [ref(srcDev, null)], flow: { srcIp: si ? si.ip : null, dstIp, service: opts.service || 'icmp' }, family: fam, finalSrc: si ? si.ip : null, finalDst: dstIp, nat: [], fwPassed: [], qos: [], tunnels: [], bfdWithdrawn: [], mpls: { lsps: [], faults: [] }, vxlans: [], stacks: [], dot1x: f };
      }
    }
    const prevLog = idx._bfdLog, prevNo = idx._noBfd;
    idx._bfdLog = []; if (opts.noBfd || opts.bfd === false) idx._noBfd = true;
    try {
      const r = traceCore(idx, srcDev, dstIp, opts, fam);
      r.bfdWithdrawn = idx._bfdLog;
      // 第六批：没有路由，且本设备跑 BGP 而有邻居没建立 → 归因到 BGP 邻居
      if (!opts.noBgp && r.drop && r.drop.code === DROP.NO_ROUTE && r.drop.at && !r.drop.route) {
        const d = idx.getDevice(r.drop.at.deviceId), b = d && bgpOf(d);
        if (b) {
          const adv = bgpAdvertiser(idx, d, r.finalDst || dstIp);
          const cands = (adv ? [adv] : []).concat(Object.keys(bgpPeers(b)).filter((ip) => ip !== adv));
          const ss = cands.map((ip) => bgpSession(idx, d, ip)).find((x) => x.state !== 'Established');
          if (ss) { r.drop.code = DROP.BGP_PEER_DOWN; r.drop.bgp = ss; r.drop.detail = `${ss.hostname} 没有去往 ${r.finalDst || dstIp} 的路由：BGP 邻居 ${ss.peerIp}${ss.peerHostname ? '（' + ss.peerHostname + '）' : ''} 停在 ${ss.state}，${ss.reasonText}${ss.inner ? '（' + ss.inner.detail + '）' : ''}，学不到路由`; }
        }
      }
      // 第七批：仍是没有路由、且本设备跑 IS-IS，有邻接没起来 → 归因到 IS-IS 邻居
      if (!opts.noIsis && r.drop && r.drop.code === DROP.NO_ROUTE && r.drop.at && !r.drop.route) {
        const d = idx.getDevice(r.drop.at.deviceId);
        if (d && isisOf(d)) {
          const adj = isisBlame(idx, d, r.finalDst || dstIp);
          if (adj) { r.drop.code = DROP.ISIS_ADJ_DOWN; r.drop.isis = adj; r.drop.detail = `${d.hostname || d.id} 没有去往 ${r.finalDst || dstIp} 的路由：IS-IS 邻居 ${adj.hostname} ${adj.iface} ↔ ${adj.peerHostname} ${adj.peerIface} 停在 ${adj.state}，${adj.reasonText}${adj.side ? '（' + adj.side + '）' : ''}`; }
        }
      }
      // 第七批：路径上的设备属于已分裂（或成员 ID / 版本冲突）的堆叠
      if (!opts.noStack) {
        const doms = new Set();
        r.l3Path.concat(r.drop && r.drop.at ? [r.drop.at] : []).concat(r.events.filter((e) => e.type === 'l2').map((e) => e.to)).forEach((x) => { const dd = x && idx.getDevice(x.deviceId); const st = stackOf(dd); if (st) doms.add(String(st.domain)); });
        r.stacks = [...doms].map((k) => stackState(idx, k)).filter((x) => x.reason);
      } else r.stacks = [];
      // 第六批：MPLS 标签（只在推演成功的路径上标注；LDP / 标签问题作为 mpls.faults 返回）
      r.mpls = !opts.noMpls && fam !== 'v6' ? mplsAnnotate(idx, r) : { lsps: [], faults: [] };
      if (r.drop && r.drop.code === DROP.NO_ROUTE && r.drop.at) {
        const w = idx._bfdLog.find((x) => x.deviceId === r.drop.at.deviceId);
        if (w) { r.drop.code = DROP.BFD_DOWN; r.drop.bfd = w.session; r.drop.route = w.route; r.drop.detail = `${w.hostname} 去往 ${w.dst} 的路由 ${w.route.text} 绑定的 BFD 会话 ${w.session.name || ''} down（${w.session.reasonText || w.session.reason}），路由已撤销，也没有其它可用路由`; }
      }
      return r;
    } finally { idx._bfdLog = prevLog; idx._noBfd = prevNo; }
  }

  function traceCore(idx, srcDev, dstIp, opts, fam) {
    const v6 = fam === 'v6';
    const maxHops = opts.maxHops || 16;
    const events = [];
    const push = (e) => { e.seq = events.length; events.push(e); return e; };
    const srcItf = C.l3Interfaces(idx, srcDev)[0];
    const srcIp = (opts.srcIp && C.normAddr(opts.srcIp)) || (srcItf && srcItf.ip) || null;
    const service = opts.service || 'icmp';
    const flow = { srcIp, dstIp, service };
    const l3Path = [ref(srcDev, null)];
    const nat = [];
    const fwPassed = [];
    const fwSessions = new Set(opts.fwSessions || []);
    const rev = Array.isArray(opts.reverseNat) ? opts.reverseNat : [];
    // 回程时 NAT 地址池里的地址由做 NAT 的设备代收
    const aux = { owners: new Map(), stp: opts.stp };
    rev.forEach((n) => { if (n && n.type === 'snat' && n.after) aux.owners.set(n.after.src, n.deviceId); });
    let curSrc = srcIp, curDst = dstIp;
    const curFlow = () => ({ srcIp: curSrc, dstIp: curDst, service });
    const natEv = (type, dev, itfName, before, extra) => {
      const rec = Object.assign({ type, deviceId: dev.id, hostname: dev.hostname || dev.id, iface: itfName || null, before, after: { src: curSrc, dst: curDst } }, extra || {});
      nat.push(rec);
      const label = { snat: '源地址转换', dnat: '目的地址转换(NAT Server)', 'un-snat': '回程还原目的地址', 'un-dnat': '回程还原源地址' }[type];
      push({ type: 'nat', nat: rec, at: ref(dev, null), detail: `${dev.hostname || dev.id} ${label}：${before.src} → ${before.dst} 变为 ${curSrc} → ${curDst}` });
    };
    let cur = srcDev, ingress = null;
    let curVrf = srcItf && !v6 ? (srcItf.vrf || null) : null; // 第五批：报文当前所在 VRF
    if (opts.srcVrf !== undefined) curVrf = opts.srcVrf;
    let rate = opts.rateKbps != null && isFinite(+opts.rateKbps) && +opts.rateKbps > 0 ? +opts.rateKbps : null; // 第五批：QoS 用的流量速率
    const qos = [];
    const tunnels = [];
    const vxlans = []; // 第七批
    const qosApply = (dev, itf, dir) => {
      if (v6 || !itf) return null;
      for (const q of qosRules(dev, itf, dir, Object.assign({ dscp: opts.dscp }, curFlow()))) {
        if (q.kind === 'deny') return push({ type: 'drop', code: DROP.QOS_POLICY_DENY, at: ref(dev, itf.port || null), qos: { dir, iface: itf.name, source: q.source }, detail: `${dev.hostname || dev.id} ${itf.name} ${dir === 'inbound' ? '入' : '出'}方向 ${q.source} 动作是 deny，这类流量被丢弃` });
        const before = rate;
        const loss = q.cir === 0 ? 100 : before != null && before > q.cir ? Math.round((before - q.cir) / before * 1000) / 10 : 0;
        const rec = { deviceId: dev.id, hostname: dev.hostname || dev.id, iface: itf.name, dir, cir: q.cir, rateIn: before, rateOut: before == null ? null : Math.min(before, q.cir), lossPct: loss, queue: queueOf(opts.dscp), source: q.source };
        qos.push(rec);
        push({ type: 'qos', at: ref(dev, itf.port || null), qos: rec, detail: `${dev.hostname || dev.id} ${itf.name} ${dir === 'inbound' ? '入' : '出'}方向限速 CIR ${q.cir} kbps${before != null ? `，流量 ${before} kbps，${loss > 0 ? '丢弃约 ' + loss + '%' : '未超限'}` : ''}` });
        if (q.cir === 0) return push({ type: 'drop', code: DROP.QOS_RATE_LIMIT, at: ref(dev, itf.port || null), qos: rec, detail: `${dev.hostname || dev.id} ${itf.name} ${dir === 'inbound' ? '入' : '出'}方向限速 CIR 为 0，报文全部丢弃` });
        if (before != null) rate = Math.min(before, q.cir);
      }
      return null;
    };
    const seen = new Set();
    for (let hop = 0; hop <= maxHops; hop++) {
      if (!C.isHost(cur) && !v6) {
        // 0a) 回程：去程做过源转换的设备，把目的地址还原成内网地址
        const r0 = rev.find((n) => n && n.type === 'snat' && n.deviceId === cur.id && n.after && n.after.src === curDst);
        if (r0) { const b = { src: curSrc, dst: curDst }; curDst = r0.before.src; natEv('un-snat', cur, r0.iface, b); }
        // 0b) NAT Server：外部访问公网地址，转到内网服务器（本机发起的不转，与引擎一致）
        else if (!C.l3Interfaces(idx, cur).some((i) => i.ip === curSrc)) {
          const hit = natServerHit(cur, curDst);
          if (hit) { const b = { src: curSrc, dst: curDst }; curDst = hit.ns.insideIp; natEv('dnat', cur, hit.port.name, b, { global: b.dst, inside: curDst }); }
        }
      }
      // 1) 入接口 ACL
      if (ingress && !v6) {
        const deny = aclCheck(cur, ingress, 'inbound', curFlow(), opts);
        if (deny) return finish(push({ type: 'drop', code: DROP.ACL_DENY, at: ref(cur, ingress.port || null), acl: deny, detail: `${cur.hostname} ${deny.iface} 入方向 ACL ${deny.aclId}${deny.ruleId != null ? ' rule ' + deny.ruleId : '（未命中任何规则，缺省 deny）'} deny` }));
      }
      if (ingress) { const qd = qosApply(cur, ingress, 'inbound'); if (qd) return finish(qd); }
      // 2) 本机持有目的地址
      const mine = C.l3Interfaces(idx, cur).find((i) => i.ip === curDst);
      if (mine && !v6 && !C.isHost(cur) && ingress && (mine.vrf || null) !== (curVrf || null)) {
        return finish(push({ type: 'drop', code: DROP.VRF_ISOLATED, at: ref(cur, mine.port || null), vrf: { current: curVrf, target: mine.vrf || null, via: 'local' }, detail: `${cur.hostname || cur.id} 的 ${mine.name}（${curDst}）属于 ${vrfName(mine.vrf || null)}，报文在 ${vrfName(curVrf)}，VRF 之间隔离` }));
      }
      if (mine) {
        push({ type: 'deliver', at: ref(cur, mine.port || null), iface: mine.name, detail: `到达 ${cur.hostname} ${mine.name}` });
        return result(true, null);
      }
      if (hop === maxHops) break;
      const key = cur.id + '|' + (ingress ? ingress.name : '') + '|' + curDst;
      if (seen.has(key)) break;
      seen.add(key);
      // 3) 选路
      const r = lookup(idx, cur, curDst, v6 ? undefined : curVrf);
      if (r.drop) return finish(push(Object.assign({ type: 'drop' }, r.drop)));
      // 4) 出接口 ACL
      const denyOut = v6 ? null : aclCheck(cur, r.egress, 'outbound', curFlow(), opts);
      if (denyOut) return finish(push({ type: 'drop', code: DROP.ACL_DENY, at: ref(cur, r.egress.port || null), acl: denyOut, detail: `${cur.hostname} ${denyOut.iface} 出方向 ACL ${denyOut.aclId}${denyOut.ruleId != null ? ' rule ' + denyOut.ruleId : '（未命中任何规则，缺省 deny）'} deny` }));
      // 5) 防火墙安全策略（在 NAT 之前，用转换前的地址匹配，与引擎一致）
      if (cur.type === 'firewall' && !v6) {
        if (fwSessions.has(cur.id)) {
          push({ type: 'fw', at: ref(cur, null), session: true, detail: `${cur.hostname} 命中去程会话，回程放行` });
        } else {
          const fw = fwCheck(cur, ingress, r.egress, curFlow());
          if (fw) {
            const atPort = fw.reason === 'NO_ZONE_IN' ? (ingress && ingress.port) : (r.egress.port || null);
            return finish(push({ type: 'drop', code: DROP.FW_POLICY_DENY, at: ref(cur, atPort || null), fw, detail: fw.detail }));
          }
          fwPassed.push(cur.id);
          push({ type: 'fw', at: ref(cur, null), session: false, detail: `${cur.hostname} 安全策略放行` });
        }
      }
      // 5b) 出方向 QoS
      { const qd = qosApply(cur, r.egress, 'outbound'); if (qd) return finish(qd); }
      // 5c) IPSec：出接口应用了策略且命中感兴趣流 → 封装后经公网送到隧道对端解封装（在 NAT 之前，与引擎一致）
      if (!v6 && !opts.noIpsec && r.egress.kind === 'port' && r.egress.port) {
        const ts = ipsecCheck(idx, cur, r.egress.port, curFlow());
        if (ts && ts.down) return finish(push({ type: 'drop', code: DROP.IPSEC_DOWN, at: ref(cur, r.egress.port), ipsec: ts.down, detail: `${cur.hostname || cur.id} ${r.egress.name} 的 IPSec 策略 ${ts.down.policy} 命中感兴趣流，但隧道建不起来：${ts.down.reasonText}${ts.down.inner ? '（' + ts.down.inner.detail + '）' : ''}` }));
        if (ts && ts.up) {
          const u = ts.up, pd = u.peerDev;
          const inner = { src: curSrc, dst: curDst };
          const rec = { deviceId: cur.id, hostname: cur.hostname || cur.id, iface: r.egress.name, policy: u.policy, peer: u.peer, peerDeviceId: pd.id, peerHostname: pd.hostname || pd.id, peerIface: u.peerPort ? u.peerPort.name : null, outer: u.outer, inner, spi: u.spi, proto: u.proto, mode: u.mode };
          tunnels.push(rec);
          push({ type: 'tunnel', phase: 'encap', at: ref(cur, r.egress.port), tunnel: rec, underlay: u.underlay, detail: `${cur.hostname || cur.id} ${r.egress.name} ESP 封装：内层 ${inner.src} → ${inner.dst}，外层 ${u.outer.src} → ${u.outer.dst}（SPI ${u.spi}）` });
          push({ type: 'tunnel', phase: 'decap', at: ref(pd, u.peerPort), tunnel: rec, detail: `${pd.hostname || pd.id} ${rec.peerIface || ''} 解封装，还原 ${inner.src} → ${inner.dst} 继续转发` });
          l3Path.push(ref(pd, null));
          cur = pd;
          ingress = u.peerPort ? (C.l3Interfaces(idx, pd).find((i) => i.port === u.peerPort) || null) : null;
          curVrf = ingress ? (ingress.vrf || null) : null;
          continue;
        }
      }
      // 6a) 回程：去程做过 NAT Server 的设备，把源地址还原成公网地址
      if (!C.isHost(cur) && !v6) {
        const r1 = rev.find((n) => n && n.type === 'dnat' && n.deviceId === cur.id && n.inside === curSrc);
        if (r1) { const b = { src: curSrc, dst: curDst }; curSrc = r1.global; natEv('un-dnat', cur, r.egress.name, b); }
      }
      // 6b) 出口 NAT（私网 → 公网）
      const nr = v6 ? {} : natEgress(cur, r.egress, curSrc, curDst);
      // 回程（opts.returnPath）不因「私网源出公网没配 NAT」丢弃：引擎 ping 只查去程 NAT，回程按已建立会话处理（假设 A8）
      if (nr.blocked && !opts.returnPath) return finish(push({ type: 'drop', code: DROP.NAT_DENY, at: ref(cur, r.egress.port || null), nat: Object.assign({ iface: r.egress.name, before: { src: curSrc, dst: curDst } }, nr.blocked), detail: nr.blocked.detail }));
      if (nr.translated) { const b = { src: curSrc, dst: curDst }; curSrc = nr.translated; natEv('snat', cur, r.egress.name, b, { aclId: nr.aclId, pool: nr.pool }); }
      // 7) 二层送到下一跳
      let l2 = l2Deliver(idx, cur, r.egress, r.nextHop, aux);
      // 第七批：同网段终端二层不通，两边有 VTEP → 按 VXLAN 推演
      if (!l2.ok && !v6 && !opts.noVxlan && C.isHost(cur) && r.nextHop === curDst) {
        const vx = vxlanBridge(idx, cur, curDst);
        if (vx && vx.down) return finish(push({ type: 'drop', code: DROP.VXLAN_DOWN, at: vx.down.at, vxlan: vx.down, detail: `${cur.hostname || cur.id} → ${curDst} 同网段跨 VTEP，VXLAN 建不起来：${vx.down.reasonText}${vx.down.inner ? '（' + vx.down.inner.detail + '）' : ''}` }));
        if (vx && vx.up) {
          const u = vx.up;
          const toVtep = [];
          { const e = edgeOf(idx, cur); if (e) { const hp = (cur.ports || []).find((p) => p && idx.peerOf(cur, p)); toVtep.push({ from: ref(cur, hp), to: ref(e.sw, idx.peerOf(cur, hp).port), vlan: e.vid }); } }
          toVtep.forEach((h) => push({ type: 'l2', from: h.from, to: h.to, vlan: h.vlan, detail: `${h.from.hostname} → ${h.to.hostname}（VLAN ${h.vlan}）` }));
          const rec = { vtep: u.vtep, peerVtep: u.peerVtep, vni: u.vni, outer: u.outer, inner: { src: curSrc, dst: curDst }, minMtu: u.minMtu, mtuLow: u.mtuLow };
          vxlans.push(rec);
          push({ type: 'vxlan', phase: 'encap', at: ref(u.vtepDev, null), vxlan: rec, underlay: u.underlay, detail: `${u.vtep} VXLAN 封装：VNI ${u.vni}，外层 ${u.outer.src} → ${u.outer.dst} UDP 4789` });
          push({ type: 'vxlan', phase: 'decap', at: ref(u.peerDev, null), vxlan: rec, detail: `${u.peerVtep} 解封装，送进 VLAN ${u.peerVlan}` });
          const l2b = l2Deliver(idx, u.peerDev, { kind: 'vlanif', vlanId: u.peerVlan }, curDst, aux);
          if (!l2b.ok) return finish(push(Object.assign({ type: 'drop' }, l2b.drop)));
          l2 = l2b;
        }
      }
      if (!l2.ok) {
        const d = Object.assign({ type: 'drop' }, l2.drop);
        if (r.nextHop !== curDst && d.code === DROP.HOST_UNREACHABLE) d.detail = `下一跳 ${r.nextHop} 不可达：` + d.detail;
        return finish(push(d));
      }
      l2.hops.forEach((h) => push({ type: 'l2', from: h.from, to: h.to, vlan: h.vlan, detail: `${h.from.hostname} ${h.from.portName || ''} → ${h.to.hostname} ${h.to.portName || ''}${h.vlan != null ? '（VLAN ' + h.vlan + '）' : ''}` }));
      push({ type: 'l3', from: ref(cur, r.egress.port || null), to: ref(l2.device, l2.iface.port || null), egress: r.egress.name, ingress: l2.iface.name, nextHop: r.nextHop, via: r.via, route: r.route ? routeBrief(r.route, v6) : null, detail: `${cur.hostname} 经 ${r.egress.name}（${viaText(r)}）→ ${l2.device.hostname} ${l2.iface.name}` });
      l3Path.push(ref(l2.device, null));
      cur = l2.device;
      ingress = l2.iface;
      curVrf = v6 ? null : (l2.iface.vrf || null);
    }
    return finish(push({ type: 'drop', code: DROP.TTL_EXPIRED, at: ref(cur, null), detail: '超过最大跳数，可能存在路由环路' }));

    function result(delivered, dropEv) { return { delivered, events, drop: dropEv, l3Path, flow, family: fam, finalSrc: curSrc, finalDst: curDst, nat, fwPassed, qos, tunnels, vxlans, rateOut: rate }; }
    function finish(dropEv) { return result(false, dropEv); }
  }

  /* ---------------- 广播扩散 ---------------- */
  /**
   * flood(idx, srcDev, opts) → { waves:[[{type,from,to,vlan,...}]], reached:[ref], vlan }
   * 从主机（或交换机的某 VLAN）发出广播，按 BFS 层级输出；遇三层口/主机即终止（终端接收），不跨 VLAN。
   */
  function flood(idx, srcDev, opts) {
    opts = opts || {};
    const useStp = opts.stp !== false;
    const waves = [];
    const reached = [];
    let vid = opts.vlan != null ? +opts.vlan : null;
    let frontier = [];
    const seen = new Set([srcDev.id]);
    const first = [];
    if (C.isSwitch(srcDev)) {
      if (vid == null) vid = 1;
      frontier.push({ device: srcDev, viaPort: null });
    } else {
      const port = opts.portId != null ? srcDev.ports.find((p) => p.id === opts.portId) : (srcDev.ports.find((p) => p.ip) || srcDev.ports[0]);
      if (!port) return { waves, reached, vlan: vid, stoppedAt: ref(srcDev, null), detail: '源设备没有端口' };
      const ls = C.linkState(idx, srcDev, port);
      if (!ls.up) { waves.push([{ type: 'drop', code: DROP.IF_DOWN, from: ref(srcDev, port), detail: linkReasonText(ls.reason, srcDev, port, ls.peer) }]); return { waves, reached, vlan: vid }; }
      const peer = ls.peer;
      if (C.isSwitch(peer.device) && peer.port.mode !== 'routed') {
        if (vid == null) vid = accessVid(peer.port);
        if (!C.portCarriesVlan(peer.port, vid) || !C.vlanExists(peer.device, vid)) {
          first.push({ type: 'drop', code: DROP.VLAN_MISMATCH, from: ref(srcDev, port), to: ref(peer.device, peer.port), vlan: vid, detail: vlanText(peer.device, peer.port, vid) });
          waves.push(first); return { waves, reached, vlan: vid };
        }
        first.push({ type: 'move', from: ref(srcDev, port), to: ref(peer.device, peer.port), vlan: vid });
        seen.add(peer.device.id);
        frontier.push({ device: peer.device, viaPort: peer.port });
      } else {
        first.push({ type: 'move', from: ref(srcDev, port), to: ref(peer.device, peer.port), vlan: vid });
        first.push({ type: 'receive', at: ref(peer.device, peer.port), vlan: vid, detail: `${peer.device.hostname} 收到（三层口，广播到此为止）` });
        reached.push(ref(peer.device, peer.port));
      }
      waves.push(first);
    }
    const cpuRecv = (dev, wave) => {
      const vi = (dev.vlanifs || []).find((x) => x.vlanId === vid && x.ip);
      if (vi && C.vlanifUp(idx, dev, vi)) { wave.push({ type: 'receive', at: ref(dev, null), vlan: vid, detail: `${dev.hostname} Vlanif${vid} 收到（三层接口，不再转出 VLAN）` }); reached.push(ref(dev, null)); }
    };
    if (C.isSwitch(srcDev)) { const w0 = []; cpuRecv(srcDev, w0); if (w0.length) waves.push(w0); }
    else if (frontier.length) cpuRecv(frontier[0].device, waves[waves.length - 1]);
    let guard = 0;
    while (frontier.length && guard++ < 256) {
      const wave = [];
      const next = [];
      for (const cur of frontier) {
        for (const p of cur.device.ports) {
          if (cur.viaPort && p.id === cur.viaPort.id) continue;
          if (p.mode === 'routed') continue;
          const peer = idx.peerOf(cur.device, p);
          if (!peer) continue;
          if (!C.portCarriesVlan(p, vid)) {
            if (p.mode === 'trunk' || p.mode === 'hybrid') wave.push({ type: 'drop', code: DROP.VLAN_MISMATCH, from: ref(cur.device, p), vlan: vid, detail: vlanText(cur.device, p, vid) });
            continue; // 其它 VLAN 的 access 口：本来就不该收到，不算丢弃
          }
          if (p.shutdown || peer.port.shutdown) { wave.push({ type: 'drop', code: DROP.IF_DOWN, from: ref(cur.device, p), vlan: vid, detail: linkReasonText(p.shutdown ? 'ADMIN_DOWN' : 'PEER_ADMIN_DOWN', cur.device, p, peer) }); continue; }
          const flt = C.cableFault(peer.cable);
          if (flt) { wave.push({ type: 'drop', code: DROP.LINK_FAULT, from: ref(cur.device, p), vlan: vid, fault: flt, detail: linkReasonText('LINK_FAULT', cur.device, p, peer, null, { fault: flt }) }); continue; }
          const ag = C.aggState(idx, cur.device, p, peer);
          if (ag && !ag.up) { wave.push({ type: 'drop', code: DROP.LACP_DOWN, from: ref(cur.device, p), vlan: vid, lacp: ag, detail: linkReasonText('LACP_DOWN', cur.device, p, peer, ag) }); continue; }
          if (useStp && (C.stpBlocked(idx, cur.device, p, vid) || C.stpBlocked(idx, peer.device, peer.port, vid))) {
            // 阻塞口：本端阻塞则发不出去；对端阻塞则对端丢弃。只在指定端口一侧画一次
            if (C.stpBlocked(idx, peer.device, peer.port, vid)) wave.push({ type: 'drop', code: DROP.STP_BLOCKED, from: ref(cur.device, p), to: ref(peer.device, peer.port), vlan: vid, detail: `${peer.device.hostname || peer.device.id} ${peer.port.name} 是 STP 阻塞口（替代端口），丢弃` });
            continue;
          }
          if (seen.has(peer.device.id)) continue; // 环路：只算一次（STP 阻塞的效果，见假设 A6）
          if (C.isSwitch(peer.device) && peer.port.mode !== 'routed') {
            if (!C.portCarriesVlan(peer.port, vid) || !C.vlanExists(peer.device, vid)) {
              wave.push({ type: 'drop', code: DROP.VLAN_MISMATCH, from: ref(cur.device, p), to: ref(peer.device, peer.port), vlan: vid, detail: vlanText(peer.device, peer.port, vid) });
              continue;
            }
            seen.add(peer.device.id);
            wave.push({ type: 'move', from: ref(cur.device, p), to: ref(peer.device, peer.port), vlan: vid });
            cpuRecv(peer.device, wave);
            next.push({ device: peer.device, viaPort: peer.port });
          } else {
            seen.add(peer.device.id);
            wave.push({ type: 'move', from: ref(cur.device, p), to: ref(peer.device, peer.port), vlan: vid });
            wave.push({ type: 'receive', at: ref(peer.device, peer.port), vlan: vid, detail: `${peer.device.hostname} 收到` });
            reached.push(ref(peer.device, peer.port));
          }
        }
      }
      if (wave.length) waves.push(wave);
      frontier = next;
    }
    // 风暴：关闭了 STP 的交换机让二层仍然成环（真机会无限复制；这里只标记，不模拟复制）
    const storm = vid != null && C.stpState(idx, vid).storm;
    return { waves, reached, vlan: vid, storm, stpBlocked: vid != null && useStp ? C.stpState(idx, vid).blocked : [] };
  }

  return { DROP, DEFAULT_ACL, trace, flood, lookup, bfdState, isisOf, isisAdj, isisLinks, vxlanBridge, stackOf, stackState, bgpSession, bgpOf, mplsOf, dot1xCheck, ipsecCheck, qosRules, queueOf, routeBfdName, bundleBrief, bundleText, l2Deliver, aclCheck, ruleMatches, fwCheck, natEgress, zoneOfIface };
});
