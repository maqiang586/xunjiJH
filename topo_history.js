/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：画布撤销 / 重做 + 框选多台设备（NEX_HIST）—— 小哈 2026-12-24
 * ------------------------------------------------------------
 * 撤销 / 重做：每次画布改动（引擎写本地存档 LS_KEY 时）记一份快照；比较时忽略平移缩放，只看拓扑本身（设备、连线、配置、文字、分区框）。
 *   连续改动 300ms 内合成一步；最多记 60 步。Ctrl+Z 撤销，Ctrl+Y / Ctrl+Shift+Z 重做（光标在输入框或命令行里时不拦截）。
 *   撤销时保留当前视图（平移、缩放）和已打开的命令行标签；被撤销掉的设备，其标签自动关掉。当前拓扑在图库里的那份会同步写回。
 * 框选：按住 Shift 在画布空白处拖，或打开工具条「框选」后直接拖，拉出矩形，选中框内设备（按设备中心算）；Shift 再框是追加。
 *   选中后拖任意一台，其它选中的一起移动；Delete / Backspace 删除选中的（先确认，一次确认全删）；Esc 或点空白取消；Ctrl+A 全选。
 * 对外：NEX_HIST = {
 *   undo() / redo()            → 是否成功
 *   canUndo() / canRedo()      → 布尔
 *   depth()                    → { undo, redo } 可撤销 / 可重做步数
 *   reset()                    清空历史（以当前画布为起点）
 *   select(ids, add?)          选中这些设备 id（add=true 追加）；selected() → id 数组；clearSelection()
 *   selectRect(x0, y0, x1, y1) 按世界坐标框选，返回选中的 id
 *   removeSelected(skipAsk?)   删除选中的设备，返回删除台数
 *   boxMode(on?)               框选模式开关（工具条按钮同此）
 * }
 * 依赖：NE.UI（persist / restore / render / LS_KEY / screenToWorld / cardW / cardHeight / removeDevice / toast），NEX_EDIT 工具条（可选，有就加按钮）。
 */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  function NE() { return root.NE; }
  function U() { return NE() && NE().UI; }
  var MAX = 60, MERGE_MS = 300;
  var undoStack = [], redoStack = [], curSnap = null, muted = 0, pendT = null;
  function keyOf(raw) { try { var o = JSON.parse(raw); delete o.pan; delete o.time; delete o.exported; return JSON.stringify(o); } catch (e) { return raw; } }
  function readNow() { var u = U(); try { return localStorage.getItem(u.LS_KEY); } catch (e) { return null; } }
  function emptySnap() { return JSON.stringify({ devices: [], cables: [], labels: [], zones: [] }); }
  function take() {
    pendT = null;
    if (muted) return;
    var raw = readNow(); if (raw == null) raw = emptySnap();
    // 画布清空后 persist 可能写不出设备列表，按空快照处理
    if (!NE().Net.devices.length) raw = emptySnap();
    if (curSnap == null) { curSnap = raw; return; }
    if (keyOf(raw) === keyOf(curSnap)) { curSnap = raw; return; }
    undoStack.push(curSnap); if (undoStack.length > MAX) undoStack.shift();
    redoStack = []; curSnap = raw; syncBtns();
  }
  function hook() {
    var u = U(); if (!u || !u.persist || u.__nexHist) return false;
    u.__nexHist = true;
    // 引擎内部多处直接调用闭包里的 persist()（不经过 UI.persist），所以在写本地存档这一层接：写 LS_KEY 就记一笔
    try {
      var SP = root.Storage && root.Storage.prototype, rawSet = SP && SP.setItem;
      if (rawSet && !SP.__nexHist) {
        SP.__nexHist = true;
        SP.setItem = function (k, v) { var r = rawSet.apply(this, arguments); try { var uu = U(); if (!muted && uu && k === uu.LS_KEY) { if (pendT) clearTimeout(pendT); pendT = setTimeout(take, MERGE_MS); syncBtns(); } } catch (e) {} return r; };
      }
    } catch (e) {}
    var rr = u.render;
    u.render = function () { var r = rr.apply(this, arguments); paintSel(); return r; };
    take();
    return true;
  }
  function flush() { if (pendT) { clearTimeout(pendT); take(); } }
  function apply(snap) {
    var u = U(), N = NE(); if (!u) return false;
    var keep = { panX: u.panX, panY: u.panY, scale: u.scale, tabs: (u.tabs || []).slice(), active: u.activeTab, cur: u.current };
    muted++;
    try {
      var data = JSON.parse(snap);
      if (data.devices && data.devices.length) {
        localStorage.setItem(u.LS_KEY, snap);
        if (!u.restore()) return false;
      } else {
        N.Net.devices = []; N.Net.cables = []; N.Net.labels = []; N.Net.zones = [];
      }
      u.panX = keep.panX; u.panY = keep.panY; u.scale = keep.scale;
      u.tabs = keep.tabs.filter(function (id) { return !!N.Net.getDevice(id); });
      u.activeTab = u.tabs.indexOf(keep.active) >= 0 ? keep.active : (u.tabs[0] || null);
      if (u.selDev && !N.Net.getDevice(u.selDev)) u.selDev = null;
      sel = sel.filter(function (id) { return !!N.Net.getDevice(id); });
      N.recomputeOspf && N.recomputeOspf(); N.recomputeRip && N.recomputeRip(); N.recomputeStp && N.recomputeStp();
      if (u.applyTransform) u.applyTransform();
      u.persist();               // 写回本地存档；拓扑图库里的当前那份随之写回
      u.render();
      if (u.renderConsole) u.renderConsole();
      if (root.NEX_ZONES) root.NEX_ZONES.render();
      // 还原后引擎会把数据规范化再写回，以写回后的内容作为当前快照，避免被误记成一次新改动（那样会清掉重做栈）
      if (pendT) { clearTimeout(pendT); pendT = null; }
      var now = readNow(); curSnap = N.Net.devices.length ? (now || snap) : emptySnap();
    } catch (e) { return false; } finally { muted--; }
    return true;
  }
  function undo() {
    flush(); if (!undoStack.length) return false;
    var prev = undoStack.pop(); redoStack.push(curSnap); curSnap = prev;
    var ok = apply(prev); syncBtns(); if (ok && U().toast) U().toast('已撤销（还可撤销 ' + undoStack.length + ' 步）'); return ok;
  }
  function redo() {
    flush(); if (!redoStack.length) return false;
    var nx = redoStack.pop(); undoStack.push(curSnap); curSnap = nx;
    var ok = apply(nx); syncBtns(); if (ok && U().toast) U().toast('已重做'); return ok;
  }
  function reset() { if (pendT) { clearTimeout(pendT); pendT = null; } undoStack = []; redoStack = []; curSnap = null; take(); syncBtns(); }

  /* ---------------- 框选 ---------------- */
  var sel = [], box = false, rectEl = null, drag = null;
  function paintSel() {
    var cards = doc.querySelectorAll('#cards .card[data-id]');
    for (var i = 0; i < cards.length; i++) cards[i].classList.toggle('nex-msel', sel.indexOf(cards[i].getAttribute('data-id')) >= 0);
    var b = doc.querySelector('#nexEditBar [data-k="hist-box"]'); if (b) { b.classList.toggle('on', box); b.textContent = sel.length > 1 ? '框选 ' + sel.length : '框选'; }
  }
  function select(ids, add) { var N = NE(); ids = (ids || []).filter(function (id) { return !!N.Net.getDevice(id); }); sel = add ? sel.concat(ids.filter(function (id) { return sel.indexOf(id) < 0; })) : ids.slice(); paintSel(); return sel.slice(); }
  function clearSelection() { sel = []; paintSel(); }
  function center(d) { var u = U(); return { x: d.x + (u.cardW ? u.cardW(d) : 100) / 2, y: d.y + (u.cardHeight ? u.cardHeight(d) : 80) / 2 }; }
  function selectRect(x0, y0, x1, y1, add) {
    var a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), e = Math.max(y0, y1);
    var ids = NE().Net.devices.filter(function (d) { var p = center(d); return p.x >= a && p.x <= b && p.y >= c && p.y <= e; }).map(function (d) { return d.id; });
    return select(ids, add);
  }
  function removeSelected(skipAsk) {
    var u = U(), N = NE(), list = sel.map(function (id) { return N.Net.getDevice(id); }).filter(Boolean);
    if (!list.length) return 0;
    var go = function () { list.forEach(function (d) { d.__ok = true; u.removeDevice ? u.removeDevice(d) : null; }); sel = []; u.render(); u.persist(); };
    if (!skipAsk && root.NEX_ASK) { root.NEX_ASK('删除选中的 ' + list.length + ' 台设备？连线一起删除（可以 Ctrl+Z 撤销）', '删除', go); return 0; }
    go(); return list.length;
  }
  function boxMode(on) { box = on == null ? !box : !!on; var st = doc.getElementById('stage'); if (st) st.classList.toggle('nex-boxmode', box); paintSel(); return box; }
  function typing(t) { return !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (t.closest && t.closest('#term,.term,.console')))); }
  function onDown(ev) {
    if (ev.button !== 0) return;
    var st = doc.getElementById('stage'); if (!st || !st.contains(ev.target)) return;
    var card = ev.target.closest && ev.target.closest('#cards .card[data-id]');
    if (card) {
      var id = card.getAttribute('data-id');
      if (sel.length > 1 && sel.indexOf(id) >= 0 && !ev.target.closest('.port,.x,.card-x,button')) {
        var N = NE(); drag = { id: id, start: {} };
        sel.forEach(function (s) { var d = N.Net.getDevice(s); if (d) drag.start[s] = { x: d.x, y: d.y }; });
      } else if (!ev.shiftKey && sel.length && sel.indexOf(id) < 0) clearSelection();
      return;
    }
    var blocked = ev.target.closest('.zone,.wire-g,#nexEditBar,.nex-ebar,.wlab-set,.note,.lbl,.zoomctl');
    if (blocked) return;
    if (!(ev.shiftKey || box)) { if (sel.length) clearSelection(); return; }
    ev.preventDefault(); ev.stopPropagation();
    var u = U(), s0 = { x: ev.clientX, y: ev.clientY }, add = ev.shiftKey && sel.length > 0;
    rectEl = doc.createElement('div'); rectEl.className = 'nex-selrect'; doc.body.appendChild(rectEl);
    var mv = function (e) { var x = Math.min(s0.x, e.clientX), y = Math.min(s0.y, e.clientY); rectEl.style.left = x + 'px'; rectEl.style.top = y + 'px'; rectEl.style.width = Math.abs(e.clientX - s0.x) + 'px'; rectEl.style.height = Math.abs(e.clientY - s0.y) + 'px'; };
    var up = function (e) {
      root.removeEventListener('pointermove', mv, true); root.removeEventListener('pointerup', up, true);
      if (rectEl) { rectEl.remove(); rectEl = null; }
      if (Math.abs(e.clientX - s0.x) < 4 && Math.abs(e.clientY - s0.y) < 4) { if (!add) clearSelection(); return; }
      var a = u.screenToWorld(s0.x, s0.y), b = u.screenToWorld(e.clientX, e.clientY);
      var got = selectRect(a.x, a.y, b.x, b.y, add);
      if (u.toast) u.toast(got.length ? '选中 ' + got.length + ' 台：拖其中一台一起移动，Delete 删除，Esc 取消' : '框里没有设备');
    };
    root.addEventListener('pointermove', mv, true); root.addEventListener('pointerup', up, true);
  }
  // 拖选中的一台：引擎照常拖它，其它选中的按同样位移跟着走（不拦截引擎的拖动 / 双击）
  function onMove() {
    if (!drag) return;
    var N = NE(), p = N.Net.getDevice(drag.id), s = drag.start[drag.id]; if (!p || !s) return;
    var dx = p.x - s.x, dy = p.y - s.y; if (!dx && !dy && !drag.moved) return;
    drag.moved = true;
    sel.forEach(function (id) { if (id === drag.id) return; var d = N.Net.getDevice(id), o = drag.start[id]; if (d && o) { d.x = o.x + dx; d.y = o.y + dy; } });
    if (!drag.raf) drag.raf = root.requestAnimationFrame(function () { if (drag) drag.raf = 0; U().render(); });
  }
  function onUp() { if (!drag) return; var moved = drag.moved; drag = null; if (moved) { U().render(); U().persist(); } }
  function onKey(ev) {
    if (typing(ev.target)) return;
    var k = ev.key, mod = ev.ctrlKey || ev.metaKey;
    if (mod && !ev.shiftKey && (k === 'z' || k === 'Z')) { ev.preventDefault(); undo(); return; }
    if (mod && ((k === 'y' || k === 'Y') || (ev.shiftKey && (k === 'z' || k === 'Z')))) { ev.preventDefault(); redo(); return; }
    if (mod && (k === 'a' || k === 'A')) { ev.preventDefault(); select(NE().Net.devices.map(function (d) { return d.id; })); return; }
    if (k === 'Escape' && (sel.length || box)) { clearSelection(); if (box) boxMode(false); return; }
    if ((k === 'Delete' || k === 'Backspace') && sel.length > 1) { ev.preventDefault(); ev.stopPropagation(); removeSelected(); }
  }
  function syncBtns() {
    var u = doc.querySelector('#nexEditBar [data-k="hist-undo"]'), r = doc.querySelector('#nexEditBar [data-k="hist-redo"]');
    if (u) { u.disabled = !undoStack.length && !pendT; u.title = '撤销（Ctrl+Z），可撤销 ' + undoStack.length + ' 步'; }
    if (r) { r.disabled = !redoStack.length; r.title = '重做（Ctrl+Y），可重做 ' + redoStack.length + ' 步'; }
  }
  function addButtons() {
    var bar = doc.getElementById('nexEditBar'); if (!bar || bar.querySelector('[data-k="hist-undo"]')) return !!bar;
    var g = doc.createElement('div'); g.className = 'eb-grp eb-hist';
    g.innerHTML = '<button data-k="hist-undo" title="撤销（Ctrl+Z）">↶ 撤销</button><button data-k="hist-redo" title="重做（Ctrl+Y）">↷ 重做</button><button data-k="hist-box" title="框选：在画布上拖出矩形选多台设备（也可以按住 Shift 拖）">框选</button>';
    g.querySelector('[data-k="hist-undo"]').onclick = function (e) { e.stopPropagation(); undo(); };
    g.querySelector('[data-k="hist-redo"]').onclick = function (e) { e.stopPropagation(); redo(); };
    g.querySelector('[data-k="hist-box"]').onclick = function (e) { e.stopPropagation(); boxMode(); if (box && U().toast) U().toast('框选：在画布空白处拖出矩形；再点一次退出'); };
    var first = bar.querySelector('.eb-grp'); if (first) first.parentNode.insertBefore(g, first.nextSibling); else bar.appendChild(g);
    syncBtns(); paintSel(); return true;
  }
  doc.addEventListener('pointerdown', onDown, true);
  root.addEventListener('pointermove', onMove, true);
  root.addEventListener('pointerup', onUp, true);
  root.addEventListener('pointercancel', onUp, true);
  doc.addEventListener('keydown', onKey, true);
  var css = doc.createElement('style'); css.id = 'nexHistStyle';
  css.textContent = '.nex-selrect{position:fixed;z-index:2400;border:1.5px dashed var(--cy,#2f81f7);background:rgba(47,129,247,.10);pointer-events:none;border-radius:4px}' +
    '#cards .card.nex-msel{outline:2px solid var(--cy,#2f81f7);outline-offset:3px;box-shadow:0 0 0 6px rgba(47,129,247,.18)}' +
    '#stage.nex-boxmode{cursor:crosshair}.nex-ebar .eb-hist{padding-left:10px;border-left:1px solid var(--line,#30363d)}.nex-ebar .eb-hist button:disabled{opacity:.4;cursor:default}.nex-ebar .eb-hist button.on{background:var(--cy,#2f81f7);color:#fff}';
  (doc.head || doc.documentElement).appendChild(css);
  (function boot(n) {
    var ok = hook();
    var b = addButtons();
    if ((!ok && !U().__nexHist) || !b) { if (n < 80) setTimeout(function () { boot(n + 1); }, 60); }
  })(0);
  // 换拓扑（图库载入 / 新建 / 清空）后，历史从新画布重新开始，避免撤销到别的拓扑
  (function watch() {
    var last = null;
    setInterval(function () { var u = U(); if (!u) return; if (u.current !== last) { var was = last; last = u.current; if (was !== null) reset(); } }, 400);
  })();
  root.NEX_HIST = { undo: undo, redo: redo, canUndo: function () { flush(); return undoStack.length > 0; }, canRedo: function () { return redoStack.length > 0; },
    depth: function () { flush(); return { undo: undoStack.length, redo: redoStack.length }; }, reset: reset,
    select: select, selected: function () { return sel.slice(); }, clearSelection: clearSelection, selectRect: selectRect, removeSelected: removeSelected, boxMode: boxMode };
})(window);
