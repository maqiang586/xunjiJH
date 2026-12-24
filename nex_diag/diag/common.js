/* NEX_DIAG · common —— 三个诊断模块共用：地址工具、拓扑索引、输入校验。
 * 不依赖 UI，不改动传入的设备对象（只读）。Node（require）与浏览器（全局 NEX_DIAG）都能用。
 * 数据形状沿用 xunjiJH 引擎（engine/core 02_templates / 03_net）：
 *   device { id, hostname, type, ports:[port], vlans:[n], vlanifs:[...], routes:[...], acl:[...], aclBindings:[...], aaa, vty, savedConfig }
 *   port   { id, name, mode, vlan, allowedVlans, ip, mask(前缀长度), gateway, shutdown, desc, cableId }
 *   cable  { id, aDeviceId, aPortId, bDeviceId, bPortId }
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.NEX_DIAG = root.NEX_DIAG || {}; root.NEX_DIAG.common = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  class DiagError extends Error {
    constructor(code, message, detail) {
      super(message);
      this.name = 'DiagError';
      this.code = code;
      this.detail = detail || null;
    }
  }

  /* ---------------- IPv4 工具 ---------------- */
  function isValidIp(ip) {
    if (typeof ip !== 'string') return false;
    const parts = ip.split('.');
    if (parts.length !== 4) return false;
    return parts.every((p) => /^\d{1,3}$/.test(p) && +p <= 255);
  }
  function ipToInt(ip) {
    if (!isValidIp(ip)) return null;
    return ip.split('.').reduce((a, p) => ((a << 8) | +p) >>> 0, 0) >>> 0;
  }
  function intToIp(n) {
    return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
  }
  /** 掩码统一成前缀长度：接受 24、'24'、'255.255.255.0' */
  function toPrefix(mask) {
    if (mask == null || mask === '') return null;
    if (typeof mask === 'number' || /^\d{1,2}$/.test(String(mask))) {
      const n = +mask;
      return n >= 0 && n <= 32 ? n : null;
    }
    const v = ipToInt(String(mask));
    if (v == null) return null;
    const inv = (~v) >>> 0;
    if (((inv + 1) & inv) !== 0) return null; // 非连续掩码
    let len = 0;
    for (let i = 31; i >= 0; i--) { if ((v >>> i) & 1) len++; else break; }
    return len;
  }
  function prefixToMaskInt(pfx) {
    return pfx === 0 ? 0 : ((0xffffffff << (32 - pfx)) >>> 0);
  }
  function networkOf(ip, pfx) {
    const v = ipToInt(ip);
    if (v == null || pfx == null) return null;
    return (v & prefixToMaskInt(pfx)) >>> 0;
  }
  function sameSubnet(ipA, pfx, ipB) {
    const a = networkOf(ipA, pfx), b = networkOf(ipB, pfx);
    return a != null && b != null && a === b;
  }
  /** 反掩码转前缀长度：0.0.0.255 → 24；不连续返回 null */
  function wildcardToPrefix(w) {
    const v = ipToInt(w);
    if (v == null) return null;
    return toPrefix(intToIp((~v) >>> 0));
  }

  /* ---------------- 拓扑索引 ---------------- */
  const HOST_TYPES = ['pc', 'server'];
  function isHost(dev) { return !!dev && HOST_TYPES.includes(dev.type); }
  function isSwitch(dev) { return !!dev && dev.type === 'switch'; }

  /**
   * 校验并建立只读索引。input 可以是 { devices, cables } 或 NEX_SIDE 的 ctx（同名字段）。
   * 出错抛 DiagError（code=BAD_INPUT），调用方模块统一捕获后返回 { ok:false, error }。
   */
  function indexTopology(input) {
    if (!input || typeof input !== 'object') throw new DiagError('BAD_INPUT', '拓扑为空或不是对象');
    const devices = input.devices;
    const cables = input.cables == null ? [] : input.cables;
    if (!Array.isArray(devices)) throw new DiagError('BAD_INPUT', 'devices 必须是数组');
    if (!Array.isArray(cables)) throw new DiagError('BAD_INPUT', 'cables 必须是数组');
    const devById = new Map();
    const portById = new Map(); // portId → { device, port }
    const warnings = [];
    devices.forEach((d, i) => {
      if (!d || typeof d !== 'object' || d.id == null) throw new DiagError('BAD_INPUT', `devices[${i}] 缺少 id`);
      if (devById.has(d.id)) throw new DiagError('BAD_INPUT', `设备 id 重复：${d.id}`);
      if (!Array.isArray(d.ports)) throw new DiagError('BAD_INPUT', `设备 ${d.hostname || d.id} 缺少 ports 数组`);
      devById.set(d.id, d);
      d.ports.forEach((p, j) => {
        if (!p || p.id == null) throw new DiagError('BAD_INPUT', `设备 ${d.hostname || d.id} 的 ports[${j}] 缺少 id`);
        portById.set(d.id + '\u0000' + p.id, { device: d, port: p });
      });
    });
    const cableById = new Map();
    const peerMap = new Map(); // devId\0portId → { device, port, cable }
    cables.forEach((c, i) => {
      if (!c || c.id == null) throw new DiagError('BAD_INPUT', `cables[${i}] 缺少 id`);
      const a = portById.get(c.aDeviceId + '\u0000' + c.aPortId);
      const b = portById.get(c.bDeviceId + '\u0000' + c.bPortId);
      if (!a || !b) { warnings.push(`连线 ${c.id} 两端有设备或端口不存在，已忽略`); return; }
      cableById.set(c.id, c);
      peerMap.set(c.aDeviceId + '\u0000' + c.aPortId, { device: b.device, port: b.port, cable: c });
      peerMap.set(c.bDeviceId + '\u0000' + c.bPortId, { device: a.device, port: a.port, cable: c });
    });

    const idx = {
      devices, cables, warnings,
      getDevice(id) { return devById.get(id) || null; },
      getPort(dev, portId) { return dev ? (portById.get(dev.id + '\u0000' + portId) || {}).port || null : null; },
      peerOf(dev, port) { return dev && port ? peerMap.get(dev.id + '\u0000' + port.id) || null : null; },
      /** 按 id / 主机名 / 设备上任一 IP 找设备 */
      findDevice(ref) {
        if (ref == null) return null;
        if (typeof ref === 'object' && ref.id != null) return devById.get(ref.id) || null;
        if (devById.has(ref)) return devById.get(ref);
        const byName = devices.find((d) => d.hostname === ref);
        if (byName) return byName;
        if (isValidIp(ref)) { const o = ownerOfIp(idx, ref); if (o) return o.device; }
        return null;
      }
    };
    return idx;
  }

  /* ---------------- 设备三层接口 ---------------- */
  function vlanifName(vid) { return 'Vlanif' + vid; }

  /** 端口本身是否 up：没 shutdown、接了线、对端也没 shutdown */
  function linkState(idx, dev, port) {
    if (!port) return { up: false, reason: 'NO_PORT' };
    if (port.shutdown) return { up: false, reason: 'ADMIN_DOWN' };
    const peer = idx.peerOf(dev, port);
    if (!peer) return { up: false, reason: 'NO_CABLE' };
    if (peer.port.shutdown) return { up: false, reason: 'PEER_ADMIN_DOWN', peer };
    return { up: true, peer };
  }

  function portCarriesVlan(port, vid) {
    if (!port || port.shutdown) return false;
    if (port.mode === 'routed') return false;
    if (port.mode === 'trunk' || port.mode === 'hybrid') {
      if (port.allowedVlans === 'all' || port.allowedVlans == null) return true;
      return Array.isArray(port.allowedVlans) && port.allowedVlans.includes(vid);
    }
    return (port.vlan == null ? 1 : port.vlan) === vid; // access
  }

  function vlanExists(dev, vid) {
    if (vid === 1) return true;
    return Array.isArray(dev.vlans) && dev.vlans.includes(vid);
  }

  /** Vlanif 是否 up：没 shutdown，VLAN 已创建，且至少一个承载该 VLAN 的端口 up */
  function vlanifUp(idx, dev, vi) {
    if (!vi || vi.enabled === false || vi.shutdown) return false;
    if (!vlanExists(dev, vi.vlanId)) return false;
    return dev.ports.some((p) => p.mode !== 'routed' && portCarriesVlan(p, vi.vlanId) && linkState(idx, dev, p).up);
  }

  /**
   * 列出设备的三层接口：
   * { name, kind:'port'|'vlanif', port?, vlanId?, ip, prefix, up, gateway? }
   * 主机（PC/Server）的业务口 kind='port'，并带 gateway。
   */
  function l3Interfaces(idx, dev) {
    const out = [];
    (dev.ports || []).forEach((p) => {
      if (!isValidIp(p.ip)) return;
      const routedLike = isHost(dev) || p.mode === 'routed' || dev.type !== 'switch';
      if (!routedLike) return;
      out.push({ name: p.name, kind: 'port', port: p, ip: p.ip, prefix: toPrefix(p.mask), up: linkState(idx, dev, p).up, gateway: p.gateway || null });
    });
    (dev.vlanifs || []).forEach((vi) => {
      if (!vi || !isValidIp(vi.ip)) return;
      out.push({ name: vlanifName(vi.vlanId), kind: 'vlanif', vlanif: vi, vlanId: vi.vlanId, ip: vi.ip, prefix: toPrefix(vi.mask), up: vlanifUp(idx, dev, vi) });
    });
    (dev.subifs || []).forEach((s) => {
      if (!s || !isValidIp(s.ip)) return;
      const parent = dev.ports.find((p) => p.id === s.parentPortId);
      out.push({ name: (parent ? parent.name : '?') + '.' + s.num, kind: 'subif', port: parent, vlanId: s.vid, ip: s.ip, prefix: toPrefix(s.mask), up: s.enabled !== false && !!parent && linkState(idx, dev, parent).up });
    });
    return out;
  }

  /** 全网谁持有这个 IP（第一个） */
  function ownerOfIp(idx, ip) {
    for (const d of idx.devices) {
      for (const itf of l3Interfaces(idx, d)) if (itf.ip === ip) return { device: d, iface: itf };
    }
    return null;
  }

  /** 统一的结果包：模块对外都不抛异常 */
  function safe(fn) {
    return function () {
      try { return fn.apply(this, arguments); }
      catch (e) {
        if (e instanceof DiagError) return { ok: false, error: { code: e.code, message: e.message, detail: e.detail } };
        return { ok: false, error: { code: 'INTERNAL', message: String(e && e.message || e) } };
      }
    };
  }

  return {
    DiagError, isValidIp, ipToInt, intToIp, toPrefix, prefixToMaskInt, networkOf, sameSubnet, wildcardToPrefix,
    isHost, isSwitch, indexTopology, linkState, portCarriesVlan, vlanExists, vlanifUp, l3Interfaces, ownerOfIp,
    vlanifName, safe
  };
});
