/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：触屏框选（NEX_TOUCHSEL）—— 小哈 2026-12-25（队列第 2 批之二）
 * ------------------------------------------------------------
 * 只新增，不改引擎 / UI / topo_history.js：触屏上没有 Shift，原来只能先点工具条「框选」按钮再拖。本模块补上：
 *   在画布空白处单指按住约 0.45 秒（手指移动不超过 10px）→ 轻振一下（支持时）并进入框选，接着拖出矩形，松手选中框内设备。
 *   按住前就开始移动 → 不进入框选，照常平移画布；两根手指 → 照常捏合缩放（不拦截）。
 *   进入框选的那一刻把画布平移量恢复到按下时的位置（按住期间手指的微小抖动不会挪动画布）。
 *   已经有选中时，长按框选是「追加」（和鼠标 Shift 再框一致）；想重选先点一下空白处取消。
 *   选中之后，拖其中一台一起移动、删除、对齐（第 1 批工具条）都沿用原来的逻辑（它们本来就支持触屏的 pointer 事件）。
 * 判断「空白」：按下的目标不在设备卡片、端口、连线、分区框、文字标注、工具条、缩放按钮上，且在 #stage 里。
 *
 * 对外：NEX_TOUCHSEL = { holdMs, slop, active() 正在框选, enabled(on?) 开关（默认开） }
 * 依赖：NE.UI（screenToWorld / panX / panY / applyTransform / toast）、NEX_HIST（selectRect / selected）。
 */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc || root.NEX_TOUCHSEL) return;
  var HOLD = 450, SLOP = 10, on = true;
  function U() { return root.NE && root.NE.UI; }
  var st = null; // { id, x, y, t, panX, panY, timer, active, add, rect }
  var BLOCK = '#cards .card,.port,.wire-g,.zone,.note,.lbl,#nexEditBar,.nex-ebar,#nexAlignBar,.zoomctl,.wlab-set,button,input,textarea,select';
  function blank(t) { var s = doc.getElementById('stage'); return !!(s && t && s.contains(t) && !(t.closest && t.closest(BLOCK))); }
  function end() { if (!st) return; clearTimeout(st.timer); if (st.rect) st.rect.remove(); st = null; }
  function drawRect(e) { var x = Math.min(st.x, e.clientX), y = Math.min(st.y, e.clientY); st.rect.style.left = x + 'px'; st.rect.style.top = y + 'px'; st.rect.style.width = Math.abs(e.clientX - st.x) + 'px'; st.rect.style.height = Math.abs(e.clientY - st.y) + 'px'; }
  function start() {
    var u = U(); if (!st || !u) return;
    st.active = true;
    if (u.panX !== st.panX || u.panY !== st.panY) { u.panX = st.panX; u.panY = st.panY; if (u.applyTransform) u.applyTransform(); }
    // 框选模块在按下时就把原有选中清掉了（点空白 = 取消选择）；真的进入长按框选时，把按下前的选中放回来再追加
    st.add = !!(st.prev && st.prev.length);
    if (st.add && root.NEX_HIST && root.NEX_HIST.select) root.NEX_HIST.select(st.prev);
    st.rect = doc.createElement('div'); st.rect.className = 'nex-selrect nex-touchrect'; doc.body.appendChild(st.rect); drawRect({ clientX: st.x, clientY: st.y });
    try { if (root.navigator && root.navigator.vibrate) root.navigator.vibrate(15); } catch (e) {}
    if (u.toast) u.toast(st.add ? '框选（追加）：拖出矩形后松手' : '框选：拖出矩形后松手');
  }
  // 窗口捕获阶段：比画布自己的平移处理（#stage 上）和框选模块（document 捕获）都早
  root.addEventListener('pointerdown', function (ev) {
    if (!on || ev.pointerType !== 'touch') return;
    if (st) { if (!st.active) end(); return; }          // 第二根手指：放行给捏合缩放
    if (!blank(ev.target)) return;
    var u = U(); if (!u) return;
    st = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, panX: u.panX, panY: u.panY, active: false, prev: root.NEX_HIST && root.NEX_HIST.selected ? root.NEX_HIST.selected() : [] };
    st.timer = setTimeout(start, HOLD);
  }, true);
  root.addEventListener('pointermove', function (ev) {
    if (!st || ev.pointerId !== st.id) return;
    if (!st.active) { if (Math.abs(ev.clientX - st.x) > SLOP || Math.abs(ev.clientY - st.y) > SLOP) end(); return; }   // 先动了：是平移
    ev.preventDefault(); ev.stopImmediatePropagation(); drawRect(ev);
  }, true);
  function up(ev) {
    if (!st || ev.pointerId !== st.id) return;
    var was = st.active, s0 = { x: st.x, y: st.y }, add = st.add; end();
    if (!was || ev.type === 'pointercancel') return;
    // 抬手事件照常往下传：画布的平移处理要靠它结束手势
    var u = U(), h = root.NEX_HIST; if (!u || !h || !h.selectRect) return;
    if (Math.abs(ev.clientX - s0.x) < 6 && Math.abs(ev.clientY - s0.y) < 6) return;
    var a = u.screenToWorld(s0.x, s0.y), b = u.screenToWorld(ev.clientX, ev.clientY), got = h.selectRect(a.x, a.y, b.x, b.y, add);
    if (u.toast) u.toast(got.length ? '已选 ' + got.length + ' 台：拖其中一台一起移动' : '框里没有设备');
  }
  root.addEventListener('pointerup', up, true);
  root.addEventListener('pointercancel', up, true);
  var css = doc.createElement('style'); css.id = 'nexTouchSelStyle';
  css.textContent = '.nex-touchrect{position:fixed;z-index:2400;border:1.5px dashed var(--cy,#2f81f7);background:rgba(47,129,247,.12);pointer-events:none;border-radius:4px}';
  (doc.head || doc.documentElement).appendChild(css);
  root.NEX_TOUCHSEL = { holdMs: HOLD, slop: SLOP, active: function () { return !!(st && st.active); }, enabled: function (v) { if (v != null) { on = !!v; if (!on) end(); } return on; } };
})(typeof window !== 'undefined' ? window : this);
