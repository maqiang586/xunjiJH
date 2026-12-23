/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块五：拓扑管理（我的拓扑）
 * 把当前画布（设备、连线、配置、注释、视角）存成一份带名字的拓扑，存在本机浏览器里；
 * 可载入、改名、删除、导出成文件（.nettopo.json）、从文件导入。内置的「现网拓扑」也列在这里。
 */
(function (root) {
  var NE = root.NE, UI = NE && NE.UI;
  if (!UI) return;
  var KEY = 'nex-topos-v1';
  var doc = document;
  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function now() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function uid() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function list() { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { return []; } }
  function saveList(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { UI.toast && UI.toast('浏览器存储满了，先导出几个再删掉', 'bad'); return false; } }

  /** 当前画布的快照（和自动保存用同一份结构） */
  function snapshot() {
    UI.persist();
    return localStorage.getItem(UI.LS_KEY) || '';
  }
  function summary(data) {
    try { var o = JSON.parse(data); return { devices: (o.devices || []).length, cables: (o.cables || []).length }; } catch (e) { return { devices: 0, cables: 0 }; }
  }
  function uniqName(name, skipId) {
    var a = list(), n = name, k = 2;
    while (a.some(function (t) { return t.name === n && t.id !== skipId; })) n = name + '（' + (k++) + '）';
    return n;
  }

  function saveCurrent(name) {
    if (!NE.Net.devices.length) { UI.toast('画布是空的，先搭点东西再保存', 'bad'); return null; }
    var a = list(), data = snapshot(), s = summary(data);
    var t = { id: uid(), name: uniqName(name || '未命名拓扑'), time: now(), devices: s.devices, cables: s.cables, data: data };
    a.unshift(t);
    if (saveList(a)) { UI.current = t.id; return t; }
    return null;
  }
  function overwrite(id) {
    var a = list(), t = a.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    t.data = snapshot(); var s = summary(t.data); t.devices = s.devices; t.cables = s.cables; t.time = now();
    saveList(a);
  }
  function load(id) {
    var t = list().filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    UI.clearAll();
    localStorage.setItem(UI.LS_KEY, t.data);
    if (!UI.restore()) { UI.toast('这份拓扑读不出来', 'bad'); return; }
    NE.recomputeOspf && NE.recomputeOspf(); NE.recomputeRip && NE.recomputeRip(); NE.recomputeStp && NE.recomputeStp();
    UI.persist(); UI.render();
    setTimeout(function () { UI.fitView && UI.fitView(); }, 60);
    UI.current = t.id;
    UI.toast('已载入：' + t.name, 'good');
  }
  function rename(id, name) {
    var a = list(), t = a.filter(function (x) { return x.id === id; })[0];
    if (!t || !name) return; t.name = uniqName(name, id); saveList(a);
  }
  function remove(id) { saveList(list().filter(function (x) { return x.id !== id; })); }

  function download(name, text) {
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    doc.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function fileName(n) { return String(n).replace(/[\\/:*?"<>|]/g, '_') + '.nettopo.json'; }
  function pack(items) {
    return JSON.stringify({ format: 'nex-topo', version: 1, exported: now(), topologies: items.map(function (t) { return { name: t.name, time: t.time, data: JSON.parse(t.data) }; }) }, null, 1);
  }
  function exportOne(id) { var t = list().filter(function (x) { return x.id === id; })[0]; if (t) download(fileName(t.name), pack([t])); }
  function exportAll() { var a = list(); if (!a.length) { UI.toast('还没有保存的拓扑', 'bad'); return; } download('我的拓扑（' + a.length + ' 个）.nettopo.json', pack(a)); }
  function exportCurrent(name) {
    if (!NE.Net.devices.length) { UI.toast('画布是空的', 'bad'); return; }
    var d = snapshot(); download(fileName(name || '当前拓扑'), pack([{ name: name || '当前拓扑', time: now(), data: d }]));
  }

  /** 导入：拓扑文件加进列表；设备配置文本（华为/思科/H3C）直接导到画布上 */
  function importText(text, fname) {
    var obj = null;
    try { obj = JSON.parse(text); } catch (e) { obj = null; }
    if (obj && (obj.format === 'nex-topo' || obj.topologies || obj.devices)) {
      var items = obj.topologies || [{ name: (fname || '导入的拓扑').replace(/\.nettopo\.json$|\.json$/i, ''), data: obj }];
      var a = list(), added = [];
      items.forEach(function (it) {
        var data = typeof it.data === 'string' ? it.data : JSON.stringify(it.data);
        var s = summary(data);
        if (!s.devices) return;
        var t = { id: uid(), name: uniqName(it.name || '导入的拓扑'), time: it.time || now(), devices: s.devices, cables: s.cables, data: data };
        a.unshift(t); added.push(t);
      });
      saveList(a);
      if (added.length === 1) load(added[0].id);
      UI.toast(added.length ? '已导入 ' + added.length + ' 个拓扑' + (added.length === 1 ? '并载入' : '') : '文件里没有可用的拓扑', added.length ? 'good' : 'bad');
      return added.length ? 'list' : null;
    }
    UI.closeModal();
    UI.importConfigText(text, fname);
    return 'config';
  }
  function pickFile() {
    var inp = doc.createElement('input'); inp.type = 'file'; inp.accept = '.json,.txt,.cfg,.log,.conf,text/plain,application/json';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { if (importText(String(r.result || ''), f.name) === 'list') open(); };
      r.readAsText(f, 'utf-8');
    };
    inp.click();
  }

  /* ======================= 界面 ======================= */
  function open() {
    var a = list();
    var builtins = (NE.LABS || []).filter(function (l) { return l.group === 'site'; });
    var rows = a.map(function (t) {
      return '<div class="tps-row" data-id="' + t.id + '">' +
        '<div class="tps-main"><input class="tps-name" value="' + esc(t.name) + '" title="点这里改名，回车保存">' +
        '<span class="tps-meta">' + t.devices + ' 台设备 · ' + t.cables + ' 根线 · ' + esc(t.time) + (UI.current === t.id ? ' · <b>当前</b>' : '') + '</span></div>' +
        '<div class="tps-ops"><button class="btn primary" data-op="load">载入</button><button class="btn" data-op="over" title="用当前画布覆盖这份">覆盖保存</button>' +
        '<button class="btn" data-op="exp">导出</button><button class="btn ghost" data-op="del">删除</button></div></div>';
    }).join('') || '<div class="tps-empty">还没有保存的拓扑。搭好以后在上面起个名字点「保存」。</div>';
    var bi = builtins.map(function (l) {
      return '<div class="tps-row"><div class="tps-main"><span class="tps-bname">' + esc(l.name) + '</span><span class="tps-meta">内置 · ' + esc(l.desc || '') + '</span></div>' +
        '<div class="tps-ops"><button class="btn primary" data-lab="' + l.id + '">载入</button></div></div>';
    }).join('');
    var html = '<div class="mh">' + (UI.LOGO_TAG || '') + '<h2>拓扑管理</h2><button class="btn" id="tpsClose">关闭</button></div>' +
      '<div class="mb">' +
      '<div class="tps-save"><input id="tpsNew" placeholder="给当前画布起个名字，例如：东莞FJ-改造方案"><button class="btn primary" id="tpsSave">保存当前拓扑</button></div>' +
      '<div class="tps-bar"><button class="btn" id="tpsImport">从文件导入</button><button class="btn" id="tpsExpCur">导出当前画布</button><button class="btn" id="tpsExpAll">全部导出</button></div>' +
      '<p class="hint">保存在本机浏览器里；换电脑或清浏览器数据前先「全部导出」。导入支持本模拟器导出的拓扑文件（.nettopo.json），也支持华为 / 思科 / H3C 的配置文本。</p>' +
      '<h4 class="sec">我的拓扑（' + a.length + '）</h4><div class="tps-list">' + rows + '</div>' +
      (bi ? '<h4 class="sec">内置现网拓扑</h4><div class="tps-list">' + bi + '</div>' : '') +
      '</div>';
    UI.openModal(html);
    var M = $('modal');
    $('tpsClose').onclick = UI.closeModal;
    $('tpsSave').onclick = function () { var t = saveCurrent($('tpsNew').value.trim()); if (t) { UI.toast('已保存：' + t.name, 'good'); open(); } };
    $('tpsNew').onkeydown = function (e) { if (e.key === 'Enter') $('tpsSave').click(); };
    $('tpsImport').onclick = pickFile;
    $('tpsExpCur').onclick = function () { exportCurrent($('tpsNew').value.trim()); };
    $('tpsExpAll').onclick = exportAll;
    M.querySelectorAll('.tps-row[data-id]').forEach(function (row) {
      var id = row.getAttribute('data-id'), nm = row.querySelector('.tps-name');
      nm.onkeydown = function (e) { if (e.key === 'Enter') nm.blur(); };
      nm.onchange = function () { if (nm.value.trim()) { rename(id, nm.value.trim()); UI.toast('已改名', 'good'); } };
      row.querySelectorAll('button[data-op]').forEach(function (b) {
        b.onclick = function () {
          var op = b.getAttribute('data-op');
          if (op === 'load') {
            var go = function () { UI.closeModal(); load(id); };
            if (NE.Net.devices.length && root.NEX_ASK) root.NEX_ASK('载入会替换当前画布。当前画布没保存的话会丢，确定载入吗？', '载入', go); else go();
          } else if (op === 'over') {
            root.NEX_ASK ? root.NEX_ASK('用当前画布覆盖「' + nm.value + '」？', '覆盖', function () { overwrite(id); UI.toast('已覆盖保存', 'good'); open(); }) : (overwrite(id), open());
          } else if (op === 'exp') exportOne(id);
          else if (op === 'del') {
            root.NEX_ASK ? root.NEX_ASK('删除拓扑「' + nm.value + '」？删了找不回（导出过的文件还在）。', '删除', function () { remove(id); open(); }) : (remove(id), open());
          }
        };
      });
    });
    M.querySelectorAll('button[data-lab]').forEach(function (b) {
      b.onclick = function () { var go = function () { UI.closeModal(); UI.loadLab(b.getAttribute('data-lab')); }; if (NE.Net.devices.length && root.NEX_ASK) root.NEX_ASK('载入会替换当前画布，确定吗？', '载入', go); else go(); };
    });
  }

  function addButton() {
    var bar = doc.querySelector('.tb-actions');
    if (bar && !$('nexTopo')) {
      var b = doc.createElement('button'); b.className = 'btn'; b.id = 'nexTopo'; b.textContent = '拓扑'; b.title = '保存 / 载入 / 命名 / 导入导出拓扑';
      b.onclick = open;
      var imp = $('btnImport');
      if (imp && imp.parentNode === bar) bar.insertBefore(b, imp); else bar.insertBefore(b, bar.children[1] || null);
    }
    var menu = $('moreMenu');
    if (menu && !$('nexTopoMenu')) {
      var m = doc.createElement('button'); m.id = 'nexTopoMenu'; m.innerHTML = '<span></span>'; m.lastChild.textContent = '拓扑管理（保存 / 载入 / 导入导出）';
      m.onclick = function () { menu.classList.remove('on'); open(); };
      menu.insertBefore(m, menu.firstChild);
    }
  }
  var css = doc.createElement('style');
  css.textContent = [
    '.tps-save{display:flex;gap:8px;margin-bottom:8px}.tps-save input{flex:1;min-width:0;height:34px;border-radius:8px;border:1px solid var(--line);background:var(--bg3,rgba(255,255,255,.04));color:inherit;padding:0 10px;font-size:14px}',
    '.tps-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px}',
    '.tps-list{display:flex;flex-direction:column;gap:8px}',
    '.tps-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:rgba(255,255,255,.025)}',
    '.tps-main{flex:1 1 240px;min-width:0;display:flex;flex-direction:column;gap:3px}',
    '.tps-name{background:transparent;border:1px solid transparent;border-radius:6px;color:inherit;font-size:14px;font-weight:600;padding:3px 6px;margin-left:-6px}.tps-name:hover,.tps-name:focus{border-color:var(--line);outline:none}',
    '.tps-bname{font-size:14px;font-weight:600}.tps-meta{font-size:12px;opacity:.7}',
    '.tps-ops{display:flex;gap:6px;flex-wrap:wrap}.tps-ops .btn{padding:4px 10px;font-size:12px}',
    '.tps-empty{opacity:.7;font-size:13px;padding:8px 2px}',
    '#cards .card[data-vendor="h3c"]:not(.compact) .head::after{content:"H3C";color:#ff3b3f;letter-spacing:2px}'
  ].join('\n');
  (doc.head || doc.documentElement).appendChild(css);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { setTimeout(addButton, 0); }); else addButton();

  root.NEX_TOPO = { open: open, saveCurrent: saveCurrent, load: load, rename: rename, remove: remove, list: list, importText: importText, exportAll: exportAll, pack: pack, overwrite: overwrite };
})(window);
