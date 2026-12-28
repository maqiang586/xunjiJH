/* NEX_QOS · QoS 分类匹配 / CAR 限速 / 策略计数 纯计算模块（小哈 2026-12-28，七批队列第 4 批 R22）· Copyright (c) 2026 MQ
 * 给定「流分类 + 流行为 + 流策略」配置和一串报文（到达时间 t 为虚拟秒、字节数），算出：每个报文命中哪个分类、CAR 着色（绿/黄/红）与动作、
 * 各分类的匹配 / 通过 / 丢弃 / 重标记计数，以及三家统计显示的计数行。不接引擎转发、不改 NEX_NETQ（R13 时延丢包模型只读不碰）、不读墙钟、无随机。
 * 令牌桶：单速三色 srTCM（RFC 2697，CIR/CBS/EBS）与双速三色 trTCM（RFC 2698，CIR/PIR/CBS/PBS），色盲模式。缺省突发尺寸与显示版式均标 basis。 */
(function (root) {
  'use strict';
  function vendorOf(v) { v = String(v || '').toLowerCase(); return /h3c|comware/.test(v) ? 'h3c' : /cisco|ios/.test(v) ? 'cisco' : 'huawei'; }
  function ipToInt(s) { var p = String(s).split('.'); if (p.length !== 4) return null; var n = 0; for (var i = 0; i < 4; i++) { if (!/^\d{1,3}$/.test(p[i]) || +p[i] > 255) return null; n = n * 256 + +p[i]; } return n >>> 0; }
  function inNet(ip, net, wild) { var a = ipToInt(ip), b = ipToInt(net), w = wild == null ? 0 : ipToInt(wild); if (a === null || b === null || w === null) return false; return ((a & ~w) >>> 0) === ((b & ~w) >>> 0); }

  /* ---------- CAR 参数 ----------
   * 华为 / H3C：cir、pir 单位 kbit/s，cbs、pbs 单位 byte；思科 police：cir、pir 单位 bit/s，bc、be 单位 byte。
   * 缺省突发（未配置时）：华为/H3C cbs = 125 × cir（≈1 秒的量）、pbs = 125 × pir；思科 bc = max(cir(bit/s)/32, 1500) 字节。均为 inferred，待文档/真机核对。 */
  var UNIT = { huawei: 1000, h3c: 1000, cisco: 1 };
  function checkCar(vendor, c) {
    var v = vendorOf(vendor), E = [], u = UNIT[v]; c = c || {};
    function num(k, min, max) { var x = c[k]; if (x == null) return; if (typeof x !== 'number' || !isFinite(x) || x % 1) E.push({ code: 'E_TYPE', msg: k + ' 必须是整数' }); else if (x < min || x > max) E.push({ code: 'E_RANGE', msg: k + ' 取值 ' + min + '–' + max + '，收到 ' + x }); }
    if (c.cir == null) E.push({ code: 'E_MISSING', msg: '必须给出 cir' });
    num('cir', v === 'cisco' ? 8000 : 8, 4294967295); num('pir', v === 'cisco' ? 8000 : 8, 4294967295); num('cbs', 1, 4294967295); num('pbs', 0, 4294967295); num('ebs', 0, 4294967295);
    if (c.pir != null && c.cir != null && c.pir < c.cir) E.push({ code: 'E_PIR_LT_CIR', msg: 'pir 不能小于 cir' });
    if (E.length) return { ok: false, errors: E };
    var cirBps = c.cir * u, pirBps = c.pir != null ? c.pir * u : null;
    var cbs = c.cbs != null ? c.cbs : (v === 'cisco' ? Math.max(Math.floor(cirBps / 32), 1500) : 125 * c.cir);
    var pbs = c.pbs != null ? c.pbs : (pirBps != null ? (v === 'cisco' ? Math.max(Math.floor(pirBps / 32), 1500) : 125 * c.pir) : 0);
    return { ok: true, vendor: v, mode: pirBps != null ? 'trTCM' : 'srTCM', cirBps: cirBps, pirBps: pirBps, cbs: cbs, pbs: pbs, ebs: c.ebs || 0,
      green: c.green || 'pass', yellow: c.yellow || 'pass', red: c.red || 'discard', defaulted: { cbs: c.cbs == null, pbs: c.pbs == null && pirBps != null }, basis: (c.cbs == null ? 'inferred-default-burst' : 'configured') };
  }

  /* ---------- 令牌桶（色盲） ----------
   * meter(car) → { mark(t 秒, bytes) → 'green'|'yellow'|'red' }，t 单调不减；桶初始为满（RFC 2697/2698）。 */
  function meter(car) {
    var tc = car.cbs, te = car.mode === 'trTCM' ? car.pbs : car.ebs, last = null;
    return { mark: function (t, bytes) {
      if (last !== null && t < last) throw new Error('E_TIME_BACKWARD');
      var dt = last === null ? 0 : t - last; last = t;
      if (car.mode === 'srTCM') {
        var add = dt * car.cirBps / 8, room = car.cbs - tc;
        if (add <= room) tc += add; else { tc = car.cbs; te = Math.min(car.ebs, te + add - room); }
        if (tc >= bytes) { tc -= bytes; return 'green'; }
        if (te >= bytes) { te -= bytes; return 'yellow'; }
        return 'red';
      }
      tc = Math.min(car.cbs, tc + dt * car.cirBps / 8); te = Math.min(car.pbs, te + dt * car.pirBps / 8);
      if (te < bytes) return 'red';
      if (tc < bytes) { te -= bytes; return 'yellow'; }
      te -= bytes; tc -= bytes; return 'green';
    }, state: function () { return { tc: tc, tp: te }; } };
  }

  /* ---------- 流分类匹配 ----------
   * classifier = { name, operator:'and'|'or', rules:[ {type:'any'} | {type:'dscp', value} | {type:'8021p', value} | {type:'vlan', value}
   *   | {type:'protocol', value:'ip'|'tcp'|'udp'|'icmp'} | {type:'acl', rules:[{action:'permit'|'deny', proto, src, srcWild, dst, dstWild, dport}] } ] }
   * pkt = { src, dst, proto:'tcp'|'udp'|'icmp', dport, dscp, pcp, vlan, bytes, t } */
  function aclHit(acl, p) {
    for (var i = 0; i < (acl || []).length; i++) {
      var r = acl[i];
      if (r.proto && r.proto !== 'ip' && r.proto !== p.proto) continue;
      if (r.src && !inNet(p.src, r.src, r.srcWild)) continue;
      if (r.dst && !inNet(p.dst, r.dst, r.dstWild)) continue;
      if (r.dport != null && r.dport !== p.dport) continue;
      return r.action !== 'deny'; // 命中 deny 规则 = 不属于该类（ACL 作分类时 deny 只表示不匹配）
    }
    return false;
  }
  function ruleHit(r, p) {
    switch (r.type) {
      case 'any': return true;
      case 'dscp': return p.dscp === r.value;
      case '8021p': return p.pcp === r.value;
      case 'vlan': return p.vlan === r.value;
      case 'protocol': return r.value === 'ip' || p.proto === r.value;
      case 'acl': return aclHit(r.rules, p);
    }
    return false;
  }
  function classify(cl, p) { var rs = cl.rules || []; if (!rs.length) return false; return cl.operator === 'or' ? rs.some(function (r) { return ruleHit(r, p); }) : rs.every(function (r) { return ruleHit(r, p); }); }

  /* ---------- 策略校验 ----------
   * policy = { vendor, name, classifiers:{name:classifier}, behaviors:{name:{ deny?, remarkDscp?, car? }}, bindings:[{classifier, behavior}] } */
  var RULE_TYPES = { any: 1, dscp: 1, '8021p': 1, vlan: 1, protocol: 1, acl: 1 };
  function checkPolicy(pol) {
    var E = [], seen = {}; pol = pol || {}; var v = vendorOf(pol.vendor), cars = {};
    if (!pol.bindings || !pol.bindings.length) E.push({ code: 'E_EMPTY', msg: '流策略没有绑定任何分类' });
    (pol.bindings || []).forEach(function (b, i) {
      var cl = (pol.classifiers || {})[b.classifier], be = (pol.behaviors || {})[b.behavior];
      if (!cl) E.push({ code: 'E_NO_CLASSIFIER', msg: '分类不存在：' + b.classifier });
      if (!be) E.push({ code: 'E_NO_BEHAVIOR', msg: '行为不存在：' + b.behavior });
      if (seen[b.classifier]) E.push({ code: 'E_DUP_CLASSIFIER', msg: '同一策略里分类重复绑定：' + b.classifier });
      seen[b.classifier] = 1;
      if (cl) (cl.rules || []).forEach(function (r) {
        if (!RULE_TYPES[r.type]) E.push({ code: 'E_RULE', msg: '分类 ' + b.classifier + ' 的匹配类型不认：' + r.type });
        else if (r.type === 'dscp' && !(r.value >= 0 && r.value <= 63 && r.value % 1 === 0)) E.push({ code: 'E_RANGE', msg: 'dscp 取值 0–63' });
        else if (r.type === '8021p' && !(r.value >= 0 && r.value <= 7 && r.value % 1 === 0)) E.push({ code: 'E_RANGE', msg: '8021p 取值 0–7' });
        else if (r.type === 'vlan' && !(r.value >= 1 && r.value <= 4094 && r.value % 1 === 0)) E.push({ code: 'E_RANGE', msg: 'vlan 取值 1–4094' });
      });
      if (be && be.remarkDscp != null && !(be.remarkDscp >= 0 && be.remarkDscp <= 63)) E.push({ code: 'E_RANGE', msg: 'remark dscp 取值 0–63' });
      if (be && be.car) { var c = checkCar(v, be.car); if (!c.ok) c.errors.forEach(function (x) { E.push({ code: 'E_CAR', msg: b.behavior + '：' + x.msg }); }); else cars[b.behavior] = c; }
    });
    return { ok: E.length === 0, errors: E, cars: cars, vendor: v };
  }

  /* ---------- 应用策略 ----------
   * apply(policy, packets) → { ok, perPacket:[{i, class, color, action, dscp}], stats:{ 分类名: {matched, matchedBytes, passed, passedBytes, dropped, droppedBytes, green, yellow, red, remarked} }, unmatched:{packets, bytes} }
   * 按 bindings 顺序第一个命中的分类生效（与三家「按配置顺序匹配」一致，basis='doc'）；未命中走缺省（放行，不计入任何分类）。 */
  function apply(pol, pkts) {
    var chk = checkPolicy(pol); if (!chk.ok) return { ok: false, errors: chk.errors };
    var meters = {}, stats = {}, per = [], un = { packets: 0, bytes: 0 };
    Object.keys(chk.cars).forEach(function (b) { meters[b] = meter(chk.cars[b]); });
    pol.bindings.forEach(function (b) { stats[b.classifier] = { behavior: b.behavior, matched: 0, matchedBytes: 0, passed: 0, passedBytes: 0, dropped: 0, droppedBytes: 0, green: 0, yellow: 0, red: 0, remarked: 0 }; });
    var lastT = -Infinity;
    for (var i = 0; i < (pkts || []).length; i++) {
      var p = pkts[i], bytes = p.bytes || 0;
      if (!(bytes > 0) || typeof p.t !== 'number' || p.t < lastT) return { ok: false, errors: [{ code: !(bytes > 0) ? 'E_BYTES' : 'E_TIME_BACKWARD', msg: '第 ' + (i + 1) + ' 个报文 ' + (!(bytes > 0) ? '字节数非法' : '时间倒退或缺失') }] };
      lastT = p.t;
      var hit = null;
      for (var k = 0; k < pol.bindings.length; k++) if (classify(pol.classifiers[pol.bindings[k].classifier], p)) { hit = pol.bindings[k]; break; }
      if (!hit) { un.packets++; un.bytes += bytes; per.push({ i: i, class: null, action: 'pass', dscp: p.dscp }); continue; }
      var s = stats[hit.classifier], be = pol.behaviors[hit.behavior], act = 'pass', color = null, dscp = p.dscp;
      s.matched++; s.matchedBytes += bytes;
      if (be.deny) act = 'drop';
      else if (meters[hit.behavior]) {
        color = meters[hit.behavior].mark(p.t, bytes); s[color]++;
        var c = chk.cars[hit.behavior], todo = c[color];
        if (todo === 'discard') act = 'drop';
        else if (typeof todo === 'object' && todo.remarkDscp != null) { dscp = todo.remarkDscp; s.remarked++; }
      }
      if (act === 'pass' && be.remarkDscp != null && dscp === p.dscp) { dscp = be.remarkDscp; s.remarked++; }
      if (act === 'drop') { s.dropped++; s.droppedBytes += bytes; } else { s.passed++; s.passedBytes += bytes; }
      per.push({ i: i, class: hit.classifier, color: color, action: act, dscp: dscp });
    }
    return { ok: true, perPacket: per, stats: stats, unmatched: un };
  }
  /** 生成等间隔报文流：rate（bit/s）发 bytes 字节的包，持续 seconds 秒，从 t0 起 */
  function flow(spec) { var out = [], gap = spec.bytes * 8 / spec.rate, n = Math.floor(spec.seconds / gap + 1e-9); for (var i = 0; i < n; i++) out.push(Object.assign({}, spec.pkt || {}, { t: (spec.t0 || 0) + i * gap, bytes: spec.bytes })); return out; }
  function merge(a, b) { return a.concat(b).sort(function (x, y) { return x.t - y.t; }); }

  /* ---------- 统计显示（版式 inferred：取自常见文档示例的字段名，未取原文逐字核对） ---------- */
  function statsLines(vendor, iface, dir, res) {
    var v = vendorOf(vendor), L = [], names = Object.keys(res.stats);
    if (v === 'cisco') {
      L.push(' ' + iface, '', '  Service-policy ' + (dir === 'outbound' ? 'output' : 'input') + ': POLICY', '');
      names.forEach(function (n) { var s = res.stats[n]; L.push('    Class-map: ' + n + ' (match-all)', '      ' + s.matched + ' packets, ' + s.matchedBytes + ' bytes',
        '      police:', '          conformed ' + s.green + ' packets; actions: transmit', '          exceeded ' + (s.yellow + s.red) + ' packets; actions: drop', ''); });
      L.push('    Class-map: class-default (match-any)', '      ' + res.unmatched.packets + ' packets, ' + res.unmatched.bytes + ' bytes');
    } else if (v === 'h3c') {
      L.push(' Interface: ' + iface, '   Direction: ' + (dir === 'outbound' ? 'Outbound' : 'Inbound'), '   Policy: POLICY');
      names.forEach(function (n) { var s = res.stats[n]; L.push('    Classifier: ' + n, '     Matched : ' + s.matched + '(Packets) ' + s.matchedBytes + '(Bytes)', '     Behavior: ' + s.behavior,
        '       Green packets : ' + s.green + '(Packets)', '       Red packets   : ' + s.red + '(Packets)'); });
    } else {
      L.push(' Interface: ' + iface, ' Traffic policy ' + dir + ': POLICY', ' Rule number: ' + names.length, ' Current status: success', ' Statistics interval: 300', ' ---------------------------------------------------------------------');
      var tot = { m: 0, mb: 0, p: 0, pb: 0, d: 0, db: 0 }; names.forEach(function (n) { var s = res.stats[n]; tot.m += s.matched; tot.mb += s.matchedBytes; tot.p += s.passed; tot.pb += s.passedBytes; tot.d += s.dropped; tot.db += s.droppedBytes; });
      L.push(' Board : 0', ' Matched          ' + tot.m + ' packets, ' + tot.mb + ' bytes', '   Passed         ' + tot.p + ' packets, ' + tot.pb + ' bytes', '   Dropped        ' + tot.d + ' packets, ' + tot.db + ' bytes');
      var cg = 0, cy = 0, cr = 0; names.forEach(function (n) { cg += res.stats[n].green; cy += res.stats[n].yellow; cr += res.stats[n].red; });
      L.push('   Car            ' + (cg + cy + cr) + ' packets', '     Green        ' + cg + ' packets', '     Yellow       ' + cy + ' packets', '     Red          ' + cr + ' packets');
    }
    return { basis: 'inferred', cmd: v === 'cisco' ? 'show policy-map interface ' + iface : v === 'h3c' ? 'display qos policy interface ' + iface : 'display traffic policy statistics interface ' + iface + ' ' + dir, lines: L };
  }
  /** 统计显示与 apply 结果自洽：从显示行反解出的数字与 stats 一致（防止显示与计数各算各的） */
  function statsConsistent(vendor, lines, res) {
    var txt = lines.join('\n'), names = Object.keys(res.stats), v = vendorOf(vendor);
    var sum = function (k) { return names.reduce(function (a, n) { return a + res.stats[n][k]; }, 0); };
    if (v === 'huawei') { var m = txt.match(/Matched\s+(\d+) packets, (\d+) bytes/), d = txt.match(/Dropped\s+(\d+) packets/); return !!m && +m[1] === sum('matched') && +m[2] === sum('matchedBytes') && +d[1] === sum('dropped'); }
    return names.every(function (n) { var s = res.stats[n]; return txt.indexOf(String(s.matched)) >= 0 && txt.indexOf(String(s.matchedBytes)) >= 0; });
  }

  var M = { version: '1.0.0', vendorOf: vendorOf, checkCar: checkCar, meter: meter, classify: classify, checkPolicy: checkPolicy, apply: apply, flow: flow, merge: merge, statsLines: statsLines, statsConsistent: statsConsistent, inNet: inNet };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_QOS = M;
})(typeof window !== 'undefined' ? window : this);
