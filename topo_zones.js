/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：分区框（混合式拓扑的一部分）
 * ------------------------------------------------------------
 * 在画布上画带名字的虚线框，把设备按区域圈起来（核心区 / 接入区 / DMZ / 外网 …）。
 * 数据在 NE.Net.zones（{ id, x, y, w, h, name, color }），随自动保存、拓扑管理（命名保存 / 导入导出 .nettopo.json）
 * 和配置导出文件（@zone 行）一起走。
 * 操作：拖标题移动框（框里的设备一起移动）；拖右下角改大小；点色点换颜色；双击标题改名；× 删除。
 */
(function (root) {
  'use strict';
  var NE = root.NE, doc = root.document;
  if (!NE || !NE.Net) return;
  var COLORS = ['#2f81f7', '#3fb950', '#d29922', '#a371f7', '#f85149', '#39c5cf'];
  function UI() { return NE.UI; }
  function zones() { return NE.Net.zones || (NE.Net.zones = []); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function uid() { return 'zone' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  var editing = null;

  function render() {
    var host = doc.getElementById('zones'); if (!host) return;
    host.innerHTML = '';
    zones().forEach(function (z) {
      var el = doc.createElement('div');
      el.className = 'zone'; el.dataset.id = z.id;
      el.style.left = z.x + 'px'; el.style.top = z.y + 'px'; el.style.width = z.w + 'px'; el.style.height = z.h + 'px';
      el.style.setProperty('--zc', z.color || COLORS[0]);
      el.innerHTML = '<div class="zbg"></div><div class="zt"><span class="zdot" title="换颜色"></span>' +
        (editing === z.id ? '<input value="' + esc(z.name) + '" />' : '<span class="zn">' + esc(z.name || '未命名区域') + '</span>') +
        '<span class="zf" title="自动包住框里的设备">⤢</span><span class="zx" title="删除分区框">×</span></div><div class="zr" title="拖动改大小"></div>' +
        '<div class="ze ze-t" title="拖动移动分区框"></div><div class="ze ze-b" title="拖动移动分区框"></div><div class="ze ze-l" title="拖动移动分区框"></div><div class="ze ze-r" title="拖动移动分区框"></div>';
      host.appendChild(el);
      bind(el, z);
    });
  }

  function save() { try { UI().persist(); } catch (e) {} }
  function redraw() { try { UI().render(); } catch (e) { render(); } }

  /** 设备算在框里：中心在框内，或卡片面积有一半以上在框内（压边的设备也跟着走，不丢） */
  function inZone(d, z) {
    var w = UI().cardW ? UI().cardW(d) : 100, h = UI().cardHeight ? UI().cardHeight(d) : 80;
    var cx = d.x + w / 2, cy = d.y + h / 2;
    if (cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h) return true;
    var ix = Math.max(0, Math.min(d.x + w, z.x + z.w) - Math.max(d.x, z.x)), iy = Math.max(0, Math.min(d.y + h, z.y + z.h) - Math.max(d.y, z.y));
    return ix * iy >= 0.5 * w * h;
  }
  function zoneInZone(a, z) { return a !== z && a.x >= z.x && a.y >= z.y && a.x + a.w <= z.x + z.w && a.y + a.h <= z.y + z.h; }

  function drag(handle, onMove, onEnd) {
    handle.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      if (ev.target.closest('.zdot,.zx,input')) return;
      ev.stopPropagation(); ev.preventDefault();
      var sx = ev.clientX, sy = ev.clientY, moved = false;
      function mv(e) {
        var s = UI().scale || 1, dx = (e.clientX - sx) / s, dy = (e.clientY - sy) / s;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
        moved = true; onMove(dx, dy);
      }
      // 监听挂在 window 上：拖动中画布会重绘（框和卡片重建），挂在旧元素上会丢事件
      function up() { root.removeEventListener('pointermove', mv); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up); if (moved) onEnd(); }
      root.addEventListener('pointermove', mv); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    });
  }

  function bind(el, z) {
    var t = el.querySelector('.zt'), r = el.querySelector('.zr');
    // 拖标题或边框：框、框里的设备、文字注释、套在里面的小分区框一起移动；连线跟着设备重画
    var start = null, raf = 0;
    function moveTo(dx, dy) {
      if (!start) start = {
        x: z.x, y: z.y,
        devs: NE.Net.devices.filter(function (d) { return inZone(d, z); }).map(function (d) { return { d: d, x: d.x, y: d.y }; }),
        labels: (NE.Net.labels || []).filter(function (l) { return l.x >= z.x && l.x <= z.x + z.w && l.y >= z.y && l.y <= z.y + z.h; }).map(function (l) { return { l: l, x: l.x, y: l.y }; }),
        subs: zones().filter(function (a) { return zoneInZone(a, z); }).map(function (a) { return { a: a, x: a.x, y: a.y }; })
      };
      z.x = Math.round(start.x + dx); z.y = Math.round(start.y + dy);
      start.devs.forEach(function (o) { o.d.x = Math.round(o.x + dx); o.d.y = Math.round(o.y + dy); });
      start.labels.forEach(function (o) { o.l.x = Math.round(o.x + dx); o.l.y = Math.round(o.y + dy); });
      start.subs.forEach(function (o) { o.a.x = Math.round(o.x + dx); o.a.y = Math.round(o.y + dy); });
      if (!raf) raf = (root.requestAnimationFrame || setTimeout)(function () { raf = 0; redraw(); });
    }
    function endMove() { start = null; redraw(); save(); }
    drag(t, moveTo, endMove);
    Array.prototype.forEach.call(el.querySelectorAll('.ze'), function (e) { drag(e, moveTo, endMove); });
    var rs = null;
    drag(r, function (dx, dy) {
      if (!rs) rs = { w: z.w, h: z.h };
      z.w = Math.max(80, Math.round(rs.w + dx)); z.h = Math.max(60, Math.round(rs.h + dy));
      el.style.width = z.w + 'px'; el.style.height = z.h + 'px';
    }, function () { rs = null; save(); });
    el.querySelector('.zdot').onclick = function (ev) {
      ev.stopPropagation();
      var i = COLORS.indexOf(z.color); z.color = COLORS[(i + 1) % COLORS.length]; save(); render();
    };
    el.querySelector('.zf').onclick = function (ev) { ev.stopPropagation(); fit(z); };
    el.querySelector('.zx').onclick = function (ev) {
      ev.stopPropagation();
      var go = function () { NE.Net.zones = zones().filter(function (o) { return o.id !== z.id; }); save(); render(); };
      if (root.NEX_ASK) root.NEX_ASK('删除分区框「' + (z.name || '未命名区域') + '」？（框里的设备不会删）', '删除', go); // 2026-12-24 B 批修：原来少传按钮文字，确认后报 onOk is not a function、删不掉 else go();
    };
    t.addEventListener('dblclick', function (ev) { ev.stopPropagation(); rename(z); });
    var inp = t.querySelector('input');
    if (inp) {
      var done = function () { if (editing !== z.id) return; z.name = inp.value.trim() || z.name; editing = null; save(); render(); };
      inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') done(); if (e.key === 'Escape') { editing = null; render(); } });
      inp.addEventListener('blur', done);
      inp.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
      if (inp.select) inp.select();
    }
  }
  function rename(z) { editing = z.id; render(); }
  /** 自动包住：框里（按设备中心算）的设备外扩一圈；框里没设备就不动 */
  function fit(z) {
    var ui = UI(), ds = NE.Net.devices.filter(function (d) { return inZone(d, z); });
    if (!ds.length) { ui.toast && ui.toast('框里还没有设备：先把设备拖进框里再点 ⤢'); return; }
    var W = function (d) { return ui.cardW ? ui.cardW(d) : 100; }, H = function (d) { return ui.cardHeight ? ui.cardHeight(d) : 80; };
    var x0 = Math.min.apply(null, ds.map(function (d) { return d.x; })) - 28, y0 = Math.min.apply(null, ds.map(function (d) { return d.y; })) - 36;
    var x1 = Math.max.apply(null, ds.map(function (d) { return d.x + W(d); })) + 28, y1 = Math.max.apply(null, ds.map(function (d) { return d.y + H(d); })) + 24;
    z.x = Math.round(x0); z.y = Math.round(y0); z.w = Math.max(80, Math.round(x1 - x0)); z.h = Math.max(60, Math.round(y1 - y0));
    save(); render();
  }

  /** 在视口中间加一个分区框；如果有选中的设备，框住它 */
  function add(name) {
    var ui = UI(), st = doc.getElementById('stage');
    var rect = st ? st.getBoundingClientRect() : { left: 0, top: 0, width: 800, height: 600 };
    var c = ui.screenToWorld ? ui.screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2) : { x: 200, y: 200 };
    var z = { id: uid(), x: Math.round(c.x - 180), y: Math.round(c.y - 120), w: 360, h: 240, name: name || ('区域 ' + (zones().length + 1)), color: COLORS[zones().length % COLORS.length] };
    var sel = ui.selDev && NE.Net.getDevice(ui.selDev);
    if (sel) { z.x = sel.x - 30; z.y = sel.y - 34; z.w = Math.max(200, (ui.cardW ? ui.cardW(sel) : 100) + 60); z.h = Math.max(140, (ui.cardHeight ? ui.cardHeight(sel) : 80) + 64); }
    zones().push(z); save(); render(); rename(z);
    return z;
  }

  function removeZone(id) { var n = zones().length; NE.Net.zones = zones().filter(function (o) { return o.id !== id; }); if (NE.Net.zones.length !== n) { save(); render(); return true; } return false; }
  function renameZone(id, name) { var z = zones().filter(function (o) { return o.id === id; })[0]; if (!z || !String(name || '').trim()) return false; z.name = String(name).trim(); save(); render(); return true; }
  root.NEX_ZONES = { render: render, add: add, list: zones, remove: removeZone, rename: renameZone, fit: function (id) { var z = zones().filter(function (o) { return o.id === id; })[0]; if (z) fit(z); } };
})(window);
