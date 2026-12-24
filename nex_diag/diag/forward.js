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
    TTL_EXPIRED: 'TTL_EXPIRED'        // 路由环路，TTL 耗尽
  };

  function ref(dev, port) {
    return { deviceId: dev.id, hostname: dev.hostname || dev.id, portId: port ? port.id : null, portName: port ? port.name : null };
  }

  /* ---------------- ACL ---------------- */
  const SERVICE = { icmp: { proto: 'icmp' }, http: { proto: 'tcp', dport: 80 }, https: { proto: 'tcp', dport: 443 }, dns: { proto: 'udp', dport: 53 }, ssh: { proto: 'tcp', dport: 22 }, telnet: { proto: 'tcp', dport: 23 }, ftp: { proto: 'tcp', dport: 21 } };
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
      const action = hit ? hit.action : (opts.aclDefault || 'permit');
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
  function lookup(idx, dev, dstIp) {
    const itfs = C.l3Interfaces(idx, dev);
    const onLink = itfs.filter((i) => i.prefix != null && C.sameSubnet(i.ip, i.prefix, dstIp));
    if (C.isHost(dev)) {
      const direct = longest(onLink.slice());
      if (direct) {
        if (!direct.up) return { drop: { code: DROP.IF_DOWN, at: ref(dev, direct.port), iface: direct.name, detail: hostDownText(idx, dev, direct.port) } };
        return { egress: direct, nextHop: dstIp, via: 'connected' };
      }
      const main = itfs[0];
      if (!main) return { drop: { code: DROP.NO_GATEWAY, at: ref(dev, null), detail: '主机没有配置 IP 地址' } };
      if (!main.gateway) return { drop: { code: DROP.NO_GATEWAY, at: ref(dev, main.port), detail: '目的不在本网段，且主机没有配置网关' } };
      if (!C.isValidIp(main.gateway) || !C.sameSubnet(main.ip, main.prefix, main.gateway)) {
        return { drop: { code: DROP.NO_GATEWAY, at: ref(dev, main.port), detail: `网关 ${main.gateway} 不在本网段 ${main.ip}/${main.prefix}` } };
      }
      if (!main.up) return { drop: { code: DROP.IF_DOWN, at: ref(dev, main.port), iface: main.name, detail: hostDownText(idx, dev, main.port) } };
      return { egress: main, nextHop: main.gateway, via: 'gateway' };
    }
    const upLink = onLink.filter((i) => i.up);
    if (upLink.length) return { egress: longest(upLink), nextHop: dstIp, via: 'connected' };
    // 静态 / 缺省路由（最长匹配）
    const routes = (dev.routes || []).filter((r) => r.family !== 'v6' && r.dest != null).map((r) => ({ r, prefix: C.toPrefix(r.mask) }))
      .filter((x) => x.prefix != null && C.sameSubnet(x.r.dest, x.prefix, dstIp)).sort((a, b) => b.prefix - a.prefix);
    for (const { r } of routes) {
      if (!r.nextHop) continue;
      const out = itfs.filter((i) => i.prefix != null && C.sameSubnet(i.ip, i.prefix, r.nextHop));
      const up = out.filter((i) => i.up);
      if (up.length) return { egress: longest(up), nextHop: r.nextHop, via: 'static', route: r };
    }
    // 直连网段的接口是 down 的：报接口问题，比报「没路由」更准
    if (onLink.length) {
      const d = longest(onLink.slice());
      return { drop: { code: DROP.IF_DOWN, at: ref(dev, d.port || null), iface: d.name, detail: `去往 ${dstIp} 的直连接口 ${d.name} 不通` } };
    }
    if (routes.length) {
      const r = routes[0].r;
      return { drop: { code: DROP.NO_ROUTE, at: ref(dev, null), detail: `路由 ${r.dest}/${C.toPrefix(r.mask)} 的下一跳 ${r.nextHop} 没有可用出接口` } };
    }
    return { drop: { code: DROP.NO_ROUTE, at: ref(dev, null), detail: `${dev.hostname || dev.id} 没有去往 ${dstIp} 的路由（也没有缺省路由）` } };
  }

  /* ---------------- 二层送达 ---------------- */
  /** 某设备是否在 (vid 或 p2p) 域里持有 ip；返回对应的三层接口 */
  function ownerIface(idx, dev, port, vid, ip) {
    const itfs = C.l3Interfaces(idx, dev);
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
  function l2Deliver(idx, dev, egress, targetIp) {
    let vid = null;
    let start = []; // 起点：[{ device, viaPort(入端口,可空), onlyPort(只从这个端口出,可空), hops }]
    if (egress.kind === 'vlanif') {
      vid = egress.vlanId;
      start.push({ device: dev, viaPort: null, onlyPort: null, hops: [] });
    } else {
      const p = egress.port;
      const ls = C.linkState(idx, dev, p);
      if (!ls.up) return { ok: false, drop: { code: DROP.IF_DOWN, at: ref(dev, p), detail: linkReasonText(ls.reason, dev, p, ls.peer) }, hops: [] };
      const peer = ls.peer;
      const tag = egress.kind === 'subif' ? egress.vlanId : null;
      const hop = { from: ref(dev, p), to: ref(peer.device, peer.port), vlan: tag };
      if (!C.isSwitch(peer.device) || peer.port.mode === 'routed') {
        const own = ownerIface(idx, peer.device, peer.port, tag, targetIp);
        if (own) return { ok: true, device: peer.device, iface: own, hops: [hop], vlan: tag };
        return { ok: false, drop: explainMiss(idx, dev, egress, targetIp, null), hops: [] };
      }
      vid = tag != null ? tag : accessVid(peer.port);
      if (!C.portCarriesVlan(peer.port, vid) || !C.vlanExists(peer.device, vid)) {
        return { ok: false, drop: explainMiss(idx, dev, egress, targetIp, vid), hops: [] };
      }
      hop.vlan = vid;
      start.push({ device: peer.device, viaPort: peer.port, onlyPort: null, hops: [hop] });
      const own0 = ownerIface(idx, peer.device, null, vid, targetIp);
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
        const hop = { from: ref(cur.device, p), to: ref(peer.device, peer.port), vlan: vid };
        const hops = cur.hops.concat([hop]);
        if (C.isSwitch(peer.device) && peer.port.mode !== 'routed') {
          if (!C.portCarriesVlan(peer.port, vid) || !C.vlanExists(peer.device, vid)) continue;
          visited.add(peer.device.id);
          const own = ownerIface(idx, peer.device, null, vid, targetIp);
          if (own) return { ok: true, device: peer.device, iface: own, hops, vlan: vid };
          queue.push({ device: peer.device, viaPort: peer.port, hops });
        } else {
          // 主机 / 路由口：二层到此为止。trunk 出去的带标签，对端必须是对应子接口（单臂路由）
          const tagged = p.mode === 'trunk' && vid !== 1;
          const own = ownerIface(idx, peer.device, peer.port, tagged ? vid : null, targetIp);
          if (own && (!tagged || own.kind === 'subif') && (tagged || own.kind !== 'subif')) {
            return { ok: true, device: peer.device, iface: own, hops, vlan: vid };
          }
        }
      }
    }
    return { ok: false, drop: explainMiss(idx, dev, egress, targetIp, vid), hops: [] };
  }

  function linkReasonText(reason, dev, port, peer) {
    const n = `${dev.hostname || dev.id} ${port ? port.name : ''}`.trim();
    if (reason === 'ADMIN_DOWN') return `${n} 被 shutdown`;
    if (reason === 'NO_CABLE') return `${n} 没有接线`;
    if (reason === 'PEER_ADMIN_DOWN') return `${n} 的对端 ${peer.device.hostname || peer.device.id} ${peer.port.name} 被 shutdown`;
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
      if (s.ap.shutdown) return { code: DROP.IF_DOWN, at: ref(s.a, s.ap), vlan: v, detail: `${s.a.hostname} ${s.ap.name} 被 shutdown` };
      if (s.bp.shutdown) return { code: DROP.IF_DOWN, at: ref(s.b, s.bp), vlan: v, detail: `${s.b.hostname} ${s.bp.name} 被 shutdown` };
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

  /* ---------------- 单播逐跳 ---------------- */
  /**
   * trace(idx, srcDev, dstIp, opts) → { delivered, events, drop, l3Path }
   * events: { seq, type:'l2'|'l3'|'deliver'|'drop', from, to, vlan, detail, code }
   */
  function trace(idx, srcDev, dstIp, opts) {
    opts = opts || {};
    const maxHops = opts.maxHops || 16;
    const events = [];
    const push = (e) => { e.seq = events.length; events.push(e); return e; };
    const srcItf = C.l3Interfaces(idx, srcDev)[0];
    const srcIp = opts.srcIp || (srcItf && srcItf.ip) || null;
    const flow = { srcIp, dstIp, service: opts.service || 'icmp' };
    const l3Path = [ref(srcDev, null)];
    let cur = srcDev, ingress = null;
    const seen = new Set();
    for (let hop = 0; hop <= maxHops; hop++) {
      // 1) 入接口 ACL
      if (ingress) {
        const deny = aclCheck(cur, ingress, 'inbound', flow, opts);
        if (deny) return finish(push({ type: 'drop', code: DROP.ACL_DENY, at: ref(cur, ingress.port || null), acl: deny, detail: `${cur.hostname} ${deny.iface} 入方向 ACL ${deny.aclId}${deny.ruleId != null ? ' rule ' + deny.ruleId : '（缺省动作）'} deny` }));
      }
      // 2) 本机持有目的地址
      const mine = C.l3Interfaces(idx, cur).find((i) => i.ip === dstIp);
      if (mine) {
        push({ type: 'deliver', at: ref(cur, mine.port || null), iface: mine.name, detail: `到达 ${cur.hostname} ${mine.name}` });
        return { delivered: true, events, drop: null, l3Path, flow };
      }
      if (hop === maxHops) break;
      const key = cur.id + '|' + (ingress ? ingress.name : '');
      if (seen.has(key)) break;
      seen.add(key);
      // 3) 选路
      const r = lookup(idx, cur, dstIp);
      if (r.drop) return finish(push(Object.assign({ type: 'drop' }, r.drop)));
      // 4) 出接口 ACL
      const denyOut = aclCheck(cur, r.egress, 'outbound', flow, opts);
      if (denyOut) return finish(push({ type: 'drop', code: DROP.ACL_DENY, at: ref(cur, r.egress.port || null), acl: denyOut, detail: `${cur.hostname} ${denyOut.iface} 出方向 ACL ${denyOut.aclId}${denyOut.ruleId != null ? ' rule ' + denyOut.ruleId : '（缺省动作）'} deny` }));
      // 5) 二层送到下一跳
      const l2 = l2Deliver(idx, cur, r.egress, r.nextHop);
      if (!l2.ok) {
        const d = Object.assign({ type: 'drop' }, l2.drop);
        if (r.nextHop !== dstIp && d.code === DROP.HOST_UNREACHABLE) d.detail = `下一跳 ${r.nextHop} 不可达：` + d.detail;
        return finish(push(d));
      }
      l2.hops.forEach((h) => push({ type: 'l2', from: h.from, to: h.to, vlan: h.vlan, detail: `${h.from.hostname} ${h.from.portName || ''} → ${h.to.hostname} ${h.to.portName || ''}${h.vlan != null ? '（VLAN ' + h.vlan + '）' : ''}` }));
      push({ type: 'l3', from: ref(cur, r.egress.port || null), to: ref(l2.device, l2.iface.port || null), egress: r.egress.name, ingress: l2.iface.name, nextHop: r.nextHop, via: r.via, detail: `${cur.hostname} 经 ${r.egress.name}（${r.via === 'connected' ? '直连' : r.via === 'gateway' ? '网关' : '静态路由'}）→ ${l2.device.hostname} ${l2.iface.name}` });
      l3Path.push(ref(l2.device, null));
      cur = l2.device;
      ingress = l2.iface;
    }
    return finish(push({ type: 'drop', code: DROP.TTL_EXPIRED, at: ref(cur, null), detail: '超过最大跳数，可能存在路由环路' }));

    function finish(dropEv) { return { delivered: false, events, drop: dropEv, l3Path, flow }; }
  }

  /* ---------------- 广播扩散 ---------------- */
  /**
   * flood(idx, srcDev, opts) → { waves:[[{type,from,to,vlan,...}]], reached:[ref], vlan }
   * 从主机（或交换机的某 VLAN）发出广播，按 BFS 层级输出；遇三层口/主机即终止（终端接收），不跨 VLAN。
   */
  function flood(idx, srcDev, opts) {
    opts = opts || {};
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
    return { waves, reached, vlan: vid };
  }

  return { DROP, trace, flood, lookup, l2Deliver, aclCheck, ruleMatches };
});
