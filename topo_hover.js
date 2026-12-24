/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：连线 / 端口悬停（NEX_HOVER）—— B 批，小哈 2026-12-24
 * ------------------------------------------------------------
 * 原来写在引擎 09_render.js 里的「悬停端口或连线 → 高亮这条线、显示两端端口名」，以及左栏 side_ui.js 里的「连线端口名三档」设置，
 * 收进这个模块统一管理；引擎只保留画标签和高亮的函数（UI.hoverCableOn），悬停事件由本模块绑定。
 * 没装本模块时，引擎原有的悬停照常工作（09_render 里的监听在本模块存在时让路）。
 * 新增：悬停连线时浮出一个小提示「SW1 GE0/0/1 ⇄ PC1 Eth0/0/1 · 网线 · 正常 / 端口关闭 / 故障」（端口自带 title，不重复弹）。
 * 对外：NEX_HOVER = {
 *   mode()                 → 'off' | 'hover' | 'all'（连线端口名：关 / 悬停显示 / 全部显示）
 *   mode(m)                设置并保存（localStorage 'nex-portlab'，与 side_ui 原键一致），重画
 *   cycle()                关 → 悬停 → 全部 → 关，返回新档
 *   highlight(cableId)     高亮一条线并显示两端端口名；clear() 取消
 *   info(cableId)          { id, a:{device, port}, b:{device, port}, kind: '光纤'|'网线', state: '正常'|'端口关闭'|'故障', text }
 *   current()              当前悬停的连线 id（没有为 null）
 *   tooltip(on?)           打开 / 关闭连线悬停提示（缺省开，记在 'nex-hover-tip'）
 * }
 */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  function NE() { return root.NE; }
  function UI() { return NE() && NE().UI; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; }
  var MODES = { off: false, hover: 'hover', all: true };
  function mode(m) {
    var u = UI(); if (!u) return null;
    if (m === undefined) return u.portLabels === false ? 'off' : u.portLabels === true ? 'all' : 'hover';
    if (!(m in MODES)) return mode();
    u.portLabels = MODES[m];
    ls('nex-portlab', m === 'off' ? '0' : m === 'all' ? 'all' : 'hover');
    var b = doc.getElementById('nexPortLab'); if (b) b.textContent = '连线端口名：' + (m === 'off' ? '关' : m === 'all' ? '全部显示' : '悬停显示');
    if (u.render) u.render();
    return m;
  }
  function cycle() { var m = mode(); return mode(m === 'off' ? 'hover' : m === 'hover' ? 'all' : 'off'); }
  function short(n) { return String(n || '').replace('GigabitEthernet', 'GE').replace('XGigabitEthernet', 'XGE').replace('FastEthernet', 'Fa').replace('Ethernet', 'Eth'); }
  function info(id) {
    var N = NE(); if (!N || !N.Net) return null;
    var c = N.Net.getCable ? N.Net.getCable(id) : (N.Net.cables || []).filter(function (x) { return x.id === id; })[0];
    if (!c) return null;
    var a = N.Net.getDevice(c.aDeviceId), b = N.Net.getDevice(c.bDeviceId);
    if (!a || !b) return null;
    var pa = (a.ports || []).filter(function (p) { return p.id === c.aPortId; })[0], pb = (b.ports || []).filter(function (p) { return p.id === c.bPortId; })[0];
    if (!pa || !pb) return null;
    var kind = pa.kind === 'SFP' || pb.kind === 'SFP' ? '光纤' : '网线';
    var state = c.fault ? '故障' : pa.shutdown || pb.shutdown ? '端口关闭' : '正常';
    return { id: id, a: { device: a.hostname, port: pa.name }, b: { device: b.hostname, port: pb.name }, kind: kind, state: state,
      text: a.hostname + ' ' + short(pa.name) + ' ⇄ ' + b.hostname + ' ' + short(pb.name) + ' · ' + kind + ' · ' + state };
  }
  var cur = null, tip = null;
  function highlight(id) { var u = UI(); if (!u || !u.hoverCableOn) return; cur = id; u.hoverCableOn(id, true); }
  function clear() { var u = UI(); if (cur && u && u.hoverCableOn) u.hoverCableOn(cur, false); cur = null; hideTip(); }
  function tipOn() { return ls('nex-hover-tip') !== '0'; }
  function tooltip(on) { if (on === undefined) return tipOn(); ls('nex-hover-tip', on ? '1' : '0'); if (!on) hideTip(); return !!on; }
  function showTip(id, ev) {
    if (!tipOn()) return;
    var i = info(id); if (!i) return;
    if (!tip) { tip = doc.createElement('div'); tip.id = 'nexHoverTip'; tip.className = 'nex-htip'; doc.body.appendChild(tip); }
    tip.textContent = i.text;
    tip.classList.toggle('bad', i.state !== '正常');
    var x = (ev && ev.clientX) || 0, y = (ev && ev.clientY) || 0;
    tip.style.left = Math.min(x + 14, root.innerWidth - tip.offsetWidth - 8) + 'px';
    tip.style.top = Math.max(6, y - 34) + 'px';
    tip.style.display = 'block';
  }
  function hideTip() { if (tip) tip.style.display = 'none'; }
  function onOver(ev) {
    var t = ev.target && ev.target.closest && ev.target.closest('#wires .wire-g[data-cable], #cards .port[data-cable]');
    if (t) {
      var id = t.getAttribute('data-cable');
      if (id !== cur) highlight(id);
      if (t.classList.contains('wire-g')) showTip(id, ev); else hideTip();
    } else if (cur) clear();
  }
  function onMove(ev) { if (tip && tip.style.display === 'block' && cur) { tip.style.left = Math.min(ev.clientX + 14, root.innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(6, ev.clientY - 34) + 'px'; } }
  doc.addEventListener('pointerover', onOver);
  doc.addEventListener('pointermove', onMove, { passive: true });
  doc.addEventListener('pointerdown', hideTip, true);
  var css = doc.createElement('style'); css.id = 'nexHoverStyle';
  css.textContent = '.nex-htip{position:fixed;z-index:2600;display:none;pointer-events:none;padding:4px 9px;border-radius:7px;background:var(--bg2,#161b22);border:1px solid var(--cy,#2f81f7);color:var(--tx,#e6edf3);font-size:12px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)}.nex-htip.bad{border-color:#f0883e}';
  (doc.head || doc.documentElement).appendChild(css);
  // 读回保存的档位（side_ui 也读同一个键，两边一致）
  function init(n) { var u = UI(); if (!u) { if (n < 60) setTimeout(function () { init(n + 1); }, 50); return; } var sv = ls('nex-portlab'); if (sv != null) u.portLabels = sv === '0' ? false : sv === 'all' ? true : 'hover'; }
  init(0);
  root.NEX_HOVER = { mode: mode, cycle: cycle, highlight: highlight, clear: clear, info: info, current: function () { return cur; }, tooltip: tooltip };
})(window);
