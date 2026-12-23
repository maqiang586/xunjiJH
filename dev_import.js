/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：关联导入
 *  · 导入一台设备的配置时，按互联地址 / 名字认出画布上对应的占位设备，换成真实型号并把线接到真实端口；
 *  · 命令行面板的「导入配置」：把配置导入到当前这台设备；
 *  · 接管全局导入：H3C 核心配置 → 翻译 + 调用拓扑推断搭周边。
 */
(function (root) {
  var NE = root.NE, H = root.NEX_H3C;
  if (!NE || !H) return;
  var U = H.util, isIp = U.isIp, lenMask = U.lenMask, ip2n = U.ip2n, n2ip = U.n2ip, inNet = U.inNet, esc = U.esc;
  var translate = H.translate, looksH3C = H.looksH3C, origExec = H.vrpExec;
  var Imp = NE.Import;
  if (!Imp || !Imp.applyConfigText) return;
  var origApply = Imp.applyConfigText;
  var buildNeighbors = function (c, i) { return root.NEX_INFER ? root.NEX_INFER.buildNeighbors(c, i) : { made: [], warn: [] }; };
  function cleanText(text) {
    return String(text || '').replace(/\r\n?/g, '\n').split('\n').map(function (l) {
      return l.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/^\s*-+\s*More\s*-+\s*/i, '');
    }).filter(function (l) { var t = l.trim(); return t && !/^[\[<][^\]>]+[\]>]/.test(t); }).join('\n');
  }
  function pickH3CModel(text) {
    return /(GigabitEthernet|Ten-GigabitEthernet)\s*[2-9]\/\d+\/\d+/i.test(text) ? 'S7506E' : 'S5130';
  }
  /** 一份配置的「身份」：主机名 + 所有接口地址 */
  function identity(text) {
    var t = cleanText(text), m = t.match(/^\s*(?:sysname|hostname)\s+(\S+)/im);
    var ips = []; t.replace(/^\s*ip address\s+(\d+\.\d+\.\d+\.\d+)/gim, function (a, ip) { ips.push(ip); return a; });
    return { name: m ? m[1] : null, ips: ips };
  }
  function normName(n) { return String(n || '').toLowerCase().replace(/^to-/, '').replace(/-下联$/, '').replace(/[^a-z0-9\u4e00-\u9fa5]/g, ''); }
  /** 画布上找这份配置对应的占位设备：先按互联地址，再按名字 */
  function findPlaceholder(text) {
    var id = identity(text), phs = NE.Net.devices.filter(function (d) { return d.ph; });
    var byIp = phs.filter(function (d) { return d.ph.kind === 'peer' && id.ips.indexOf(d.ph.nh) >= 0; })[0];
    if (byIp) return byIp;
    if (!id.name) return null;
    var n = normName(id.name);
    return phs.filter(function (d) { var h = normName(d.hostname), ds = normName(d.ph.desc); return n && (h === n || ds === n || (h.length > 2 && n.indexOf(h) >= 0) || (h.length > 2 && h.indexOf(n) >= 0)); })[0] || null;
  }

  /** 把配置导入到指定设备；占位设备或厂商不一致时换成真实型号，并把线接到真实端口 */
  function importIntoDevice(dev, text, fname) {
    var N = NE.Net, raw = cleanText(text), isH = looksH3C(raw);
    var tr = isH ? translate(raw) : null;
    var cfgVendor = isH ? 'H3C' : (/^\s*(hostname|switchport|interface \S+\n\s*no shutdown)/im.test(raw) ? 'Cisco' : 'Huawei');
    var needSwap = !!dev.ph || (cfgVendor !== dev.vendor && dev.type !== 'pc');
    var target = dev, info = { swapped: false, wired: 0, warn: [] };
    if (needSwap) {
      var key = isH ? pickH3CModel(raw) : cfgVendor === 'Cisco' ? (dev.type === 'router' ? 'ISR4331' : 'C9300') : (dev.type === 'router' ? 'AR6121' : 'S5700');
      var ph = dev.ph, x = dev.x, y = dev.y, old = dev.hostname;
      // 记下旧设备的连线（非占位时按端口序号接回）
      var oldLinks = N.cables.filter(function (c) { return c.aDeviceId === dev.id || c.bDeviceId === dev.id; }).map(function (c) {
        var mine = c.aDeviceId === dev.id, pi = dev.ports.findIndex(function (p) { return p.id === (mine ? c.aPortId : c.bPortId); });
        return { idx: pi, peerId: mine ? c.bDeviceId : c.aDeviceId, peerPortId: mine ? c.bPortId : c.aPortId, vlan: (dev.ports[pi] || {}).vlan || 1 };
      });
      N.removeDevice(dev.id);
      target = N.addDevice(key, x, y);
      target.hostname = (tr && tr.sysname) || identity(raw).name || old;
      if (root.NEX_CISCO && target.vendor === 'Cisco') root.NEX_CISCO.init(target);
      info.swapped = true; info.from = old; info.model = NE.TEMPLATES[key].model;
      var body = isH ? tr.lines.join('\n') : raw;
      var res = origApply('设备：' + target.hostname + '（' + NE.TEMPLATES[key].model + '）\n' + body, {});
      info.res = res;
      var core = ph && N.getDevice(ph.coreId);
      var link = function (cp, tp) { if (!cp || !tp || cp.cableId || tp.cableId) return false; var r = N.addCable(core, cp, target, tp); if (r.ok) info.wired++; else info.warn.push(r.message); return r.ok; };
      var corePortOf = function (name) { return core && core.ports.filter(function (p) { return p.name === name; })[0]; };
      var free = function (kind) { return target.ports.filter(function (p) { return !p.cableId && (p.kind === kind || p.kind === 'COMBO' || (kind === 'COMBO')); })[0]; };
      if (ph && core && ph.kind === 'peer') {
        var cp = corePortOf(ph.corePort);
        var tp = target.ports.filter(function (p) { return p.ip === ph.nh; })[0];
        if (!tp && tr) { var vi = tr.info.vlanifs.filter(function (v) { return v.ip === ph.nh; })[0];
          if (vi) { var ap = tr.info.access.filter(function (a) { return a.vlan === vi.vlan; })[0]; if (ap) tp = target.ports.filter(function (p) { return p.name === ap.port; })[0]; } }
        if (!tp) { tp = free(cp ? cp.kind : 'RJ45'); info.warn.push('没找到地址 ' + ph.nh + ' 所在的口，先接在 ' + (tp ? tp.name : '空闲口') + '，可自行改'); }
        link(cp, tp);
      } else if (ph && core && ph.kind === 'agg') {
        var grp = null;
        if (tr) { var gs = Object.keys(tr.info.aggs).map(function (k) { return tr.info.aggs[k]; }).filter(function (g) { return g.members.length; });
          grp = gs.filter(function (g) { return normName(g.desc).indexOf(normName(core.hostname).slice(0, 6)) >= 0; })[0] || gs[0]; }
        var mine = grp ? grp.members.map(function (n) { return target.ports.filter(function (p) { return p.name === n; })[0]; }) : [];
        if (!mine.length) info.warn.push('这份配置里没找到链路聚合口，按空闲口接线');
        ph.coreMembers.forEach(function (m, i) { link(corePortOf(m), mine[i] || free('RJ45')); });
      }
      if (ph && core) {
        // 占位设备上除核心以外的线（比如测试 PC）：接到真实设备的空闲口，VLAN 照旧
        oldLinks.filter(function (l) { return l.peerId !== core.id; }).forEach(function (l) {
          var peer = N.getDevice(l.peerId), pp = peer && N.getPort(peer, l.peerPortId);
          var tp = target.ports.filter(function (p) { return !p.cableId && p.kind !== 'SFP' && (p.vlan || 1) === 1 && p.trunkId == null && p.mode !== 'routed' && !p.ip; }).pop();
          if (!peer || !pp || !tp) return;
          if (l.vlan > 1 && target.type === 'switch') { origExec(target, 'system-view'); origExec(target, 'vlan ' + l.vlan); origExec(target, 'quit'); origExec(target, 'interface ' + tp.name); origExec(target, 'port link-type access'); origExec(target, 'port default vlan ' + l.vlan); origExec(target, 'return'); }
          var r = N.addCable(peer, pp, target, tp); if (r.ok) { info.wired++; info.warn.push(peer.hostname + ' 改接到 ' + tp.name); }
        });
      } else {
        oldLinks.forEach(function (l) { var peer = N.getDevice(l.peerId), pp = peer && N.getPort(peer, l.peerPortId), tp = target.ports[l.idx] || free('RJ45');
          if (peer && pp && tp && !tp.cableId) { var r = N.addCable(peer, pp, target, tp); if (r.ok) info.wired++; } });
      }
    } else {
      var hdr = '设备：' + dev.hostname + '（' + dev.model + '）\n';
      info.res = origApply(hdr + (isH ? tr.lines.join('\n') : raw), {});
      if (tr && tr.sysname) dev.hostname = tr.sysname;
    }
    NE.recomputeOspf && NE.recomputeOspf(); NE.recomputeRip && NE.recomputeRip(); NE.recomputeStp && NE.recomputeStp();
    info.device = target; info.skipped = tr ? tr.skipped : [];
    return info;
  }

  function summaryHtml(info) {
    var r = info.res || {}, html = '';
    if (info.swapped) html += '<b>' + esc(info.from) + '</b> 已换成真实设备 <b>' + esc(info.device.hostname) + '</b>（' + esc(info.model) + '），重新接了 ' + info.wired + ' 根线。';
    else html += '配置已导入到 <b>' + esc(info.device.hostname) + '</b>。';
    if (info.warn.length) html += '<br>' + info.warn.map(esc).join('；');
    var bad = (r.results || []).reduce(function (a, x) { return a.concat(x.failed || []); }, []);
    var tot = (r.results || []).reduce(function (a, x) { return a + (x.total || 0); }, 0), ok = (r.results || []).reduce(function (a, x) { return a + (x.applied || 0); }, 0);
    if (tot) html += '<br>' + ok + '/' + tot + ' 条生效' + (bad.length ? '，未生效：' + bad.slice(0, 8).map(function (f) { return '<code>' + esc(f.cmd) + '</code>'; }).join('、') + (bad.length > 8 ? ' 等' : '') : '') + '。';
    if (info.skipped && info.skipped.length) html += '<br>略过 H3C 特有 / 不模拟的配置 ' + info.skipped.length + ' 条。';
    return html;
  }

  /** 设备里的「导入配置」对话框：粘贴或选文件 */
  function openDeviceImport(dev) {
    if (!dev) return;
    var UIx = NE.UI;
    UIx.openModal('<div class="mh">' + (UIx.LOGO_TAG || '') + '<h2>导入配置到 ' + esc(dev.hostname) + '</h2><button class="btn" id="diClose">关闭</button></div>' +
      '<div class="mb"><p class="hint">把这台设备的 display current-configuration / show running-config 粘贴进来，或选文件。' +
      (dev.ph ? '这是按核心配置推出来的<b>占位设备</b>，导入后会换成真实型号，并按互联地址 / 聚合口把线接到真实端口。' : '华为、思科、H3C 写法都认；厂商和这台设备不一致时会换成对应型号，原来的线按端口顺序接回。') + '</p>' +
      '<textarea id="diText" spellcheck="false" style="width:100%;min-height:220px;font:12px/1.5 Consolas,monospace;background:rgba(0,0,0,.25);color:inherit;border:1px solid var(--line);border-radius:8px;padding:8px"></textarea>' +
      '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn" id="diFile">选择文件…</button><span style="flex:1"></span><button class="btn primary" id="diGo">导入</button></div>' +
      '<div id="diOut" class="hint" style="margin-top:10px"></div></div>');
    var fname = null;
    document.getElementById('diClose').onclick = UIx.closeModal;
    document.getElementById('diFile').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.cfg,.log,.conf,text/plain';
      inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; fname = f.name; var rd = new FileReader(); rd.onload = function () { document.getElementById('diText').value = String(rd.result || ''); }; rd.readAsText(f, 'utf-8'); };
      inp.click();
    };
    document.getElementById('diGo').onclick = function () {
      var t = document.getElementById('diText').value;
      if (!t.trim()) { document.getElementById('diOut').textContent = '先粘贴配置或选文件。'; return; }
      var info = importIntoDevice(dev, t, fname);
      UIx.persist(); UIx.render();
      document.getElementById('diOut').innerHTML = summaryHtml(info);
      UIx.toast && UIx.toast('已导入到 ' + info.device.hostname, 'good');
      if (info.swapped && UIx.openConsole) { var b = document.getElementById('diGo'); b.textContent = '完成'; b.onclick = function () { UIx.closeModal(); UIx.openConsole(info.device); }; }
    };
  }
  root.NEX_DEVIMP = { open: openDeviceImport, importIntoDevice: importIntoDevice, findPlaceholder: findPlaceholder };
  /* ======================= 接管导入 ======================= */
    Imp.applyConfigText = function (text, opts) {
      if (/^\s*设备\s*[:：]/m.test(text)) return origApply.call(this, text, opts);
      // 关联设备：画布上有对应的占位设备（按互联地址 / 名字认出来）→ 替换并接线
      var ph = findPlaceholder(text);
      if (ph) {
        var inf = importIntoDevice(ph, text);
        var r0 = inf.res || { ok: true, results: [] };
        r0.ok = true; r0.message = summaryHtml(inf) + '<br>' + (r0.message || '');
        return r0;
      }
      if (!looksH3C(text)) return origApply.call(this, text, opts);
      var tr = translate(text);
      var host = tr.sysname || 'H3C-Core';
      var exists = NE.Net.devices.some(function (d) { return d.hostname === host; });
      var before = NE.Net.devices.length;
      var res = origApply.call(this, '设备：' + host + '（S7506E）\n' + tr.lines.join('\n'), Object.assign({}, opts || {}, { target: null }));
      var core = NE.Net.devices.filter(function (d) { return d.hostname === host; })[0];
      var nb = { made: [], warn: [] };
      if (core && !exists) {
        if (NE.Net.devices.length === 1 || before === 0) { core.x = 640; core.y = 380; }
        nb = buildNeighbors(core, tr.info);
      }
      var groups = {};
      tr.skipped.forEach(function (s) { (groups[s.why] = groups[s.why] || []).push(s.line); });
      var html = '<b>识别为 H3C 配置（' + esc(host) + '），已翻译成模拟器命令导入。</b>';
      if (nb.made.length) html += '<br>按配置自动搭了周边 ' + nb.made.length + ' 台：' + nb.made.map(esc).join('；') + '。';
      if (nb.warn.length) html += '<br>' + nb.warn.map(esc).join('；');
      var keys = Object.keys(groups);
      if (keys.length) html += '<br>略过（H3C 特有或模拟器不模拟）：' + keys.map(function (k) { return esc(k) + ' ' + groups[k].length + ' 条'; }).join('、') + '。';
      res.message = html + '<br>' + (res.message || '');
      res.h3c = { translated: tr, neighbors: nb };
      return res;
    };
})(window);
