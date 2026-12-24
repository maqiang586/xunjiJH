/* NEX_DIAG · cfgcheck（配置体检）
 * check(topo, opts) —— 静态扫描全网配置，按严重度给出问题清单与评分。
 * 覆盖：弱口令、接口未描述、配置未保存、地址冲突、VLAN 冲突（另有：同设备网段重叠、网络/广播地址、VLAN 名不一致）。
 * 只读，不依赖 UI；任何输入都不抛异常。
 */
(function (root, factory) {
  const C = typeof require === 'function' ? require('./common') : root.NEX_DIAG.common;
  // 第五批：AP 上线 / 地址池需求要做转发推演与 DHCP 推演（forward、troubleshoot 在 shell.html 里先于本模块加载）
  const F = typeof require === 'function' ? require('./forward') : (root.NEX_DIAG && root.NEX_DIAG.forward) || null;
  const T = typeof require === 'function' ? require('./troubleshoot') : (root.NEX_DIAG && root.NEX_DIAG.troubleshoot) || null;
  const mod = factory(C, F, T);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.NEX_DIAG = root.NEX_DIAG || {}; root.NEX_DIAG.cfgcheck = mod; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, F, T) {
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
    VLAN_NAME_CONFLICT: 'VLAN_NAME_CONFLICT',
    // 第二批
    SSH_NOT_ENABLED: 'SSH_NOT_ENABLED', SSH_VTY_PROTOCOL: 'SSH_VTY_PROTOCOL', SSH_AUTH_MODE: 'SSH_AUTH_MODE', SSH_NO_USER: 'SSH_NO_USER',
    TELNET_ENABLED: 'TELNET_ENABLED', TELNET_UNUSABLE: 'TELNET_UNUSABLE', TELNET_NO_USER: 'TELNET_NO_USER',
    STP_DISABLED: 'STP_DISABLED', STP_EDGE_TO_SWITCH: 'STP_EDGE_TO_SWITCH', STP_EDGE_NO_BPDU_PROTECT: 'STP_EDGE_NO_BPDU_PROTECT',
    STP_MODE_MISMATCH: 'STP_MODE_MISMATCH', STP_ROOT_DEFAULT: 'STP_ROOT_DEFAULT',
    DHCP_NOT_ENABLED: 'DHCP_NOT_ENABLED', DHCP_POOL_INCOMPLETE: 'DHCP_POOL_INCOMPLETE', DHCP_NO_GATEWAY: 'DHCP_NO_GATEWAY',
    DHCP_GATEWAY_OUTSIDE: 'DHCP_GATEWAY_OUTSIDE', DHCP_GATEWAY_NOT_LOCAL: 'DHCP_GATEWAY_NOT_LOCAL', DHCP_NO_DNS: 'DHCP_NO_DNS',
    DHCP_POOL_UNUSED: 'DHCP_POOL_UNUSED', DHCP_SELECT_NO_POOL: 'DHCP_SELECT_NO_POOL',
    // 第四批
    SNMP_WEAK_COMMUNITY: 'SNMP_WEAK_COMMUNITY', SNMP_RW_COMMUNITY: 'SNMP_RW_COMMUNITY',
    NTP_NOT_CONFIGURED: 'NTP_NOT_CONFIGURED', NTP_SERVER_UNKNOWN: 'NTP_SERVER_UNKNOWN',
    SYSLOG_NOT_CONFIGURED: 'SYSLOG_NOT_CONFIGURED', SYSLOG_DISABLED: 'SYSLOG_DISABLED', SYSLOG_HOST_UNKNOWN: 'SYSLOG_HOST_UNKNOWN',
    AAA_NOT_ENABLED: 'AAA_NOT_ENABLED', AAA_NO_LOCAL_USER: 'AAA_NO_LOCAL_USER',
    // 第五批
    WLAN_AP_OFFLINE: 'WLAN_AP_OFFLINE', WLAN_AC_NO_SOURCE: 'WLAN_AC_NO_SOURCE',
    DHCP_POOL_EXHAUSTED: 'DHCP_POOL_EXHAUSTED', DHCP_POOL_LOW: 'DHCP_POOL_LOW',
    IF_ERRORS_HIGH: 'IF_ERRORS_HIGH', IF_FLAPPING: 'IF_FLAPPING',
    // 第六批
    PORT_SECURITY_DISABLED: 'PORT_SECURITY_DISABLED', PORT_SECURITY_MAX_HIGH: 'PORT_SECURITY_MAX_HIGH',
    STORM_CONTROL_MISSING: 'STORM_CONTROL_MISSING',
    OPTIC_NO_LIGHT: 'OPTIC_NO_LIGHT', OPTIC_RX_LOW: 'OPTIC_RX_LOW', OPTIC_RX_HIGH: 'OPTIC_RX_HIGH', OPTIC_MISMATCH: 'OPTIC_MISMATCH',
    // 第七批（CONFIG_UNSAVED 第一批已有，本批补充同类别的三条）
    CONFIG_UNSAVED_LONG: 'CONFIG_UNSAVED_LONG', CONFIG_STARTUP_MISMATCH: 'CONFIG_STARTUP_MISMATCH', CONFIG_NO_BACKUP: 'CONFIG_NO_BACKUP',
    VERSION_OLD: 'VERSION_OLD', VERSION_EOL: 'VERSION_EOL', VERSION_INCONSISTENT: 'VERSION_INCONSISTENT', PATCH_MISSING: 'PATCH_MISSING',
    POWER_FAULT: 'POWER_FAULT', POWER_NO_REDUNDANCY: 'POWER_NO_REDUNDANCY', FAN_FAULT: 'FAN_FAULT', TEMP_HIGH: 'TEMP_HIGH'
  };
  // 五大类（任务要求的分组）
  const CATEGORY = {
    WEAK_PASSWORD: '弱口令', IF_NO_DESC: '接口未描述', CONFIG_UNSAVED: '配置未保存',
    IP_CONFLICT: '地址冲突', SUBNET_OVERLAP: '地址冲突', IP_RESERVED: '地址冲突',
    VLAN_UNDEFINED: 'VLAN 冲突', VLAN_LINK_MISMATCH: 'VLAN 冲突', VLAN_NAME_CONFLICT: 'VLAN 冲突',
    SSH_NOT_ENABLED: 'SSH', SSH_VTY_PROTOCOL: 'SSH', SSH_AUTH_MODE: 'SSH', SSH_NO_USER: 'SSH',
    TELNET_ENABLED: 'Telnet', TELNET_UNUSABLE: 'Telnet', TELNET_NO_USER: 'Telnet',
    STP_DISABLED: 'STP', STP_EDGE_TO_SWITCH: 'STP', STP_EDGE_NO_BPDU_PROTECT: 'STP', STP_MODE_MISMATCH: 'STP', STP_ROOT_DEFAULT: 'STP',
    DHCP_NOT_ENABLED: 'DHCP', DHCP_POOL_INCOMPLETE: 'DHCP', DHCP_NO_GATEWAY: 'DHCP', DHCP_GATEWAY_OUTSIDE: 'DHCP',
    DHCP_GATEWAY_NOT_LOCAL: 'DHCP', DHCP_NO_DNS: 'DHCP', DHCP_POOL_UNUSED: 'DHCP', DHCP_SELECT_NO_POOL: 'DHCP',
    SNMP_WEAK_COMMUNITY: 'SNMP', SNMP_RW_COMMUNITY: 'SNMP',
    NTP_NOT_CONFIGURED: 'NTP', NTP_SERVER_UNKNOWN: 'NTP',
    SYSLOG_NOT_CONFIGURED: 'Syslog', SYSLOG_DISABLED: 'Syslog', SYSLOG_HOST_UNKNOWN: 'Syslog',
    AAA_NOT_ENABLED: 'AAA', AAA_NO_LOCAL_USER: 'AAA',
    WLAN_AP_OFFLINE: '无线', WLAN_AC_NO_SOURCE: '无线',
    DHCP_POOL_EXHAUSTED: 'DHCP', DHCP_POOL_LOW: 'DHCP',
    IF_ERRORS_HIGH: '接口错误', IF_FLAPPING: '接口错误',
    PORT_SECURITY_DISABLED: '端口安全', PORT_SECURITY_MAX_HIGH: '端口安全',
    STORM_CONTROL_MISSING: '风暴控制',
    OPTIC_NO_LIGHT: '光模块', OPTIC_RX_LOW: '光模块', OPTIC_RX_HIGH: '光模块', OPTIC_MISMATCH: '光模块',
    CONFIG_UNSAVED_LONG: '配置未保存', CONFIG_STARTUP_MISMATCH: '配置未保存', CONFIG_NO_BACKUP: '配置未保存',
    VERSION_OLD: '软件版本', VERSION_EOL: '软件版本', VERSION_INCONSISTENT: '软件版本', PATCH_MISSING: '软件版本',
    POWER_FAULT: '电源/风扇', POWER_NO_REDUNDANCY: '电源/风扇', FAN_FAULT: '电源/风扇', TEMP_HIGH: '电源/风扇'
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
    ((dev.aaa && Array.isArray(dev.aaa.users)) ? dev.aaa.users : []).filter(Boolean).forEach((u) => {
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
        if (a.vrrp || b.vrrp) continue; // VRRP 虚拟地址本来就和所在接口同网段（第三批）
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

  /* ================= 第二批：SSH / Telnet / STP / DHCP ================= */
  const isNetDev = (d) => !C.isHost(d);
  const users = (d) => ((d.aaa && Array.isArray(d.aaa.users)) ? d.aaa.users : []).filter(Boolean);
  // 引擎 local-user 新建时 serviceType 缺省 'telnet'（19_execute.js）
  const svcOf = (u) => String(u.serviceType == null ? 'telnet' : u.serviceType).toLowerCase();

  function checkSsh(dev, out) {
    if (!isNetDev(dev)) return;
    const vty = dev.vty || {};
    const proto = String(vty.protocol || 'all').toLowerCase();
    if (dev.sshServer) {
      if (proto === 'telnet') out.push(issue(CODES.SSH_VTY_PROTOCOL, 'error', dev, 'user-interface vty', '已开启 SSH（stelnet server enable），但 VTY 只允许 Telnet，SSH 登不上', '在 user-interface vty 0 4 下执行 protocol inbound ssh（或 all）。'));
      if (vty.authMode !== 'aaa') out.push(issue(CODES.SSH_AUTH_MODE, 'error', dev, 'user-interface vty', `已开启 SSH，但 VTY 认证方式是 ${vty.authMode || 'none'}，SSH 必须用 AAA`, '在 user-interface vty 0 4 下执行 authentication-mode aaa。'));
      if (!users(dev).some((u) => /ssh/.test(svcOf(u)))) out.push(issue(CODES.SSH_NO_USER, 'error', dev, 'aaa', '已开启 SSH，但没有 service-type 含 ssh 的本地用户', 'aaa 视图下 local-user <名字> service-type ssh，并配强密码。'));
    } else if (dev.telnetServer || users(dev).length || vty.password) {
      out.push(issue(CODES.SSH_NOT_ENABLED, 'warn', dev, null, '配置了远程登录，但没开 SSH，只能走明文', '执行 stelnet server enable，并在 VTY 下 protocol inbound ssh、authentication-mode aaa。'));
    }
  }

  function checkTelnet(dev, out) {
    if (!isNetDev(dev) || !dev.telnetServer) return;
    const vty = dev.vty || {};
    const proto = String(vty.protocol || 'all').toLowerCase();
    if (proto === 'ssh') {
      out.push(issue(CODES.TELNET_UNUSABLE, 'info', dev, 'user-interface vty', 'Telnet 服务开着，但 VTY 只允许 SSH，Telnet 实际登不上', '不用 Telnet 就执行 undo telnet server enable，减少暴露面。'));
      return;
    }
    out.push(issue(CODES.TELNET_ENABLED, 'warn', dev, 'telnet server', 'Telnet 已开启，账号密码明文传输', '改用 SSH：stelnet server enable，VTY 下 protocol inbound ssh，然后 undo telnet server enable。'));
    if (vty.authMode === 'aaa' && !users(dev).some((u) => /telnet/.test(svcOf(u)))) {
      out.push(issue(CODES.TELNET_NO_USER, 'warn', dev, 'aaa', 'Telnet 走 AAA 认证，但没有 service-type 含 telnet 的本地用户，登不上', 'local-user <名字> service-type telnet（或改用 SSH）。'));
    }
  }

  /** 交换机之间是否成环（不算同一 Eth-Trunk 的成员链路） */
  function l2Loops(idx) {
    const parent = new Map();
    const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    const looped = new Set();
    const seenTrunk = new Set();
    idx.devices.forEach((d) => { if (C.isSwitch(d)) parent.set(d.id, d.id); });
    idx.cables.forEach((c) => {
      const a = idx.getDevice(c.aDeviceId), b = idx.getDevice(c.bDeviceId);
      if (!a || !b || !C.isSwitch(a) || !C.isSwitch(b)) return;
      const pa = idx.getPort(a, c.aPortId), pb = idx.getPort(b, c.bPortId);
      if (!pa || !pb || pa.mode === 'routed' || pb.mode === 'routed' || pa.shutdown || pb.shutdown) return;
      if (pa.trunkId != null && pb.trunkId != null) {
        const k = [a.id + ':' + pa.trunkId, b.id + ':' + pb.trunkId].sort().join('|');
        if (seenTrunk.has(k)) return;
        seenTrunk.add(k);
      }
      const ra = find(a.id), rb = find(b.id);
      if (ra === rb) { looped.add(a.id); looped.add(b.id); } else parent.set(ra, rb);
    });
    // 同一连通块里只要有环，块内所有交换机都算在环上
    const roots = new Set([...looped].map(find));
    return new Set([...parent.keys()].filter((id) => roots.has(find(id))));
  }

  function checkStp(idx, out) {
    const sws = idx.devices.filter(C.isSwitch);
    if (!sws.length) return;
    const loops = l2Loops(idx);
    sws.forEach((d) => {
      const stp = d.stp || {};
      if (stp.disabled || stp.enabled === false) {
        const inLoop = loops.has(d.id);
        out.push(issue(CODES.STP_DISABLED, inLoop ? 'error' : 'warn', d, 'stp', inLoop ? '关闭了 STP，而这台交换机所在的二层网络有环路，会形成广播风暴' : '关闭了 STP，以后一旦接出环路就会广播风暴', '执行 stp enable（undo stp disable）。'));
      }
      const edged = d.ports.filter((p) => p.stpEdged && p.mode !== 'routed');
      edged.forEach((p) => {
        const peer = idx.peerOf(d, p);
        if (peer && C.isSwitch(peer.device) && peer.port.mode !== 'routed') {
          out.push(issue(CODES.STP_EDGE_TO_SWITCH, 'error', d, p.name, `${p.name} 配成了边缘端口，但对端是交换机 ${peer.device.hostname || peer.device.id}`, `interface ${p.name} 下执行 undo stp edged-port；边缘端口只接终端。`));
        }
      });
      const noProt = edged.filter((p) => !p.bpduProtect);
      if (noProt.length) out.push(issue(CODES.STP_EDGE_NO_BPDU_PROTECT, 'info', d, noProt.map((p) => p.name).join(','), `有 ${noProt.length} 个边缘端口没开 BPDU 保护`, '系统视图执行 stp bpdu-protection，防止边缘口误接交换机。'));
    });
    if (sws.length >= 2) {
      const modes = [...new Set(sws.map((d) => String((d.stp && d.stp.mode) || 'rstp').toLowerCase()))];
      if (modes.length > 1) out.push(issue(CODES.STP_MODE_MISMATCH, 'warn', sws[0], 'stp mode', `交换机 STP 模式不一致：${sws.map((d) => `${d.hostname}=${(d.stp && d.stp.mode) || 'rstp'}`).join('、')}`, '全网统一 stp mode（推荐 rstp 或 mstp）。'));
      const pr = (d) => (d.stp && d.stp.priority != null ? +d.stp.priority : 32768);
      if (sws.every((d) => pr(d) === 32768)) out.push(issue(CODES.STP_ROOT_DEFAULT, 'info', sws[0], 'stp priority', '所有交换机都是缺省优先级 32768，根桥由 MAC 决定，可能选到接入交换机', '在核心交换机上执行 stp priority 4096（或 stp root primary）。'));
    }
  }

  function checkDhcp(idx, out) {
    idx.devices.forEach((d) => {
      if (!isNetDev(d)) return;
      const dh = d.dhcp && typeof d.dhcp === 'object' ? d.dhcp : {};
      const pools = (Array.isArray(dh.pools) ? dh.pools : []).filter(Boolean);
      const itfs = C.l3Interfaces(idx, d);
      const selIfs = itfs.filter((i) => (i.kind === 'vlanif' && i.vlanif.dhcpSelect) || (i.kind === 'port' && i.port.dhcpSelect));
      if (!pools.length && !selIfs.length) return;
      if (!dh.enabled) out.push(issue(CODES.DHCP_NOT_ENABLED, 'error', d, 'dhcp', '配置了 DHCP 地址池/接口，但没执行 dhcp enable，DHCP 不会生效', '系统视图执行 dhcp enable。'));
      pools.forEach((pl) => {
        const name = `ip pool ${pl.name || '?'}`;
        const pfx = C.toPrefix(pl.mask);
        if (!C.isValidIp(pl.network) || pfx == null) {
          out.push(issue(CODES.DHCP_POOL_INCOMPLETE, 'error', d, name, `地址池 ${pl.name || '?'} 没有配置 network，分不出地址`, `ip pool ${pl.name || '<名字>'} 下执行 network <网段> mask <掩码>。`));
          return;
        }
        if (!pl.gateway) out.push(issue(CODES.DHCP_NO_GATEWAY, 'warn', d, name, `地址池 ${pl.name} 没有配置网关，客户端拿到地址也出不了本网段`, `ip pool ${pl.name} 下执行 gateway-list <网关>。`));
        else if (!C.isValidIp(pl.gateway) || !C.sameSubnet(pl.network, pfx, pl.gateway)) out.push(issue(CODES.DHCP_GATEWAY_OUTSIDE, 'error', d, name, `地址池 ${pl.name} 的网关 ${pl.gateway} 不在 ${pl.network}/${pfx} 内`, '网关改成地址池网段内的三层接口地址。'));
        else if (!itfs.some((i) => i.ip === pl.gateway) && !(Array.isArray(d.vrrp) && d.vrrp.some((g) => g && g.virtualIp === pl.gateway))) out.push(issue(CODES.DHCP_GATEWAY_NOT_LOCAL, 'warn', d, name, `地址池 ${pl.name} 的网关 ${pl.gateway} 不是本机接口地址（若是中继场景可忽略）`, '确认网关是否真实存在；一般应填本机对应 Vlanif 的地址。'));
        if (!pl.dns) out.push(issue(CODES.DHCP_NO_DNS, 'info', d, name, `地址池 ${pl.name} 没有配置 DNS`, `ip pool ${pl.name} 下执行 dns-list <DNS 地址>。`));
        const served = selIfs.some((i) => i.prefix != null && C.sameSubnet(i.ip, i.prefix, pl.network));
        if (!served) out.push(issue(CODES.DHCP_POOL_UNUSED, 'warn', d, name, `地址池 ${pl.name}（${pl.network}/${pfx}）没有对应网段的接口开 dhcp select global，不会分配`, '在该网段的 Vlanif/接口下执行 dhcp select global。'));
      });
      selIfs.forEach((i) => {
        const has = pools.some((pl) => C.isValidIp(pl.network) && C.toPrefix(pl.mask) != null && i.prefix != null && C.sameSubnet(i.ip, i.prefix, pl.network));
        if (!has) out.push(issue(CODES.DHCP_SELECT_NO_POOL, 'error', d, i.name, `${i.name}（${i.ip}/${i.prefix}）开了 dhcp select global，但没有该网段的地址池`, '新建 ip pool 并 network 到这个网段，或改用 dhcp select interface。'));
      });
    });
  }

  /**
   * check(topo, opts) → { ok:true, score, counts:{error,warn,info}, byCategory, issues[] }
   * opts: { runningConfig?(dev)→string, checkVlanifDesc?:bool, only?:[code] }
   */
  /* ================= 第四批：SNMP / NTP / Syslog / AAA =================
   * 读取来源（都是引擎已有字段，不新增）：
   *   华为：dev.xcfg.g 里的配置行 snmp-agent community read|write [cipher] X、ntp-service unicast-server IP、
   *         ntp-service refclock-master、info-center loghost IP、undo info-center enable；dev.aaa.enabled / users；dev.vty.authMode
   *   思科：dev.cisco.snmp { 名字: 'RO'|'RW' }、dev.cisco.ntp [IP]、dev.cisco.ntpMaster、dev.cisco.loghost [IP]、
   *         dev.cisco.x.g 里的 aaa new-model / snmp-server community / ntp server / logging host
   * 「未配置」类规则只对受管设备报（假设 E1）：配了远程登录（Telnet/SSH/VTY 密码/本地用户）或 SNMP / NTP / Syslog 任一项的网络设备。 */
  const SNMP_WEAK = ['public', 'private', 'community', 'snmp', 'snmpd', 'manager', 'monitor', 'read', 'write', 'secret', 'test', 'default'];
  function snmpCommunities(dev) {
    const out = [];
    const cs = dev.cisco && dev.cisco.snmp;
    if (cs && typeof cs === 'object') Object.keys(cs).forEach((k) => out.push({ name: k, rw: /rw/i.test(String(cs[k])) }));
    C.cfgLines(dev).forEach((l) => {
      let m = /^snmp-agent community (read|write) (?:cipher )?(\S+)/i.exec(l);
      if (m && !out.some((x) => x.name === m[2])) out.push({ name: m[2], rw: /write/i.test(m[1]) });
      m = /^snmp-server community (\S+)(?: (ro|rw))?/i.exec(l);
      if (m && !out.some((x) => x.name === m[1])) out.push({ name: m[1], rw: /rw/i.test(m[2] || '') });
    });
    return out;
  }
  function snmpWeakReason(name, dev) {
    const s = String(name);
    if (/^%\^%#|^%\$%\$|^\$[0-9a-z]+\$/i.test(s)) return null; // cipher 密文，判定不了
    const low = s.toLowerCase();
    if (SNMP_WEAK.includes(low) || COMMON_PW.includes(low)) return '常见默认团体字';
    if (dev.hostname && low === String(dev.hostname).toLowerCase()) return '与设备名相同';
    return weakReason(s, { host: dev.hostname });
  }
  function ntpServers(dev) {
    const out = [];
    const c = dev.cisco;
    if (c && Array.isArray(c.ntp)) c.ntp.forEach((ip) => out.push(String(ip)));
    C.cfgLines(dev).forEach((l) => { const m = /^(?:ntp-service unicast-server|ntp server) (\S+)/i.exec(l); if (m && !out.includes(m[1])) out.push(m[1]); });
    return out;
  }
  function ntpMaster(dev) {
    return !!(dev.cisco && dev.cisco.ntpMaster) || C.cfgLines(dev).some((l) => /^ntp-service refclock-master|^ntp master/i.test(l)) ||
      !!(dev.xcfg && Array.isArray(dev.xcfg.g) && dev.xcfg.g.some((e) => e && e.k === 'ntp-service refclock-master'));
  }
  function logHosts(dev) {
    const out = [];
    const c = dev.cisco;
    if (c && Array.isArray(c.loghost)) c.loghost.forEach((ip) => out.push(String(ip)));
    C.cfgLines(dev).forEach((l) => { const m = /^(?:info-center loghost|logging host)(?: \S+)? (\d+\.\d+\.\d+\.\d+)|^(?:info-center loghost|logging host) (\S+)/i.exec(l); const ip = m && (m[1] || m[2]); if (ip && !out.includes(ip)) out.push(ip); });
    return out;
  }
  function syslogDisabled(dev) { return C.cfgLines(dev).some((l) => /^undo info-center enable$|^no logging on$/i.test(l)); }
  function ciscoAaa(dev) { return C.cfgLines(dev).some((l) => /^aaa new-model$/i.test(l)); }
  function isCisco(dev) { return !!dev.cisco || /cisco|ios|asa/i.test(String(dev.vendor || dev.os || '')); }
  function managed(dev) {
    const vty = dev.vty || {};
    return !!(dev.telnetServer || dev.sshServer || users(dev).length || vty.password || (vty.authMode && vty.authMode !== 'none') ||
      snmpCommunities(dev).length || ntpServers(dev).length || logHosts(dev).length);
  }
  const ownedIp = (idx, ip) => C.isValidIp(ip) && !!C.ownerOfIp(idx, ip);

  function checkMgmt(idx, dev, out) {
    if (!isNetDev(dev)) return;
    snmpCommunities(dev).forEach((c) => {
      const why = snmpWeakReason(c.name, dev);
      if (why) out.push(issue(CODES.SNMP_WEAK_COMMUNITY, c.rw ? 'error' : 'warn', dev, 'snmp community ' + c.name, `SNMP ${c.rw ? '读写（write/RW）' : '只读（read/RO）'}团体字「${c.name}」太弱：${why}${c.rw ? '，拿到就能改配置' : ''}`,
        '换成 8 位以上、字母数字符号混合的团体字（华为 snmp-agent community read cipher <新团体字>），并 undo 掉旧的；能用 SNMPv3 就改用 v3（认证 + 加密）。', { community: c.name, access: c.rw ? 'rw' : 'ro', reason: why }));
      else if (c.rw) out.push(issue(CODES.SNMP_RW_COMMUNITY, 'info', dev, 'snmp community ' + c.name, `配置了 SNMP 读写团体字「${c.name}」，团体字泄露即可远程改配置`, '不需要远程写就删掉读写团体字，只留只读；需要的话配 ACL 限制网管地址。', { community: c.name, access: 'rw' }));
    });
    if (!managed(dev)) return;
    const ntps = ntpServers(dev);
    if (!ntps.length && !ntpMaster(dev)) out.push(issue(CODES.NTP_NOT_CONFIGURED, 'warn', dev, 'ntp', '没有配置 NTP，设备时间不准，日志和告警时间对不上', isCisco(dev) ? 'ntp server <NTP 服务器地址>（或本机作主时钟 ntp master）。' : 'ntp-service unicast-server <NTP 服务器地址>（或本机作主时钟 ntp-service refclock-master）。'));
    ntps.forEach((ip) => { if (!ownedIp(idx, ip)) out.push(issue(CODES.NTP_SERVER_UNKNOWN, 'info', dev, 'ntp ' + ip, `NTP 服务器 ${ip} 不在本拓扑里（或地址写错），同步不了`, '核对 NTP 服务器地址；实验拓扑里要有一台设备持有该地址并作为时钟源。', { server: ip })); });
    const hosts = logHosts(dev);
    if (syslogDisabled(dev)) out.push(issue(CODES.SYSLOG_DISABLED, 'warn', dev, 'info-center', '信息中心被关闭（undo info-center enable），本地和远程日志都不记', isCisco(dev) ? 'logging on' : 'info-center enable'));
    else if (!hosts.length) out.push(issue(CODES.SYSLOG_NOT_CONFIGURED, 'warn', dev, 'syslog', '没有配置日志服务器，出故障后没有留存的日志可查', isCisco(dev) ? 'logging host <日志服务器地址>' : 'info-center loghost <日志服务器地址>'));
    hosts.forEach((ip) => { if (!ownedIp(idx, ip)) out.push(issue(CODES.SYSLOG_HOST_UNKNOWN, 'info', dev, 'syslog ' + ip, `日志服务器 ${ip} 不在本拓扑里（或地址写错），日志发不出去`, '核对日志服务器地址。', { server: ip })); });
    const vty = dev.vty || {};
    const aaaOn = isCisco(dev) ? ciscoAaa(dev) || !!(dev.aaa && dev.aaa.enabled) : !!(dev.aaa && dev.aaa.enabled);
    const sshAuthFlagged = dev.sshServer && vty.authMode !== 'aaa'; // 第二批 SSH_AUTH_MODE 已报，不重复
    if ((!aaaOn || vty.authMode !== 'aaa') && !sshAuthFlagged) {
      out.push(issue(CODES.AAA_NOT_ENABLED, 'warn', dev, 'aaa', `远程登录没走 AAA（VTY 认证方式：${vty.authMode || 'none'}${aaaOn ? '' : '，AAA 未启用'}），无法按用户区分权限和审计`,
        isCisco(dev) ? 'aaa new-model，username <用户> secret <强密码>，line vty 0 4 下 login local。' : 'aaa 视图下 local-user <用户> password irreversible-cipher <强密码>、service-type ssh；user-interface vty 0 4 下 authentication-mode aaa。'));
    } else if (aaaOn && vty.authMode === 'aaa' && !users(dev).length && !(dev.cisco && dev.cisco.users && Object.keys(dev.cisco.users).length)) {
      out.push(issue(CODES.AAA_NO_LOCAL_USER, 'error', dev, 'aaa', 'VTY 用 AAA 认证，但一个本地用户都没有，谁都登不上', 'aaa 视图下 local-user <用户> password irreversible-cipher <强密码> 并指定 service-type。'));
    }
  }

  /* ================= 第五批：无线 AC/AP 上线、DHCP 地址池耗尽、接口错误计数 ================= */
  // ---- 无线（新可选字段，引擎还没有无线设备）----
  //   AC：type 'ac' 或 wlan.role 'ac'；wlan = { capwapSource: IP|接口名, authMode: 'mac'|'sn'|'none'(缺省 mac), aps: [{ mac?, sn?, name? }] }
  //       也认配置行 capwap source interface X / capwap source ip-address X、ap auth-mode mac-auth|sn-auth|no-auth、ap-id N ap-mac M / ap-sn S
  //   AP：type 'ap' 或 wlan.role 'ap'；wlan = { acIp?, mac?, sn?, state?('offline' 表示 UI 记录为离线) }；地址用端口 ip 或 port.dhcp
  //       找 AC：wlan.acIp → DHCP 地址池 option43 / acIp → 与 AC 源地址同网段（二层广播发现）
  const isAc = (d) => d.type === 'ac' || (d.wlan && d.wlan.role === 'ac');
  const isAp = (d) => d.type === 'ap' || (d.wlan && d.wlan.role === 'ap');
  function acInfo(idx, d) {
    const w = d.wlan && typeof d.wlan === 'object' ? d.wlan : {};
    const lines = C.cfgLines(d);
    let src = w.capwapSource != null ? String(w.capwapSource) : null;
    lines.forEach((l) => { const m = /^capwap source (?:interface|ip-address) (\S+)/i.exec(l); if (m && !src) src = m[1]; });
    let srcIp = null;
    if (src) {
      const itfs = C.l3Interfaces(idx, d);
      const it = C.isValidIp(src) ? itfs.find((i) => i.ip === src) : itfs.find((i) => i.name.toLowerCase() === src.toLowerCase().replace(/^vlanif\s*/i, 'vlanif'));
      srcIp = it ? it.ip : null;
    }
    let mode = w.authMode ? String(w.authMode).toLowerCase() : null;
    lines.forEach((l) => { const m = /^ap auth-mode (mac-auth|sn-auth|no-auth)/i.exec(l); if (m && !mode) mode = { 'mac-auth': 'mac', 'sn-auth': 'sn', 'no-auth': 'none' }[m[1].toLowerCase()]; });
    const aps = (Array.isArray(w.aps) ? w.aps : []).filter((x) => x && typeof x === 'object').map((x) => ({ mac: x.mac ? String(x.mac).toLowerCase() : null, sn: x.sn ? String(x.sn) : null }));
    lines.forEach((l) => { const m = /^ap-id \d+ (ap-mac|ap-sn) (\S+)/i.exec(l); if (m) aps.push(m[1].toLowerCase() === 'ap-mac' ? { mac: m[2].toLowerCase(), sn: null } : { mac: null, sn: m[2] }); });
    return { dev: d, src, srcIp, mode: mode || 'mac', aps };
  }
  function apOffline(idx, topo, ap, acs) {
    const w = ap.wlan && typeof ap.wlan === 'object' ? ap.wlan : {};
    if (w.state === 'offline' || w.state === 'fault') return { reason: 'REPORTED_OFFLINE', text: 'AP 记录为离线状态' };
    if (!acs.length) return { reason: 'NO_AC', text: '拓扑里没有 AC' };
    const port = (ap.ports || []).find((p) => p && idx.peerOf(ap, p));
    if (!port) return { reason: 'NO_LINK', text: 'AP 没有接线' };
    const ls = C.linkState(idx, ap, port);
    if (!ls.up) return { reason: 'NO_LINK', text: `AP 上联链路不通（${ls.reason}）` };
    // 地址
    let apIp = C.isValidIp(port.ip) ? port.ip : null, apPfx = C.toPrefix(port.mask), pool = null, dh = null;
    if (!apIp) {
      if (port.dhcp !== true) return { reason: 'NO_IP', text: 'AP 既没有静态地址也没开 DHCP' };
      dh = T ? T.diagnoseDhcp(topo, { src: ap.id }) : null;
      if (!dh || !dh.ok || !dh.obtained) return { reason: 'NO_IP', text: 'AP 通过 DHCP 拿不到地址' + (dh && dh.findings && dh.findings[0] ? '：' + dh.findings[0].message : '') };
      const srv = idx.getDevice(dh.server.deviceId);
      pool = srv && srv.dhcp && (srv.dhcp.pools || []).find((x) => x && x.name === dh.pool);
    }
    // 选 AC
    const want = C.isValidIp(w.acIp) ? w.acIp : pool && C.isValidIp(pool.option43 || pool.acIp) ? (pool.option43 || pool.acIp) : null;
    let ac = want ? acs.find((a) => a.srcIp === want || C.l3Interfaces(idx, a.dev).some((i) => i.ip === want)) : null;
    if (want && !ac) return { reason: 'NO_AC_ADDR', text: `AP 指向的 AC 地址 ${want} 不是任何 AC 的地址` };
    if (!ac) {
      const net = apIp ? { ip: apIp, p: apPfx } : pool ? { ip: pool.network, p: C.toPrefix(pool.mask) } : null;
      ac = net && net.p != null ? acs.find((a) => a.srcIp && C.sameSubnet(net.ip, net.p, a.srcIp)) : null;
      if (!ac) return { reason: 'NO_AC_ADDR', text: 'AP 不知道 AC 地址：跨网段要在 DHCP 地址池配 option 43（或在 AP 上指定 AC 地址），同网段才能靠广播发现' };
    }
    if (!ac.srcIp) return { reason: 'AC_NO_SOURCE', text: `AC ${ac.dev.hostname || ac.dev.id} 没配 CAPWAP 源接口（capwap source interface）`, ac };
    // 可达：静态地址直接从 AP 推演；DHCP 的从地址池网关推演（AP 拿到地址后的路径与网关出发一致）
    if (F) {
      let tr = null;
      if (apIp) tr = F.trace(idx, ap, ac.srcIp, { service: 'capwap', aclDefault: 'deny' });
      else if (pool && C.isValidIp(pool.gateway)) { const gw = C.ownerOfIp(idx, pool.gateway); if (gw) tr = F.trace(idx, gw.device, ac.srcIp, { service: 'capwap', srcIp: pool.gateway, aclDefault: 'deny' }); }
      if (tr && !tr.delivered) return { reason: 'AC_UNREACHABLE', text: `AP 到 AC ${ac.srcIp} 不通：${tr.drop ? tr.drop.detail : ''}`, ac, inner: tr.drop ? { code: tr.drop.code, detail: tr.drop.detail } : null };
    }
    // 认证
    if (ac.mode !== 'none') {
      const key = ac.mode === 'sn' ? (w.sn ? String(w.sn) : null) : (w.mac ? String(w.mac).toLowerCase() : null);
      const ok = key && ac.aps.some((x) => (ac.mode === 'sn' ? x.sn : x.mac) === key);
      if (!ok) return { reason: 'AUTH_FAIL', text: `AC 用 ${ac.mode === 'sn' ? 'SN' : 'MAC'} 认证，但白名单里没有这台 AP（${key || '未知 ' + (ac.mode === 'sn' ? 'SN' : 'MAC')}）`, ac };
    }
    return null;
  }
  const AP_FIX = {
    REPORTED_OFFLINE: '在 AC 上 display ap all 看离线原因，检查 AP 供电与上联。',
    NO_AC: '拓扑里加一台 AC（或开启 AC 功能的设备）并配 CAPWAP。', NO_LINK: '检查 AP 上联口与线缆，PoE 供电是否正常。',
    NO_IP: '给 AP 所在 VLAN 配 DHCP 地址池（或中继），或给 AP 配静态地址。',
    NO_AC_ADDR: 'AP 与 AC 跨网段时，在给 AP 分地址的地址池里配 option 43 sub-option 3 ascii <AC 地址>（华为）/ option 43 hex（思科）。',
    AC_NO_SOURCE: 'AC 上 capwap source interface Vlanif<N>（或 capwap source ip-address <地址>）。',
    AC_UNREACHABLE: '打通 AP 管理网段到 AC 源地址的路由，放行 CAPWAP（UDP 5246/5247）。',
    AUTH_FAIL: 'AC 的 wlan 视图下 ap-id <N> ap-mac <AP 的 MAC>（或 ap auth-mode no-auth 先让它上线再加白名单）。'
  };
  function checkWlan(idx, topo, out) {
    const acs = idx.devices.filter(isAc).map((d) => acInfo(idx, d));
    acs.forEach((a) => { if (!a.srcIp) out.push(issue(CODES.WLAN_AC_NO_SOURCE, 'error', a.dev, 'capwap', a.src ? `CAPWAP 源 ${a.src} 不是本机已配地址的接口，AP 都上不了线` : '没有配置 CAPWAP 源接口，AP 都上不了线', AP_FIX.AC_NO_SOURCE)); });
    idx.devices.filter(isAp).forEach((ap) => {
      const r = apOffline(idx, topo, ap, acs);
      if (r) out.push(issue(CODES.WLAN_AP_OFFLINE, 'error', ap, 'capwap', `AP 未上线：${r.text}`, AP_FIX[r.reason] || '', { reason: r.reason, ac: r.ac ? (r.ac.dev.hostname || r.ac.dev.id) : null, inner: r.inner || null }));
    });
  }

  // ---- DHCP 地址池耗尽预警 ----
  function poolCapacity(pl) {
    const p = C.toPrefix(pl.mask);
    if (!C.isValidIp(pl.network) || p == null || p > 30) return null;
    const base = (C.ipToInt(pl.network) >>> 0), size = Math.pow(2, 32 - p);
    const first = base + 1, last = base + size - 2;
    const used = new Set();
    const mark = (ip) => { if (C.isValidIp(ip)) { const n = C.ipToInt(ip) >>> 0; if (n >= first && n <= last) used.add(n); } };
    mark(pl.gateway);
    (Array.isArray(pl.excluded) ? pl.excluded : []).forEach((e) => {
      if (typeof e === 'string') mark(e);
      else if (e && C.isValidIp(e.start)) { const a = C.ipToInt(e.start) >>> 0, b = C.isValidIp(e.end) ? C.ipToInt(e.end) >>> 0 : a; for (let n = Math.max(a, first); n <= Math.min(b, last) && used.size < 70000; n++) used.add(n); }
    });
    return Math.max(0, last - first + 1 - used.size);
  }
  function checkPools(idx, topo, out, opts) {
    const warnPct = Number.isFinite(opts.dhcpWarnPct) && opts.dhcpWarnPct > 0 && opts.dhcpWarnPct <= 100 ? opts.dhcpWarnPct : 80;
    // 还没拿到地址的 DHCP 客户端会落到哪个池（用 DHCP 推演）
    const demand = new Map();
    if (T) idx.devices.filter((d) => C.isHost(d) && (d.ports || []).some((p) => p && p.dhcp === true && !C.isValidIp(p.ip))).forEach((h) => {
      const r = T.diagnoseDhcp(topo, { src: h.id });
      if (r && r.ok && r.obtained) { const k = r.server.deviceId + '\u0000' + r.pool; demand.set(k, (demand.get(k) || 0) + 1); }
    });
    idx.devices.forEach((d) => {
      const dh = d.dhcp && typeof d.dhcp === 'object' ? d.dhcp : null;
      if (!dh || !Array.isArray(dh.pools)) return;
      const leases = Array.isArray(dh.leases) ? dh.leases.filter(Boolean) : [];
      dh.pools.forEach((pl) => {
        if (!pl || typeof pl !== 'object') return;
        const cap = poolCapacity(pl);
        if (cap == null) return;
        const used = leases.filter((l) => l.poolName === pl.name).length + (Array.isArray(pl.leases) ? pl.leases.filter(Boolean).length : 0);
        const wait = demand.get(d.id + '\u0000' + pl.name) || 0;
        const need = used + wait;
        const pct = cap === 0 ? 100 : Math.round(need / cap * 1000) / 10;
        const extra = { pool: pl.name || null, capacity: cap, used, waiting: wait, usagePct: pct, free: Math.max(0, cap - need) };
        const fix = '扩大地址池（network 掩码调小一位）、缩短租期（lease day 0 hour 8）、清理不用的 excluded-ip-address，或把用户分到多个 VLAN / 地址池。';
        if (need > cap || (cap === 0)) out.push(issue(CODES.DHCP_POOL_EXHAUSTED, 'error', d, 'ip pool ' + (pl.name || ''), `地址池 ${pl.name || ''} 可分配 ${cap} 个，已分配 ${used}，还有 ${wait} 台在等地址，${need > cap ? '会有 ' + (need - cap) + ' 台拿不到' : '已经用完'}`, fix, extra));
        else if (need >= cap) out.push(issue(CODES.DHCP_POOL_EXHAUSTED, 'error', d, 'ip pool ' + (pl.name || ''), `地址池 ${pl.name || ''} 的 ${cap} 个地址已全部用完，新设备拿不到地址`, fix, extra));
        else if (pct >= warnPct) out.push(issue(CODES.DHCP_POOL_LOW, 'warn', d, 'ip pool ' + (pl.name || ''), `地址池 ${pl.name || ''} 使用率 ${pct}%（${need}/${cap}），只剩 ${cap - need} 个`, fix, extra));
      });
    });
  }

  // ---- 接口错误计数 ----
  //   port.counters = { inPackets?, outPackets?, inErrors?, outErrors?, crc?, flaps? }（新可选字段），以及第四批 cable.fault 'crc'/'flapping'
  function checkIfErrors(idx, out, opts) {
    const errPct = Number.isFinite(opts.ifErrorPct) && opts.ifErrorPct > 0 ? opts.ifErrorPct : 1;
    const warnPct = errPct / 10;
    idx.devices.forEach((d) => (d.ports || []).forEach((p) => {
      if (!p || typeof p !== 'object') return;
      const c = p.counters && typeof p.counters === 'object' ? p.counters : {};
      const n = (k) => (Number.isFinite(+c[k]) && +c[k] > 0 ? +c[k] : 0);
      const errs = n('inErrors') + n('outErrors') + n('crc');
      const pk = n('inPackets') + n('outPackets');
      const peer = idx.peerOf(d, p);
      const flt = peer ? C.cableFault(peer.cable) : null;
      const hint = peer && p.duplex && peer.port.duplex && p.duplex !== peer.port.duplex ? `两端双工不一致（${p.duplex} / ${peer.port.duplex}），` : peer && p.speed && peer.port.speed && String(p.speed) !== String(peer.port.speed) ? `两端速率不一致（${p.speed} / ${peer.port.speed}），` : '';
      const fix = hint + '检查线缆/光模块/光功率，换线或换口；两端速率双工都设 auto 或强制一致；display interface 看 CRC、Input errors 是否还在涨。';
      if (errs > 0 || flt === 'crc') {
        const pct = pk > 0 ? Math.round(errs / pk * 10000) / 100 : null;
        const extra = { errors: errs, crc: n('crc'), packets: pk, errorPct: pct };
        if (pct != null && pct >= errPct) out.push(issue(CODES.IF_ERRORS_HIGH, 'error', d, p.name, `${p.name} 错包率 ${pct}%（${errs}/${pk}），链路质量很差，业务会明显丢包`, fix, extra));
        else if ((pct != null && pct >= warnPct) || n('crc') >= 100 || (pk === 0 && errs >= 100) || flt === 'crc') out.push(issue(CODES.IF_ERRORS_HIGH, 'warn', d, p.name, `${p.name} 错包偏多（${errs} 个${pct != null ? '，错包率 ' + pct + '%' : ''}${flt === 'crc' ? '，链路标记为 CRC 错包' : ''}）`, fix, extra));
      }
      const flaps = n('flaps');
      if (flaps >= 5 || flt === 'flapping') out.push(issue(CODES.IF_FLAPPING, 'warn', d, p.name, `${p.name} 链路频繁震荡${flaps ? '（' + flaps + ' 次 up/down）' : ''}，路由协议和 STP 会跟着反复收敛`, hint + '查线缆、光模块和对端端口；可配 carrier up-hold-time 抑制震荡，或开 BFD 快速切换。', { flaps }));
    }));
  }

  /* ================= 第六批：端口安全、风暴控制、光模块收光 ================= */
  // 接入口：交换机上非 trunk/路由口、对端是终端（PC/Server/AP）
  function edgePorts(idx, d) {
    if (!C.isSwitch(d)) return [];
    return (d.ports || []).filter((p) => p && p.mode !== 'trunk' && p.mode !== 'routed' && p.trunkId == null && (() => { const pr = idx.peerOf(d, p); return pr && C.isHost(pr.device); })());
  }
  // 端口安全：引擎字段 port.portSec = { enabled, maxMac }，或 port.portSecurity、接口下 port-security enable / switchport port-security；开了 802.1X 也算有接入控制
  function portSecOf(d, p) {
    const ps = p.portSec && typeof p.portSec === 'object' ? p.portSec : p.portSecurity && typeof p.portSecurity === 'object' ? p.portSecurity : null;
    const lines = C.ifcLines(d, p.name);
    const on = (ps && ps.enabled === true) || p.portSecurity === true || lines.some((l) => /^port-security enable$|^switchport port-security$/i.test(l));
    let max = ps && Number.isFinite(+ps.maxMac) ? +ps.maxMac : null;
    lines.forEach((l) => { const m = /^(?:port-security max-mac-num|switchport port-security maximum) (\d+)/i.exec(l); if (m) max = +m[1]; });
    return { on, max };
  }
  function dot1xOn(d, p) { return p.dot1x === true || (p.dot1x && typeof p.dot1x === 'object' && p.dot1x.enabled !== false) || C.ifcLines(d, p.name).some((l) => /^dot1x enable$|^authentication dot1x/i.test(l)); }
  function checkPortSecurity(idx, out, opts) {
    const required = opts.portSecurity === 'required';
    idx.devices.forEach((d) => {
      const eps = edgePorts(idx, d);
      if (!eps.length) return;
      const st = eps.map((p) => ({ p, ps: portSecOf(d, p), dx: dot1xOn(d, p) }));
      const protectedN = st.filter((x) => x.ps.on || x.dx).length;
      st.forEach((x) => {
        const peer = idx.peerOf(d, x.p).device;
        if (x.ps.on && x.ps.max != null && x.ps.max > 16) out.push(issue(CODES.PORT_SECURITY_MAX_HIGH, 'info', d, x.p.name, `${x.p.name} 开了端口安全，但允许 ${x.ps.max} 个 MAC，几乎起不到限制作用`, '接入口一般 port-security max-mac-num 1~4（接 IP 电话 + PC 时 2）。', { maxMac: x.ps.max }));
        if (x.ps.on || x.dx) return;
        if (required || (protectedN > 0)) out.push(issue(CODES.PORT_SECURITY_DISABLED, 'warn', d, x.p.name,
          `接入口 ${x.p.name}（接 ${peer.hostname || peer.id}）没开端口安全${required ? '' : `，同交换机已有 ${protectedN} 个接入口开了`}，私接交换机 / 仿冒 MAC 不受限制`,
          '接口下 port-security enable、port-security max-mac-num 1、port-security protect-action restrict（思科 switchport port-security …），需要固定终端再加 port-security mac-address sticky。', { peer: peer.hostname || peer.id }));
      });
    });
  }
  function checkStormControl(idx, out, opts) {
    const required = opts.stormControl === 'required';
    idx.devices.forEach((d) => {
      if (!C.isSwitch(d)) return;
      const stpOff = !!(d.stp && (d.stp.disabled || d.stp.enabled === false));
      const swLinks = (d.ports || []).filter((p) => { const pr = p && idx.peerOf(d, p); return pr && C.isSwitch(pr.device) && !p.shutdown; });
      if (stpOff && swLinks.length >= 2 && !swLinks.some((p) => C.stormControlOf(d, p))) {
        out.push(issue(CODES.STORM_CONTROL_MISSING, 'warn', d, swLinks.map((p) => p.name).join(','), `关了 STP，又有 ${swLinks.length} 条交换机互联链路，却没配风暴控制：一旦成环广播会把链路打满`,
          '接口下 storm-control broadcast min-rate 1000 max-rate 2000（或 cir），组播 / 未知单播同理；能开 STP 就开 STP。', { ports: swLinks.map((p) => p.name), reason: 'STP_OFF' }));
      }
      const eps = edgePorts(idx, d);
      const withSc = eps.filter((p) => C.stormControlOf(d, p)).length;
      eps.forEach((p) => {
        if (C.stormControlOf(d, p)) return;
        if (required) out.push(issue(CODES.STORM_CONTROL_MISSING, 'warn', d, p.name, `接入口 ${p.name} 没配风暴控制，终端环路或中毒时广播会扩散到整个 VLAN`, '接口下 storm-control broadcast min-rate <pps> max-rate <pps>（华为 S 系列）/ storm-control broadcast level <百分比>（思科）。', { reason: 'REQUIRED' }));
        else if (withSc > 0) out.push(issue(CODES.STORM_CONTROL_MISSING, 'info', d, p.name, `接入口 ${p.name} 没配风暴控制，同交换机其它 ${withSc} 个接入口配了，配置不一致`, '和其它接入口保持一致：storm-control broadcast …。', { reason: 'INCONSISTENT' }));
      });
    });
  }
  // 光模块：port.transceiver = { present?, type?, wavelength?, rxPower?(dBm), txPower?, rxLow?, rxHigh? }（新可选字段）；第四批 cable.fault 'optic-down' 视为无光
  const OPTIC_RANGE = { SR: [-11.1, 2.4], LR: [-14.4, 0.5], ER: [-15.8, -1], ZR: [-24, -7], SX: [-17, 0], LX: [-19, -3], BIDI: [-14, 0.5] };
  function opticRange(t) {
    const k = Object.keys(OPTIC_RANGE).find((x) => new RegExp(x, 'i').test(String(t.type || '')));
    const def = k ? OPTIC_RANGE[k] : [-14, 0.5];
    return [Number.isFinite(+t.rxLow) && t.rxLow !== null && t.rxLow !== '' ? +t.rxLow : def[0], Number.isFinite(+t.rxHigh) && t.rxHigh !== null && t.rxHigh !== '' ? +t.rxHigh : def[1]];
  }
  function checkOptics(idx, out) {
    const seenMis = new Set();
    idx.devices.forEach((d) => (d.ports || []).forEach((p) => {
      if (!p || typeof p !== 'object') return;
      const t = p.transceiver && typeof p.transceiver === 'object' ? p.transceiver : null;
      const pr = idx.peerOf(d, p);
      const flt = pr ? C.cableFault(pr.cable) : null;
      if (!t && flt !== 'optic-down') return;
      if (p.shutdown) return;
      if (flt === 'optic-down' || (t && t.present !== false && t.rxPower != null && Number.isFinite(+t.rxPower) && +t.rxPower <= -40)) {
        out.push(issue(CODES.OPTIC_NO_LIGHT, 'error', d, p.name, `${p.name} 光模块收不到光${t && t.rxPower != null ? `（收光 ${t.rxPower} dBm）` : ''}，链路不通`, '查光纤是否插反（收发交叉）、断纤或脏污，对端光模块是否在发光（display transceiver interface 看 TX），必要时换模块或跳纤。', { rxPower: t ? t.rxPower : null }));
        return;
      }
      if (!t || t.present === false) return;
      const [lo, hi] = opticRange(t);
      const rx = t.rxPower != null && t.rxPower !== '' && Number.isFinite(+t.rxPower) ? +t.rxPower : null;
      if (rx != null) {
        const extra = { rxPower: rx, rxLow: lo, rxHigh: hi, type: t.type || null };
        if (rx < lo) out.push(issue(CODES.OPTIC_RX_LOW, 'error', d, p.name, `${p.name} 收光 ${rx} dBm，低于下限 ${lo} dBm，会大量误码甚至断链`, '清洁光纤端面和法兰，检查弯折与熔接点，距离过长就换更长距的模块（如 SR→LR）。', extra));
        else if (rx < lo + 2) out.push(issue(CODES.OPTIC_RX_LOW, 'warn', d, p.name, `${p.name} 收光 ${rx} dBm，距下限 ${lo} dBm 不到 2 dB，余量不足`, '清洁光纤端面，检查跳纤与配线架，留出至少 2~3 dB 余量。', extra));
        else if (rx > hi) out.push(issue(CODES.OPTIC_RX_HIGH, rx > hi + 3 ? 'error' : 'warn', d, p.name, `${p.name} 收光 ${rx} dBm，高于上限 ${hi} dBm（过载），可能误码并损伤接收端`, '短距离用了长距模块时加光衰减器，或换成匹配距离的模块。', extra));
      }
      if (pr && pr.port.transceiver && typeof pr.port.transceiver === 'object') {
        const u = pr.port.transceiver, k = [d.id + p.name, pr.device.id + pr.port.name].sort().join('|');
        const diffType = t.type && u.type && String(t.type).toUpperCase() !== String(u.type).toUpperCase();
        const diffWl = t.wavelength != null && u.wavelength != null && +t.wavelength !== +u.wavelength && !/bidi/i.test(String(t.type || '') + String(u.type || ''));
        if ((diffType || diffWl) && !seenMis.has(k)) { seenMis.add(k); out.push(issue(CODES.OPTIC_MISMATCH, 'warn', d, p.name, `${p.name} 与对端 ${pr.device.hostname || pr.device.id} ${pr.port.name} 的光模块不匹配（${t.type || '?'}${t.wavelength ? ' ' + t.wavelength + 'nm' : ''} / ${u.type || '?'}${u.wavelength ? ' ' + u.wavelength + 'nm' : ''}）`, '两端换成同类型、同波长的光模块（单模配单模、多模配多模）。', { peer: pr.device.hostname || pr.device.id })); }
      }
    }));
  }

  /* ================= 第七批：配置未保存（补充）、软件版本、电源/风扇 ================= */
  // 新可选字段：dev.unsavedSince / dev.savedAt / dev.lastChangeAt（ISO 时间或毫秒）；dev.startup = { current, next }（启动配置文件名）；dev.backup = { lastAt?, enabled? }
  //            dev.version = { software, patch?, releaseDate?, eol?, eos? } 或 dev.version 字符串；dev.model（同型号比对）
  //            dev.hardware = { power: [{ slot, state }], fans: [{ id, state, speed? }], temperature: { current, warn?, alarm? }, powerSlots? }
  const toMs = (x) => { if (x == null || x === '') return null; if (typeof x === 'number') return x; const t = Date.parse(String(x)); return Number.isFinite(t) ? t : null; };
  function nowMs(opts) { const t = toMs(opts.now); return t != null ? t : Date.now(); }
  function checkSavedMore(idx, out, opts) {
    const now = nowMs(opts), hrs = Number.isFinite(+opts.unsavedHours) && opts.unsavedHours !== null ? +opts.unsavedHours : 24;
    const backupDays = Number.isFinite(+opts.backupDays) && opts.backupDays !== null ? +opts.backupDays : 30;
    idx.devices.forEach((d) => {
      if (C.isHost(d)) return;
      let since = toMs(d.unsavedSince);
      const sa = toMs(d.savedAt), lc = toMs(d.lastChangeAt);
      if (since == null && lc != null && (sa == null || lc > sa)) since = lc;
      if (since != null && now - since > hrs * 3600e3) {
        const h = Math.floor((now - since) / 3600e3);
        out.push(issue(CODES.CONFIG_UNSAVED_LONG, h > 24 * 7 ? 'error' : 'warn', d, null, `改动已经 ${h >= 48 ? Math.floor(h / 24) + ' 天' : h + ' 小时'}没保存，期间一旦掉电重启，改动全部丢失`, '确认改动无误后立即 save；改完配置养成随手保存的习惯。', { hours: h }));
      }
      const st = d.startup && typeof d.startup === 'object' ? d.startup : null;
      if (st && st.current && st.next && String(st.current) !== String(st.next)) out.push(issue(CODES.CONFIG_STARTUP_MISMATCH, 'warn', d, null, `下次启动将加载 ${st.next}，不是当前运行用的 ${st.current}，重启后配置会变`, '确认下次启动文件：startup saved-configuration <文件名>（思科 boot config），或先 save 到当前文件。', { current: st.current, next: st.next }));
      if (opts.backup === 'required' || (d.backup && typeof d.backup === 'object')) {
        const b = d.backup && typeof d.backup === 'object' ? d.backup : {};
        const last = toMs(b.lastAt);
        if (b.enabled === false || last == null) out.push(issue(CODES.CONFIG_NO_BACKUP, 'info', d, null, '没有配置备份记录，设备损坏或误删配置时无法恢复', '定期把配置备份到 FTP/TFTP 或网管（如 set save-configuration backup-to-server），或手工导出。'));
        else if (now - last > backupDays * 864e5) out.push(issue(CODES.CONFIG_NO_BACKUP, 'info', d, null, `最近一次配置备份是 ${Math.floor((now - last) / 864e5)} 天前`, '按变更频率定期备份配置（至少每月一次，变更后立即备份）。', { days: Math.floor((now - last) / 864e5) }));
      }
    });
  }
  // 版本解析：华为 VRP V200R019C10SPC800 → [200,19,10,800]；思科 15.2(4)E10 → [15,2,4,10]；H3C 7.1.070 Release 6555 → [7,1,70,6555]
  function verOf(d) {
    const v = d.version;
    const o = v && typeof v === 'object' ? v : typeof v === 'string' ? { software: v } : null;
    if (!o || !o.software) return null;
    return Object.assign({}, o, { software: String(o.software) });
  }
  function verKey(sw) {
    let m = /V(\d+)R(\d+)(?:C(\d+))?(?:SPC(\d+))?/i.exec(sw);
    if (m) return { family: 'vrp', n: [+m[1], +m[2], +(m[3] || 0), +(m[4] || 0)] };
    m = /(\d+)\.(\d+)\((\d+)\)([A-Z]+)?(\d+)?/i.exec(sw);
    if (m) return { family: 'ios', n: [+m[1], +m[2], +m[3], +(m[5] || 0)] };
    m = /(\d+)\.(\d+)\.(\d+)(?:.*?Release (\d+))?/i.exec(sw);
    if (m) return { family: 'comware', n: [+m[1], +m[2], +m[3], +(m[4] || 0)] };
    return null;
  }
  const cmpN = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x < y ? -1 : 1; } return 0; };
  const VER_BASE = { vrp: 'V200R019C10', ios: '15.2(4)', comware: '7.1.064' };
  function checkVersion(idx, out, opts) {
    const now = nowMs(opts);
    const base = Object.assign({}, VER_BASE, opts.versionBaseline && typeof opts.versionBaseline === 'object' ? opts.versionBaseline : {});
    const maxAge = Number.isFinite(+opts.versionMaxYears) && opts.versionMaxYears !== null ? +opts.versionMaxYears : 5;
    const byModel = new Map();
    idx.devices.forEach((d) => {
      if (C.isHost(d)) return;
      const v = verOf(d); if (!v) return;
      const k = verKey(v.software);
      if (d.model) { const key = String(d.model); if (!byModel.has(key)) byModel.set(key, []); byModel.get(key).push({ d, v }); }
      if (v.eol === true || (v.eos && toMs(v.eos) != null && toMs(v.eos) < now)) {
        out.push(issue(CODES.VERSION_EOL, 'error', d, null, `软件版本 ${v.software} 已停止维护（EOL/EOS），不再有安全补丁`, '升级到厂商仍在维护的推荐版本（查官网生命周期公告），升级前备份配置。', { software: v.software }));
        return;
      }
      const b = k && base[k.family] ? verKey(base[k.family]) : null;
      const rel = toMs(v.releaseDate);
      const tooOld = !!b && cmpN(k.n, b.n) < 0;
      const aged = rel != null && now - rel > maxAge * 365.25 * 864e5;
      if (tooOld || aged) out.push(issue(CODES.VERSION_OLD, 'warn', d, null, `软件版本 ${v.software} 过旧${tooOld ? `（低于基线 ${base[k.family]}）` : ''}${aged ? `（发布已超过 ${maxAge} 年）` : ''}，可能有已知漏洞或缺新特性`, '规划升级到厂商推荐版本（先在测试设备验证，再分批升级，保留回退版本）。', { software: v.software, baseline: tooOld ? base[k.family] : null }));
      if (k && k.family === 'vrp' && v.patch === null) out.push(issue(CODES.PATCH_MISSING, 'info', d, null, `软件版本 ${v.software} 没有加载补丁`, '加载与版本配套的最新补丁（patch load <补丁文件> all run）。', { software: v.software }));
    });
    byModel.forEach((list, model) => {
      const vs = [...new Set(list.map((x) => x.v.software))];
      if (vs.length < 2) return;
      list.forEach((x) => out.push(issue(CODES.VERSION_INCONSISTENT, 'info', x.d, null, `同型号 ${model} 的设备软件版本不一致（${vs.join(' / ')}），运维和排障成本高`, '同型号设备统一到同一个推荐版本。', { model, versions: vs })));
    });
  }
  const BAD = /^(abnormal|fault|failed|failure|error|down|alarm|off|unsupply|no ?supply)$/i;
  function checkHardware(idx, out) {
    idx.devices.forEach((d) => {
      const h = d.hardware && typeof d.hardware === 'object' ? d.hardware : null;
      if (!h) return;
      const pw = Array.isArray(h.power) ? h.power.filter((x) => x && typeof x === 'object') : [];
      const okP = pw.filter((x) => /^(normal|ok|supply|on)$/i.test(String(x.state || ''))), badP = pw.filter((x) => BAD.test(String(x.state || '')));
      badP.forEach((x) => out.push(issue(CODES.POWER_FAULT, okP.length ? 'warn' : 'error', d, `PWR${x.slot != null ? x.slot : ''}`, `电源 ${x.slot != null ? x.slot : ''} 状态 ${x.state}${okP.length ? `，还剩 ${okP.length} 个电源在供电，已失去冗余` : '，没有正常电源'}`, '检查电源线和供电回路（PDU、空开），确认电源模块插紧；模块故障就更换同型号电源（支持热插拔）。', { slot: x.slot != null ? x.slot : null, state: x.state })));
      const slots = Number.isFinite(+h.powerSlots) && h.powerSlots !== null ? +h.powerSlots : null;
      if (!badP.length && okP.length === 1 && (slots == null ? pw.length >= 2 : slots >= 2)) out.push(issue(CODES.POWER_NO_REDUNDANCY, 'warn', d, null, `只有 1 个电源在工作${pw.length > 1 ? '（其余槽位不在位）' : ''}，没有电源冗余`, '补齐第二个电源并接到不同供电回路（A/B 路）。'));
      const fans = Array.isArray(h.fans) ? h.fans.filter((x) => x && typeof x === 'object') : [];
      const badF = fans.filter((x) => BAD.test(String(x.state || '')) || /^absent$/i.test(String(x.state || '')));
      if (badF.length) {
        const all = badF.length === fans.length;
        out.push(issue(CODES.FAN_FAULT, all ? 'error' : 'warn', d, badF.map((x) => `FAN${x.id != null ? x.id : ''}`).join(','), `${all ? '全部' : badF.length + ' 个'}风扇异常（${badF.map((x) => (x.id != null ? x.id : '?') + ':' + x.state).join('、')}）${all ? '，设备会过热保护甚至宕机' : '，散热能力下降'}`, '检查风扇模块是否在位、插紧，清理防尘网；故障风扇尽快更换（多数机型支持热插拔，换前确认时间窗）。', { fans: badF.map((x) => ({ id: x.id != null ? x.id : null, state: x.state })) }));
      }
      const t = h.temperature && typeof h.temperature === 'object' ? h.temperature : null;
      if (t && Number.isFinite(+t.current) && t.current !== null && t.current !== '') {
        const warnT = Number.isFinite(+t.warn) && t.warn !== null ? +t.warn : 60, alarmT = Number.isFinite(+t.alarm) && t.alarm !== null ? +t.alarm : 75;
        if (+t.current >= alarmT) out.push(issue(CODES.TEMP_HIGH, 'error', d, null, `温度 ${t.current}℃，已超过告警门限 ${alarmT}℃`, '检查机房空调、风扇和风道（前后进出风是否被挡），必要时降低负载或关机检修。', { current: +t.current }));
        else if (+t.current >= warnT) out.push(issue(CODES.TEMP_HIGH, 'warn', d, null, `温度 ${t.current}℃，超过预警门限 ${warnT}℃`, '检查风扇与风道，确认机房温度。', { current: +t.current }));
      }
    });
  }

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
    // 第二批规则：opts.rules2 === false 时关闭（向后兼容：只看第一批结果）
    if (opts.rules2 !== false) {
      idx.devices.forEach((d) => { checkSsh(d, issues); checkTelnet(d, issues); });
      checkStp(idx, issues);
      checkDhcp(idx, issues);
    }
    // 第四批规则：opts.rules4 === false 时关闭；rules2:false（只看第一批）也一并关闭
    if (opts.rules4 !== false && opts.rules2 !== false) idx.devices.forEach((d) => checkMgmt(idx, d, issues));
    // 第五批规则：opts.rules5 === false 时关闭；rules2:false 也一并关闭
    if (opts.rules5 !== false && opts.rules2 !== false) {
      const t = { devices: idx.devices, cables: idx.cables };
      checkWlan(idx, t, issues);
      checkPools(idx, t, issues, opts);
      checkIfErrors(idx, issues, opts);
    }
    // 第七批规则：opts.rules7 === false 时关闭；rules2:false 也一并关闭
    if (opts.rules7 !== false && opts.rules2 !== false) {
      if (opts.checkSaved !== false) checkSavedMore(idx, issues, opts);
      checkVersion(idx, issues, opts);
      checkHardware(idx, issues);
    }
    // 第六批规则：opts.rules6 === false 时关闭；rules2:false 也一并关闭
    if (opts.rules6 !== false && opts.rules2 !== false) {
      checkPortSecurity(idx, issues, opts);
      checkStormControl(idx, issues, opts);
      checkOptics(idx, issues);
    }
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
