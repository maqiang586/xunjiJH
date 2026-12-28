/* NEX_CUSTOMDEV · 自定义设备：端口类型、板卡、命令套一家（小哈 2026-12-28，追加 8 项第 8 项，按 11:54 定版）· Copyright (c) 2026 MQ
 * 设备库末尾加「＋ 自定义设备」：起名、选厂商（华为 / H3C / 思科 → 命令行就用这一家）、选设备类型，按板卡（槽位）加端口组（类型 × 数量），
 * 实时预览端口名，校验通过后存进 localStorage 并出现在设备库里，点一下就能加到画布；可删除（已在画布上的设备不受影响）。
 * 注册方式与 hark_cisco.js / hark_h3c.js 相同：往 NE.TEMPLATES 加模板、往 NEX_PALETTE 加条目（页面启动前注册，刷新后照常出现在设备库）。
 * 端口命名只用引擎接口名解析（engine/vrp/03_iface_names.js parsePortName）认得的写法：Ethernet / GigabitEthernet / 10GE / Ten-GigabitEthernet / TenGigabitEthernet。
 * XGigabitEthernet、40GE / FortyGigE、思科 FastEthernet 引擎还不认，本模块拒绝并在 INTERFACE 里列给 H（要改主体）。只新增，不改主体。 */
(function (root) {
  'use strict';
  var KEY = 'nex-customdev-v1', M = { version: '1.0.0', KEY: KEY, MAX_PORTS: 128, MAX_BOARDS: 8 };
  var VENDOR = { huawei: 'Huawei', h3c: 'H3C', cisco: 'Cisco' };
  /* 每家支持的设备类型（引擎有对应命令行的才开放） */
  var TYPES = { huawei: ['l3switch', 'l2switch', 'router', 'firewall'], h3c: ['l3switch'], cisco: ['l3switch', 'router', 'firewall'] };
  var TYPE_INFO = { l3switch: { type: 'switch', l2only: false, ic: 'ic-sw3', label: '三层交换机', host: { huawei: 'Huawei', h3c: 'H3C', cisco: 'Switch' } },
    l2switch: { type: 'switch', l2only: true, ic: 'ic-sw2', label: '二层交换机', host: { huawei: 'Huawei' } },
    router: { type: 'router', l2only: false, ic: 'ic-router', label: '路由器', host: { huawei: 'Huawei', cisco: 'Router' } },
    firewall: { type: 'firewall', l2only: false, ic: 'ic-fw', label: '防火墙', host: { huawei: 'USG', cisco: 'ciscoasa' } } };
  /* 端口类型 → 引擎介质 kind / 速率 / 各家名字前缀（null = 引擎不认，拒绝） */
  var PORT = {
    'FE-RJ45': { label: '百兆电口', kind: 'RJ45', speed: '100M', pre: { huawei: 'Ethernet', h3c: 'Ethernet', cisco: null } },
    'GE-RJ45': { label: '千兆电口', kind: 'RJ45', speed: '1G', pre: { huawei: 'GigabitEthernet', h3c: 'GigabitEthernet', cisco: 'GigabitEthernet' } },
    'GE-SFP': { label: '千兆光口', kind: 'SFP', speed: '1G', pre: { huawei: 'GigabitEthernet', h3c: 'GigabitEthernet', cisco: 'GigabitEthernet' } },
    'GE-COMBO': { label: '千兆 Combo（光电复用）', kind: 'COMBO', speed: '1G', pre: { huawei: 'GigabitEthernet', h3c: 'GigabitEthernet', cisco: 'GigabitEthernet' } },
    '10GE-SFP': { label: '万兆光口', kind: 'SFP', speed: '10G', pre: { huawei: '10GE', h3c: 'Ten-GigabitEthernet', cisco: 'TenGigabitEthernet' } },
    '40GE-QSFP': { label: '40G 光口', kind: 'SFP', speed: '40G', pre: { huawei: null, h3c: null, cisco: null } }
  };
  M.VENDOR = VENDOR; M.TYPES = TYPES; M.TYPE_INFO = TYPE_INFO; M.PORT = PORT;
  /** 槽位写法：华为 0/板/口；H3C 板/0/口；思科交换 1/模块/口、思科路由与防火墙 0/子槽/口（与仓库内置型号一致） */
  M.prefixOf = function (vendor, type, board) { return vendor === 'h3c' ? board + '/0/' : vendor === 'cisco' ? (type === 'l3switch' ? '1/' + board + '/' : '0/' + board + '/') : '0/' + board + '/'; };
  /** 起始口号缺省：路由器 / 防火墙从 0（华为 AR、思科 ISR），交换机从 1 */
  M.firstOf = function (vendor, type) { return type === 'router' || (type === 'firewall' && vendor === 'cisco') ? 0 : 1; };
  /** 纯函数：spec → { ok, errors, ports, template } —— 同一块板上多组端口连续编号 */
  M.build = function (spec) {
    var E = [], s = spec || {}, v = String(s.vendor || '').toLowerCase(), t = s.type, ports = [];
    var name = String(s.name || '').trim(), model = String(s.model || name).trim();
    if (!name || name.length > 24) E.push({ code: 'E_NAME', msg: '名称 1–24 个字' });
    if (!/^[A-Za-z0-9_\-\/ .()]{1,40}$/.test(model)) E.push({ code: 'E_MODEL', msg: '型号只能用字母数字和 - _ / . ( ) 空格，1–40 个字符' });
    if (!VENDOR[v]) E.push({ code: 'E_VENDOR', msg: '厂商只能是华为 / H3C / 思科（命令行套用这一家）' });
    else if (TYPES[v].indexOf(t) < 0) E.push({ code: 'E_TYPE', msg: VENDOR[v] + ' 目前只支持：' + TYPES[v].map(function (x) { return TYPE_INFO[x].label; }).join('、') });
    var boards = s.boards || [];
    if (!boards.length) E.push({ code: 'E_NO_BOARD', msg: '至少一块板卡' });
    if (boards.length > M.MAX_BOARDS) E.push({ code: 'E_BOARDS', msg: '板卡最多 ' + M.MAX_BOARDS + ' 块' });
    var seen = {};
    if (VENDOR[v] && TYPES[v].indexOf(t) >= 0 && boards.length <= M.MAX_BOARDS) boards.forEach(function (b, bi) { // 名称没填也照样出预览
      var no = +b.board;
      if (!(no >= 0 && no <= 15 && no % 1 === 0)) { E.push({ code: 'E_BOARD_NO', msg: '第 ' + (bi + 1) + ' 块板卡槽位号要 0–15 的整数' }); return; }
      if (seen[no]) { E.push({ code: 'E_BOARD_DUP', msg: '槽位 ' + no + ' 重复' }); return; } seen[no] = 1;
      var n = b.first == null ? M.firstOf(v, t) : +b.first;
      if (!(n === 0 || n === 1)) { E.push({ code: 'E_FIRST', msg: '起始口号只能是 0 或 1' }); return; }
      if (!(b.groups || []).length) E.push({ code: 'E_NO_GROUP', msg: '槽位 ' + no + ' 没有端口' });
      (b.groups || []).forEach(function (g) {
        var p = PORT[g.kind], c = +g.count;
        if (!p) { E.push({ code: 'E_KIND', msg: '未知端口类型：' + g.kind }); return; }
        if (!p.pre[v]) { E.push({ code: 'E_KIND_ENGINE', msg: VENDOR[v] + ' 的「' + p.label + '」引擎接口名还不认（见 INTERFACE，需 H 改主体）' }); return; }
        if (!(c >= 1 && c <= 48 && c % 1 === 0)) { E.push({ code: 'E_COUNT', msg: '每组端口数 1–48' }); return; }
        for (var i = 0; i < c; i++) ports.push({ name: p.pre[v] + M.prefixOf(v, t, no) + (n++), kind: p.kind, speed: p.speed });
      });
    });
    if (ports.length > M.MAX_PORTS) E.push({ code: 'E_PORTS', msg: '端口总数 ' + ports.length + '，最多 ' + M.MAX_PORTS });
    var names = {}; ports.forEach(function (p) { if (names[p.name]) E.push({ code: 'E_DUP_PORT', msg: '端口名重复：' + p.name }); names[p.name] = 1; });
    if (E.length) return { ok: false, errors: E, ports: ports };
    var ti = TYPE_INFO[t], key = 'CUSTOM-' + model.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();
    return { ok: true, errors: [], ports: ports, template: { key: key, model: model, type: ti.type, l2only: ti.l2only, vendor: VENDOR[v], label: name, defaultHost: ti.host[v] || name,
      desc: '自定义：' + boards.map(function (b) { return '槽位' + b.board + ' ' + (b.groups || []).map(function (g) { return g.count + '×' + PORT[g.kind].label; }).join(' + '); }).join('；'), ports: ports, custom: true },
      palette: { key: key, ic: ti.ic, name: name, sub: model + ' · ' + VENDOR[v] } };
  };
  /* ---------- 存取 ---------- */
  M.list = function () { try { var a = JSON.parse(root.localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  function saveList(a) { try { root.localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
  function register(b) {
    var NE = root.NE; if (NE && NE.TEMPLATES) NE.TEMPLATES[b.template.key] = b.template;
    root.NEX_PALETTE = (root.NEX_PALETTE || []).filter(function (x) { return x.key !== b.palette.key; }).concat([b.palette]);
  }
  /** add(spec) → build 结果；成功则保存、注册、设备库里出现（同型号重复 → E_EXISTS，内置型号同名 → E_BUILTIN） */
  M.add = function (spec) {
    var b = M.build(spec); if (!b.ok) return b;
    var NE = root.NE, a = M.list();
    if (NE && NE.TEMPLATES[b.template.key] && !NE.TEMPLATES[b.template.key].custom) return { ok: false, errors: [{ code: 'E_BUILTIN', msg: '与内置型号冲突，换个型号名' }] };
    if (a.some(function (x) { return M.build(x).template.key === b.template.key; })) return { ok: false, errors: [{ code: 'E_EXISTS', msg: '已有同型号的自定义设备' }] };
    a.push(spec); if (!saveList(a)) return { ok: false, errors: [{ code: 'E_QUOTA', msg: '浏览器存储满了' }] };
    register(b); paletteButton(b.palette); return b;
  };
  /** remove(key)：从设备库删掉（画布上已有的这种设备照常工作） */
  M.remove = function (key) {
    var a = M.list(), left = a.filter(function (x) { var b = M.build(x); return !b.ok || b.template.key !== key; });
    if (left.length === a.length) return false;
    saveList(left); root.NEX_PALETTE = (root.NEX_PALETTE || []).filter(function (x) { return x.key !== key; });
    if (root.NE && root.NE.TEMPLATES[key] && root.NE.TEMPLATES[key].custom) delete root.NE.TEMPLATES[key];
    var btn = root.document && root.document.querySelector('#palette .pal[data-k="' + key + '"]'); if (btn) btn.remove();
    return true;
  };
  /** place(key)：加到画布可见区域中心（与设备库点击同样效果） */
  M.place = function (key) {
    var NE = root.NE, UI = NE.UI, st = root.document.getElementById('stage'), r = st.getBoundingClientRect(), w = UI.screenToWorld(r.left + r.width / 2, r.top + r.height / 2), n = NE.Net.devices.length;
    var d = NE.Net.addDevice(key, Math.round(w.x - 60 + (n % 3) * 34 - 34), Math.round(w.y - 40 + (n % 4) * 30 - 30));
    try { UI.render(); UI.persist(); if (UI.bringIntoView) UI.bringIntoView(d); } catch (e) {}
    return d;
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function paletteButton(p) {
    var d = root.document, pal = d && d.getElementById('palette'); if (!pal) return;
    var old = pal.querySelector('.pal[data-k="' + p.key + '"]'), add = pal.querySelector('#nexCustomAdd');
    var b = d.createElement('button'); b.className = 'pal nex-custom'; b.setAttribute('data-k', p.key);
    b.innerHTML = '<span class="ic"><svg viewBox="0 0 16 16"><use href="#' + p.ic + '" /></svg></span><span class="tx"><b>' + esc(p.name) + '</b><span>' + esc(p.sub) + '</span></span>';
    b.onclick = function () { M.place(p.key); };
    if (old) old.replaceWith(b); else pal.insertBefore(b, add || null);
  }
  /* ---------- 编辑器 ---------- */
  M.open = function () {
    var d = root.document, UI = root.NE.UI;
    var kinds = Object.keys(PORT).map(function (k) { return '<option value="' + k + '">' + PORT[k].label + '</option>'; }).join('');
    UI.openModal('<div class="mh"><h2>自定义设备</h2><button class="btn" id="ncdClose">关闭</button></div><div class="mb nex-cd">' +
      '<div class="cd-row"><label>名称<input id="ncdName" placeholder="例如：接入交换机-48口"></label><label>型号<input id="ncdModel" placeholder="例如：S5735-L48T4X"></label></div>' +
      '<div class="cd-row"><label>厂商（命令行套用）<select id="ncdVendor"><option value="huawei">华为 VRP</option><option value="h3c">H3C Comware</option><option value="cisco">思科 IOS</option></select></label>' +
      '<label>类型<select id="ncdType"></select></label></div>' +
      '<h4>板卡与端口</h4><div id="ncdBoards"></div><button class="btn" id="ncdAddBoard">＋ 加一块板卡</button>' +
      '<h4>预览 <span id="ncdCount"></span></h4><div id="ncdPreview" class="cd-prev"></div><div id="ncdErr" class="cd-err"></div>' +
      '<div class="cd-f"><button class="btn primary" id="ncdSave">保存到设备库</button></div>' +
      '<h4>已有的自定义设备</h4><div id="ncdList"></div></div>');
    var box = d.querySelector('.nex-cd');
    function typeOpts() { var v = d.getElementById('ncdVendor').value; d.getElementById('ncdType').innerHTML = TYPES[v].map(function (t) { return '<option value="' + t + '">' + TYPE_INFO[t].label + '</option>'; }).join(''); }
    function boardHtml(no) { return '<div class="cd-board" data-b><label>槽位<input type="number" min="0" max="15" value="' + no + '" data-f="board"></label><div class="cd-groups"></div><button class="btn" data-a="addg">＋ 端口组</button><button class="btn ghost" data-a="delb">删除板卡</button></div>'; }
    function groupHtml(kind, cnt) { return '<div class="cd-g"><select data-f="kind">' + kinds + '</select><input type="number" min="1" max="48" value="' + cnt + '" data-f="count"><button class="btn ghost" data-a="delg">×</button></div>'; }
    function addBoard(no, groups) { var w = d.createElement('div'); w.innerHTML = boardHtml(no); var b = w.firstChild; d.getElementById('ncdBoards').appendChild(b); (groups || [['GE-RJ45', 24]]).forEach(function (g) { var x = d.createElement('div'); x.innerHTML = groupHtml(g[0], g[1]); x.firstChild.querySelector('select').value = g[0]; b.querySelector('.cd-groups').appendChild(x.firstChild); }); }
    function spec() {
      return { name: d.getElementById('ncdName').value, model: d.getElementById('ncdModel').value || d.getElementById('ncdName').value, vendor: d.getElementById('ncdVendor').value, type: d.getElementById('ncdType').value,
        boards: [].map.call(d.querySelectorAll('#ncdBoards [data-b]'), function (b) { return { board: +b.querySelector('[data-f=board]').value, groups: [].map.call(b.querySelectorAll('.cd-g'), function (g) { return { kind: g.querySelector('[data-f=kind]').value, count: +g.querySelector('[data-f=count]').value }; }) }; }) };
    }
    function preview() {
      var r = M.build(spec());
      d.getElementById('ncdCount').textContent = r.ports.length ? '（' + r.ports.length + ' 个口）' : '';
      d.getElementById('ncdPreview').innerHTML = r.ports.slice(0, 200).map(function (p) { return '<span class="k-' + p.kind + '">' + esc(p.name) + '</span>'; }).join('');
      d.getElementById('ncdErr').innerHTML = r.ok ? '' : r.errors.map(function (e) { return '⚠ ' + esc(e.msg); }).join('<br>');
      return r;
    }
    function list() { d.getElementById('ncdList').innerHTML = M.list().map(function (x) { var b = M.build(x); return b.ok ? '<div class="cd-li"><b>' + esc(x.name) + '</b><span>' + esc(b.palette.sub) + ' · ' + b.ports.length + ' 口</span><button class="btn ghost" data-del="' + esc(b.template.key) + '">删除</button></div>' : ''; }).join('') || '<p class="hint">还没有。</p>'; }
    typeOpts(); addBoard(0); preview(); list();
    d.getElementById('ncdClose').onclick = function () { UI.closeModal(); };
    d.getElementById('ncdVendor').onchange = function () { typeOpts(); preview(); };
    d.getElementById('ncdAddBoard').onclick = function () { var used = [].map.call(d.querySelectorAll('#ncdBoards [data-f=board]'), function (x) { return +x.value; }); var n = 0; while (used.indexOf(n) >= 0) n++; addBoard(n, [['GE-SFP', 4]]); preview(); };
    box.addEventListener('input', preview); box.addEventListener('change', preview);
    box.addEventListener('click', function (e) {
      var a = e.target.getAttribute('data-a'), del = e.target.getAttribute('data-del');
      if (a === 'addg') { var x = d.createElement('div'); x.innerHTML = groupHtml('GE-SFP', 4); x.firstChild.querySelector('select').value = 'GE-SFP'; e.target.closest('[data-b]').querySelector('.cd-groups').appendChild(x.firstChild); preview(); }
      else if (a === 'delg') { e.target.closest('.cd-g').remove(); preview(); }
      else if (a === 'delb') { e.target.closest('[data-b]').remove(); preview(); }
      else if (del) { M.remove(del); list(); }
    });
    d.getElementById('ncdSave').onclick = function () { var r = M.add(spec()); if (!r.ok) { d.getElementById('ncdErr').innerHTML = r.errors.map(function (x) { return '⚠ ' + esc(x.msg); }).join('<br>'); return; } UI.toast('已加入设备库：' + r.palette.name, 'good'); list(); };
    M.spec = spec; M.preview = preview;
    return true;
  };
  function style() {
    var d = root.document; if (d.getElementById('nexCustomDevStyle')) return;
    var st = d.createElement('style'); st.id = 'nexCustomDevStyle';
    st.textContent = '.nex-cd label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--tx2);flex:1}.nex-cd input,.nex-cd select{background:var(--bg3);color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:5px 7px}' +
      '.nex-cd .cd-row{display:flex;gap:10px;margin-bottom:8px}.nex-cd h4{margin:10px 0 6px;font-size:13px}.nex-cd .cd-board{border:1px solid var(--line);border-radius:8px;padding:8px;margin-bottom:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}' +
      '.nex-cd .cd-board>label{flex:0 0 70px}.nex-cd .cd-groups{display:flex;flex-direction:column;gap:4px;flex:1}.nex-cd .cd-g{display:flex;gap:6px}.nex-cd .cd-g input{width:70px}' +
      '.nex-cd .cd-prev{display:flex;flex-wrap:wrap;gap:3px;max-height:140px;overflow:auto;font-family:var(--mono);font-size:11px}.nex-cd .cd-prev span{padding:1px 5px;border-radius:4px;background:var(--bg3);border:1px solid var(--line)}.nex-cd .cd-prev .k-SFP{border-color:var(--or)}.nex-cd .cd-prev .k-COMBO{border-color:var(--pu)}' +
      '.nex-cd .cd-err{color:var(--or);font-size:12px;margin:6px 0}.nex-cd .cd-f{margin:6px 0}.nex-cd .cd-li{display:flex;gap:8px;align-items:center;padding:4px 0}.nex-cd .cd-li span{color:var(--tx2);font-size:12px;flex:1}' +
      '#palette #nexCustomAdd{justify-content:center;border-style:dashed}';
    d.head.appendChild(st);
  }
  /* 页面启动前（引擎已加载、设备库未渲染）就注册已保存的自定义设备，刷新后照常出现在设备库 */
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_CUSTOMDEV = M;
  M.list().forEach(function (x) { var b = M.build(x); if (b.ok) register(b); });
  function init() {
    var n = 0; style();
    (function t() {
      var pal = root.document.getElementById('palette');
      if (!pal || !pal.children.length) { if (n++ < 60) setTimeout(t, 100); return; }
      if (pal.querySelector('#nexCustomAdd')) return;
      var b = root.document.createElement('button'); b.id = 'nexCustomAdd'; b.className = 'pal'; b.innerHTML = '<span class="tx"><b>＋ 自定义设备</b><span>端口类型 / 板卡 / 命令行厂商</span></span>';
      b.onclick = function () { M.open(); }; pal.appendChild(b);
    })();
  }
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
