/* NEX_START · eNSP 式开始页（小哈 2026-12-28，追加 8 项第 3+4 项，按 11:54 定版「启动 eNSP 式保存拓扑 + 样例点开或新建，隐藏库，新建显示库」）· Copyright (c) 2026 MQ
 * 启动时（画布是内置样例、没打开自己的拓扑时）在画布区盖一层开始页，仿 eNSP 欢迎页：
 *   左：新建拓扑 / 打开拓扑文件；中：已保存的拓扑（图库，按时间新→旧）；右：样例（内置实训实验，按分组）。
 *   点样例 → 载入该实验，左栏图库保持隐藏（lib_hide.js）；点新建 → 新建空白拓扑并显示图库（lib_show.js）；点已保存的拓扑 → 打开它，图库显示。
 *   「启动时显示开始页」可关；左栏「实验与拓扑」组里加「开始页」按钮随时再打开。
 * 只用已有接口：NEX_TOPO.list / load / create、NE.UI.loadLab、NE.LABS；不改主体与 topo_store.js。 */
(function (root) {
  'use strict';
  var KEY = 'nex-start-v1', M = { version: '1.0.0', MAX_RECENT: 8 };
  M.enabled = function () { try { return !(JSON.parse(root.localStorage.getItem(KEY) || '{}').off); } catch (e) { return true; } };
  M.setEnabled = function (on) { try { root.localStorage.setItem(KEY, JSON.stringify({ off: !on })); } catch (e) {} };
  /** 纯判定：启动时要不要弹开始页 */
  M.shouldShow = function (s) { return !!(s && s.enabled && !s.current); };
  /** 纯整理：图库列表按时间新→旧取前 n；样例按分组归类（保持原顺序） */
  M.recent = function (list, n) { return (list || []).slice().sort(function (a, b) { return String(b.time || '').localeCompare(String(a.time || '')); }).slice(0, n == null ? M.MAX_RECENT : n); };
  M.groupLabs = function (labs) { var o = [], idx = {}; (labs || []).forEach(function (l) { var g = l.group || '其他'; if (!(g in idx)) { idx[g] = o.length; o.push({ group: g, labs: [] }); } o[idx[g]].labs.push(l); }); return o; };
  var GN = { lan: '交换与局域网', route: '路由与互连', svc: '网络服务', sec: '安全与访问控制', ops: '运维与高可用', fault: '排错实训', site: '现网拓扑' }; // 与 18_labs.js 的 LAB_GROUPS 一致
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function libShow() { if (root.NEX_LIBSHOW) return root.NEX_LIBSHOW.reveal(); if (root.NEX_LIBHIDE) return root.NEX_LIBHIDE.show(); var g = root.document.getElementById('nexLib'); if (g) { g.style.display = ''; g.removeAttribute('data-nex-hidden'); } return !!g; }
  M.isOpen = function () { return !!root.document.getElementById('nexStart'); };
  M.close = function () { var e = root.document.getElementById('nexStart'); if (e) e.remove(); };
  M.open = function () {
    var d = root.document, stage = d.getElementById('stage'), NE = root.NE; if (!stage || !NE) return false;
    M.close(); try { NE.UI.closeModal(); } catch (e) {}
    var T = root.NEX_TOPO, recent = M.recent(T ? T.list() : []), groups = M.groupLabs(NE.LABS || []);
    var box = d.createElement('div'); box.id = 'nexStart'; box.className = 'nex-start'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '开始页');
    box.innerHTML = '<div class="ns-in"><div class="ns-h"><b>开始</b><span>新建、打开已保存的拓扑，或从样例开始</span><button class="ns-x" data-a="close" aria-label="关闭开始页">×</button></div><div class="ns-cols">' +
      '<div class="ns-col ns-act"><h4>快速开始</h4><button class="ns-big" data-a="new">＋ 新建拓扑</button><button class="ns-big" data-a="openfile">📂 打开拓扑文件</button>' + (T ? '<button class="ns-link" data-a="manage">拓扑图库管理…</button>' : '') + '</div>' +
      '<div class="ns-col"><h4>已保存的拓扑' + (recent.length ? '（最近 ' + recent.length + ' 个）' : '') + '</h4><div class="ns-list">' +
      (recent.length ? recent.map(function (t) { return '<button class="ns-item" data-topo="' + esc(t.id) + '"><b>' + esc(t.name) + '</b><i>' + esc(t.devices) + ' 台设备 · ' + esc(t.time) + '</i></button>'; }).join('') : '<p class="ns-empty">还没有保存的拓扑。新建一张，或打开文件。</p>') + '</div></div>' +
      '<div class="ns-col"><h4>样例</h4><div class="ns-list">' + groups.map(function (g) { return '<div class="ns-g">' + esc(GN[g.group] || g.group) + '</div>' + g.labs.map(function (l) { return '<button class="ns-item" data-lab="' + esc(l.id) + '"><b>' + esc(l.name) + '</b>' + (l.desc ? '<i>' + esc(l.desc) + '</i>' : '') + '</button>'; }).join(''); }).join('') + '</div></div>' +
      '</div><label class="ns-f"><input type="checkbox" id="nexStartOn"' + (M.enabled() ? ' checked' : '') + '> 启动时显示开始页</label></div>';
    box.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    box.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true });
    box.addEventListener('change', function (e) { if (e.target.id === 'nexStartOn') M.setEnabled(e.target.checked); });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.getAttribute('data-a'), lab = b.getAttribute('data-lab'), tp = b.getAttribute('data-topo');
      if (a === 'close') { M.close(); M.lastAction = 'close'; }
      else if (a === 'new') { M.close(); if (T) T.create(); else NE.UI.clearAll(); libShow(); M.lastAction = 'new'; }
      else if (a === 'openfile') { M.close(); libShow(); var im = d.getElementById('libImp'); if (im) im.click(); M.lastAction = 'openfile'; }
      else if (a === 'manage') { M.close(); libShow(); if (T) T.open(); M.lastAction = 'manage'; }
      else if (tp) { M.close(); if (T) T.load(tp); libShow(); M.lastAction = 'topo'; }
      else if (lab) { M.close(); NE.UI.loadLab(lab); if (root.NEX_LIBHIDE && !NE.UI.current) root.NEX_LIBHIDE.hide(); M.lastAction = 'lab'; }
    });
    stage.appendChild(box);
    return true;
  };
  function addEntry() {
    var d = root.document; if (d.getElementById('nexStartBtn')) return true;
    var h = [].slice.call(d.querySelectorAll('.side .nex-colh')).filter(function (x) { return x.getAttribute('data-name') === '实验与拓扑'; })[0];
    if (!h) return false;
    var b = d.createElement('button'); b.id = 'nexStartBtn'; b.className = 'btn fn'; b.textContent = '开始页'; b.title = '打开开始页（新建 / 已保存的拓扑 / 样例）';
    b.onclick = function (e) { e.stopPropagation(); M.open(); };
    h.parentNode.appendChild(b);
    return true;
  }
  function style() {
    var d = root.document; if (d.getElementById('nexStartStyle')) return;
    var st = d.createElement('style'); st.id = 'nexStartStyle';
    st.textContent = '.nex-start{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--bg) 86%,transparent);backdrop-filter:blur(2px)}' +
      '.nex-start .ns-in{width:min(980px,94%);max-height:88%;display:flex;flex-direction:column;background:var(--bg2);color:var(--tx);border:1px solid var(--line);border-radius:12px;box-shadow:var(--sh-2);padding:14px 16px}' +
      '.nex-start .ns-h{display:flex;align-items:baseline;gap:10px;margin-bottom:10px}.nex-start .ns-h b{font-size:18px}.nex-start .ns-h span{color:var(--tx2);flex:1}.nex-start .ns-x{background:none;border:0;color:var(--tx2);font-size:20px;cursor:pointer}' +
      '.nex-start .ns-cols{display:grid;grid-template-columns:200px 1fr 1fr;gap:14px;min-height:0;overflow:hidden}.nex-start .ns-col{display:flex;flex-direction:column;min-height:0}.nex-start h4{margin:0 0 6px;font-size:13px;color:var(--tx2)}' +
      '.nex-start .ns-list{overflow:auto;max-height:52vh;display:flex;flex-direction:column;gap:4px}.nex-start .ns-g{font-size:12px;color:var(--tx3);margin:6px 0 2px}' +
      '.nex-start button.ns-big{display:block;width:100%;margin-bottom:8px;padding:12px;font-size:14px;text-align:left;background:var(--bg3);color:var(--tx);border:1px solid var(--line);border-radius:8px;cursor:pointer}.nex-start button.ns-big:hover{border-color:var(--cy)}' +
      '.nex-start .ns-link{background:none;border:0;color:var(--cy);cursor:pointer;text-align:left;padding:4px 0}' +
      '.nex-start .ns-item{display:flex;flex-direction:column;text-align:left;background:var(--bg3);color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:6px 8px;cursor:pointer}.nex-start .ns-item:hover{border-color:var(--cy)}.nex-start .ns-item i{font-style:normal;font-size:12px;color:var(--tx2)}' +
      '.nex-start .ns-empty{color:var(--tx3);font-size:13px}.nex-start .ns-f{margin-top:10px;font-size:12px;color:var(--tx2)}';
    d.head.appendChild(st);
  }
  function init() {
    var n = 0; style();
    (function t() {
      var UI = root.NE && root.NE.UI;
      if (!UI || !root.document.getElementById('stage') || !addEntry()) { if (n++ < 60) setTimeout(t, 100); return; }
      if (M.shouldShow({ enabled: M.enabled(), current: UI.current })) M.open();
    })();
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; return; }
  root.NEX_START = M;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
