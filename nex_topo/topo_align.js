/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：框选整组对齐 / 分布（NEX_ALIGN）—— 小哈 2026-12-25（队列第 1 批）
 * ------------------------------------------------------------
 * 只新增，不改引擎 / UI / 命令库：读 NEX_HIST 的框选结果（selected()），改选中设备的 x / y，再 render + persist。
 * persist 会被 NEX_HIST 记成一步历史，所以每次对齐 / 分布都能 Ctrl+Z 一步撤销。
 *
 * 对齐（至少 2 台）：按选中设备卡片的外框（左上角 x/y + 卡片宽高）
 *   left 左对齐 / hcenter 水平居中 / right 右对齐 / top 顶对齐 / vmiddle 垂直居中 / bottom 底对齐
 *   基准：整组外框（left = 最左边缘，hcenter = 外框中线，…），和 Visio / PPT 的「对齐所选对象」一致。
 * 分布（至少 3 台）：hspace 水平等间距 / vspace 垂直等间距
 *   最左（上）和最右（下）两台不动，中间的按「卡片之间的空隙相等」重新排；卡片宽度不同也成立。
 *   只有 2 台时不动，提示「至少 3 台」。
 * 坐标取整（像素），不改设备的其它字段；连线、分区框、文字标注不动（连线跟着设备走，引擎自己画）。
 *
 * 界面（新增元素，不改原有界面）：选中 ≥ 2 台时，画布底部居中浮出一条小工具条（8 个按钮；只有按钮本身接收点击，空白处不挡画布）；选中少于 2 台自动收起。
 * 快捷键（光标不在输入框 / 命令行时）：Alt+Shift+ L 左 / C 水平居中 / R 右 / T 顶 / M 垂直居中 / B 底 / H 水平等间距 / V 垂直等间距
 *
 * 对外：NEX_ALIGN = {
 *   align(kind, ids?)        kind 见上；ids 不传用当前框选；返回 { ok, moved（改了位置的台数）, reason? }
 *   distribute(axis, ids?)   axis 'h' | 'v'；返回同上
 *   ops                      ['left','hcenter','right','top','vmiddle','bottom','hspace','vspace']
 *   run(op, ids?)            按 ops 里的名字执行
 *   bbox(ids?)               选中设备的整组外框 { x0, y0, x1, y1 }
 *   bar()                    浮动工具条元素（没显示时为 null）
 * }
 * 依赖：NE.Net、NE.UI（render / persist / cardW / cardHeight / toast）、NEX_HIST.selected()（没有框选模块时只能传 ids 调用）。
 */
(function (root) {
  'use strict';
  function NE() { return root.NE; }
  function U() { return NE() && NE().UI; }
  var OPS = ['left', 'hcenter', 'right', 'top', 'vmiddle', 'bottom', 'hspace', 'vspace'];
  var LABEL = { left: '左对齐', hcenter: '水平居中', right: '右对齐', top: '顶对齐', vmiddle: '垂直居中', bottom: '底对齐', hspace: '水平等间距', vspace: '垂直等间距' };
  var ICON = { left: '⫷', hcenter: '⫼', right: '⫸', top: '⊤', vmiddle: '⊝', bottom: '⊥', hspace: '↔', vspace: '↕' };
  var KEY = { l: 'left', c: 'hcenter', r: 'right', t: 'top', m: 'vmiddle', b: 'bottom', h: 'hspace', v: 'vspace' };
  function size(d) { var u = U() || {}; var w = 100, h = 80; try { if (u.cardW) w = +u.cardW(d) || w; if (u.cardHeight) h = +u.cardHeight(d) || h; } catch (e) {} return { w: w, h: h }; }
  function pick(ids) {
    var N = NE(); if (!N) return [];
    if (!ids) ids = root.NEX_HIST && root.NEX_HIST.selected ? root.NEX_HIST.selected() : [];
    var seen = {}; return (ids || []).map(function (id) { return N.Net.getDevice(id); }).filter(function (d) { if (!d || seen[d.id]) return false; seen[d.id] = 1; return true; });
  }
  function boxes(list) { return list.map(function (d) { var s = size(d); return { d: d, x0: d.x, y0: d.y, x1: d.x + s.w, y1: d.y + s.h, w: s.w, h: s.h }; }); }
  function bbox(ids) {
    var b = boxes(pick(ids)); if (!b.length) return null;
    return { x0: Math.min.apply(null, b.map(function (o) { return o.x0; })), y0: Math.min.apply(null, b.map(function (o) { return o.y0; })), x1: Math.max.apply(null, b.map(function (o) { return o.x1; })), y1: Math.max.apply(null, b.map(function (o) { return o.y1; })) };
  }
  function commit(moved, msg) {
    var u = U();
    if (moved && u) { try { u.render(); } catch (e) {} try { u.persist(); } catch (e) {} }
    if (u && u.toast && msg) u.toast(msg);
  }
  function setPos(o, x, y) { x = Math.round(x); y = Math.round(y); if (o.d.x === x && o.d.y === y) return 0; o.d.x = x; o.d.y = y; return 1; }
  function align(kind, ids) {
    if (OPS.slice(0, 6).indexOf(kind) < 0) return { ok: false, moved: 0, reason: 'bad-kind' };
    var list = pick(ids); if (list.length < 2) { commit(0, '对齐：至少选中 2 台设备（Shift + 拖动框选）'); return { ok: false, moved: 0, reason: 'need-2' }; }
    var b = boxes(list), x0 = Math.min.apply(null, b.map(function (o) { return o.x0; })), x1 = Math.max.apply(null, b.map(function (o) { return o.x1; }));
    var y0 = Math.min.apply(null, b.map(function (o) { return o.y0; })), y1 = Math.max.apply(null, b.map(function (o) { return o.y1; }));
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, n = 0;
    b.forEach(function (o) {
      if (kind === 'left') n += setPos(o, x0, o.y0);
      else if (kind === 'right') n += setPos(o, x1 - o.w, o.y0);
      else if (kind === 'hcenter') n += setPos(o, cx - o.w / 2, o.y0);
      else if (kind === 'top') n += setPos(o, o.x0, y0);
      else if (kind === 'bottom') n += setPos(o, o.x0, y1 - o.h);
      else n += setPos(o, o.x0, cy - o.h / 2);
    });
    commit(n, n ? LABEL[kind] + '：' + list.length + ' 台（Ctrl+Z 撤销）' : LABEL[kind] + '：已经是对齐的');
    return { ok: true, moved: n };
  }
  function distribute(axis, ids) {
    if (axis !== 'h' && axis !== 'v') return { ok: false, moved: 0, reason: 'bad-axis' };
    var list = pick(ids); if (list.length < 3) { commit(0, '等间距：至少选中 3 台设备'); return { ok: false, moved: 0, reason: 'need-3' }; }
    var H = axis === 'h', b = boxes(list).sort(function (p, q) { return H ? (p.x0 - q.x0) || (p.y0 - q.y0) : (p.y0 - q.y0) || (p.x0 - q.x0); });
    var first = b[0], last = b[b.length - 1], span = H ? last.x1 - first.x0 : last.y1 - first.y0;
    var total = b.reduce(function (s, o) { return s + (H ? o.w : o.h); }, 0), gap = (span - total) / (b.length - 1), cur = H ? first.x0 : first.y0, n = 0;
    // 卡片总长超过首尾跨度（挤在一起）时，以首台为起点按 0 间距排开，避免重叠
    if (gap < 0) gap = 0;
    b.forEach(function (o, i) {
      if (i > 0 && i < b.length - 1 || (gap === 0 && i > 0)) n += H ? setPos(o, cur, o.y0) : setPos(o, o.x0, cur);
      cur += (H ? o.w : o.h) + gap;
    });
    commit(n, n ? LABEL[H ? 'hspace' : 'vspace'] + '：' + list.length + ' 台（Ctrl+Z 撤销）' : LABEL[H ? 'hspace' : 'vspace'] + '：已经是等间距的');
    return { ok: true, moved: n };
  }
  function run(op, ids) { return op === 'hspace' ? distribute('h', ids) : op === 'vspace' ? distribute('v', ids) : align(op, ids); }
  /* ---------------- 浮动工具条（新增元素） ---------------- */
  var doc = root.document, barEl = null;
  function typing(t) { return !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || (t.closest && t.closest('#term,.term,.console')))); }
  function selCount() { try { return root.NEX_HIST && root.NEX_HIST.selected ? root.NEX_HIST.selected().length : 0; } catch (e) { return 0; } }
  function syncBar() {
    if (!doc) return;
    var n = selCount();
    if (n < 2) { if (barEl) { barEl.remove(); barEl = null; } return; }
    if (!barEl) {
      barEl = doc.createElement('div'); barEl.id = 'nexAlignBar'; barEl.className = 'nex-alignbar';
      barEl.innerHTML = '<span class="nab-n"></span>' + OPS.map(function (op, i) { var k = Object.keys(KEY).filter(function (c) { return KEY[c] === op; })[0].toUpperCase(); return (i === 6 ? '<i class="nab-sep"></i>' : '') + '<button data-op="' + op + '" title="' + LABEL[op] + '（Alt+Shift+' + k + '）">' + ICON[op] + '<em>' + LABEL[op] + '</em></button>'; }).join('');
      barEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); }, true);
      barEl.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button[data-op]'); if (!b) return; e.stopPropagation(); run(b.getAttribute('data-op')); });
      // 挂在 body 上（不放进 #stage）：框选模块在 #stage 上按下空白处会清空选择，工具条放外面才点得到
      doc.body.appendChild(barEl);
    }
    var st = doc.getElementById('stage'), r = st && st.getBoundingClientRect ? st.getBoundingClientRect() : null;
    // 放在画布底部居中：顶部是编辑工具条和分区框标题，不能挡
    if (r && r.width) { barEl.style.left = Math.round(r.left + r.width / 2) + 'px'; barEl.style.top = Math.round(r.bottom - 54) + 'px'; }
    barEl.querySelector('.nab-n').textContent = '已选 ' + n + ' 台';
    var d3 = n < 3; ['hspace', 'vspace'].forEach(function (op) { var b = barEl.querySelector('[data-op="' + op + '"]'); b.disabled = d3; b.title = d3 ? '等间距至少要 3 台' : LABEL[op]; });
  }
  if (doc) {
    doc.addEventListener('keydown', function (ev) {
      if (!ev.altKey || !ev.shiftKey || ev.ctrlKey || ev.metaKey || typing(ev.target)) return;
      var code = (ev.code || '').replace(/^Key/, '').toLowerCase(), op = KEY[code] || KEY[String(ev.key || '').toLowerCase()];
      if (!op || selCount() < 2) return;
      ev.preventDefault(); ev.stopPropagation(); run(op);
    }, true);
    var css = doc.createElement('style'); css.id = 'nexAlignStyle';
    css.textContent = '.nex-alignbar{position:fixed;top:auto;bottom:24px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:2300;display:flex;align-items:center;gap:2px;padding:4px 6px;border-radius:8px;background:var(--panel,#161b22);border:1px solid var(--line,#30363d);box-shadow:0 4px 14px rgba(0,0,0,.25);font-size:12px;color:var(--fg,#e6edf3)}' +
      '.nex-alignbar .nab-n{padding:0 8px 0 4px;opacity:.8;white-space:nowrap}.nex-alignbar button{pointer-events:auto;display:flex;align-items:center;gap:3px;border:0;background:transparent;color:inherit;padding:4px 6px;border-radius:6px;cursor:pointer;font-size:13px}' +
      '.nex-alignbar button em{font-style:normal;font-size:11px;opacity:.85}.nex-alignbar button:hover{background:rgba(47,129,247,.18)}.nex-alignbar button:disabled{opacity:.35;cursor:default}.nex-alignbar .nab-sep{width:1px;height:18px;background:var(--line,#30363d);margin:0 4px}' +
      '@media (max-width:900px){.nex-alignbar button em{display:none}}';
    (doc.head || doc.documentElement).appendChild(css);
    // 选中状态由 NEX_HIST 画在卡片上（class nex-msel）：观察这个变化来显示 / 收起工具条，不轮询
    (function boot(n) {
      var cards = doc.getElementById('cards');
      if (!cards || !root.MutationObserver) { if (n < 100) setTimeout(function () { boot(n + 1); }, 80); return; }
      var pend = 0; new root.MutationObserver(function () { if (pend) return; pend = 1; (root.requestAnimationFrame || setTimeout)(function () { pend = 0; syncBar(); }); }).observe(cards, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
      syncBar();
    })(0);
  }
  root.NEX_ALIGN = { align: align, distribute: distribute, run: run, ops: OPS.slice(), bbox: bbox, bar: function () { return barEl; }, _sync: syncBar };
})(typeof window !== 'undefined' ? window : this);
