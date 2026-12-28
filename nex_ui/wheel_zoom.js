/* NEX_WHEEL · 画布滚轮缩放（小哈 2026-12-28，追加 8 项第 2 项）· Copyright (c) 2026 MQ
 * 现状（16_panzoom.js）：只有按住 Ctrl / ⌘ 滚轮才缩放，直接滚轮没反应。
 * 本模块：直接滚轮 = 以鼠标位置为锚点缩放（调 H 已导出的 UI.zoomAt，缩放上下限仍由主体 MIN/MAX_SCALE 管）；
 *         Shift + 滚轮 = 左右平移；Ctrl / ⌘ + 滚轮仍交给主体原逻辑（触控板捏合也走那里）。
 * 不缩放的情况：鼠标在工具条、弹窗、可滚动面板上（让它们自己滚）；用户在 localStorage 关掉（NEX_WHEEL.setMode('off')）。
 * 只新增，不改主体；缩放结束 300 ms 后调 UI.persist 记住视图。 */
(function (root) {
  'use strict';
  var KEY = 'nex-wheel-v1', STEP = 0.0015, MAXF = 1.25, MINF = 0.8;
  /** factor(deltaY, deltaMode) → 本次缩放倍数：向上滚放大；行 / 页单位换算成像素；单次变化限制在 0.8–1.25，鼠标滚轮一格（≈100 px）约 0.86 / 1.16 */
  function factor(dy, mode) {
    var px = (+dy || 0) * (mode === 1 ? 16 : mode === 2 ? 400 : 1);
    if (!px) return 1;
    var f = Math.exp(-px * STEP);
    return Math.min(MAXF, Math.max(MINF, f));
  }
  /** anchorZoom(view, mx, my, f, min, max) → 新视图（与主体 zoomAt 同一公式，供单测核对锚点不动） */
  function anchorZoom(v, mx, my, f, min, max) {
    var s = Math.min(max == null ? 2.6 : max, Math.max(min == null ? 0.2 : min, v.scale * f));
    return { scale: s, panX: mx - (mx - v.panX) * (s / v.scale), panY: my - (my - v.panY) * (s / v.scale) };
  }
  function mode() { try { return (JSON.parse(root.localStorage.getItem(KEY) || '{}').mode) || 'zoom'; } catch (e) { return 'zoom'; } }
  function setMode(m) { if (m !== 'zoom' && m !== 'off') return false; try { root.localStorage.setItem(KEY, JSON.stringify({ mode: m })); } catch (e) {} return true; }

  /* 鼠标下是否有自己会滚的东西（工具条、弹窗、面板），有就不抢 */
  var SKIP = '.nex-ebar,.nex-color-panel,.modal,#mask,.hud,.zoombar,.ctx-menu,[data-nex-nowheel]';
  function ownScroll(el, stage) {
    for (var n = el; n && n !== stage; n = n.parentElement) {
      if (n.matches && n.matches(SKIP)) return true;
      var cs = root.getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) return true;
    }
    return false;
  }
  var saveT = null;
  function onWheel(ev) {
    if (ev.ctrlKey || ev.metaKey || mode() === 'off') return; // 交给主体原有 Ctrl+滚轮
    var stage = root.document.getElementById('stage'), UI = root.NE && root.NE.UI;
    if (!stage || !UI || typeof UI.zoomAt !== 'function' || ownScroll(ev.target, stage)) return;
    ev.preventDefault();
    if (ev.shiftKey) { // Shift+滚轮：横向平移（有的系统把 Shift 滚轮报成 deltaX）
      var d = (ev.deltaX || ev.deltaY) * (ev.deltaMode === 1 ? 16 : 1);
      UI.panX -= d; // 主体视图状态就在 NE.UI 上（23_boot：NE.UI = UI）
      var inner = root.document.getElementById('stageInner'); // 与主体 applyTransform 同一写法（该函数未导出）
      if (inner) inner.style.transform = 'translate(' + UI.panX + 'px, ' + UI.panY + 'px) scale(' + UI.scale + ')';
    } else {
      var r = stage.getBoundingClientRect();
      UI.zoomAt(ev.clientX - r.left, ev.clientY - r.top, UI.scale * factor(ev.deltaY, ev.deltaMode));
    }
    clearTimeout(saveT); saveT = setTimeout(function () { try { UI.persist(); } catch (e) {} }, 300);
  }
  function init() {
    var tries = 0;
    (function t() {
      var st = root.document.getElementById('stage');
      if (!st) { if (tries++ < 50) setTimeout(t, 100); return; }
      if (st.__nexWheel) return; st.__nexWheel = 1;
      st.addEventListener('wheel', onWheel, { passive: false, capture: true });
      var zb = root.document.getElementById('btnZoomIn'); if (zb) zb.title = '放大（也可直接滚动鼠标滚轮）';
    })();
  }
  var M = { version: '1.0.0', KEY: KEY, factor: factor, anchorZoom: anchorZoom, mode: mode, setMode: setMode, onWheel: onWheel };
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_WHEEL = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
