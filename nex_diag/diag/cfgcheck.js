/* NEX_DIAG · cfgcheck（配置体检）
 * check(topo, opts) —— 静态扫描全网配置，按严重度给出问题清单与评分。
 * 覆盖：弱口令、接口未描述、配置未保存、地址冲突、VLAN 冲突（另有：同设备网段重叠、网络/广播地址、VLAN 名不一致）。
 * 只读，不依赖 UI；任何输入都不抛异常。
 */
(function (root, factory) {
  const C = typeof require === 'function' ? require('./common') : root.NEX_DIAG.common;
  const mod = factory(C);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.NEX_DIAG = root.NEX_DIAG || {}; root.NEX_DIAG.cfgcheck = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const CODES = {
    WEAK_PASSWORD: 'WEAK_PASSWORD',
    IF_NO_DESC: 'IF_NO_DESC',
    CONFIG_UNSAVED: 'CONFIG_UNSAVED',
    IP_CONFLICT: 'IP_CONFLICT',
    SUBNET_OVERLAP: 'SUBNET_OVERLAP',
    IP_RESERVED: 'IP_RESERVED',
    VLAN_UNDEFINED: 'VLAN_UNDEFINED',
    VLAN_LINK_MISMATCH: 'VLAN_LINK_MISMATCH',
    VLAN_NAME_CONFLICT: 'VLAN_NAME_CONFLICT'
  };
  // 五大类（任务要求的分组）
  const CATEGORY = {
    WEAK_PASSWORD: '弱口令', IF_NO_DESC: '接口未描述', CONFIG_UNSAVED: '配置未保存',
    IP_CONFLICT: '地址冲突', SUBNET_OVERLAP: '地址冲突', IP_RESERVED: '地址冲突',
    VLAN_UNDEFINED: 'VLAN 冲突', VLAN_LINK_MISMATCH: 'VLAN 冲突', VLAN_NAME_CONFLICT: 'VLAN 冲突'
  };
  const WEIGHT = { error: 15, warn: 5, info: 1 };
  const COMMON_PW = ['admin', 'admin123', 'admin@123', 'huawei', 'huawei123', 'huawei@123', 'cisco', 'cisco123', 'h3c', 'h3capadmin',
    'password', 'password1', 'passw0rd', '123456', '12345678', '123456789', '1234567890', '111111', '000000', 'qwerty', 'abc123', 'root', 'test', 'guest', 'changeme', 'default'];

  function issue(code, severity, dev, target, message, fix, extra) {
    return Object.assign({ code, category: CATEGORY[code], severity, deviceId: dev ? dev.id : null, hostname: dev ? (dev.hostname || dev.id) : null, target: target || null, message, fix }, extra || {});
  }

  /** 弱口令判定，返回原因（中文）或 null */
  function weakReason(pw, ctx) {
    if (pw == null) return null;
    const s = String(pw);
    if (s === '') return '密码为空';
    if (/^\$[0-9a-z]+\$|^%\^%#|^%\$%\$/i.test(s)) return null; // 已是密文，无法判定（见假设 B2）
    const low = s.toLowerCase();
    if (COMMON_PW.includes(low)) return '常见弱口令';
    if (ctx && ctx.user && low === String(ctx.user).toLowerCase()) return '密码与用户名相同';
    if (ctx && ctx.host && low === String(ctx.host).toLowerCase()) return '密码与设备名相同';
    if (s.length < 8) return `长度只有 ${s.length} 位（至少 8 位）`;
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(s)).length;
    if (classes < 2) return '只有一种字符（至少含字母、数字、符号中的两种）';
    if (/^(.)\1+$/.test(s)) return '全是同一个字符';
    return null;
  }

  function checkPasswords(dev, out) {
    const host = dev.hostname;
    ((dev.aaa && dev.aaa.users) || []).forEach((u) => {
      const r = weakReason(u.password, { user: u.name, host });
      if (r) out.push(issue(CODES.WEAK_PASSWORD, 'error', dev, `local-user ${u.name}`, `本地用户 ${u.name} 弱口令：${r}`, '改成 8 位以上、含大小写字母/数字/符号中至少两种、不同于用户名的密码。'));
    });
    if (dev.vty && dev.vty.password != null) {
      const r = weakReason(dev.vty.password, { host });
      if (r) out.push(issue(CODES.WEAK_PASSWORD, 'error', dev, 'user-interface vty', `VTY 登录密码弱：${r}`, '改成强密码，或改用 AAA 认证。'));
    }
    if (dev.vty && dev.vty.authMode === 'none' && (dev.telnetServer || dev.sshServer)) {
      out.push(issue(CODES.WEAK_PASSWORD, 'error', dev, 'user-interface vty', '已开启远程登录，但 VTY 不需要认证', '配置 authentication-mode aaa 或 password。'));
    }
    const extra = dev.passwords || {}; // 兼容：{ console, enable, ... }（假设 B3）
    Object.keys(extra).forEach((k) => {
      const r = weakReason(extra[k], { host });
      if (r) out.push(issue(CODES.WEAK_PASSWORD, 'error', dev, k, `${k} 密码弱：${r}`, '改成强密码。'));
    });
  }

  function checkDesc(idx, dev, out, opts) {
    if (C.isHost(dev)) return;
    dev.ports.forEach((p) => {
      if (p.shutdown) return;
      const used = !!idx.peerOf(dev, p) || !!p.ip;
      if (!used) return;
      if (!p.desc || !String(p.desc).trim()) out.push(issue(CODES.IF_NO_DESC, 'warn', dev, p.name, `${p.name} 在用但没有描述`, `interface ${p.name} 下执行 description <对端设备/用途>。`));
    });
    if (opts.checkVlanifDesc) (dev.vlanifs || []).forEach((vi) => {
      if (vi.ip && !(vi.desc && String(vi.desc).trim())) out.push(issue(CODES.IF_NO_DESC, 'info', dev, C.vlanifName(vi.vlanId), `Vlanif${vi.vlanId} 没有描述`, `interface Vlanif${vi.vlanId} 下执行 description。`));
    });
  }

  function checkSaved(dev, out, opts) {
    if (C.isHost(dev)) return;
    let unsaved;
    let how;
    if (typeof dev.unsaved === 'boolean') { unsaved = dev.unsaved; how = 'flag'; }
    else if (!dev.savedConfig) { unsaved = true; how = 'never'; }
    else if (typeof opts.runningConfig === 'function') {
      let run = null;
      try { run = opts.runningConfig(dev); } catch (e) { run = null; }
      unsaved = run != null && String(run).trim() !== String(dev.savedConfig).trim();
      how = 'diff';
    } else { unsaved = false; how = 'unknown'; }
    if (unsaved) out.push(issue(CODES.CONFIG_UNSAVED, 'warn', dev, null, how === 'never' ? '从没保存过配置，重启后会丢失' : '当前配置和已保存的配置不一致', '执行 save（思科：write memory / copy running-config startup-config）。'));
  }

  function checkAddresses(idx, out) {
    const all = [];
    idx.devices.forEach((d) => C.l3Interfaces(idx, d).forEach((i) => all.push({ dev: d, itf: i })));
    const byIp = new Map();
    all.forEach((x) => { const k = x.itf.ip; if (!byIp.has(k)) byIp.set(k, []); byIp.get(k).push(x); });
    byIp.forEach((list, ip) => {
      if (list.length < 2) return;
      const where = list.map((x) => `${x.dev.hostname || x.dev.id} ${x.itf.name}`).join('、');
      list.forEach((x) => out.push(issue(CODES.IP_CONFLICT, 'error', x.dev, x.itf.name, `地址 ${ip} 冲突：${where}`, '每个接口用唯一地址，改掉其中一处。', { ip, conflictWith: list.filter((y) => y !== x).map((y) => ({ deviceId: y.dev.id, hostname: y.dev.hostname, iface: y.itf.name })) })));
    });
    all.forEach((x) => {
      const p = x.itf.prefix;
      if (p == null || p >= 31) return;
      const net = C.networkOf(x.itf.ip, p);
      const bc = (net | (~C.prefixToMaskInt(p) >>> 0)) >>> 0;
      const v = C.ipToInt(x.itf.ip);
      if (v === net || v === bc) out.push(issue(CODES.IP_RESERVED, 'error', x.dev, x.itf.name, `${x.itf.ip}/${p} 是${v === net ? '网络' : '广播'}地址，不能配在接口上`, '换成该网段内的可用主机地址。', { ip: x.itf.ip }));
    });
    // 同一设备上两个接口网段重叠
    idx.devices.forEach((d) => {
      if (C.isHost(d)) return;
      const its = C.l3Interfaces(idx, d).filter((i) => i.prefix != null);
      for (let i = 0; i < its.length; i++) for (let j = i + 1; j < its.length; j++) {
        const a = its[i], b = its[j];
        const p = Math.min(a.prefix, b.prefix);
        if (a.ip !== b.ip && C.sameSubnet(a.ip, p, b.ip)) out.push(issue(CODES.SUBNET_OVERLAP, 'warn', d, `${a.name} / ${b.name}`, `${a.name}（${a.ip}/${a.prefix}）与 ${b.name}（${b.ip}/${b.prefix}）网段重叠`, '同一设备的不同三层接口应在不同网段。'));
      }
    });
  }

  function checkVlans(idx, out) {
    idx.devices.forEach((d) => {
      if (!C.isSwitch(d)) return;
      d.ports.forEach((p) => {
        if (p.mode === 'routed') return;
        if ((p.mode === 'access' || p.mode == null) && !C.vlanExists(d, p.vlan == null ? 1 : p.vlan)) {
          out.push(issue(CODES.VLAN_UNDEFINED, 'error', d, p.name, `${p.name} 划在 VLAN ${p.vlan}，但这台设备没有创建 VLAN ${p.vlan}`, `执行 vlan ${p.vlan} 创建。`, { vlan: p.vlan }));
        }
        if ((p.mode === 'trunk' || p.mode === 'hybrid') && Array.isArray(p.allowedVlans)) {
          const missing = p.allowedVlans.filter((v) => !C.vlanExists(d, v));
          if (missing.length) out.push(issue(CODES.VLAN_UNDEFINED, 'warn', d, p.name, `${p.name} 放行了未创建的 VLAN ${missing.join(',')}`, `执行 vlan batch ${missing.join(' ')} 或去掉放行。`, { vlan: missing }));
        }
      });
      (d.vlanifs || []).forEach((vi) => {
        if (!C.vlanExists(d, vi.vlanId)) out.push(issue(CODES.VLAN_UNDEFINED, 'error', d, C.vlanifName(vi.vlanId), `Vlanif${vi.vlanId} 存在，但没有创建 VLAN ${vi.vlanId}`, `执行 vlan ${vi.vlanId}。`, { vlan: vi.vlanId }));
      });
    });
    // 链路两端
    const done = new Set();
    idx.cables.forEach((c) => {
      if (done.has(c.id)) return; done.add(c.id);
      const a = idx.getDevice(c.aDeviceId), b = idx.getDevice(c.bDeviceId);
      if (!a || !b || !C.isSwitch(a) || !C.isSwitch(b)) return;
      const pa = idx.getPort(a, c.aPortId), pb = idx.getPort(b, c.bPortId);
      if (!pa || !pb || pa.mode === 'routed' || pb.mode === 'routed') return;
      const ta = pa.mode === 'trunk' || pa.mode === 'hybrid', tb = pb.mode === 'trunk' || pb.mode === 'hybrid';
      const name = `${a.hostname} ${pa.name} ↔ ${b.hostname} ${pb.name}`;
      if (!ta && !tb) {
        const va = pa.vlan == null ? 1 : pa.vlan, vb = pb.vlan == null ? 1 : pb.vlan;
        if (va !== vb) out.push(issue(CODES.VLAN_LINK_MISMATCH, 'error', a, pa.name, `${name}：两端 access VLAN 不一致（${va} / ${vb}）`, '两端划进同一 VLAN，或改成 Trunk。', { link: c.id, vlans: [va, vb] }));
      } else if (ta !== tb) {
        out.push(issue(CODES.VLAN_LINK_MISMATCH, 'warn', a, pa.name, `${name}：一端 Trunk 一端 Access`, '两端都配成 Trunk 并放行相同 VLAN。', { link: c.id }));
      } else {
        const set = (p) => (Array.isArray(p.allowedVlans) ? new Set(p.allowedVlans) : null); // 非数组按 all（假设 B5）
        const sa = set(pa), sb = set(pb);
        if (sa || sb) {
          const onlyA = sa ? [...sa].filter((v) => !(sb ? sb.has(v) : true)) : [];
          const onlyB = sb ? [...sb].filter((v) => !(sa ? sa.has(v) : true)) : [];
          if (sa && !sb) { /* 一端 all，另一端有限：以有限的为准，不算冲突 */ }
          if (onlyA.length || onlyB.length) out.push(issue(CODES.VLAN_LINK_MISMATCH, 'warn', a, pa.name, `${name}：Trunk 放行列表不一致（只在 ${a.hostname} 放行 ${onlyA.join(',') || '无'}；只在 ${b.hostname} 放行 ${onlyB.join(',') || '无'}）`, '两端 allow-pass 配成一样。', { link: c.id, onlyA, onlyB }));
        }
      }
    });
    // 同一 VLAN 号在不同交换机上名字不同
    const names = new Map();
    idx.devices.forEach((d) => {
      const meta = d.vlanMeta || {};
      Object.keys(meta).forEach((k) => {
        const n = meta[k] && meta[k].name;
        if (!n) return;
        if (!names.has(k)) names.set(k, []);
        names.get(k).push({ d, n });
      });
    });
    names.forEach((list, vid) => {
      const distinct = [...new Set(list.map((x) => x.n))];
      if (distinct.length > 1) out.push(issue(CODES.VLAN_NAME_CONFLICT, 'info', list[0].d, `VLAN ${vid}`, `VLAN ${vid} 在不同设备上名字不同：${list.map((x) => `${x.d.hostname}=${x.n}`).join('、')}`, '统一 VLAN 命名，便于维护。', { vlan: +vid }));
    });
  }

  /**
   * check(topo, opts) → { ok:true, score, counts:{error,warn,info}, byCategory, issues[] }
   * opts: { runningConfig?(dev)→string, checkVlanifDesc?:bool, only?:[code] }
   */
  function check(topo, opts) {
    opts = opts || {};
    const idx = C.indexTopology(topo);
    const issues = [];
    idx.devices.forEach((d) => {
      checkPasswords(d, issues);
      checkDesc(idx, d, issues, opts);
      checkSaved(d, issues, opts);
    });
    checkAddresses(idx, issues);
    checkVlans(idx, issues);
    const list = Array.isArray(opts.only) ? issues.filter((i) => opts.only.includes(i.code)) : issues;
    const order = { error: 0, warn: 1, info: 2 };
    list.sort((a, b) => order[a.severity] - order[b.severity] || String(a.hostname).localeCompare(String(b.hostname)));
    const counts = { error: 0, warn: 0, info: 0 };
    const byCategory = {};
    list.forEach((i) => { counts[i.severity]++; byCategory[i.category] = (byCategory[i.category] || 0) + 1; });
    const score = Math.max(0, 100 - list.reduce((s, i) => s + WEIGHT[i.severity], 0));
    return { ok: true, score, counts, byCategory, issues: list, warnings: idx.warnings };
  }

  return { check: C.safe(check), CODES, CATEGORY, weakReason };
});
