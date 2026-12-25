/* 连线时延 / 抖动 / 丢包输入框（R13 界面入口，H）· Copyright (c) 2026 MQ
 * 选中一根连线时，在右上角出一个小面板，改值调用小哈 NEX_NETQ.setLink（模块本身不改）。
 * 默认全为 0 = 不设置，实验结果不变；数值是模拟值，不代表真实链路。 */
(function (root) {
  var NE = root.NE; if (!NE || !NE.UI || !root.NEX_NETQ) return;
  var UI = NE.UI, Q = root.NEX_NETQ, box = null, shownFor = null;
  function el() {
    if (box) return box;
    box = document.createElement('div'); box.id = 'netqBox';
    box.style.cssText = 'position:fixed;right:16px;top:64px;z-index:60;background:var(--panel,#fff);color:inherit;border:1px solid rgba(0,0,0,.15);border-radius:10px;padding:10px 12px;font-size:12px;box-shadow:0 6px 18px rgba(0,0,0,.12);display:none;min-width:210px';
    box.innerHTML = '<div style="font-weight:600;margin-bottom:6px">连线质量（模拟值）</div>' +
      ['delay|时延 ms（单程）|0|10000', 'jitter|抖动 ms|0|1000', 'loss|丢包率 %|0|100'].map(function (s) {
        var a = s.split('|'); return '<label style="display:flex;justify-content:space-between;gap:8px;margin:4px 0">' + a[1] + '<input data-k="' + a[0] + '" type="number" min="' + a[2] + '" max="' + a[3] + '" step="1" style="width:72px"></label>';
      }).join('') + '<div style="opacity:.65;margin-top:6px;line-height:1.4">全 0 = 不设置，实验结果不变。<br>只影响 ping / tracert 的时延与丢包显示。</div>' +
      '<button data-k="clear" style="margin-top:6px">清除</button>';
    box.addEventListener('change', apply); box.addEventListener('click', function (e) { if (e.target.getAttribute('data-k') === 'clear') { Q.setLink(shownFor, null); fill(); } });
    document.body.appendChild(box); return box;
  }
  function apply() {
    if (!shownFor) return;
    var v = {}; box.querySelectorAll('input').forEach(function (i) { v[i.getAttribute('data-k')] = +i.value || 0; });
    if (!v.delay && !v.jitter && !v.loss) Q.setLink(shownFor, null); else Q.setLink(shownFor, v);
    try { UI.persist && UI.persist(); } catch (e) {}
  }
  function fill() { var cur = Q.getLink(shownFor) || {}; box.querySelectorAll('input').forEach(function (i) { i.value = cur[i.getAttribute('data-k')] || 0; }); }
  function sync() {
    var id = UI.selCable, b = el();
    if (!id || !(NE.Net.cables || []).some(function (c) { return c.id === id; })) { b.style.display = 'none'; shownFor = null; return; }
    if (shownFor !== id) { shownFor = id; fill(); }
    b.style.display = 'block';
  }
  // 界面内部直接调本地 render()，包 UI.render 抓不到，改为轻量轮询（只比较选中的连线 id）
  setInterval(function () { try { if (UI.selCable !== shownFor || (box && box.style.display === 'block') !== !!UI.selCable) sync(); } catch (e) {} }, 250);
  NE.NetqUI = { sync: sync };
})(typeof window !== 'undefined' ? window : this);
