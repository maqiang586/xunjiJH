/* NEX_L2SEC · 二层安全纯判定模块（小哈 2026-12-28，七批队列第 3 批 R21）· Copyright (c) 2026 MQ
 * 端口安全 / DHCP Snooping / ARP 检测（DAI）/ IP Source Guard 的「给定配置 + 状态 + 一个帧 → 动作」判定，外加配置校验与三家命令对照。
 * 不接引擎、不改转发（主体归 H）；状态（已学 MAC、绑定表）由调用方持有并传入，函数返回新状态与动作，不改入参。
 * 时间由调用方传入虚拟秒 now；不读墙钟、无随机。每个缺省值 / 命令带 basis：'doc' 厂商文档常见值（本批未取原文逐字核对）｜'inferred' 推断。 */
(function (root) {
  'use strict';
  function vendorOf(v) { v = String(v || '').toLowerCase(); return /h3c|comware/.test(v) ? 'h3c' : /cisco|ios/.test(v) ? 'cisco' : 'huawei'; }
  var MAC_RE = /^([0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}|([0-9a-f]{2}:){5}[0-9a-f]{2}|[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4})$/i;
  function normMac(m) { var h = String(m || '').toLowerCase().replace(/[^0-9a-f]/g, ''); return h.length === 12 ? h.replace(/(....)(....)(....)/, '$1-$2-$3') : null; }
  function validIp(s) { var p = String(s || '').split('.'); return p.length === 4 && p.every(function (x) { return /^\d{1,3}$/.test(x) && +x <= 255; }); }

  /* ---------- 缺省值 ---------- */
  var DEFAULTS = {
    huawei: { maxMac: 1, maxRange: [1, 4096], violation: 'restrict', violations: ['protect', 'restrict', 'shutdown'], basis: 'doc' },
    h3c:    { maxMac: null, maxRange: [1, 2147483647], violation: 'blockmac', violations: ['blockmac', 'disableport', 'disableport-temporarily'], basis: 'doc' },
    cisco:  { maxMac: 1, maxRange: [1, 8192], violation: 'shutdown', violations: ['protect', 'restrict', 'shutdown'], basis: 'doc' }
  };
  /* 三家命令对照（功能 → 命令）；basis 同上。仅作格式对照，不当真机原文。 */
  var COMMANDS = [
    { feature: '开启端口安全', huawei: 'port-security enable', h3c: 'port-security enable（全局）+ port-security port-mode secure', cisco: 'switchport port-security', basis: 'doc' },
    { feature: '最大 MAC 数', huawei: 'port-security max-mac-num <n>', h3c: 'port-security max-mac-count <n>', cisco: 'switchport port-security maximum <n>', basis: 'doc' },
    { feature: '违规动作', huawei: 'port-security protect-action { protect | restrict | shutdown }', h3c: 'port-security intrusion-mode { blockmac | disableport | disableport-temporarily }', cisco: 'switchport port-security violation { protect | restrict | shutdown }', basis: 'doc' },
    { feature: '粘滞 MAC', huawei: 'port-security mac-address sticky', h3c: 'port-security mac-address security sticky <mac> vlan <v>', cisco: 'switchport port-security mac-address sticky', basis: 'doc' },
    { feature: 'DHCP Snooping 开启', huawei: 'dhcp snooping enable（全局与 VLAN/接口）', h3c: 'dhcp snooping enable', cisco: 'ip dhcp snooping + ip dhcp snooping vlan <v>', basis: 'doc' },
    { feature: 'DHCP 信任口', huawei: 'dhcp snooping trusted', h3c: 'dhcp snooping trust', cisco: 'ip dhcp snooping trust', basis: 'doc' },
    { feature: 'ARP 检测（DAI）', huawei: 'arp anti-attack check user-bind enable', h3c: 'arp detection enable（VLAN 视图）', cisco: 'ip arp inspection vlan <v>', basis: 'doc' },
    { feature: 'ARP 检测信任口', huawei: '（信任 DHCP Snooping 信任口，另有 arp trust 视型号）', h3c: 'arp detection trust', cisco: 'ip arp inspection trust', basis: 'inferred' },
    { feature: 'IP Source Guard', huawei: 'ip source check user-bind enable', h3c: 'ip verify source ip-address mac-address', cisco: 'ip verify source [port-security]', basis: 'doc' }
  ];

  /* ---------- 配置校验 ----------
   * cfg = { vendor, portSecurity:{ enable, max, violation, sticky, staticMacs:[mac] }, dhcpSnooping:{ enable, vlans:[v], trusted:bool },
   *         dai:{ enable, trusted:bool }, ipsg:{ enable, mode:'ip'|'ip-mac' } }  → { ok, errors:[{code,msg}], cfg: 补全缺省后的配置 } */
  function checkConfig(c) {
    c = c || {}; if (c._checked) return { ok: true, errors: [], warnings: [], cfg: c };
    var v = vendorOf(c.vendor), d = DEFAULTS[v], E = [], out = { vendor: v, _checked: true };
    var ps = c.portSecurity || {}, o = { enable: !!ps.enable, sticky: !!ps.sticky, staticMacs: [] };
    o.max = ps.max == null ? d.maxMac : ps.max;
    if (ps.max != null && (typeof ps.max !== 'number' || ps.max % 1 || ps.max < d.maxRange[0] || ps.max > d.maxRange[1])) E.push({ code: 'E_MAX', msg: '最大 MAC 数取值 ' + d.maxRange[0] + '–' + d.maxRange[1] + '，收到 ' + ps.max });
    o.violation = ps.violation || d.violation;
    if (d.violations.indexOf(o.violation) < 0) E.push({ code: 'E_VIOLATION', msg: v + ' 违规动作只能是 ' + d.violations.join(' / ') + '，收到 ' + o.violation });
    (ps.staticMacs || []).forEach(function (m) { var n = normMac(m); if (!n || !MAC_RE.test(String(m))) E.push({ code: 'E_MAC', msg: 'MAC 格式错误：' + m }); else if (parseInt(n.slice(0, 2), 16) & 1) E.push({ code: 'E_MAC', msg: '不能是组播 MAC：' + m }); else o.staticMacs.push(n); });
    if (o.max != null && o.staticMacs.length > o.max) E.push({ code: 'E_STATIC_OVER', msg: '静态安全 MAC ' + o.staticMacs.length + ' 个，超过最大数 ' + o.max });
    if (o.enable && o.max == null && v === 'h3c') o.max = Infinity; // H3C 不配 max-mac-count 时不限（推断）
    out.portSecurity = o;
    var ds = c.dhcpSnooping || {}; out.dhcpSnooping = { enable: !!ds.enable, vlans: (ds.vlans || []).slice(), trusted: !!ds.trusted };
    (ds.vlans || []).forEach(function (x) { if (!(x >= 1 && x <= 4094) || x % 1) E.push({ code: 'E_VLAN', msg: 'VLAN 取值 1–4094，收到 ' + x }); });
    var da = c.dai || {}; out.dai = { enable: !!da.enable, trusted: da.trusted == null ? !!ds.trusted : !!da.trusted };
    var ig = c.ipsg || {}; out.ipsg = { enable: !!ig.enable, mode: ig.mode || 'ip-mac' };
    if (['ip', 'ip-mac'].indexOf(out.ipsg.mode) < 0) E.push({ code: 'E_IPSG_MODE', msg: 'IPSG 模式只能是 ip / ip-mac' });
    if ((out.dai.enable || out.ipsg.enable) && !out.dhcpSnooping.enable) E.push({ code: 'W_NO_BINDING_SRC', msg: '未开 DHCP Snooping：DAI / IPSG 只能靠静态绑定表，动态用户会被丢弃', warn: true });
    var errs = E.filter(function (e) { return !e.warn; });
    return { ok: errs.length === 0, errors: errs, warnings: E.filter(function (e) { return e.warn; }), cfg: out };
  }

  /* ---------- 端口安全判定 ----------
   * portSecurity(cfg, state, frame, now) → { action, learn, newState, log?, errDisable?, counters }
   *   state = { macs:[{mac, vlan, sticky, static}], violations:0, errDisabled:false }
   *   frame = { srcMac, vlan }
   *   action：'forward' | 'drop'（protect / blockmac：静默丢）| 'drop-log'（restrict：丢 + 计数 + 告警）| 'err-disable'（shutdown / disableport）| 'drop-port-down'（端口已关） */
  function portSecurity(cfgIn, state, frame, now) {
    var chk = cfgIn && cfgIn._checked ? { ok: true, cfg: cfgIn } : checkConfig(cfgIn);
    if (!chk.ok) return { action: 'error', errors: chk.errors };
    var c = chk.cfg, ps = c.portSecurity, st = clone(state || {}), mac = normMac(frame && frame.srcMac), vlan = (frame && frame.vlan) || 1;
    st.macs = st.macs || []; st.violations = st.violations || 0;
    if (!mac) return { action: 'error', errors: [{ code: 'E_MAC', msg: '源 MAC 格式错误' }] };
    if (!ps.enable) return { action: 'forward', learn: false, newState: st };
    if (st.errDisabled) return { action: 'drop-port-down', learn: false, newState: st };
    ps.staticMacs.forEach(function (m) { if (!st.macs.some(function (x) { return x.mac === m; })) st.macs.push({ mac: m, vlan: vlan, static: true }); });
    if (st.macs.some(function (x) { return x.mac === mac && (x.vlan === vlan || x.static); })) return { action: 'forward', learn: false, newState: st };
    if (st.macs.length < ps.max) { st.macs.push({ mac: mac, vlan: vlan, sticky: ps.sticky, learnedAt: now }); return { action: 'forward', learn: true, newState: st }; }
    st.violations++;
    var va = ps.violation, log = { at: now, mac: mac, vlan: vlan, violation: va, count: st.violations };
    if (va === 'protect' || va === 'blockmac') return { action: 'drop', learn: false, newState: st, counters: { violations: st.violations } };
    if (va === 'restrict') return { action: 'drop-log', learn: false, newState: st, log: log, counters: { violations: st.violations } };
    st.errDisabled = true; st.errReason = va;
    return { action: 'err-disable', learn: false, newState: st, log: log, errDisable: va === 'disableport-temporarily' ? 'temporary' : 'until-recover', counters: { violations: st.violations } };
  }

  /* ---------- DHCP Snooping ----------
   * dhcpSnooping(cfg, bindings, msg, now) → { action:'forward'|'drop', reason?, bindings }
   *   msg = { type:'DISCOVER'|'OFFER'|'REQUEST'|'ACK'|'NAK'|'RELEASE'|'DECLINE', vlan, ingressTrusted:bool, clientMac, yiaddr, lease, port }
   *   服务器侧报文（OFFER/ACK/NAK）只从信任口放行；非信任口来的丢（伪 DHCP 服务器）；ACK 经信任口时建立绑定；RELEASE / DECLINE 删除绑定 */
  var SERVER_MSG = { OFFER: 1, ACK: 1, NAK: 1 };
  function dhcpSnooping(cfg, bindings, msg, now) {
    var c = (cfg && cfg.dhcpSnooping) || {}, b = (bindings || []).slice(), t = String(msg && msg.type || '').toUpperCase();
    if (['DISCOVER', 'OFFER', 'REQUEST', 'ACK', 'NAK', 'RELEASE', 'DECLINE', 'INFORM'].indexOf(t) < 0) return { action: 'error', errors: [{ code: 'E_MSG', msg: '未知 DHCP 报文类型：' + (msg && msg.type) }], bindings: b };
    if (!c.enable || (c.vlans && c.vlans.length && c.vlans.indexOf(msg.vlan || 1) < 0)) return { action: 'forward', reason: 'SNOOPING_OFF', bindings: b };
    if (SERVER_MSG[t] && !msg.ingressTrusted) return { action: 'drop', reason: 'UNTRUSTED_SERVER', bindings: b };
    var mac = normMac(msg.clientMac);
    if (t === 'ACK') {
      if (!mac || !validIp(msg.yiaddr)) return { action: 'drop', reason: 'BAD_ACK', bindings: b };
      b = b.filter(function (x) { return !(x.mac === mac && x.vlan === (msg.vlan || 1)); });
      b.push({ mac: mac, ip: msg.yiaddr, vlan: msg.vlan || 1, port: msg.port, expires: msg.lease > 0 ? now + msg.lease : Infinity, type: 'dhcp' });
    } else if ((t === 'RELEASE' || t === 'DECLINE') && mac) b = b.filter(function (x) { return !(x.mac === mac && x.type === 'dhcp'); });
    return { action: 'forward', bindings: b };
  }
  function liveBindings(b, now) { return (b || []).filter(function (x) { return !(x.expires <= now); }); }

  /* ---------- ARP 检测（DAI） ----------
   * dai(cfg, bindings, arp, now) → { action:'forward'|'drop', reason? }；arp = { senderMac, senderIp, vlan, port, ingressTrusted } */
  function dai(cfg, bindings, arp, now) {
    var c = (cfg && cfg.dai) || {};
    if (!arp || !validIp(arp.senderIp) || !normMac(arp.senderMac)) return { action: 'drop', reason: 'MALFORMED' };
    if (!c.enable) return { action: 'forward', reason: 'DAI_OFF' };
    if (arp.ingressTrusted) return { action: 'forward', reason: 'TRUSTED' };
    var mac = normMac(arp.senderMac), live = liveBindings(bindings, now);
    var hit = live.filter(function (x) { return x.ip === arp.senderIp; });
    if (!hit.length) return { action: 'drop', reason: 'NO_BINDING' };
    var m = hit.filter(function (x) { return x.mac === mac && (x.vlan == null || x.vlan === (arp.vlan || 1)) && (x.port == null || arp.port == null || x.port === arp.port); });
    return m.length ? { action: 'forward' } : { action: 'drop', reason: hit.some(function (x) { return x.mac !== mac; }) ? 'MAC_MISMATCH' : 'PORT_OR_VLAN_MISMATCH' };
  }

  /* ---------- IP Source Guard ----------
   * ipsg(cfg, bindings, pkt, now) → { action, reason? }；pkt = { srcIp, srcMac, vlan, port }；mode 'ip' 只比 IP，'ip-mac' 比 IP+MAC；DHCP 报文本身放行 */
  function ipsg(cfg, bindings, pkt, now) {
    var c = (cfg && cfg.ipsg) || {};
    if (!c.enable) return { action: 'forward', reason: 'IPSG_OFF' };
    if (pkt && pkt.dhcp) return { action: 'forward', reason: 'DHCP' };
    if (!pkt || !validIp(pkt.srcIp)) return { action: 'drop', reason: 'MALFORMED' };
    var live = liveBindings(bindings, now), mac = normMac(pkt.srcMac);
    var ok = live.some(function (x) { return x.ip === pkt.srcIp && (c.mode === 'ip' || x.mac === mac) && (x.vlan == null || x.vlan === (pkt.vlan || 1)) && (x.port == null || pkt.port == null || x.port === pkt.port); });
    return ok ? { action: 'forward' } : { action: 'drop', reason: live.some(function (x) { return x.ip === pkt.srcIp; }) ? 'MISMATCH' : 'NO_BINDING' };
  }

  /* ---------- 违规提示文案（推断版式，未取原文） ---------- */
  function violationText(vendor, log, port) {
    var v = vendorOf(vendor);
    if (v === 'cisco') return { basis: 'inferred', text: '%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ' + log.mac.replace(/-/g, '').replace(/(....)(....)(....)/, '$1.$2.$3') + ' on port ' + port + '.' };
    if (v === 'h3c') return { basis: 'inferred', text: '端口 ' + port + ' 发生入侵（MAC ' + log.mac + '，VLAN ' + log.vlan + '），动作 ' + log.violation };
    return { basis: 'inferred', text: '端口 ' + port + ' 安全 MAC 数超限，非法 MAC ' + log.mac + '（VLAN ' + log.vlan + '），动作 ' + log.violation };
  }
  function clone(o) { return JSON.parse(JSON.stringify(o, function (k, v) { return v === Infinity ? '__inf' : v; }), function (k, v) { return v === '__inf' ? Infinity : v; }); }

  var M = { version: '1.0.0', DEFAULTS: DEFAULTS, COMMANDS: COMMANDS, vendorOf: vendorOf, normMac: normMac, checkConfig: checkConfig, portSecurity: portSecurity,
    dhcpSnooping: dhcpSnooping, liveBindings: liveBindings, dai: dai, ipsg: ipsg, violationText: violationText };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_L2SEC = M;
})(typeof window !== 'undefined' ? window : this);
