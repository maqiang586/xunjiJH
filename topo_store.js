/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块五：拓扑图库（我的拓扑）
 * ------------------------------------------------------------
 * 把画布（设备、连线、配置、注释、分区框、视角）存成带名字、带备注的拓扑，数量不限，存在本机浏览器里：
 *   - 存储：IndexedDB（容量大，基本不受限）；浏览器不支持时退回 localStorage。刷新不丢。
 *     老版本存在 localStorage「nex-topos-v1」里的拓扑首次打开时自动搬进图库。
 *   - 当前拓扑：从图库打开 / 新建 / 导入的那一份是「当前拓扑」，画布上的改动自动写回它（左栏高亮）。
 *     载入实训实验、清空画布会脱离当前拓扑，不会误改图库里的那份。
 *   - 导入：.nettopo.json（可一次多个文件、一个文件多份）进图库；华为 / 思科 / H3C 配置文本导到画布后也自动收进图库。
 *   - 每份可改名、写备注、删除、导出；内置的「现网拓扑」也列在弹窗里。
 * 左栏「拓扑图库」区：列表（当前那份高亮）+ 新建 / 导入 / 管理；完整管理在弹窗里。
 */
(function (root) {
  var NE = root.NE, UI = NE && NE.UI;
  if (!UI) return;
  var OLD_KEY = 'nex-topos-v1', LS_KEY = 'nex-topolib-v2', CUR_KEY = 'nex-topo-current';
  var DB_NAME = 'nex-topolib', STORE = 'topos';
  var doc = document;
  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function now() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function uid() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* 导入的 JSON 会进入长期图库并恢复到 DOM；先限定格式、规模和关键结构，再存入图库。 */
  var MAX_IMPORT_CHARS = 8 * 1024 * 1024, MAX_DEVICES = 256, MAX_PORTS = 512, MAX_CABLES = 2048;
  var DEVICE_KEYS = ('id key model type vendor l2only hostname x y ports vlans vlanifs subifs routes acl aclBindings portGroups natAddrGroups natSessions dhcp ospf rip stp ipv6Enabled telnetServer sshServer aaa vty staticMac netconf savedConfig lastSaved logs services dnsRecords httpLogs os dnsZone fs zones securityPolicies fwSessions vrrp ipsec vlanMeta cli __vrp __evq __ipConflictWith __ok _mac arp bootAt bootFile cfgBoot cfgBootUsed cfgFiles cisco cmdHistory httpRoot nextBackup nextStartup ospfActiveIfaces ospfNeighbors ospfadj ripActiveIfaces ripAdvertisedIfaces ripNeighbors savedFile stpIsRoot stpState syslog xcfg loopbacks icmp').split(' ');
  var PORT_KEYS = ('id name kind mode role speed shutdown vlan allowedVlans ip mask desc trunkId stpEdged bpduProtect portSec dhcpSelect dhcp gateway nat natServers ipv6 cableId dns dhcpRelay errDown duplex mtu mac optic').split(' ');
  var CABLE_KEYS = ('id aDeviceId aPortId bDeviceId bPortId down fault netq').split(' ');
  function plain(o) { return !!o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype; }
  function hasOnly(o, allowed) { return plain(o) && Object.keys(o).every(function (k) { return allowed.indexOf(k) >= 0; }); }
  function safeTree(v, depth) {
    if (depth > 24) return false;
    if (v == null || typeof v === 'boolean') return true;
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string') return v.length <= 1024 * 1024;
    if (Array.isArray(v)) return v.length <= 20000 && v.every(function (x) { return safeTree(x, depth + 1); });
    if (!plain(v)) return false;
    var keys = Object.keys(v);
    if (keys.length > 256) return false;
    return keys.every(function (k) {
      return k.length > 0 && k.length <= 128 && !/^(?:__proto__|prototype|constructor)$/i.test(k) && !/^on[a-z]/i.test(k) && safeTree(v[k], depth + 1);
    });
  }
  function validId(v) { return typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v); }
  function validText(v, max, allowEmpty) { return typeof v === 'string' && v.length <= max && (allowEmpty || !!v.trim()); }
  function validIp(v) { return v == null || (typeof v === 'string' && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(v) && v.split('.').every(function (x) { return +x <= 255; })); }
  function validIpv6Config(v) {
    if (v == null) return true;
    function address(s, optional) { return optional && s == null || (validText(s, 80, false) && /^[0-9a-f:.]+$/i.test(s) && s.indexOf(':') >= 0); }
    return plain(v) && hasOnly(v, ['addr', 'prefix', 'gw']) && address(v.addr, false) && Number.isInteger(v.prefix) && v.prefix >= 0 && v.prefix <= 128 && address(v.gw, true);
  }
  function validCoord(v) { return v === undefined || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1000000); }
  function validColor(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v); }
  function validSnapshot(data) {
    if (!hasOnly(data, ['devices', 'cables', 'labels', 'zones', 'seq', 'pan']) || !safeTree(data, 0)) return false;
    if (!Array.isArray(data.devices) || data.devices.length < 1 || data.devices.length > MAX_DEVICES) return false;
    var devIds = Object.create(null), portRefs = Object.create(null), cableRefs = Object.create(null);
    for (var i = 0; i < data.devices.length; i++) {
      var d = data.devices[i], tpl = d && NE.TEMPLATES && NE.TEMPLATES[d.key];
      if (!hasOnly(d, DEVICE_KEYS) || !tpl || !validId(d.id) || devIds[d.id] || d.type !== tpl.type || d.vendor !== tpl.vendor || d.model !== tpl.model) return false;
      if (!validText(d.hostname, 128, false) || !validCoord(d.x) || !validCoord(d.y) || !Array.isArray(d.ports) || !d.ports.length || d.ports.length > MAX_PORTS) return false;
      if (d.__evq != null && (!Array.isArray(d.__evq) || d.__evq.length > 60 || !d.__evq.every(function (line) { return validText(line, 2048, true); }))) return false;
      if (d.__ipConflictWith != null && !validText(d.__ipConflictWith, 96, true) || d.__ok != null && typeof d.__ok !== 'boolean') return false;
      devIds[d.id] = true;
      for (var j = 0; j < d.ports.length; j++) {
        var p = d.ports[j];
        if (!hasOnly(p, PORT_KEYS) || !validId(p.id) || portRefs[p.id] || !validText(p.name, 96, false) || !/^[A-Za-z0-9][A-Za-z0-9./-]{0,95}$/.test(p.name)) return false;
        if (['RJ45', 'SFP', 'COMBO'].indexOf(p.kind) < 0 || ['access', 'trunk', 'hybrid', 'routed'].indexOf(p.mode) < 0) return false;
        if (!validIp(p.ip) || (p.mask != null && (!Number.isInteger(p.mask) || p.mask < 0 || p.mask > 32))) return false;
        if (p.dhcp != null && typeof p.dhcp !== 'boolean' || !validIp(p.gateway) || !validIpv6Config(p.ipv6)) return false;
        if (p.cableId != null && !validId(p.cableId)) return false;
        portRefs[p.id] = { deviceId: d.id, cableId: p.cableId };
      }
    }
    if (!Array.isArray(data.cables) || data.cables.length > MAX_CABLES) return false;
    for (var c = 0; c < data.cables.length; c++) {
      var cb = data.cables[c], a = cb && portRefs[cb.aPortId], b = cb && portRefs[cb.bPortId];
      if (!hasOnly(cb, CABLE_KEYS) || !validId(cb.id) || cableRefs[cb.id] || !validId(cb.aDeviceId) || !validId(cb.bDeviceId) || cb.aDeviceId === cb.bDeviceId) return false;
      if (!a || !b || a.deviceId !== cb.aDeviceId || b.deviceId !== cb.bDeviceId || a.cableId !== cb.id || b.cableId !== cb.id) return false;
      if (cb.netq != null && (!plain(cb.netq) || !hasOnly(cb.netq, ['delay', 'jitter', 'loss']) || Object.keys(cb.netq).some(function (k) { return typeof cb.netq[k] !== 'number' || !Number.isFinite(cb.netq[k]) || cb.netq[k] < 0 || cb.netq[k] > (k === 'loss' ? 100 : 10000); }))) return false;
      if (cb.fault != null && typeof cb.fault !== 'string' && cb.fault !== true) return false;
      if (cb.down != null && typeof cb.down !== 'boolean') return false;
      cableRefs[cb.id] = true;
    }
    if (Object.keys(portRefs).some(function (id) { var p = portRefs[id]; return p.cableId != null && !cableRefs[p.cableId]; })) return false;
    if (data.labels != null) {
      if (!Array.isArray(data.labels) || data.labels.length > 1000 || !data.labels.every(function (l) { return hasOnly(l, ['id', 'x', 'y', 'text', 'color']) && validId(l.id) && validCoord(l.x) && validCoord(l.y) && validText(l.text, 4096, true) && validColor(l.color); })) return false;
    }
    if (data.zones != null) {
      if (!Array.isArray(data.zones) || data.zones.length > 500 || !data.zones.every(function (z) { return hasOnly(z, ['id', 'x', 'y', 'w', 'h', 'name', 'color']) && validId(z.id) && [z.x, z.y, z.w, z.h].every(function (n) { return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1000000; }) && z.w >= 80 && z.h >= 60 && validText(z.name, 128, true) && validColor(z.color); })) return false;
    }
    if (data.pan != null && (!hasOnly(data.pan, ['x', 'y', 's']) || !['x', 'y', 's'].every(function (k) { return typeof data.pan[k] === 'number' && Number.isFinite(data.pan[k]); }) || data.pan.s < 0.2 || data.pan.s > 2.6)) return false;
    if (data.seq != null && (!plain(data.seq) || Object.keys(data.seq).length > 128 || Object.keys(data.seq).some(function (k) { return !/^[A-Za-z0-9_-]{1,32}$/.test(k) || !Number.isInteger(data.seq[k]) || data.seq[k] < 0; }))) return false;
    return true;
  }

  /* ======================= 存储 ======================= */
  var LIB = [], db = null, ready = false, readyFns = [];
  function sortLib() { LIB.sort(function (a, b) { return (b.order || 0) - (a.order || 0); }); }
  function lsLoadInfo() {
    try {
      var raw = localStorage.getItem(LS_KEY), data = JSON.parse(raw || '[]');
      return { items: Array.isArray(data) ? data : [], valid: Array.isArray(data) };
    } catch (e) { return { items: [], valid: false }; }
  }
  function lsLoad() { return lsLoadInfo().items; }
  function lsSave(force) { if (db && !force) return true; try { localStorage.setItem(LS_KEY, JSON.stringify(LIB)); return true; } catch (e) { UI.toast && UI.toast('浏览器存储满了：先导出几个拓扑再删掉', 'bad'); return false; } }
  // 写 IndexedDB：同一轮里的多次改动合并成一个事务（一次导入多个、批量保存时更快、更不容易在刷新时丢）
  var queue = Object.create(null), qTimer = null, flushing = false, queueSeq = 0, removeAfterCommit = Object.create(null);
  function scheduleFlush(delay) { if (db && !qTimer) qTimer = setTimeout(flush, delay || 0); }
  function removeCommittedSources() {
    if (flushing || Object.keys(queue).length) return;
    Object.keys(removeAfterCommit).forEach(function (key) { try { localStorage.removeItem(key); delete removeAfterCommit[key]; } catch (e) {} });
  }
  function deferRemoval(key) { removeAfterCommit[key] = true; removeCommittedSources(); }
  function flushFailed(error) {
    flushing = false;
    // IndexedDB 事务未提交时保留 queue；同步写一份回退副本，重试留给下一次改动或 pagehide。
    removeAfterCommit[LS_KEY] = true;
    var saved = lsSave(true);
    UI.toast && UI.toast(saved ? '拓扑暂存到浏览器本地缓存，IndexedDB 写入失败' : '拓扑保存失败：' + (error && error.message || '存储不可用'), 'bad');
  }
  function flush() {
    qTimer = null; if (!db || flushing) return;
    var ids = Object.keys(queue); if (!ids.length) return;
    var batch = Object.create(null), settled = false;
    ids.forEach(function (id) { batch[id] = queue[id]; });
    flushing = true;
    try {
      var tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
      ids.forEach(function (id) { var item = batch[id]; if (item.value === null) st.delete(id); else st.put(item.value); });
      tx.oncomplete = function () {
        if (settled) return; settled = true; flushing = false;
        ids.forEach(function (id) { if (queue[id] === batch[id]) delete queue[id]; });
        if (Object.keys(queue).length) scheduleFlush(0); else removeCommittedSources();
      };
      tx.onabort = function () { if (!settled) { settled = true; flushFailed(tx.error); } };
    } catch (e) { if (!settled) { settled = true; flushFailed(e); } }
  }
  function put(t) { if (!db) return lsSave(); queue[t.id] = { value: t, seq: ++queueSeq }; scheduleFlush(0); return true; }
  function del(id) { if (!db) return lsSave(); queue[id] = { value: null, seq: ++queueSeq }; scheduleFlush(0); return true; }
  root.addEventListener('pagehide', function () {
    if (qTimer) clearTimeout(qTimer);
    qTimer = null;
    if (Object.keys(queue).length) { flush(); if (Object.keys(queue).length) { removeAfterCommit[LS_KEY] = true; lsSave(true); } }
  });
  function migrateOld() {
    var old; try { old = JSON.parse(localStorage.getItem(OLD_KEY) || 'null'); } catch (e) { old = null; }
    if (!Array.isArray(old) || !old.length) return;
    var base = Date.now(), queued = false, ok = true;
    old.forEach(function (t, i) { if (!LIB.some(function (x) { return x.id === t.id; })) { t.note = t.note || ''; t.order = base - i; LIB.push(t); if (db) { put(t); queued = true; } else if (!put(t)) ok = false; } });
    if (db && queued) deferRemoval(OLD_KEY);
    else if (db && !queued) { try { localStorage.removeItem(OLD_KEY); } catch (e) {} }
    else if (!db && ok) { try { localStorage.removeItem(OLD_KEY); } catch (e) {} }
  }
  function boot() {
    var done = function () {
      migrateOld(); sortLib(); ready = true;
      try { UI.current = localStorage.getItem(CUR_KEY) || null; } catch (e) {}
      if (UI.current && !get(UI.current)) setCurrent(null);
      readyFns.splice(0).forEach(function (f) { try { f(); } catch (e) {} });
      renderSide();
    };
    if (!root.indexedDB) { LIB = lsLoad(); return done(); }
    var rq;
    try { rq = root.indexedDB.open(DB_NAME, 1); } catch (e) { LIB = lsLoad(); return done(); }
    rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE, { keyPath: 'id' }); };
    rq.onerror = function () { LIB = lsLoad(); done(); };
    rq.onsuccess = function () {
      db = rq.result;
      var all = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      all.onsuccess = function () {
        LIB = all.result || [];
        // localStorage 退回模式下存过的，也并进来
        var fallbackInfo = lsLoadInfo(), merged = false;
        fallbackInfo.items.forEach(function (t) {
          var at = LIB.findIndex(function (x) { return x.id === t.id; });
          if (at < 0) LIB.push(t); else LIB[at] = t;
          put(t); merged = true;
        });
        if (merged) deferRemoval(LS_KEY);
        else if (fallbackInfo.valid) { try { localStorage.removeItem(LS_KEY); } catch (e) {} }
        done();
      };
      all.onerror = function () { LIB = lsLoad(); db = null; done(); };
    };
  }
  function whenReady(f) { if (ready) f(); else readyFns.push(f); }

  function list() { return LIB.slice(); }
  function get(id) { return LIB.filter(function (x) { return x.id === id; })[0] || null; }
  function setCurrent(id) {
    UI.current = id || null;
    try { if (id) localStorage.setItem(CUR_KEY, id); else localStorage.removeItem(CUR_KEY); } catch (e) {}
    renderSide();
  }

  /** 当前画布的快照（和自动保存用同一份结构） */
  function snapshot() {
    var ok = true;
    muted++; try { ok = UI.persist() !== false; } catch (e) { ok = false; } finally { muted--; }
    if (!ok) { UI.toast && UI.toast('画布写入浏览器存储失败，未使用旧快照保存', 'bad'); return null; }
    try { return localStorage.getItem(UI.LS_KEY) || null; } catch (e) { UI.toast && UI.toast('无法读取刚写入的画布快照', 'bad'); return null; }
  }
  function summary(data) {
    try { var o = JSON.parse(data); return { devices: (o.devices || []).length, cables: (o.cables || []).length }; } catch (e) { return { devices: 0, cables: 0 }; }
  }
  function uniqName(name, skipId) {
    var n = name, k = 2;
    while (LIB.some(function (t) { return t.name === n && t.id !== skipId; })) n = name + '（' + (k++) + '）';
    return n;
  }
  function add(name, data, note, time) {
    var s = summary(data);
    var t = { id: uid(), name: uniqName(name || '未命名拓扑'), note: note || '', time: time || now(), devices: s.devices, cables: s.cables, data: data, order: Date.now() + Math.random() };
    LIB.unshift(t);
    return put(t) ? t : null;
  }

  function saveCurrent(name, note) {
    if (!NE.Net.devices.length) { UI.toast('画布是空的，先搭点东西再保存', 'bad'); return null; }
    var data = snapshot(); if (data == null) return null;
    var t = add(name || '未命名拓扑', data, note);
    if (t) setCurrent(t.id);
    return t;
  }
  function overwrite(id) {
    var t = get(id); if (!t) return;
    var data = snapshot(); if (data == null) return false;
    t.data = data; var s = summary(t.data); t.devices = s.devices; t.cables = s.cables; t.time = now();
    put(t); renderSide(); return true;
  }
  /** 新建：空画布 + 图库里一份新的空拓扑，设为当前 */
  function create(name) {
    var go = function () {
      if (UI.current && !overwrite(UI.current)) return null;
      UI.clearAll();
      var data = snapshot(); if (data == null) return null;
      var t = add(name || '新拓扑 ' + (LIB.length + 1), data, '');
      if (t) { setCurrent(t.id); UI.toast('已新建：' + t.name + '（改动会自动存进图库）', 'good'); }
      return t;
    };
    return go();
  }
  function load(id) {
    var t = get(id);
    if (!t) return;
    var snap;
    try { snap = JSON.parse(t.data); } catch (e) { snap = null; }
    if (!validSnapshot(snap)) { UI.toast('这份拓扑结构无效，未载入', 'bad'); return false; }
    var previousRaw = null, previousCurrent = UI.current;
    try {
      if (UI.persist() === false) { UI.toast('当前画布无法保存，未打开另一份拓扑', 'bad'); return false; }
      previousRaw = localStorage.getItem(UI.LS_KEY);
    } catch (e) { UI.toast('无法保护当前画布，未打开另一份拓扑', 'bad'); return false; }
    UI.clearAll();
    try { localStorage.setItem(UI.LS_KEY, t.data); }
    catch (e) {
      if (previousRaw != null) {
        try { localStorage.setItem(UI.LS_KEY, previousRaw); } catch (restoreError) {}
        if (UI.restore()) { NE.recomputeOspf && NE.recomputeOspf(); NE.recomputeRip && NE.recomputeRip(); NE.recomputeStp && NE.recomputeStp(); UI.render(); if (previousCurrent) setCurrent(previousCurrent); }
      }
      UI.toast('浏览器存储空间不足，未打开拓扑', 'bad'); return false;
    }
    if (!UI.restore()) { UI.toast('这份拓扑读不出来', 'bad'); return false; }
    NE.recomputeOspf && NE.recomputeOspf(); NE.recomputeRip && NE.recomputeRip(); NE.recomputeStp && NE.recomputeStp();
    muted++; try { UI.persist(); } finally { muted--; }
    UI.render();
    setTimeout(function () { UI.fitView && UI.fitView(); }, 60);
    setCurrent(t.id);
    UI.toast('已打开：' + t.name, 'good');
    return true;
  }
  function rename(id, name) { var t = get(id); if (!t || !name) return; t.name = uniqName(name, id); put(t); renderSide(); }
  function setNote(id, note) { var t = get(id); if (!t) return; t.note = String(note || ''); put(t); renderSide(); }
  function remove(id) {
    LIB = LIB.filter(function (x) { return x.id !== id; }); del(id);
    if (UI.current === id) setCurrent(null); else renderSide();
  }

  /* ---------- 当前拓扑自动写回（画布改动 → 图库里那份） ---------- */
  var muted = 0, autoT = null;
  var rawPersist = UI.persist;
  UI.persist = function () {
    var r = rawPersist.apply(this, arguments);
    if (r === false) return false;
    if (!muted && UI.current && ready) {
      clearTimeout(autoT);
      autoT = setTimeout(function () { var t = get(UI.current), d = ''; if (t) { try { d = localStorage.getItem(UI.LS_KEY) || ''; } catch (e) { return; } if (d && d !== t.data) { t.data = d; var s = summary(d); t.devices = s.devices; t.cables = s.cables; t.time = now(); put(t); renderSide(); } } }, 400);
    }
    return r;
  };
  // 载入实训实验 / 清空画布（都会走引擎的 clearAll）：脱离当前拓扑，不去改图库里那份
  UI.onClearAll = function () { clearTimeout(autoT); if (UI.current) setCurrent(null); };
  // 配置文本导入到画布后，也收进图库
  var rawImportCfg = UI.importConfigText;
  if (typeof rawImportCfg === 'function') {
    UI.importConfigText = function (text, fname) {
      var r = rawImportCfg.apply(this, arguments);
      setTimeout(function () {
        if (!NE.Net.devices.length) return;
        var data = snapshot(); if (data == null) return;
        var t = add((fname || '导入的配置').replace(/\.(txt|cfg|log|conf)$/i, ''), data, '从配置文本导入');
        if (t) setCurrent(t.id);
      }, 50);
      return r;
    };
  }

  function download(name, text) {
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    doc.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function fileName(n) { return String(n).replace(/[\\/:*?"<>|]/g, '_') + '.nettopo.json'; }
  function pack(items) {
    return JSON.stringify({ format: 'nex-topo', version: 2, exported: now(), topologies: items.map(function (t) { return { name: t.name, note: t.note || '', time: t.time, data: JSON.parse(t.data) }; }) }, null, 1);
  }
  function exportOne(id) { var t = get(id); if (t) download(fileName(t.name), pack([t])); }
  function exportAll() { if (!LIB.length) { UI.toast('图库里还没有拓扑', 'bad'); return; } download('我的拓扑（' + LIB.length + ' 个）.nettopo.json', pack(LIB)); }
  function exportCurrent(name) {
    if (!NE.Net.devices.length) { UI.toast('画布是空的', 'bad'); return; }
    var d = snapshot(); if (d == null) return;
    download(fileName(name || '当前拓扑'), pack([{ name: name || '当前拓扑', note: '', time: now(), data: d }]));
  }

  /** 导入：拓扑文件加进图库；设备配置文本（华为/思科/H3C）导到画布并收进图库 */
  function importText(text, fname, quiet) {
    text = String(text == null ? '' : text);
    if (text.length > MAX_IMPORT_CHARS) { if (!quiet) UI.toast('导入文件超过大小限制', 'bad'); return null; }
    var obj = null;
    try { obj = JSON.parse(text); } catch (e) { obj = null; }
    if (plain(obj) && (obj.format === 'nex-topo' || Object.prototype.hasOwnProperty.call(obj, 'topologies') || Object.prototype.hasOwnProperty.call(obj, 'devices'))) {
      var items;
      if (Object.prototype.hasOwnProperty.call(obj, 'topologies')) {
        if (!hasOnly(obj, ['format', 'version', 'exported', 'topologies']) || obj.format !== 'nex-topo' || !Number.isInteger(obj.version) || obj.version < 1 || obj.version > 2 || !Array.isArray(obj.topologies) || obj.topologies.length > 100) {
          if (!quiet) UI.toast('拓扑文件格式无效，未导入', 'bad'); return null;
        }
        items = obj.topologies;
      } else {
        items = [{ name: (fname || '导入的拓扑').replace(/\.nettopo\.json$|\.json$/i, ''), data: obj }];
      }
      if (!items.length) { if (!quiet) UI.toast('文件里没有可用的拓扑', 'bad'); return null; }
      var prepared = [];
      for (var ix = 0; ix < items.length; ix++) {
        var it = items[ix];
        if (!hasOnly(it, ['name', 'note', 'time', 'data']) || !validText(it.name, 128, false) || (it.note != null && !validText(it.note, 4096, true)) || (it.time != null && !validText(it.time, 40, true)) || it.data == null) {
          if (!quiet) UI.toast('拓扑条目字段无效，未导入', 'bad'); return null;
        }
        var dataObj = it.data;
        if (typeof dataObj === 'string') {
          if (dataObj.length > MAX_IMPORT_CHARS) { if (!quiet) UI.toast('拓扑数据超过大小限制，未导入', 'bad'); return null; }
          try { dataObj = JSON.parse(dataObj); } catch (e) { dataObj = null; }
        }
        if (!validSnapshot(dataObj)) { if (!quiet) UI.toast('拓扑数据结构无效，未导入', 'bad'); return null; }
        prepared.push({ name: it.name, note: it.note || '', time: it.time, data: JSON.stringify(dataObj) });
      }
      var added = [];
      prepared.slice().reverse().forEach(function (it) {
        var t = add(it.name, it.data, it.note, it.time); if (t) added.unshift(t);
      });
      renderSide();
      if (!quiet) {
        if (added.length === 1) load(added[0].id);
        UI.toast(added.length ? '已导入 ' + added.length + ' 个拓扑到图库' + (added.length === 1 ? '并打开' : '') : '文件里没有可用的拓扑', added.length ? 'good' : 'bad');
      }
      return added.length ? 'list' : null;
    }
    UI.closeModal();
    UI.importConfigText(text, fname);
    return 'config';
  }
  /** 选文件导入（可多选）：多个拓扑文件都进图库；只有一份时直接打开 */
  function pickFile(after) {
    var inp = doc.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.json,.txt,.cfg,.log,.conf,text/plain,application/json';
    inp.onchange = function () {
      var fs = Array.prototype.slice.call(inp.files || []); if (!fs.length) return;
      var texts = [], left = fs.length;
      fs.forEach(function (f, i) {
        var r = new FileReader();
        r.onload = function () {
          texts[i] = { t: String(r.result || ''), n: f.name };
          if (--left) return;
          if (texts.length === 1) { var k = importText(texts[0].t, texts[0].n); if (k === 'list' && after) after(); return; }
          var n0 = LIB.length, cfgs = [];
          texts.forEach(function (x) { if (importText(x.t, x.n, true) !== 'list' && !/^\s*[{[]/.test(x.t)) cfgs.push(x); });
          // 多个配置文本：逐个导到画布再存一份（每个文件一份拓扑）
          cfgs.forEach(function (x) { UI.clearAll(); rawImportCfg.call(UI, x.t, x.n); if (NE.Net.devices.length) { var data = snapshot(); if (data != null) add(x.n.replace(/\.(txt|cfg|log|conf)$/i, ''), data, '从配置文本导入'); } });
          renderSide();
          UI.toast('已导入 ' + (LIB.length - n0) + ' 个拓扑到图库', 'good');
          if (after) after();
        };
        r.readAsText(f, 'utf-8');
      });
    };
    inp.click();
  }

  /* ======================= 弹窗：完整管理 ======================= */
  function open() {
    var a = list();
    var builtins = (NE.LABS || []).filter(function (l) { return l.group === 'site'; });
    var rows = a.map(function (t) {
      var cur = UI.current === t.id;
      return '<div class="tps-row' + (cur ? ' cur' : '') + '" data-id="' + t.id + '">' +
        '<div class="tps-main"><div class="tps-l1"><input class="tps-name" value="' + esc(t.name) + '" title="点这里改名，回车保存">' + (cur ? '<span class="tps-cur">当前</span>' : '') + '</div>' +
        '<span class="tps-meta">' + t.devices + ' 台设备 · ' + t.cables + ' 根线 · ' + esc(t.time) + '</span>' +
        '<textarea class="tps-note" rows="1" placeholder="备注：用途、版本、注意事项…">' + esc(t.note || '') + '</textarea></div>' +
        '<div class="tps-ops"><button class="btn primary" data-op="load">' + (cur ? '重新打开' : '打开') + '</button><button class="btn" data-op="over" title="用当前画布覆盖这份">覆盖保存</button>' +
        '<button class="btn" data-op="exp">导出</button><button class="btn ghost" data-op="del">删除</button></div></div>';
    }).join('') || '<div class="tps-empty">图库还是空的。点「新建」开一张空白拓扑，或把当前画布起个名字保存，或从文件导入。</div>';
    var bi = builtins.map(function (l) {
      return '<div class="tps-row"><div class="tps-main"><span class="tps-bname">' + esc(l.name) + '</span><span class="tps-meta">内置 · ' + esc(l.desc || '') + '</span></div>' +
        '<div class="tps-ops"><button class="btn primary" data-lab="' + l.id + '">载入</button></div></div>';
    }).join('');
    var html = '<div class="mh">' + (UI.LOGO_TAG || '') + '<h2>拓扑图库</h2><button class="btn" id="tpsClose">关闭</button></div>' +
      '<div class="mb">' +
      '<div class="tps-save"><input id="tpsNew" placeholder="给当前画布起个名字，例如：东莞FJ-改造方案"><button class="btn primary" id="tpsSave">保存当前画布</button></div>' +
      '<div class="tps-bar"><button class="btn" id="tpsCreate">新建空白拓扑</button><button class="btn" id="tpsImport">从文件导入（可多选）</button><button class="btn" id="tpsExpCur">导出当前画布</button><button class="btn" id="tpsExpAll">全部导出</button></div>' +
      '<p class="hint">图库存在本机浏览器里，数量不限，刷新不丢；「当前」那份的改动会自动存回去。换电脑或清浏览器数据前先「全部导出」。导入支持 .nettopo.json，也支持华为 / 思科 / H3C 配置文本（导入后自动收进图库）。</p>' +
      '<h4 class="sec">我的拓扑（' + a.length + '）</h4><div class="tps-list">' + rows + '</div>' +
      (bi ? '<h4 class="sec">内置现网拓扑</h4><div class="tps-list">' + bi + '</div>' : '') +
      '</div>';
    UI.openModal(html);
    var M = $('modal');
    $('tpsClose').onclick = UI.closeModal;
    $('tpsSave').onclick = function () { var t = saveCurrent($('tpsNew').value.trim()); if (t) { UI.toast('已保存：' + t.name, 'good'); open(); } };
    $('tpsNew').onkeydown = function (e) { if (e.key === 'Enter') $('tpsSave').click(); };
    $('tpsCreate').onclick = function () { ask(NE.Net.devices.length && !UI.current ? '新建会清空画布，当前画布没存进图库，确定吗？' : null, '新建', function () { UI.closeModal(); create(); }); };
    $('tpsImport').onclick = function () { pickFile(open); };
    $('tpsExpCur').onclick = function () { exportCurrent($('tpsNew').value.trim()); };
    $('tpsExpAll').onclick = exportAll;
    M.querySelectorAll('.tps-row[data-id]').forEach(function (row) {
      var id = row.getAttribute('data-id'), nm = row.querySelector('.tps-name'), nt = row.querySelector('.tps-note');
      nm.onkeydown = function (e) { if (e.key === 'Enter') nm.blur(); };
      nm.onchange = function () { if (nm.value.trim()) { rename(id, nm.value.trim()); UI.toast('已改名', 'good'); } };
      nt.onchange = function () { setNote(id, nt.value); UI.toast('备注已保存', 'good'); };
      nt.onkeydown = function (e) { e.stopPropagation(); };
      row.querySelectorAll('button[data-op]').forEach(function (b) {
        b.onclick = function () {
          var op = b.getAttribute('data-op');
          if (op === 'load') ask(NE.Net.devices.length && !UI.current ? '打开会替换当前画布。当前画布没存进图库，确定吗？' : null, '打开', function () { UI.closeModal(); load(id); });
          else if (op === 'over') ask('用当前画布覆盖「' + nm.value + '」？', '覆盖', function () { overwrite(id); UI.toast('已覆盖保存', 'good'); open(); });
          else if (op === 'exp') exportOne(id);
          else if (op === 'del') ask('删除拓扑「' + nm.value + '」？删了找不回（导出过的文件还在）。', '删除', function () { remove(id); open(); });
        };
      });
    });
    M.querySelectorAll('button[data-lab]').forEach(function (b) {
      b.onclick = function () { ask(NE.Net.devices.length && !UI.current ? '载入会替换当前画布，确定吗？' : null, '载入', function () { UI.closeModal(); UI.loadLab(b.getAttribute('data-lab')); }); };
    });
  }
  function ask(msg, ok, go) { if (msg && root.NEX_ASK) root.NEX_ASK(msg, ok, go); else go(); }

  /* ======================= 左栏：拓扑图库 ======================= */
  function renderSide() {
    var box = $('nexLib'); if (!box) return;
    var a = LIB, curT = UI.current && get(UI.current);
    box.querySelector('.lib-cur').innerHTML = curT ? '当前：<b>' + esc(curT.name) + '</b>' : '<span class="dim">当前画布未存进图库</span>';
    var ul = box.querySelector('.lib-list');
    ul.innerHTML = a.length ? a.map(function (t) {
      return '<div class="lib-it' + (UI.current === t.id ? ' cur' : '') + '" data-id="' + t.id + '" title="' + esc(t.name + (t.note ? '\n备注：' + t.note : '') + '\n' + t.devices + ' 台设备 · ' + t.cables + ' 根线 · ' + t.time) + '">' +
        '<span class="lib-n">' + esc(t.name) + '</span><span class="lib-m">' + t.devices + ' 台' + (t.note ? ' · ' + esc(t.note.slice(0, 18)) : '') + '</span>' +
        '<span class="lib-ops"><i data-op="ren" title="改名">✎</i><i data-op="note" title="备注">📝</i><i data-op="del" title="删除">×</i></span></div>';
    }).join('') : '<div class="lib-empty">还没有拓扑。新建一张，或导入文件。</div>';
    box.querySelector('.lib-cnt').textContent = a.length ? '（' + a.length + '）' : '';
    ul.querySelectorAll('.lib-it').forEach(function (it) {
      var id = it.getAttribute('data-id'), t = get(id);
      it.onclick = function (e) {
        var op = e.target.getAttribute && e.target.getAttribute('data-op');
        if (op === 'ren') { var n = root.prompt('新名字', t.name); if (n && n.trim()) rename(id, n.trim()); return; }
        if (op === 'note') { var v = root.prompt('备注（用途、版本、注意事项…）', t.note || ''); if (v != null) setNote(id, v); return; }
        if (op === 'del') { ask('删除拓扑「' + t.name + '」？删了找不回（导出过的文件还在）。', '删除', function () { remove(id); }); return; }
        if (UI.current === id) return;
        ask(NE.Net.devices.length && !UI.current ? '打开会替换当前画布。当前画布没存进图库，确定吗？' : null, '打开', function () { load(id); });
      };
    });
  }
  function buildSide() {
    var fn = $('nexSideFn'); if (!fn || $('nexLib')) return !!$('nexLib');
    var g = doc.createElement('div'); g.className = 'fn-grp lib'; g.id = 'nexLib';
    g.innerHTML = '<div class="fn-h">拓扑图库<span class="lib-cnt"></span></div><div class="lib-cur"></div>' +
      '<div class="lib-bar"><button class="btn" id="libNew">新建</button><button class="btn" id="libImp">导入</button><button class="btn" id="libSave" title="把当前画布存成一份新拓扑">另存</button><button class="btn" id="libMgr" title="完整管理：备注、导出、内置拓扑">管理</button></div>' +
      '<div class="lib-list"></div>';
    fn.insertBefore(g, fn.children[1] || null);
    $('libNew').onclick = function () { ask(NE.Net.devices.length && !UI.current ? '新建会清空画布，当前画布没存进图库，确定吗？' : null, '新建', function () { create(); }); };
    $('libImp').onclick = function () { pickFile(); };
    $('libSave').onclick = function () { var n = root.prompt('给当前画布起个名字', ''); if (n == null) return; var t = saveCurrent(n.trim()); if (t) UI.toast('已存进图库：' + t.name, 'good'); };
    $('libMgr').onclick = open;
    renderSide();
    return true;
  }

  function addButton() {
    var bar = doc.querySelector('.tb-actions');
    if (bar && !$('nexTopo')) {
      var b = doc.createElement('button'); b.className = 'btn'; b.id = 'nexTopo'; b.textContent = '拓扑'; b.title = '拓扑图库：新建 / 导入 / 打开 / 改名 / 备注 / 删除';
      b.onclick = open;
      var imp = $('btnImport');
      if (imp && imp.parentNode === bar) bar.insertBefore(b, imp); else bar.insertBefore(b, bar.children[1] || null);
    }
    var menu = $('moreMenu');
    if (menu && !$('nexTopoMenu')) {
      var m = doc.createElement('button'); m.id = 'nexTopoMenu'; m.innerHTML = '<span></span>'; m.lastChild.textContent = '拓扑图库（新建 / 导入 / 备注）';
      m.onclick = function () { menu.classList.remove('on'); open(); };
      menu.insertBefore(m, menu.firstChild);
    }
    // 左栏由 side_ui 搭好之后再插图库区
    var n = 0; (function tryBuild() { if (!buildSide() && n++ < 40) setTimeout(tryBuild, 100); })();
  }
  var css = doc.createElement('style');
  css.textContent = [
    '.tps-save{display:flex;gap:8px;margin-bottom:8px}.tps-save input{flex:1;min-width:0;height:34px;border-radius:8px;border:1px solid var(--line);background:var(--bg3,rgba(255,255,255,.04));color:inherit;padding:0 10px;font-size:14px}',
    '.tps-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px}',
    '.tps-list{display:flex;flex-direction:column;gap:8px}',
    '.tps-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:rgba(255,255,255,.025)}',
    '.tps-row.cur{border-color:var(--cy);box-shadow:0 0 0 1px var(--cy) inset;background:rgba(47,129,247,.07)}',
    '.tps-main{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:3px}.tps-l1{display:flex;align-items:center;gap:6px}',
    '.tps-cur{font-size:11px;padding:1px 7px;border-radius:9px;background:var(--cy);color:#fff}',
    '.tps-name{flex:1;min-width:0;background:transparent;border:1px solid transparent;border-radius:6px;color:inherit;font-size:14px;font-weight:600;padding:3px 6px;margin-left:-6px}.tps-name:hover,.tps-name:focus{border-color:var(--line);outline:none}',
    '.tps-note{resize:vertical;min-height:26px;font:inherit;font-size:12px;color:inherit;background:transparent;border:1px dashed var(--line);border-radius:6px;padding:4px 6px}.tps-note:focus{outline:none;border-style:solid;border-color:var(--cy)}',
    '.tps-bname{font-size:14px;font-weight:600}.tps-meta{font-size:12px;opacity:.7}',
    '.tps-ops{display:flex;gap:6px;flex-wrap:wrap}.tps-ops .btn{padding:4px 10px;font-size:12px}',
    '.tps-empty{opacity:.7;font-size:13px;padding:8px 2px}',
    '#nexLib .lib-cur{font-size:12px;padding:0 4px;color:var(--tx2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#nexLib .lib-cur b{color:var(--cy)}#nexLib .dim{color:var(--tx3)}',
    '#nexLib .lib-bar{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}#nexLib .lib-bar .btn{padding:4px 0;font-size:12px;justify-content:center}',
    '#nexLib .lib-list{display:flex;flex-direction:column;gap:3px;max-height:220px;overflow-y:auto}',
    '#nexLib .lib-it{position:relative;display:flex;flex-direction:column;gap:1px;padding:5px 8px;border:1px solid transparent;border-radius:8px;cursor:pointer;background:rgba(255,255,255,.025)}',
    '#nexLib .lib-it:hover{border-color:var(--line)}#nexLib .lib-it.cur{border-color:var(--cy);background:rgba(47,129,247,.12)}#nexLib .lib-it.cur .lib-n::before{content:"● ";color:var(--cy)}',
    '#nexLib .lib-n{font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:52px}#nexLib .lib-m{font-size:11px;color:var(--tx3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#nexLib .lib-ops{position:absolute;right:6px;top:5px;display:none;gap:4px}#nexLib .lib-it:hover .lib-ops,#nexLib .lib-it.cur .lib-ops{display:flex}#nexLib .lib-ops i{font-style:normal;font-size:12px;opacity:.7;padding:0 2px}#nexLib .lib-ops i:hover{opacity:1}',
    '#nexLib .lib-empty{font-size:12px;color:var(--tx3);padding:2px 4px}',
    '#cards .card[data-vendor="h3c"]:not(.compact) .head::after{content:"H3C";color:#ff3b3f;letter-spacing:2px}'
  ].join('\n');
  (doc.head || doc.documentElement).appendChild(css);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { setTimeout(addButton, 0); }); else addButton();
  boot();

  root.NEX_TOPO = { open: open, saveCurrent: saveCurrent, load: load, create: create, rename: rename, setNote: setNote, remove: remove, list: list, get: get,
    importText: importText, exportAll: exportAll, pack: pack, overwrite: overwrite, whenReady: whenReady, isReady: function () { return ready; } };
})(window);
