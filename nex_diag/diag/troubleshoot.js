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
    [D.TTL_EXPIRED]: { title: '路由环路', fix: '检查沿途静态路由的下一跳，避免两台设备互指。' }
  };

  function finding(drop, direction) {
    const cat = CATALOG[drop.code] || { title: drop.code, fix: '' };
    return {
      code: drop.code,
      severity: 'error',
      direction, // 'forward' 去程 | 'return' 回程
      title: cat.title + (direction === 'return' ? '（回程）' : ''),
      message: drop.detail || cat.title,
      at: drop.at || null,
      vlan: drop.vlan == null ? null : drop.vlan,
      acl: drop.acl || null,
      fix: cat.fix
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
    const srcItf = C.l3Interfaces(idx, src)[0];
    let dstIp = null;
    if (C.isValidIp(query.dst)) dstIp = query.dst;
    else {
      const d = idx.findDevice(query.dst);
      if (!d) throw new C.DiagError('BAD_INPUT', `找不到目的：${query.dst}`);
      const itf = C.l3Interfaces(idx, d)[0];
      if (!itf) throw new C.DiagError('BAD_INPUT', `目的设备 ${d.hostname || d.id} 没有配置 IP`);
      dstIp = itf.ip;
    }
    const findings = [];
    if (!srcItf) {
      findings.push({ code: D.NO_GATEWAY, severity: 'error', direction: 'forward', title: '源没有 IP', message: `${src.hostname || src.id} 没有配置 IP 地址`, at: { deviceId: src.id, hostname: src.hostname }, vlan: null, acl: null, fix: '先给源设备配置 IP 地址和网关。' });
      return { ok: true, reachable: false, summary: findings[0].message, findings, forward: null, back: null, dstIp, warnings: idx.warnings };
    }
    const svc = query.service || 'icmp';
    const fwd = F.trace(idx, src, dstIp, { service: svc, aclDefault: opts.aclDefault, maxHops: opts.maxHops });
    let back = null;
    if (fwd.drop) findings.push(finding(fwd.drop, 'forward'));
    else if (query.return !== false) {
      const dstDev = fwd.l3Path.length ? idx.getDevice(fwd.l3Path[fwd.l3Path.length - 1].deviceId) : null;
      if (dstDev && dstDev.id !== src.id) {
        back = F.trace(idx, dstDev, srcItf.ip, { service: svc, srcIp: dstIp, aclDefault: opts.aclDefault, maxHops: opts.maxHops });
        if (back.drop) findings.push(finding(back.drop, 'return'));
      }
    }
    const reachable = findings.length === 0;
    const summary = reachable
      ? `${src.hostname || src.id} → ${dstIp} 去程回程都通（${fwd.l3Path.length - 1} 跳三层）`
      : `${findings[0].title}：${findings[0].message}`;
    return {
      ok: true, reachable, summary, findings, dstIp,
      forward: { events: fwd.events, drop: fwd.drop || null },
      back: back ? { events: back.events, drop: back.drop || null } : null,
      warnings: idx.warnings
    };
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

  return { diagnose: C.safe(diagnose), diagnoseAll: C.safe(diagnoseAll), CATALOG, CODES: D };
});
