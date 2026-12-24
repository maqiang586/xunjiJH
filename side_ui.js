/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：左侧栏（网页版界面）
 * ------------------------------------------------------------
 * 把原来顶栏上的按钮（实训实验、拓扑、命令行、中文备注、配置+备注、速查、帮助、导出 / 导入配置、清空）
 * 收进左侧栏「功能」区，设备库放在下面；顶栏只留品牌和侧栏开关。
 * 窄屏（手机）左侧栏变成抽屉：左上角 ☰ 打开，点遮罩或选完功能自动关上。
 * 这里只搬 DOM、不改按钮原来的逻辑（按钮的事件都留在原模块里）。
 *
 * 诊断工具三个入口（排错模式、配置体检、数据包动画）：模块由小哈开发，这里只做入口和接口对接。
 * 接口约定：
 *   window.NEX_MODULES = window.NEX_MODULES || {};
 *   NEX_MODULES.troubleshoot | cfgcheck | packetanim = { title, open(ctx), close() }
 *   ctx = { NE, UI, devices, cables, selected, exec(dev, line), runningConfig(dev), onChange(fn) }
 *   也可以调用 NEX_SIDE.register(id, mod) 注册，入口上的「待集成」标记会自动去掉。
 */
(function (root) {
  'use strict';
  var doc = root.document, NE = root.NE;
  if (!doc || !NE) return;
  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  var TOOLS = [
    { id: 'troubleshoot', name: '排错模式', sub: '故障定位、逐跳检查', ic: 'ic-help' },
    { id: 'cfgcheck', name: '配置体检', sub: '找出配置里的问题', ic: 'ic-fw' },
    { id: 'packetanim', name: '数据包动画', sub: '看报文怎么走', ic: 'ic-term' }
  ];
  root.NEX_MODULES = root.NEX_MODULES || {};

  function ctx() {
    var UI = NE.UI;
    return {
      NE: NE, UI: UI,
      devices: NE.Net.devices, cables: NE.Net.cables,
      selected: UI.selDev ? NE.Net.getDevice(UI.selDev) : null,
      exec: function (dev, line) { return NE.execute(dev, line); },
      runningConfig: function (dev) { return dev && dev.vendor === 'Cisco' && root.NEX_CISCO ? root.NEX_CISCO.runningConfig(dev) : NE.runningConfig(dev); },
      onChange: function (fn) { listeners.push(fn); }
    };
  }
  var listeners = [];
  function notifyChange() { listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); }

  function openTool(t) {
    var m = root.NEX_MODULES[t.id];
    closeDrawer();
    if (m && typeof m.open === 'function') { try { m.open(ctx()); } catch (e) { NE.UI.toast(t.name + ' 打开出错：' + e.message, 'bad'); } return; }
    NE.UI.toast('「' + t.name + '」模块由小哈开发，尚未集成', '');
  }
  function refreshTools() {
    TOOLS.forEach(function (t) {
      var b = $('nexTool-' + t.id); if (!b) return;
      var ready = !!(root.NEX_MODULES[t.id] && root.NEX_MODULES[t.id].open);
      b.classList.toggle('pending', !ready);
      var badge = b.querySelector('.st'); if (badge) badge.textContent = ready ? '' : '待集成';
    });
  }

  /* ---------------- 抽屉 ---------------- */
  function narrow() { return root.matchMedia && root.matchMedia('(max-width:760px), (max-width:1024px) and (max-height:520px)').matches; }
  function openDrawer() { doc.querySelector('.app').classList.add('side-open'); }
  function closeDrawer() { var a = doc.querySelector('.app'); if (a && narrow()) a.classList.remove('side-open'); }
  function toggleSide() {
    var a = doc.querySelector('.app');
    if (narrow()) { a.classList.toggle('side-open'); return; }
    a.classList.toggle('side-collapsed');
    try { localStorage.setItem('nex-side-collapsed', a.classList.contains('side-collapsed') ? '1' : ''); } catch (e) {}
    setTimeout(function () { NE.UI.refreshLayout && NE.UI.refreshLayout(); }, 60);
  }

  /* ---------------- 搭侧栏 ---------------- */
  function group(title) {
    var g = el('div', 'fn-grp');
    g.appendChild(el('div', 'fn-h', title));
    return g;
  }
  function take(g, node, label) {
    if (!node) return;
    node.classList.remove('only-wide', 'only-narrow', 'primary', 'ghost');
    node.classList.add('fn');
    if (label) node.textContent = label;
    g.appendChild(node);
    node.addEventListener('click', function () { setTimeout(closeDrawer, 0); });
  }

  function build() {
    if ($('nexSideFn')) return;
    var side = doc.querySelector('.side'), bar = doc.querySelector('.tb-actions'), app = doc.querySelector('.app');
    if (!side || !bar) return;
    app.classList.add('nex-side');
    try { if (localStorage.getItem('nex-side-collapsed') && !narrow()) app.classList.add('side-collapsed'); } catch (e) {}

    // 顶栏：☰ 开关放在品牌前
    var tb = doc.querySelector('.topbar');
    var hb = el('button', 'btn side-toggle', '<span></span><span></span><span></span>');
    hb.id = 'btnSide'; hb.title = '功能栏（展开 / 收起）'; hb.setAttribute('aria-label', '功能栏');
    hb.onclick = toggleSide;
    tb.insertBefore(hb, tb.firstChild);

    var buttons = Array.prototype.slice.call(bar.querySelectorAll('button'));
    function byText(re) { return buttons.filter(function (b) { return re.test(b.textContent); })[0]; }

    var wrap = el('div', 'fn-wrap'); wrap.id = 'nexSideFn';

    var g1 = group('实验与拓扑');
    take(g1, $('btnLab'), '实训实验');
    take(g1, $('nexTopo'), '拓扑图库管理');
    $('nexTopo') && ($('nexTopo').title = '拓扑图库：新建 / 导入 / 打开 / 改名 / 备注 / 删除 / 导出');
    // 显示方式：清爽图标 / 真机面板
    var vw = el('div', 'fn-view',
      '<span class="lb">显示</span><div class="seg"><button data-v="icon">图标</button><button data-v="panel">真机面板</button></div>');
    vw.querySelectorAll('button').forEach(function (b) {
      b.onclick = function () { NE.UI.setView(b.getAttribute('data-v')); syncView(); };
    });
    g1.appendChild(vw);
    var lb = el('button', 'btn fn', '连线模式：关'); lb.id = 'nexLinkMode';
    lb.title = '打开后，点图标直接弹出端口列表选口连线（像 GNS3 / eNSP 的“添加链路”），不用先展开面板';
    lb.onclick = function () { NE.UI.linkMode = !NE.UI.linkMode; syncLink(); if (!NE.UI.linkMode) { closePick(); } closeDrawer(); NE.UI.toast(NE.UI.linkMode ? '连线模式：点一台设备选端口，再点另一台设备选端口' : '已退出连线模式'); };
    g1.appendChild(lb);
    var pl = el('button', 'btn fn', ''); pl.id = 'nexPortLab';
    // 连线端口名三档：悬停显示（默认）→ 全部显示 → 关
    try { var sv = localStorage.getItem('nex-portlab'); NE.UI.portLabels = sv === '0' ? false : sv === 'all' ? true : 'hover'; } catch (e) { NE.UI.portLabels = 'hover'; }
    function syncPL() { pl.textContent = '连线端口名：' + (NE.UI.portLabels === false ? '关' : NE.UI.portLabels === true ? '全部显示' : '悬停显示'); }
    pl.onclick = function () { if (root.NEX_HOVER) { root.NEX_HOVER.cycle(); return; } NE.UI.portLabels = NE.UI.portLabels === false ? 'hover' : NE.UI.portLabels === true ? false : true; try { localStorage.setItem('nex-portlab', NE.UI.portLabels === false ? '0' : NE.UI.portLabels === true ? 'all' : 'hover'); } catch (e) {} syncPL(); NE.UI.render(); };
    syncPL(); g1.appendChild(pl);
    var zb = el('button', 'btn fn', '加分区框'); zb.id = 'nexZoneAdd'; zb.title = '画一个带名字的区域框（核心区 / 接入区 / DMZ…），拖标题连框里设备一起移动';
    zb.onclick = function () { if (root.NEX_ZONES) root.NEX_ZONES.add(); closeDrawer(); };
    g1.appendChild(zb);
    wrap.appendChild(g1);

    var g2 = group('命令行');
    take(g2, $('btnTerm'), '命令行面板');
    take(g2, $('nexNotes'));
    take(g2, byText(/^配置\+备注$/), '配置 + 备注');
    take(g2, byText(/^速查$/), '命令速查');
    take(g2, $('btnHelp'), '帮助');
    wrap.appendChild(g2);

    var g3 = group('诊断工具');
    TOOLS.forEach(function (t) {
      var b = el('button', 'btn fn tool', '<svg viewBox="0 0 16 16"><use href="#' + t.ic + '" /></svg><span class="tt"><b>' + t.name + '</b><i>' + t.sub + '</i></span><span class="st"></span>');
      b.id = 'nexTool-' + t.id; b.onclick = function () { openTool(t); };
      g3.appendChild(b);
    });
    wrap.appendChild(g3);

    var g4 = group('配置文件');
    take(g4, $('btnSave'), '导出配置');
    take(g4, $('btnImport'), '导入配置');
    take(g4, $('btnClear'), '清空拓扑');
    $('btnClear') && $('btnClear').classList.add('danger');
    wrap.appendChild(g4);

    // 剩下没归类的按钮（以后别的模块插进顶栏的）也收进来
    var rest = Array.prototype.slice.call(bar.querySelectorAll('button')).filter(function (b) { return b.id !== 'btnMore'; });
    if (rest.length) { var g5 = group('更多'); rest.forEach(function (b) { take(g5, b); }); wrap.appendChild(g5); }

    side.insertBefore(wrap, side.firstChild);
    var h3 = side.querySelector('h3'); if (h3) h3.textContent = '设备库';
    var sm = doc.querySelector('.brand small'); if (sm) sm.textContent = '华为 / H3C / 思科命令实训';
    bar.style.display = 'none';

    // 遮罩（手机抽屉）
    var scrim = el('div', 'side-scrim'); scrim.onclick = function () { app.classList.remove('side-open'); };
    app.appendChild(scrim);

    // 设备库：手机上点了设备就关抽屉，免得挡住画布
    var pal = $('palette'); if (pal) pal.addEventListener('click', function () { setTimeout(closeDrawer, 0); });

    // 连线图例：网线绿、光纤黄、虚线=端口关闭
    var st = $('stage');
    if (st && !$('wireLegend')) { var lg = el('div', 'wire-legend', '<span class="lc"><i></i>网线（电口）</span><span class="lf"><i></i>光纤（光口）</span><span class="ld"><i></i>端口关闭</span>'); lg.id = 'wireLegend'; st.appendChild(lg); }
    syncView(); refreshTools();
    var sv = NE.UI.setView; NE.UI.setView = function (v) { var r = sv.apply(this, arguments); syncView(); return r; };
  }
  function syncLink() { var b = $('nexLinkMode'); if (!b) return; b.textContent = '连线模式：' + (NE.UI.linkMode ? '开' : '关'); b.classList.toggle('on', !!NE.UI.linkMode); var a = doc.querySelector('.app'); if (a) a.classList.toggle('link-mode', !!NE.UI.linkMode); }
  /* ---------------- 连线模式：端口菜单 ---------------- */
  var pick = null;
  function closePick() { if (pick) { pick.remove(); pick = null; } }
  function pickPort(d, ev, card) {
    closePick();
    var UI = NE.UI, box = el('div', 'port-pick');
    var first = UI.pend && UI.pend.devId !== d.id;
    box.appendChild(el('div', 'pp-h', (first ? '第二端：' : '第一端：') + d.hostname + ' 选一个端口'));
    d.ports.filter(function (p) { return !p.virtual; }).forEach(function (p) {
      var st = p.shutdown ? 'shutdown' : p.cableId ? '已连' : '空闲';
      var b = el('button', p.cableId ? 'used' : '', '<span></span><i>' + st + '</i>');
      b.firstChild.textContent = p.name;
      b.onclick = function (e) {
        e.stopPropagation(); closePick();
        if (p.cableId) { UI.toast(p.name + ' 已经连着线了，先删线或换个口', 'bad'); return; }
        UI.portClick(d, p);
        if (UI.pend) UI.toast('已选 ' + d.hostname + ' ' + p.name + '，再点另一台设备');
      };
      box.appendChild(b);
    });
    doc.body.appendChild(box); pick = box;
    var r = card && card.getBoundingClientRect ? card.getBoundingClientRect() : { right: ev.clientX, top: ev.clientY };
    var x = Math.min(r.right + 8, root.innerWidth - box.offsetWidth - 8), y = Math.min(Math.max(8, r.top), root.innerHeight - box.offsetHeight - 8);
    box.style.left = Math.max(8, x) + 'px'; box.style.top = y + 'px';
    setTimeout(function () { doc.addEventListener('pointerdown', function off(e) { if (pick && pick.contains(e.target)) return; closePick(); doc.removeEventListener('pointerdown', off, true); }, true); }, 0);
  }
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (pick) closePick(); else if (NE.UI && NE.UI.linkMode) { NE.UI.linkMode = false; NE.UI.pend = null; syncLink(); NE.UI.render(); } } });
  function syncView() {
    var v = NE.UI.view || 'icon';
    doc.querySelectorAll('#nexSideFn .fn-view button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); });
  }

  var css = el('style'); css.id = 'nexSideStyle';
  css.textContent = [
    '.app.nex-side .tb-actions{display:none}',
    '.side-toggle{width:34px;height:32px;padding:0;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;flex:0 0 auto}',
    '.side-toggle span{display:block;width:15px;height:1.6px;border-radius:1px;background:currentColor}',
    '.app.nex-side .side{width:214px;flex-basis:214px}',
    '.app.nex-side.side-collapsed .side{display:none}',
    '.fn-wrap{padding:10px 10px 4px;display:flex;flex-direction:column;gap:12px}',
    '.fn-grp{display:flex;flex-direction:column;gap:5px}',
    '.fn-h{font-size:11px;font-weight:600;color:var(--tx3);letter-spacing:.9px;padding:0 4px 2px}',
    '.side .btn.fn{width:100%;text-align:left;display:flex;align-items:center;gap:8px;padding:7px 10px;font-size:12.5px;white-space:normal;line-height:1.3}',
    '.side .btn.fn.on,.side .btn.fn.nex-on{border-color:var(--cy);color:#79b8ff}',
    '.side .btn.fn.danger{color:#ff9d97}',
    '.side .btn.tool svg{width:16px;height:16px;flex:0 0 16px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
    '.side .btn.tool .tt{display:flex;flex-direction:column;min-width:0;flex:1}',
    '.side .btn.tool .tt b{font-weight:600;font-size:12.5px}.side .btn.tool .tt i{font-style:normal;font-size:10.5px;color:var(--tx3)}',
    '.side .btn.tool .st{font-size:10px;color:#d29922;flex:0 0 auto}',
    '.side .btn.tool.pending{opacity:.8}',
    '.fn-view{display:flex;align-items:center;gap:8px;padding:2px 2px}',
    '.fn-view .lb{font-size:12px;color:var(--tx3)}',
    '.fn-view .seg{display:flex;flex:1;border:1px solid var(--line);border-radius:8px;overflow:hidden}',
    '.fn-view .seg button{flex:1;padding:6px 4px;font-size:12px;background:var(--bg3);color:var(--tx2);border:0}',
    '.fn-view .seg button+button{border-left:1px solid var(--line)}',
    '.fn-view .seg button.on{background:var(--cy);color:#fff;font-weight:600}',
    '.side-scrim{display:none}',
    '.app.link-mode #cards .card.icon .head{cursor:crosshair}',
    /* 手机：左侧栏变抽屉 */
    '@media (max-width:760px), (max-width:1024px) and (max-height:520px){',
    '  .app.nex-side .side{position:fixed;left:0;top:0;bottom:0;z-index:1200;width:min(300px,84vw);flex-basis:auto;order:0;',
    '    flex-direction:column;align-items:stretch;overflow-y:auto;overflow-x:hidden;border-top:0;border-right:1px solid var(--line);',
    '    transform:translateX(-104%);transition:transform .22s ease;box-shadow:6px 0 24px rgba(0,0,0,.45);padding-top:env(safe-area-inset-top)}',
    '  .app.nex-side.side-open .side{transform:none}',
    '  .app.nex-side.side-collapsed .side{display:flex}',
    '  .app.nex-side .side h3{display:block}',
    '  .app.nex-side .palette{display:flex;flex-direction:column;padding:0 10px 10px}',
    '  .app.nex-side .pal{flex-direction:row}',
    '  .app.nex-side .pal .tx span{display:inline}',
    '  .app.nex-side .side .howto{display:none}',
    '  .app.nex-side.side-open .side-scrim{display:block;position:fixed;inset:0;z-index:1199;background:rgba(0,0,0,.45)}',
    '  .side .btn.fn{padding:10px 12px;font-size:14px}',
    '}'
  ].join('\n');
  (doc.head || doc.documentElement).appendChild(css);

  function start() { setTimeout(build, 30); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();

  root.NEX_SIDE = {
    pickPort: pickPort,
    register: function (id, mod) { root.NEX_MODULES[id] = mod; refreshTools(); },
    open: openDrawer, close: closeDrawer, toggle: toggleSide, refreshTools: refreshTools, ctx: ctx, notifyChange: notifyChange, tools: TOOLS
  };
})(window);
