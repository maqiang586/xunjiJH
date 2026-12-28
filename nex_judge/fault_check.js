/* NEX_FCHK · 故障注入「纯判定」模块（小哈 2026-12-28，七批队列第 1 批「故障注入收窄」）· Copyright (c) 2026 MQ
 * 只做：场景生成 / 参数校验 / 恢复判定 / 诊断对照。不注入、不改引擎：
 *   · 故障字段与语义沿用 H 的 cable.fault（engine/core/03_net.js Net.cableFault / cableBroken / setCableFault），本模块不另造字段；
 *   · 本模块输出的 actions = [{ cableId, fault }]，由调用方逐条交给 NE.Net.setCableFault 执行（或 NEX_FAULT.set 走界面刷新）；
 *   · 全部函数确定性：同输入同输出，不读墙钟、不用 Math.random（场景抽样用带种子的 mulberry32）。
 * 浏览器全局 window.NEX_FCHK；Node 下 module.exports。 */
(function (root) {
  'use strict';
  /* ---------- 故障类型表（与引擎 / NEX_DIAG / fault_ui 的取值一致） ---------- */
  var TYPES = {
    down:            { broken: true,  fiberOnly: false, text: '链路物理中断' },
    cut:             { broken: true,  fiberOnly: false, text: '线缆断开' },
    'optic-down':    { broken: true,  fiberOnly: true,  text: '光模块无光' },
    flapping:        { broken: true,  fiberOnly: false, text: '链路频繁震荡（按持续 down 处理，与引擎一致）' },
    'peer-power-off':{ broken: true,  fiberOnly: false, text: '对端掉电' },
    crc:             { broken: false, fiberOnly: false, text: '大量 CRC 错包（不断链）' }
  };
  var CLEAR = ['none', 'ok', 'up'];
  var PARAMS = { crc: { rate: [0, 100] }, flapping: { period: [1, 3600] } }; // 只做取值校验；引擎目前不读这些参数

  /** 与引擎 Net.cableFault 同一语义：返回故障类型或 null */
  function normalize(cableOrFault) {
    var c = cableOrFault, f;
    if (c && typeof c === 'object') { if (c.down === true) return 'down'; f = c.fault; } else f = c;
    if (f === true) return 'down';
    if (typeof f === 'string' && f && CLEAR.indexOf(f) < 0) return f;
    return null;
  }
  function broken(cableOrFault) { var f = normalize(cableOrFault); return !!f && f !== 'crc'; }
  function isClearValue(f) { return f === null || f === undefined || f === false || f === '' || CLEAR.indexOf(f) >= 0; }

  /* ---------- 拓扑快照（只读） ---------- */
  function portOf(d, pid) { if (!d || !d.ports) return null; for (var i = 0; i < d.ports.length; i++) if (d.ports[i].id === pid) return d.ports[i]; return null; }
  function isFiberKind(k) { return /SFP|QSFP|XFP/i.test(k || ''); }
  /** 从 NE.Net 或 { devices, cables } 取一份只读拓扑：{ devices:[{id,name,model}], cables:[{id,a,b,aPort,bPort,fiber,fault}] } */
  function topoOf(src) {
    var net = src && src.Net ? src.Net : src || {};
    var devs = net.devices || [], cabs = net.cables || [], byId = {};
    var devices = devs.map(function (d) { byId[d.id] = d; return { id: d.id, name: d.hostname || d.name || d.id, model: d.model || d.key || d.type || '' }; });
    var cables = cabs.map(function (c) {
      var pa = portOf(byId[c.aDeviceId], c.aPortId), pb = portOf(byId[c.bDeviceId], c.bPortId);
      var fiber = c.media ? /fiber|光/i.test(c.media) : (isFiberKind(pa && pa.kind) || isFiberKind(pb && pb.kind));
      return { id: c.id, a: c.aDeviceId, b: c.bDeviceId, aPort: pa ? pa.name : c.aPortId, bPort: pb ? pb.name : c.bPortId, fiber: !!fiber, fault: normalize(c) };
    });
    return { devices: devices, cables: cables };
  }
  function findCable(t, id) { for (var i = 0; i < t.cables.length; i++) if (t.cables[i].id === id) return t.cables[i]; return null; }
  function findDev(t, id) { for (var i = 0; i < t.devices.length; i++) if (t.devices[i].id === id || t.devices[i].name === id) return t.devices[i]; return null; }
  function cablesOfDev(t, id) { return t.cables.filter(function (c) { return c.a === id || c.b === id; }); }

  /* ---------- 参数校验 ----------
   * req = { op:'inject'|'clear', target:'cable'|'device'|'all', id, fault, params }
   *   cable 注入：fault ∈ TYPES；optic-down 仅光纤；crc.rate 0–100、flapping.period 1–3600（秒）
   *   device 注入：fault 只能是 'power-off'（演示掉电）→ 该设备全部连线记 'peer-power-off'
   *   clear：cable 清该线；device 清该设备因掉电带上的 peer-power-off；all 清全部
   * 返回 { ok, errors:[{code,msg}], warnings:[{code,msg}], actions:[{cableId, fault}] }（fault=null 表示恢复） */
  function validate(topo, req) {
    var t = topo && topo.cables ? topo : topoOf(topo), E = [], W = [], A = [];
    function err(c, m) { E.push({ code: c, msg: m }); }
    function warn(c, m) { W.push({ code: c, msg: m }); }
    req = req || {};
    var op = req.op, tg = req.target || (op === 'clear' && !req.id ? 'all' : 'cable');
    if (op !== 'inject' && op !== 'clear') err('E_OP', '操作只能是 inject（注入）或 clear（清除）');
    else if (['cable', 'device', 'all'].indexOf(tg) < 0) err('E_TARGET', '目标只能是 cable / device / all');
    else if (op === 'inject' && tg === 'all') err('E_TARGET', '不支持对全部连线一次注入；请逐条注入或用 scenarios 生成');
    else if (tg === 'cable') {
      var c = findCable(t, req.id);
      if (!c) err('E_NOT_FOUND', '连线不存在：' + req.id);
      else if (op === 'inject') {
        var f = req.fault === true ? 'down' : req.fault;
        if (isClearValue(f)) err('E_TYPE', '注入必须给出故障类型；恢复请用 clear');
        else if (!TYPES[f]) err('E_TYPE', '未知故障类型：' + f + '（可选 ' + Object.keys(TYPES).join(' / ') + '）');
        else if (TYPES[f].fiberOnly && !c.fiber) err('E_FIBER_ONLY', '「' + TYPES[f].text + '」只适用于光纤连线（' + c.aPort + ' ↔ ' + c.bPort + ' 是电口）');
        else {
          var pe = checkParams(f, req.params); pe.forEach(function (m) { err('E_PARAM', m); });
          if (!pe.length) {
            if (c.fault === f) warn('W_DUP', '重复注入：该连线已是「' + TYPES[f].text + '」，不变');
            else { if (c.fault) warn('W_REPLACE', '该连线原有故障「' + (TYPES[c.fault] ? TYPES[c.fault].text : c.fault) + '」将被替换'); A.push({ cableId: c.id, fault: f }); }
          }
        }
      } else {
        if (!c.fault) warn('W_NOOP_CLEAR', '该连线没有故障，清除无动作');
        else A.push({ cableId: c.id, fault: null });
      }
    } else if (tg === 'device') {
      var d = findDev(t, req.id);
      if (!d) err('E_NOT_FOUND', '设备不存在：' + req.id);
      else {
        var cs = cablesOfDev(t, d.id);
        if (op === 'inject') {
          if (req.fault !== 'power-off') err('E_TYPE', '设备级只支持 power-off（演示掉电），收到：' + req.fault);
          else if (!cs.length) err('E_NO_LINK', d.name + ' 没有任何连线，掉电对拓扑无影响');
          else {
            var n = 0;
            cs.forEach(function (x) {
              if (x.fault === 'peer-power-off') return;
              if (x.fault) warn('W_REPLACE', x.aPort + ' ↔ ' + x.bPort + ' 原有故障「' + x.fault + '」将被掉电覆盖');
              A.push({ cableId: x.id, fault: 'peer-power-off' }); n++;
            });
            if (!n) warn('W_DUP', '重复注入：' + d.name + ' 已处于掉电状态');
          }
        } else {
          cs.forEach(function (x) { if (x.fault === 'peer-power-off') A.push({ cableId: x.id, fault: null }); });
          if (!A.length) warn('W_NOOP_CLEAR', d.name + ' 没有掉电故障，清除无动作');
        }
      }
    } else { // clear all
      t.cables.forEach(function (x) { if (x.fault) A.push({ cableId: x.id, fault: null }); });
      if (!A.length) warn('W_NOOP_CLEAR', '拓扑里没有任何故障，清除无动作');
    }
    return { ok: E.length === 0, errors: E, warnings: W, actions: E.length ? [] : A };
  }
  function checkParams(f, p) {
    var out = [], spec = PARAMS[f] || {};
    if (p == null) return out;
    if (typeof p !== 'object') return ['参数必须是对象'];
    Object.keys(p).forEach(function (k) {
      if (!spec[k]) { out.push('「' + f + '」不接受参数 ' + k); return; }
      var v = p[k], r = spec[k];
      if (typeof v !== 'number' || !isFinite(v)) out.push(k + ' 必须是数字');
      else if (v < r[0] || v > r[1]) out.push(k + ' 取值 ' + r[0] + '–' + r[1] + '，收到 ' + v);
    });
    return out;
  }

  /* ---------- 物理连通推算（只按连线是否断，不看配置） ---------- */
  function applied(t, actions) {
    var m = {}; t.cables.forEach(function (c) { m[c.id] = c.fault; });
    (actions || []).forEach(function (a) { if (a && m.hasOwnProperty(a.cableId)) m[a.cableId] = isClearValue(a.fault) ? null : normalize(a.fault); });
    return m;
  }
  /** predict(topo, actions?) → { broken:[cableId], components:[[devId]], compOf:{devId:i}, isolated:[devId] } */
  function predict(topo, actions) {
    var t = topo && topo.cables ? topo : topoOf(topo), fm = applied(t, actions), par = {};
    t.devices.forEach(function (d) { par[d.id] = d.id; });
    function find(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
    var br = [];
    t.cables.forEach(function (c) {
      if (fm[c.id] && fm[c.id] !== 'crc') { br.push(c.id); return; }
      if (par.hasOwnProperty(c.a) && par.hasOwnProperty(c.b)) { var x = find(c.a), y = find(c.b); if (x !== y) par[x < y ? y : x] = x < y ? x : y; }
    });
    var groups = {}, order = [];
    t.devices.forEach(function (d) { var r = find(d.id); if (!groups[r]) { groups[r] = []; order.push(r); } groups[r].push(d.id); });
    var comps = order.map(function (r) { return groups[r].slice().sort(); }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    var compOf = {}; comps.forEach(function (g, i) { g.forEach(function (id) { compOf[id] = i; }); });
    var deg = {}; t.cables.forEach(function (c) { deg[c.a] = (deg[c.a] || 0) + 1; deg[c.b] = (deg[c.b] || 0) + 1; });
    var iso = comps.filter(function (g) { return g.length === 1 && deg[g[0]]; }).map(function (g) { return g[0]; });
    return { broken: br.sort(), components: comps, compOf: compOf, isolated: iso };
  }
  /** impact(topo, actions) → 与「当前状态」相比，注入后物理上新断开的设备对 */
  function impact(topo, actions) {
    var t = topo && topo.cables ? topo : topoOf(topo), p0 = predict(t, []), p1 = predict(t, actions), lost = [];
    var ids = t.devices.map(function (d) { return d.id; }).sort();
    for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) {
      var a = ids[i], b = ids[j];
      if (p0.compOf[a] === p0.compOf[b] && p1.compOf[a] !== p1.compOf[b]) lost.push([a, b]);
    }
    return { lostPairs: lost, partitioned: lost.length > 0, before: p0, after: p1, hasBackupPath: lost.length === 0 };
  }

  /* ---------- 场景生成（确定性） ---------- */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /** scenarios(topo, { seed=1, kinds=['cut','optic-down','crc','power-off','double-cut'], pairs=3, max=200 })
   * → [{ id, kind, title, actions, clear, expect:{ partitioned, lostPairs, broken } }]，id 稳定可复现 */
  function scenarios(topo, opts) {
    var t = topo && topo.cables ? topo : topoOf(topo); opts = opts || {};
    var kinds = opts.kinds || ['cut', 'optic-down', 'crc', 'power-off', 'double-cut'];
    var max = opts.max == null ? 200 : opts.max, seed = opts.seed == null ? 1 : opts.seed, pairs = opts.pairs == null ? 3 : opts.pairs;
    var out = [], cabs = t.cables.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    var nameOf = {}; t.devices.forEach(function (d) { nameOf[d.id] = d.name; });
    function lbl(c) { return (nameOf[c.a] || c.a) + ' ' + c.aPort + ' ↔ ' + (nameOf[c.b] || c.b) + ' ' + c.bPort; }
    function push(id, kind, title, actions) {
      if (out.length >= max) return;
      var im = impact(t, actions);
      out.push({ id: id, kind: kind, title: title, actions: actions,
        clear: actions.map(function (a) { var c = findCable(t, a.cableId); return { cableId: a.cableId, fault: c && c.fault ? c.fault : null }; }),
        expect: { partitioned: im.partitioned, lostPairs: im.lostPairs, broken: im.after.broken } });
    }
    var healthy = cabs.filter(function (c) { return !c.fault; });
    if (kinds.indexOf('cut') >= 0) healthy.forEach(function (c) { push('cut:' + c.id, 'cut', '断开 ' + lbl(c), [{ cableId: c.id, fault: 'cut' }]); });
    if (kinds.indexOf('optic-down') >= 0) healthy.filter(function (c) { return c.fiber; }).forEach(function (c) { push('optic:' + c.id, 'optic-down', '光模块无光 ' + lbl(c), [{ cableId: c.id, fault: 'optic-down' }]); });
    if (kinds.indexOf('crc') >= 0) healthy.forEach(function (c) { push('crc:' + c.id, 'crc', 'CRC 错包 ' + lbl(c), [{ cableId: c.id, fault: 'crc' }]); });
    if (kinds.indexOf('power-off') >= 0) t.devices.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (d) {
      var cs = cablesOfDev(t, d.id).filter(function (c) { return !c.fault; }); if (!cs.length) return;
      push('pwr:' + d.id, 'power-off', '掉电 ' + d.name, cs.map(function (c) { return { cableId: c.id, fault: 'peer-power-off' }; }));
    });
    if (kinds.indexOf('double-cut') >= 0 && healthy.length >= 2) {
      var rnd = mulberry32(seed), seen = {}, tries = 0;
      while (Object.keys(seen).length < pairs && tries++ < pairs * 20) {
        var i = Math.floor(rnd() * healthy.length), j = Math.floor(rnd() * healthy.length); if (i === j) continue;
        var x = healthy[Math.min(i, j)], y = healthy[Math.max(i, j)], k = x.id + '+' + y.id; if (seen[k]) continue; seen[k] = 1;
        push('dbl:' + k, 'double-cut', '同时断开 ' + lbl(x) + ' 与 ' + lbl(y), [{ cableId: x.id, fault: 'cut' }, { cableId: y.id, fault: 'cut' }]);
      }
    }
    return out;
  }

  /* ---------- 快照与恢复判定 ----------
   * snapshot(NE|topo, probes?) → { faults:{cableId:type}, links:{cableId:'up'|'down'}, probes:{名称:值} }
   *   probes = { 名称: function () { return 可 JSON 比较的值 } }，由调用方提供（如 ping 矩阵、display ospf peer 解析、路由表），本模块只比较 */
  function snapshot(src, probes) {
    var t = topoOf(src), s = { faults: {}, links: {}, probes: {} };
    t.cables.forEach(function (c) { if (c.fault) s.faults[c.id] = c.fault; s.links[c.id] = c.fault && c.fault !== 'crc' ? 'down' : 'up'; });
    Object.keys(probes || {}).sort().forEach(function (k) { try { s.probes[k] = probes[k](); } catch (e) { s.probes[k] = { error: String(e && e.message || e) }; } });
    return s;
  }
  function canon(v) { if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}'; return JSON.stringify(v); }
  /** recovery(baseline, afterClear) → { recovered, residualFaults:[cableId], diffs:[{ kind:'link'|'probe', key, before, after }] }
   * baseline = 注入前快照；afterClear = 清除并让协议收敛后的快照。recovered = 无残留故障且全部 link / probe 与注入前一致 */
  function recovery(before, after) {
    var res = Object.keys(after.faults || {}).filter(function (k) { return !(before.faults || {}).hasOwnProperty(k); }).sort();
    var diffs = [];
    var lk = {}; Object.keys(before.links || {}).concat(Object.keys(after.links || {})).forEach(function (k) { lk[k] = 1; });
    Object.keys(lk).sort().forEach(function (k) { var a = (before.links || {})[k], b = (after.links || {})[k]; if (a !== b) diffs.push({ kind: 'link', key: k, before: a, after: b }); });
    var pk = {}; Object.keys(before.probes || {}).concat(Object.keys(after.probes || {})).forEach(function (k) { pk[k] = 1; });
    Object.keys(pk).sort().forEach(function (k) {
      var a = (before.probes || {})[k], b = (after.probes || {})[k];
      if (a && typeof a === 'object' && !Array.isArray(a) && b && typeof b === 'object' && !Array.isArray(b)) {
        var sub = {}; Object.keys(a).concat(Object.keys(b)).forEach(function (x) { sub[x] = 1; });
        Object.keys(sub).sort().forEach(function (x) { if (canon(a[x]) !== canon(b[x])) diffs.push({ kind: 'probe', key: k + '.' + x, before: a[x], after: b[x] }); });
      } else if (canon(a) !== canon(b)) diffs.push({ kind: 'probe', key: k, before: a, after: b });
    });
    return { recovered: res.length === 0 && diffs.length === 0, residualFaults: res, diffs: diffs };
  }

  /* ---------- 诊断对照 ----------
   * diagCompare(expected, observed, opts?)：expected = predict / impact 推算（物理层），observed = { 'A>B': true|false }（实测，如引擎 ping）
   *   以及可选 diag = { 'A>B': { reachable, code } }（NEX_DIAG.troubleshoot 结论）。返回逐行对照：
   *   verdict：一致 / 物理断但实测通（故障未生效）/ 物理通但实测不通（非本故障所致：配置、路由、ACL）/ 诊断与实测不一致 */
  function diagCompare(pred, observed, diag) {
    var rows = [], keys = Object.keys(observed || {}).sort();
    keys.forEach(function (k) {
      var ab = k.split('>'), phys = pred.compOf[ab[0]] !== undefined && pred.compOf[ab[0]] === pred.compOf[ab[1]], obs = !!observed[k];
      var d = diag && diag[k], v, why = '';
      if (!phys && obs) { v = '不一致'; why = '物理上已断开却实测可达：故障没有生效'; }
      else if (phys && !obs) { v = '非故障所致'; why = '物理通但实测不通：查配置 / 路由 / ACL'; }
      else v = '一致';
      if (d && typeof d.reachable === 'boolean' && d.reachable !== obs) { v = '诊断不一致'; why = '排错模式判' + (d.reachable ? '可达' : '不可达（' + (d.code || '') + '）') + '，实测' + (obs ? '可达' : '不可达'); }
      rows.push({ pair: k, physical: phys, observed: obs, diag: d ? d.reachable : null, diagCode: d ? d.code || null : null, verdict: v, reason: why });
    });
    var bad = rows.filter(function (r) { return r.verdict === '不一致' || r.verdict === '诊断不一致'; });
    return { ok: bad.length === 0, rows: rows, mismatches: bad };
  }
  /** semanticsCheck(fns) 把本模块的故障语义与其他实现逐值对照：fns = { 名称: function(cable) → 故障类型|null } */
  var SAMPLES = [{}, { down: true }, { fault: true }, { fault: false }, { fault: '' }, { fault: 'none' }, { fault: 'ok' }, { fault: 'up' }, { fault: 'cut' }, { fault: 'down' },
    { fault: 'crc' }, { fault: 'optic-down' }, { fault: 'flapping' }, { fault: 'peer-power-off' }, { fault: 'xyz' }, { down: true, fault: 'crc' }, null];
  function semanticsCheck(fns) {
    var rows = [];
    SAMPLES.forEach(function (s) {
      var exp = normalize(s), r = { sample: JSON.stringify(s), expect: exp, got: {}, ok: true };
      Object.keys(fns).forEach(function (n) { var g; try { g = fns[n](s); } catch (e) { g = 'ERR'; } if (g === undefined) g = null; r.got[n] = g; if (g !== exp) r.ok = false; });
      rows.push(r);
    });
    return { ok: rows.every(function (r) { return r.ok; }), rows: rows };
  }

  var M = { version: '1.0.0', TYPES: TYPES, PARAMS: PARAMS, normalize: normalize, broken: broken, topoOf: topoOf, validate: validate,
    predict: predict, impact: impact, scenarios: scenarios, snapshot: snapshot, recovery: recovery, diagCompare: diagCompare, semanticsCheck: semanticsCheck, _mulberry32: mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_FCHK = M;
})(typeof window !== 'undefined' ? window : this);
