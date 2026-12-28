/* NEX_TABLES · 表项老化 / 容量 / 规模 纯计算模块（小哈 2026-12-28，七批队列第 2 批 R16）· Copyright (c) 2026 MQ
 * 只做计算与判定：老化到期、容量上限与满表行为、按端口学习上限、计数行格式对照、1k/10k/50k 规模生成与查询正确性。
 * 不接引擎、不改 MAC/ARP/路由表本体（主体归 H）。时间一律由调用方传入「虚拟秒」now（可直接用 NEX_CLOCK.sec()），本模块不读墙钟；
 * 规模测量（耗时 / 内存）只在 bench() 里读 performance.now / process.memoryUsage，且只用于报告，不影响任何判定结果。
 * 缺省值与格式每项带 basis：'doc' = 厂商文档常见值、本批未在本环境取原文逐字核对（待真机/文档核对）；'inferred' = 推断。不宣称真机实测。 */
(function (root) {
  'use strict';
  /* ---------- 缺省值与取值范围（单位：秒） ---------- */
  var DEFAULTS = {
    huawei: { macAging: 300, macAgingRange: [10, 1000000], macAgingOff: 0, arpAging: 1200, arpAgingRange: [60, 86400], cmdMac: 'mac-address aging-time', cmdArp: 'arp expire-time', basis: 'doc' },
    h3c:    { macAging: 300, macAgingRange: [10, 1000000], macAgingOff: 'no-aging', arpAging: 1200, arpAgingRange: [60, 86400], arpUnit: 'minute', cmdMac: 'mac-address timer aging', cmdArp: 'arp timer aging', basis: 'doc' },
    cisco:  { macAging: 300, macAgingRange: [10, 1000000], macAgingOff: 0, arpAging: 14400, arpAgingRange: [0, 2147483], cmdMac: 'mac address-table aging-time', cmdArp: 'arp timeout', basis: 'doc' }
  };
  function vendorOf(v) { v = String(v || '').toLowerCase(); return /h3c|comware/.test(v) ? 'h3c' : /cisco|ios/.test(v) ? 'cisco' : 'huawei'; }

  /** 校验老化时间配置：kind 'mac'|'arp'。H3C ARP 按分钟（1–1440）输入，换成秒返回。→ { ok, seconds, never, error } */
  function checkAging(vendor, kind, value) {
    var v = vendorOf(vendor), d = DEFAULTS[v];
    if (kind === 'mac') {
      if (value === d.macAgingOff || value === 'no-aging' && v === 'h3c' || value === 0 && v !== 'h3c') return { ok: true, seconds: 0, never: true };
      if (typeof value !== 'number' || !isFinite(value) || value % 1) return { ok: false, error: 'E_TYPE' };
      if (value < d.macAgingRange[0] || value > d.macAgingRange[1]) return { ok: false, error: 'E_RANGE', range: d.macAgingRange };
      return { ok: true, seconds: value, never: false };
    }
    if (kind === 'arp') {
      if (typeof value !== 'number' || !isFinite(value) || value % 1) return { ok: false, error: 'E_TYPE' };
      if (v === 'h3c') { if (value < 1 || value > 1440) return { ok: false, error: 'E_RANGE', range: [1, 1440], unit: 'minute' }; return { ok: true, seconds: value * 60, never: false }; }
      if (v === 'cisco' && value === 0) return { ok: true, seconds: 0, never: true };
      if (value < d.arpAgingRange[0] || value > d.arpAgingRange[1]) return { ok: false, error: 'E_RANGE', range: d.arpAgingRange };
      return { ok: true, seconds: value, never: false };
    }
    return { ok: false, error: 'E_KIND' };
  }
  /** 到期判定（简化：最后一次刷新后满 aging 秒即老化；aging=0 永不老化）。真机老化扫描有 T~2T 的粒度，见 HANDOFF。 */
  function expired(lastSeen, aging, now) { return aging > 0 && now - lastSeen >= aging; }
  function remaining(lastSeen, aging, now) { return aging > 0 ? Math.max(0, aging - (now - lastSeen)) : Infinity; }

  /* ---------- 通用表：容量上限 + 老化 + 满表行为 ----------
   * new Table({ capacity, aging, full:'no-learn'|'lru', portLimit:{ portName: n }, limitAction:'discard'|'forward' })
   *   learn(key, { port, vlan, value, static }, now) → { ok, action:'new'|'refresh'|'move'|'static', evicted?, reason?:'FULL'|'PORT_LIMIT', alarm? }
   *   lookup(key, now) → entry|null（惰性老化：查到已过期的视为不存在，并删除）
   *   age(now) → 删除的条目数；count() → { total, dynamic, static }；byPort(port)
   * 满表缺省 'no-learn'：不再学习新地址（交换机满表后新 MAC 不学、按未知单播泛洪——推断，待核对）；'lru' 仅作对照（淘汰最久未刷新的动态项） */
  function Table(opts) {
    opts = opts || {};
    this.capacity = opts.capacity == null ? Infinity : opts.capacity;
    this.aging = opts.aging == null ? 300 : opts.aging;
    this.full = opts.full || 'no-learn';
    this.portLimit = opts.portLimit || {};
    this.limitAction = opts.limitAction || 'discard';
    this.map = new Map(); this.portCount = {}; this.alarms = [];
  }
  Table.prototype._dec = function (p) { if (p != null) this.portCount[p] = (this.portCount[p] || 1) - 1; };
  Table.prototype._inc = function (p) { if (p != null) this.portCount[p] = (this.portCount[p] || 0) + 1; };
  Table.prototype.learn = function (key, info, now) {
    info = info || {}; var e = this.map.get(key);
    if (e && !e.static && expired(e.lastSeen, this.aging, now)) { this._dec(e.port); this.map.delete(key); e = null; }
    if (e) {
      if (e.static) return { ok: true, action: 'static' };
      if (e.port !== info.port) {
        var lim0 = this.portLimit[info.port];
        if (lim0 != null && (this.portCount[info.port] || 0) >= lim0) { this.age(now); if ((this.portCount[info.port] || 0) >= lim0) return this._limit(key, info, now); }
        this._dec(e.port); this._inc(info.port); e.port = info.port; e.lastSeen = now; this.map.delete(key); this.map.set(key, e); return { ok: true, action: 'move' };
      }
      e.lastSeen = now; this.map.delete(key); this.map.set(key, e); return { ok: true, action: 'refresh' };
    }
    var lim = this.portLimit[info.port];
    if (!info.static && lim != null && (this.portCount[info.port] || 0) >= lim) { this.age(now); if ((this.portCount[info.port] || 0) >= lim) return this._limit(key, info, now); }
    var evicted;
    if (this.map.size >= this.capacity) {
      this.age(now);
      if (this.map.size >= this.capacity) {
        if (this.full !== 'lru' || info.static) { this._alarm('FULL', key, info, now); return { ok: false, reason: 'FULL', action: 'none' }; }
        for (var it = this.map.entries(), x = it.next(); !x.done; x = it.next()) if (!x.value[1].static) { evicted = x.value[0]; this._dec(x.value[1].port); this.map.delete(evicted); break; }
        if (evicted === undefined) { this._alarm('FULL', key, info, now); return { ok: false, reason: 'FULL', action: 'none' }; }
      }
    }
    this.map.set(key, { key: key, port: info.port, vlan: info.vlan, value: info.value, static: !!info.static, learnedAt: now, lastSeen: now });
    this._inc(info.port);
    return evicted !== undefined ? { ok: true, action: 'new', evicted: evicted } : { ok: true, action: 'new' };
  };
  Table.prototype._limit = function (key, info, now) {
    this._alarm('PORT_LIMIT', key, info, now);
    return { ok: false, reason: 'PORT_LIMIT', action: this.limitAction === 'forward' ? 'forward-no-learn' : 'discard' };
  };
  Table.prototype._alarm = function (reason, key, info, now) { if (this.alarms.length < 1000) this.alarms.push({ reason: reason, key: key, port: info.port, vlan: info.vlan, at: now }); };
  Table.prototype.lookup = function (key, now) {
    var e = this.map.get(key); if (!e) return null;
    if (!e.static && expired(e.lastSeen, this.aging, now)) { this._dec(e.port); this.map.delete(key); return null; }
    return e;
  };
  Table.prototype.age = function (now) {
    var n = 0, self = this;
    if (!(this.aging > 0)) return 0;
    this.map.forEach(function (e, k) { if (!e.static && expired(e.lastSeen, self.aging, now)) { self._dec(e.port); self.map.delete(k); n++; } });
    return n;
  };
  Table.prototype.count = function () { var s = 0; this.map.forEach(function (e) { if (e.static) s++; }); return { total: this.map.size, static: s, dynamic: this.map.size - s }; };
  Table.prototype.byPort = function (p) { return this.portCount[p] || 0; };
  Table.prototype.remove = function (key) { var e = this.map.get(key); if (!e) return false; this._dec(e.port); this.map.delete(key); return true; };

  /* ---------- 路由表：最长前缀匹配（二进制前缀树） ---------- */
  function ipToInt(s) { var p = String(s).split('.'); if (p.length !== 4) return null; var n = 0; for (var i = 0; i < 4; i++) { var x = +p[i]; if (!/^\d{1,3}$/.test(p[i]) || x > 255) return null; n = n * 256 + x; } return n >>> 0; }
  function intToIp(n) { return [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.'); }
  function RouteTable(opts) { opts = opts || {}; this.capacity = opts.capacity == null ? Infinity : opts.capacity; this.root = {}; this.size = 0; }
  /** add(prefix 'a.b.c.d', len, route) → { ok, action:'new'|'replace', reason?:'FULL'|'E_PREFIX' } —— 主机位非 0 时按掩码归一（与真机配置时报错不同，见 HANDOFF） */
  RouteTable.prototype.add = function (pfx, len, route) {
    var n = ipToInt(pfx); if (n === null || !(len >= 0 && len <= 32) || len % 1) return { ok: false, reason: 'E_PREFIX' };
    var node = this.root;
    for (var i = 0; i < len; i++) { var b = (n >>> (31 - i)) & 1; node = node[b] || (node[b] = {}); }
    if (node.r) { node.r = route; return { ok: true, action: 'replace' }; }
    if (this.size >= this.capacity) return { ok: false, reason: 'FULL' };
    node.r = route; this.size++; return { ok: true, action: 'new' };
  };
  RouteTable.prototype.lookup = function (ip) {
    var n = ipToInt(ip); if (n === null) return null;
    var node = this.root, best = node.r ? { len: 0, route: node.r } : null;
    for (var i = 0; i < 32 && node; i++) { node = node[(n >>> (31 - i)) & 1]; if (node && node.r) best = { len: i + 1, route: node.r }; }
    return best;
  };
  RouteTable.prototype.remove = function (pfx, len) {
    var n = ipToInt(pfx); if (n === null) return false; var node = this.root;
    for (var i = 0; i < len && node; i++) node = node[(n >>> (31 - i)) & 1];
    if (!node || !node.r) return false; delete node.r; this.size--; return true;
  };

  /* ---------- 规模生成（确定性） ---------- */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hex4(n) { return ('0000' + (n & 0xffff).toString(16)).slice(-4); }
  /** 第 i 个 MAC：华为/H3C 显示风格 xxxx-xxxx-xxxx，单播（首字节最低位 0），i 不同 → MAC 不同（i < 2^32） */
  function macOf(i) { return '00' + ('0' + ((i >>> 24) & 0xff).toString(16)).slice(-2) + '-' + hex4(i >>> 8) + '-' + ('0' + (i & 0xff).toString(16)).slice(-2) + 'aa'; }
  function genMac(n, seed, ports) { var r = mulberry32(seed || 1), out = new Array(n); ports = ports || 24; for (var i = 0; i < n; i++) out[i] = { key: macOf(i + 1), port: 'P' + (1 + Math.floor(r() * ports)), vlan: 1 + Math.floor(r() * 10) }; return out; }
  function genArp(n, seed) { var out = new Array(n), base = ipToInt('10.0.0.0'); for (var i = 0; i < n; i++) out[i] = { key: intToIp(base + i + 1), value: macOf(i + 1) }; return out; }
  /** n 条互不相同的路由：前缀长度 16–30 混合，网段取自 10.0.0.0/8 与 172.16.0.0/12，外加 0.0.0.0/0 缺省 */
  function genRoutes(n, seed) {
    var r = mulberry32(seed || 1), seen = new Set(), out = [{ pfx: '0.0.0.0', len: 0, nh: 'default' }];
    seen.add('0/0'); var guard = 0;
    while (out.length < n && guard++ < n * 20) {
      var len = 16 + Math.floor(r() * 15), base = r() < 0.7 ? ipToInt('10.0.0.0') : ipToInt('172.16.0.0'), span = base === ipToInt('10.0.0.0') ? 24 : 20;
      var a = (base + Math.floor(r() * Math.pow(2, span))) >>> 0, mask = len ? (0xffffffff << (32 - len)) >>> 0 : 0, net = (a & mask) >>> 0, k = net + '/' + len;
      if (seen.has(k)) continue; seen.add(k); out.push({ pfx: intToIp(net), len: len, nh: 'nh' + out.length });
    }
    return out;
  }
  /** 线性对照：逐条比较取最长匹配，用于抽样核对前缀树结果 */
  function lpmBrute(routes, ip) {
    var n = ipToInt(ip), best = null;
    for (var i = 0; i < routes.length; i++) { var x = routes[i], m = x.len ? (0xffffffff << (32 - x.len)) >>> 0 : 0; if (((n & m) >>> 0) === ipToInt(x.pfx) && (!best || x.len > best.len)) best = x; }
    return best;
  }

  /** bench(kind, n, { seed, samples }) → { kind, n, inserted, buildMs, lookupMs, lookups, correct, mismatches, heapDeltaMB } —— 耗时/内存为本环境测量值 */
  function bench(kind, n, opts) {
    opts = opts || {}; var seed = opts.seed || 1, samples = opts.samples || 1000, clock = (root.performance && root.performance.now) ? function () { return root.performance.now(); } : function () { return Date.now(); };
    var mem = function () { try { return typeof process !== 'undefined' && process.memoryUsage ? process.memoryUsage().heapUsed : (root.performance && root.performance.memory ? root.performance.memory.usedJSHeapSize : 0); } catch (e) { return 0; } };
    var gc = typeof root.gc === 'function' ? root.gc : (typeof global !== 'undefined' && typeof global.gc === 'function' ? global.gc : null);
    if (gc) gc();
    var keep, m0 = mem(), t0 = clock(), res = { kind: kind, n: n, correct: 0, mismatches: 0 };
    var rnd = mulberry32(seed + 99);
    if (kind === 'mac' || kind === 'arp') {
      var data = kind === 'mac' ? genMac(n, seed) : genArp(n, seed), T = new Table({ aging: 0 });
      for (var i = 0; i < n; i++) T.learn(data[i].key, data[i], 0);
      res.buildMs = clock() - t0; res.inserted = T.count().total; keep = T;
      var t1 = clock();
      for (var j = 0; j < samples; j++) {
        var d = data[Math.floor(rnd() * n)], e = T.lookup(d.key, 0);
        if (e && e.port === d.port && e.value === d.value) res.correct++; else res.mismatches++;
        var miss = T.lookup(kind === 'mac' ? macOf(n + 1 + j) : intToIp(ipToInt('10.0.0.0') + n + 1 + j), 0); if (miss) res.mismatches++;
      }
      res.lookupMs = clock() - t1; res.lookups = samples * 2;
    } else if (kind === 'route') {
      var rs = genRoutes(n, seed), RT = new RouteTable();
      for (var k = 0; k < rs.length; k++) RT.add(rs[k].pfx, rs[k].len, rs[k]);
      res.buildMs = clock() - t0; res.inserted = RT.size; keep = RT;
      var probe = [], ck = Math.min(samples, 300);
      for (var q = 0; q < samples; q++) { var x = rs[Math.floor(rnd() * rs.length)], host = (ipToInt(x.pfx) + Math.floor(rnd() * Math.pow(2, 32 - x.len))) >>> 0; probe.push(intToIp(host)); }
      var t2 = clock(), got = probe.map(function (ip) { return RT.lookup(ip); });
      res.lookupMs = clock() - t2; res.lookups = samples;
      for (var z = 0; z < ck; z++) { var b = lpmBrute(rs, probe[z]), g = got[z]; if (b && g && g.len === b.len && g.route.nh === b.nh) res.correct++; else res.mismatches++; }
      res.checked = ck;
    }
    if (gc) gc();
    res.heapDeltaMB = Math.round((mem() - m0) / 1048576 * 10) / 10; res.heapMeasured = !!gc; keep = null;
    res.buildMs = Math.round(res.buildMs * 10) / 10; res.lookupMs = Math.round(res.lookupMs * 10) / 10;
    return res;
  }

  /* ---------- 计数行格式（对照用；均为推断版式，未取真机原文） ---------- */
  function countLines(vendor, c) {
    var v = vendorOf(vendor);
    if (v === 'cisco') return { basis: 'inferred', cmd: 'show mac address-table count', lines: ['Mac Entries for Vlan ' + (c.vlan || 'All') + ':', '---------------------------', 'Dynamic Address Count  : ' + c.dynamic, 'Static  Address Count  : ' + c.static, 'Total Mac Addresses    : ' + (c.dynamic + c.static)] };
    if (v === 'h3c') return { basis: 'inferred', cmd: 'display mac-address statistics', lines: ['MAC address statistics:', '  Dynamic : ' + c.dynamic, '  Static  : ' + c.static, '  Total   : ' + (c.dynamic + c.static)] };
    return { basis: 'inferred', cmd: 'display mac-address summary', lines: ['Summary information of slot 0:', '-----------------------------------', 'Static     : ' + c.static, 'Blackhole  : 0', 'Dynamic    : ' + c.dynamic, 'Security   : 0', 'Sticky     : 0', 'Total      : ' + (c.dynamic + c.static)] };
  }
  /** 满表 / 端口上限提示文案（推断，未取原文，标注后只作界面提示用） */
  function alarmText(vendor, a) {
    var v = vendorOf(vendor);
    if (a.reason === 'PORT_LIMIT') return { basis: 'inferred', text: v === 'cisco' ? 'MAC limit reached on ' + a.port + ' (vlan ' + (a.vlan || 1) + '), address ' + a.key + ' not learned' : '端口 ' + a.port + ' 学习的 MAC 数已达上限，' + a.key + ' 未学习' };
    return { basis: 'inferred', text: v === 'cisco' ? 'MAC address table full, ' + a.key + ' not learned' : 'MAC 地址表已满，' + a.key + ' 未学习（按未知单播泛洪）' };
  }

  var M = { version: '1.0.0', DEFAULTS: DEFAULTS, vendorOf: vendorOf, checkAging: checkAging, expired: expired, remaining: remaining, Table: Table, RouteTable: RouteTable,
    ipToInt: ipToInt, intToIp: intToIp, macOf: macOf, genMac: genMac, genArp: genArp, genRoutes: genRoutes, lpmBrute: lpmBrute, bench: bench, countLines: countLines, alarmText: alarmText };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_TABLES = M;
})(typeof window !== 'undefined' ? window : this);
