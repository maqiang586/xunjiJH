/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：撤销历史持久化（NEX_HISTP）—— 小哈 2026-12-25（队列第 2 批之一）
 * ------------------------------------------------------------
 * 目的：刷新页面 / 重新打开同一个拓扑后，Ctrl+Z / Ctrl+Y 还能接着撤销、重做。
 * 只新增，不改引擎 / UI / topo_history.js：只用 NEX_HIST 的公开接口（depth / reset / canUndo / undo），不碰它的内部栈。
 *
 * 记录：引擎每次写本地存档（LS_KEY）后约 330ms（NEX_HIST 合并 300ms 之后），读 NEX_HIST.depth() 和当前存档，
 *   维护一份和 NEX_HIST 同步的「镜像」：snaps[0..n-1] 是从最早可撤销到最晚可重做的各个画布快照，p 是当前位置。
 *   新改动 → 截掉重做部分再追加；撤销 → p−1；重做 → p+1；历史被重置（换拓扑 / 清空）→ 只留当前。
 *   期间如果又有新的写入（还在 300ms 合并窗口里），这次不读，等最后一次写入之后再读，不会提前触发 NEX_HIST 的合并、不改变它的行为。
 *   模块开始记之前 NEX_HIST 里已有的步（页面初始化时产生）不持久化，只记之后的；对不上时从当前画布重新开始记，不写错的历史。
 * 保存：按拓扑分开存在 localStorage 的 nex-histp:<拓扑 id>（没有拓扑 id 时用 _），最多保留最近 3 个拓扑；
 *   每个拓扑最多 30 步、总大小不超过 1.5 MB（超出从最早的撤销步开始丢）；浏览器存储满了就只保留能放下的部分，不报错、不影响画布。
 * 另存：把当前画布存进图库（拓扑 id 从无到有）时 NEX_HIST 不清历史，镜像也跟着改到新 id 下继续记。
 * 恢复：页面载入或切换拓扑后，如果保存的记录里「当前那一步」和现在的画布一致（忽略平移缩放），
 *   就通过 NEX_HIST 的公开接口把历史重放回去：按顺序把各步写回存档并让 NEX_HIST 记下，再按重做步数调用 undo() 回到当前位置。
 *   画布内容最终和刷新前完全一样；不一致（画布在别处被改过）时不恢复，并删掉那条过期记录。
 *
 * 对外：NEX_HISTP = {
 *   status()        { key, steps, pos, bytes, restored, lastError }
 *   save()          立即保存当前镜像
 *   restore()       立即尝试按当前拓扑恢复；返回恢复的步数（0 = 没恢复）
 *   clear(key?)     删掉某个拓扑（默认当前）的保存记录
 *   limits          { maxSteps: 30, maxBytes: 1572864, maxTopos: 3 }
 * }
 * 依赖：NE.UI（LS_KEY / current / toast）、NEX_HIST（depth / reset / canUndo / undo）。
 */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc || root.NEX_HISTP) return;
  var PREFIX = 'nex-histp:', INDEX = 'nex-histp-index', LIM = { maxSteps: 30, maxBytes: 1572864, maxTopos: 3 };
  function U() { return root.NE && root.NE.UI; }
  function H() { return root.NEX_HIST; }
  function keyOf(raw) { try { var o = JSON.parse(raw); delete o.pan; delete o.time; delete o.exported; return JSON.stringify(o); } catch (e) { return raw; } }
  // 宽松比较：引擎载入后会给端口等补上缺省字段（如 dns:null、dhcpRelay:{enabled:false,servers:[]}），内容其实没变。
  //   去掉值为 null / false / 空串 / 空数组 / 空对象的键后再比，只用于「记录是否和当前画布是同一份」的判断。
  function canon(v) {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { var c = canon(v[k]); if (c === null || c === false || c === '' || (Array.isArray(c) && !c.length) || (c && typeof c === 'object' && !Array.isArray(c) && !Object.keys(c).length)) return; o[k] = c; }); return o; }
    return v;
  }
  function sameCanvas(a, b) { try { var x = JSON.parse(a), y = JSON.parse(b); [x, y].forEach(function (o) { delete o.pan; delete o.time; delete o.exported; }); return JSON.stringify(canon(x)) === JSON.stringify(canon(y)); } catch (e) { return a === b; } }
  function topoKey() { var u = U(); return (u && u.current) || '_'; }
  var rawGet = function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } };
  var M = { key: null, snaps: [], p: 0 }, lastWrite = 0, replaying = 0, restored = 0, lastError = null, booted = false, lastTopo = null;
  function readNow() { var u = U(); return u ? rawGet(u.LS_KEY) : null; }
  function setLS(k, v) { root.localStorage.setItem(k, v); }
  /* ---------------- 保存 ---------------- */
  function loadIndex() { try { return JSON.parse(rawGet(INDEX) || '[]') || []; } catch (e) { return []; } }
  function save() {
    if (!M.key || !M.snaps.length) return false;
    var snaps = M.snaps.slice(), p = M.p;
    while (snaps.length > LIM.maxSteps && p > 0) { snaps.shift(); p--; }
    while (snaps.length > LIM.maxSteps) snaps.pop();
    var body = function () { return JSON.stringify({ v: 1, p: p, snaps: snaps, ts: Date.now() }); }, s = body();
    while (s.length * 2 > LIM.maxBytes && snaps.length > 1) { if (p > 0) { snaps.shift(); p--; } else snaps.pop(); s = body(); }
    for (var tries = 0; tries < 6; tries++) {
      try {
        setLS(PREFIX + M.key, s);
        var idx = loadIndex().filter(function (k) { return k !== M.key; }); idx.unshift(M.key);
        idx.slice(LIM.maxTopos).forEach(function (k) { try { root.localStorage.removeItem(PREFIX + k); } catch (e) {} });
        setLS(INDEX, JSON.stringify(idx.slice(0, LIM.maxTopos)));
        lastError = null; return true;
      } catch (e) {
        lastError = 'quota'; if (snaps.length <= 1) break;
        if (p > 0) { snaps.splice(0, Math.max(1, Math.floor(p / 2))); p = Math.max(0, p - Math.max(1, Math.floor(p / 2))); } else snaps.splice(1);
        if (p >= snaps.length) p = snaps.length - 1; s = body();
      }
    }
    return false;
  }
  /* ---------------- 记录（镜像 NEX_HIST） ---------------- */
  // base：镜像开始之前 NEX_HIST 里已有、本模块没见过的撤销步数（例如页面初始化时引擎写存档产生的步）。
  //   这些步不持久化（拿不到它们的快照）；镜像只覆盖 base 之后的部分，du = depth.undo − base 是镜像里的位置。
  function resetMirror(now, base) { M = { key: topoKey(), snaps: now != null ? [now] : [], p: 0, base: base || 0 }; }
  function observe() {
    if (replaying || !booted || !H() || !H().depth) return;
    if (Date.now() - lastWrite < 320) return;          // 还在 NEX_HIST 的合并窗口里：不读 depth（它会提前合并）
    var k = topoKey();
    if (k !== lastTopo) { lastTopo = k; setTimeout(function () { onTopo(k); }, 650); return; }   // 拓扑 id 变了：等 NEX_HIST 的换拓扑检查（每 400ms）跑过再判断
    if (M.key && M.key !== k) return;                   // 换拓扑还没处理完（onTopo 等着跑）：这时不能写，免得盖掉新拓扑的记录
    var d = H().depth(), now = readNow(); if (now == null) return;
    step(d, now); save();
  }
  function step(d, now) {
    var n = M.snaps.length, p = M.p, du = d.undo - (M.base || 0);
    if (!n || M.key !== topoKey() || (d.undo === 0 && d.redo === 0)) { resetMirror(now, 0); return; }
    if (d.redo === 0 && du === p + 1) { M.snaps = M.snaps.slice(0, p + 1); M.snaps.push(now); M.p = p + 1; return; }      // 新改动
    if (du === p - 1 && p > 0) { M.p = p - 1; M.snaps[M.p] = now; return; }                                                // 撤销
    if (du === p + 1 && d.redo > 0) { if (p + 1 < n) M.snaps[p + 1] = now; else M.snaps.push(now); M.p = p + 1; return; } // 重做
    if (du === p) {                                                                                                        // 位置没变
      if (d.redo === 0 && p === n - 1 && keyOf(now) !== keyOf(M.snaps[p])) { M.snaps.shift(); M.snaps.push(now); }        // 到 60 步上限，最早一步被挤掉
      else M.snaps[p] = now;
      return;
    }
    resetMirror(now, d.undo); M.desync = true;          // 对不上（例如撤销到了镜像开始之前）：从当前重新记
  }
  // 拓扑 id 变了有两种情况：
  //   1) 把当前画布另存进图库（id 从无到有）——NEX_HIST 不重置历史：镜像跟着改名，继续记（另存时多出的一步照常追加）；
  //   2) 载入 / 新建 / 另存为别的拓扑（原来已有 id）——NEX_HIST 会重置：按新 id 尝试恢复它的历史（restore 自己会先 reset 再重放）。
  function onTopo(k) {
    if (topoKey() !== k || replaying) return;
    var d = H().depth();
    if (M.key === '_' && (d.undo || d.redo) && M.snaps.length) {
      var old = M.key; M.key = k; var now = readNow(); if (now != null) step(d, now);
      save(); if (old && old !== k) { try { root.localStorage.removeItem(PREFIX + old); } catch (e) {} }
      return;
    }
    restore();
  }
  /* ---------------- 恢复（通过 NEX_HIST 公开接口重放） ---------------- */
  function restore() {
    var h = H(), u = U(); if (!h || !h.reset || !u) return 0;
    var k = topoKey(), raw = rawGet(PREFIX + k), now = readNow();
    lastTopo = k;
    if (!raw || now == null) { resetMirror(now, h.depth().undo); save(); return 0; }
    var rec; try { rec = JSON.parse(raw); } catch (e) { rec = null; }
    if (!rec || !Array.isArray(rec.snaps) || !rec.snaps.length || rec.p == null || rec.p >= rec.snaps.length || !sameCanvas(rec.snaps[rec.p], now)) {
      try { root.localStorage.removeItem(PREFIX + k); } catch (e) {}
      resetMirror(now, h.depth().undo); save(); return 0;
    }
    if (rec.snaps.length === 1) { var d1 = h.depth(); M = { key: k, snaps: rec.snaps.slice(), p: 0, base: d1.undo }; return 0; }
    replaying++;
    var toast = u.toast; u.toast = function () {};       // 重放时不弹「已撤销」之类的提示
    try {
      setLS(u.LS_KEY, rec.snaps[0]); h.reset();
      for (var i = 1; i < rec.snaps.length; i++) { setLS(u.LS_KEY, rec.snaps[i]); h.canUndo(); }
      var back = rec.snaps.length - 1 - rec.p;
      if (back > 0) { for (var j = 0; j < back; j++) h.undo(); }
      else { setLS(u.LS_KEY, now); h.canUndo(); }       // 存档写回刷新前的原样（只差平移缩放，不算新步）
      var d = h.depth();
      M = { key: k, snaps: rec.snaps.slice(), p: rec.p, base: 0 };
      restored = d.undo + d.redo;
    } catch (e) { lastError = 'restore'; restored = 0; resetMirror(readNow()); }
    finally { u.toast = toast; replaying--; lastWrite = 0; }
    if (restored && u.toast) u.toast('已恢复撤销历史：可撤销 ' + M.p + ' 步' + (M.snaps.length - 1 - M.p ? '，可重做 ' + (M.snaps.length - 1 - M.p) + ' 步' : ''));
    return restored;
  }
  function clear(key) { key = key || topoKey(); try { root.localStorage.removeItem(PREFIX + key); } catch (e) {} var idx = loadIndex().filter(function (k) { return k !== key; }); try { setLS(INDEX, JSON.stringify(idx)); } catch (e) {} if (key === M.key) resetMirror(readNow()); }
  /* ---------------- 接线：在存档写入这一层观察（叠在 NEX_HIST 的包装外面，原样调用它） ---------------- */
  function hook() {
    var u = U(), SP = root.Storage && root.Storage.prototype; if (!u || !u.LS_KEY || !SP || !H() || !H().depth) return false;
    if (SP.__nexHistP) return true;
    SP.__nexHistP = true;
    var prev = SP.setItem;
    SP.setItem = function (k, v) {
      var r = prev.apply(this, arguments);
      try { var uu = U(); if (!replaying && uu && k === uu.LS_KEY) { lastWrite = Date.now(); setTimeout(observe, 330); } } catch (e) {}
      return r;
    };
    return true;
  }
  (function boot(n) {
    if (!hook()) { if (n < 120) setTimeout(function () { boot(n + 1); }, 80); return; }
    // NEX_HIST 的「换拓扑就重置」检查每 400ms 一次：等它稳定后再恢复
    setTimeout(function () { booted = true; restore(); }, 900);
    setInterval(function () { if (booted && !replaying && topoKey() !== lastTopo && Date.now() - lastWrite > 320) { var k = topoKey(); lastTopo = k; setTimeout(function () { onTopo(k); }, 650); } }, 500);
  })(0);
  root.NEX_HISTP = {
    status: function () { var s = rawGet(PREFIX + (M.key || topoKey())); return { key: M.key, steps: M.snaps.length, pos: M.p, bytes: s ? s.length * 2 : 0, restored: restored, lastError: lastError, desync: !!M.desync }; },
    save: save, restore: restore, clear: clear, limits: LIM, _observe: observe
  };
})(typeof window !== 'undefined' ? window : this);
