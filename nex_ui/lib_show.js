/* NEX_LIBSHOW · 点「新建」时显示「拓扑图库」（小哈 2026-12-28，追加 8 项第 4 项）· Copyright (c) 2026 MQ
 * 点画布工具条的「新建」或左栏图库的「新建」后：图库组若被隐藏就显示、若被收起就展开，并滚到可见处、闪一下提示新拓扑在这里。
 * 单独使用也成立（不依赖第 3 项）；和第 3 项同时装时互不冲突。不改 NEX_TOPO 的新建流程（确认框、清空画布仍由它做）。
 * 只新增，不改主体。目标组名 NEX_LIBSHOW.TARGET（缺省「拓扑图库」）。 */
(function (root) {
  'use strict';
  var M = { version: '1.0.0', TARGET: '拓扑图库', SEL: '[data-k="new"],#libNew' };
  function grp() {
    var d = root.document, hs = d.querySelectorAll('.side .nex-colh');
    for (var i = 0; i < hs.length; i++) if (hs[i].getAttribute('data-name') === M.TARGET) return hs[i].parentNode;
    return d.getElementById('nexLib');
  }
  /** reveal()：显示 + 展开 + 打开左栏（窄屏左栏收着时）+ 滚到可见 + 闪烁 1.2 s；返回是否找到图库组 */
  M.reveal = function () {
    var g = grp(), d = root.document; if (!g) return false;
    g.style.display = ''; g.removeAttribute('data-nex-hidden');
    try { if (root.NEX_EDIT && root.NEX_EDIT.collapseGroup) root.NEX_EDIT.collapseGroup(M.TARGET, false); } catch (e) {}
    // 14:28 PR6：设备库也一起显示回来（装了第 3 项走它的 show；单独用时直接把被隐藏的 h3 / #palette 显示）
    if (root.NEX_LIBHIDE) root.NEX_LIBHIDE.show(); else [].slice.call(d.querySelectorAll('.side h3[data-nex-hidden],#palette[data-nex-hidden]')).forEach(function (e) { e.style.display = ''; e.removeAttribute('data-nex-hidden'); });
    var side = d.querySelector('.side'); if (side && side.offsetWidth === 0) { var bt = d.getElementById('btnSide'); if (bt) bt.click(); }
    try { g.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    g.classList.add('nex-flash'); setTimeout(function () { g.classList.remove('nex-flash'); }, 1200);
    M.last = Date.now ? Date.now() : 0;
    return true;
  };
  function init() {
    var d = root.document;
    if (!d.getElementById('nexLibShowStyle')) { var st = d.createElement('style'); st.id = 'nexLibShowStyle'; st.textContent = '.side .nex-flash{outline:2px solid var(--cy);outline-offset:2px;border-radius:8px;transition:outline-color .3s}'; d.head.appendChild(st); }
    d.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest(M.SEL); if (b) setTimeout(M.reveal, 0); }, true);
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_LIBSHOW = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
