/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：时延与丢包（R13，NEX_NETQ）—— 小哈 2026-12-25
 * ------------------------------------------------------------
 * 只新增，不改引擎 / UI / shell.html：在 NE.execute 外面再接一层，只对 ping / tracert / traceroute 的回显做后处理：
 *   1. 把「通」的那几行的时延换成按链路计算、带波动的数值；统计行（华为 min/avg/max、H3C min/avg/max/std-dev、
 *      思科 Success rate … round-trip、PC Packets/Minimum/Maximum/Average）按新数值重算；
 *   2. 连线设了丢包率时，按概率把部分「通」改成该厂商的超时行（思科 ! 改 .），统计行随之变化；
 *   3. 末尾加一行「// 注：时延 / 丢包为模拟值 …」。
 * 原命令层判定不通（0 个回包）的 ping 不动：连不连通永远由引擎决定，本模块只改数值，缺省（不设丢包）下连通结果不变。
 *
 * 时延模型（全部是模拟值，依据见 HANDOFF「模拟值依据」）：
 *   往返 = 2 ×（经过的每条连线单程时延之和 + 每台转发设备的处理时延）+ 应答方处理时延 + 发起方开销，再乘以 (1 ± 抖动)。
 *   连线单程：网线 0.05 ms、光纤（两头都是光口）0.02 ms，再加连线设置的 delay；转发：二层 0.01 ms、三层 0.10 ms；
 *   应答：网络设备 1.0 ms（控制面回 ICMP）、主机 0.3 ms；发起：网络设备 0.5 ms、主机 0.1 ms；抖动：±15%，再加连线设置的 jitter。
 *   丢包：每个报文来回各经过一次每条连线，单包丢失概率 = 1 − Π(1 − loss)²。
 *   tracert / traceroute：每一跳按到该跳的累计链路时延算（应答处理统一 0.5 ms），所以逐跳递增；tracert 暂不模拟单个探测包丢失（打 *）。
 * 连线设置：NEX_NETQ.setLink(cableId, { delay, jitter, loss }) 写到连线对象的可选字段 cable.netq（随拓扑存档保存）；
 *   连线属性面板属于 UI，本批不改 UI，界面入口留给 H 接（见 INTEGRATION）。
 *
 * 对外：NEX_NETQ = {
 *   setLink(cableId, { delay?: ms 单程, jitter?: ms, loss?: 0–100（%） })   返回设置后的值；传 null 清除
 *   getLink(cableId)                     当前设置（没设返回 null）
 *   model(src, dstIp)                    { ok, rttMs（不含抖动的期望往返）, lossP（单包丢失概率 0–1）, hops, links } 或 null
 *   seed(n)                              固定随机数种子（测试 / 演示可复现）；seed(null) 恢复 Math.random
 *   simNote                              模拟值说明行
 * }
 */
(function (root) {
  'use strict';
  var NE = root.NE;
  if (!NE || !NE.execute || root.NEX_NETQ) return;
  var NOTE = '// 注：时延 / 丢包为模拟值（按链路类型、跳数和连线设置计算，带随机波动），不是真实测量';
  var rnd = Math.random;
  function seed(n) { if (n == null) { rnd = Math.random; return; } var s = (n >>> 0) || 1; rnd = function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function isHost(d) { return d && (d.type === 'pc' || d.type === 'server'); }
  function vendor(dev) { return isHost(dev) ? 'pc' : dev.vendor === 'Cisco' ? 'cisco' : dev.vendor === 'H3C' ? 'h3c' : 'huawei'; }
  function optical(p) { return /SFP|QSFP|XFP/i.test((p && p.kind) || ''); }
  function cableBetween(a, b) {
    var cs = NE.Net.cables || [];
    for (var i = 0; i < cs.length; i++) { var c = cs[i]; if ((c.aDeviceId === a && c.bDeviceId === b) || (c.aDeviceId === b && c.bDeviceId === a)) return c; }
    return null;
  }
  function clampNum(v, lo, hi) { v = +v; if (!isFinite(v)) return null; return Math.max(lo, Math.min(hi, v)); }
  function setLink(id, o) {
    var c = NE.Net.getCable ? NE.Net.getCable(id) : null; if (!c) return null;
    if (o == null) { delete c.netq; return null; }
    var q = c.netq || {}, d = clampNum(o.delay, 0, 10000), j = clampNum(o.jitter, 0, 10000), l = clampNum(o.loss, 0, 100);
    if (o.delay !== undefined) { if (d == null) delete q.delay; else q.delay = d; }
    if (o.jitter !== undefined) { if (j == null) delete q.jitter; else q.jitter = j; }
    if (o.loss !== undefined) { if (l == null) delete q.loss; else q.loss = l; }
    if (Object.keys(q).length) c.netq = q; else delete c.netq;
    return c.netq ? JSON.parse(JSON.stringify(c.netq)) : null;
  }
  function getLink(id) { var c = NE.Net.getCable ? NE.Net.getCable(id) : null; return c && c.netq ? JSON.parse(JSON.stringify(c.netq)) : null; }
  function isL3(d, i, path) { return d.type === 'router' || d.type === 'firewall'; }
  function model(src, dstIp) {
    var r; try { r = NE.ping(src, dstIp); } catch (e) { return null; }
    if (!r || !r.ok) return null;
    var path = (r.path || []).map(function (id) { return NE.Net.getDevice(id); }).filter(Boolean);
    if (path.length < 2) return { ok: true, rttMs: isHost(src) ? 0.05 : 0.3, lossP: 0, hops: 0, links: [] , path: path, cum: [0] };
    var one = 0, keep = 1, jit = 0, links = [], cum = [0];
    for (var i = 0; i + 1 < path.length; i++) {
      var c = cableBetween(path[i].id, path[i + 1].id), a = c && NE.Net.getPort(NE.Net.getDevice(c.aDeviceId), c.aPortId), b = c && NE.Net.getPort(NE.Net.getDevice(c.bDeviceId), c.bPortId);
      var q = (c && c.netq) || {}, base = (optical(a) && optical(b)) ? 0.02 : 0.05;
      one += base + (q.delay || 0); jit += q.jitter || 0; keep *= Math.pow(1 - (q.loss || 0) / 100, 2);
      links.push({ cable: c ? c.id : null, fiber: base === 0.02, delay: q.delay || 0, loss: q.loss || 0, jitter: q.jitter || 0 });
      if (i + 1 < path.length - 1) one += isL3(path[i + 1]) ? 0.10 : 0.01;
      cum.push(one);
    }
    var dst = path[path.length - 1];
    var rtt = 2 * one + (isHost(dst) ? 0.3 : 1.0) + (isHost(src) ? 0.1 : 0.5);
    return { ok: true, rttMs: rtt, lossP: 1 - keep, jitterMs: jit, hops: path.filter(function (d, k) { return k > 0 && (isL3(d) || k === path.length - 1); }).length, links: links, path: path, cum: cum };
  }
  function sample(m, upToOne) {
    var base = upToOne == null ? m.rttMs : 2 * upToOne + 1.0 + 0.5;
    var v = base * (1 + (rnd() * 2 - 1) * 0.15) + (rnd() * 2 - 1) * (m.jitterMs || 0);
    return Math.max(0.01, v);
  }
  function lost(m) { return m.lossP > 0 && rnd() < m.lossP; }
  /* ---------------- 回显后处理 ---------------- */
  function ipOf(line) { var ms = String(line).match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/g); return ms ? ms[ms.length - 1] : null; }
  function fmtInt(v) { return String(Math.max(1, Math.round(v))); }
  function insertNote(lines) { var k = lines.length; while (k > 0 && /^# 备注：/.test(lines[k - 1])) k--; lines.splice(k, 0, NOTE); return lines; }
  function rewritePing(dev, lines, m) {
    var v = vendor(dev), out = lines.slice(), times = [], sent = 0, i;
    if (v === 'cisco') {
      var bi = out.findIndex(function (l) { return /^[!.U]+$/.test(l); }); if (bi < 0) return null;
      var bang = out[bi], s2 = '';
      for (i = 0; i < bang.length; i++) { if (bang[i] === '!' && !lost(m)) { s2 += '!'; times.push(+fmtInt(sample(m))); } else s2 += bang[i] === '!' ? '.' : bang[i]; }
      out[bi] = s2; sent = bang.length;
      var si = out.findIndex(function (l) { return /^Success rate is /.test(l); });
      if (si >= 0) { var n = times.length; out[si] = 'Success rate is ' + Math.floor(n * 100 / sent) + ' percent (' + n + '/' + sent + ')' + (n ? ', round-trip min/avg/max = ' + fmtInt(Math.min.apply(null, times)) + '/' + Math.floor(times.reduce(function (a, b) { return a + b; }, 0) / n) + '/' + fmtInt(Math.max.apply(null, times)) + ' ms' : ''); }
      return insertNote(out);
    }
    var RE = v === 'pc' ? /^Reply from (\S+): bytes=(\d+) time[=<]\d+ms TTL=(\d+)$/ : v === 'h3c' ? /^(\d+) bytes from (\S+): icmp_seq=(\d+) ttl=(\d+) time=[\d.]+ ms$/ : /^(\s*)Reply from (\S+): bytes=(\d+) Sequence=(\d+) ttl=(\d+) time=\d+ ms$/;
    var TO = v === 'pc' ? 'Request timed out.' : v === 'h3c' ? 'Request time out' : '    Request time out';
    var any = false;
    for (i = 0; i < out.length; i++) {
      var mm = RE.exec(out[i]); if (!mm) { if (out[i].trim() === TO.trim()) sent++; continue; }
      any = true; sent++;
      if (lost(m)) { out[i] = TO; continue; }
      // 统计行按「显示出来的数值」算，和真机一致（华为 / 思科整数毫秒，H3C 三位小数，PC 不足 1 ms 记 <1、统计按 0）
      var t = sample(m), shown = v === 'pc' ? Math.floor(t) : v === 'h3c' ? +t.toFixed(3) : +fmtInt(t); times.push(shown);
      if (v === 'pc') out[i] = 'Reply from ' + mm[1] + ': bytes=' + mm[2] + ' time' + (t < 1 ? '<1' : '=' + shown) + 'ms TTL=' + mm[3];
      else if (v === 'h3c') out[i] = mm[1] + ' bytes from ' + mm[2] + ': icmp_seq=' + mm[3] + ' ttl=' + mm[4] + ' time=' + t.toFixed(3) + ' ms';
      else out[i] = mm[1] + 'Reply from ' + mm[2] + ': bytes=' + mm[3] + ' Sequence=' + mm[4] + ' ttl=' + mm[5] + ' time=' + shown + ' ms';
    }
    if (!any) return null;
    var n = times.length, loss = sent ? (sent - n) * 100 / sent : 0, mn = n ? Math.min.apply(null, times) : 0, mx = n ? Math.max.apply(null, times) : 0, avg = n ? times.reduce(function (a, b) { return a + b; }, 0) / n : 0;
    var sd = n ? Math.sqrt(times.reduce(function (a, b) { return a + (b - avg) * (b - avg); }, 0) / n) : 0;
    if (v === 'huawei') {
      for (i = 0; i < out.length; i++) {
        if (/^\s*\d+ packet\(s\) received$/.test(out[i])) out[i] = out[i].replace(/\d+/, n);
        else if (/^\s*[\d.]+% packet loss$/.test(out[i])) out[i] = out[i].replace(/[\d.]+%/, loss.toFixed(2) + '%');
        else if (/^\s*round-trip min\/avg\/max = /.test(out[i])) out[i] = n ? out[i].replace(/= .*$/, '= ' + mn + '/' + Math.floor(avg) + '/' + mx + ' ms') : null;
      }
      out = out.filter(function (l) { return l !== null; });
    } else if (v === 'h3c') {
      for (i = 0; i < out.length; i++) {
        if (/^\d+ packet\(s\) transmitted, \d+ packet\(s\) received, [\d.]+% packet loss$/.test(out[i])) out[i] = sent + ' packet(s) transmitted, ' + n + ' packet(s) received, ' + loss.toFixed(1) + '% packet loss';
        else if (/^round-trip min\/avg\/max\/std-dev = /.test(out[i])) out[i] = n ? 'round-trip min/avg/max/std-dev = ' + mn.toFixed(3) + '/' + avg.toFixed(3) + '/' + mx.toFixed(3) + '/' + sd.toFixed(3) + ' ms' : null;
      }
      out = out.filter(function (l) { return l !== null; });
    } else {
      var pi = out.findIndex(function (l) { return /^\s*Packets: Sent = \d+, Received = \d+, Lost = \d+/.test(l); });
      if (pi >= 0) {
        out[pi] = '    Packets: Sent = ' + sent + ', Received = ' + n + ', Lost = ' + (sent - n) + ' (' + Math.round(loss) + '% loss),';
        // Windows 风格：有回包时补「Approximate round trip times」两行（基线没有这两行）
        var rest = out.slice(pi + 1).filter(function (l) { return !/^Approximate round trip|^\s*Minimum = /.test(l); });
        out = out.slice(0, pi + 1).concat(n ? ['Approximate round trip times in milli-seconds:', '    Minimum = ' + mn + 'ms, Maximum = ' + mx + 'ms, Average = ' + Math.round(avg) + 'ms'] : [], rest);
      }
    }
    return insertNote(out);
  }
  function rewriteTrace(dev, lines, dstIp) {
    var out = lines.slice(), m = model(dev, dstIp), changed = false; if (!m || !m.path) return null;
    for (var i = 0; i < out.length; i++) {
      var hm = /^\s*(\d+)\s/.exec(out[i]); if (!hm || !/ms/.test(out[i])) continue;
      var ip = ipOf(out[i]); if (!ip) continue;
      var k = m.path.findIndex(function (d) { return (d.ports || []).some(function (p) { return p.ip === ip; }) || (d.vlanifs || []).some(function (x) { return x.ip === ip; }); });
      var one = k > 0 ? m.cum[k] : m.cum[Math.min(+hm[1], m.cum.length - 1)];
      var n = 0;
      out[i] = out[i].replace(/(<?)(\d+(?:\.\d+)?)(\s*)(ms|msec)\b/g, function (all, lt, num, sp, unit) { n++; var t = (2 * one + 0.5 + (isHost(dev) ? 0.1 : 0.5)) * (1 + (rnd() * 2 - 1) * 0.15) + (rnd() * 2 - 1) * (m.jitterMs || 0); t = Math.max(0.01, t); return (vendor(dev) === 'pc' && t < 1 ? '<1' : (lt ? '' : '') + Math.max(1, Math.round(t))) + sp + unit; });
      if (n) changed = true;
    }
    return changed ? insertNote(out) : null;
  }
  var PING = /^ping\b/i, TRACE = /^(tracert|traceroute|trace)\b/i;
  var inner = NE.execute;
  NE.execute = function (dev, rawLine) {
    var res = inner.apply(this, arguments);
    try {
      var line = String(rawLine == null ? '' : rawLine).trim();
      if (!dev || !res || !res.lines || !res.lines.length) return res;
      if (dev.cisco && dev.cisco.mode && !/^(user|priv)$/.test(dev.cisco.mode) && !/^do\s/i.test(line)) return res;
      var l2 = line.replace(/^do\s+/i, '');
      if (PING.test(l2)) {
        var ip = ipOf(l2) || ipOf(res.lines.join(' ')); if (!ip) return res;
        var m = model(dev, ip); if (!m) return res;
        var o = rewritePing(dev, res.lines, m); if (o) { var r2 = {}; for (var k in res) r2[k] = res[k]; r2.lines = o; return r2; }
      } else if (TRACE.test(l2)) {
        var ip2 = ipOf(l2); if (!ip2) return res;
        var o2 = rewriteTrace(dev, res.lines, ip2); if (o2) { var r3 = {}; for (var k2 in res) r3[k2] = res[k2]; r3.lines = o2; return r3; }
      }
    } catch (e) {}
    return res;
  };
  root.NEX_NETQ = { setLink: setLink, getLink: getLink, model: function (src, ip) { var m = model(src, ip); return m && { ok: m.ok, rttMs: m.rttMs, lossP: m.lossP, hops: m.hops, links: m.links }; }, seed: seed, simNote: NOTE };
})(typeof window !== 'undefined' ? window : this);
