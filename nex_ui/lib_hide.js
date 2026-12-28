/* NEX_LIBHIDE · 启动样例时隐藏「拓扑图库」「设备库」（小哈 2026-12-28，追加 8 项第 3 项）· Copyright (c) 2026 MQ
 * 规则：页面启动时画布是内置样例实验（UI.currentLab 有值）且没有打开图库里的拓扑（UI.current 为空）→ 左栏「拓扑图库」整组隐藏。
 *       以下任一情况自动显示回来：打开 / 新建了图库拓扑（UI.current 有值）、点新建、调用 NEX_LIBHIDE.show()。
 *       启动时打开的是自己的拓扑（UI.current 有值）→ 不隐藏。只隐藏这一组的显示，图库数据、按钮与 NEX_TOPO 都不动。
 * 14:28 PR6 验收追加：「设备库」（左栏 h3 + #palette）同规则一起隐藏、一起显示回来。
 * 目标组可改：NEX_LIBHIDE.TARGETS（缺省 ['拓扑图库', '设备库']）；hide / show / isHidden 不给名字 = 全部目标。只新增，不改主体。 */
(function (root) {
  'use strict';
  // 14:28 小六验收 PR6：启动时「设备库」也隐藏（与「拓扑图库」同一规则、同一时机显示回来）
  var M = { version: '2.0.0', TARGET: '拓扑图库', TARGETS: ['拓扑图库', '设备库'] };
  /** 纯判定：启动时要不要隐藏 */
  M.shouldHide = function (s) { return !!(s && s.currentLab && !s.current); };
  /** els(name) → 这一组要隐藏的元素：设备库 = 左栏 h3「设备库」+ #palette；其他 = topo_edit 分组标题所在的组 */
  function els(name) {
    var d = root.document, out = [];
    if (name === '设备库') {
      var side = d.querySelector('.side'), h3 = side && side.querySelector('h3'), pal = d.getElementById('palette');
      if (h3 && /设备库/.test(h3.getAttribute('data-name') || h3.textContent)) out.push(h3);
      if (pal) out.push(pal);
      return out;
    }
    var hs = d.querySelectorAll('.side .nex-colh');
    for (var i = 0; i < hs.length; i++) if (hs[i].getAttribute('data-name') === name && hs[i].tagName !== 'H3') return [hs[i].parentNode];
    var lib = name === '拓扑图库' ? d.getElementById('nexLib') : null;
    return lib ? [lib] : [];
  }
  M.els = els;
  function targets(name) { return name ? [name] : M.TARGETS; }
  /** isHidden(name?)：不给名字 = 任一目标组还隐藏着 */
  M.isHidden = function (name) { return targets(name).some(function (n) { return els(n).some(function (e) { return e.getAttribute('data-nex-hidden') === '1'; }); }); };
  M.hide = function (name) {
    var any = false;
    targets(name).forEach(function (n) { els(n).forEach(function (e) { e.style.display = 'none'; e.setAttribute('data-nex-hidden', '1'); any = true; }); });
    return any;
  };
  M.show = function (name) {
    var any = false;
    targets(name).forEach(function (n) {
      els(n).forEach(function (e) { if (e.getAttribute('data-nex-hidden') === '1') { e.style.display = ''; e.removeAttribute('data-nex-hidden'); } any = true; });
      try { if (root.NEX_EDIT && root.NEX_EDIT.collapseGroup) root.NEX_EDIT.collapseGroup(n, false); } catch (e) {}
    });
    return any;
  };
  function init() {
    var tries = 0;
    (function t() {
      var UI = root.NE && root.NE.UI, g = els('拓扑图库')[0] && els('设备库').length;
      if (!UI || !g) { if (tries++ < 60) setTimeout(t, 100); return; }
      if (M.shouldHide({ currentLab: UI.currentLab, current: UI.current })) M.hide();
      // 之后一旦有了当前图库拓扑（打开 / 新建 / 另存），就显示回来
      var iv = setInterval(function () { if (UI.current && M.isHidden()) M.show(); if (!M.isHidden()) clearInterval(iv); }, 500);
      root.document.addEventListener('click', function (e) {
        var b = e.target && e.target.closest && e.target.closest('[data-k="new"],#libNew,#nexTopo,#nexStart [data-a="new"]');
        if (b && M.isHidden()) M.show();
      }, true);
    })();
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_LIBHIDE = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
