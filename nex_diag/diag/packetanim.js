/* NEX_DIAG · packetanim（数据包动画）
 * build(topo, scenario, opts) —— 只产出 UI 可调用的帧/事件序列，不画图。
 * 场景：unicast（正常转发 / 某跳丢弃）、broadcast（广播扩散）。
 */
(function (root, factory) {
  const C = typeof require === 'function' ? require('./common') : root.NEX_DIAG.common;
  const F = typeof require === 'function' ? require('./forward') : root.NEX_DIAG.forward;
  const mod = factory(C, F);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.NEX_DIAG = root.NEX_DIAG || {}; root.NEX_DIAG.packetanim = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, F) {
  'use strict';
  const FORMAT_VERSION = 1;

  /*
   * 输出格式（UI 只需按 frames 顺序、按 t 播放）：
   * {
   *   ok:true, version:1, kind:'unicast'|'broadcast', stepMs,
   *   frames:[ { index, t, events:[Event] } ],
   *   summary:{ result:'delivered'|'dropped'|'flooded', durationMs, dropAt?, dropCode?, reached?[] }
   * }
   * Event（都带 packetId）：
   *   { type:'emit',    packetId, at:Ref, label }                         报文在源设备出现
   *   { type:'move',    packetId, from:Ref, to:Ref, layer:'l2', vlan }      沿一根线从 from 口移到 to 口
   *   { type:'route',   packetId, at:Ref, egress, ingress, nextHop, via, toDevice } 在 at 设备选路（与该段第一条 move 同帧）
   *   { type:'drop',    packetId, at:Ref, code, reason }                   在这里丢弃（UI 画 ✕）
   *   { type:'arrive',  packetId, at:Ref, label }                         单播到达目的
   *   { type:'receive', packetId, at:Ref, vlan }                          广播被某终端/三层口收到
   *   { type:'nat',     packetId, at:Ref, kind:'snat'|'dnat', before:{src,dst}, after:{src,dst}, iface }  第二批新增：地址转换
   * Ref = { deviceId, hostname, portId, portName }
   */

  /* ---------------- 第四批：组播 / 广播风暴防护示意 ----------------
   * 只做防护示意，不模拟真实风暴：报文按生成树正常扩散一遍；在 STP 阻塞口、风暴抑制口上打标记；
   * 每个阻塞口画一份「若没有 STP 会回绕」的虚影（ghost，不再复制）；STP 关掉后仍成环时给出风暴风险提示。 */
  const stormControlOf = (dev, p) => C.stormControlOf(dev, p); // 第六批：移到 common，体检也用
  function igmpSnooping(dev) { return dev.igmpSnooping === true || C.cfgLines(dev).some((l) => /^igmp-snooping enable|^ip igmp snooping$/i.test(l)); }
  function storm(idx, src, sc, stepMs) {
    const kind = sc.kind === 'multicast' ? 'multicast' : 'broadcast';
    const group = kind === 'multicast' ? (C.isValidIp(sc.group) ? sc.group : '224.0.0.5') : null;
    const fl = F.flood(idx, src, { vlan: sc.vlan, portId: sc.portId, stp: true });
    const vid = fl.vlan;
    const st = vid != null ? C.stpState(idx, vid) : { roles: new Map(), blocked: [], storm: false, roots: [] };
    const frames = [];
    const add = (events) => frames.push({ index: frames.length, t: frames.length * stepMs, events });
    // 第 0 帧：发出 + 标出所有防护点
    const marks = [];
    st.roles.forEach((role, k) => {
      if (role !== 'alternate') return;
      const [did, pid] = k.split('\u0000'); const d = idx.getDevice(did); const p = idx.getPort(d, pid);
      marks.push({ type: 'mark', mark: 'stp-blocked', at: at(d, p), role, state: 'discarding', label: `STP 阻塞口（${d.hostname || d.id} ${p.name}）` });
    });
    idx.devices.forEach((d) => {
      if (!C.isSwitch(d)) return;
      (d.ports || []).forEach((p) => { const c = stormControlOf(d, p); if (c && (vid == null || C.portCarriesVlan(p, vid))) marks.push({ type: 'mark', mark: 'storm-control', at: at(d, p), limit: c, label: `风暴抑制（${Object.keys(c).join('/')}）` }); });
      if (kind === 'multicast' && igmpSnooping(d)) marks.push({ type: 'mark', mark: 'igmp-snooping', at: at(d, null), label: `${d.hostname || d.id} 开了 IGMP Snooping，组播只发给加入组的端口（示意）` });
    });
    st.roots.forEach((r) => marks.push({ type: 'mark', mark: 'stp-root', at: { deviceId: r.deviceId, hostname: r.hostname, portId: null, portName: null }, label: `根桥 ${r.hostname}` }));
    add([{ type: 'emit', packetId: 's0', at: at(src, null), kind, group, label: kind === 'multicast' ? `组播 ${group}${vid != null ? ' VLAN ' + vid : ''}` : `广播${vid != null ? ' VLAN ' + vid : ''}` }].concat(marks));
    // 正常扩散（沿生成树）
    let n = 0;
    const lastPid = new Map([[src.id, 's0']]);
    fl.waves.forEach((wave) => {
      const evs = [];
      wave.forEach((e) => {
        if (e.type === 'move') { const pid = 's' + (++n); lastPid.set(e.to.deviceId, pid); evs.push({ type: 'move', packetId: pid, parent: lastPid.get(e.from.deviceId) || 's0', from: e.from, to: e.to, layer: 'l2', vlan: e.vlan == null ? null : e.vlan }); }
        else if (e.type === 'receive') evs.push({ type: 'receive', packetId: lastPid.get(e.at.deviceId) || 's0', at: e.at, vlan: e.vlan == null ? null : e.vlan });
        else if (e.type === 'drop' && e.code === F.DROP.STP_BLOCKED) evs.push({ type: 'guard', guard: 'stp', packetId: 's' + (++n), parent: lastPid.get(e.from.deviceId) || 's0', from: e.from, at: e.to, code: e.code, label: '到达 STP 阻塞口被丢弃：环路在这里被切断' });
        else if (e.type === 'drop') evs.push({ type: 'drop', packetId: 's' + (++n), parent: lastPid.get(e.from.deviceId) || 's0', at: e.to || e.from, code: e.code, reason: e.detail || e.code });
      });
      if (evs.length) add(evs);
    });
    // 防护示意帧：虚影 + 结论
    const last = [];
    st.blocked.forEach((b) => b.ports.forEach((pn) => {
      const d = idx.getDevice(b.deviceId); const p = (d.ports || []).find((x) => x.name === pn); const pr = p && idx.peerOf(d, p);
      if (pr) last.push({ type: 'ghost', illustrative: true, from: at(pr.device, pr.port), to: at(d, p), label: '若没有 STP：这份拷贝会经此回到已收到过的交换机并不断循环（仅示意，不复制）' });
    }));
    if (st.storm) last.push({ type: 'guard', guard: 'none', severity: 'error', illustrative: true, label: '环路上没有 STP 阻塞口：真机上这份' + (kind === 'multicast' ? '组播' : '广播') + '会无限复制形成风暴（此处只示意，不模拟）。开启 STP，或在接入口配风暴抑制。' });
    else if (st.blocked.length) last.push({ type: 'guard', guard: 'stp', severity: 'info', illustrative: true, label: `STP 阻断了 ${st.blocked.length} 处环路，每台设备只收到一份` });
    else last.push({ type: 'guard', guard: 'none-needed', severity: 'info', illustrative: true, label: '二层没有环路，无需阻塞' });
    add(last);
    return {
      ok: true, version: FORMAT_VERSION, kind: 'storm', packetKind: kind, group, stepMs, vlan: vid, frames,
      summary: {
        result: st.storm ? 'storm-risk' : st.blocked.length ? 'guarded' : 'no-loop', durationMs: (frames.length - 1) * stepMs,
        reached: fl.reached, copies: n, storm: st.storm, stpBlocked: st.blocked, roots: st.roots,
        stormControl: marks.filter((m) => m.mark === 'storm-control').map((m) => ({ hostname: m.at.hostname, portName: m.at.portName, limit: m.limit })),
        illustrative: true
      },
      warnings: idx.warnings
    };
  }

  /* ---------------- 第六批：BGP 邻居状态机示意 ----------------
   * build(topo, { type:'bgp', src:<BGP 设备>, peer?:<邻居地址> })：按 bgpSession 的结论逐帧画状态迁移与报文往来。
   * 只做示意：不模拟定时器、重传次数和碰撞检测。 */
  const BGP_MSGS = { Connect: ['TCP SYN', 'TCP SYN-ACK'], OpenSent: ['OPEN', 'OPEN'], OpenConfirm: ['KEEPALIVE', 'KEEPALIVE'], Established: ['UPDATE', 'UPDATE'] };
  function bgpFsm(idx, src, sc, stepMs) {
    const b = F.bgpOf(src);
    if (!b) throw new C.DiagError('BAD_INPUT', `${src.hostname || src.id} 没有启用 BGP`);
    const peers = Object.keys(b.peers && typeof b.peers === 'object' ? b.peers : {});
    const pip = sc.peer != null ? String(sc.peer) : peers[0];
    if (!pip || !peers.includes(pip)) throw new C.DiagError('BAD_INPUT', `${src.hostname || src.id} 没有配置邻居 ${sc.peer == null ? '' : sc.peer}`.trim());
    const ss = F.bgpSession(idx, src, pip);
    const peerDev = ss.peerDeviceId ? idx.getDevice(ss.peerDeviceId) : null;
    const me = at(src, null), them = peerDev ? at(peerDev, null) : { deviceId: null, hostname: pip, portId: null, portName: null };
    const frames = [];
    const add = (events) => frames.push({ index: frames.length, t: frames.length * stepMs, events });
    let prev = null;
    ss.fsm.forEach((st, i) => {
      const evs = [{ type: 'bgp-state', at: me, peerIp: pip, from: prev, state: st.state, label: `${src.hostname || src.id} → ${pip}：${prev ? prev + ' → ' : ''}${st.state}` }];
      const last = i === ss.fsm.length - 1;
      if (last && ss.reason && (st.msg || '').indexOf('NOTIFICATION') === 0) evs.push({ type: 'bgp-msg', from: them, to: me, msg: st.msg, error: true });
      else if (last && ss.reason && st.state === 'Active') evs.push({ type: 'bgp-msg', from: me, to: them, msg: 'TCP SYN', failed: true, reason: ss.reasonText });
      else if (BGP_MSGS[st.state]) { evs.push({ type: 'bgp-msg', from: me, to: them, msg: BGP_MSGS[st.state][0] }); if (peerDev) evs.push({ type: 'bgp-msg', from: them, to: me, msg: BGP_MSGS[st.state][1] }); }
      add(evs);
      prev = st.state;
    });
    add([{ type: 'bgp-result', at: me, peerIp: pip, state: ss.state, established: !ss.reason, reason: ss.reason, label: ss.reason ? `停在 ${ss.state}：${ss.reasonText}` : '邻居建立（Established），开始交换路由' }]);
    return { ok: true, version: FORMAT_VERSION, kind: 'bgp', stepMs, frames, illustrative: true,
      summary: { result: ss.reason ? 'down' : 'established', state: ss.state, reason: ss.reason, reasonText: ss.reasonText, peerIp: pip, peerHostname: ss.peerHostname || null, ebgp: !!ss.ebgp, states: ss.fsm.map((x) => x.state), durationMs: (frames.length - 1) * stepMs },
      warnings: idx.warnings };
  }

  /* ---------------- 第七批：堆叠心跳示意 ----------------
   * build(topo, { type:'stack', domain? | src:<成员设备>, rounds?: 2 })：每轮每根堆叠线双向发心跳（hb），断的线心跳丢失（hb-lost）；
   * 分裂时各组选主（stack-elect），配了 MAD 的发 MAD 检测报文（mad），最后一帧 stack-result。只做示意，不模拟定时器。 */
  function stackHb(idx, sc, stepMs) {
    let dom = sc.domain != null ? String(sc.domain) : null;
    if (!dom && sc.src != null) { const d = idx.findDevice(sc.src); if (!d) throw new C.DiagError('BAD_INPUT', `找不到源设备：${sc.src}`); const st = F.stackOf(d); dom = st ? String(st.domain) : null; }
    if (!dom) { const d0 = idx.devices.find((d) => F.stackOf(d)); dom = d0 ? String(F.stackOf(d0).domain) : null; }
    if (!dom) throw new C.DiagError('BAD_INPUT', '拓扑里没有堆叠成员');
    const st = F.stackState(idx, dom);
    if (!st.members.length) throw new C.DiagError('BAD_INPUT', `没有堆叠域 ${dom}`);
    const byName = (n) => { const d = idx.devices.find((x) => (x.hostname || x.id) === n); return d ? at(d, null) : { deviceId: null, hostname: n, portId: null, portName: null }; };
    const frames = []; const add = (events) => frames.push({ index: frames.length, t: frames.length * stepMs, events });
    const rounds = Math.max(1, Math.min(5, Number.isFinite(+sc.rounds) && sc.rounds !== null ? +sc.rounds : 2));
    for (let r = 1; r <= rounds; r++) {
      const evs = [];
      st.links.forEach((l, i) => {
        const A = Object.assign(byName(l.a), { portName: l.aPort }), B = Object.assign(byName(l.b), { portName: l.bPort });
        if (l.up) { evs.push({ type: 'hb', packetId: `hb${r}-${i}a`, from: A, to: B, round: r }); evs.push({ type: 'hb', packetId: `hb${r}-${i}b`, from: B, to: A, round: r }); }
        else evs.push({ type: 'hb-lost', packetId: `hb${r}-${i}`, from: A, to: B, round: r, reason: l.reason || 'LINK_DOWN', label: `${l.a} ${l.aPort} ↔ ${l.b} ${l.bPort} 心跳丢失` });
      });
      if (!evs.length) evs.push({ type: 'hb-lost', packetId: `hb${r}-none`, from: byName(st.members[0]), to: null, round: r, reason: 'NO_STACK_LINK', label: '没有堆叠线' });
      add(evs);
    }
    add(st.groups.map((g) => ({ type: 'stack-elect', at: byName(g.master), master: g.master, members: g.members.map((m) => m.hostname), label: `${g.members.map((m) => m.hostname).join('、')} 选 ${g.master} 为主` })));
    if (st.split && st.mad !== 'none' && st.mad !== 'inconsistent') {
      const ms = st.groups.map((g) => byName(g.master));
      add([{ type: 'mad', from: ms[0], to: ms[1], mode: st.mad, label: `MAD（${st.mad}）检测到双主` }, { type: 'mad', from: ms[1], to: ms[0], mode: st.mad }]);
    }
    add([{ type: 'stack-result', domain: st.domain, split: st.split, dualMaster: st.dualMaster, recovery: st.recovery, degraded: st.degraded, reason: st.reason,
      label: st.split ? (st.dualMaster ? `堆叠分裂，双主：${st.groups.map((g) => g.master).join('、')}` : `堆叠分裂，${st.recovery.join('、')} 进入 Recovery 关闭业务口`) : st.degraded ? '堆叠仍完整，但已失去链路冗余' : '堆叠正常' }]);
    return { ok: true, version: FORMAT_VERSION, kind: 'stack', stepMs, frames, illustrative: true,
      summary: { result: st.split ? 'split' : st.degraded ? 'degraded' : 'ok', domain: st.domain, masters: st.groups.map((g) => g.master), dualMaster: st.dualMaster, recovery: st.recovery, mad: st.mad, linksUp: st.links.filter((l) => l.up).length, linksDown: st.links.filter((l) => !l.up).length, durationMs: (frames.length - 1) * stepMs },
      warnings: idx.warnings };
  }

  function build(topo, scenario, opts) {
    opts = opts || {};
    const idx = C.indexTopology(topo);
    if (!scenario || typeof scenario !== 'object') throw new C.DiagError('BAD_INPUT', 'scenario 必须是对象');
    const stepMs = Number.isFinite(opts.stepMs) && opts.stepMs > 0 ? opts.stepMs : 600;
    if (scenario.type === 'stack') return stackHb(idx, scenario, stepMs); // 第七批：src 可省，用 domain
    const src = idx.findDevice(scenario.src);
    if (!src) throw new C.DiagError('BAD_INPUT', `找不到源设备：${scenario.src}`);
    if (opts.stp === false && scenario.stp === undefined) scenario = Object.assign({}, scenario, { stp: false });
    if (scenario.type === 'unicast') return unicast(idx, src, scenario, stepMs, opts.aclDefault);
    if (scenario.type === 'broadcast') return broadcast(idx, src, scenario, stepMs, opts);
    if (scenario.type === 'storm' || scenario.type === 'stormguard') return storm(idx, src, scenario, stepMs);
    if (scenario.type === 'bgp') return bgpFsm(idx, src, scenario, stepMs);
    throw new C.DiagError('BAD_INPUT', `不支持的场景类型：${scenario.type}（可选 unicast / broadcast / storm / bgp / stack）`);
  }

  function at(dev, port) { return { deviceId: dev.id, hostname: dev.hostname || dev.id, portId: port ? port.id : null, portName: port ? port.name : null }; }

  function unicast(idx, src, sc, stepMs, aclDefault) {
    let dstIp = sc.dst;
    if (!C.isValidAddr(dstIp)) {
      const d = idx.findDevice(sc.dst);
      const itf = d && C.l3Interfaces(idx, d, sc.family === 'v6' ? 'v6' : 'v4')[0];
      if (!itf) throw new C.DiagError('BAD_INPUT', `目的无效：${sc.dst}`);
      dstIp = itf.ip;
    }
    const tr = F.trace(idx, src, dstIp, { service: sc.service || 'icmp', maxHops: sc.maxHops, aclDefault: aclDefault, stp: sc.stp, rateKbps: sc.rateKbps, dscp: sc.dscp, noMpls: sc.mpls === false });
    const pid = 'p1';
    const frames = [];
    const add = (events) => frames.push({ index: frames.length, t: frames.length * stepMs, events });
    const label = `${(tr.flow.srcIp || '?')} → ${dstIp}${sc.service && sc.service !== 'icmp' ? ' ' + sc.service : ''}`;
    add([{ type: 'emit', packetId: pid, at: at(src, null), label }]);
    let segStart = -1; // 当前这一段三层转发的第一帧（选路标注放在这里：发生在出发时）
    let tunnelN = 1, qN = 1, lastOuter = null, lastSeg = -1, vxSeg = -1;
    for (const e of tr.events) {
      if (e.type === 'l2') {
        if (segStart < 0) segStart = frames.length;
        add([{ type: 'move', packetId: pid, from: e.from, to: e.to, layer: 'l2', vlan: e.vlan == null ? null : e.vlan }]);
      } else if (e.type === 'l3') {
        lastSeg = vxSeg >= 0 ? vxSeg : segStart < 0 ? frames.length - 1 : segStart; vxSeg = -1;
        const fr = frames[lastSeg];
        fr.events.unshift({ type: 'route', packetId: pid, at: e.from, egress: e.egress, ingress: e.ingress, nextHop: e.nextHop, via: e.via, toDevice: e.to });
        segStart = -1;
      } else if (e.type === 'nat') {
        // 地址转换：挂在报文当前所在的帧上，UI 可在该设备旁标注「转换前 → 转换后」
        frames[frames.length - 1].events.push({ type: 'nat', packetId: pid, at: e.at, kind: e.nat.type, before: e.nat.before, after: e.nat.after, iface: e.nat.iface });
      } else if (e.type === 'label') {
        // 第六批：MPLS 标签压入 / 交换 / 弹出，各占一帧（发生在报文离开该 LSR 时）
        // 插在这一跳出发那帧之前：先打标签再上链路
        const lf = { index: 0, t: 0, events: [{ type: 'label', packetId: pid, op: e.op, at: e.at, label: e.label, inLabel: e.inLabel, outLabel: e.outLabel, fec: e.fec,
          stack: e.op === 'pop' ? [] : [e.op === 'push' ? e.label : e.outLabel], detail: e.detail }] };
        const k = lastSeg > 0 ? lastSeg : frames.length;
        const rt = frames[k] && frames[k].events[0] && frames[k].events[0].type === 'route' ? frames[k].events.shift() : null;
        if (rt) lf.events.unshift(rt);
        frames.splice(k, 0, lf);
        frames.forEach((x, i) => { x.index = i; x.t = i * stepMs; });
      } else if (e.type === 'tunnel' && e.phase === 'encap') {
        // 第五批：IPSec 封装帧 → 外层报文沿公网（underlay）逐段移动 → 解封装帧
        const t = e.tunnel, opid = pid + '-esp' + (tunnelN++);
        add([{ type: 'encap', packetId: pid, outerPacketId: opid, at: e.at, proto: t.proto, mode: t.mode, spi: t.spi, policy: t.policy, inner: t.inner, outer: t.outer, label: `ESP 封装：${t.inner.src} → ${t.inner.dst} 装进 ${t.outer.src} → ${t.outer.dst}` }]);
        (e.underlay || []).forEach((u) => { if (u.type === 'l2') add([{ type: 'move', packetId: opid, from: u.from, to: u.to, layer: 'tunnel', vlan: u.vlan == null ? null : u.vlan, outer: t.outer }]); });
        lastOuter = opid;
      } else if (e.type === 'tunnel' && e.phase === 'decap') {
        const t = e.tunnel;
        add([{ type: 'decap', packetId: pid, outerPacketId: lastOuter, at: e.at, spi: t.spi, inner: t.inner, outer: t.outer, label: `解封装：还原 ${t.inner.src} → ${t.inner.dst}` }]);
        segStart = -1;
      } else if (e.type === 'vxlan' && e.phase === 'encap') {
        // 第七批：VXLAN 封装帧（原以太帧 + VXLAN 头 + UDP 4789 + 外层 IP）→ 外层报文沿底层逐段移动 → 解封装帧
        const v = e.vxlan, opid = pid + '-vx' + (tunnelN++);
        vxSeg = segStart; // 这一跳的路由决策画在源终端发出的那一帧上
        add([{ type: 'encap', packetId: pid, outerPacketId: opid, at: e.at, proto: 'vxlan', vni: v.vni, inner: v.inner, outer: v.outer,
          headers: ['外层 IP ' + v.outer.src + ' → ' + v.outer.dst, 'UDP ' + v.outer.udp, 'VXLAN VNI ' + v.vni, '原以太帧 ' + v.inner.src + ' → ' + v.inner.dst], overhead: 50,
          label: `VXLAN 封装：VNI ${v.vni}，外层 ${v.outer.src} → ${v.outer.dst}（UDP 4789，多 50 字节）` }]);
        (e.underlay || []).forEach((u) => { if (u.type === 'l2') add([{ type: 'move', packetId: opid, from: u.from, to: u.to, layer: 'tunnel', vlan: u.vlan == null ? null : u.vlan, outer: v.outer, vni: v.vni }]); });
        lastOuter = opid;
      } else if (e.type === 'vxlan' && e.phase === 'decap') {
        const v = e.vxlan;
        add([{ type: 'decap', packetId: pid, outerPacketId: lastOuter, at: e.at, proto: 'vxlan', vni: v.vni, inner: v.inner, outer: v.outer, label: `${v.peerVtep} 解封装：剥掉外层，按 VNI ${v.vni} 送回二层` }]);
        segStart = -1;
      } else if (e.type === 'qos') {
        // 第五批：QoS 队列。超限时单独一帧：报文进队列 + 超出部分在队列里被丢弃（qdrop），原报文继续
        const q = e.qos;
        const qev = { type: 'queue', packetId: pid, at: e.at, dir: q.dir, queue: q.queue, cir: q.cir, rateIn: q.rateIn, rateOut: q.rateOut, lossPct: q.lossPct, source: q.source };
        if (q.lossPct > 0 && q.lossPct < 100) add([qev, { type: 'qdrop', packetId: pid + '-q' + (qN++), parent: pid, at: e.at, queue: q.queue, lossPct: q.lossPct, code: 'QOS_RATE_LIMIT', reason: `${q.queue} 队列：超出 CIR ${q.cir} kbps 的约 ${q.lossPct}% 报文被丢弃` }]);
        else frames[frames.length - 1].events.push(qev);
      } else if (e.type === 'drop') {
        if (e.code === 'QOS_RATE_LIMIT' || e.code === 'QOS_POLICY_DENY') add([{ type: 'qdrop', packetId: pid, at: e.at, queue: e.qos && e.qos.queue || null, lossPct: 100, code: e.code, reason: e.detail || e.code }]);
        add([{ type: 'drop', packetId: pid, at: e.at, code: e.code, reason: e.detail || e.code }]);
      } else if (e.type === 'deliver') {
        add([{ type: 'arrive', packetId: pid, at: e.at, label: e.detail }]);
      }
    }
    const summary = tr.delivered
      ? { result: 'delivered', durationMs: (frames.length - 1) * stepMs, hops: tr.l3Path.length - 1 }
      : { result: 'dropped', durationMs: (frames.length - 1) * stepMs, dropAt: tr.drop.at || null, dropCode: tr.drop.code, reason: tr.drop.detail };
    summary.nat = tr.nat.map((n) => ({ kind: n.type, deviceId: n.deviceId, hostname: n.hostname, before: n.before, after: n.after })); // 第二批新增
    summary.tunnels = (tr.tunnels || []).map((t) => ({ hostname: t.hostname, peerHostname: t.peerHostname, policy: t.policy, spi: t.spi, outer: t.outer, inner: t.inner })); // 第五批
    summary.qos = (tr.qos || []).map((q) => ({ hostname: q.hostname, iface: q.iface, dir: q.dir, queue: q.queue, cir: q.cir, lossPct: q.lossPct })); // 第五批
    summary.vxlans = (tr.vxlans || []).map((v) => ({ vtep: v.vtep, peerVtep: v.peerVtep, vni: v.vni, outer: v.outer })); // 第七批
    summary.mpls = (tr.mpls ? tr.mpls.lsps : []).map((l) => ({ ingress: l.ingress, egress: l.egress, fec: l.fec, ops: l.ops })); // 第六批
    summary.lossPct = summary.qos.length ? Math.round((1 - summary.qos.reduce((k, q) => k * (1 - q.lossPct / 100), 1)) * 1000) / 10 : 0;
    return { ok: true, version: FORMAT_VERSION, kind: 'unicast', stepMs, dstIp, frames, summary, warnings: idx.warnings };
  }

  function broadcast(idx, src, sc, stepMs, opts) {
    const fl = F.flood(idx, src, { vlan: sc.vlan, portId: sc.portId, stp: sc.stp });
    const frames = [];
    const add = (events) => frames.push({ index: frames.length, t: frames.length * stepMs, events });
    add([{ type: 'emit', packetId: 'b0', at: at(src, null), label: `广播（${sc.label || 'ARP Request'}）${fl.vlan != null ? ' VLAN ' + fl.vlan : ''}` }]);
    let n = 0;
    const lastPid = new Map(); // deviceId → 到达该设备的那份拷贝的 packetId
    lastPid.set(src.id, 'b0');
    fl.waves.forEach((wave) => {
      const evs = [];
      wave.forEach((e) => {
        if (e.type === 'move') {
          const pid = 'b' + (++n);
          lastPid.set(e.to.deviceId, pid);
          evs.push({ type: 'move', packetId: pid, parent: lastPid.get(e.from.deviceId) || 'b0', from: e.from, to: e.to, layer: 'l2', vlan: e.vlan == null ? null : e.vlan });
        } else if (e.type === 'receive') {
          evs.push({ type: 'receive', packetId: lastPid.get(e.at.deviceId) || 'b0', at: e.at, vlan: e.vlan == null ? null : e.vlan });
        } else if (e.type === 'drop') {
          evs.push({ type: 'drop', packetId: 'b' + (++n), parent: lastPid.get(e.from.deviceId) || 'b0', at: e.to || e.from, code: e.code, reason: e.detail || e.code });
        }
      });
      if (evs.length) add(evs);
    });
    return {
      ok: true, version: FORMAT_VERSION, kind: 'broadcast', stepMs, vlan: fl.vlan, frames,
      summary: { result: 'flooded', durationMs: (frames.length - 1) * stepMs, reached: fl.reached, copies: n, storm: !!fl.storm, stpBlocked: fl.stpBlocked || [], drops: frames.reduce((s, f) => s + f.events.filter((e) => e.type === 'drop').length, 0) },
      warnings: idx.warnings
    };
  }

  /** 播放辅助：给 UI 用，返回某时刻应显示的帧下标（不依赖定时器，便于测试） */
  function frameAt(anim, ms) {
    if (!anim || !Array.isArray(anim.frames) || !anim.frames.length) return -1;
    const i = Math.floor(Math.max(0, ms) / anim.stepMs);
    return Math.min(i, anim.frames.length - 1);
  }

  return { build: C.safe(build), frameAt, FORMAT_VERSION };
});
