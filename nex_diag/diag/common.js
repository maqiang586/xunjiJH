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
    if ((typeof ipA === 'string' && ipA.indexOf(':') >= 0) || (typeof ipB === 'string' && ipB.indexOf(':') >= 0)) return sameSubnet6(ipA, pfx, ipB);
    const a = networkOf(ipA, pfx), b = networkOf(ipB, pfx);
    return a != null && b != null && a === b;
  }

  /* ---------------- IPv6 工具（第三批；与引擎 10_ipv6 一致：支持 :: 压缩与 ::ffff:a.b.c.d） ---------------- */
  const HAS_BIGINT = typeof BigInt === 'function';
  function v6ToBig(input) {
    if (!HAS_BIGINT || typeof input !== 'string') return null;
    let t = input.trim().toLowerCase();
    const pct = t.indexOf('/'); if (pct >= 0) t = t.slice(0, pct);
    if (!t || !/^[0-9a-f:.]+$/.test(t) || t.indexOf(':') < 0) return null;
    if (t.indexOf('.') >= 0) {
      const i = t.lastIndexOf(':');
      const q = t.slice(i + 1).split('.').map((x) => (/^\d{1,3}$/.test(x) ? +x : NaN));
      if (q.length !== 4 || q.some((x) => isNaN(x) || x > 255)) return null;
      t = t.slice(0, i + 1) + ((q[0] << 8) | q[1]).toString(16) + ':' + ((q[2] << 8) | q[3]).toString(16);
    }
    const dbl = t.indexOf('::');
    let head, tail = [];
    if (dbl >= 0) {
      if (t.indexOf('::', dbl + 1) >= 0) return null;
      head = t.slice(0, dbl) ? t.slice(0, dbl).split(':') : [];
      tail = t.slice(dbl + 2) ? t.slice(dbl + 2).split(':') : [];
    } else head = t.split(':');
    const groups = head.concat(tail);
    if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
    if (dbl >= 0 ? groups.length > 7 : groups.length !== 8) return null;
    const full = dbl >= 0 ? head.concat(Array(8 - groups.length).fill('0'), tail) : head;
    return full.reduce((acc, g) => (acc << BigInt(16)) | BigInt(parseInt(g, 16)), BigInt(0));
  }
  function bigToV6(n) {
    const parts = [];
    for (let i = 7; i >= 0; i--) parts.push(((n >> BigInt(i * 16)) & BigInt(0xffff)).toString(16));
    let best = -1, bestLen = 0, cur = -1, curLen = 0;
    parts.forEach((x, i) => { if (x === '0') { if (cur < 0) cur = i; curLen++; if (curLen > bestLen) { best = cur; bestLen = curLen; } } else { cur = -1; curLen = 0; } });
    return bestLen > 1 ? parts.slice(0, best).join(':') + '::' + parts.slice(best + bestLen).join(':') : parts.join(':');
  }
  function isValidIp6(s) { return v6ToBig(s) != null; }
  function normIp6(s) { const n = v6ToBig(s); return n == null ? null : bigToV6(n); }
  function toPrefix6(p) { if (p == null || p === '') return null; const n = Number(p); return Number.isInteger(n) && n >= 0 && n <= 128 ? n : null; }
  function sameSubnet6(a, prefix, b) {
    const na = v6ToBig(a), nb = v6ToBig(b);
    const p = toPrefix6(prefix);
    if (na == null || nb == null || p == null) return false;
    if (p === 0) return true;
    const sh = BigInt(128 - p);
    return (na >> sh) === (nb >> sh);
  }
  function isValidAddr(s) { return isValidIp(s) || isValidIp6(s); }
  function familyOf(s) { return isValidIp(s) ? 'v4' : isValidIp6(s) ? 'v6' : null; }
  function normAddr(s) { return isValidIp(s) ? s : normIp6(s); }

  /* 当前地址族：trace 期间设为 'v6' 时，l3Interfaces / ownerOfIp 按 IPv6 取接口；其余时间都是 'v4' */
  let FAMILY = 'v4';
  function withFamily(fam, fn) {
    const prev = FAMILY; FAMILY = fam === 'v6' ? 'v6' : 'v4';
    try { return fn(); } finally { FAMILY = prev; }
  }
  function currentFamily() { return FAMILY; }
  /** 反掩码转前缀长度：0.0.0.255 → 24；不连续返回 null */
  function wildcardToPrefix(w) {
    const v = ipToInt(w);
    if (v == null) return null;
    return toPrefix(intToIp((~v) >>> 0));
  }

  /** 私网地址（与引擎 01_util.isPrivateIp 一致：10/8、172.16/12、192.168/16、127/8、169.254/16） */
  function isPrivateIp(ip) {
    if (!isValidIp(ip)) return false;
    return [['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['127.0.0.0', 8], ['169.254.0.0', 16]]
      .some(([b, l]) => sameSubnet(b, l, ip));
  }

  /* ---------------- 拓扑索引 ---------------- */
  const HOST_TYPES = ['pc', 'server', 'ap']; // 第五批：无线 AP（新可选设备类型）按终端处理：有 IP + 网关，不转发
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
        if (isValidIp6(ref)) { const o = withFamily('v6', () => ownerOfIp(idx, normIp6(ref))); if (o) return o.device; }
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
    const fault = cableFault(peer.cable);
    if (fault) return { up: false, reason: 'LINK_FAULT', peer, fault };
    const agg = aggState(idx, dev, port, peer);
    if (agg && !agg.up) return { up: false, reason: 'LACP_DOWN', peer, agg };
    if (port.trunkId != null) {
      // 第四批：聚合口活动成员数低于下限（least active-linknumber）时，整组成员一起 down
      const b = aggBundle(idx, dev, port.trunkId), pb = peer.port.trunkId != null ? aggBundle(idx, peer.device, peer.port.trunkId) : null;
      const low = [b, pb].find((x) => x && x.least != null && x.active < x.least);
      if (low) return { up: false, reason: 'AGG_BELOW_MIN', peer, bundle: low };
    }
    return { up: true, peer };
  }

  /* ---------------- 第四批：链路物理故障 ----------------
   * 拓扑新增可选字段 cable.fault（true 或 'down'|'flapping'|'cut'|'crc' 等字符串）或 cable.down=true：
   * 线缆两端都没 shutdown，但物理链路断了（光模块、线缆、对端掉电…）。引擎没有这个字段，UI 可用来演示「拔线 / 链路故障」。 */
  function cableFault(cable) {
    if (!cable) return null;
    if (cable.down === true) return 'down';
    const f = cable.fault;
    if (f === true) return 'down';
    if (typeof f === 'string' && f && f !== 'none' && f !== 'ok' && f !== 'up') return f;
    return null;
  }
  const FAULT_TEXT = { down: '链路物理中断', cut: '线缆断开', flapping: '链路频繁震荡', crc: '大量 CRC 错包', 'optic-down': '光模块无光', 'peer-power-off': '对端掉电' };
  function faultText(f) { return FAULT_TEXT[f] || ('链路故障（' + f + '）'); }

  /** 成员口自身能不能转发（不含「活动成员下限」，避免递归） */
  function memberRaw(idx, dev, p) {
    if (!p || p.shutdown) return { up: false, reason: 'ADMIN_DOWN' };
    const peer = idx.peerOf(dev, p);
    if (!peer) return { up: false, reason: 'NO_CABLE' };
    if (peer.port.shutdown) return { up: false, reason: 'PEER_ADMIN_DOWN', peer };
    const fault = cableFault(peer.cable);
    if (fault) return { up: false, reason: 'LINK_FAULT', fault, peer };
    const ag = aggState(idx, dev, p, peer);
    if (ag && !ag.up) return { up: false, reason: 'LACP_DOWN', agg: ag, peer };
    return { up: true, peer };
  }
  /** 聚合口下限：dev.trunkLeast[trunkId]，或 xcfg 接口段 Eth-Trunk<N> 里的 least active-linknumber N */
  function trunkLeast(dev, tid) {
    const t = dev && dev.trunkLeast;
    if (t && typeof t === 'object' && t[tid] != null && isFinite(+t[tid]) && +t[tid] > 0) return +t[tid];
    const ifc = dev && dev.xcfg && dev.xcfg.ifc;
    const lines = ifc && (ifc['Eth-Trunk' + tid] || ifc['Eth-Trunk ' + tid] || ifc['Port-channel' + tid]);
    if (Array.isArray(lines)) for (const e of lines) { const m = /least active-linknumber (\d+)|port-channel min-links (\d+)/i.exec(String((e && (e.t || e.k)) || '')); if (m) return +(m[1] || m[2]); }
    return null;
  }
  /** 一个聚合组的成员状态：{ trunkId, members:[{ portId, name, up, reason, detail }], active, total, least } */
  function aggBundle(idx, dev, tid) {
    if (!idx._agg) idx._agg = new Map();
    const key = dev.id + '\u0000' + tid;
    if (idx._agg.has(key)) return idx._agg.get(key);
    const members = (dev.ports || []).filter((p) => p && p.trunkId != null && String(p.trunkId) === String(tid)).map((p) => {
      const r = memberRaw(idx, dev, p);
      return { portId: p.id, name: p.name, up: r.up, reason: r.up ? null : r.reason, fault: r.fault || null, lacp: r.agg || null };
    });
    const b = { deviceId: dev.id, hostname: dev.hostname || dev.id, trunkId: tid, members, total: members.length, active: members.filter((m) => m.up).length, least: trunkLeast(dev, tid) };
    idx._agg.set(key, b);
    return b;
  }

  /** 风暴抑制配置：port.stormControl，或接口下 storm-control / storm-suppression / broadcast-suppression 行（第四批写在 packetanim，第六批移到这里） */
  function stormControlOf(dev, p) {
    if (!p) return null;
    const sc = p.stormControl;
    const out = {};
    if (sc === true) out.broadcast = true;
    else if (sc && typeof sc === 'object') ['broadcast', 'multicast', 'unicast'].forEach((k) => { if (sc[k] != null && sc[k] !== false) out[k] = sc[k]; });
    const ifc = dev.xcfg && dev.xcfg.ifc && dev.xcfg.ifc[p.name];
    if (Array.isArray(ifc)) ifc.forEach((e) => { const m = /(?:storm-control|storm-suppression|broadcast-suppression|multicast-suppression)\s*(broadcast|multicast|unicast)?\s*(?:(?:min-rate|max-rate|cir|pps|level)?\s*(\d+))?/i.exec(String((e && (e.t || e.k)) || '')); if (m) out[(m[1] || (/multicast/i.test(String(e.t || e.k)) ? 'multicast' : 'broadcast')).toLowerCase()] = m[2] ? +m[2] : true; });
    return Object.keys(out).length ? out : null;
  }

  /* ---------------- 第五批：接口配置行 / VRF ---------------- */
  /** 某接口下的扩展配置行（dev.xcfg.ifc[接口名]，或思科 dev.cisco.x.ifc[接口名]） */
  function ifcLines(dev, name) {
    const out = [];
    [dev && dev.xcfg && dev.xcfg.ifc, dev && dev.cisco && dev.cisco.x && dev.cisco.x.ifc].forEach((m) => {
      const l = m && typeof m === 'object' ? m[name] : null;
      if (Array.isArray(l)) l.forEach((e) => { const t = e && typeof e === 'object' ? (typeof e.t === 'string' && e.t ? e.t : e.k) : e; if (typeof t === 'string') out.push(t.trim()); });
    });
    return out;
  }
  /** 接口所属 VRF（vpn-instance）：obj.vrf / obj.vpnInstance，或接口下 ip binding vpn-instance X；全局表为 null */
  function ifVrf(dev, name, obj) {
    const v = obj && (obj.vrf != null ? obj.vrf : obj.vpnInstance);
    if (v != null && v !== '') return String(v);
    for (const l of ifcLines(dev, name)) { const m = /^(?:ip binding vpn-instance|ip vrf forwarding|vrf forwarding) (\S+)/i.exec(l); if (m) return m[1]; }
    return null;
  }
  function routeVrf(r) { const v = r && (r.vrf != null ? r.vrf : r.vpnInstance); return v != null && v !== '' ? String(v) : null; }
  /** 设备上定义过的 vpn-instance 名（结构化 dev.vrfs，或 xcfg 里 ip vpn-instance X） */
  function vrfDefined(dev) {
    const out = new Set();
    if (Array.isArray(dev && dev.vrfs)) dev.vrfs.forEach((v) => { if (v != null) out.add(String(v && typeof v === 'object' ? v.name : v)); });
    cfgLines(dev).forEach((l) => { const m = /^(?:ip vpn-instance|ip vrf|vrf definition) (\S+)/i.exec(l); if (m) out.add(m[1]); });
    return out;
  }

  /* ---------------- 第四批：配置文本（引擎扩展命令写在 dev.xcfg / dev.cisco.x 里） ---------------- */
  function cfgLines(dev) {
    const out = [];
    const take = (list) => { if (Array.isArray(list)) list.forEach((e) => { if (e && typeof e === 'object') { if (typeof e.t === 'string' && e.t) out.push(e.t.trim()); else if (typeof e.k === 'string') out.push(e.k.trim()); } else if (typeof e === 'string') out.push(e.trim()); }); };
    if (dev && dev.xcfg && typeof dev.xcfg === 'object') {
      take(dev.xcfg.g);
      const blk = dev.xcfg.blk;
      if (blk && typeof blk === 'object') Object.keys(blk).forEach((k) => { const b = blk[k]; if (b && typeof b.head === 'string') out.push(b.head.trim()); if (b) take(b.sub); });
    }
    if (dev && dev.cisco && dev.cisco.x && typeof dev.cisco.x === 'object') take(dev.cisco.x.g);
    if (dev && Array.isArray(dev.configLines)) take(dev.configLines);
    return out;
  }

  /* ---------------- 第四批：BFD 会话 ----------------
   * 来源：dev.bfd = [{ name, peerIp, ifaceName?, localDisc?, remoteDisc?, commit? }]（新增可选字段），
   *      或引擎扩展命令写下的 xcfg 块「bfd <名> bind peer-ip <IP> [interface X]」+ discriminator local/remote + commit。
   * 全局 bfd 开关：dev.bfdEnabled === true，或配置里有单独一行 bfd。 */
  function bfdSessions(dev) {
    const out = [];
    if (Array.isArray(dev && dev.bfd)) dev.bfd.forEach((b) => { if (b && b.name != null) out.push({ name: String(b.name), peerIp: b.peerIp, ifaceName: b.ifaceName || null, localDisc: b.localDisc == null ? null : +b.localDisc, remoteDisc: b.remoteDisc == null ? null : +b.remoteDisc, commit: b.commit !== false }); });
    const blk = dev && dev.xcfg && dev.xcfg.blk;
    if (blk && typeof blk === 'object') Object.keys(blk).forEach((k) => {
      const b = blk[k]; if (!b || typeof b.head !== 'string') return;
      const m = /^bfd (\S+) bind peer-ip (\S+)(?: (?:interface|source-ip) (\S+))?/i.exec(b.head.trim());
      if (!m || out.some((x) => x.name === m[1])) return;
      const sub = (Array.isArray(b.sub) ? b.sub : []).map((e) => String((e && (e.t || e.k)) || '').trim());
      const disc = (w) => { const l = sub.find((x) => new RegExp('^discriminator ' + w + ' (\\d+)', 'i').test(x)); return l ? +/(\d+)$/.exec(l)[1] : null; };
      out.push({ name: m[1], peerIp: m[2], ifaceName: m[3] && !isValidIp(m[3]) ? m[3] : null, localDisc: disc('local'), remoteDisc: disc('remote'), commit: sub.some((x) => /^commit$/i.test(x)) });
    });
    return out;
  }
  function bfdEnabled(dev) {
    if (dev && dev.bfdEnabled === true) return true;
    if (dev && dev.bfdEnabled === false) return false;
    if (Array.isArray(dev && dev.bfd) && dev.bfd.length) return true; // 结构化写法视为已开
    return cfgLines(dev).some((l) => /^bfd$/i.test(l));
  }

  /* ---------------- 链路聚合 LACP（第三批；与 cisco_plus.js NEX_AGG.memberUp 一致） ---------------- */
  function aggRole(p) {
    if (p.lacpRole) return p.lacpRole === 'manual' ? 'on' : String(p.lacpRole).toLowerCase();
    return p.trunkMode === 'manual' ? 'on' : 'active';
  }
  /** 聚合成员口的协商结果：不是成员返回 null；否则 { up, local, peer, reason } */
  function aggState(idx, dev, port, peerHint) {
    if (!port || port.trunkId == null) return null;
    const pr = peerHint || idx.peerOf(dev, port);
    if (!pr || !pr.port) return { up: true, local: aggRole(port), peer: null };
    const a = aggRole(port), b = pr.port.trunkId == null ? 'none' : aggRole(pr.port);
    let up;
    if (a === 'on') up = b === 'on' || b === 'none';
    else if (b === 'none') up = false;
    else if (a === 'active') up = b === 'active' || b === 'passive';
    else if (a === 'passive') up = b === 'active';
    else if (a === 'desirable') up = b === 'desirable' || b === 'auto';
    else if (a === 'auto') up = b === 'desirable';
    else up = true;
    let reason = null;
    if (!up) {
      if (b === 'none') reason = '对端端口没有加入聚合组，LACP/PAgP 协商不起来';
      else if ((a === 'on') !== (b === 'on')) reason = '一端手工聚合（manual/on）、一端动态协商，模式配不上';
      else if (a === 'passive' && b === 'passive') reason = '两端都是 LACP passive，没有一端主动发起协商';
      else if (a === 'auto' && b === 'auto') reason = '两端都是 PAgP auto，没有一端主动发起协商';
      else reason = `两端聚合模式不兼容（${a} / ${b}）`;
    }
    return { up, local: a, peer: b, reason };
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
  /** 第六批：LoopBack 等虚拟接口（引擎 vrp_plus 建的 virtual:true / cableId 'loopback'）——不需要线缆，没 shutdown 就 up */
  function isVirtualPort(p) { return !!p && (p.virtual === true || p.cableId === 'loopback' || /^loop ?back\d/i.test(String(p.name || ''))); }
  function l3Interfaces(idx, dev, fam) {
    if ((fam || FAMILY) === 'v6') return l3Interfaces6(idx, dev);
    const out = [];
    (dev.ports || []).forEach((p) => {
      if (!isValidIp(p.ip)) return;
      const routedLike = isHost(dev) || p.mode === 'routed' || dev.type !== 'switch';
      if (!routedLike) return;
      out.push({ name: p.name, kind: 'port', port: p, ip: p.ip, prefix: toPrefix(p.mask), up: isVirtualPort(p) ? !p.shutdown : linkState(idx, dev, p).up, gateway: p.gateway || null, virtual: isVirtualPort(p) || undefined });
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
    out.forEach((i) => { i.vrf = ifVrf(dev, i.name, i.kind === 'vlanif' ? i.vlanif : i.kind === 'subif' ? null : i.port); });
    // VRRP：本设备是 Master 的虚拟地址，作为一个附加接口（Backup 不列，所以只有 Master 应答 ARP / 收报文）
    (Array.isArray(dev.vrrp) ? dev.vrrp : []).forEach((g) => {
      if (!g || !isValidIp(g.virtualIp)) return;
      const m = vrrpMaster(idx, g);
      if (!m || m.dev !== dev || m.g !== g) return;
      const b = m.iface;
      out.push(Object.assign({}, b, { name: `${b.name}(VRRP ${g.vrid})`, ip: g.virtualIp, vrrp: { vrid: g.vrid, role: 'master', priority: m.priority } }));
    });
    return out;
  }

  /* ---------------- VRRP（第三批；与引擎 05_vrrp 一致：优先级高者 Master，同优先级接口 IP 大者胜） ---------------- */
  /** VRRP 组绑定的真实三层接口（不含虚拟地址），拿不到返回 null */
  function vrrpBase(idx, dev, g) {
    if (g.vlanifId != null) {
      const vi = (dev.vlanifs || []).find((x) => x && (x.id === g.vlanifId || x.vlanId === g.vlanifId || 'vif-' + dev.id + '-' + x.vlanId === g.vlanifId));
      if (!vi || vi.enabled === false || !isValidIp(vi.ip)) return null;
      return { name: vlanifName(vi.vlanId), kind: 'vlanif', vlanif: vi, vlanId: vi.vlanId, ip: vi.ip, prefix: toPrefix(vi.mask), up: vlanifUp(idx, dev, vi) };
    }
    const p = (dev.ports || []).find((x) => x && x.id === g.portId);
    if (!p || !isValidIp(p.ip) || toPrefix(p.mask) == null) return null;
    return { name: p.name, kind: 'port', port: p, ip: p.ip, prefix: toPrefix(p.mask), up: linkState(idx, dev, p).up };
  }
  /** 参选同一组（同 vrid + 同虚拟地址 + 接口 up + 接口与虚拟地址同网段）的成员，按选举顺序排好 */
  function vrrpMembers(idx, g) {
    const out = [];
    for (const d of idx.devices) {
      for (const x of (Array.isArray(d.vrrp) ? d.vrrp : [])) {
        if (!x || x.vrid !== g.vrid || x.virtualIp !== g.virtualIp) continue;
        const b = vrrpBase(idx, d, x);
        if (!b || !b.up || b.prefix == null || !sameSubnet(b.ip, b.prefix, x.virtualIp)) continue;
        out.push({ dev: d, g: x, iface: b, priority: x.priority == null ? 100 : +x.priority });
      }
    }
    out.sort((a, b) => (b.priority - a.priority) || (ipToInt(b.iface.ip) - ipToInt(a.iface.ip)));
    return out;
  }
  function vrrpMaster(idx, g) {
    const key = g.vrid + '|' + g.virtualIp;
    if (!idx._vrrp) idx._vrrp = new Map();
    if (!idx._vrrp.has(key)) idx._vrrp.set(key, vrrpMembers(idx, g)[0] || null);
    return idx._vrrp.get(key);
  }

  /* ---------------- STP 阻塞计算（第三批） ----------------
   * 每个 VLAN 单独算一棵树（相当于 PVST；引擎 13_stp 也是逐 VLAN 算，只用于显示）。
   * 根桥：(优先级, MAC) 最小；MAC 取 dev._mac / dev.mac，没有就用设备 id（假设 D2）。
   * 路径代价按跳数（每段 1），根端口 = 到根跳数最少、上游桥 ID 小、上游端口名小、本端口名小；
   * 每段链路上离根近（跳数小，同跳数桥 ID 小）的一端为指定端口，另一端不是根端口就是替代端口（阻塞）。
   * 同一 Eth-Trunk 的成员链路算一条逻辑链路，角色一致。关闭 STP 的交换机不参与，端口一律转发。 */
  function bridgeKey(d) {
    const pr = d.stp && d.stp.priority != null && isFinite(+d.stp.priority) ? +d.stp.priority : 32768;
    return String(pr).padStart(6, '0') + '.' + String(d._mac || d.mac || d.id);
  }
  function stpOn(d) { return isSwitch(d) && !(d.stp && (d.stp.disabled || d.stp.enabled === false)); }
  function stpState(idx, vid) {
    if (!idx._stp) idx._stp = new Map();
    if (idx._stp.has(vid)) return idx._stp.get(vid);
    const roles = new Map(); // devId\0portId → 'root'|'designated'|'alternate'
    const edges = []; // 逻辑链路 { a, pas:[port], b, pbs:[port] }
    const seenBundle = new Map();
    idx.cables.forEach((c) => {
      const a = idx.getDevice(c.aDeviceId), b = idx.getDevice(c.bDeviceId);
      if (!a || !b || !isSwitch(a) || !isSwitch(b)) return;
      const pa = idx.getPort(a, c.aPortId), pb = idx.getPort(b, c.bPortId);
      if (!pa || !pb || pa.mode === 'routed' || pb.mode === 'routed') return;
      if (!portCarriesVlan(pa, vid) || !portCarriesVlan(pb, vid) || !vlanExists(a, vid) || !vlanExists(b, vid)) return;
      if (!linkState(idx, a, pa).up) return;
      if (pa.trunkId != null && pb.trunkId != null) {
        const k = a.id + ':' + pa.trunkId + '|' + b.id + ':' + pb.trunkId;
        const k2 = b.id + ':' + pb.trunkId + '|' + a.id + ':' + pa.trunkId;
        const e = seenBundle.get(k) || seenBundle.get(k2);
        if (e) { if (e.a === a) { e.pas.push(pa); e.pbs.push(pb); } else { e.pas.push(pb); e.pbs.push(pa); } return; }
        const ne = { a, pas: [pa], b, pbs: [pb] }; seenBundle.set(k, ne); edges.push(ne); return;
      }
      edges.push({ a, pas: [pa], b, pbs: [pb] });
    });
    // 关闭 STP 的交换机不发 BPDU，但会把 BPDU 当普通组播转发（假设 D4）：把相连的关闭交换机收成一个「共享网段」，
    // 挂在上面的开 STP 的交换机端口彼此能看到 BPDU，所以环路仍会被它们阻塞。
    const off = new Map(); // 关闭 STP 的交换机 → 所在共享网段编号
    const offAdj = new Map();
    edges.forEach((e) => {
      if (!stpOn(e.a) && !stpOn(e.b)) {
        (offAdj.get(e.a.id) || offAdj.set(e.a.id, []).get(e.a.id)).push(e.b.id);
        (offAdj.get(e.b.id) || offAdj.set(e.b.id, []).get(e.b.id)).push(e.a.id);
      }
    });
    let segNo = 0;
    edges.forEach((e) => [e.a, e.b].forEach((d) => {
      if (stpOn(d) || off.has(d.id)) return;
      const q = [d.id]; off.set(d.id, segNo);
      while (q.length) { const x = q.shift(); (offAdj.get(x) || []).forEach((y) => { if (!off.has(y)) { off.set(y, segNo); q.push(y); } }); }
      segNo++;
    }));
    // 网段：{ ends:[{ dev, ports }] }。点到点链路两端；共享网段为挂在同一组关闭交换机上的所有开启端口
    const segs = [];
    const hub = new Map();
    edges.forEach((e) => {
      const ao = stpOn(e.a), bo = stpOn(e.b);
      if (ao && bo) segs.push({ ends: [{ dev: e.a, ports: e.pas }, { dev: e.b, ports: e.pbs }] });
      else if (ao || bo) {
        const [d, ps, o] = ao ? [e.a, e.pas, e.b] : [e.b, e.pbs, e.a];
        const k = off.get(o.id);
        if (!hub.has(k)) { const sg = { ends: [], hub: true }; hub.set(k, sg); segs.push(sg); }
        hub.get(k).ends.push({ dev: d, ports: ps });
      }
    });
    const nodes = new Map();
    // 参与该 VLAN 的交换机：有承载该 VLAN 且 up 的端口（单台交换机也自成根桥，与引擎一致）
    idx.devices.forEach((d) => {
      if (!stpOn(d) || !vlanExists(d, vid)) return;
      if (d.ports.some((p) => p.mode !== 'routed' && portCarriesVlan(p, vid) && linkState(idx, d, p).up)) nodes.set(d.id, d);
    });
    segs.forEach((sg) => sg.ends.forEach((x) => nodes.set(x.dev.id, x.dev)));
    const result = { vlan: vid, roots: [], roles, blocked: [], storm: false };
    const dist = new Map(), rootOf = new Map();
    const adj = new Map(); // devId → [{ sg, me }]
    segs.forEach((sg) => sg.ends.forEach((x) => (adj.get(x.dev.id) || adj.set(x.dev.id, []).get(x.dev.id)).push({ sg, me: x })));
    const pn = (ps) => ps.map((p) => String(p.name)).sort()[0];
    const better = (x, y) => (dist.get(x.dev.id) - dist.get(y.dev.id)) || (bridgeKey(x.dev) < bridgeKey(y.dev) ? -1 : bridgeKey(x.dev) > bridgeKey(y.dev) ? 1 : 0) || pn(x.ports).localeCompare(pn(y.ports));
    [...nodes.values()].sort((x, y) => (bridgeKey(x) < bridgeKey(y) ? -1 : 1)).forEach((r) => {
      if (dist.has(r.id)) return;
      result.roots.push({ deviceId: r.id, hostname: r.hostname || r.id, bridgeId: bridgeKey(r) });
      dist.set(r.id, 0); rootOf.set(r.id, r.id);
      const q = [r.id];
      while (q.length) {
        const cur = q.shift();
        for (const { sg } of adj.get(cur) || []) for (const x of sg.ends) if (!dist.has(x.dev.id)) { dist.set(x.dev.id, dist.get(cur) + 1); rootOf.set(x.dev.id, r.id); q.push(x.dev.id); }
      }
    });
    // 根端口：经哪个网段离根最近（同距离比该网段指定桥的桥 ID、端口名，再比本端口名）
    const desigOf = (sg) => sg.ends.slice().sort(better)[0];
    const rootPort = new Map(); // devId → end（me）
    nodes.forEach((d) => {
      if (rootOf.get(d.id) === d.id) return;
      const cands = (adj.get(d.id) || []).map(({ sg, me }) => ({ me, up: desigOf(sg) })).filter((c) => c.up.dev !== d && dist.get(c.up.dev.id) === dist.get(d.id) - 1);
      cands.sort((x, y) => better(x.up, y.up) || pn(x.me.ports).localeCompare(pn(y.me.ports)));
      if (cands[0]) rootPort.set(d.id, cands[0].me);
    });
    const setRole = (d, ps, role) => ps.forEach((p) => roles.set(d.id + '\u0000' + p.id, role));
    segs.forEach((sg) => {
      const D = desigOf(sg);
      sg.ends.forEach((x) => {
        if (x === D) setRole(x.dev, x.ports, 'designated');
        else if (rootPort.get(x.dev.id) === x) setRole(x.dev, x.ports, 'root');
        else { setRole(x.dev, x.ports, 'alternate'); result.blocked.push({ deviceId: x.dev.id, hostname: x.dev.hostname || x.dev.id, ports: x.ports.map((p) => p.name) }); }
      });
    });
    // 风暴：去掉阻塞口后仍有环（关闭 STP 的交换机参与成环时）
    const parent = new Map();
    const find = (x) => { if (!parent.has(x)) parent.set(x, x); while (parent.get(x) !== x) x = parent.get(x); return x; };
    edges.forEach((e) => {
      if (e.pas.some((p) => roles.get(e.a.id + '\u0000' + p.id) === 'alternate') || e.pbs.some((p) => roles.get(e.b.id + '\u0000' + p.id) === 'alternate')) return;
      const ra = find(e.a.id), rb = find(e.b.id);
      if (ra === rb) result.storm = true; else parent.set(ra, rb);
    });
    idx._stp.set(vid, result);
    return result;
  }
  function stpBlocked(idx, dev, port, vid) {
    if (!isSwitch(dev) || !port || port.mode === 'routed' || vid == null) return false;
    return stpState(idx, vid).roles.get(dev.id + '\u0000' + port.id) === 'alternate';
  }

  /** IPv6 三层接口（与引擎 l3Interfaces6 一致：非主机要先全局 ipv6 才有；地址已规范化） */
  function l3Interfaces6(idx, dev) {
    const out = [];
    const v6 = (o) => (o && o.ipv6 && typeof o.ipv6 === 'object' && isValidIp6(o.ipv6.addr) ? o.ipv6 : null);
    if (isHost(dev)) {
      (dev.ports || []).forEach((p) => {
        const a = v6(p); if (!a) return;
        out.push({ name: p.name, kind: 'port', port: p, ip: normIp6(a.addr), prefix: toPrefix6(a.prefix), up: linkState(idx, dev, p).up, gateway: isValidIp6(a.gw) ? normIp6(a.gw) : null });
      });
      return out;
    }
    if (!dev.ipv6Enabled) return out;
    (dev.vlanifs || []).forEach((vi) => {
      const a = v6(vi); if (!a) return;
      out.push({ name: vlanifName(vi.vlanId), kind: 'vlanif', vlanif: vi, vlanId: vi.vlanId, ip: normIp6(a.addr), prefix: toPrefix6(a.prefix), up: vlanifUp(idx, dev, vi) });
    });
    (dev.ports || []).forEach((p) => {
      const a = v6(p); if (!a || p.mode !== 'routed') return;
      out.push({ name: p.name, kind: 'port', port: p, ip: normIp6(a.addr), prefix: toPrefix6(a.prefix), up: linkState(idx, dev, p).up });
    });
    (dev.subifs || []).forEach((sb) => {
      const a = v6(sb); if (!a) return;
      const parent = (dev.ports || []).find((p) => p.id === sb.parentPortId);
      if (!parent) return;
      out.push({ name: parent.name + '.' + sb.num, kind: 'subif', port: parent, vlanId: sb.vid, ip: normIp6(a.addr), prefix: toPrefix6(a.prefix), up: sb.enabled !== false && linkState(idx, dev, parent).up });
    });
    return out;
  }

  /** 全网谁持有这个 IP（第一个） */
  function ownerOfIp(idx, ip) {
    for (const d of idx.devices) {
      for (const itf of l3Interfaces(idx, d)) if (itf.ip === ip) return { device: d, iface: itf };
    }
    // NAT Server 的公网地址：由配置它的接口代为应答（与引擎 ownsIpInDomain 一致）
    if (FAMILY === 'v6') return null;
    for (const d of idx.devices) {
      for (const p of d.ports || []) {
        if (!Array.isArray(p.natServers) || !p.natServers.some((ns) => ns && ns.globalIp === ip)) continue;
        return { device: d, iface: { name: p.name, kind: 'port', port: p, ip, prefix: toPrefix(p.mask), up: linkState(idx, d, p).up, natGlobal: true } };
      }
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
    isPrivateIp, isValidIp6, normIp6, toPrefix6, sameSubnet6, isValidAddr, familyOf, normAddr, withFamily, currentFamily,
    isVirtualPort, stormControlOf, ifcLines, ifVrf, routeVrf, vrfDefined, aggState, aggRole, aggBundle, trunkLeast, cableFault, faultText, cfgLines, bfdSessions, bfdEnabled, stpState, stpBlocked, bridgeKey, vrrpMembers, vrrpMaster, vrrpBase, l3Interfaces6,
    isHost, isSwitch, indexTopology, linkState, portCarriesVlan, vlanExists, vlanifUp, l3Interfaces, ownerOfIp,
    vlanifName, safe
  };
});
