/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 界面扩展（NEX_UI）—— 只管按钮和弹窗
 * ------------------------------------------------------------
 * 以后换界面，只替换这个模块；命令库、方案库、引擎扩展都不用动。
 * 依赖：NE.UI（原界面导出的接口）、NEX（引擎扩展）、CMDLIB（命令库）、LABLIB（方案库）
 */
(function (root) {
  var NE = root.NE || {};
  var UI = NE.UI || {};
  var NEX = root.NEX;
  var $ = function (id) { return document.getElementById(id); };

  /* 页面内确认框：浏览器自带 confirm() 在内嵌预览（sandbox iframe）里会被直接拦掉，点删除没反应 */
  root.NEX_ASK = function (msg, okText, onOk) {
    var old = document.getElementById('nexAsk'); if (old) old.remove();
    var w = document.createElement('div'); w.id = 'nexAsk';
    w.innerHTML = '<div class="nex-ask-box"><p></p><div class="nex-ask-btns"><button class="btn" data-k="no">取消</button><button class="btn danger" data-k="ok"></button></div></div>';
    w.querySelector('p').textContent = msg; w.querySelector('[data-k=ok]').textContent = okText || '确定';
    function close() { w.remove(); document.removeEventListener('keydown', key, true); }
    function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); onOk(); } }
    w.addEventListener('pointerdown', function (e) { if (e.target === w) close(); });
    w.querySelector('[data-k=no]').onclick = close;
    w.querySelector('[data-k=ok]').onclick = function () { close(); onOk(); };
    document.addEventListener('keydown', key, true);
    document.body.appendChild(w);
    w.querySelector('[data-k=ok]').focus();
  };

  (function () { var st = document.createElement('style'); st.id = 'nexRealStyle'; st.textContent = '\n/* ===== 真机面板样式：只改外观，不改尺寸（连线坐标按尺寸算，尺寸动了线会歪） ===== */\n#cards .card:not(.compact){\n  border-radius:3px;border:1px solid #0d1014;\n  background:\n    linear-gradient(180deg,rgba(255,255,255,.10) 0,rgba(255,255,255,0) 2px),\n    repeating-linear-gradient(90deg,rgba(255,255,255,.018) 0 1px,transparent 1px 3px),\n    linear-gradient(180deg,#454c56 0,#353b43 var(--head-h),#2b3037 100%);\n  box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 -1px 0 rgba(0,0,0,.5),0 6px 18px rgba(0,0,0,.55);\n}\n#cards .card:not(.compact).sel{border-color:#2f81f7;box-shadow:0 0 0 2px rgba(47,129,247,.55),0 6px 18px rgba(0,0,0,.55)}\n/* 机架挂耳（左右两片，带螺丝孔） */\n#cards .card:not(.compact)::before{\n  -webkit-mask-image:none;mask-image:none;z-index:-1;\n  left:-10px;right:-10px;top:3px;bottom:3px;border-radius:2px;\n  background:\n    radial-gradient(circle at 5px 9px,#0b0d10 0 2px,#7d858f 2.5px 3px,transparent 3.5px) left top/10px 100% no-repeat,\n    radial-gradient(circle at 5px calc(100% - 9px),#0b0d10 0 2px,#7d858f 2.5px 3px,transparent 3.5px) left top/10px 100% no-repeat,\n    radial-gradient(circle at 5px 9px,#0b0d10 0 2px,#7d858f 2.5px 3px,transparent 3.5px) right top/10px 100% no-repeat,\n    radial-gradient(circle at 5px calc(100% - 9px),#0b0d10 0 2px,#7d858f 2.5px 3px,transparent 3.5px) right top/10px 100% no-repeat,\n    linear-gradient(90deg,#5d646e 0,#4a5059 10px,transparent 10px,transparent calc(100% - 10px),#4a5059 calc(100% - 10px),#5d646e 100%);\n}\n#cards .card:not(.compact) .head{position:relative;box-shadow:inset 0 -1px 0 rgba(0,0,0,.55),0 1px 0 rgba(255,255,255,.06)}\n#cards .card:not(.compact) .head .nm{color:#f1f4f8;text-shadow:0 1px 0 rgba(0,0,0,.6)}\n#cards .card:not(.compact) .head .md{color:#b8c0ca}\n#cards .card:not(.compact) .head .tag{background:#1f242b;border-color:#14181d;color:#c9d1db;border-radius:3px}\n/* 厂商标 + 系统灯 */\n#cards .card:not(.compact) .head::after{\n  position:absolute;right:11px;bottom:4px;font:800 10px/1 Arial,Helvetica,sans-serif;letter-spacing:1.5px;pointer-events:none;\n}\n#cards .card[data-vendor="huawei"]:not(.compact) .head::after{content:\'HUAWEI\';color:#ff4b4f;text-shadow:0 0 1px rgba(0,0,0,.6)}\n#cards .card[data-vendor="cisco"]:not(.compact) .head::after{content:\'CISCO\';color:#3fc1f2;letter-spacing:2px}\n#cards .card:not(.compact) .head::before{\n  content:\'\';position:absolute;right:68px;bottom:6px;width:5px;height:5px;border-radius:50%;\n  background:#3fb950;box-shadow:0 0 5px #3fb950;pointer-events:none;\n}\n#cards .card[data-vendor="cisco"]:not(.compact) .head::before{right:60px}\n/* 端口区：黑色面板凹进去 */\n#cards .card:not(.compact) .ports{\n  background:linear-gradient(180deg,#16191d,#1c2025);border-radius:0 0 2px 2px;\n  box-shadow:inset 0 2px 5px rgba(0,0,0,.7),inset 0 -1px 0 rgba(255,255,255,.05);\n}\n/* RJ45 电口：黑色插孔 + 底部卡扣缺口 + 右上角状态灯 */\n#cards .port{\n  background:#07090b;border:1px solid #8a929c;border-radius:1px;\n  box-shadow:inset 0 0 0 1px #000,inset 0 2px 2px rgba(255,255,255,.06);\n}\n#cards .port::before{\n  content:\'\';position:absolute;left:30%;right:30%;bottom:-1px;height:32%;\n  background:#8a929c;border-radius:1px 1px 0 0;pointer-events:none;\n}\n#cards .port::after{\n  content:\'\';position:absolute;top:1px;right:1px;width:3px;height:3px;border-radius:50%;\n  background:#2a2f35;pointer-events:none;\n}\n#cards .port.up{background:#07090b;border-color:#3fb950;box-shadow:inset 0 0 0 1px #000,0 0 5px rgba(63,185,80,.45)}\n#cards .port.up::before{background:#3fb950}\n#cards .port.up::after{background:#56e06d;box-shadow:0 0 4px #56e06d}\n#cards .port.trunk{background:#07090b;border-color:#a371f7}\n#cards .port.trunk::before{background:#a371f7}\n#cards .port.trunk::after{background:#f5b041;box-shadow:0 0 4px #f5b041}\n#cards .port.shut{background:#1a0b0b;border-color:#d0484b}\n#cards .port.shut::before{background:#d0484b}\n#cards .port.shut::after{background:#5a1d1d}\n/* SFP 光口：银色笼子 + 两个黑色光纤孔 */\n#cards .port.sfp{\n  border-radius:1px;border-color:#c3cad2;\n  background:linear-gradient(180deg,#c9d0d8,#8f98a3);\n  box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(0,0,0,.3);\n}\n#cards .port.sfp::before{\n  left:22%;right:22%;top:30%;bottom:30%;height:auto;border-radius:1px;\n  background:linear-gradient(90deg,#111 0 40%,transparent 40% 60%,#111 60% 100%);\n}\n#cards .port.sfp.up{border-color:#3fb950;box-shadow:0 0 5px rgba(63,185,80,.55)}\n#cards .port.sfp.trunk{border-color:#a371f7}\n#cards .port.sfp.shut{border-color:#d0484b}\n/* 光电复用口：电口外形，金色边 */\n#cards .port.combo{border-radius:1px;border-color:#c9a44a}\n#cards .port.combo::before{background:#c9a44a}\n#cards .port.combo.up{border-color:#3fb950}\n/* 交互态保持醒目 */\n#cards .port:hover{background:linear-gradient(180deg,#4a95f8,#2f6fd0);border-color:#9ccaff}\n#cards .port.pend{background:linear-gradient(180deg,#f0c674,#d29922);border-color:#f6d98f}\n#cards .port:hover::before,#cards .port.pend::before{background:rgba(255,255,255,.5)}\n/* PC / 服务器：浅灰机箱 */\n#cards .card.compact[data-type="pc"],#cards .card.compact[data-type="server"]{\n  background:linear-gradient(180deg,#59616c,#3d434b);border-color:#1a1e23;border-radius:5px;\n  box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 5px 14px rgba(0,0,0,.5);\n}\n#cards .card.compact .head .nm{color:#f6f8fa}\n#cards .card.compact .head .tag{background:#2b3037;border-color:#1a1e23;color:#d3d9e0}\n#cards .card.compact .ports{background:rgba(0,0,0,.35)}\n'; (document.head || document.documentElement).appendChild(st); })();
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var css = document.createElement('style');
  css.textContent = [
    '.nex-note{color:var(--tx3);font-style:normal}',
    '.nex-cfg{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.65;white-space:pre-wrap;word-break:break-all}',
    '.nex-cfg .l{display:block}.nex-cfg .n{display:block;color:var(--tx3);padding-left:1.2em;font-size:12px}',
    '.nex-tbl{width:100%;border-collapse:collapse;font-size:12.5px}.nex-tbl td,.nex-tbl th{border-bottom:1px solid var(--ln, rgba(128,128,128,.25));padding:6px 4px;text-align:left;vertical-align:top}',
    '.nex-tbl code{font-size:12px}.nex-tbl tr.r{cursor:pointer}.nex-tbl tr.r:active{background:rgba(120,160,255,.15)}',
    '.nex-tbl th{position:sticky;top:0;background:var(--bg2, #1b2230)}',
    '.nex-grp td{font-weight:700;color:#79b8ff;padding-top:12px}',
    '.labcard[data-lv="思科"]::before{background:#1ba0d7}',
    '#nexAsk{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px}',
    '.nex-ask-box{background:var(--bg2,#1b2230);color:var(--tx,#e6edf7);border:1px solid var(--ln,#2c3648);border-radius:14px;padding:22px 22px 16px;max-width:360px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.4)}',
    '.nex-ask-box p{margin:0 0 18px;font-size:15px;line-height:1.6}',
    '.nex-ask-btns{display:flex;gap:10px;justify-content:flex-end}',
    '.btn.nex-on{background:#1f7a33;color:#fff;border-color:#1f7a33}',
    '.nex-search{width:100%;box-sizing:border-box;padding:8px 10px;margin:0 0 8px;border-radius:8px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font-size:14px}'
  ].join('\n');
  document.head.appendChild(css);

  function notesBtnText() { return NEX && NEX.notesOn ? '备注:开' : '备注:关'; }
  function toggleNotes() {
    NEX.notesOn = !NEX.notesOn;
    try { localStorage.setItem('nex-notes', NEX.notesOn ? 'on' : 'off'); } catch (e) {}
    var b = $('nexNotes'); if (b) { b.textContent = notesBtnText(); b.classList.toggle('nex-on', NEX.notesOn); }
    var m = $('nexNotesMenu'); if (m) m.lastChild.textContent = notesBtnText();
    UI.toast && UI.toast(NEX.notesOn ? '命令备注已打开：每条命令执行后显示中文说明' : '命令备注已关闭');
  }

  function showAnnotatedConfig() {
    var d = UI.activeDev && UI.activeDev();
    if (!d) { UI.toast && UI.toast('先双击一台设备，打开它的命令行'); return; }
    if (d.type === 'pc' || d.type === 'server') { UI.toast && UI.toast('电脑/服务器没有配置文件，请打开交换机、路由器或防火墙再看'); return; }
    var rows = NEX.annotateConfig(d);
    var real = rows.filter(function (r) { return r.t.trim() && !/^\s*[#!:]/.test(r.t) && !/^(sysname|hostname|return|end|version|Building|Current configuration|service timestamps|boot-|no aaa|ASA Version|names|interface \S+$)/.test(r.t.trim()); }).length;
    var body = rows.map(function (r) {
      return '<span class="l">' + esc(r.t) + '</span>' + (r.n ? '<span class="n"># ' + esc(r.n) + '</span>' : '');
    }).join('');
    // 敲过的命令 + 备注
    var isC = root.NEX_CISCO && root.NEX_CISCO.isCisco(d);
    var hist = (d.logs || []).filter(function (l) { return l.c === 'cmd'; }).map(function (l) { var m = String(l.t).match(/^\S+\s+(.+)$/); return m ? m[1].trim() : ''; })
      .filter(function (t) { return t && !/\?$/.test(t); }).slice(-40);
    var hbody = hist.map(function (t) {
      var n = isC ? root.NEX_CISCO.noteFor(d, t) : NEX.noteFor(t);
      return '<span class="l">' + esc(t) + '</span>' + (n ? '<span class="n"># ' + esc(n) + '</span>' : '');
    }).join('');
    var tip = real < 2 ? '<p class="hint" style="color:#e3a008">这台设备还基本没配置（只有设备名等默认内容），所以下面很短。配几条命令后再打开，就会逐行显示配置和备注；也可以在实验说明里点「一键载入成品配置」看完整的。</p>' : '';
    UI.openModal('<div class="mh">' + (UI.LOGO_TAG || '') + '<h2>' + esc(d.hostname) + ' 配置 + 备注</h2><button class="btn" id="nexClose">关闭</button></div>' +
      '<div class="mb">' + tip + '<h4 class="sec">当前配置（灰色是备注）</h4><div class="nex-cfg">' + body + '</div>' +
      (hbody ? '<h4 class="sec">在这台设备上敲过的命令</h4><div class="nex-cfg">' + hbody + '</div>' : '') + '</div>');
    $('nexClose').onclick = UI.closeModal;
  }

  /* 速查表：从命令库生成（华为 / 思科 / 备注），点一行填进输入框 */
  function showCheatSheet() {
    var LIB = root.CMDLIB || { cmds: [], cats: {} };
    var byEq = {}, order = [];
    LIB.cmds.forEach(function (c) {
      if (!c.e) return;
      if (!byEq[c.e]) { byEq[c.e] = { c: c.c, huawei: null, cisco: null, n: c.n }; order.push(c.e); }
      if (!byEq[c.e][c.b]) byEq[c.e][c.b] = c.x || c.p;
    });
    var cats = LIB.cats || {};
    var html = '';
    Object.keys(cats).forEach(function (cat) {
      var rows = order.filter(function (e) { return byEq[e].c === cat; });
      if (!rows.length) return;
      html += '<tr class="nex-grp"><td colspan="3">' + esc(cats[cat]) + '</td></tr>';
      rows.forEach(function (e) {
        var r = byEq[e];
        html += '<tr class="r" data-cmd="' + esc(r.huawei || '') + '" data-k="' + esc((r.huawei || '') + ' ' + (r.cisco || '') + ' ' + r.n).toLowerCase() + '"><td><code>' + esc(r.huawei || '—') +
          '</code></td><td><code>' + esc(r.cisco || '—') + '</code></td><td>' + esc(r.n) + '</td></tr>';
      });
    });
    UI.openModal('<div class="mh">' + (UI.LOGO_TAG || '') + '<h2>命令速查（华为 / 思科）</h2><button class="btn" id="nexClose">关闭</button></div>' +
      '<div class="mb"><input class="nex-search" id="nexQ" placeholder="搜命令或中文，如 trunk、保存" />' +
      '<table class="nex-tbl"><thead><tr><th>华为</th><th>思科</th><th>备注</th></tr></thead><tbody id="nexRows">' + html + '</tbody></table>' +
      '<p class="hint">点一行，华为命令会填进命令行输入框。口诀：华为 display / undo / save，思科 show / no / write；华三近似华为，锐捷近似思科。</p></div>');
    $('nexClose').onclick = UI.closeModal;
    $('nexQ').oninput = function () {
      var q = this.value.trim().toLowerCase();
      Array.prototype.forEach.call(document.querySelectorAll('#nexRows tr.r'), function (tr) { tr.style.display = !q || tr.dataset.k.indexOf(q) >= 0 ? '' : 'none'; });
    };
    Array.prototype.forEach.call(document.querySelectorAll('#nexRows tr.r'), function (tr) {
      tr.onclick = function () {
        var input = $('cmd'); if (!input || !tr.dataset.cmd) return;
        input.value = tr.dataset.cmd; UI.closeModal();
        if (UI.setTermOpen) UI.setTermOpen(true);
        input.focus();
      };
    });
  }

  function applyLabAnswer(lab) {
    var r = NEX.applyAnswer(lab.id);
    UI.closeModal && UI.closeModal();
    if (UI.persist) UI.persist();
    if (UI.render) UI.render();
    var first = r.hosts && (NE.Net.devices || []).find(function (d) { return d.hostname === r.hosts[0]; });
    if (first && UI.openConsole) UI.openConsole(first);
    if (r.ok) UI.toast && UI.toast('成品配置已载入：' + (r.hosts || []).join('、') + '。可以 ping / display 验证了');
    else UI.openModal('<div class="mh"><h2>部分命令没执行成功</h2><button class="btn" id="nexClose">关闭</button></div><div class="mb"><pre class="nex-cfg">' + esc(r.msg) + '</pre></div>'),
      $('nexClose').onclick = UI.closeModal;
  }

  root.NEX_UI = {
    onLabBrief: function (lab) {
      if (!NEX || !NEX.hasAnswer(lab.id)) return;
      var start = $('mStart'); if (!start) return;
      var b = document.createElement('button');
      b.className = 'btn'; b.id = 'nexAnswer';
      b.textContent = lab.group === 'fault' ? '一键修复（看答案）' : '一键载入成品配置';
      b.style.marginRight = '6px';
      start.parentNode.insertBefore(b, start);
      b.onclick = function () { applyLabAnswer(lab); };
    }
  };

  function addButtons() {
    var bar = document.querySelector('.tb-actions');
    var help = $('btnHelp');
    if (bar && !$('nexNotes')) {
      var nb = document.createElement('button');
      nb.className = 'btn' + (NEX.notesOn ? ' nex-on' : ''); nb.id = 'nexNotes'; nb.textContent = notesBtnText();
      nb.title = '每条命令执行后显示中文备注';
      nb.onclick = toggleNotes;
      bar.insertBefore(nb, bar.firstChild.nextSibling ? bar.children[1] : null);
      var cb = document.createElement('button'); cb.className = 'btn ghost only-wide'; cb.textContent = '配置+备注'; cb.onclick = showAnnotatedConfig;
      var qb = document.createElement('button'); qb.className = 'btn ghost only-wide'; qb.textContent = '速查'; qb.onclick = showCheatSheet;
      if (help) { bar.insertBefore(qb, help); bar.insertBefore(cb, help); } else { bar.appendChild(cb); bar.appendChild(qb); }
    }
    var menu = $('moreMenu');
    if (menu && !$('nexCfgMenu')) {
      function item(id, label, fn) {
        var b = document.createElement('button'); b.id = id; b.innerHTML = '<span></span>'; b.lastChild.textContent = label;
        b.onclick = function () { menu.classList.remove('on'); fn(); };
        return b;
      }
      var first = menu.firstChild;
      menu.insertBefore(item('nexCfgMenu', '配置+备注', showAnnotatedConfig), first);
      menu.insertBefore(item('nexCheatMenu', '命令速查（华为/思科）', showCheatSheet), first);
      menu.insertBefore(document.createElement('hr'), first);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(addButtons, 0); });
  else addButtons();
  root.NEX_UI.showCheatSheet = showCheatSheet;
  root.NEX_UI.showAnnotatedConfig = showAnnotatedConfig;

})(window);
