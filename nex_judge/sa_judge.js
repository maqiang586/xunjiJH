/* NEX_SA · IKE / IPsec 协商判定与 SA 显示计数 纯判定模块（小哈 2026-12-28，七批队列第 5 批 R17）· Copyright (c) 2026 MQ
 * 给定两端配置，判定协商停在哪一阶段、原因是什么、协商结果（算法 / DH / 生存期 / SPI），以及 SA 计数随报文增长与三家显示版式。
 * 只做判定：不建 SA、不改引擎 dev.ipsec（主体归 H）。fromEngine(dev) 只读引擎已有的 ipsec 配置做适配。
 * 不做真实密码学：SPI、指纹用确定性 FNV-1a 哈希算出，明确标为模拟值。不读墙钟、无随机。缺省值与版式带 basis（doc / inferred）。 */
(function (root) {
  'use strict';
  function vendorOf(v) { v = String(v || '').toLowerCase(); return /h3c|comware/.test(v) ? 'h3c' : /cisco|ios/.test(v) ? 'cisco' : 'huawei'; }
  function fnv(s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function hex8(n) { return ('00000000' + (n >>> 0).toString(16)).slice(-8); }
  function validIp(s) { var p = String(s || '').split('.'); return p.length === 4 && p.every(function (x) { return /^\d{1,3}$/.test(x) && +x <= 255; }); }

  var ENC = ['des', '3des', 'aes-128', 'aes-192', 'aes-256'], HASH = ['md5', 'sha1', 'sha2-256', 'sha2-384', 'sha2-512'], DH = [1, 2, 5, 14, 15, 16, 19, 20, 21];
  var WEAK = { des: 1, '3des': 1, md5: 1, sha1: 1, 1: 1, 2: 1, 5: 1 };
  /* 缺省（未配置时补全）——basis inferred：各家缺省 IKE 提议随版本变化，本批未取原文 */
  var DEFAULTS = {
    huawei: { ike: { enc: 'aes-256', hash: 'sha2-256', dh: 14, auth: 'pre-share', lifetime: 86400 }, ipsec: { lifetime: 3600 }, basis: 'inferred' },
    h3c:    { ike: { enc: 'aes-128', hash: 'sha1', dh: 1, auth: 'pre-share', lifetime: 86400 }, ipsec: { lifetime: 3600 }, basis: 'inferred' },
    cisco:  { ike: { enc: 'des', hash: 'sha1', dh: 1, auth: 'rsa-sig', lifetime: 86400 }, ipsec: { lifetime: 3600 }, basis: 'inferred' }
  };
  /* 阶段（与 RFC 2409 / 7296 的状态名对照；三家显示名见 stateName） */
  var STAGES = ['IDLE', 'PHASE1_SENT', 'PHASE1_AUTH', 'PHASE1_DONE', 'PHASE2_SENT', 'ESTABLISHED'];

  /** 补全缺省并校验一端配置。cfg = { vendor, local, peer, version:1|2, mode:'main'|'aggressive', ike:[{enc,hash,dh,auth,lifetime}], psk,
   *    ipsec:{ transforms:[{proto:'esp'|'ah', enc, auth}], pfs, mode:'tunnel'|'transport', lifetime }, acl:[{src,srcWild,dst,dstWild}] } */
  function check(cfg) {
    cfg = cfg || {}; var v = vendorOf(cfg.vendor), d = DEFAULTS[v], E = [], W = [];
    var o = { vendor: v, local: cfg.local, peer: cfg.peer, version: cfg.version || 1, mode: cfg.mode || 'main', psk: cfg.psk == null ? null : String(cfg.psk) };
    if (!validIp(o.local)) E.push({ code: 'E_LOCAL', msg: '本端地址非法：' + cfg.local });
    if (!validIp(o.peer)) E.push({ code: 'E_PEER', msg: '对端地址非法或未配置：' + cfg.peer });
    if ([1, 2].indexOf(o.version) < 0) E.push({ code: 'E_VERSION', msg: 'IKE 版本只能是 1 或 2' });
    o.ike = (cfg.ike && cfg.ike.length ? cfg.ike : [{}]).map(function (p, i) {
      var x = { enc: p.enc || d.ike.enc, hash: p.hash || d.ike.hash, dh: p.dh == null ? d.ike.dh : p.dh, auth: p.auth || (o.psk != null ? 'pre-share' : d.ike.auth), lifetime: p.lifetime == null ? d.ike.lifetime : p.lifetime };
      if (ENC.indexOf(x.enc) < 0) E.push({ code: 'E_ALG', msg: 'IKE 提议 ' + (i + 1) + ' 加密算法不认：' + x.enc });
      if (HASH.indexOf(x.hash) < 0) E.push({ code: 'E_ALG', msg: 'IKE 提议 ' + (i + 1) + ' 认证算法不认：' + x.hash });
      if (DH.indexOf(x.dh) < 0) E.push({ code: 'E_DH', msg: 'IKE 提议 ' + (i + 1) + ' DH 组不认：' + x.dh });
      if (!(x.lifetime >= 60 && x.lifetime <= 604800)) E.push({ code: 'E_LIFETIME', msg: 'IKE SA 生存期 60–604800 秒，收到 ' + x.lifetime });
      if (WEAK[x.enc] || WEAK[x.hash] || WEAK[x.dh]) W.push({ code: 'W_WEAK', msg: 'IKE 提议 ' + (i + 1) + ' 含弱算法（' + [x.enc, x.hash, 'group' + x.dh].filter(function (a) { return WEAK[a] || WEAK[a.replace('group', '')]; }).join(' / ') + '）' });
      return x;
    });
    if (o.ike.some(function (x) { return x.auth === 'pre-share'; }) && !o.psk) E.push({ code: 'E_NO_PSK', msg: '认证方式为预共享密钥但未配置 pre-shared-key' });
    var ip = cfg.ipsec || {};
    o.ipsec = { transforms: (ip.transforms && ip.transforms.length ? ip.transforms : [{ proto: 'esp', enc: 'aes-128', auth: 'sha2-256' }]).map(function (t) { return { proto: t.proto || 'esp', enc: t.proto === 'ah' ? null : (t.enc || 'aes-128'), auth: t.auth || 'sha2-256' }; }),
      pfs: ip.pfs == null ? null : ip.pfs, mode: ip.mode || 'tunnel', lifetime: ip.lifetime == null ? d.ipsec.lifetime : ip.lifetime };
    o.ipsec.transforms.forEach(function (t, i) {
      if (['esp', 'ah'].indexOf(t.proto) < 0) E.push({ code: 'E_ALG', msg: '安全协议只能是 esp / ah' });
      else if (t.proto === 'esp' && ENC.indexOf(t.enc) < 0) E.push({ code: 'E_ALG', msg: 'IPsec 提议 ' + (i + 1) + ' ESP 加密算法不认：' + t.enc });
      if (HASH.indexOf(t.auth) < 0) E.push({ code: 'E_ALG', msg: 'IPsec 提议 ' + (i + 1) + ' 认证算法不认：' + t.auth });
    });
    if (o.ipsec.pfs != null && DH.indexOf(o.ipsec.pfs) < 0) E.push({ code: 'E_DH', msg: 'PFS DH 组不认：' + o.ipsec.pfs });
    if (['tunnel', 'transport'].indexOf(o.ipsec.mode) < 0) E.push({ code: 'E_MODE', msg: '封装模式只能是 tunnel / transport' });
    if (!(o.ipsec.lifetime >= 120 && o.ipsec.lifetime <= 604800)) E.push({ code: 'E_LIFETIME', msg: 'IPsec SA 生存期 120–604800 秒，收到 ' + o.ipsec.lifetime });
    o.acl = (cfg.acl || []).slice();
    if (!o.acl.length) E.push({ code: 'E_NO_ACL', msg: '没有感兴趣流（ACL）' });
    return { ok: E.length === 0, errors: E, warnings: W, cfg: o };
  }

  function sameFlowMirror(a, b) { // a 的感兴趣流必须是 b 的镜像（a.src = b.dst，a.dst = b.src）
    return a.some(function (x) { return b.some(function (y) { return x.src === y.dst && (x.srcWild || '0.0.0.0') === (y.dstWild || '0.0.0.0') && x.dst === y.src && (x.dstWild || '0.0.0.0') === (y.srcWild || '0.0.0.0'); }); });
  }
  /** negotiate(initiator, responder) → { stage, established, reason, code, phase1:{...}, phase2:{...}, steps:[...] }
   * 判定顺序（与协商报文先后一致）：配置合法 → 对端地址互指 → IKE 版本 → 交换模式 → IKE 提议有交集（发起方顺序优先）→ 认证（PSK 相同）
   * → IPsec 提议有交集 → PFS 一致 → 封装模式一致 → 感兴趣流互为镜像 */
  function negotiate(aIn, bIn) {
    var ca = check(aIn), cb = check(bIn), steps = [];
    function stop(stage, code, reason, extra) { var r = { stage: stage, established: false, code: code, reason: reason, steps: steps }; for (var k in extra || {}) r[k] = extra[k]; return r; }
    if (!ca.ok || !cb.ok) return stop('IDLE', 'E_CONFIG', '配置不完整：' + ca.errors.concat(cb.errors).map(function (e) { return e.msg; }).join('；'), { errors: { initiator: ca.errors, responder: cb.errors } });
    var a = ca.cfg, b = cb.cfg;
    if (a.peer !== b.local) return stop('PHASE1_SENT', 'PEER_UNREACHABLE', '发起方的对端地址 ' + a.peer + ' 不是响应方本端地址 ' + b.local + '：没有回应，停在第一阶段发送');
    if (b.peer !== a.local) return stop('PHASE1_SENT', 'PEER_NOT_CONFIGURED', '响应方没有为 ' + a.local + ' 配置 IKE 对端：拒绝协商');
    steps.push('对端地址互指');
    if (a.version !== b.version) return stop('PHASE1_SENT', 'VERSION_MISMATCH', 'IKE 版本不一致（v' + a.version + ' / v' + b.version + '）');
    if (a.version === 1 && a.mode !== b.mode) return stop('PHASE1_SENT', 'MODE_MISMATCH', '第一阶段交换模式不一致（' + a.mode + ' / ' + b.mode + '）');
    var p1 = null;
    for (var i = 0; i < a.ike.length && !p1; i++) for (var j = 0; j < b.ike.length; j++) { var x = a.ike[i], y = b.ike[j]; if (x.enc === y.enc && x.hash === y.hash && x.dh === y.dh && x.auth === y.auth) { p1 = { enc: x.enc, hash: x.hash, dh: x.dh, auth: x.auth, lifetime: Math.min(x.lifetime, y.lifetime), initiatorIdx: i, responderIdx: j }; break; } }
    if (!p1) return stop('PHASE1_SENT', 'NO_PROPOSAL_CHOSEN', 'IKE 提议没有交集（加密 / 认证 / DH 组 / 认证方式需完全一致）', { diff: diffProposals(a.ike[0], b.ike[0]) });
    steps.push('IKE 提议选中 #' + (p1.initiatorIdx + 1));
    if (p1.auth === 'pre-share' && a.psk !== b.psk) return stop('PHASE1_AUTH', 'AUTH_FAILED', '预共享密钥不一致：第一阶段认证失败', { phase1: p1 });
    p1.ikeSpi = { initiator: hex8(fnv('i' + a.local + b.local + p1.enc)) + hex8(fnv('I' + a.local)), responder: hex8(fnv('r' + b.local + a.local + p1.hash)) + hex8(fnv('R' + b.local)) };
    steps.push('第一阶段完成');
    var p2 = null;
    for (var m = 0; m < a.ipsec.transforms.length && !p2; m++) for (var n = 0; n < b.ipsec.transforms.length; n++) { var s = a.ipsec.transforms[m], t = b.ipsec.transforms[n]; if (s.proto === t.proto && s.enc === t.enc && s.auth === t.auth) { p2 = { proto: s.proto, enc: s.enc, auth: s.auth }; break; } }
    if (!p2) return stop('PHASE2_SENT', 'NO_PROPOSAL_CHOSEN_P2', 'IPsec 提议没有交集（安全协议 / 加密 / 认证需一致）', { phase1: p1 });
    if (a.ipsec.pfs !== b.ipsec.pfs) return stop('PHASE2_SENT', 'PFS_MISMATCH', 'PFS 不一致（' + (a.ipsec.pfs == null ? '未开' : 'group' + a.ipsec.pfs) + ' / ' + (b.ipsec.pfs == null ? '未开' : 'group' + b.ipsec.pfs) + '）', { phase1: p1 });
    if (a.ipsec.mode !== b.ipsec.mode) return stop('PHASE2_SENT', 'MODE_MISMATCH_P2', '封装模式不一致（' + a.ipsec.mode + ' / ' + b.ipsec.mode + '）', { phase1: p1 });
    if (!sameFlowMirror(a.acl, b.acl)) return stop('PHASE2_SENT', 'ACL_NOT_MIRRORED', '两端感兴趣流不互为镜像：第二阶段 ID 不匹配', { phase1: p1 });
    p2.pfs = a.ipsec.pfs; p2.mode = a.ipsec.mode; p2.lifetime = Math.min(a.ipsec.lifetime, b.ipsec.lifetime);
    p2.spi = { outbound: fnv('o' + a.local + b.local + p2.enc + p2.auth) >>> 0, inbound: fnv('n' + b.local + a.local + p2.auth + p2.enc) >>> 0 };
    steps.push('第二阶段完成');
    return { stage: 'ESTABLISHED', established: true, code: 'OK', reason: '协商成功', phase1: p1, phase2: p2, steps: steps, warnings: ca.warnings.concat(cb.warnings) };
  }
  function diffProposals(x, y) { var out = []; ['enc', 'hash', 'dh', 'auth'].forEach(function (k) { if (x[k] !== y[k]) out.push({ field: k, initiator: x[k], responder: y[k] }); }); return out; }

  /** 计数：counters(result, { sent, received, bytes }) → 发起方 { encaps, decaps, encBytes, decBytes }；未建立时全部 0，并给出丢弃数 */
  function counters(res, traffic) {
    traffic = traffic || {}; var s = traffic.sent || 0, r = traffic.received == null ? s : traffic.received, by = traffic.bytes || 84;
    if (!res.established) return { encaps: 0, decaps: 0, encBytes: 0, decBytes: 0, dropped: s, basis: 'simulated' };
    return { encaps: s, decaps: Math.min(r, s), encBytes: s * by, decBytes: Math.min(r, s) * by, dropped: 0, basis: 'simulated' };
  }
  /** 生存期判定：SA 在 now 是否到期（从建立时刻 t0 起，虚拟秒；到期需重协商） */
  function expiresIn(res, t0, now, which) { var lt = which === 'phase1' ? res.phase1 && res.phase1.lifetime : res.phase2 && res.phase2.lifetime; if (!lt) return 0; return Math.max(0, lt - (now - t0)); }

  /** 状态名（三家显示用词；basis inferred） */
  function stateName(vendor, res, phase) {
    var v = vendorOf(vendor), st = res.stage;
    if (v === 'cisco') { if (phase === 1) return st === 'ESTABLISHED' || st === 'PHASE2_SENT' || st === 'PHASE1_DONE' ? 'QM_IDLE' : st === 'PHASE1_AUTH' ? 'MM_KEY_EXCH' : 'MM_NO_STATE'; return st === 'ESTABLISHED' ? 'ACTIVE' : 'NONE'; }
    if (phase === 1) return st === 'ESTABLISHED' || st === 'PHASE2_SENT' ? 'RD|ST' : '';
    return st === 'ESTABLISHED' ? 'RD|ST' : '';
  }
  /** 显示版式：华为 display ike sa / H3C display ike sa / 思科 show crypto isakmp sa + show crypto ipsec sa（basis inferred，字段名取自常见文档示例，未逐字核对） */
  function displayLines(vendor, a, res, ctr) {
    var v = vendorOf(vendor), L = [];
    ctr = ctr || counters(res, {});
    if (v === 'cisco') {
      L.push('IPv4 Crypto ISAKMP SA', 'dst             src             state          conn-id status');
      if (res.stage !== 'IDLE') L.push(pad(a.peer, 16) + pad(a.local, 16) + pad(stateName(v, res, 1), 15) + pad('1001', 8) + (res.established ? 'ACTIVE' : 'ACTIVE'));
      L.push('', 'interface: (crypto map)', '    #pkts encaps: ' + ctr.encaps + ', #pkts encrypt: ' + ctr.encaps + ', #pkts digest: ' + ctr.encaps, '    #pkts decaps: ' + ctr.decaps + ', #pkts decrypt: ' + ctr.decaps + ', #pkts verify: ' + ctr.decaps);
      if (res.established) L.push('     inbound esp sas:', '      spi: 0x' + hex8(res.phase2.spi.inbound).toUpperCase() + '(' + res.phase2.spi.inbound + ')', '     outbound esp sas:', '      spi: 0x' + hex8(res.phase2.spi.outbound).toUpperCase() + '(' + res.phase2.spi.outbound + ')');
    } else {
      L.push('    Conn-ID  Peer            VPN   Flag(s)                Phase', '  ---------------------------------------------------------------');
      if (res.established) { L.push('    2        ' + pad(a.peer, 16) + '0     ' + pad(stateName(v, res, 2), 23) + '2'); L.push('    1        ' + pad(a.peer, 16) + '0     ' + pad(stateName(v, res, 1), 23) + '1'); }
      else if (res.stage === 'PHASE2_SENT') L.push('    1        ' + pad(a.peer, 16) + '0     ' + pad(stateName(v, res, 1), 23) + '1');
      L.push('', '  Flag Description:', '  RD--READY   ST--STAYALIVE   RL--REPLACED   FD--FADING   TO--TIMEOUT');
    }
    L.push('// 注：SPI 与计数为模拟值（确定性哈希 / 报文计数），不是真实密钥或真机输出');
    return { basis: 'inferred', cmd: v === 'cisco' ? 'show crypto isakmp sa / show crypto ipsec sa' : 'display ike sa', lines: L };
  }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }

  /** SSH 主机密钥指纹（模拟值）：确定性，同设备同密钥长度结果相同；格式 xx:xx:…（16 字节，MD5 风格长度） */
  function sshFingerprint(deviceName, keyType, bits) {
    if (['rsa', 'ecc', 'dsa'].indexOf(keyType) < 0) return { ok: false, error: 'E_KEYTYPE' };
    var okBits = keyType === 'rsa' ? [512, 768, 1024, 2048, 3072, 4096] : keyType === 'ecc' ? [256, 384, 521] : [1024, 2048];
    if (okBits.indexOf(bits) < 0) return { ok: false, error: 'E_BITS', allowed: okBits };
    var h = '', seed = deviceName + '|' + keyType + '|' + bits;
    for (var i = 0; i < 4; i++) h += hex8(fnv(seed + '#' + i));
    return { ok: true, simulated: true, fingerprint: h.match(/../g).join(':'), weak: keyType === 'rsa' && bits < 2048 };
  }

  /** 只读适配引擎 dev.ipsec（engine/vrp/16_ipsec.js 的 proposals / ikePeers / policies）→ check() 的输入；引擎没有 IKE 第一阶段提议，按缺省补全 */
  function fromEngine(dev, localIp, policyName) {
    var ip = dev && dev.ipsec; if (!ip) return null;
    var pol = (ip.policies || []).filter(function (p) { return !policyName || p.name === policyName; })[0]; if (!pol) return null;
    var prop = (ip.proposals || []).filter(function (p) { return p.name === pol.proposal || p.name === pol.proposalName; })[0] || {};
    var peer = (ip.ikePeers || []).filter(function (p) { return p.name === pol.peerName || p.name === pol.ikePeer; })[0] || {};
    var acl = ((dev.acl || []).filter(function (a) { return a.id === pol.aclId; })[0] || {}).rules || [];
    return { vendor: 'huawei', local: localIp, peer: peer.remoteAddress, version: peer.version || 1, psk: peer.psk,
      ipsec: { transforms: [{ proto: 'esp', enc: prop.enc, auth: prop.auth }] },
      acl: acl.filter(function (r) { return r.action === 'permit'; }).map(function (r) { return { src: r.src, srcWild: r.srcPrefix != null ? p2w(r.srcPrefix) : (r.srcWildcard || '0.0.0.0'), dst: r.dst, dstWild: r.dstPrefix != null ? p2w(r.dstPrefix) : (r.dstWildcard || '0.0.0.0') }; }) };
  }
  function p2w(len) { var w = len >= 32 ? 0 : (0xffffffff >>> len); return [w >>> 24, w >>> 16 & 255, w >>> 8 & 255, w & 255].join('.');
  }

  var M = { version: '1.0.0', DEFAULTS: DEFAULTS, STAGES: STAGES, vendorOf: vendorOf, check: check, negotiate: negotiate, counters: counters, expiresIn: expiresIn,
    stateName: stateName, displayLines: displayLines, sshFingerprint: sshFingerprint, fromEngine: fromEngine };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_SA = M;
})(typeof window !== 'undefined' ? window : this);
