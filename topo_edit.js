/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：拓扑编辑界面（NEX_EDIT）—— 小哈 2026-12-24
 * ------------------------------------------------------------
 * 五项：
 *   1. 设备库可收缩：左栏「设备库」标题可点，收起 / 展开设备列表（记住状态）。
 *   2. 画布编辑工具条：画布左上角浮动一条，左段是编辑（连线模式、加文字、加分区框、删除选中、适应画布、图标 / 面板），
 *      右段是文件（保存、新建、导入、另存、管理），文件操作直接调拓扑图库模块（NEX_TOPO / topo_store.js），不另起一套。
 *   3. 收缩 UI：工具条本身可收成一个按钮；左栏每个分组标题（实验与拓扑、拓扑图库、命令行、诊断工具、配置文件、设备库）都可点开收起，
 *      另有「全部收起 / 全部展开」。状态都记在 localStorage（nex-edit-*），刷新不丢。
 *   4. 设备右键（触摸端长按）弹出菜单：查看 / 编辑设备、打开命令行（PC 是桌面）、展开 / 收起真机面板、删除设备。
 *      「查看 / 编辑」弹窗：改设备名、备注，逐个端口改描述、开关（shutdown），看端口地址和对端；保存后重算协议、自动存档、重画。
 *   5. 点 × 删除设备：走引擎 removeDevice，删除前确认（NEX_ASK 确认框）；右键不再直接删除。
 * 追加两项（14:53）：
 *   6. 说明合并：左栏「帮助」和原「怎么用」合成顶栏最右边一个「?」按钮，点一下在按钮下方原位展开说明，再点一下收起（Esc 也收起）。
 *      内容 = 本模块的「操作速览」（按现在的行为写：右键菜单、× 先确认、工具条）+ 原「使用帮助」弹窗正文（命令行 / 视图 / 快捷操作），
 *      原文从引擎的帮助弹窗现取，不复制一份，H 改帮助内容这里自动跟着变。
 *   7. 配置文件合入画布工具条：把原有的「导入配置 / 导出配置 / 清空」三个按钮（#btnImport / #btnSave / #btnClear，连同 id 和事件）
 *      移进工具条的「配置」段，左栏「配置文件」分组随之去掉。按钮还是原来那三个元素，引擎和现有测试按 id 点照常可用。
 * 对外：NEX_EDIT = { menu(dev, ev), closeMenu(), openDevice(dev), save(), toggleBar(on?), collapseGroup(name, on?), collapseAll(on), state() }
 * 依赖：NE.UI（render / persist / toast / openModal / closeModal / openConsole / toggleOpen / removeDevice / fitView / setView）、
 *       NEX_TOPO（保存 / 新建 / 导入 / 另存 / 管理）、NEX_ZONES（分区框）、NEX_SIDE（左栏），都是可选：缺哪个就隐藏对应按钮。
 */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;
  var NE = root.NE;
  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem('nex-edit-' + k); localStorage.setItem('nex-edit-' + k, v); } catch (e) { return null; } return null; }
  function UI() { return NE && NE.UI; }
  function toast(m, k) { var u = UI(); if (u && u.toast) u.toast(m, k); }
  function selDev() { var u = UI(); return u && u.selDev ? NE.Net.getDevice(u.selDev) : null; }

  /* ======================= 4. 右键菜单 ======================= */
  var menuEl = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function menu(d, ev) {
    closeMenu();
    if (!d) return;
    var u = UI();
    var m = el('div', 'nex-ctx'); m.id = 'nexCtx';
    var isIconMode = u.view === 'icon';
    var items = [
      ['view', '查看 / 编辑设备…'],
      ['cli', d.type === 'pc' && root.NEX_PC ? '打开 PC 桌面' : '打开命令行'],
      isIconMode ? ['panel', u.open && u.open[d.id] ? '收起真机面板' : '展开真机面板'] : null,
      ['sep'],
      ['del', '删除设备…']
    ].filter(Boolean);
    m.innerHTML = '<div class="nc-h"></div>' + items.map(function (it) { return it[0] === 'sep' ? '<div class="nc-sep"></div>' : '<button data-k="' + it[0] + '"' + (it[0] === 'del' ? ' class="danger"' : '') + '>' + esc(it[1]) + '</button>'; }).join('');
    m.querySelector('.nc-h').textContent = d.hostname + ' · ' + (d.model || d.type);
    m.querySelectorAll('button').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation(); closeMenu();
        var k = b.getAttribute('data-k');
        if (k === 'view') openDevice(d);
        else if (k === 'cli') { if (d.type === 'pc' && root.NEX_PC) root.NEX_PC.open(d); else u.openConsole(d); }
        else if (k === 'panel') u.toggleOpen(d);
        else if (k === 'del') { if (u.removeDevice) u.removeDevice(d); }
      };
    });
    doc.body.appendChild(m); menuEl = m;
    var x = ev && ev.clientX != null ? ev.clientX : 100, y = ev && ev.clientY != null ? ev.clientY : 100;
    var w = m.offsetWidth || 180, h = m.offsetHeight || 160;
    m.style.left = Math.max(6, Math.min(x, root.innerWidth - w - 6)) + 'px';
    m.style.top = Math.max(6, Math.min(y, root.innerHeight - h - 6)) + 'px';
    if (u.selDev !== d.id) { u.selDev = d.id; u.selCable = null; u.render(); }
    setTimeout(function () {
      doc.addEventListener('pointerdown', function off(e) { if (menuEl && menuEl.contains(e.target)) return; closeMenu(); doc.removeEventListener('pointerdown', off, true); }, true);
    }, 0);
  }

  /* ======================= 4. 查看 / 编辑设备 ======================= */
  function portPeer(d, p) {
    if (!p.cableId) return '';
    var c = NE.Net.getCable ? NE.Net.getCable(p.cableId) : null; if (!c) return '';
    var oid = c.aDeviceId === d.id && c.aPortId === p.id ? c.bDeviceId : c.aDeviceId, opid = c.aDeviceId === d.id && c.aPortId === p.id ? c.bPortId : c.aPortId;
    var od = NE.Net.getDevice(oid); if (!od) return '';
    var op = (od.ports || []).filter(function (x) { return x.id === opid; })[0];
    return od.hostname + (op ? ' ' + op.name : '');
  }
  function openDevice(d) {
    var u = UI(); if (!d || !u) return;
    var ports = (d.ports || []).filter(function (p) { return !p.virtual; });
    var vlanifs = (d.vlanifs || []).filter(function (v) { return v && v.ip; });
    var rows = ports.map(function (p, i) {
      var ip = p.ip ? p.ip + '/' + p.mask : (p.mode === 'trunk' ? 'trunk' : p.mode === 'routed' ? '—' : 'VLAN ' + (p.vlan == null ? 1 : p.vlan));
      return '<tr data-i="' + i + '"><td class="pn">' + esc(p.name) + '</td><td>' + esc(ip) + '</td><td>' + esc(portPeer(d, p) || '未连线') + '</td>' +
        '<td><input class="pd" maxlength="80" value="' + esc(p.desc || '') + '" placeholder="描述"></td>' +
        '<td class="c"><label><input type="checkbox" class="ps"' + (p.shutdown ? '' : ' checked') + '> 开</label></td></tr>';
    }).join('');
    var html = '<div class="nex-dev"><h2>查看 / 编辑设备</h2>' +
      '<div class="nd-grid"><label>设备名<input id="ndName" maxlength="30" value="' + esc(d.hostname) + '"></label>' +
      '<div class="nd-ro"><span>型号</span><b>' + esc(d.model || '') + '</b></div>' +
      '<div class="nd-ro"><span>类型</span><b>' + esc(({ switch: '交换机', router: '路由器', firewall: '防火墙', pc: 'PC', server: '服务器' })[d.type] || d.type) + ' · ' + esc(d.vendor || '华为') + '</b></div>' +
      '<div class="nd-ro"><span>端口</span><b>' + ports.length + ' 个，已连线 ' + ports.filter(function (p) { return p.cableId; }).length + ' 个</b></div></div>' +
      (vlanifs.length ? '<div class="nd-vif">三层接口：' + vlanifs.map(function (v) { return esc('Vlanif' + v.vlanId + ' ' + v.ip + '/' + v.mask); }).join('，') + '</div>' : '') +
      '<label class="nd-note">备注<textarea id="ndNote" rows="2" maxlength="300" placeholder="用途、位置、负责人…">' + esc(d.note || '') + '</textarea></label>' +
      '<div class="nd-tbl"><table><thead><tr><th>端口</th><th>地址 / VLAN</th><th>对端</th><th>描述</th><th>状态</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="nd-btns"><button class="btn" id="ndCli">' + (d.type === 'pc' && root.NEX_PC ? '打开 PC 桌面' : '打开命令行') + '</button><span style="flex:1"></span>' +
      '<button class="btn" id="ndCancel">取消</button><button class="btn primary" id="ndSave">保存</button></div></div>';
    u.openModal(html);
    $('ndCancel').onclick = function () { u.closeModal(); };
    $('ndCli').onclick = function () { u.closeModal(); if (d.type === 'pc' && root.NEX_PC) root.NEX_PC.open(d); else u.openConsole(d); };
    $('ndSave').onclick = function () {
      var name = $('ndName').value.trim();
      if (!name) { toast('设备名不能为空', 'bad'); $('ndName').focus(); return; }
      if (/\s/.test(name)) { toast('设备名不能有空格（真机 sysname / hostname 也不允许）', 'bad'); $('ndName').focus(); return; }
      var dup = NE.Net.devices.some(function (x) { return x !== d && x.hostname === name; });
      var changed = [];
      if (name !== d.hostname) { changed.push('设备名 ' + d.hostname + ' → ' + name); d.hostname = name; }
      var note = $('ndNote').value.trim();
      if ((d.note || '') !== note) { if (note) d.note = note; else delete d.note; changed.push('备注'); }
      var proto = false;
      doc.querySelectorAll('.nex-dev tbody tr').forEach(function (tr) {
        var p = ports[+tr.getAttribute('data-i')]; if (!p) return;
        var desc = tr.querySelector('.pd').value.trim(), on = tr.querySelector('.ps').checked;
        if ((p.desc || '') !== desc) { p.desc = desc; changed.push(p.name + ' 描述'); }
        if (!!p.shutdown === on) { p.shutdown = !on; proto = true; changed.push(p.name + (on ? ' 开启' : ' 关闭')); }
      });
      u.closeModal();
      if (!changed.length) { toast('没有改动'); return; }
      if (proto) ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach(function (f) { try { if (typeof NE[f] === 'function') NE[f](); } catch (e) { /* 忽略 */ } });
      if (u.persist) u.persist();
      u.render();
      if (root.NEX_SIDE && root.NEX_SIDE.notifyChange) try { root.NEX_SIDE.notifyChange(); } catch (e) { /* 忽略 */ }
      toast('已保存：' + changed.slice(0, 3).join('、') + (changed.length > 3 ? ' 等 ' + changed.length + ' 项' : '') + (dup ? '（注意：有同名设备）' : ''), dup ? '' : 'good');
    };
    setTimeout(function () { var i = $('ndName'); if (i) i.focus(); }, 30);
  }

  /* ======================= 2. 画布编辑工具条 + 文件操作 ======================= */
  function save() {
    var u = UI(), T = root.NEX_TOPO;
    if (!T) { toast('拓扑图库不可用', 'bad'); return null; }
    if (!NE.Net.devices.length) { toast('画布是空的，先搭点东西再保存', 'bad'); return null; }
    if (u.current && T.get && T.get(u.current)) { T.overwrite(u.current); var t = T.get(u.current); toast('已保存：' + (t ? t.name : '当前拓扑'), 'good'); return t; }
    var n = root.prompt('给当前画布起个名字', '');
    if (n == null) return null;
    var t2 = T.saveCurrent(n.trim());
    if (t2) toast('已存进图库：' + t2.name, 'good');
    return t2;
  }
  function saveAs() { var T = root.NEX_TOPO; if (!T) return null; var n = root.prompt('另存为（新名字）', ''); if (n == null) return null; var t = T.saveCurrent(n.trim()); if (t) toast('已另存：' + t.name, 'good'); return t; }
  function clickId(id) { var b = $(id); if (b) { b.click(); return true; } return false; }
  var barEl = null;
  function buildBar() {
    var st = $('stage'); if (!st || $('nexEditBar')) return;
    var b = el('div', 'nex-ebar'); b.id = 'nexEditBar';
    var T = !!root.NEX_TOPO, Z = !!root.NEX_ZONES;
    b.innerHTML =
      '<button class="eb-tg" data-k="toggle" title="收起 / 展开编辑工具条">✎<span>编辑</span></button>' +
      '<div class="eb-body">' +
      '<div class="eb-grp"><button data-k="link" title="连线模式：点设备选端口连线">连线</button><button data-k="note" title="在画布中间加一个文字标签">文字</button>' +
      (Z ? '<button data-k="zone" title="加一个分区框（核心区 / 接入区…）">分区框</button>' : '') +
      '<button data-k="edit" title="查看 / 编辑选中的设备（也可右键设备）">编辑设备</button><button data-k="del" class="danger" title="删除选中的设备（会先确认）">删除</button>' +
      '<button data-k="fit" title="适应画布">适应</button><button data-k="view" title="图标 / 真机面板">图标</button></div>' +
      '<div class="eb-grp eb-cfg" id="nexEbCfg" title="配置文件"></div>' +
      (T ? '<div class="eb-grp eb-file"><button data-k="save" title="保存当前拓扑（已在图库里就覆盖，否则起名存进图库）">保存</button><button data-k="new" title="新建空白拓扑">新建</button>' +
        '<button data-k="import" title="从文件导入（拓扑文件 / 配置文本，可多选）">导入</button><button data-k="saveas" title="把当前画布另存成一份新拓扑">另存</button><button data-k="manage" title="拓扑图库管理">管理</button></div>' : '') +
      '</div>';
    b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    b.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true });
    b.querySelectorAll('button').forEach(function (btn) {
      btn.onclick = function (e) {
        e.stopPropagation();
        var u = UI(), k = btn.getAttribute('data-k'), d = selDev();
        switch (k) {
          case 'toggle': toggleBar(); break;
          case 'link': if (!clickId('nexLinkMode')) { u.linkMode = !u.linkMode; u.render(); } break;
          case 'note': clickId('btnNote'); break;
          case 'zone': root.NEX_ZONES.add(); break;
          case 'edit': if (d) openDevice(d); else toast('先点选一台设备（或直接右键设备）'); break;
          case 'del': if (d) u.removeDevice(d); else toast('先点选要删除的设备（或点设备卡片右上角 ×）'); break;
          case 'fit': if (u.fitView) u.fitView(); break;
          case 'view': u.setView(u.view === 'icon' ? 'panel' : 'icon'); break;
          case 'save': save(); break;
          case 'new': if (!clickId('libNew')) root.NEX_TOPO.create(); break;
          case 'import': if (!clickId('libImp')) clickId('btnImport'); break;
          case 'saveas': saveAs(); break;
          case 'manage': if (!clickId('libMgr')) root.NEX_TOPO.open(); break;
        }
        syncBar();
      };
    });
    st.appendChild(b); barEl = b;
    // 没设过偏好时：手机窄屏默认收起（展开会挡住大半个画布），桌面默认展开
    var pref = ls('bar');
    toggleBar(pref == null ? !(root.innerWidth && root.innerWidth <= 760) : pref !== '0');
    syncBar();
  }
  /* ---------- 7. 配置文件按钮移进工具条 ---------- */
  function moveCfg() {
    var box = $('nexEbCfg'); if (!box) return false;
    var spec = [['btnImport', '导入配置', '导入华为 / 思科 / H3C 配置文本或导出过的配置文件'], ['btnSave', '导出配置', '把画布上所有设备的配置导出成文本文件'], ['btnClear', '清空', '清空画布（会先确认）']];
    var moved = 0;
    spec.forEach(function (x) {
      var b = $(x[0]); if (!b) return;
      if (b.parentNode !== box) {
        b.classList.remove('fn', 'only-wide', 'only-narrow', 'primary', 'ghost');
        b.classList.add('eb-moved');
        b.textContent = x[1]; b.title = x[2];
        box.appendChild(b);
      }
      moved++;
    });
    // 左栏「配置文件」分组已经空了就去掉
    doc.querySelectorAll('.side .fn-grp').forEach(function (g) {
      var h = g.querySelector('.fn-h');
      if (h && /^配置文件/.test(grpName(h)) && !g.querySelector('button')) g.remove();
    });
    return moved > 0;
  }

  /* ---------- 6. 「?」说明按钮（顶栏最右） ---------- */
  var helpEl = null, helpBody = null;
  function grabHelp() {
    if (helpBody != null) return helpBody;
    var m = $('modal'), mask = $('mask'), hb = $('btnHelp');
    var html = '';
    if (m && hb && typeof hb.onclick === 'function') {
      var keep = m.innerHTML, on = mask && mask.classList.contains('on');
      try { hb.onclick(); var mb = m.querySelector('.mb'); html = mb ? mb.innerHTML : ''; } catch (e) { html = ''; }
      m.innerHTML = keep; if (mask) mask.classList.toggle('on', !!on);
    }
    // 原帮助里「右键 / 长按 = 删除」已改为菜单，这里把说法对上
    html = html.replace(/点设备右上角 ×，或右键设备；/g, '点设备右上角 ×（会先确认）；或右键设备选「删除设备…」；')
      .replace(/点卡片右上角 ×；或<b>长按<\/b>卡片头部/g, '点卡片右上角 ×（会先确认）；或<b>长按</b>卡片头部选「删除设备…」');
    helpBody = html;
    return html;
  }
  var QUICK = '<h4 class="sec">操作速览</h4><ol class="nh-quick">' +
    '<li>点左侧「设备库」里的设备加到画布；按住卡片拖动摆位置。</li>' +
    '<li>连线：点两个灰色端口；或打开工具条「连线」，点设备选端口。</li>' +
    '<li><b>单击</b>设备看真机面板（图标模式），<b>双击</b>进命令行（PC 是桌面）；左侧「命令行面板」也能直接进。</li>' +
    '<li><b>右键</b>设备（手机长按）：查看 / 编辑设备、打开命令行、展开面板、删除。</li>' +
    '<li>删除设备：点卡片右上角 ×，删除前会确认。</li>' +
    '<li>画布左上角工具条：编辑（连线、文字、分区框、编辑设备、删除、适应、图标 / 面板）、配置（导入、导出、清空）、拓扑（保存、新建、导入、另存、管理）；点「✎编辑」可收起。</li>' +
    '<li>左栏分组标题都能点着收起，顶部有「全部收起 / 全部展开」。</li></ol>';
  function buildHelpBtn() {
    var tb = doc.querySelector('.topbar'); if (!tb || $('nexHelpBtn')) return;
    var b = el('button', 'btn nex-help-btn', '?'); b.id = 'nexHelpBtn'; b.title = '怎么用 / 命令行说明（再点一次收起）'; b.setAttribute('aria-label', '使用说明'); b.setAttribute('aria-expanded', 'false');
    b.onclick = function (e) { e.stopPropagation(); toggleHelp(); };
    tb.appendChild(b);
    // 左栏的「帮助」按钮和原「怎么用」不再单独出现（按钮元素保留，引擎 / 测试照常可调）
    var hb = $('btnHelp'); if (hb) { hb.style.display = 'none'; hb.setAttribute('data-nex-merged', '1'); }
    var how = doc.querySelector('.side .howto'); if (how) how.style.display = 'none';
  }
  function toggleHelp(on) {
    var b = $('nexHelpBtn'); if (!b) return false;
    if (on == null) on = !helpEl;
    if (!on) { if (helpEl) { helpEl.remove(); helpEl = null; } b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); return false; }
    if (helpEl) return true;
    var p = el('div', 'nex-help'); p.id = 'nexHelp';
    p.innerHTML = '<div class="nh-h"><b>怎么用 / 命令行说明</b><span>再点 ? 收起</span></div><div class="nh-b">' + QUICK + grabHelp() + '</div>';
    p.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    doc.body.appendChild(p); helpEl = p;
    var r = b.getBoundingClientRect();
    p.style.top = Math.round(r.bottom + 6) + 'px';
    p.style.right = Math.max(6, Math.round(root.innerWidth - r.right)) + 'px';
    b.classList.add('on'); b.setAttribute('aria-expanded', 'true');
    return true;
  }

  function syncBar() {
    if (!barEl) return;
    var u = UI();
    var lk = barEl.querySelector('[data-k="link"]'); if (lk) lk.classList.toggle('on', !!u.linkMode);
    var vw = barEl.querySelector('[data-k="view"]'); if (vw) vw.textContent = u.view === 'icon' ? '面板' : '图标';
    var has = !!selDev();
    ['edit', 'del'].forEach(function (k) { var x = barEl.querySelector('[data-k="' + k + '"]'); if (x) x.classList.toggle('dim', !has); });
  }
  function toggleBar(on) {
    if (!barEl) return;
    if (on == null) on = barEl.classList.contains('collapsed');
    barEl.classList.toggle('collapsed', !on);
    ls('bar', on ? '1' : '0');
  }

  /* ======================= 1 + 3. 设备库与左栏分组可收缩 ======================= */
  function grpName(h) { return (h.getAttribute('data-name') || h.firstChild && h.firstChild.textContent || h.textContent || '').trim(); }
  function setupSide() {
    var side = doc.querySelector('.side'); if (!side) return false;
    // 设备库：h3 + #palette
    var h3 = side.querySelector('h3'), pal = $('palette');
    if (h3 && pal) {
      h3.classList.add('nex-colh'); h3.setAttribute('data-name', '设备库'); h3.setAttribute('role', 'button'); h3.title = '收起 / 展开设备库';
      h3.onclick = function () { collapseGroup('设备库'); };
    }
    // 左栏功能分组（side_ui 建的 .fn-grp > .fn-h）
    side.querySelectorAll('.fn-grp > .fn-h').forEach(function (h) {
      if (h.classList.contains('nex-colh')) return;
      h.classList.add('nex-colh'); h.setAttribute('data-name', grpName(h)); h.setAttribute('role', 'button'); h.title = '收起 / 展开';
      h.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button')) return; collapseGroup(h.getAttribute('data-name')); });
    });
    // 全部收起 / 展开
    if (!$('nexColAll')) {
      var fn = $('nexSideFn');
      var bar = el('div', 'nex-colall', '<button id="nexColAll" class="btn">全部收起</button><button id="nexExpAll" class="btn">全部展开</button>');
      if (fn) fn.insertBefore(bar, fn.firstChild); else side.insertBefore(bar, side.firstChild);
      $('nexColAll').onclick = function () { collapseAll(true); };
      $('nexExpAll').onclick = function () { collapseAll(false); };
    }
    if (!side.getAttribute('data-nex-edit')) { side.setAttribute('data-nex-edit', '1'); }
    applySaved();
    return true;
  }
  function groups() {
    var out = {};
    doc.querySelectorAll('.side .nex-colh').forEach(function (h) { out[h.getAttribute('data-name')] = h; });
    return out;
  }
  function targetOf(h) { return h.tagName === 'H3' ? $('palette') : h.parentNode; }
  function collapseGroup(name, on) {
    var h = groups()[name]; if (!h) return false;
    var t = targetOf(h); if (!t) return false;
    var cur = h.tagName === 'H3' ? t.classList.contains('nex-col') : t.classList.contains('nex-col');
    if (on == null) on = !cur;
    t.classList.toggle('nex-col', !!on);
    h.classList.toggle('collapsed', !!on);
    var st = {}; try { st = JSON.parse(ls('groups') || '{}') || {}; } catch (e) { st = {}; }
    if (on) st[name] = 1; else delete st[name];
    ls('groups', JSON.stringify(st));
    return true;
  }
  function collapseAll(on) { Object.keys(groups()).forEach(function (n) { collapseGroup(n, on); }); }
  function applySaved() { var st = {}; try { st = JSON.parse(ls('groups') || '{}') || {}; } catch (e) { st = {}; } Object.keys(st).forEach(function (n) { collapseGroup(n, true); }); }
  function state() {
    var g = {}; Object.keys(groups()).forEach(function (n) { var h = groups()[n]; g[n] = h.classList.contains('collapsed'); });
    return { bar: barEl ? !barEl.classList.contains('collapsed') : null, groups: g, menu: !!menuEl, help: !!helpEl };
  }

  /* ======================= 样式 ======================= */
  var css = el('style'); css.id = 'nexEditStyle';
  css.textContent = [
    '.nex-ctx{position:fixed;z-index:3000;min-width:178px;background:var(--bg2,#161b22);border:1px solid var(--line2,#30363d);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.45);padding:5px;display:flex;flex-direction:column}',
    '.nex-ctx .nc-h{font-size:11px;color:var(--tx3,#8b949e);padding:5px 9px 6px;border-bottom:1px solid var(--line,#21262d);margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px}',
    '.nex-ctx button{background:none;border:0;color:var(--tx,#e6edf3);text-align:left;padding:7px 10px;border-radius:6px;font-size:13px;cursor:pointer}',
    '.nex-ctx button:hover{background:var(--bg3,#21262d)}.nex-ctx button.danger{color:#ff9d97}',
    '.nex-ctx .nc-sep{height:1px;background:var(--line,#21262d);margin:4px 2px}',
    '.nex-ebar{position:absolute;left:12px;top:12px;z-index:25;display:flex;align-items:center;gap:6px;flex-wrap:wrap;max-width:calc(100% - 24px);padding:5px;border-radius:10px;background:var(--bg2,#161b22);border:1px solid var(--line,#30363d);box-shadow:0 4px 14px rgba(0,0,0,.25)}',
    '.nex-ebar button{background:var(--bg3,#21262d);color:var(--tx2,#c9d1d9);border:1px solid var(--line,#30363d);border-radius:7px;padding:5px 9px;font-size:12px;cursor:pointer;white-space:nowrap}',
    '.nex-ebar button:hover{border-color:var(--cy,#2f81f7)}.nex-ebar button.on{background:var(--cy,#2f81f7);color:#fff;border-color:var(--cy,#2f81f7)}',
    '.nex-ebar button.danger{color:#ff9d97}.nex-ebar button.dim{opacity:.55}',
    '.nex-ebar .eb-body{display:flex;gap:10px;flex-wrap:wrap}.nex-ebar .eb-grp{display:flex;gap:4px;flex-wrap:wrap}',
    '.nex-ebar .eb-file{padding-left:10px;border-left:1px solid var(--line,#30363d)}',
    '.nex-ebar .eb-tg{font-weight:600}.nex-ebar .eb-tg span{margin-left:4px}',
    '.nex-ebar.collapsed .eb-body{display:none}.nex-ebar.collapsed{padding:3px}',
    '.nex-ebar .eb-cfg{padding-left:10px;border-left:1px solid var(--line,#30363d)}.nex-ebar .eb-cfg:empty{display:none}',
    '.nex-ebar button.eb-moved.danger{color:#ff9d97}',
    '.topbar .nex-help-btn{margin-left:auto;flex:0 0 auto;width:30px;height:30px;padding:0;border-radius:50%;font-weight:700;font-size:15px;line-height:28px;text-align:center}',
    '.topbar .nex-help-btn.on{background:var(--cy,#2f81f7);color:#fff;border-color:var(--cy,#2f81f7)}',
    '.nex-help{position:fixed;z-index:2500;width:min(620px,calc(100vw - 12px));max-height:min(74vh,720px);overflow:auto;background:var(--bg2,#161b22);border:1px solid var(--line2,#30363d);border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.5);font-size:13px;line-height:1.6;color:var(--tx2,#c9d1d9)}',
    '.nex-help .nh-h{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--bg2,#161b22);border-bottom:1px solid var(--line,#21262d);z-index:1}',
    '.nex-help .nh-h b{color:var(--tx,#e6edf3);font-size:14px}.nex-help .nh-h span{font-size:11px;color:var(--tx3,#8b949e)}',
    '.nex-help .nh-b{padding:4px 16px 14px}.nex-help .nh-quick{margin:4px 0 8px;padding-left:20px}.nex-help .nh-quick li{margin:3px 0}',
    '.side .nex-colh{cursor:pointer;user-select:none;position:relative}',
    '.side .nex-colh::after{content:"▾";position:absolute;right:6px;top:50%;transform:translateY(-50%);font-size:10px;color:var(--tx3,#8b949e);transition:transform .15s}',
    '.side .nex-colh.collapsed::after{transform:translateY(-50%) rotate(-90deg)}',
    '.side h3.nex-colh{padding-right:18px}',
    '#palette.nex-col{display:none !important}',
    '.side .fn-grp.nex-col > :not(.fn-h){display:none !important}',
    '.nex-colall{display:flex;gap:6px}.nex-colall .btn{flex:1;padding:4px 6px;font-size:11.5px}',
    '.nex-dev h2{margin:0 0 12px;font-size:16px}.nex-dev .nd-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;margin-bottom:10px}',
    '.nex-dev label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--tx3,#8b949e)}',
    '.nex-dev input,.nex-dev textarea{background:var(--bg3,#0d1117);color:var(--tx,#e6edf3);border:1px solid var(--line,#30363d);border-radius:6px;padding:6px 8px;font:inherit;font-size:13px}',
    '.nex-dev .nd-ro{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--tx3,#8b949e)}.nex-dev .nd-ro b{color:var(--tx,#e6edf3);font-weight:500;font-size:13px}',
    '.nex-dev .nd-vif{font-size:12px;margin:0 0 8px;color:var(--tx2,#c9d1d9)}.nex-dev .nd-note{margin-bottom:10px}',
    '.nex-dev .nd-tbl{max-height:42vh;overflow:auto;border:1px solid var(--line,#30363d);border-radius:8px}',
    '.nex-dev table{width:100%;border-collapse:collapse;font-size:12px}.nex-dev th,.nex-dev td{padding:5px 7px;border-bottom:1px solid var(--line,#21262d);text-align:left;white-space:nowrap}',
    '.nex-dev th{position:sticky;top:0;background:var(--bg2,#161b22);color:var(--tx3,#8b949e);font-weight:500}.nex-dev td.c{text-align:center}',
    '.nex-dev td .pd{width:100%;min-width:110px;padding:3px 6px;font-size:12px}.nex-dev label input[type=checkbox]{margin:0}',
    '.nex-dev td label{flex-direction:row;align-items:center;gap:4px;color:var(--tx2,#c9d1d9)}',
    '.nex-dev .nd-btns{display:flex;gap:8px;margin-top:12px;align-items:center}',
    '@media (max-width:760px){.nex-ebar{top:8px;left:8px}.nex-ebar button{padding:7px 10px;font-size:13px}.nex-dev .nd-grid{grid-template-columns:1fr}}'
  ].join('\n');
  (doc.head || doc.documentElement).appendChild(css);

  /* ======================= 启动 ======================= */
  function tryBuild(n) {
    NE = root.NE;
    if (!NE || !NE.UI || !NE.UI.render) { if (n < 60) setTimeout(function () { tryBuild(n + 1); }, 50); return; }
    buildBar();
    buildHelpBtn();
    moveCfg();
    setupSide();
    // 左栏分组由 side_ui / topo_store 稍后才建：再补几次，新出现的分组也能收起
    if (n === 0) [300, 900, 2000].forEach(function (t) { setTimeout(function () { buildHelpBtn(); moveCfg(); setupSide(); }, t); });
    // 选中变化时刷新工具条的「编辑 / 删除」可用状态：包一层 render
    if (!NE.UI.__nexEditWrapped) {
      var r = NE.UI.render; NE.UI.render = function () { var x = r.apply(this, arguments); syncBar(); return x; }; NE.UI.__nexEditWrapped = true;
    }
  }
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeMenu(); if (helpEl) toggleHelp(false); } });
  doc.addEventListener('pointerup', function () { setTimeout(syncBar, 0); });
  function start() { setTimeout(function () { tryBuild(0); }, 60); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();

  root.NEX_EDIT = { menu: menu, closeMenu: closeMenu, openDevice: openDevice, save: save, saveAs: saveAs, toggleBar: toggleBar, collapseGroup: collapseGroup, collapseAll: collapseAll, state: state, toggleHelp: toggleHelp, moveCfg: moveCfg };
})(window);
