/* NEX_VIEW3D · 立体图：导入图片、标注设备位置、切换设备、编辑、旋转、缩放（小哈 2026-12-28，追加 8 项第 7 项，按 11:54 定版）· Copyright (c) 2026 MQ
 * 入口：画布区右上角「🧊 立体图」按钮（14:28 PR6 验收：从左栏移到画布右上，排在线型图例下方）。打开后在画布区盖一层立体视图：
 *   - 底图：导入一张图片（机房平面图 / 机柜照片 / 园区图，png/jpg/webp/svg，≤1.5 MB）铺成一块可倾斜的平面；没导入时是网格地板。
 *   - 标注：「编辑」模式下，从右侧设备列表把设备拖到图上 = 标注它的位置；拖动图钉改位置；图钉上 × 删除标注。
 *   - 切换：「浏览」模式下点图钉 = 切到对应设备（画布选中 + 打开它的命令行）；◀ ▶ 在已标注设备间依次切换并高亮。
 *   - 旋转：拖空白处（左右 = 水平旋转，上下 = 俯仰 0–75°）或 ⟲ ⟳ 按钮；缩放：滚轮或 ＋ －（0.5–3 倍）；「复位」回正。
 *   - 保存：底图、标注、视角按拓扑分开存 localStorage（图库拓扑按其 id；样例与未存进图库的画布共用一份），刷新不丢；设备删除后其标注自动不显示。
 * 只用已有接口（NE.Net.devices、NE.UI.selectDevice / openConsole / current / currentLab、NEX_TOPO 可选），不改主体。纯函数可在 Node 单测。 */
(function (root) {
  'use strict';
  var KEY = 'nex-view3d-v1', MAX_BYTES = 1.5 * 1024 * 1024, TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif'];
  var M = { version: '1.0.0', KEY: KEY, MAX_BYTES: MAX_BYTES };
  /* ---------- 纯函数 ---------- */
  var V0 = { rotZ: 0, tilt: 50, zoom: 1 };
  /** clampView：俯仰 0–75°，水平角归一到 (-180,180]，缩放 0.5–3 */
  M.clampView = function (v) {
    v = v || {}; var z = ((+v.rotZ || 0) % 360 + 360) % 360; if (z > 180) z -= 360;
    return { rotZ: Math.round(z * 10) / 10, tilt: Math.min(75, Math.max(0, v.tilt == null ? V0.tilt : +v.tilt)), zoom: Math.min(3, Math.max(0.5, v.zoom == null ? 1 : +v.zoom)) };
  };
  /** clampPos：标注位置归一化到 [0,1] */
  M.clampPos = function (u, v) { var c = function (x) { return Math.min(1, Math.max(0, +x || 0)); }; return { u: Math.round(c(u) * 10000) / 10000, v: Math.round(c(v) * 10000) / 10000 }; };
  /** checkImage({type, size}) → { ok, code } */
  M.checkImage = function (f) { if (!f) return { ok: false, code: 'E_NONE' }; if (TYPES.indexOf(f.type) < 0) return { ok: false, code: 'E_TYPE', msg: '只支持 png / jpg / webp / svg / gif 图片' }; if (f.size > MAX_BYTES) return { ok: false, code: 'E_SIZE', msg: '图片超过 1.5 MB，请先压缩' }; return { ok: true, code: 'OK' }; };
  /** order(marks, devices) → 已标注且设备还在的 id，按主机名排序（◀ ▶ 的切换顺序） */
  M.order = function (marks, devs) { var ids = {}; (devs || []).forEach(function (d) { ids[d.id] = d; }); return Object.keys(marks || {}).filter(function (id) { return ids[id]; }).sort(function (a, b) { return String(ids[a].hostname).localeCompare(String(ids[b].hostname)); }); };
  /** step(order, cur, dir) → 下一个 / 上一个（循环） */
  M.step = function (ord, cur, dir) { if (!ord.length) return null; var i = ord.indexOf(cur); if (i < 0) return dir < 0 ? ord[ord.length - 1] : ord[0]; return ord[(i + (dir < 0 ? -1 : 1) + ord.length) % ord.length]; };
  /** scopeKey(ui) → 当前画布的存储键 */
  M.scopeKey = function (ui) { return ui && ui.current ? 'topo:' + ui.current : 'canvas'; }; // 样例实验刷新后画布由存档恢复、currentLab 会清空，所以样例与未存图库的画布共用 'canvas'

  /* ---------- 存取 ---------- */
  function all() { try { return JSON.parse(root.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function scope() { return M.scopeKey(root.NE && root.NE.UI); }
  M.get = function () { var s = all()[scope()] || {}; return { image: s.image || null, marks: s.marks || {}, view: M.clampView(s.view || V0) }; };
  M.put = function (st) { var a = all(); a[scope()] = { image: st.image || null, marks: st.marks || {}, view: M.clampView(st.view) }; try { root.localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } };
  M.mark = function (id, u, v) { var s = M.get(); s.marks[id] = M.clampPos(u, v); M.put(s); render(); return s.marks[id]; };
  M.unmark = function (id) { var s = M.get(); delete s.marks[id]; M.put(s); render(); };
  M.setView = function (v) { var s = M.get(); s.view = M.clampView(Object.assign({}, s.view, v)); M.put(s); applyView(s.view); return s.view; };
  M.setImage = function (dataUrl) { var s = M.get(); s.image = dataUrl || null; if (!M.put(s)) return { ok: false, code: 'E_QUOTA', msg: '浏览器存储空间不够，换一张小一点的图' }; render(); return { ok: true }; };

  /* ---------- 视图 ---------- */
  var state = { mode: 'view', sel: null }, el = null;
  function devs() { return (root.NE && root.NE.Net.devices) || []; }
  function dev(id) { return devs().filter(function (d) { return d.id === id; })[0]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function applyView(v) {
    if (!el) return; var p = el.querySelector('.v3-plane'); if (!p) return;
    p.style.transform = 'scale(' + v.zoom + ') rotateX(' + v.tilt + 'deg) rotateZ(' + v.rotZ + 'deg)';
    el.querySelectorAll('.v3-pin .v3-lab').forEach(function (l) { l.style.transform = 'translateX(-50%) rotateZ(' + (-v.rotZ) + 'deg) rotateX(' + (-v.tilt) + 'deg)'; });
    var z = el.querySelector('.v3-zoom'); if (z) z.textContent = Math.round(v.zoom * 100) + '%';
  }
  function render() {
    if (!el) return; var s = M.get(), d = devs(), ord = M.order(s.marks, d);
    el.setAttribute('data-mode', state.mode);
    var plane = el.querySelector('.v3-plane');
    plane.style.backgroundImage = s.image ? 'url("' + s.image + '")' : '';
    plane.classList.toggle('v3-grid', !s.image);
    plane.querySelectorAll('.v3-pin').forEach(function (x) { x.remove(); });
    ord.forEach(function (id) {
      var m = s.marks[id], dv = dev(id), pin = root.document.createElement('div');
      pin.className = 'v3-pin' + (state.sel === id ? ' sel' : ''); pin.setAttribute('data-id', id); pin.style.left = (m.u * 100) + '%'; pin.style.top = (m.v * 100) + '%';
      pin.innerHTML = '<span class="v3-dot"></span><span class="v3-lab">' + esc(dv.hostname) + '<i>' + esc(dv.model || '') + '</i>' + (state.mode === 'edit' ? '<b class="v3-del" title="删除标注">×</b>' : '') + '</span>';
      plane.appendChild(pin);
    });
    var list = el.querySelector('.v3-devs');
    list.innerHTML = d.map(function (x) { var has = !!s.marks[x.id]; return '<div class="v3-dev' + (has ? ' has' : '') + (state.sel === x.id ? ' sel' : '') + '" data-id="' + x.id + '" draggable="' + (state.mode === 'edit') + '"><b>' + esc(x.hostname) + '</b><i>' + (has ? '已标注' : (state.mode === 'edit' ? '拖到图上标注' : '未标注')) + '</i></div>'; }).join('') || '<p class="v3-empty">画布上还没有设备</p>';
    el.querySelector('.v3-cnt').textContent = ord.length + ' / ' + d.length + ' 台已标注';
    el.querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === state.mode); });
    applyView(s.view);
  }
  /** goto(id)：切到对应设备 —— 立体图里高亮，画布选中，打开它的命令行 */
  M.goto = function (id) {
    var d = dev(id); if (!d) return false; state.sel = id; render();
    var UI = root.NE.UI; try { UI.selectDevice(d); } catch (e) {} try { UI.openConsole(d); } catch (e) {}
    return true;
  };
  M.next = function (dir) { var s = M.get(), id = M.step(M.order(s.marks, devs()), state.sel, dir); if (id) M.goto(id); return id; };
  M.setMode = function (m) { if (m !== 'view' && m !== 'edit') return false; state.mode = m; render(); return true; };
  M.isOpen = function () { return !!el; };
  M.close = function () { if (el) { el.remove(); el = null; } };
  M.open = function () {
    var d = root.document, stage = d.getElementById('stage'); if (!stage) return false; M.close();
    el = d.createElement('div'); el.id = 'nexView3d'; el.className = 'nex-v3';
    el.innerHTML = '<div class="v3-bar"><b>立体图</b><span class="v3-cnt"></span><span class="v3-sp"></span>' +
      '<button data-m="view">浏览</button><button data-m="edit">编辑标注</button><button data-a="img">导入图片</button><button data-a="clrimg" title="去掉底图，回到网格">去底图</button>' +
      '<span class="v3-sep"></span><button data-a="prev" title="上一台已标注设备">◀</button><button data-a="next" title="下一台已标注设备">▶</button>' +
      '<span class="v3-sep"></span><button data-a="rl" title="向左转 15°">⟲</button><button data-a="rr" title="向右转 15°">⟳</button><button data-a="zo">－</button><span class="v3-zoom"></span><button data-a="zi">＋</button><button data-a="reset">复位</button>' +
      '<button data-a="close" class="v3-x" aria-label="关闭立体图">×</button></div>' +
      '<div class="v3-body"><div class="v3-world"><div class="v3-plane"></div></div><div class="v3-side"><h4>设备</h4><div class="v3-devs"></div><p class="v3-tip">浏览：点图钉切到该设备。编辑：把设备拖到图上、拖图钉改位置。拖空白处旋转，滚轮缩放。</p></div></div>' +
      '<input type="file" accept="image/*" class="v3-file" hidden>';
    stage.appendChild(el); bind(); render();
    // 画布容器是 overflow:hidden，但拖放 / 聚焦时浏览器会把它滚动几百像素，覆盖层就跟着偏；打开期间钉回 0
    stage.scrollLeft = 0; stage.scrollTop = 0;
    if (!stage.__nexV3Scroll) { stage.__nexV3Scroll = 1; stage.addEventListener('scroll', function () { if (el && (stage.scrollLeft || stage.scrollTop)) { stage.scrollLeft = 0; stage.scrollTop = 0; } }); }
    return true;
  };
  function bind() {
    var d = root.document, world = el.querySelector('.v3-world'), plane = el.querySelector('.v3-plane'), file = el.querySelector('.v3-file');
    ['pointerdown', 'wheel', 'dblclick', 'contextmenu'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }, t === 'wheel' ? { passive: true } : false); });
    el.querySelector('.v3-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var a = b.getAttribute('data-a'), m = b.getAttribute('data-m'), v = M.get().view;
      if (m) M.setMode(m);
      else if (a === 'close') M.close();
      else if (a === 'img') file.click();
      else if (a === 'clrimg') M.setImage(null);
      else if (a === 'prev') M.next(-1); else if (a === 'next') M.next(1);
      else if (a === 'rl') M.setView({ rotZ: v.rotZ - 15 }); else if (a === 'rr') M.setView({ rotZ: v.rotZ + 15 });
      else if (a === 'zi') M.setView({ zoom: v.zoom * 1.2 }); else if (a === 'zo') M.setView({ zoom: v.zoom / 1.2 });
      else if (a === 'reset') M.setView(V0);
    });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0], c = M.checkImage(f); file.value = '';
      if (!c.ok) { try { root.NE.UI.toast(c.msg || '图片不能用', 'bad'); } catch (e) {} M.lastError = c.code; return; }
      var r = new root.FileReader(); r.onload = function () { var x = M.setImage(r.result); if (!x.ok) { M.lastError = x.code; try { root.NE.UI.toast(x.msg, 'bad'); } catch (e) {} } }; r.readAsDataURL(f);
    });
    // 侧栏：浏览点 = 切换；编辑拖 = 标注
    var side = el.querySelector('.v3-devs');
    side.addEventListener('click', function (e) { var it = e.target.closest('.v3-dev'); if (!it) return; var id = it.getAttribute('data-id'); if (M.get().marks[id]) M.goto(id); else if (state.mode === 'view') { state.sel = id; render(); } });
    side.addEventListener('dragstart', function (e) { var it = e.target.closest('.v3-dev'); if (!it || state.mode !== 'edit') return e.preventDefault(); e.dataTransfer.setData('text/nex-dev', it.getAttribute('data-id')); });
    function uvAt(cx, cy) { var r = plane.getBoundingClientRect(); return localUV(cx, cy) || { u: (cx - r.left) / r.width, v: (cy - r.top) / r.height }; }
    world.addEventListener('dragover', function (e) { if (state.mode === 'edit') e.preventDefault(); });
    world.addEventListener('drop', function (e) { var id = e.dataTransfer.getData('text/nex-dev'); if (!id || state.mode !== 'edit') return; e.preventDefault(); var p = uvAt(e.clientX, e.clientY); M.mark(id, p.u, p.v); });
    // 图钉：浏览点 = 切换；编辑拖 = 移动；× = 删除
    var drag = null;
    world.addEventListener('pointerdown', function (e) {
      var pin = e.target.closest('.v3-pin'), del = e.target.closest('.v3-del');
      if (del && pin) { M.unmark(pin.getAttribute('data-id')); return; }
      if (pin && state.mode === 'view') { M.goto(pin.getAttribute('data-id')); return; }
      if (pin && state.mode === 'edit') { drag = { pin: pin.getAttribute('data-id') }; world.setPointerCapture(e.pointerId); return; }
      var v = M.get().view; drag = { rot: true, x: e.clientX, y: e.clientY, v: v }; world.setPointerCapture(e.pointerId);
    });
    world.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (drag.pin) { var p = uvAt(e.clientX, e.clientY), c = M.clampPos(p.u, p.v), pe = el.querySelector('.v3-pin[data-id="' + drag.pin + '"]'); if (pe) { pe.style.left = c.u * 100 + '%'; pe.style.top = c.v * 100 + '%'; } drag.last = c; }
      else { var nv = M.clampView({ rotZ: drag.v.rotZ + (e.clientX - drag.x) * 0.4, tilt: drag.v.tilt + (e.clientY - drag.y) * 0.3, zoom: drag.v.zoom }); drag.now = nv; applyView(nv); }
    });
    world.addEventListener('pointerup', function () { if (drag && drag.pin && drag.last) M.mark(drag.pin, drag.last.u, drag.last.v); else if (drag && drag.now) M.setView(drag.now); drag = null; });
    world.addEventListener('wheel', function (e) { var v = M.get().view; M.setView({ zoom: v.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1) }); }, { passive: true });
    d.addEventListener('keydown', function (e) { if (!el) return; if (e.key === 'Escape') M.close(); });
  }
  /* 屏幕点 → 平面内归一坐标：平面经过透视变换，屏幕↔平面是射影（单应）关系。取平面内 4 个点（25% / 75%，避免大倍率时角点跑到镜头后）
     的实际屏幕位置，解 8 元线性方程得「屏幕 → 平面」单应矩阵，再代入鼠标点。 */
  function homography(src, dst) { // src[i]=[x,y] → dst[i]=[u,v]
    var A = [], i, j, k;
    for (i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]); A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (i = 0; i < 8; i++) { // 高斯消元（部分主元）
      var mx = i; for (j = i + 1; j < 8; j++) if (Math.abs(A[j][i]) > Math.abs(A[mx][i])) mx = j;
      var t = A[i]; A[i] = A[mx]; A[mx] = t; if (Math.abs(A[i][i]) < 1e-12) return null;
      for (j = 0; j < 8; j++) if (j !== i) { var f = A[j][i] / A[i][i]; for (k = i; k < 9; k++) A[j][k] -= f * A[i][k]; }
    }
    var h = []; for (i = 0; i < 8; i++) h.push(A[i][8] / A[i][i]); h.push(1); return h;
  }
  M.homography = homography;
  M.applyH = function (h, x, y) { var w = h[6] * x + h[7] * y + h[8]; return { u: (h[0] * x + h[1] * y + h[2]) / w, v: (h[3] * x + h[4] * y + h[5]) / w }; };
  function localUV(cx, cy) {
    var plane = el && el.querySelector('.v3-plane'); if (!plane) return null;
    try {
      var P = [[25, 25], [75, 25], [75, 75], [25, 75]], scr = P.map(function (q) { var s = root.document.createElement('i'); s.style.cssText = 'position:absolute;width:0;height:0;left:' + q[0] + '%;top:' + q[1] + '%'; plane.appendChild(s); var r = s.getBoundingClientRect(); s.remove(); return [r.left, r.top]; });
      var h = homography(scr, P.map(function (q) { return [q[0] / 100, q[1] / 100]; })); return h ? M.applyH(h, cx, cy) : null;
    } catch (e) { return null; }
  }
  M.localUV = function (x, y) { return localUV(x, y); };
  function style() {
    var d = root.document; if (d.getElementById('nexView3dStyle')) return;
    var st = d.createElement('style'); st.id = 'nexView3dStyle';
    st.textContent = '.nex-v3{position:absolute;inset:0;z-index:55;display:flex;flex-direction:column;background:var(--bg);color:var(--tx)}' +
      '.nex-v3 .v3-bar{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--line);background:var(--bg2);flex-wrap:wrap}.nex-v3 .v3-bar b{font-size:15px}.nex-v3 .v3-cnt{color:var(--tx2);font-size:12px}.nex-v3 .v3-sp{flex:1}.nex-v3 .v3-sep{width:1px;height:18px;background:var(--line)}' +
      '.nex-v3 button{background:var(--bg3);color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:3px 9px;cursor:pointer}.nex-v3 button.on{border-color:var(--cy);color:var(--cy)}.nex-v3 .v3-x{background:none;border:0;font-size:18px}.nex-v3 .v3-zoom{min-width:40px;text-align:center;font-size:12px;color:var(--tx2)}' +
      '.nex-v3 .v3-body{flex:1;display:flex;min-height:0}.nex-v3 .v3-world{flex:1;position:relative;overflow:hidden;perspective:1100px;display:flex;align-items:center;justify-content:center;cursor:grab;touch-action:none}' +
      '.nex-v3 .v3-plane{position:relative;width:min(70vw,900px);aspect-ratio:16/10;transform-style:preserve-3d;background:var(--bg2) center/contain no-repeat;border:1px solid var(--line);box-shadow:var(--sh-2)}' +
      '.nex-v3 .v3-plane.v3-grid{background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:40px 40px}' +
      '.nex-v3 .v3-pin{position:absolute;transform-style:preserve-3d;transform:translateZ(2px);cursor:pointer}.nex-v3 .v3-dot{position:absolute;left:-7px;top:-7px;width:14px;height:14px;border-radius:50%;background:var(--cy);box-shadow:0 0 0 3px color-mix(in srgb,var(--cy) 35%,transparent)}' +
      '.nex-v3 .v3-pin.sel .v3-dot{background:var(--or);box-shadow:0 0 0 6px color-mix(in srgb,var(--or) 40%,transparent)}' +
      '.nex-v3 .v3-lab{position:absolute;left:0;bottom:12px;transform-origin:50% 100%;white-space:nowrap;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:2px 6px;font-size:12px;font-weight:600}.nex-v3 .v3-lab i{font-style:normal;font-weight:400;color:var(--tx2);margin-left:4px}.nex-v3 .v3-del{margin-left:6px;color:var(--rd);cursor:pointer}' +
      '.nex-v3[data-mode=edit] .v3-pin{cursor:move}.nex-v3 .v3-side{width:210px;border-left:1px solid var(--line);background:var(--bg2);padding:8px;overflow:auto}.nex-v3 h4{margin:0 0 6px;font-size:13px;color:var(--tx2)}' +
      '.nex-v3 .v3-dev{display:flex;justify-content:space-between;gap:6px;padding:5px 7px;border:1px solid var(--line);border-radius:6px;margin-bottom:4px;background:var(--bg3);cursor:pointer}.nex-v3 .v3-dev i{font-style:normal;font-size:11px;color:var(--tx3)}.nex-v3 .v3-dev.has i{color:var(--gr)}.nex-v3 .v3-dev.sel{border-color:var(--or)}' +
      '.nex-v3[data-mode=edit] .v3-dev{cursor:grab}.nex-v3 .v3-tip{font-size:12px;color:var(--tx3)}';
    d.head.appendChild(st);
  }
  /* 入口（14:28 小六验收 PR6：改到画布右上角）：画布区右上，排在线型图例（#wireLegend）正下方、右对齐；立体图打开时入口隐藏（立体图自带 × 关闭）。 */
  function placeBtn() {
    var d = root.document, b = d.getElementById('nexView3dBtn'), stage = d.querySelector('.stage'); if (!b || !stage) return;
    if (b.parentNode !== stage) stage.appendChild(b);
    var lg = d.getElementById('wireLegend'), top = 12;
    if (lg && lg.offsetParent && root.getComputedStyle(lg).display !== 'none') { var sr = stage.getBoundingClientRect(), lr = lg.getBoundingClientRect(); top = Math.round(lr.bottom - sr.top + 8); }
    b.style.top = top + 'px';
    b.style.display = M.isOpen() ? 'none' : '';
  }
  M.placeBtn = placeBtn;
  function init() {
    var n = 0; style();
    var d0 = root.document;
    if (!d0.getElementById('nexView3dBtnStyle')) { var st = d0.createElement('style'); st.id = 'nexView3dBtnStyle'; st.textContent = '.stage>#nexView3dBtn{position:absolute;right:14px;top:12px;z-index:6;height:30px;padding:0 12px;border-radius:8px;background:var(--bg2);color:var(--tx);border:1px solid var(--line);box-shadow:var(--sh-1);font-size:13px;cursor:pointer}.stage>#nexView3dBtn:hover{border-color:var(--cy);color:var(--cy)}'; d0.head.appendChild(st); }
    (function t() {
      var d = root.document; if (d.getElementById('nexView3dBtn')) return;
      var stage = d.querySelector('.stage');
      if (!stage) { if (n++ < 60) setTimeout(t, 100); return; }
      var b = d.createElement('button'); b.id = 'nexView3dBtn'; b.className = 'nex-v3-entry'; b.textContent = '🧊 立体图'; b.title = '立体图：导入图片、标注设备位置、旋转缩放、点图钉切到设备'; b.setAttribute('aria-label', '立体图');
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      b.onclick = function (e) { e.stopPropagation(); if (M.isOpen()) M.close(); else M.open(); placeBtn(); };
      stage.appendChild(b);
      var o = M.open, c = M.close;
      M.open = function () { var r = o.apply(M, arguments); placeBtn(); return r; };
      M.close = function () { var r = c.apply(M, arguments); placeBtn(); return r; };
      placeBtn();
      root.addEventListener('resize', placeBtn);
      var lg = d.getElementById('wireLegend');
      if (lg) try { new root.ResizeObserver(placeBtn).observe(lg); new root.MutationObserver(placeBtn).observe(lg, { attributes: true, childList: true, subtree: true }); } catch (e) {}
      setTimeout(placeBtn, 500); setTimeout(placeBtn, 1500);
    })();
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_VIEW3D = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
