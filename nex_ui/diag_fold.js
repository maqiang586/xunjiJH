/* NEX_DIAGFOLD · 诊断工具收进右上角「?」旁（小哈 2026-12-28，追加 8 项第 5 项）· Copyright (c) 2026 MQ
 * 左栏「诊断工具」组（排错模式 / 配置体检 / 数据包动画）不再占左栏：组隐藏，在顶栏「?」按钮左边加「诊断 ▾」下拉，
 * 菜单项点一下 = 点原来的按钮（原按钮留在 DOM 里隐藏，状态、快捷键、测试照常可调）；开着的工具在菜单里打勾、按钮上显示圆点。
 * 只新增，不改主体与 NEX_DIAG / 诊断模块。 */
(function (root) {
  'use strict';
  var M = { version: '1.0.0', GROUP: '诊断工具' };
  var menu = null;
  function grp() { var hs = root.document.querySelectorAll('.side .nex-colh'); for (var i = 0; i < hs.length; i++) if (hs[i].getAttribute('data-name') === M.GROUP) return hs[i].parentNode; return null; }
  function tools() { var g = grp(); return g ? [].slice.call(g.querySelectorAll('button.tool, button[id^="nexTool-"]')) : []; }
  function name(b) { var x = b.querySelector('.tt b'); return (x ? x.textContent : b.textContent).trim(); }
  function sub(b) { var x = b.querySelector('.tt i'); return x ? x.textContent.trim() : ''; }
  function isOn(b) { return b.classList.contains('on') || b.classList.contains('nex-on') || b.getAttribute('aria-pressed') === 'true' || !!(b.querySelector('.st') && b.querySelector('.st').textContent.trim()); }
  M.items = function () { return tools().map(function (b) { return { id: b.id, name: name(b), sub: sub(b), on: isOn(b) }; }); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  M.close = function () { if (menu) { menu.remove(); menu = null; } var b = root.document.getElementById('nexDiagBtn'); if (b) b.setAttribute('aria-expanded', 'false'); };
  M.open = function () {
    var d = root.document, btn = d.getElementById('nexDiagBtn'); if (!btn) return false;
    M.close();
    menu = d.createElement('div'); menu.id = 'nexDiagMenu'; menu.className = 'nex-diag-menu'; menu.setAttribute('role', 'menu');
    menu.innerHTML = M.items().map(function (x) { return '<button role="menuitemcheckbox" aria-checked="' + x.on + '" data-id="' + esc(x.id) + '"><span class="ck">' + (x.on ? '✓' : '') + '</span><b>' + esc(x.name) + '</b><i>' + esc(x.sub) + '</i></button>'; }).join('');
    menu.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    menu.addEventListener('click', function (e) { var it = e.target.closest('[data-id]'); if (!it) return; var o = d.getElementById(it.getAttribute('data-id')); M.close(); if (o) o.click(); setTimeout(sync, 50); });
    d.body.appendChild(menu);
    // 14:28 小六验收 PR6「诊断下方展开」：菜单从「诊断 ▾」正下方展开——左边与按钮左边对齐、往下长，顶上小三角指着按钮；
    // 右边放不下才整体左移（贴视口右边 6 px），永远不往上弹。
    var r = btn.getBoundingClientRect(), w = menu.offsetWidth, left = Math.round(r.left);
    if (left + w > root.innerWidth - 6) left = Math.max(6, root.innerWidth - 6 - w);
    menu.style.top = Math.round(r.bottom + 6) + 'px'; menu.style.left = left + 'px'; menu.style.right = 'auto';
    menu.style.setProperty('--nex-caret', Math.max(10, Math.min(w - 18, Math.round(r.left + r.width / 2 - left - 6))) + 'px');
    menu.setAttribute('data-dir', 'down');
    btn.setAttribute('aria-expanded', 'true');
    return true;
  };
  function sync() { var b = root.document.getElementById('nexDiagBtn'); if (b) b.classList.toggle('has-on', M.items().some(function (x) { return x.on; })); }
  M.mount = function () {
    var d = root.document, help = d.getElementById('nexHelpBtn'), g = grp();
    if (!help || !g) return false;
    if (d.getElementById('nexDiagBtn')) return true;
    var b = d.createElement('button'); b.id = 'nexDiagBtn'; b.className = 'btn nex-diag-btn'; b.title = '诊断工具：排错模式 / 配置体检 / 数据包动画'; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '诊断 <span aria-hidden="true">▾</span>';
    b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    b.onclick = function (e) { e.stopPropagation(); if (menu) M.close(); else M.open(); };
    help.parentNode.insertBefore(b, help);
    g.style.display = 'none'; g.setAttribute('data-nex-folded', '1');
    var st = d.createElement('style'); st.id = 'nexDiagFoldStyle';
    st.textContent = '.topbar .nex-diag-btn{margin-left:auto;margin-right:-8px;height:30px;padding:0 10px;position:relative}.topbar button#nexDiagBtn+button#nexHelpBtn{margin-left:4px!important}' +
      '.nex-diag-btn.has-on::after{content:"";position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:var(--gr)}' +
      '.nex-diag-menu{position:fixed;z-index:9000;min-width:220px;background:var(--bg2);border:1px solid var(--line);border-radius:10px;box-shadow:var(--sh-2);padding:4px;transform-origin:top left;animation:nexDiagDown .14s ease-out}' +
      '.nex-diag-menu::before{content:"";position:absolute;top:-6px;left:var(--nex-caret,16px);width:10px;height:10px;background:var(--bg2);border-left:1px solid var(--line);border-top:1px solid var(--line);transform:rotate(45deg)}' +
      '@keyframes nexDiagDown{from{opacity:0;transform:translateY(-6px) scaleY(.96)}to{opacity:1;transform:none}}' +
      '.nex-diag-menu button{display:grid;grid-template-columns:18px 1fr;width:100%;text-align:left;background:none;border:0;color:var(--tx);padding:6px 8px;border-radius:6px;cursor:pointer}.nex-diag-menu button:hover{background:var(--bg3)}' +
      '.nex-diag-menu .ck{grid-row:span 2;color:var(--gr)}.nex-diag-menu i{font-style:normal;font-size:12px;color:var(--tx2)}';
    d.head.appendChild(st);
    d.addEventListener('pointerdown', function () { M.close(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') M.close(); });
    setInterval(sync, 1000); sync();
    return true;
  };
  function init() { var n = 0; (function t() { if (!M.mount() && n++ < 60) setTimeout(t, 100); })(); }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_DIAGFOLD = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
