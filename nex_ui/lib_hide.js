/* NEX_LIBHIDE · 启动样例时隐藏「拓扑图库」（小哈 2026-12-28，追加 8 项第 3 项）· Copyright (c) 2026 MQ
 * 规则：页面启动时画布是内置样例实验（UI.currentLab 有值）且没有打开图库里的拓扑（UI.current 为空）→ 左栏「拓扑图库」整组隐藏。
 *       以下任一情况自动显示回来：打开 / 新建了图库拓扑（UI.current 有值）、点新建、调用 NEX_LIBHIDE.show()。
 *       启动时打开的是自己的拓扑（UI.current 有值）→ 不隐藏。只隐藏这一组的显示，图库数据、按钮与 NEX_TOPO 都不动。
 * 目标组名可改：NEX_LIBHIDE.TARGET（缺省「拓扑图库」，按 topo_edit 的分组名）。只新增，不改主体。 */
(function (root) {
  'use strict';
  var M = { version: '1.0.0', TARGET: '拓扑图库' };
  /** 纯判定：启动时要不要隐藏 */
  M.shouldHide = function (s) { return !!(s && s.currentLab && !s.current); };
  function grp() {
    var d = root.document, hs = d.querySelectorAll('.side .nex-colh');
    for (var i = 0; i < hs.length; i++) if (hs[i].getAttribute('data-name') === M.TARGET) return hs[i].tagName === 'H3' ? null : hs[i].parentNode;
    return M.TARGET === '拓扑图库' ? d.getElementById('nexLib') : null;
  }
  M.isHidden = function () { var g = grp(); return !!(g && g.getAttribute('data-nex-hidden') === '1'); };
  M.hide = function () { var g = grp(); if (!g) return false; g.style.display = 'none'; g.setAttribute('data-nex-hidden', '1'); return true; };
  M.show = function () {
    var g = grp(); if (!g) return false;
    g.style.display = ''; g.removeAttribute('data-nex-hidden');
    try { if (root.NEX_EDIT && root.NEX_EDIT.collapseGroup) root.NEX_EDIT.collapseGroup(M.TARGET, false); } catch (e) {}
    return true;
  };
  function init() {
    var tries = 0;
    (function t() {
      var UI = root.NE && root.NE.UI, g = grp();
      if (!UI || !g) { if (tries++ < 60) setTimeout(t, 100); return; }
      if (M.shouldHide({ currentLab: UI.currentLab, current: UI.current })) M.hide();
      // 之后一旦有了当前图库拓扑（打开 / 新建 / 另存），就显示回来
      var iv = setInterval(function () { if (UI.current && M.isHidden()) M.show(); if (!M.isHidden()) clearInterval(iv); }, 500);
      root.document.addEventListener('click', function (e) {
        var b = e.target && e.target.closest && e.target.closest('[data-k="new"],#libNew,#nexTopo');
        if (b && M.isHidden()) M.show();
      }, true);
    })();
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_LIBHIDE = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
