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
   * Ref = { deviceId, hostname, portId, portName }
   */

  function build(topo, scenario, opts) {
    opts = opts || {};
    const idx = C.indexTopology(topo);
    if (!scenario || typeof scenario !== 'object') throw new C.DiagError('BAD_INPUT', 'scenario 必须是对象');
    const stepMs = Number.isFinite(opts.stepMs) && opts.stepMs > 0 ? opts.stepMs : 600;
    const src = idx.findDevice(scenario.src);
    if (!src) throw new C.DiagError('BAD_INPUT', `找不到源设备：${scenario.src}`);
    if (scenario.type === 'unicast') return unicast(idx, src, scenario, stepMs);
    if (scenario.type === 'broadcast') return broadcast(idx, src, scenario, stepMs);
    throw new C.DiagError('BAD_INPUT', `不支持的场景类型：${scenario.type}（可选 unicast / broadcast）`);
  }

  function at(dev, port) { return { deviceId: dev.id, hostname: dev.hostname || dev.id, portId: port ? port.id : null, portName: port ? port.name : null }; }

  function unicast(idx, src, sc, stepMs) {
    let dstIp = sc.dst;
    if (!C.isValidIp(dstIp)) {
      const d = idx.findDevice(sc.dst);
      const itf = d && C.l3Interfaces(idx, d)[0];
      if (!itf) throw new C.DiagError('BAD_INPUT', `目的无效：${sc.dst}`);
      dstIp = itf.ip;
    }
    const tr = F.trace(idx, src, dstIp, { service: sc.service || 'icmp', maxHops: sc.maxHops });
    const pid = 'p1';
    const frames = [];
    const add = (events) => frames.push({ index: frames.length, t: frames.length * stepMs, events });
    const label = `${(tr.flow.srcIp || '?')} → ${dstIp}${sc.service && sc.service !== 'icmp' ? ' ' + sc.service : ''}`;
    add([{ type: 'emit', packetId: pid, at: at(src, null), label }]);
    let segStart = -1; // 当前这一段三层转发的第一帧（选路标注放在这里：发生在出发时）
    for (const e of tr.events) {
      if (e.type === 'l2') {
        if (segStart < 0) segStart = frames.length;
        add([{ type: 'move', packetId: pid, from: e.from, to: e.to, layer: 'l2', vlan: e.vlan == null ? null : e.vlan }]);
      } else if (e.type === 'l3') {
        const fr = frames[segStart < 0 ? frames.length - 1 : segStart];
        fr.events.unshift({ type: 'route', packetId: pid, at: e.from, egress: e.egress, ingress: e.ingress, nextHop: e.nextHop, via: e.via, toDevice: e.to });
        segStart = -1;
      } else if (e.type === 'drop') {
        add([{ type: 'drop', packetId: pid, at: e.at, code: e.code, reason: e.detail || e.code }]);
      } else if (e.type === 'deliver') {
        add([{ type: 'arrive', packetId: pid, at: e.at, label: e.detail }]);
      }
    }
    const summary = tr.delivered
      ? { result: 'delivered', durationMs: (frames.length - 1) * stepMs, hops: tr.l3Path.length - 1 }
      : { result: 'dropped', durationMs: (frames.length - 1) * stepMs, dropAt: tr.drop.at || null, dropCode: tr.drop.code, reason: tr.drop.detail };
    return { ok: true, version: FORMAT_VERSION, kind: 'unicast', stepMs, dstIp, frames, summary, warnings: idx.warnings };
  }

  function broadcast(idx, src, sc, stepMs) {
    const fl = F.flood(idx, src, { vlan: sc.vlan, portId: sc.portId });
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
      summary: { result: 'flooded', durationMs: (frames.length - 1) * stepMs, reached: fl.reached, copies: n, drops: frames.reduce((s, f) => s + f.events.filter((e) => e.type === 'drop').length, 0) },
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
