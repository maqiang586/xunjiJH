/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：拓扑导入 / 导出校验（NEX_TVAL）—— 小哈 2026-12-25（队列第 3 批）
 * ------------------------------------------------------------
 * 只新增，不改引擎 / UI / 命令库，也不改导入导出本身的行为：只做「检查并报告」，不拦、不改文件。
 * 与 R8（cfg_check.js，设备配置文本能否搬上真机）分工：本模块只查拓扑结构（设备、端口、连线、标注、分区框、文件格式），
 *   不查 running-config 的内容，也不重复 R8 的检查项。
 *
 * 能查的三种输入：
 *   1. 拓扑文件（.nettopo.json）：图库导出的 { format:'nex-topo', version, topologies:[{ name, data }] }，或单个画布快照 { devices, cables, … }；
 *   2. 配置文本（cfg_io 格式）里的 @topology 段：@device / @cable / @note / @zone（用 NE.Import.parseTopology 解析）；
 *   3. 当前画布：导出 → 再解析 → 和画布逐项比对（往返校验），确认导出的东西再导进来不丢、不变。
 * 每条问题都有级别：error（导入后会出错或丢东西）/ warn（能导，但多半不是想要的）/ info（提示）。
 *
 * 检查项（code）：
 *   json            JSON 解析失败                                   error
 *   format          不是认得的拓扑文件（缺 devices / topologies）    error
 *   version         format 为 nex-topo 但版本号不认得                warn
 *   empty           拓扑里没有设备（图库导入会跳过它）               warn
 *   dev-id          设备缺 id / id 重复                              error
 *   dev-model       型号 key 不在模板里（导入后建不出这台设备）       error
 *   dev-pos         坐标不是数字                                     error；超出 ±20000 → warn
 *   dev-host        主机名重复                                       warn
 *   port-id         端口 id 缺失 / 同一台设备里重复                  error
 *   cable-end       连线两端指向不存在的设备 / 端口                  error
 *   cable-self      连线两端是同一个端口                             error
 *   cable-dup       同一个端口被两条连线占用                         error
 *   cable-ref       端口记的 cableId 和连线对不上                    warn（引擎载入时会按连线重算）
 *   note / zone     文字标注 / 分区框缺坐标或尺寸                    warn
 *   txt-dev         @topology 段：@device 序号重复 / 型号认不出     error
 *   txt-cable       @topology 段：@cable 指向没声明的设备序号        error
 *   txt-port        @topology 段：端口名在该型号上不存在            error
 *   rt-*            往返校验：设备数 / 连线数 / 型号 / 主机名 / 坐标 / 端口对 / 标注 / 分区框 不一致   error
 *
 * 界面（新增，非阻断）：页面上的 <input type=file>（包括图库「导入」按钮临时建的那个）选中 .json / .txt / .cfg 文件时，先读一遍做校验；
 *   有 error 或 warn 就弹一条提示（toast），不拦截原来的导入流程，导入照旧进行。
 *
 * 对外：NEX_TVAL = {
 *   check(textOrObj)       自动识别是拓扑 JSON 还是配置文本，返回报告
 *   checkTopoFile(obj)     拓扑文件 / 画布快照对象 → 报告
 *   checkCfgText(text)     配置文本的 @topology 段 → 报告（没有 @topology 段时 info，不算错）
 *   roundTrip()            当前画布往返校验 → 报告（导出两种格式：图库 JSON 快照 + 配置文本）
 *   summary(report)        一句话摘要
 * }
 * 报告：{ ok（无 error）, errors:[{code,msg,where}], warns:[…], infos:[…], stats:{ topologies, devices, cables, notes, zones } }
 */
(function (root) {
  'use strict';
  function NE() { return root.NE; }
  var LIMIT = 20000;
  function rep() { return { ok: true, errors: [], warns: [], infos: [], stats: { topologies: 0, devices: 0, cables: 0, notes: 0, zones: 0 } }; }
  function add(r, lv, code, msg, where) { var it = { code: code, msg: msg, where: where || '' }; (lv === 'error' ? r.errors : lv === 'warn' ? r.warns : r.infos).push(it); if (lv === 'error') r.ok = false; }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function tplKeys() { var T = (NE() && NE().TEMPLATES) || {}; return T; }
  function keyOfModel(d) { var T = tplKeys(); if (d.key && T[d.key]) return d.key; for (var k in T) if (T[k].model === d.model) return k; return null; }
  /* ---------------- 1. 拓扑文件 / 画布快照 ---------------- */
  function checkData(r, data, tag) {
    var where = function (s) { return (tag ? tag + ' · ' : '') + s; };
    if (!data || typeof data !== 'object' || !Array.isArray(data.devices)) { add(r, 'error', 'format', '缺少 devices 列表，不是画布数据', where('')); return; }
    var devs = data.devices, cables = Array.isArray(data.cables) ? data.cables : [], ids = {}, hosts = {}, portOf = {};
    r.stats.devices += devs.length; r.stats.cables += cables.length;
    if (!devs.length) add(r, 'warn', 'empty', '这个拓扑里没有设备（导入图库时会被跳过）', where(''));
    devs.forEach(function (d, i) {
      var w = where('设备 #' + (i + 1) + (d && d.hostname ? '（' + d.hostname + '）' : ''));
      if (!d || typeof d !== 'object') { add(r, 'error', 'dev-id', '设备条目不是对象', w); return; }
      if (!d.id) add(r, 'error', 'dev-id', '设备缺 id', w); else if (ids[d.id]) add(r, 'error', 'dev-id', '设备 id 重复：' + d.id, w); else ids[d.id] = d;
      if (!keyOfModel(d)) add(r, 'error', 'dev-model', '型号认不出：' + (d.key || d.model || '（空）') + '（导入后建不出这台设备）', w);
      if (!num(d.x) || !num(d.y)) add(r, 'error', 'dev-pos', '坐标不是数字', w);
      else if (Math.abs(d.x) > LIMIT || Math.abs(d.y) > LIMIT) add(r, 'warn', 'dev-pos', '坐标离画布中心太远（' + d.x + ', ' + d.y + '），导入后可能找不到', w);
      if (d.hostname) { if (hosts[d.hostname]) add(r, 'warn', 'dev-host', '主机名重复：' + d.hostname, w); hosts[d.hostname] = 1; }
      var pids = {};
      (Array.isArray(d.ports) ? d.ports : []).forEach(function (p, j) {
        if (!p || !p.id) { add(r, 'error', 'port-id', '端口 #' + (j + 1) + ' 缺 id', w); return; }
        if (pids[p.id]) add(r, 'error', 'port-id', '端口 id 重复：' + p.id, w); pids[p.id] = p;
      });
      if (d.id) portOf[d.id] = pids;
    });
    var used = {}, cid = {};
    cables.forEach(function (c, i) {
      var w = where('连线 #' + (i + 1));
      if (!c || typeof c !== 'object') { add(r, 'error', 'cable-end', '连线条目不是对象', w); return; }
      if (c.id) cid[c.id] = c;
      var ends = [[c.aDeviceId, c.aPortId], [c.bDeviceId, c.bPortId]], bad = false;
      ends.forEach(function (e, k) {
        var side = k ? 'B 端' : 'A 端';
        if (!ids[e[0]]) { add(r, 'error', 'cable-end', side + '指向不存在的设备：' + (e[0] || '（空）'), w); bad = true; return; }
        if (portOf[e[0]] && Object.keys(portOf[e[0]]).length && !portOf[e[0]][e[1]]) { add(r, 'error', 'cable-end', side + '指向 ' + (ids[e[0]].hostname || e[0]) + ' 上不存在的端口：' + (e[1] || '（空）'), w); bad = true; }
      });
      if (bad) return;
      if (c.aDeviceId === c.bDeviceId && c.aPortId === c.bPortId) { add(r, 'error', 'cable-self', '连线两端是同一个端口', w); return; }
      ends.forEach(function (e) { var k = e[0] + '|' + e[1]; if (used[k]) add(r, 'error', 'cable-dup', '端口被两条连线占用：' + (ids[e[0]].hostname || e[0]) + ' ' + ((portOf[e[0]] || {})[e[1]] || {}).name, w); used[k] = c.id || ('#' + (i + 1)); });
    });
    devs.forEach(function (d) {
      (Array.isArray(d && d.ports) ? d.ports : []).forEach(function (p) {
        if (!p || !p.id) return;
        var k = d.id + '|' + p.id;
        if (p.cableId && !cid[p.cableId]) add(r, 'warn', 'cable-ref', (d.hostname || d.id) + ' ' + (p.name || p.id) + ' 记着一条不存在的连线（载入时引擎会按连线重算）', where(''));
        else if (!p.cableId && used[k]) add(r, 'warn', 'cable-ref', (d.hostname || d.id) + ' ' + (p.name || p.id) + ' 上有连线但端口没记 cableId（载入时引擎会按连线重算）', where(''));
      });
    });
    (Array.isArray(data.labels) ? data.labels : []).forEach(function (n, i) { r.stats.notes++; if (!n || !num(n.x) || !num(n.y)) add(r, 'warn', 'note', '文字标注 #' + (i + 1) + ' 缺坐标', where('')); });
    (Array.isArray(data.zones) ? data.zones : []).forEach(function (z, i) { r.stats.zones++; if (!z || !num(z.x) || !num(z.y) || !num(z.w) || !num(z.h) || z.w <= 0 || z.h <= 0) add(r, 'warn', 'zone', '分区框 #' + (i + 1) + ' 坐标或尺寸不对', where('')); });
  }
  function checkTopoFile(obj) {
    var r = rep();
    if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch (e) { add(r, 'error', 'json', 'JSON 解析失败：' + e.message); return r; } }
    if (!obj || typeof obj !== 'object') { add(r, 'error', 'format', '不是拓扑文件'); return r; }
    if (obj.format === 'nex-topo' || Array.isArray(obj.topologies)) {
      if (obj.format === 'nex-topo' && obj.version != null && [1, 2].indexOf(+obj.version) < 0) add(r, 'warn', 'version', '版本号 ' + obj.version + ' 不认得（按当前格式尝试检查）');
      var list = Array.isArray(obj.topologies) ? obj.topologies : [];
      if (!list.length) add(r, 'error', 'format', 'topologies 是空的');
      list.forEach(function (t, i) {
        r.stats.topologies++;
        var tag = '拓扑「' + ((t && t.name) || ('#' + (i + 1))) + '」', data = t && t.data;
        if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { add(r, 'error', 'json', 'data 字段不是合法 JSON', tag); return; } }
        checkData(r, data, tag);
      });
      return r;
    }
    if (Array.isArray(obj.devices)) { r.stats.topologies = 1; checkData(r, obj, ''); return r; }
    add(r, 'error', 'format', '不是拓扑文件（缺 devices / topologies）'); return r;
  }
  /* ---------------- 2. 配置文本的 @topology 段 ---------------- */
  function portNamesOf(key) {
    var T = tplKeys()[key]; return T && Array.isArray(T.ports) ? T.ports.map(function (p) { return p.name; }) : null;
  }
  function checkCfgText(text) {
    var r = rep(), N = NE();
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var topo = N && N.Import && N.Import.parseTopology ? N.Import.parseTopology(lines) : null;
    if (!topo) { add(r, 'info', 'txt-none', '没有 @topology 段（只有设备配置，导入时按配置建设备，不检查连线）'); return r; }
    r.stats.topologies = 1; r.stats.devices = topo.devices.length; r.stats.cables = topo.cables.length; r.stats.notes = topo.notes.length; r.stats.zones = topo.zones.length;
    var seq = {}, hosts = {};
    topo.devices.forEach(function (d) {
      var w = '@device ' + d.idx + ' ' + d.hostname;
      if (seq[d.idx]) add(r, 'error', 'txt-dev', '设备序号重复：' + d.idx, w); seq[d.idx] = d;
      var key = tplKeys()[d.key] ? d.key : (N.Import.modelToKey ? N.Import.modelToKey(d.key) : null);
      if (!key || !tplKeys()[key]) add(r, 'error', 'txt-dev', '型号认不出：' + d.key, w); else d._key = key;
      if (Math.abs(d.x) > LIMIT || Math.abs(d.y) > LIMIT) add(r, 'warn', 'dev-pos', '坐标离画布中心太远', w);
      if (hosts[d.hostname]) add(r, 'warn', 'dev-host', '主机名重复：' + d.hostname, w); hosts[d.hostname] = 1;
    });
    var used = {};
    topo.cables.forEach(function (c) {
      var w = '@cable ' + c.a + ' ' + c.aPort + ' ' + c.b + ' ' + c.bPort;
      [[c.a, c.aPort], [c.b, c.bPort]].forEach(function (e) {
        var d = seq[e[0]]; if (!d) { add(r, 'error', 'txt-cable', '指向没有声明的设备序号 ' + e[0], w); return; }
        if (d._key) { var names = portNamesOf(d._key); if (names && names.indexOf(e[1]) < 0) add(r, 'error', 'txt-port', d.hostname + '（' + d.key + '）上没有端口 ' + e[1], w); }
        var k = e[0] + '|' + e[1]; if (used[k]) add(r, 'error', 'cable-dup', '端口被两条连线占用：' + (d.hostname || e[0]) + ' ' + e[1], w); used[k] = 1;
      });
      if (c.a === c.b && c.aPort === c.bPort) add(r, 'error', 'cable-self', '连线两端是同一个端口', w);
    });
    topo.zones.forEach(function (z, i) { if (!(z.w > 0 && z.h > 0)) add(r, 'warn', 'zone', '分区框 #' + (i + 1) + ' 尺寸不对'); });
    return r;
  }
  function check(x) {
    if (x && typeof x === 'object') return checkTopoFile(x);
    var s = String(x == null ? '' : x), t = s.replace(/^\uFEFF/, '').trim();
    if (/^[{\[]/.test(t)) return checkTopoFile(t);
    return checkCfgText(s);
  }
  /* ---------------- 3. 当前画布往返校验 ---------------- */
  function sig(devs, cables, labels, zones) {
    var byId = {}; devs.forEach(function (d) { byId[d.id] = d; });
    var pn = function (d, pid) { var p = (d.ports || []).filter(function (q) { return q.id === pid; })[0]; return p ? p.name : pid; };
    return {
      devs: devs.map(function (d) { return [keyOfModel(d), d.hostname, Math.round(d.x), Math.round(d.y)].join('|'); }).sort(),
      cables: cables.map(function (c) { var a = byId[c.aDeviceId], b = byId[c.bDeviceId]; if (!a || !b) return '?'; var x = a.hostname + ':' + pn(a, c.aPortId), y = b.hostname + ':' + pn(b, c.bPortId); return x < y ? x + '=' + y : y + '=' + x; }).sort(),
      notes: (labels || []).length, zones: (zones || []).length
    };
  }
  function cmp(r, tag, A, B) {
    if (A.devs.length !== B.devs.length) add(r, 'error', 'rt-dev', tag + '：设备数 ' + A.devs.length + ' → ' + B.devs.length);
    else A.devs.forEach(function (s, i) { if (s !== B.devs[i]) add(r, 'error', 'rt-dev', tag + '：设备不一致（型号 / 主机名 / 坐标）' + s + ' → ' + B.devs[i]); });
    if (A.cables.length !== B.cables.length) add(r, 'error', 'rt-cable', tag + '：连线数 ' + A.cables.length + ' → ' + B.cables.length);
    else A.cables.forEach(function (s, i) { if (s !== B.cables[i]) add(r, 'error', 'rt-cable', tag + '：连线端口不一致 ' + s + ' → ' + B.cables[i]); });
    if (A.notes !== B.notes) add(r, 'error', 'rt-note', tag + '：文字标注 ' + A.notes + ' → ' + B.notes);
    if (A.zones !== B.zones) add(r, 'error', 'rt-zone', tag + '：分区框 ' + A.zones + ' → ' + B.zones);
  }
  function roundTrip() {
    var r = rep(), N = NE(), U = N && N.UI; if (!N) { add(r, 'error', 'rt-env', '引擎未就绪'); return r; }
    var cur = sig(N.Net.devices, N.Net.cables, N.Net.labels, N.Net.zones);
    r.stats.devices = N.Net.devices.length; r.stats.cables = N.Net.cables.length; r.stats.notes = (N.Net.labels || []).length; r.stats.zones = (N.Net.zones || []).length; r.stats.topologies = 1;
    // 1) 图库 JSON：画布快照就是 LS_KEY 的内容（导出文件 data 字段即此），解析回来比对
    try {
      var raw = U && U.LS_KEY ? root.localStorage.getItem(U.LS_KEY) : null;
      if (raw) { var o = JSON.parse(raw); var sub = checkTopoFile(o); sub.errors.forEach(function (e) { add(r, 'error', e.code, '快照：' + e.msg, e.where); }); cmp(r, '图库 JSON', cur, sig(o.devices || [], o.cables || [], o.labels, o.zones)); }
      else add(r, 'info', 'rt-json', '本地还没有画布快照（画布未保存过），跳过 JSON 往返');
    } catch (e) { add(r, 'error', 'rt-json', '画布快照解析失败：' + e.message); }
    // 2) 配置文本：NE.Import.buildText 导出 → parseTopology 解析 → 比对设备 / 连线 / 标注 / 分区框
    try {
      if (N.Import && N.Import.buildText && N.Import.parseTopology) {
        var txt = N.Import.buildText({ time: 'roundtrip' }), sub2 = checkCfgText(txt);
        sub2.errors.forEach(function (e) { add(r, 'error', e.code, '配置文本：' + e.msg, e.where); });
        var t = N.Import.parseTopology(String(txt).replace(/\r\n?/g, '\n').split('\n')) || { devices: [], cables: [], notes: [], zones: [] };
        var bySeq = {}; t.devices.forEach(function (d) { bySeq[d.idx] = d; });
        var B = { devs: t.devices.map(function (d) { var k = tplKeys()[d.key] ? d.key : (N.Import.modelToKey ? N.Import.modelToKey(d.key) : d.key); return [k, d.hostname, Math.round(d.x), Math.round(d.y)].join('|'); }).sort(),
          cables: t.cables.map(function (c) { var a = bySeq[c.a], b = bySeq[c.b]; if (!a || !b) return '?'; var x = a.hostname + ':' + c.aPort, y = b.hostname + ':' + c.bPort; return x < y ? x + '=' + y : y + '=' + x; }).sort(), notes: t.notes.length, zones: t.zones.length };
        cmp(r, '配置文本', cur, B);
      }
    } catch (e) { add(r, 'error', 'rt-txt', '配置文本导出 / 解析失败：' + e.message); }
    return r;
  }
  function summary(r) {
    if (!r) return '';
    var s = r.stats, head = (s.topologies > 1 ? s.topologies + ' 个拓扑，' : '') + s.devices + ' 台设备、' + s.cables + ' 条连线';
    if (!r.errors.length && !r.warns.length) return '拓扑校验通过：' + head;
    return '拓扑校验：' + head + '；' + (r.errors.length ? r.errors.length + ' 个错误（' + r.errors[0].msg + '）' : '') + (r.errors.length && r.warns.length ? '，' : '') + (r.warns.length ? r.warns.length + ' 个提醒' + (r.errors.length ? '' : '（' + r.warns[0].msg + '）') : '');
  }
  /* ---------------- 非阻断提示：选文件时先校验一遍 ---------------- */
  // 图库「导入」按钮建的是不挂进页面的 <input type=file>，change 事件冒不到 document；
  // 所以在 document.createElement 这一层给新建的 input 先挂一个 change 监听（先于它自己的 onchange 执行，只读文件、不拦截）。
  var doc = root.document;
  function onPick(inp) {
    if (!inp || inp.type !== 'file' || !inp.files || !inp.files.length || !root.FileReader) return;
    Array.prototype.forEach.call(inp.files, function (f) {
      if (!/\.(json|txt|cfg|conf)$/i.test(f.name || '') || f.size > 20 * 1024 * 1024) return;
      var fr = new root.FileReader();
      fr.onload = function () {
        try {
          var r = check(String(fr.result || '')); root.NEX_TVAL.last = { file: f.name, report: r };
          var U = NE() && NE().UI;
          if ((r.errors.length || r.warns.length) && U && U.toast) setTimeout(function () { U.toast(f.name + '：' + summary(r), r.errors.length ? 'bad' : ''); }, 900);
        } catch (e) {}
      };
      fr.readAsText(f);
    });
  }
  if (doc && doc.createElement && !doc.__nexTval) {
    doc.__nexTval = true;
    var ce = doc.createElement;
    doc.createElement = function (tag) {
      var el = ce.apply(this, arguments);
      try { if (String(tag).toLowerCase() === 'input') { el.__nexTvalSeen = true; el.addEventListener('change', function () { onPick(el); }); } } catch (e) {}
      return el;
    };
    // 页面里本来就有的 file input（挂在文档上的）走冒泡
    doc.addEventListener('change', function (ev) { var t = ev.target; if (t && t.tagName === 'INPUT' && t.type === 'file' && !t.__nexTvalSeen && t.isConnected) onPick(t); }, true);
  }
  root.NEX_TVAL = { check: check, checkTopoFile: checkTopoFile, checkCfgText: checkCfgText, roundTrip: roundTrip, summary: summary, last: null };
})(typeof window !== 'undefined' ? window : this);
