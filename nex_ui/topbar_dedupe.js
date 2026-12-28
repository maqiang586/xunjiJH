/* NEX_TOPBTN · 画布上方工具条去掉重复按钮（小哈 2026-12-28，追加 8 项第 6 项，按 11:54 定版「画布上方去重复按钮」）· Copyright (c) 2026 MQ
 * 画布左上角编辑工具条（topo_edit 的 #nexEditBar）里，凡是界面别处已有同功能按钮的，从工具条上去掉（display:none，元素留在 DOM，
 * 引擎 / 测试 / 快捷键照常可调）；别处没有的一个不动。「保存」「新建」也去（14:28 PR6 验收）：新建在开始页与左栏图库，保存移到左栏图库「保存」并加 Ctrl+S。
 * 对照表 PAIRS：工具条按钮（data-k 或 id）→ 别处的同功能按钮选择器。别处那个按钮不存在（或整个区域被样式隐藏）就不去重，保证功能不丢。
 * 只新增，不改主体与 topo_edit.js。 */
(function (root) {
  'use strict';
  var M = { version: '3.0.0', KEEP: [] }; // 14:28 小六验收 PR6：工具条「保存」「新建」也去掉（不再保留新建）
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
    { k: 'new', other: '#libNew', where: '左栏图库「新建」（开始页也有「新建拓扑」）' },
    { k: 'save', other: '#nexLibSaveCur', where: '左栏图库「保存」（本模块加，也可 Ctrl+S）' }
  ];
  /* 「保存」（覆盖当前拓扑 / 未入库就起名存入）别处原本没有：在左栏图库「新建」行里补一个「保存」，点它 = 点工具条里隐藏的保存；再加 Ctrl+S（⌘S）。 */
  function barBtn(k) { var bar = root.document.getElementById('nexEditBar'); return bar ? bar.querySelector('[data-k="' + k + '"]') : null; }
  M.save = function () { var b = barBtn('save'); if (!b) return false; b.click(); return true; };
  function mountSave() {
    var d = root.document, nw = d.getElementById('libNew');
    if (!nw || !barBtn('save')) return false;
    if (!d.getElementById('nexLibSaveCur')) {
      var b = d.createElement('button'); b.id = 'nexLibSaveCur'; b.className = nw.className; b.textContent = '保存';
      b.title = '保存当前拓扑（已在图库里就覆盖，否则起名存进图库）· Ctrl+S';
      b.onclick = function (e) { e.preventDefault(); M.save(); };
      nw.parentNode.insertBefore(b, nw.nextSibling);
    }
    return true;
  }
  M.mountSave = mountSave;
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
    mountSave();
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
      root.document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S') && !e.defaultPrevented) {
          var t = e.target, tag = t && t.tagName; if (tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
          e.preventDefault(); M.save();
        }
      });
      if (bar) try { new root.MutationObserver(function (ms) { if (ms.some(function (m) { return m.addedNodes.length; })) M.apply(); }).observe(bar, { childList: true, subtree: true }); } catch (e) {}
    })();
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_TOPBTN = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
