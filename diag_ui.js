/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：诊断工具集成（排错模式 / 配置体检 / 数据包动画）
 * ------------------------------------------------------------
 * 算法在 nex_diag/diag/*.js（小哈写的 NEX_DIAG 包，原样收录、不改），这里只做三件事：
 *   1. 按 INTERFACE.md 第 6 节用 NEX_SIDE.register 接到左栏三个入口；
 *   2. 把引擎的真实拓扑（Net.devices / Net.cables）交给 NEX_DIAG，结果画成弹窗；
 *   3. 数据包动画按 frames 在画布上播放（小圆点沿连线走），排错结果可在拓扑上标出故障点。
 *
 * 主人 2026-12-24 定的假设：
 *   A3 接口 ACL 没命中任何规则 = 拒绝（和引擎一致），所以排错、动画一律传 aclDefault:'deny'，
 *      不用包里的默认放行。
 *   其余假设按小哈 HANDOFF 接受。动态路由：引擎把 OSPF / RIP / BGP 学到的路由也写在 dev.routes 里
 *   （带 proto），包里的选路本来就读 dev.routes，所以 routesOf 回调不需要另补。
 *   体检的「配置未保存」：引擎 save 时存的是 NE.runningConfig(dev)，这里回调也用同一份，避免思科误报。
 */
(function (root) {
  'use strict';
  var doc = root.document, NE = root.NE, D = root.NEX_DIAG;
  if (!doc || !NE || !D || !root.NEX_SIDE) return;
  var ACL_DEFAULT = 'deny';

  // 动画也要按默认拒绝：packetanim 内部调用 forward.trace 时没带 aclDefault，这里给 trace 补上缺省值（不改包）
  if (D.forward && D.forward.trace && !D.forward.__nexAcl) {
    var rawTrace = D.forward.trace;
    D.forward.trace = function (idx, src, dstIp, opts) {
      opts = Object.assign({}, opts || {});
      if (!opts.aclDefault) opts.aclDefault = ACL_DEFAULT;
      return rawTrace.call(this, idx, src, dstIp, opts);
    };
    D.forward.__nexAcl = 1;
  }

  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function topo(ctx) { return { devices: (ctx && ctx.devices) || NE.Net.devices, cables: (ctx && ctx.cables) || NE.Net.cables }; }
  function runCfg(dev) { var r = NE.runningConfig(dev); return Array.isArray(r) ? r : String(r || ''); }
  function hasIp(d) {
    return (d.ports || []).some(function (p) { return p.ip; }) || (d.vlanifs || []).some(function (v) { return v.ip; }) || (d.subifs || []).some(function (s) { return s.ip; });
  }
  function devOptions(sel, onlyIp) {
    return NE.Net.devices.filter(function (d) { return !onlyIp || hasIp(d); }).map(function (d) {
      return '<option value="' + esc(d.id) + '"' + (sel === d.id ? ' selected' : '') + '>' + esc(d.hostname) + '</option>';
    }).join('');
  }
  function shell(title, body) {
    NE.UI.openModal('<div class="mh">' + (NE.UI.LOGO_TAG || '') + '<h2>' + esc(title) + '</h2><button class="btn" id="mClose">关闭</button></div><div class="mb nexdiag">' + body + '</div>');
    var c = $('mClose'); if (c) c.onclick = function () { NE.UI.closeModal(); };
  }
  function errBox(r) { return '<p class="dg-bad">出错：' + esc(r && r.error ? r.error.message : '未知错误') + '</p>'; }
  function warnBox(w) { return w && w.length ? '<p class="dg-dim">提示：' + w.map(esc).join('；') + '</p>' : ''; }
  function emptyTip() { return '<p class="dg-dim">画布上还没有设备。先加载一个实训实验或放几台设备再来。</p>'; }

  /* ---------------- 拓扑上标出设备 ---------------- */
  var markTimer = null;
  function mark(ids, ms) {
    clearMarks();
    (ids || []).forEach(function (id) {
      var c = doc.querySelector('#cards .card[data-id="' + id + '"]'); if (c) c.classList.add('dg-mark');
    });
    if (ms) markTimer = setTimeout(clearMarks, ms);
  }
  function clearMarks() {
    clearTimeout(markTimer);
    Array.prototype.forEach.call(doc.querySelectorAll('#cards .card.dg-mark'), function (c) { c.classList.remove('dg-mark'); });
  }

  /* ======================= 排错模式 ======================= */
  var lastQ = { src: null, dst: '', service: 'icmp' };
  function openTroubleshoot(ctx) {
    if (!NE.Net.devices.length) return shell('排错模式', emptyTip());
    var src = lastQ.src && NE.Net.getDevice(lastQ.src) ? lastQ.src : (ctx && ctx.selected ? ctx.selected.id : null);
    var body =
      '<div class="dg-form">' +
      '<label>源<select id="dgSrc">' + devOptions(src, true) + '</select></label>' +
      '<label>目的<input id="dgDst" placeholder="设备名或 IP" value="' + esc(lastQ.dst) + '" list="dgDevs"></label>' +
      '<datalist id="dgDevs">' + NE.Net.devices.filter(hasIp).map(function (d) { return '<option value="' + esc(d.hostname) + '">'; }).join('') + '</datalist>' +
      '<label>业务<select id="dgSvc">' + ['icmp', 'http', 'https', 'dns', 'ssh', 'telnet', 'ftp'].map(function (s) { return '<option' + (s === lastQ.service ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>' +
      '<button class="btn primary" id="dgGo">诊断</button><button class="btn" id="dgAll">全网扫一遍</button></div>' +
      '<p class="dg-dim">逐跳检查：接口状态、VLAN、网关、路由、ACL（没命中规则按拒绝）、回程。</p><div id="dgOut"></div>';
    shell('排错模式', body);
    $('dgGo').onclick = function () {
      lastQ = { src: $('dgSrc').value, dst: $('dgDst').value.trim(), service: $('dgSvc').value };
      if (!lastQ.dst) { $('dgOut').innerHTML = '<p class="dg-bad">请填目的（设备名或 IP）。</p>'; return; }
      var r = D.troubleshoot.diagnose(topo(ctx), { src: lastQ.src, dst: lastQ.dst, service: lastQ.service }, { aclDefault: ACL_DEFAULT });
      $('dgOut').innerHTML = renderDiag(r) + (r && r.ok ? realBox(NE.Net.getDevice(lastQ.src), r) : '');
      bindMark();
    };
    $('dgAll').onclick = function () {
      var r = D.troubleshoot.diagnoseAll(topo(ctx), { aclDefault: ACL_DEFAULT });
      if (!r.ok) { $('dgOut').innerHTML = errBox(r); return; }
      if (!r.rows.length) { $('dgOut').innerHTML = '<p class="dg-dim">没有配了地址的终端（PC / 服务器），全网扫描只在终端之间做。</p>'; return; }
      $('dgOut').innerHTML = '<p><b>' + (r.rows.length - r.failed) + '/' + r.rows.length + '</b> 对终端互通' + (r.failed ? '，<span class="dg-bad">' + r.failed + ' 对不通</span>' : '') + '</p>' +
        '<table class="dg-tb"><tr><th>源</th><th>目的</th><th>结果</th><th>原因</th></tr>' +
        r.rows.map(function (x) { return '<tr><td>' + esc(x.src) + '</td><td>' + esc(x.dst) + '</td><td>' + (x.reachable ? '<span class="dg-ok">通</span>' : '<span class="dg-bad">不通</span>') + '</td><td>' + esc(x.reachable ? '' : x.summary) + '</td></tr>'; }).join('') + '</table>';
    };
    if (lastQ.dst) $('dgGo').onclick();
  }
  var markIds = [];
  function renderDiag(r) {
    if (!r || !r.ok) return errBox(r);
    markIds = [];
    var h = '<p class="' + (r.reachable ? 'dg-ok' : 'dg-bad') + '"><b>' + (r.reachable ? '通' : '不通') + '</b>　' + esc(r.summary) + '</p>';
    if (r.findings.length) {
      h += '<div class="dg-list">' + r.findings.map(function (f) {
        if (f.at && f.at.deviceId) markIds.push(f.at.deviceId);
        return '<div class="dg-it bad"><b>' + esc(f.title) + '</b>' + (f.direction === 'return' ? '<i>回程</i>' : '') +
          '<span>' + esc(f.message) + '</span>' + (f.at ? '<span class="dg-dim">位置：' + esc(f.at.hostname) + (f.at.portName ? ' ' + esc(f.at.portName) : '') + '</span>' : '') +
          (f.fix ? '<span class="dg-fix">怎么改：' + esc(f.fix) + '</span>' : '') + '</div>';
      }).join('') + '</div><button class="btn" id="dgMark">在拓扑上标出故障点</button>';
    }
    h += pathTable('去程', r.forward) + (r.back ? pathTable('回程', r.back) : '');
    return h + warnBox(r.warnings);
  }
  /* 引擎实测对照：同一对地址用引擎自己的 ping 推演再走一遍（不写命令历史）。
   * 小哈的包不覆盖防火墙安全策略、NAT（HANDOFF 第 3 节），引擎覆盖；引擎目前不检查回程报文的接口 ACL，包会检查。 */
  function uncovered(dev) { return dev.type === 'firewall' || (NE.hasNatConfig && NE.hasNatConfig(dev)) || (dev.fw && (dev.fw.policies || []).length) || dev.vendor === 'Cisco' && /ASA/i.test(dev.key || ''); }
  function realCheck(src, r) {
    if (!src || !NE.ping) return null;
    var p; try { p = NE.ping(src, r.dstIp); } catch (e) { return null; }
    var why = '';
    if (!!p.ok !== !!r.reachable) {
      if (NE.Net.devices.some(uncovered)) why = 'fw-nat';
      else if (!p.ok && /私网源地址/.test(p.reason || '')) why = 'private-src';
      else if (r.findings.some(function (f) { return f.direction === 'return' && f.code === 'ACL_DENY'; }) && p.ok) why = 'acl-return';
      else why = 'other';
    }
    return { ok: !!p.ok, reason: p.reason || '', why: why };
  }
  function realBox(src, r) {
    var c = realCheck(src, r); if (!c) return '';
    var h = '<p class="dg-dim">引擎实测（ping 推演）：<b class="' + (c.ok ? 'dg-ok' : 'dg-bad') + '">' + (c.ok ? '通' : '不通') + '</b>' + (c.ok ? '' : '　' + esc(c.reason)) + '</p>';
    if (c.why === 'fw-nat') h += '<p class="dg-mid">两边结论不同：本拓扑有防火墙安全策略或 NAT，排错模式暂不覆盖这两项，以引擎实测为准。</p>';
    else if (c.why === 'private-src') h += '<p class="dg-mid">两边结论不同：引擎模拟了公网丢弃私网源地址（出口要配 NAT），排错模式不检查这一项，以引擎实测为准。</p>';
    else if (c.why === 'acl-return') h += '<p class="dg-mid">两边结论不同：排错模式检查了回程报文的接口 ACL（真机是无状态过滤，回程也会被拦），引擎的 ping 目前只查去程 ACL。</p>';
    else if (c.why) h += '<p class="dg-mid">两边结论不同，请以引擎实测为准。</p>';
    return h;
  }
  function pathTable(title, leg) {
    if (!leg || !leg.events || !leg.events.length) return '';
    var rows = leg.events.map(function (e) {
      if (e.type === 'l2') return '<tr><td>二层</td><td>' + esc(e.from.hostname) + ' ' + esc(e.from.portName || '') + ' → ' + esc(e.to.hostname) + ' ' + esc(e.to.portName || '') + '</td><td>' + (e.vlan != null ? 'VLAN ' + e.vlan : '') + '</td></tr>';
      if (e.type === 'l3') return '<tr><td>三层</td><td>' + esc(e.from.hostname) + ' 选路 ' + esc(e.via || '') + (e.nextHop ? ' 下一跳 ' + esc(e.nextHop) : '') + '</td><td>' + esc(e.egress || '') + '</td></tr>';
      if (e.type === 'drop') return '<tr class="dg-bad"><td>丢弃</td><td>' + esc(e.at ? e.at.hostname : '') + '：' + esc(e.detail || e.code) + '</td><td>' + esc(e.code) + '</td></tr>';
      if (e.type === 'arrive' || e.type === 'deliver') return '<tr class="dg-ok"><td>送达</td><td>' + esc(e.at ? e.at.hostname : '') + '</td><td></td></tr>';
      return '<tr><td>' + esc(e.type) + '</td><td colspan="2">' + esc(e.at ? e.at.hostname : '') + '</td></tr>';
    }).join('');
    return '<h4 class="dg-h">' + title + '逐跳</h4><table class="dg-tb">' + rows + '</table>';
  }
  function bindMark() {
    var b = $('dgMark'); if (!b) return;
    b.onclick = function () { NE.UI.closeModal(); mark(markIds, 8000); NE.UI.toast('故障点已用红框标出（8 秒后消失）', ''); };
  }

  /* ======================= 配置体检 ======================= */
  function openCfgcheck(ctx) {
    if (!NE.Net.devices.length) return shell('配置体检', emptyTip());
    var r = D.cfgcheck.check(topo(ctx), { runningConfig: runCfg });
    if (!r.ok) return shell('配置体检', errBox(r));
    var sevName = { error: '错误', warn: '警告', info: '提示' };
    var cats = Object.keys(r.byCategory || {}).map(function (k) { return esc(k) + ' ' + r.byCategory[k]; }).join('　');
    var h = '<div class="dg-score ' + (r.score >= 90 ? 'ok' : r.score >= 60 ? 'mid' : 'bad') + '"><b>' + r.score + '</b><span>分</span></div>' +
      '<p>错误 <b class="dg-bad">' + r.counts.error + '</b>　警告 <b class="dg-mid">' + r.counts.warn + '</b>　提示 <b>' + r.counts.info + '</b>' + (cats ? '<br><span class="dg-dim">' + cats + '</span>' : '') + '</p>';
    if (!r.issues.length) h += '<p class="dg-ok">没发现问题。</p>';
    else h += '<table class="dg-tb"><tr><th>级别</th><th>设备</th><th>对象</th><th>问题</th><th>怎么改</th></tr>' + r.issues.map(function (x) {
      return '<tr class="sev-' + x.severity + '"><td>' + sevName[x.severity] + '</td><td><a href="#" data-dev="' + esc(x.deviceId) + '">' + esc(x.hostname) + '</a></td><td>' + esc(x.target || '') + '</td><td>' + esc(x.message) + '</td><td>' + esc(x.fix || '') + '</td></tr>';
    }).join('') + '</table>';
    shell('配置体检', h + '<p class="dg-dim">规则：弱口令、在用接口未描述、配置未保存、地址冲突/保留地址/网段重叠、VLAN 未创建/两端不一致。评分 100 − 15×错误 − 5×警告 − 1×提示。</p>' + warnBox(r.warnings));
    Array.prototype.forEach.call(doc.querySelectorAll('.nexdiag a[data-dev]'), function (a) {
      a.onclick = function (e) { e.preventDefault(); NE.UI.closeModal(); mark([a.getAttribute('data-dev')], 6000); };
    });
  }

  /* ======================= 数据包动画 ======================= */
  var anim = null;
  function openPacketanim(ctx) {
    if (!NE.Net.devices.length) return shell('数据包动画', emptyTip());
    var src = ctx && ctx.selected ? ctx.selected.id : lastQ.src;
    var body = '<div class="dg-form">' +
      '<label>类型<select id="paType"><option value="unicast">单播</option><option value="broadcast">广播（如 ARP）</option></select></label>' +
      '<label>源<select id="paSrc">' + devOptions(src, false) + '</select></label>' +
      '<label id="paDstL">目的<input id="paDst" placeholder="设备名或 IP" value="' + esc(lastQ.dst) + '" list="paDevs"></label>' +
      '<datalist id="paDevs">' + NE.Net.devices.filter(hasIp).map(function (d) { return '<option value="' + esc(d.hostname) + '">'; }).join('') + '</datalist>' +
      '<label>速度<select id="paSpd"><option value="900">慢</option><option value="600" selected>中</option><option value="300">快</option></select></label>' +
      '<button class="btn primary" id="paGo">播放</button></div><div id="paOut"><p class="dg-dim">在画布上播放：蓝点是报文，绿色是送达，红色是被丢弃的位置。</p></div>';
    shell('数据包动画', body);
    $('paType').onchange = function () { $('paDstL').style.display = this.value === 'broadcast' ? 'none' : ''; };
    $('paGo').onclick = function () {
      var type = $('paType').value, sc = type === 'broadcast' ? { type: 'broadcast', src: $('paSrc').value, label: 'ARP 广播' } : { type: 'unicast', src: $('paSrc').value, dst: $('paDst').value.trim() };
      if (type === 'unicast' && !sc.dst) { $('paOut').innerHTML = '<p class="dg-bad">请填目的（设备名或 IP）。</p>'; return; }
      if (type === 'unicast') lastQ.dst = sc.dst;
      var a = D.packetanim.build(topo(ctx), sc, { stepMs: +$('paSpd').value });
      if (!a.ok) { $('paOut').innerHTML = errBox(a); return; }
      NE.UI.closeModal();
      play(a);
    };
  }
  function portXY(ref) {
    var dev = ref && NE.Net.getDevice(ref.deviceId); if (!dev) return null;
    var i = ref.portId != null ? dev.ports.findIndex(function (p) { return p.id === ref.portId; }) : -1;
    if (i < 0) { var w = NE.UI.cardW ? NE.UI.cardW(dev) : 120, h = NE.UI.cardHeight ? NE.UI.cardHeight(dev) : 60; return { x: dev.x + w / 2, y: dev.y + h / 2 }; }
    return NE.UI.portCenter(dev, i);
  }
  function stop() {
    if (!anim) return;
    anim.timers.forEach(clearTimeout);
    if (anim.layer && anim.layer.parentNode) anim.layer.parentNode.removeChild(anim.layer);
    if (anim.bar && anim.bar.parentNode) anim.bar.parentNode.removeChild(anim.bar);
    anim = null; clearMarks();
  }
  function play(a) {
    stop();
    var svgNS = 'http://www.w3.org/2000/svg', top = $('wiresTop');
    var layer = doc.createElementNS(svgNS, 'g'); layer.setAttribute('class', 'dg-anim'); if (top) top.appendChild(layer);
    var bar = doc.createElement('div'); bar.className = 'dg-bar';
    var res = a.kind === 'broadcast' || a.summary.result === 'flooded' ? '广播覆盖 ' + (a.summary.reached || []).length + ' 处，' + (a.summary.copies || 0) + ' 份拷贝' :
      a.summary.result === 'delivered' ? '送达' + (a.summary.hops != null ? '，' + a.summary.hops + ' 跳' : '') : '被丢弃：' + (a.summary.reason || a.summary.dropCode || '');
    bar.innerHTML = '<b>数据包动画</b><span id="dgStep">准备…</span><button class="btn" id="dgReplay">重播</button><button class="btn" id="dgStop">关闭</button>';
    ($('stage') || doc.body).appendChild(bar);
    anim = { timers: [], layer: layer, bar: bar, data: a };
    $('dgStop').onclick = stop;
    $('dgReplay').onclick = function () { play(a); };
    var dur = a.stepMs;
    function dot(p, cls) {
      var c = doc.createElementNS(svgNS, 'circle'); c.setAttribute('r', '7'); c.setAttribute('class', 'dg-pkt ' + (cls || ''));
      c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); layer.appendChild(c); return c;
    }
    function moveDot(from, to) {
      var p0 = portXY(from), p1 = portXY(to); if (!p0 || !p1) return;
      var c = dot(p0), t0 = null, ms = Math.max(120, dur * 0.85);
      function stepF(ts) {
        if (!anim || anim.layer !== layer) return;
        if (t0 == null) t0 = ts; var k = Math.min(1, (ts - t0) / ms);
        c.setAttribute('cx', p0.x + (p1.x - p0.x) * k); c.setAttribute('cy', p0.y + (p1.y - p0.y) * k);
        if (k < 1) root.requestAnimationFrame(stepF); else setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 60);
      }
      root.requestAnimationFrame(stepF);
    }
    function label(ref, text, cls) {
      var p = portXY(ref); if (!p) return;
      var t = doc.createElementNS(svgNS, 'text'); t.setAttribute('x', p.x + 10); t.setAttribute('y', p.y - 10); t.setAttribute('class', 'dg-lbl ' + (cls || ''));
      t.textContent = text; layer.appendChild(t);
    }
    a.frames.forEach(function (fr) {
      anim.timers.push(setTimeout(function () {
        if (!anim || anim.layer !== layer) return;
        var txt = [];
        fr.events.forEach(function (e) {
          if (e.type === 'emit') { label(e.at, e.label || '发出'); txt.push(e.at.hostname + ' 发出 ' + (e.label || '')); }
          else if (e.type === 'move') { moveDot(e.from, e.to); txt.push(e.from.hostname + ' → ' + e.to.hostname + (e.vlan != null ? '（VLAN ' + e.vlan + '）' : '')); }
          else if (e.type === 'route') { txt.push(e.at.hostname + ' 查路由（' + (e.via || '') + (e.nextHop ? '，下一跳 ' + e.nextHop : '') + '）'); }
          else if (e.type === 'drop') { var p = portXY(e.at); if (p) dot(p, 'drop'); label(e.at, '丢弃', 'bad'); mark([e.at.deviceId]); txt.push(e.at.hostname + ' 丢弃：' + (e.reason || e.code)); }
          else if (e.type === 'arrive' || e.type === 'receive') { var q = portXY(e.at); if (q) dot(q, 'ok'); txt.push(e.at.hostname + (e.type === 'arrive' ? ' 收到' : ' 收到广播')); }
        });
        var s = $('dgStep'); if (s) s.textContent = '第 ' + (fr.index + 1) + '/' + a.frames.length + ' 步：' + txt.join('；');
      }, fr.t));
    });
    anim.timers.push(setTimeout(function () { var s = $('dgStep'); if (s) s.textContent = '结果：' + res; }, a.frames.length * dur + 200));
  }

  /* ======================= 注册到左栏 ======================= */
  root.NEX_SIDE.register('troubleshoot', { title: '排错模式', open: openTroubleshoot, close: function () { NE.UI.closeModal(); clearMarks(); } });
  root.NEX_SIDE.register('cfgcheck', { title: '配置体检', open: openCfgcheck, close: function () { NE.UI.closeModal(); clearMarks(); } });
  root.NEX_SIDE.register('packetanim', { title: '数据包动画', open: openPacketanim, close: stop });
  root.NEX_DIAG_UI = { aclDefault: ACL_DEFAULT, realCheck: realCheck, play: play, stop: stop, mark: mark, runCfg: runCfg };
})(window);
