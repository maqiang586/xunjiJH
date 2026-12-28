/* NEX_COLOR · 设置：界面颜色 + 命令行字体（小哈 2026-12-28，追加 8 项第 1 项；12:51 追加「问号旁加设置、与诊断并排，CLI 字体色 / 背景色 / 大小 / 字体」并入本项）· Copyright (c) 2026 MQ
 * 独立模块：不改 style.css / 引擎 / 主体 UI。
 * 入口：顶栏「?」左边加「设置」按钮（装了第 5 项时与「诊断 ▾」并排，顺序 诊断 · 设置 · ?），点开面板两页：
 *   界面颜色：在 <html> 上按当前主题（深色 / 浅色）写 CSS 变量覆盖值（预设 + 逐项取色 + 对比度检查 + 恢复默认），存 nex-colors-v1；
 *   命令行：CLI 文字色、背景色、字号（10–24 px）、字体，存 nex-cli-v1，用一段样式只作用于下方命令行面板，两套主题共用。
 * 纯函数（parse / contrast / check / merge）可在 Node 下单测。 */
(function (root) {
  'use strict';
  var KEY = 'nex-colors-v1';
  /* 可调的变量：只取颜色类，不动几何 / 阴影 */
  var VARS = [
    { v: '--bg', label: '画布背景' }, { v: '--bg2', label: '面板背景' }, { v: '--bg3', label: '卡片 / 输入框背景' }, { v: '--line', label: '边框线' },
    { v: '--tx', label: '主要文字' }, { v: '--tx2', label: '次要文字' }, { v: '--tx3', label: '提示文字' },
    { v: '--cy', label: '强调色（按钮 / 选中）' }, { v: '--gr', label: '正常 / 连通' }, { v: '--or', label: '警告' }, { v: '--rd', label: '错误 / 断开' }
  ];
  /* style.css 里的缺省值（Node 单测用；浏览器里以页面实际生效值 LIVE 为准）（深色 :root、浅色 html[data-theme=light]），用于对比度检查与「恢复默认」 */
  var DEFAULTS = {
    dark: { '--bg': '#0d1117', '--bg2': '#161b22', '--bg3': '#1c2128', '--line': '#30363d', '--tx': '#e6edf3', '--tx2': '#8b949e', '--tx3': '#6e7681', '--cy': '#2f81f7', '--gr': '#3fb950', '--or': '#d29922', '--rd': '#f85149' },
    light: { '--bg': '#eef1f5', '--bg2': '#ffffff', '--bg3': '#f4f7fa', '--line': '#d5dce5', '--tx': '#17212b', '--tx2': '#4c5a6a', '--tx3': '#788495', '--cy': '#2f81f7', '--gr': '#3fb950', '--or': '#d29922', '--rd': '#f85149' }
  };
  var PRESETS = {
    '默认': { dark: {}, light: {} },
    '高对比': { dark: { '--bg': '#000000', '--bg2': '#0b0b0b', '--bg3': '#141414', '--line': '#5a5a5a', '--tx': '#ffffff', '--tx2': '#d0d0d0', '--tx3': '#a8a8a8', '--cy': '#4c9aff' },
      light: { '--bg': '#ffffff', '--bg2': '#ffffff', '--bg3': '#f2f2f2', '--line': '#8a8a8a', '--tx': '#000000', '--tx2': '#2b2b2b', '--tx3': '#4a4a4a', '--cy': '#0b5ed7', '--gr': '#1a7f37', '--or': '#9a6700', '--rd': '#c62828' } },
    '护眼': { dark: { '--bg': '#1b2421', '--bg2': '#222d29', '--bg3': '#2a3632', '--line': '#3d4b46', '--tx': '#e4efe9', '--tx2': '#a9bcb3' },
      light: { '--bg': '#e9f1e7', '--bg2': '#f5faf3', '--bg3': '#eef5ec', '--line': '#c9d6c5', '--tx': '#1f2a22', '--tx2': '#43524a' } }
  };
  /* 对比度要检查的组合：[前景, 背景, 最低比]（文字 4.5、提示 / 图形 3.0，按 WCAG 2.x） */
  var PAIRS = [['--tx', '--bg', 4.5], ['--tx', '--bg2', 4.5], ['--tx', '--bg3', 4.5], ['--tx2', '--bg2', 4.5], ['--tx3', '--bg2', 3], ['--cy', '--bg', 3], ['--rd', '--bg2', 3], ['--gr', '--bg2', 3]];

  /* ---------- 纯函数 ---------- */
  function parse(c) {
    var s = String(c || '').trim().toLowerCase(), m;
    if ((m = s.match(/^#([0-9a-f]{3})$/))) return [0, 1, 2].map(function (i) { return parseInt(m[1][i] + m[1][i], 16); });
    if ((m = s.match(/^#([0-9a-f]{6})$/))) return [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); });
    if ((m = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/))) { var r = [+m[1], +m[2], +m[3]]; return r.every(function (x) { return x <= 255; }) ? r : null; }
    return null;
  }
  function hex(rgb) { return '#' + rgb.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function lum(rgb) { var a = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  function contrast(a, b) { var x = parse(a), y = parse(b); if (!x || !y) return null; var l1 = lum(x), l2 = lum(y); return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100; }
  /** merge(theme, over) → 该主题完整色板（缺省值 + 覆盖） */
  var LIVE = {}; // 浏览器里：页面实际生效的缺省值（其他模块可能已改过 style.css 的值），按主题记下
  function base(theme) { var t = theme === 'light' ? 'light' : 'dark'; if (!LIVE[t]) readLive(t); return LIVE[t] || DEFAULTS[t]; }
  /* 页面实际缺省值：用到时才读（只读当前主题），不在启动时读——getComputedStyle 在 jsdom 里很慢，启动时读会把其他模块的启动定时器挤乱 */
  function readLive(t) {
    if (!root.document || !root.getComputedStyle || t !== theme()) return;
    var el = root.document.documentElement, keep = {};
    VARS.forEach(function (x) { keep[x.v] = el.style.getPropertyValue(x.v); el.style.removeProperty(x.v); });
    var cs = root.getComputedStyle(el), live = {};
    VARS.forEach(function (x) { var c = parse(cs.getPropertyValue(x.v)); live[x.v] = c ? hex(c) : DEFAULTS[t][x.v]; });
    LIVE[t] = live;
    VARS.forEach(function (x) { if (keep[x.v]) el.style.setProperty(x.v, keep[x.v]); });
  }
  function merge(theme, over) { var o = {}, d = base(theme); Object.keys(d).forEach(function (k) { o[k] = d[k]; }); Object.keys(over || {}).forEach(function (k) { if (k in d) o[k] = over[k]; }); return o; }
  /** check(theme, over) → { ok, errors:[非法颜色], warnings:[对比度不足] } */
  function check(theme, over) {
    var E = [], W = [];
    Object.keys(over || {}).forEach(function (k) {
      if (!(k in DEFAULTS.dark)) E.push({ code: 'E_VAR', v: k, msg: '不支持的颜色项：' + k });
      else if (!parse(over[k])) E.push({ code: 'E_COLOR', v: k, msg: '颜色格式不对：' + over[k] + '（用 #rgb / #rrggbb / rgb()）' });
    });
    if (E.length) return { ok: false, errors: E, warnings: W };
    var p = merge(theme, over);
    PAIRS.forEach(function (q) { var r = contrast(p[q[0]], p[q[1]]); if (r < q[2]) W.push({ code: 'W_CONTRAST', fg: q[0], bg: q[1], ratio: r, need: q[2], msg: label(q[0]) + ' 在 ' + label(q[1]) + ' 上对比度 ' + r + '，低于 ' + q[2] + '，可能看不清' }); });
    return { ok: true, errors: E, warnings: W };
  }
  function label(v) { for (var i = 0; i < VARS.length; i++) if (VARS[i].v === v) return VARS[i].label; return v; }
  function normalize(over) { var o = {}; Object.keys(over || {}).forEach(function (k) { var c = parse(over[k]); if (c && k in DEFAULTS.dark) o[k] = hex(c); }); return o; }

  /* ---------- 存取与应用（浏览器） ---------- */
  function load() { try { var s = JSON.parse(root.localStorage.getItem(KEY) || '{}'); return { dark: normalize(s.dark), light: normalize(s.light) }; } catch (e) { return { dark: {}, light: {} }; } }
  function save(s) { try { root.localStorage.setItem(KEY, JSON.stringify({ dark: normalize(s.dark), light: normalize(s.light) })); } catch (e) {} }
  function theme() { return root.document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function apply(s) {
    var el = root.document.documentElement, t = theme(), over = (s || load())[t] || {};
    VARS.forEach(function (x) { if (over[x.v]) el.style.setProperty(x.v, over[x.v]); else el.style.removeProperty(x.v); });
    el.setAttribute('data-nex-colors', Object.keys(over).length ? 'custom' : 'default');
  }
  /** set(theme, over)：校验 → 保存 → 应用；返回 check 结果 */
  function set(t, over) { var c = check(t, over); if (!c.ok) return c; var s = load(); s[t === 'light' ? 'light' : 'dark'] = normalize(over); save(s); apply(s); return c; }
  function reset(t) { var s = load(); if (t) s[t] = {}; else s = { dark: {}, light: {} }; save(s); apply(s); }
  function usePreset(name) { var p = PRESETS[name]; if (!p) return { ok: false, errors: [{ code: 'E_PRESET', msg: '没有这个预设：' + name }] }; var s = { dark: normalize(p.dark), light: normalize(p.light) }; save(s); apply(s); return check(theme(), s[theme()]); }

  /* ---------- 命令行（CLI）字体设置 ---------- */
  var CLI_KEY = 'nex-cli-v1';
  var FONTS = [['', '缺省（等宽）'], ['Consolas', 'Consolas'], ['"Cascadia Mono"', 'Cascadia Mono'], ['"JetBrains Mono"', 'JetBrains Mono'], ['Menlo', 'Menlo'], ['"Courier New"', 'Courier New'], ['"Lucida Console"', 'Lucida Console'], ['SimSun', '宋体'], ['"Microsoft YaHei"', '微软雅黑'], ['monospace', '系统等宽']];
  var SIZE = [10, 24];
  /** checkCli(c) → { ok, errors, warnings, cli }：颜色合法、字号 10–24 整数、字体在列表里；文字 / 背景对比度 < 4.5 警告 */
  function checkCli(c) {
    var E = [], W = [], o = {}; c = c || {};
    if (c.fg != null && c.fg !== '') { if (!parse(c.fg)) E.push({ code: 'E_COLOR', f: 'fg', msg: '文字颜色格式不对：' + c.fg }); else o.fg = hex(parse(c.fg)); }
    if (c.bg != null && c.bg !== '') { if (!parse(c.bg)) E.push({ code: 'E_COLOR', f: 'bg', msg: '背景颜色格式不对：' + c.bg }); else o.bg = hex(parse(c.bg)); }
    if (c.size != null && c.size !== '') { var z = +c.size; if (!(z % 1 === 0 && z >= SIZE[0] && z <= SIZE[1])) E.push({ code: 'E_SIZE', msg: '字号要 ' + SIZE[0] + '–' + SIZE[1] + ' 的整数' }); else o.size = z; }
    if (c.font != null && c.font !== '') { if (!FONTS.some(function (f) { return f[0] === c.font; })) E.push({ code: 'E_FONT', msg: '不在可选字体里：' + c.font }); else o.font = c.font; }
    if (!E.length && o.fg && o.bg) { var r = contrast(o.fg, o.bg); if (r < 4.5) W.push({ code: 'W_CONTRAST', ratio: r, msg: '命令行文字在背景上对比度 ' + r + '，低于 4.5，可能看不清' }); }
    return { ok: !E.length, errors: E, warnings: W, cli: o };
  }
  /** cliCss(cli) → 作用于命令行面板的样式文本（只写设了的项；选择器特异度高于 style.css 深浅两套） */
  function cliCss(c) {
    var a = [], b = [], f = [];
    if (c.fg) { a.push('color:' + c.fg); b.push('color:' + c.fg); }
    if (c.bg) { a.push('background:' + c.bg); f.push('background:' + c.bg); }
    if (c.size) { a.push('font-size:' + c.size + 'px'); b.push('font-size:' + c.size + 'px'); }
    if (c.font) { var ff = c.font + ',var(--mono)'; a.push('font-family:' + ff); b.push('font-family:' + ff); }
    var css = '', kid = a.filter(function (x) { return /^font/.test(x); });
    if (a.length) css += 'html body .term .screen{' + a.join(';') + '}'; // 文字色只给面板本身：回显里自带颜色的提示符 / 备注 / 报错保持原色
    if (kid.length) css += 'html body .term .screen *{' + kid.join(';') + '}';
    if (b.length) css += 'html body .term .inrow input,html body .term .inrow .pr{' + b.filter(function (x) { return !/^color/.test(x); }).join(';') + '}' + (c.fg ? 'html body .term .inrow input{color:' + c.fg + '}' : '');
    if (f.length) css += 'html body .term,html body .term .inrow,html body .term .inrow input{' + f.join(';') + '}';
    return css;
  }
  function cliLoad() { try { return checkCli(JSON.parse(root.localStorage.getItem(CLI_KEY) || '{}')).cli; } catch (e) { return {}; } }
  function cliApply(c) {
    var d = root.document, st = d.getElementById('nexCliStyle');
    if (!st) { st = d.createElement('style'); st.id = 'nexCliStyle'; d.head.appendChild(st); }
    st.textContent = cliCss(c || cliLoad());
  }
  /** cliSet(c)：校验 → 保存 → 应用（只保存合法项；有错误时不保存） */
  function cliSet(c) { var r = checkCli(c); if (!r.ok) return r; try { root.localStorage.setItem(CLI_KEY, JSON.stringify(r.cli)); } catch (e) {} cliApply(r.cli); return r; }
  function cliReset() { try { root.localStorage.removeItem(CLI_KEY); } catch (e) {} cliApply({}); }

  /* ---------- 面板 ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function openPanel(tab) {
    var d = root.document, old = d.getElementById('nexColorPanel'); if (old && !tab) { old.remove(); return; } if (old) old.remove();
    tab = tab || M.lastTab || 'ui'; M.lastTab = tab;
    var t = theme(), cur = merge(t, load()[t]), box = d.createElement('div'), cli = cliLoad(), cs = root.getComputedStyle(d.querySelector('.term .screen') || d.body);
    box.id = 'nexColorPanel'; box.className = 'nex-color-panel'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '设置');
    var head = '<div class="cp-h"><b>设置</b><span></span><button class="cp-x" data-a="close" aria-label="关闭">×</button></div>' +
      '<div class="cp-tabs"><button data-tab="ui"' + (tab === 'ui' ? ' class="on"' : '') + '>界面颜色</button><button data-tab="cli"' + (tab === 'cli' ? ' class="on"' : '') + '>命令行</button></div>';
    if (tab === 'ui') box.innerHTML = head + '<p class="cp-sub">当前：' + (t === 'light' ? '浅色' : '深色') + '主题（两套分开保存）</p>' +
      '<div class="cp-pre">' + Object.keys(PRESETS).map(function (n) { return '<button data-pre="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>' +
      '<div class="cp-list">' + VARS.map(function (x) { return '<label><span>' + esc(x.label) + '</span><input type="color" data-v="' + x.v + '" value="' + cur[x.v] + '"></label>'; }).join('') + '</div>' +
      '<div class="cp-warn" id="nexColorWarn"></div><div class="cp-f"><button data-a="reset">恢复本主题默认</button><button data-a="close" class="pri">完成</button></div>';
    else {
      var fg = cli.fg || hex(parse(cs.color) || [205, 216, 229]), bg = cli.bg || hex(parse(cs.backgroundColor) || [13, 17, 23]), sz = cli.size || parseInt(cs.fontSize, 10) || 13;
      box.innerHTML = head + '<p class="cp-sub">只作用于下方命令行面板，深浅两套主题共用</p><div class="cp-list">' +
        '<label><span>文字颜色</span><input type="color" data-c="fg" value="' + fg + '"></label>' +
        '<label><span>背景颜色</span><input type="color" data-c="bg" value="' + bg + '"></label>' +
        '<label><span>字号</span><span><input type="range" min="' + SIZE[0] + '" max="' + SIZE[1] + '" step="1" data-c="size" value="' + sz + '"> <b id="nexCliSize">' + sz + ' px</b></span></label>' +
        '<label><span>字体</span><select data-c="font">' + FONTS.map(function (f) { return '<option value="' + esc(f[0]) + '"' + ((cli.font || '') === f[0] ? ' selected' : '') + '>' + esc(f[1]) + '</option>'; }).join('') + '</select></label></div>' +
        '<div class="cp-demo" id="nexCliDemo">&lt;Huawei&gt; display version</div>' +
        '<div class="cp-warn" id="nexColorWarn"></div><div class="cp-f"><button data-a="clireset">恢复命令行默认</button><button data-a="close" class="pri">完成</button></div>';
    }
    d.body.appendChild(box);
    var btn = d.getElementById('nexSetBtn'); if (btn) { var r = btn.getBoundingClientRect(); box.style.top = Math.round(r.bottom + 6) + 'px'; box.style.right = Math.max(6, Math.round(root.innerWidth - r.right)) + 'px'; box.style.bottom = 'auto'; }
    function warn(c) { var w = d.getElementById('nexColorWarn'); w.innerHTML = c.errors && c.errors.length ? c.errors.map(function (x) { return '⚠ ' + esc(x.msg); }).join('<br>') : c.warnings.length ? c.warnings.map(function (x) { return '⚠ ' + esc(x.msg); }).join('<br>') : '✓ 文字对比度都够'; w.className = 'cp-warn' + (c.warnings.length || (c.errors && c.errors.length) ? ' bad' : ''); }
    function demo() { var x = d.getElementById('nexCliDemo'); if (!x) return; var c = cliLoad(); x.style.cssText = 'color:' + (c.fg || fg) + ';background:' + (c.bg || bg) + ';font-size:' + (c.size || sz) + 'px;font-family:' + (c.font ? c.font + ',' : '') + 'var(--mono)'; }
    if (tab === 'ui') warn(check(t, load()[t])); else { warn(checkCli(cliLoad())); demo(); }
    box.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    box.addEventListener('input', function (e) {
      var v = e.target.getAttribute('data-v'), c = e.target.getAttribute('data-c');
      if (v) { var s = load(), o = s[t]; o[v] = e.target.value; warn(set(t, o)); }
      if (c) { var cc = cliLoad(); cc[c] = c === 'size' ? +e.target.value : e.target.value; if (c === 'size') d.getElementById('nexCliSize').textContent = e.target.value + ' px'; warn(cliSet(cc)); demo(); }
    });
    box.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') e.target.dispatchEvent(new root.Event('input', { bubbles: true })); });
    box.addEventListener('click', function (e) {
      var a = e.target.getAttribute('data-a'), p = e.target.getAttribute('data-pre'), tb = e.target.getAttribute('data-tab');
      if (a === 'close') box.remove();
      else if (a === 'reset') { reset(t); openPanel('ui'); }
      else if (a === 'clireset') { cliReset(); openPanel('cli'); }
      else if (p) { usePreset(p); openPanel('ui'); }
      else if (tb) openPanel(tb);
    });
  }
  /* 顶栏「?」左边的「设置」：始终紧挨在「?」前；有「诊断 ▾」（第 5 项）时排在它后面，二者并排 */
  function placeBtn() {
    var d = root.document, help = d.getElementById('nexHelpBtn'), b = d.getElementById('nexSetBtn'); if (!help || !b) return;
    if (b.nextElementSibling !== help) help.parentNode.insertBefore(b, help);
    var diag = d.getElementById('nexDiagBtn');
    b.style.marginLeft = diag && diag.nextElementSibling === b ? '' : 'auto';
  }
  function mountButton() {
    var d = root.document, help = d.getElementById('nexHelpBtn');
    if (!help) return false;
    if (!d.getElementById('nexSetBtn')) {
      var b = d.createElement('button'); b.id = 'nexSetBtn'; b.className = 'btn nex-set-btn'; b.title = '设置：界面颜色、命令行字体'; b.setAttribute('aria-label', '设置');
      b.innerHTML = '⚙ 设置';
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      b.onclick = function (e) { e.stopPropagation(); openPanel(); };
      help.parentNode.insertBefore(b, help);
      try { new root.MutationObserver(placeBtn).observe(help.parentNode, { childList: true }); } catch (e) {}
      d.addEventListener('pointerdown', function () { var p = d.getElementById('nexColorPanel'); if (p) p.remove(); });
    }
    placeBtn();
    if (!d.getElementById('nexColorStyle')) {
      var st = d.createElement('style'); st.id = 'nexColorStyle';
      st.textContent = '.topbar .nex-set-btn{height:30px;padding:0 10px;margin-right:-8px}.topbar button#nexSetBtn+button#nexHelpBtn{margin-left:4px!important}' +
        '.nex-color-panel{position:fixed;right:16px;top:56px;z-index:9000;width:320px;max-height:75vh;overflow:auto;background:var(--bg2);color:var(--tx);border:1px solid var(--line);border-radius:10px;box-shadow:var(--sh-2);padding:10px;font-size:13px}' +
        '.nex-color-panel .cp-h{display:flex;align-items:baseline;gap:8px;margin-bottom:6px}.nex-color-panel .cp-h span{flex:1}.nex-color-panel .cp-sub{color:var(--tx2);font-size:12px;margin:4px 0 8px}' +
        '.nex-color-panel button{background:var(--bg3);color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:3px 8px;cursor:pointer}.nex-color-panel .cp-x{border:0;background:none;font-size:16px}' +
        '.nex-color-panel .cp-tabs{display:flex;gap:4px}.nex-color-panel .cp-tabs button.on{border-color:var(--cy);color:var(--cy)}.nex-color-panel .cp-pre{display:flex;gap:6px;margin-bottom:8px}' +
        '.nex-color-panel .cp-list label{display:flex;justify-content:space-between;align-items:center;padding:3px 0;gap:8px}.nex-color-panel select{background:var(--bg3);color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:2px 4px}' +
        '.nex-color-panel input[type=color]{width:44px;height:22px;border:1px solid var(--line);background:none;padding:0}.nex-color-panel .cp-demo{margin:8px 0;padding:8px;border:1px solid var(--line);border-radius:6px;white-space:nowrap;overflow:hidden}' +
        '.nex-color-panel .cp-warn{font-size:12px;color:var(--gr);margin:8px 0}.nex-color-panel .cp-warn.bad{color:var(--or)}.nex-color-panel .cp-f{display:flex;justify-content:space-between}.nex-color-panel .pri{background:var(--cy);color:#fff;border-color:var(--cy)}';
      d.head.appendChild(st);
    }
    return true;
  }
  function init() {
    apply(); cliApply(); // 都只写样式，不读计算样式
    var tries = 0; (function t() { if (!mountButton() && tries++ < 50) setTimeout(t, 100); })();
    try { new root.MutationObserver(function () { apply(); }).observe(root.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) {}
  }

  var M = { version: '1.0.0', KEY: KEY, VARS: VARS, DEFAULTS: DEFAULTS, PRESETS: PRESETS, PAIRS: PAIRS, parse: parse, hex: hex, contrast: contrast, merge: merge, base: base, check: check, normalize: normalize, load: load, set: set, reset: reset, usePreset: usePreset, apply: apply, openPanel: openPanel, theme: theme,
    FONTS: FONTS, checkCli: checkCli, cliCss: cliCss, cliLoad: cliLoad, cliSet: cliSet, cliReset: cliReset, cliApply: cliApply };
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_COLOR = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
