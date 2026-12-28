/* NEX_TOPBTN · 画布上方工具条去掉重复按钮（小哈 2026-12-28，追加 8 项第 6 项，按 11:54 定版「画布上方去重复按钮」）· Copyright (c) 2026 MQ
 * 画布左上角编辑工具条（topo_edit 的 #nexEditBar）里，凡是界面别处已有同功能按钮的，从工具条上去掉（display:none，元素留在 DOM，
 * 引擎 / 测试 / 快捷键照常可调）；别处没有的一个不动。「新建」按定版保留（点它显示图库）。
 * 对照表 PAIRS：工具条按钮（data-k 或 id）→ 别处的同功能按钮选择器。别处那个按钮不存在（或整个区域被样式隐藏）就不去重，保证功能不丢。
 * 只新增，不改主体与 topo_edit.js。 */
(function (root) {
  'use strict';
  var M = { version: '2.0.0', KEEP: ['new'] };
  M.PAIRS = [
    { k: 'link', other: '#nexLinkMode', where: '左栏「连线模式」' },
    { k: 'zone', other: '#nexZoneAdd', where: '左栏「加分区框」' },
    { k: 'view', other: '.side [data-v="panel"]', where: '左栏「显示：图标 / 真机面板」' },
    { k: 'note', other: '#btnNote', where: '画布左下「T 文字」' },
    { k: 'fit', other: '#btnZoomFit', area: '#zoomBar', where: '画布缩放条「⛶」' },
    { k: 'btnImport', other: '#btnDevImport', where: '命令行面板「导入配置」' },
    { k: 'import', other: '#libImp', where: '左栏图库「导入」' },
    { k: 'saveas', other: '#libSave', where: '左栏图库「另存」' },
    { k: 'manage', other: '#libMgr', where: '左栏图库「管理」' },
    { k: 'new', other: '#libNew', where: '左栏图库「新建」' }
  ];
  /** 纯判定：plan(barKeys, present{selector:bool}, keep) → { hide:[k], keep:[k], reason:{k: where} } */
  M.plan = function (keys, present, keep) {
    var hide = [], kept = [], why = {}; keep = keep || M.KEEP;
    keys.forEach(function (k) {
      var p = null; for (var i = 0; i < M.PAIRS.length; i++) if (M.PAIRS[i].k === k) p = M.PAIRS[i];
      if (p && keep.indexOf(k) < 0 && present[p.other] && (!p.area || present[p.area] !== false)) { hide.push(k); why[k] = p.where; } else kept.push(k);
    });
    return { hide: hide, keep: kept, reason: why };
  };
  function keyOf(b) { return b.getAttribute('data-k') || b.id || ''; }
  function shown(sel) { var e = root.document.querySelector(sel); return !!e && root.getComputedStyle(e).display !== 'none'; }
  M.apply = function () {
    var d = root.document, bar = d.getElementById('nexEditBar'); if (!bar) return null;
    var btns = [].slice.call(bar.querySelectorAll('button')), present = {};
    M.PAIRS.forEach(function (p) { present[p.other] = !!d.querySelector(p.other); if (p.area) present[p.area] = shown(p.area); });
    var pl = M.plan(btns.map(keyOf), present, M.KEEP);
    btns.forEach(function (b) {
      var k = keyOf(b), h = pl.hide.indexOf(k) >= 0;
      if (h) { b.style.display = 'none'; b.setAttribute('data-nex-dup', '1'); b.title = (b.title || '') + '（已去重：' + pl.reason[k] + '）'; }
      else if (b.getAttribute('data-nex-dup') === '1') { b.style.display = ''; b.removeAttribute('data-nex-dup'); }
    });
    [].slice.call(bar.querySelectorAll('.eb-grp')).forEach(function (g) { g.style.display = [].slice.call(g.querySelectorAll('button')).some(function (x) { return x.style.display !== 'none'; }) ? '' : 'none'; });
    M.last = pl; return pl;
  };
  function init() {
    var n = 0;
    (function t() {
      if (!M.apply() || !root.document.getElementById('libNew')) { if (n++ < 60) setTimeout(t, 100); if (n < 60) return; }
      M.apply();
      var bar = root.document.getElementById('nexEditBar');
      if (bar) try { new root.MutationObserver(function (ms) { if (ms.some(function (m) { return m.addedNodes.length; })) M.apply(); }).observe(bar, { childList: true, subtree: true }); } catch (e) {}
    })();
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_TOPBTN = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
