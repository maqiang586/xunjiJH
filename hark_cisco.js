/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 思科 CLI 引擎（NEX_CISCO）
 * ------------------------------------------------------------
 * 思科设备（Catalyst 交换机、ISR 路由器、ASA 防火墙）和华为设备共用同一套“网络对象”：
 * 端口、VLAN、路由、ACL、NAT、DHCP、防火墙区域都存在同一个设备对象里，所以 ping / 转发 / 协议计算全通用。
 * 这个模块只做三件事：
 *   1. 按思科的模式和语法解释命令（缩写、?、报错都按 IOS / ASA 的样子）；
 *   2. 把命令落到共用的网络对象上（能用现成华为命令实现的就转成华为命令执行，不能的直接改对象）；
 *   3. 用思科格式输出 show 命令。
 * 命令写法和中文备注在命令库 CMDLIB.cisco 里，这里不放命令表。
 */
(function (root) {
  var NE = root.NE;
  var LIB = root.CMDLIB || {};

  /* ======================= 设备型号 ======================= */
  function range(n, f) { var a = []; for (var i = 0; i < n; i++) a.push(f(i)); return a; }
  var T = {
    C9300: { key: 'C9300', model: 'C9300-24T', type: 'switch', label: '思科接入/汇聚交换机', vendor: 'Cisco', defaultHost: 'Switch',
      desc: 'Catalyst 9300：24×GE 电口 + 4×GE 上联（C9300-NM-4G）',
      ports: range(24, function (i) { return { name: 'GigabitEthernet1/0/' + (i + 1), kind: 'RJ45', speed: '1G' }; })
        .concat(range(4, function (i) { return { name: 'GigabitEthernet1/1/' + (i + 1), kind: 'COMBO', speed: '1G' }; })) },
    C9600X: { key: 'C9600X', model: 'C9606R (C9600X-SUP-2)', type: 'switch', label: '思科核心交换机', vendor: 'Cisco', defaultHost: 'Switch',
      desc: 'Catalyst 9600X 框式核心：16×10GE 光口 + 8×GE（模拟两块业务板）',
      ports: range(16, function (i) { return { name: 'TenGigabitEthernet1/0/' + (i + 1), kind: 'COMBO', speed: '10G' }; })
        .concat(range(8, function (i) { return { name: 'GigabitEthernet2/0/' + (i + 1), kind: 'RJ45', speed: '1G' }; })) },
    ISR4331: { key: 'ISR4331', model: 'ISR4331/K9', type: 'router', label: '思科路由器', vendor: 'Cisco', defaultHost: 'Router',
      desc: 'ISR 4331：3×GE 板载 + 2×GE（NIM-2GE-CU-SFP）',
      ports: range(3, function (i) { return { name: 'GigabitEthernet0/0/' + i, kind: 'RJ45', speed: '1G' }; })
        .concat(range(2, function (i) { return { name: 'GigabitEthernet0/1/' + i, kind: 'COMBO', speed: '1G' }; })) },
    ASA5506: { key: 'ASA5506', model: 'ASA5506-X', type: 'firewall', label: '思科防火墙', vendor: 'Cisco', defaultHost: 'ciscoasa',
      desc: 'ASA 5506-X：8×GE（GigabitEthernet1/1–1/8）',
      ports: range(8, function (i) { return { name: 'GigabitEthernet1/0/' + (i + 1), kind: 'RJ45', speed: '1G' }; }) }
  };
  if (NE && NE.TEMPLATES) Object.keys(T).forEach(function (k) { NE.TEMPLATES[k] = T[k]; });
  root.NEX_PALETTE = (root.NEX_PALETTE || []).concat([
    { key: 'C9300', ic: 'ic-sw3', name: '思科交换机', sub: 'Catalyst 9300' },
    { key: 'C9600X', ic: 'ic-sw3', name: '思科核心', sub: 'Catalyst 9600X' },
    { key: 'ISR4331', ic: 'ic-router', name: '思科路由器', sub: 'ISR 4331' },
    { key: 'ASA5506', ic: 'ic-fw', name: '思科防火墙', sub: 'ASA 5506-X' }
  ]);

  function isCisco(dev) { return !!dev && dev.vendor === 'Cisco'; }
  function fam(dev) { return dev.type === 'firewall' ? 'asa' : 'ios'; }
  function isSwitch(dev) { return dev.type === 'switch'; }

  /* ======================= 工具 ======================= */
  var IPRE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
  function isIp(s) { return IPRE.test(String(s || '')); }
  function maskToLen(m) { if (/^\d+$/.test(m)) return +m; return String(m).split('.').reduce(function (a, o) { var n = +o, c = 0; while (n) { c += n & 1; n >>= 1; } return a + c; }, 0); }
  function lenToMask(l) { var m = l === 0 ? 0 : (~0 << (32 - l)) >>> 0; return [m >>> 24, (m >>> 16) & 255, (m >>> 8) & 255, m & 255].join('.'); }
  function validMask(m) { if (!isIp(m)) return false; var l = maskToLen(m); return lenToMask(l) === m; }
  function wcToLen(w) { var l = maskToLen(w); return 32 - l; }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
  function lpad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }
  function ciscoMac(m) {
    var h = String(m || '').replace(/[^0-9a-f]/gi, '').toLowerCase();
    while (h.length < 12) h += '0';
    h = h.slice(0, 12);
    return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8, 12);
  }
  function parseVlist(s) {
    var out = [];
    String(s).split(',').forEach(function (p) {
      var m = p.match(/^(\d+)-(\d+)$/);
      if (m) { for (var v = +m[1]; v <= +m[2] && v <= 4094; v++) out.push(v); }
      else if (/^\d+$/.test(p)) out.push(+p);
    });
    return out.filter(function (v) { return v >= 1 && v <= 4094; });
  }
  function vlistText(arr) {
    if (arr === 'all') return '1-4094';
    var a = (arr || []).slice().sort(function (x, y) { return x - y; }), out = [], i = 0;
    while (i < a.length) { var j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j > i ? a[i] + '-' + a[j] : String(a[i])); i = j + 1; }
    return out.join(',') || 'none';
  }

  /* 接口名：思科输入（缩写）→ 设备内部名；内部名 → 思科显示名 */
  function normIf(dev, tok) {
    var m = String(tok || '').replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+){1,2})(\.\d+)?$/i);
    if (!m) return null;
    var w = m[1].toLowerCase(), base;
    if ('gigabitethernet'.indexOf(w) === 0) base = 'GigabitEthernet';
    else if (w.length >= 2 && 'tengigabitethernet'.indexOf(w) === 0) base = 'TenGigabitEthernet';
    else return null;
    var nums = m[2].split('/');
    if (nums.length === 2) { if (fam(dev) !== 'asa') return null; nums = [nums[0], '0', nums[1]]; }
    var name = base + nums.join('/');
    var port = dev.ports.find(function (p) { return p.name === name; });
    if (!port) return null;
    return { name: name, port: port, sub: m[3] ? +m[3].slice(1) : null };
  }
  function cName(dev, name) {
    if (!name) return '';
    var s = String(name).replace(/^Vlanif(\d+)$/, 'Vlan$1').replace(/^LoopBack(\d+)$/, 'Loopback$1');
    if (fam(dev) === 'asa') s = s.replace(/^GigabitEthernet1\/0\/(\d+)/, 'GigabitEthernet1/$1');
    return s;
  }
  function cShort(dev, name) {
    return cName(dev, name).replace(/^GigabitEthernet/, 'Gi').replace(/^TenGigabitEthernet/, 'Te');
  }
  function linkUp(dev, p) {
    if (!p || p.shutdown || !NE.Net.physUp(p)) return false;
    var peer = NE.Net.peerOf(dev, p);
    return !!(peer && peer.port && !peer.port.shutdown);
  }

  /* ======================= 设备状态 ======================= */
  function init(dev) {
    if (dev.cisco) return dev.cisco;
    var c = dev.cisco = {
      mode: 'user', ifName: null, sub: null, rangeList: null, vlanIds: null, svi: null, ospf: null, pool: null, acl: null, obj: null, line: null,
      log: [], startup: null, startupText: null, pending: null, hist: [], bootAt: Date.now(),
      enable: null, users: {}, domain: null, rsa: false, sshv2: false, pwenc: false, nolookup: false, banner: null,
      vty: { pw: null, login: null, transport: null }, con: {},
      ifx: {}, acls: {}, aclNum: {}, natRules: [], dhcpEx: [], defgw: null, iprouting: dev.type !== 'switch' ? true : true,
      stpMode: 'rapid-pvst', stpPrio: null,
      asa: { nameif: {}, sec: {}, acls: {}, agroups: {}, objs: {}, samesec: false, routes: [], mgmt: [] }
    };
    if (dev.type === 'router' || dev.type === 'firewall') dev.ports.forEach(function (p) { p.shutdown = true; });
    if (dev.type === 'firewall') ['trust', 'untrust', 'dmz', 'local'].forEach(function (z) { dev.zones = dev.zones || {}; dev.zones[z] = dev.zones[z] || []; });
    return c;
  }
  function ifx(dev, name) { var c = dev.cisco; return c.ifx[name] || (c.ifx[name] = {}); }

  /* 用华为命令落地（共用网络对象）。cmds 从系统视图开始。 */
  function vrp(dev, cmds, fromUser) {
    var errs = [], out = [];
    dev.__vrp = 1;
    try {
      NE.resetCli(dev);
      var list = fromUser ? cmds : ['system-view'].concat(cmds);
      for (var i = 0; i < list.length; i++) {
        var r = NE.execute(dev, list[i]);
        (r.lines || []).forEach(function (l) {
          l = String(l);
          if (/^\s*Error/.test(l)) errs.push(l.replace(/^\s*Error:\s*/, ''));
          out.push(l);
        });
      }
    } finally { NE.resetCli(dev); dev.__vrp = 0; }
    return { errs: errs, out: out };
  }
  function vrpView(dev) {
    var c = dev.cisco;
    switch (c.mode) {
      case 'if': return ['interface ' + c.ifName];
      case 'subif': return ['interface ' + c.ifName + '.' + c.sub];
      case 'svi': return ['interface Vlanif' + c.svi];
      default: return [];
    }
  }
  function curIfaces(dev) {
    var c = dev.cisco;
    if (c.mode === 'range' || c.mode === 'pc') return (c.rangeList || []).map(function (n) { return ['interface ' + n]; });
    return [vrpView(dev)];
  }
  function inEach(dev, cmds) {
    var errs = [];
    curIfaces(dev).forEach(function (ctx) { errs = errs.concat(vrp(dev, ctx.concat(cmds)).errs); });
    return errs;
  }
  function curPort(dev) { var c = dev.cisco; return c.ifName ? dev.ports.find(function (p) { return p.name === c.ifName; }) : null; }
  function curPorts(dev) {
    var c = dev.cisco;
    var names = c.mode === 'range' || c.mode === 'pc' ? c.rangeList || [] : (c.mode === 'if' ? [c.ifName] : []);
    return names.map(function (n) { return dev.ports.find(function (p) { return p.name === n; }); }).filter(Boolean);
  }
  function ifaceCtxByIp(dev, ip) {
    var p = dev.ports.find(function (x) { return x.ip && NE.sameSubnet(x.ip, x.mask, ip); });
    if (p) return ['interface ' + p.name];
    var v = (dev.vlanifs || []).find(function (x) { return x.ip && NE.sameSubnet(x.ip, x.mask, ip); });
    if (v) return ['interface Vlanif' + v.vlanId];
    var s = (dev.subifs || []).find(function (x) { return x.ip && NE.sameSubnet(x.ip, x.mask, ip); });
    if (s) return ['interface ' + NE.subifName(dev, s)];
    return null;
  }

  /* ======================= 命令匹配 ======================= */
  var COMPILED = { ios: [], asa: [] };
  (LIB.cisco || []).forEach(function (e) {
    var toks = e.p.split(/\s+/).map(function (t) {
      if (/^<.*>$/.test(t)) return { param: t.slice(1, -1) };
      return { kw: t.toLowerCase().split('|') };
    });
    var ent = { m: e.m, toks: toks, a: e.a, n: e.n, p: e.p };
    if (e.d === 'ios' || e.d === 'all') COMPILED.ios.push(ent);
    if (e.d === 'asa' || e.d === 'all') COMPILED.asa.push(ent);
  });
  function modeKey(c) { return c.mode === 'svi' ? 'if' : c.mode === 'pc' ? 'range' : c.mode === 'xm' ? 'xm-' + c.xm : c.mode; }
  function tokenize(line) {
    var raw = String(line).trim().split(/\s+/).filter(Boolean), out = [];
    for (var i = 0; i < raw.length; i++) {
      var t = raw[i];
      if (/^[a-z]+$/i.test(t) && raw[i + 1] && /^\d+\/[\d\/\.]*$/.test(raw[i + 1]) && /^(g|gi|gig|giga|gigabit|gigabitethernet|te|ten|tengig|tengigabitethernet|gigabitet\w*)$/i.test(t)) { out.push(t + raw[i + 1]); i++; continue; }
      var m = t.match(/^(vlan)(\d+)$/i);
      if (m && out.length && /^int/i.test(out[out.length - 1])) { out.push(m[1], m[2]); continue; }
      out.push(t);
    }
    return out;
  }
  function paramOk(kind, tok) {
    switch (kind) {
      case 'ip': case 'mask': case 'wc': return isIp(tok);
      case 'n': return /^\d+$/.test(tok);
      case 'vl': return /^[\d,\-]+$/.test(tok);
      case 'if': return /^[a-z][a-z\-]*\d+[\d\/\.]*$/i.test(tok);
      default: return true;
    }
  }
  function matchOne(e, toks) {
    var args = [], score = 0, kws = [];
    for (var i = 0; i < e.toks.length; i++) {
      var f = e.toks[i];
      if (i >= toks.length) return { ok: false, pos: i, incomplete: true };
      var t = toks[i], low = t.toLowerCase();
      if (f.param === 'rest') { args.push(toks.slice(i).join(' ')); return { ok: true, score: score + 1, args: args, kws: kws }; }
      if (f.kw) {
        var exact = f.kw.indexOf(low) >= 0;
        var hit = exact ? low : f.kw.find(function (k) { return k.indexOf(low) === 0; });
        if (!hit) return { ok: false, pos: i };
        kws.push(hit); args.push(hit); score += exact ? 3 : 2;
      } else {
        if (!paramOk(f.param, t)) return { ok: false, pos: i };
        args.push(t); score += 1;
      }
    }
    if (toks.length > e.toks.length) return { ok: false, pos: e.toks.length };
    return { ok: true, score: score, args: args, kws: kws };
  }
  function entriesFor(dev) {
    var mk = modeKey(dev.cisco);
    return COMPILED[fam(dev)].filter(function (e) { return e.m.indexOf(mk) >= 0; });
  }
  function match(dev, toks) {
    var list = entriesFor(dev), best = [], bestScore = -1, far = 0, incompleteAt = -1;
    list.forEach(function (e) {
      var r = matchOne(e, toks);
      if (r.ok) {
        if (r.score > bestScore) { bestScore = r.score; best = [{ e: e, r: r }]; }
        else if (r.score === bestScore) best.push({ e: e, r: r });
      } else {
        if (r.pos > far) far = r.pos;
        if (r.incomplete) incompleteAt = Math.max(incompleteAt, r.pos);
      }
    });
    if (best.length) {
      var acts = {}; best.forEach(function (b) { acts[b.e.a] = 1; });
      if (Object.keys(acts).length > 1) {
        // 扩展模块（addCmd）后注册的写法覆盖命令库里同分的旧写法
        var plus = best.filter(function (b) { return b.e.plus; });
        var pa = {}; plus.forEach(function (b) { pa[b.e.a] = 1; });
        if (plus.length && Object.keys(pa).length === 1) return plus[plus.length - 1];
        return { ambiguous: true };
      }
      return best[0];
    }
    if (incompleteAt >= toks.length) return { incomplete: true };
    return { invalid: true, pos: far };
  }
  function caretLine(dev, line, pos) {
    var toks = String(line).trim().split(/\s+/);
    var off = 0, s = String(line).replace(/^\s+/, '');
    var idx = 0;
    for (var i = 0; i < pos && i < toks.length; i++) { idx = s.indexOf(toks[i], idx) + toks[i].length; }
    if (pos < toks.length) idx = s.indexOf(toks[pos], idx);
    off = promptOf(dev).length + 1 + Math.max(0, idx);
    return new Array(off + 1).join(' ') + '^';
  }

  /* ======================= 提示符 ======================= */
  var MODE_SUFFIX = { pc: '(config-if)', mgmt: '(config-if)', config: '(config)', 'if': '(config-if)', svi: '(config-if)', subif: '(config-subif)', range: '(config-if-range)', vlan: '(config-vlan)',
    line: '(config-line)', router: '(config-router)', dhcp: '(dhcp-config)', obj: '(config-network-object)' };
  function promptOf(dev) {
    var c = init(dev), h = dev.hostname;
    if (c.pending && c.pending.prompt) return c.pending.prompt;
    if (dev.cli && dev.cli.pending) return '';
    if (c.mode === 'user') return h + '>';
    if (c.mode === 'priv') return h + '#';
    if (c.mode === 'nacl') return h + (c.acl && c.acl.ext ? '(config-ext-nacl)#' : '(config-std-nacl)#');
    if (c.mode === 'xm') return h + (c.xsuffix || '(config)') + '#';
    return h + (MODE_SUFFIX[c.mode] || '(config)') + '#';
  }

  /* ======================= ACL ======================= */
  function aclIdFor(dev, name, ext) {
    var c = dev.cisco;
    if (c.aclNum[name] != null) return c.aclNum[name];
    var id;
    if (/^\d+$/.test(name)) { var n = +name; id = n < 100 ? 2000 + n : 3000 + (n - 100); }
    else {
      var used = {}; Object.keys(c.aclNum).forEach(function (k) { used[c.aclNum[k]] = 1; });
      id = ext ? 3999 : 2999; while (used[id]) id--;
    }
    c.aclNum[name] = id;
    return id;
  }
  function parseAddr(toks, i) {
    var t = (toks[i] || '').toLowerCase();
    if (t === 'any') return { a: null, w: null, n: 1 };
    if (t === 'host' && isIp(toks[i + 1])) return { a: toks[i + 1], w: '0.0.0.0', n: 2 };
    if (isIp(toks[i]) && isIp(toks[i + 1])) return { a: toks[i], w: toks[i + 1], n: 2 };
    if (isIp(toks[i])) return { a: toks[i], w: '0.0.0.0', n: 1 };
    return null;
  }
  // 一条思科 ACE（permit/deny 之后的部分）→ 共用对象里的规则
  var PORTNAMES = { www: 80, http: 80, https: 443, telnet: 23, ftp: 21, 'ftp-data': 20, smtp: 25, domain: 53, pop3: 110, ssh: 22, tftp: 69, snmp: 161, bootps: 67, bootpc: 68, ntp: 123 };
  function pnum(t) { if (t == null) return null; var s2 = String(t).toLowerCase(); if (/^\d+$/.test(s2)) return +s2 <= 65535 ? +s2 : null; return PORTNAMES[s2] != null ? PORTNAMES[s2] : null; }
  /** eq/neq/gt/lt/range 端口条件 → 规则里的端口对象（与华为规则同结构，转发时按业务端口匹配） */
  function parsePort(toks, i) {
    var op = (toks[i] || '').toLowerCase();
    if (!/^(eq|neq|gt|lt|range)$/.test(op)) return null;
    var a = pnum(toks[i + 1]); if (a == null) return { bad: i + 1 };
    if (op === 'range') { var b = pnum(toks[i + 2]); if (b == null || b < a) return { bad: i + 2 }; return { c: { op: op, a: a, b: b, text: op + ' ' + toks[i + 1] + ' ' + toks[i + 2] }, n: 3 }; }
    return { c: { op: op, a: a, b: null, text: op + ' ' + toks[i + 1] }, n: 2 };
  }
  // 一条思科 ACE（permit/deny 之后的部分）→ 共用对象里的规则
  function parseAce(ext, action, rest) {
    var toks = String(rest || '').split(/\s+/).filter(Boolean), i = 0, rule = { action: action, proto: null, src: null, srcWildcard: null, dst: null, dstWildcard: null };
    if (ext) {
      var p = (toks[i] || '').toLowerCase();
      if (!/^(ip|icmp|tcp|udp|gre|esp|ospf|\d+)$/.test(p)) return { pos: i };
      rule.proto = p; i++;
    }
    var s = parseAddr(toks, i); if (!s) return { pos: i, incomplete: i >= toks.length };
    rule.src = s.a; rule.srcWildcard = s.w; i += s.n;
    if (ext) {
      var sp = parsePort(toks, i);
      if (sp) { if (sp.bad != null || !/^(tcp|udp)$/.test(rule.proto)) return { pos: sp.bad != null ? sp.bad : i }; rule.sport = sp.c; i += sp.n; }
      var d = parseAddr(toks, i); if (!d) return { pos: i, incomplete: i >= toks.length };
      rule.dst = d.a; rule.dstWildcard = d.w; i += d.n;
      var dp = parsePort(toks, i);
      if (dp) { if (dp.bad != null || !/^(tcp|udp)$/.test(rule.proto)) return { pos: dp.bad != null ? dp.bad : i }; rule.dport = dp.c; i += dp.n; }
      if (rule.proto === 'icmp' && toks[i] && /^(echo|echo-reply|unreachable|time-exceeded|ttl-exceeded)$/i.test(toks[i])) { rule.icmpType = toks[i].toLowerCase(); i++; }
      if (toks[i] && /^established$/i.test(toks[i])) { rule.established = true; i++; }
    }
    if (toks[i] && /^time-range$/i.test(toks[i]) && toks[i + 1]) { rule.timeRange = toks[i + 1]; i += 2; }
    if (toks[i] && /^log(-input)?$/i.test(toks[i])) { rule.logging = true; i++; }
    if (i < toks.length) return { pos: i };
    return { rule: rule };
  }
  function syncAcl(dev, name) {
    var c = dev.cisco, a = c.acls[name];
    var id = aclIdFor(dev, name, a && a.ext);
    dev.acl = (dev.acl || []).filter(function (x) { return x.id !== id; });
    if (!a) return id;
    dev.acl.push({ id: id, rules: a.aces.filter(function (x) { return x.rule; }).map(function (x) { var r = Object.assign({}, x.rule); r.ruleId = x.seq; return r; }) });
    return id;
  }
  function aceText(x) {
    var r = x.rule;
    function ad(a, w) { return a == null ? 'any' : (w === '0.0.0.0' ? 'host ' + a : a + ' ' + w); }
    if (x.remark) return 'remark ' + x.remark;
    return x.text || (r.action + (r.proto ? ' ' + r.proto : '') + ' ' + ad(r.src, r.srcWildcard) + (r.sport ? ' ' + r.sport.text : '') + (r.proto ? ' ' + ad(r.dst, r.dstWildcard) : '') + (r.dport ? ' ' + r.dport.text : '') + (r.icmpType ? ' ' + r.icmpType : '') + (r.timeRange ? ' time-range ' + r.timeRange : '') + (r.logging ? ' log' : ''));
  }

  /* ======================= NAT（IOS） ======================= */
  function syncNat(dev) {
    var c = dev.cisco;
    dev.ports.forEach(function (p) { p.nat = null; p.natServers = []; });
    (dev.subifs || []).forEach(function (s) { s.nat = null; });
    var outs = dev.ports.filter(function (p) { return ifx(dev, p.name).nat === 'outside'; });
    c.natRules.forEach(function (r) {
      if (r.kind === 'pat') {
        var p = dev.ports.find(function (x) { return x.name === r.iface; });
        if (p) p.nat = { aclId: aclIdFor(dev, r.list, false), addrGroup: null };
      } else {
        outs.forEach(function (p) {
          p.natServers.push({ proto: r.proto || null, globalIp: r.global, globalPort: r.gport || null, insideIp: r.local, insidePort: r.lport || null });
        });
      }
    });
  }

  /* ======================= 线路 / 用户 / SSH ======================= */
  function syncMgmt(dev) {
    var c = dev.cisco, v = c.vty, cmds = [];
    var users = Object.keys(c.users);
    cmds.push('aaa');
    users.forEach(function (u) {
      cmds.push('local-user ' + u + ' password irreversible-cipher ' + c.users[u].pw);
      cmds.push('local-user ' + u + ' privilege level ' + (c.users[u].priv != null ? c.users[u].priv : 1));
      cmds.push('local-user ' + u + ' service-type telnet ssh');
    });
    cmds.push('quit');
    var tr = v.transport || 'all';
    if (fam(dev) === 'asa') { tr = c.asa.mgmt.length ? c.asa.mgmt.map(function (m) { return m.kind; }).join(' ') : 'none'; v.login = users.length ? 'local' : (c.enable ? 'pw' : null); }
    cmds.push(/telnet|all/.test(tr) && (v.login || fam(dev) === 'asa') ? 'telnet server enable' : 'undo telnet server enable');
    if (c.rsa && /ssh|all/.test(tr)) cmds.push('stelnet server enable');
    cmds.push('user-interface vty 0 4');
    if (v.login === 'local') cmds.push('authentication-mode aaa');
    else if (v.login && v.pw) { cmds.push('authentication-mode password'); cmds.push('set authentication password cipher ' + v.pw); }
    else if (fam(dev) === 'asa' && c.enable) { cmds.push('authentication-mode password'); cmds.push('set authentication password cipher ' + c.enable); }
    cmds.push('quit');
    vrp(dev, cmds);
    // 没有 login 的 VTY 在思科上是不让进的
    if (!v.login && fam(dev) === 'ios') { dev.vty = dev.vty || {}; dev.vty.authMode = 'password'; dev.vty.password = null; }
  }

  /* ======================= ASA：区域 / 策略 / NAT ======================= */
  var ZONE_OF_NAME = { inside: 'trust', outside: 'untrust' };
  function asaZone(dev, nif) { return ZONE_OF_NAME[nif] || 'dmz'; }
  function asaIfByName(dev, nif) { var m = dev.cisco.asa.nameif; return Object.keys(m).find(function (k) { return m[k] === nif; }); }
  function objAddr(dev, name) {
    var o = dev.cisco.asa.objs[name];
    if (!o) return null;
    if (o.host) return { ip: o.host, prefix: 32 };
    if (o.subnet) return { ip: o.subnet, prefix: maskToLen(o.mask) };
    return null;
  }
  function asaAddr(dev, toks, i) {
    var t = (toks[i] || '').toLowerCase();
    if (t === 'any' || t === 'any4') return { v: 'any', n: 1 };
    if (t === 'host' && isIp(toks[i + 1])) return { v: { ip: toks[i + 1], prefix: 32 }, n: 2 };
    if (t === 'object' && toks[i + 1]) { var a = objAddr(dev, toks[i + 1]); return a ? { v: a, n: 2 } : null; }
    if (isIp(toks[i]) && isIp(toks[i + 1])) return { v: { ip: toks[i], prefix: maskToLen(toks[i + 1]) }, n: 2 };
    return null;
  }
  var SVC = { '80': 'http', www: 'http', http: 'http', '443': 'https', https: 'https', '53': 'dns', domain: 'dns', '21': 'ftp', ftp: 'ftp' };
  function parseAsaAce(dev, rest) {
    var toks = String(rest).split(/\s+/).filter(Boolean), i = 0;
    var proto = (toks[i++] || '').toLowerCase();
    if (!/^(ip|icmp|tcp|udp)$/.test(proto)) return { pos: 0 };
    var s = asaAddr(dev, toks, i); if (!s) return { pos: i }; i += s.n;
    var d = asaAddr(dev, toks, i); if (!d) return { pos: i }; i += d.n;
    var svc = proto === 'icmp' ? 'icmp' : 'any';
    if (toks[i] && /^eq$/i.test(toks[i])) { svc = SVC[String(toks[i + 1]).toLowerCase()] || 'any'; i += 2; }
    if (toks[i] && /^(echo|echo-reply)$/i.test(toks[i])) i++;
    if (toks[i] && /^log$/i.test(toks[i])) i++;
    if (i < toks.length) return { pos: i };
    return { proto: proto, src: s.v, dst: d.v, svc: svc };
  }
  function syncAsa(dev) {
    var a = dev.cisco.asa, z = { local: [], trust: [], untrust: [], dmz: [] };
    Object.keys(a.nameif).forEach(function (pn) { z[asaZone(dev, a.nameif[pn])].push(pn); });
    dev.zones = z;
    var pol = [];
    // ① 接口上应用了 ACL：这个口进来的流量只看 ACL（末尾隐含拒绝）
    Object.keys(a.agroups).forEach(function (nif) {
      var acl = a.acls[a.agroups[nif]] || [], zone = asaZone(dev, nif);
      acl.forEach(function (x, k) {
        pol.push({ name: 'acl-' + a.agroups[nif] + '-' + (k + 1), srcZone: zone, dstZone: 'any', action: x.action, service: x.svc, srcAddr: x.src, dstAddr: x.dst, desc: '' });
      });
      pol.push({ name: 'acl-' + a.agroups[nif] + '-implicit-deny', srcZone: zone, dstZone: 'any', action: 'deny', service: 'any', srcAddr: 'any', dstAddr: 'any', desc: '' });
    });
    // ② 安全级别：高 → 低 默认放行（相同级别要 same-security-traffic）
    var ifs = Object.keys(a.nameif);
    ifs.forEach(function (x) {
      ifs.forEach(function (y) {
        if (x === y) return;
        var lx = a.sec[x] == null ? 0 : a.sec[x], ly = a.sec[y] == null ? 0 : a.sec[y];
        var zx = asaZone(dev, a.nameif[x]), zy = asaZone(dev, a.nameif[y]);
        if (zx === zy) return;
        if (lx > ly || (lx === ly && a.samesec)) pol.push({ name: 'level-' + a.nameif[x] + '-' + a.nameif[y], srcZone: zx, dstZone: zy, action: 'permit', service: 'any', srcAddr: 'any', dstAddr: 'any', desc: '' });
      });
    });
    dev.securityPolicies = pol;
    // ③ NAT 对象
    dev.ports.forEach(function (p) { p.nat = null; p.natServers = []; });
    dev.acl = (dev.acl || []).filter(function (x) { return x.id < 2900 || x.id > 2999; });
    var nid = 2999;
    Object.keys(a.objs).forEach(function (on) {
      var o = a.objs[on]; if (!o.nat) return;
      var outIf = asaIfByName(dev, o.nat.out); var outP = outIf && dev.ports.find(function (p) { return p.name === outIf; });
      var addr = objAddr(dev, on); if (!outP || !addr) return;
      if (o.nat.kind === 'dynamic') {
        dev.acl.push({ id: nid, rules: [{ ruleId: 5, action: 'permit', proto: null, src: addr.ip, srcWildcard: lenToMask(32 - addr.prefix) === '0.0.0.0' && addr.prefix === 32 ? '0.0.0.0' : wildcard(addr.prefix), dst: null, dstWildcard: null }] });
        outP.nat = { aclId: nid, addrGroup: null }; nid--;
      } else {
        outP.natServers.push({ proto: o.nat.proto || null, globalIp: o.nat.global, globalPort: o.nat.gport || null, insideIp: addr.ip, insidePort: o.nat.lport || null });
      }
    });
  }
  function wildcard(prefix) { var m = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0; m = (~m) >>> 0; return [m >>> 24, (m >>> 16) & 255, (m >>> 8) & 255, m & 255].join('.'); }

  /* ======================= DHCP 辅助 ======================= */
  function syncDhcpIface(dev, pool) {
    if (!pool || !pool.gateway) return;
    var ctx = ifaceCtxByIp(dev, pool.gateway);
    if (ctx) vrp(dev, ['dhcp enable'].concat(ctx, ['dhcp select global']));
  }
  function applyDhcpEx(dev) {
    var c = dev.cisco;
    (dev.dhcp && dev.dhcp.pools || []).forEach(function (pl) {
      c.dhcpEx.forEach(function (ex) {
        if (!pl.network || !NE.sameSubnet(ex[0], pl.mask, pl.network)) return;
        vrp(dev, ['ip pool ' + pl.name, 'excluded-ip-address ' + ex[0] + (ex[1] ? ' ' + ex[1] : ''), 'quit']);
      });
    });
  }

  /* ======================= 执行 ======================= */
  var R = {}; // 动作 → 处理函数（返回 {lines} 或 {err:'...'}）
  function ok(lines) { return { lines: lines || [] }; }
  function nolog(lines) { return { lines: lines || [], nolog: true }; }
  function bad(msg, hint) { return { err: msg, hint: hint }; }
  function enterMode(c, mode, patch) { c.mode = mode; Object.keys(patch || {}).forEach(function (k) { c[k] = patch[k]; }); }

  R.enable = function (dev) {
    var c = dev.cisco;
    if (c.enable) { c.pending = { kind: 'enable', tries: 0, prompt: 'Password: ' }; return ok([]); }
    if (fam(dev) === 'asa') { c.pending = { kind: 'enable', tries: 0, prompt: 'Password: ', open: true }; return ok([]); }
    c.mode = 'priv'; return ok([]);
  };
  R.disable = function (dev) { dev.cisco.mode = 'user'; return ok([]); };
  R.logout = function (dev) { var c = dev.cisco; c.mode = 'user'; return ok(['', dev.hostname + ' con0 is now available', '', 'Press RETURN to get started.', '']); };
  R.conft = function (dev) { dev.cisco.mode = 'config'; return ok(fam(dev) === 'asa' ? [] : ['Enter configuration commands, one per line.  End with CNTL/Z.']); };
  R.end = function (dev) { dev.cisco.mode = 'priv'; return ok(fam(dev) === 'asa' ? [] : ['%SYS-5-CONFIG_I: Configured from console by console']); };
  R.exit = function (dev) {
    var c = dev.cisco;
    if (c.mode === 'config') c.mode = 'priv';
    else if (c.mode === 'priv' || c.mode === 'user') return R.logout(dev);
    else if (c.mode === 'xm' && c.xparent) { var pr = c.xparent; c.xparent = null; c.xm = pr.xm; c.xsuffix = pr.xsuffix; c.xctx = pr.xctx; }
    else c.mode = 'config';
    return ok([]);
  };
  R.do = function (dev, a) {
    var c = dev.cisco, saved = Object.assign({}, c);
    c.mode = 'priv';
    var r = run(dev, a[1], true);
    ['mode', 'ifName', 'sub', 'rangeList', 'vlanIds', 'svi', 'ospf', 'pool', 'acl', 'obj', 'line', 'pcId', 'xm', 'xctx'].forEach(function (k) { c[k] = saved[k]; });
    return r;
  };
  R.noop = function () { return ok([]); };
  R.asa_mgmt = function (dev) { dev.cisco.mode = 'mgmt'; return ok([]); };
  R.save = function (dev) {
    var c = dev.cisco;
    c.startup = c.log.slice(); c.startupText = runningConfig(dev, true); c.savedAt = Date.now();
    dev.savedConfig = NE.runningConfig(dev); dev.lastSaved = Date.now();
    return ok(fam(dev) === 'asa' ? ['Building configuration...', 'Cryptochecksum: 3f1c9a2b 7d04e5c1 9a6b2f80 11d3c7e4', '', '2846 bytes copied in 0.210 secs', '[OK]'] : ['Building configuration...', '[OK]']);
  };
  /* R9 补：copy running-config flash:名 存成文件，boot config 指定下次启动用哪个文件（IOS 配置基础手册 boot config / copy 写法） */
  R.copyf = function (dev, a) {
    var dst = a[a.length - 1];
    if (/^(startup-config|nvram:startup-config)$/i.test(dst)) return R.copyrs(dev);
    if (!/^(flash|bootflash|disk0|slot0):\/?[\w.\-]+$/i.test(dst)) return ok(['%Error opening ' + dst + ' (Invalid argument)']);
    var nm = dst.replace(/:\/?/, ':').split(':')[1];
    dev.cisco.pending = { kind: 'copyf', fs: dst.split(':')[0].toLowerCase(), prompt: 'Destination filename [' + nm + ']? ' }; return ok([]);
  };
  R.bootcfg = function (dev, a) {
    var f = a[a.length - 1];
    if (/^no$/i.test(a[0])) { dev.cfgBoot = null; return ok([]); }
    if (!/^(flash|bootflash|disk0|slot0):\/?[\w.\-]+$/i.test(f)) return bad('invalid', a.length - 1);
    dev.cfgBoot = f.replace(/:\/?/, ':').toLowerCase().replace(/^(\w+):/, '$1:'); return ok([]);
  };
  R.copyrs = function (dev) { dev.cisco.pending = { kind: 'copy', prompt: 'Destination filename [startup-config]? ' }; return ok([]); };
  R.erase = function (dev) { dev.cisco.pending = { kind: 'erase', prompt: 'Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]' }; return ok([]); };
  R.reload = function (dev) {
    var c = dev.cisco, dirty = JSON.stringify(c.log) !== JSON.stringify(c.startup || []);
    c.pending = dirty ? { kind: 'reload-save', prompt: 'System configuration has been modified. Save? [yes/no]: ' } : { kind: 'reload', prompt: 'Proceed with reload? [confirm]' };
    return ok([]);
  };
  R.ping = function (dev, a) {
    var ip = a[1], r = vrp(dev, ['ping ' + ip], true);
    var okN = r.out.filter(function (l) { return /Reply from|bytes from/i.test(l); }).length;
    var tot = 5, marks = ''; for (var i = 0; i < tot; i++) marks += i < Math.min(okN, tot) ? '!' : '.';
    if (okN > 0 && okN < tot) marks = '.' + marks.slice(1);
    var out = ['Type escape sequence to abort.', 'Sending 5, 100-byte ICMP Echos to ' + ip + ', timeout is 2 seconds:', marks,
      'Success rate is ' + Math.round(okN / tot * 100) + ' percent (' + okN + '/' + tot + ')' + (okN ? ', round-trip min/avg/max = 1/2/4 ms' : '')];
    r.out.filter(function (l) { return /^\/\/ /.test(l); }).forEach(function (l) { out.push(l); });
    return ok(out);
  };
  R.tracert = function (dev, a) {
    var r = vrp(dev, ['tracert ' + a[1]], true);
    var out = ['Type escape sequence to abort.', 'Tracing the route to ' + a[1], 'VRF info: (vrf in name/id, vrf out name/id)'];
    var n = 0;
    r.out.forEach(function (l) {
      var m = l.match(/^\s*(\d+)\s+(.*)$/);
      if (m && /\d+\.\d+\.\d+\.\d+|\*/.test(m[2])) { n++; out.push(lpad(m[1], 2) + ' ' + m[2].replace(/\s+/g, ' ')); }
      else if (/^\/\/ /.test(l)) out.push(l);
    });
    return ok(out);
  };
  R.telnet = function (dev, a) {
    dev.__vrp = 1; NE.resetCli(dev);
    var r;
    try { r = NE.execute(dev, 'telnet ' + a[1]); } finally { dev.__vrp = 0; }
    // IOS 原文：不可达 → % Connection timed out; remote host not responding；对方没开服务 → % Connection refused by remote host
    var L = (r.lines || []).filter(function (l) { return !/Press CTRL_\] to quit telnet mode/.test(l); }).map(function (l) {
      if (typeof l !== 'string') return l;
      if (/^\s*Trying (\S+) \.\.\.$/.test(l)) return l.trim().replace(/\.\.\.$/, '... ');
      if (/Can't connect to the remote host|Can not connect to the remote host/.test(l)) return '% Connection timed out; remote host not responding';
      if (/Failed to connect to the remote host|does not support telnet/.test(l)) return '% Connection refused by remote host';
      return l;
    });
    return { lines: L, remoteDevice: r.remoteDevice, passthru: true };
  };

  /* ---- show ---- */
  R.show_run = function (dev) { return ok(runningConfig(dev)); };
  R.show_start = function (dev) {
    var c = dev.cisco;
    if (!c.startupText) return ok(['startup-config is not present']);
    return ok(c.startupText);
  };
  R.show_clock = function () {
    var d = new Date(), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    function z(n) { return n < 10 ? '0' + n : n; }
    return ok(['*' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()) + '.' + String(d.getMilliseconds()).padStart(3, '0') + ' CST ' + W[d.getDay()] + ' ' + M[d.getMonth()] + ' ' + d.getDate() + ' ' + d.getFullYear()]);
  };
  R.show_hist = function (dev) { return ok(dev.cisco.hist.slice(-20).map(function (h) { return '  ' + h; })); };
  function uptime(dev) {
    var s = Math.floor((Date.now() - dev.cisco.bootAt) / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
    return (h ? h + ' hour' + (h > 1 ? 's' : '') + ', ' : '') + (m % 60) + ' minute' + (m % 60 === 1 ? '' : 's');
  }
  R.show_ver = function (dev) {
    if (fam(dev) === 'asa') return ok(['', 'Cisco Adaptive Security Appliance Software Version 9.16(4)', 'SSP Operating System Version 2.10(1.162)', 'Device Manager Version 7.18(1)', '',
      'Compiled on Thu 14-Jul-22 by builders', 'System image file is "disk0:/asa9-16-4-lfbff-k8.SPA"', 'Config file at boot was "startup-config"', '',
      dev.hostname + ' up ' + uptime(dev), '', 'Hardware:   ASA5506, 4096 MB RAM, CPU Atom C2000 series 1250 MHz, 1 CPU (4 cores)', '',
      ' 1: Ext: GigabitEthernet1/1  : address is 00a7.42aa.0102, irq 255', ' ...', 'License mode: Smart Licensing（模拟）', '', 'Configuration register is 0x1']);
    var sw = isSwitch(dev);
    var plat = sw ? (dev.key === 'C9600X' ? 'C9600X' : 'C9300') : 'ISR4300';
    return ok(['Cisco IOS XE Software, Version 17.09.04a', 'Cisco IOS Software [Cupertino], ' + (sw ? 'Catalyst L3 Switch' : 'ISR') + ' Software (' + (sw ? 'CAT9K_IOSXE' : 'X86_64_LINUX_IOSD-UNIVERSALK9-M') + '), Version 17.9.4a, RELEASE SOFTWARE (fc3)',
      'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2023 by Cisco Systems, Inc.', '',
      dev.hostname + ' uptime is ' + uptime(dev), 'System returned to ROM by Reload Command', 'System image file is "flash:packages.conf"', '',
      'cisco ' + dev.model + ' (' + plat + ') processor with 1419496K/6147K bytes of memory.', 'Processor board ID FOC2345X0AB（模拟）',
      dev.ports.length + ' Gigabit Ethernet interfaces', '32768K bytes of non-volatile configuration memory.', '', 'Configuration register is 0x102']);
  };
  function l3Rows(dev) {
    var rows = [];
    dev.ports.forEach(function (p) {
      var st = p.shutdown ? 'administratively down' : (linkUp(dev, p) ? 'up' : 'down');
      var pr = p.shutdown ? 'down' : (linkUp(dev, p) ? 'up' : 'down');
      rows.push({ n: cName(dev, p.name), ip: p.ip || 'unassigned', m: p.ip ? 'manual' : 'unset', st: st, pr: pr });
    });
    (dev.subifs || []).forEach(function (s) {
      var par = dev.ports.find(function (p) { return p.id === s.parentPortId; });
      var up = par && linkUp(dev, par) && !s.shutdown;
      rows.push({ n: cName(dev, NE.subifName(dev, s)), ip: s.ip || 'unassigned', m: s.ip ? 'manual' : 'unset', st: up ? 'up' : 'down', pr: up ? 'up' : 'down' });
    });
    if (isSwitch(dev)) {
      var vis = (dev.vlanifs || []).slice();
      if (!vis.some(function (v) { return v.vlanId === 1; })) rows.push({ n: 'Vlan1', ip: 'unassigned', m: 'unset', st: 'administratively down', pr: 'down' });
      vis.sort(function (a, b) { return a.vlanId - b.vlanId; }).forEach(function (v) {
        var up = v.enabled !== false && dev.ports.some(function (p) { return linkUp(dev, p) && p.mode !== 'routed' && (p.mode === 'trunk' || p.vlan === v.vlanId); });
        rows.push({ n: 'Vlan' + v.vlanId, ip: v.ip || 'unassigned', m: v.ip ? 'manual' : 'unset', st: v.enabled === false ? 'administratively down' : (up ? 'up' : 'down'), pr: up ? 'up' : 'down' });
      });
    }
    return rows;
  }
  R.show_ipib = function (dev) {
    var asa = fam(dev) === 'asa';
    var out = [pad('Interface', asa ? 27 : 23) + pad('IP-Address', 16) + 'OK? Method Status                Protocol'];
    var rr = l3Rows(dev);
    // ASA 列表里有管理口 Management1/1（缺省关）
    if (asa && !rr.some(function (r) { return /^Management/.test(r.n); })) rr.push({ n: 'Management1/1', ip: 'unassigned', m: 'unset', st: 'administratively down', pr: 'down' });
    rr.forEach(function (r) { out.push(pad(r.n, asa ? 26 : 22) + ' ' + pad(r.ip, 15) + ' ' + 'YES ' + pad(asa && r.m === 'manual' ? 'CONFIG' : r.m, 7) + pad(r.st, 22) + r.pr); });
    return ok(out);
  };
  R.show_ifst = function (dev) {
    if (!isSwitch(dev)) return bad('invalid');
    var out = ['', 'Port         Name               Status       Vlan       Duplex  Speed Type'];
    dev.ports.forEach(function (p) {
      var st = p.shutdown ? 'disabled' : (linkUp(dev, p) ? 'connected' : 'notconnect');
      var vl = p.mode === 'routed' ? 'routed' : (p.mode === 'trunk' ? 'trunk' : String(p.vlan || 1));
      var up = st === 'connected';
      var ty = (p.kind !== 'RJ45') ? (/^Ten/.test(p.name) ? 'SFP-10GBase-SR' : '1000BaseSX SFP') : '10/100/1000BaseTX';
      out.push(pad(cShort(dev, p.name), 13) + pad((p.desc || '').slice(0, 18), 19) + pad(st, 13) + pad(vl, 11) + lpad(up ? 'a-full' : 'auto', 6) + ' ' + lpad(up ? (/^Ten/.test(p.name) ? 'a-10G' : 'a-1000') : 'auto', 6) + ' ' + ty);
    });
    return ok(out);
  };
  function vlanName(dev, v) {
    var m = dev.vlanMeta && dev.vlanMeta[v];
    if (m && m.name) return m.name;
    return v === 1 ? 'default' : 'VLAN' + String(v).padStart(4, '0');
  }
  R.show_vlan = function (dev) {
    if (!isSwitch(dev)) return bad('invalid');
    var out = ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
    dev.vlans.slice().sort(function (a, b) { return a - b; }).forEach(function (v) {
      var ports = dev.ports.filter(function (p) { return p.mode !== 'trunk' && p.mode !== 'routed' && p.trunkId == null && (p.vlan || 1) === v; }).map(function (p) { return cShort(dev, p.name); });
      var lines = [], cur = '';
      ports.forEach(function (n) { var add = (cur ? ', ' : '') + n; if ((cur + add).length > 31) { lines.push(cur + ','); cur = n; } else cur += add; });
      if (cur || !lines.length) lines.push(cur);
      out.push(pad(v, 5) + pad(vlanName(dev, v), 33) + pad('active', 10) + lines[0]);
      for (var i = 1; i < lines.length; i++) out.push(pad('', 48) + lines[i]);
    });
    ['1002 fddi-default', '1003 token-ring-default', '1004 fddinet-default', '1005 trnet-default'].forEach(function (s) { var p = s.split(' '); out.push(pad(p[0], 5) + pad(p[1], 33) + 'act/unsup'); });
    return ok(out);
  };
  R.show_trunk = function (dev) {
    if (!isSwitch(dev)) return bad('invalid');
    var tr = dev.ports.filter(function (p) { return p.mode === 'trunk' && linkUp(dev, p); });
    if (!tr.length) return ok([]);
    var out = ['', 'Port        Mode             Encapsulation  Status        Native vlan'];
    tr.forEach(function (p) { out.push(pad(cShort(dev, p.name), 12) + pad('on', 17) + pad('802.1q', 15) + pad('trunking', 14) + (p.vlan || 1)); });
    out.push('', 'Port        Vlans allowed on trunk');
    tr.forEach(function (p) { out.push(pad(cShort(dev, p.name), 12) + vlistText(p.allowedVlans)); });
    out.push('', 'Port        Vlans allowed and active in management domain');
    tr.forEach(function (p) {
      var act = dev.vlans.filter(function (v) { return p.allowedVlans === 'all' || p.allowedVlans.indexOf(v) >= 0; });
      out.push(pad(cShort(dev, p.name), 12) + vlistText(act));
    });
    out.push('', 'Port        Vlans in spanning tree forwarding state and not pruned');
    tr.forEach(function (p) {
      var act = dev.vlans.filter(function (v) { return p.allowedVlans === 'all' || p.allowedVlans.indexOf(v) >= 0; });
      out.push(pad(cShort(dev, p.name), 12) + vlistText(act));
    });
    return ok(out);
  };
  R.show_if = function (dev, a) {
    var r = normIf(dev, a[2]);
    if (!r) return bad('invalid', 2);
    var p = r.port, up = linkUp(dev, p);
    var mac = ciscoMac(NE.macOf(dev)).slice(0, 12) + String(dev.ports.indexOf(p) + 1).padStart(2, '0').slice(-2);
    return ok([cName(dev, p.name) + ' is ' + (p.shutdown ? 'administratively down' : (up ? 'up' : 'down')) + ', line protocol is ' + (up ? 'up (connected)' : 'down (notconnect)'),
      '  Hardware is Gigabit Ethernet, address is ' + mac + ' (bia ' + mac + ')',
      p.desc ? '  Description: ' + p.desc : null,
      p.ip ? '  Internet address is ' + p.ip + '/' + p.mask : null,
      '  MTU 1500 bytes, BW ' + (/^Ten/.test(p.name) ? '10000000' : '1000000') + ' Kbit/sec, DLY 10 usec,',
      '  Encapsulation ARPA, loopback not set', '  ' + (up ? 'Full-duplex, 1000Mb/s' : 'Auto-duplex, Auto-speed') + ', media type is ' + (p.kind === 'SFP' ? 'SFP' : '10/100/1000BaseTX'),
      '  5 minute input rate 0 bits/sec, 0 packets/sec', '  5 minute output rate 0 bits/sec, 0 packets/sec'].filter(function (x) { return x != null; }));
  };
  R.show_mac = function (dev) {
    if (!isSwitch(dev)) return bad('invalid');
    var rows = NE.computeMacTable ? NE.computeMacTable(dev) : [];
    var out = ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'];
    rows.forEach(function (r) { out.push(lpad(r.vlan, 4) + '    ' + pad(ciscoMac(r.mac), 18) + pad('DYNAMIC', 12) + cShort(dev, r.port)); });
    out.push('Total Mac Addresses for this criterion: ' + rows.length);
    return ok(out);
  };
  R.show_arp = function (dev) {
    var r = vrp(dev, ['display arp'], true), asa = fam(dev) === 'asa';
    var out = asa ? [] : ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
    var mine = ciscoMac(NE.macOf(dev));
    if (!asa) l3Rows(dev).forEach(function (x) { if (x.ip !== 'unassigned' && x.pr === 'up') out.push('Internet  ' + pad(x.ip, 17) + lpad('-', 9) + '   ' + pad(mine, 16) + 'ARPA   ' + x.n); });
    r.out.forEach(function (l) {
      var m = l.match(/^(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f]{1,2}(?:-[0-9a-f]{1,2}){5})\S*\s+\S*\s*(\w+)\s+(\S+)/i);
      if (!m) return;
      if (asa) out.push('\t' + pad(dev.cisco.asa.nameif[m[4]] || cName(dev, m[4]), 9) + m[1] + ' ' + ciscoMac(m[2]) + ' 12');
      else out.push('Internet  ' + pad(m[1], 17) + lpad('0', 9) + '   ' + pad(ciscoMac(m[2]), 16) + 'ARPA   ' + cName(dev, m[4]));
    });
    return ok(out);
  };
  function parseRoutes(dev) {
    var r = vrp(dev, ['display ip routing-table'], true), rows = [];
    r.out.forEach(function (l) {
      // 华为路由表 R3 起目的地址右对齐（行首有空格），这里放宽行首
      var m = l.match(/^\s*(\d+\.\d+\.\d+\.\d+)\/(\d+)\s+(\w+)\s+(\d+)\s+(\d+)\s+\S*\s+(\d+\.\d+\.\d+\.\d+)\s+(\S+)/);
      if (m) rows.push({ dest: m[1], len: +m[2], proto: m[3], pre: +m[4], cost: +m[5], nh: m[6], ifn: m[7] });
    });
    // 华为特有的 InLoopBack0 四条与子网广播 /32 不是思科路由表里的东西：只留本机接口地址的 /32（思科 L 路由）
    var own = {};
    dev.ports.forEach(function (p) { if (p.ip) own[p.ip] = 1; });
    (dev.vlanifs || []).forEach(function (v) { if (v.ip) own[v.ip] = 1; });
    (dev.subifs || []).forEach(function (v) { if (v.ip) own[v.ip] = 1; });
    (dev.loopbacks || []).forEach(function (v) { if (v.ip) own[v.ip] = 1; });
    return rows.filter(function (x) {
      if (/^InLoopBack/i.test(x.ifn) || /^127\./.test(x.dest)) return false;
      if (x.proto === 'Direct' && x.len === 32 && x.nh === '127.0.0.1' && !own[x.dest]) return false;
      return true;
    });
  }
  R.show_route = function (dev) {
    var asa = fam(dev) === 'asa', rows = parseRoutes(dev);
    var out = asa
      // ASA 9.x 的 Codes 表头（多了 V - VPN、P、+、SI 几行），Gateway 行前没有空行
      ? ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area',
        '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2', '       E1 - OSPF external type 1, E2 - OSPF external type 2, V - VPN',
        '       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2', '       ia - IS-IS inter area, * - candidate default, U - per-user static route',
        '       o - ODR, P - periodic downloaded static route, + - replicated route', '       SI - Static InterArea']
      : ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area',
      '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2', '       E1 - OSPF external type 1, E2 - OSPF external type 2',
      '       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2', '       * - candidate default, U - per-user static route, o - ODR', ''];
    var def = rows.find(function (x) { return x.dest === '0.0.0.0' && x.len === 0; });
    out.push(def ? 'Gateway of last resort is ' + def.nh + ' to network 0.0.0.0' : 'Gateway of last resort is not set', '');
    function ifn(n) { return asa ? (dev.cisco.asa.nameif[n] || cName(dev, n)) : cName(dev, n); }
    var order = rows.slice().sort(function (a, b) { return NE.ipToInt(a.dest) - NE.ipToInt(b.dest) || a.len - b.len; });
    // IOS 按主类网络分组：同一主类下掩码都一样且不等于主类掩码 → "x/len is subnetted, N subnets"；掩码不一 → "x/8 is variably subnetted, N subnets, M masks"
    function classLen(ip) { var o = +ip.split('.')[0]; return o < 128 ? 8 : o < 192 ? 16 : o < 224 ? 24 : 32; }
    function major(ip, l) { return NE.intToIp((NE.ipToInt(ip) & (l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0)) >>> 0); }
    var groups = {};
    if (!asa) order.forEach(function (x) { var cl = classLen(x.dest); if (x.len < cl) return; var k = major(x.dest, cl); (groups[k] = groups[k] || { cl: cl, rows: [] }).rows.push(x); });
    var shown = {};
    order.forEach(function (x) {
      if (!asa) {
        var cl = classLen(x.dest), k = major(x.dest, cl), g = x.len >= cl ? groups[k] : null;
        if (g && !shown[k]) {
          shown[k] = 1;
          var masks = {}; g.rows.forEach(function (y) { masks[y.len] = 1; });
          var mk = Object.keys(masks);
          if (mk.length > 1) out.push('      ' + k + '/' + cl + ' is variably subnetted, ' + g.rows.length + ' subnets, ' + mk.length + ' masks');
          else if (+mk[0] !== cl) out.push('      ' + k + '/' + mk[0] + ' is subnetted, ' + g.rows.length + ' subnet' + (g.rows.length > 1 ? 's' : ''));
          else g.flat = true;
        }
        x._in = !!(g && !g.flat);
      }
      var code, txt;
      if (x.proto === 'Direct') {
        if (x.len === 32 && x.nh === '127.0.0.1') code = 'L'; else code = 'C';
        txt = x.dest + '/' + x.len + ' is directly connected, ' + ifn(x.ifn);
        if (asa) txt = x.dest + ' ' + lenToMask(x.len) + ' is directly connected, ' + ifn(x.ifn);
      } else {
        code = x.proto === 'Static' ? 'S' : x.proto === 'OSPF' ? 'O' : x.proto === 'RIP' ? 'R' : '?';
        if (x.dest === '0.0.0.0' && x.len === 0) code += '*';
        var ad = x.proto === 'Static' ? 1 : x.proto === 'OSPF' ? 110 : x.proto === 'RIP' ? 120 : x.pre;
        txt = (asa ? x.dest + ' ' + lenToMask(x.len) : x.dest + '/' + x.len) + ' [' + ad + '/' + x.cost + '] via ' + x.nh + (x.proto === 'Static' ? (asa ? ', ' + ifn(x.ifn) : '') : ', 00:00:12, ' + ifn(x.ifn));
      }
      out.push(pad(code, asa ? 9 : (x._in ? 9 : 6)) + txt);
    });
    return ok(out);
  };
  R.show_ospfnb = function (dev) {
    var out0 = ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'];
    // R14：Pri、邻居角色（DR/BDR/DROTHER，P2P 为 -）、Dead Time 倒计时按 ospf_timers.js
    if (root.NEX_OSPFT && dev.ospf && dev.ospf.enabled) return ok(out0.concat(root.NEX_OSPFT.ciscoRows(dev, function (n) { return cName(dev, n); })));
    var r = vrp(dev, ['display ospf peer brief'], true);
    var out = out0.slice();
    r.out.forEach(function (l) {
      var m = l.match(/^\s*(\d+\.\d+\.\d+\.\d+)\s+(\S+)\s+(\d+\.\d+\.\d+\.\d+)\s+(\w+)/);
      if (!m) return;
      var p = dev.ports.find(function (x) { return x.name === m[2]; }), addr = '-';
      if (p) { var peer = NE.Net.peerOf(dev, p); if (peer && peer.port && peer.port.ip) addr = peer.port.ip; }
      out.push(pad(m[3], 16) + lpad('1', 3) + '   ' + pad(String(m[4]).toUpperCase() === 'FULL' ? 'FULL/DR' : String(m[4]).toUpperCase(), 16) + pad('00:00:35', 12) + pad(addr, 16) + cName(dev, m[2]));
    });
    return ok(out);
  };
  R.show_proto = function (dev) {
    var out = [];
    if (dev.ospf && dev.ospf.enabled) {
      out.push('Routing Protocol is "ospf ' + dev.ospf.pid + '"', '  Router ID ' + (dev.ospf.routerId || '-'), '  Routing for Networks:');
      (dev.ospf.areas || []).forEach(function (ar) { ar.networks.forEach(function (n) { out.push('    ' + n.ip + ' ' + n.wildcard + ' area ' + areaNum(ar.areaId)); }); });
      out.push('  Distance: (default is 110)', '');
    }
    if (dev.rip && dev.rip.enabled) {
      out.push('Routing Protocol is "rip"', '  Default version control: send version ' + (dev.rip.version || 1) + ', receive version ' + (dev.rip.version || 1), '  Routing for Networks:');
      (dev.rip.networks || []).forEach(function (n) { out.push('    ' + n.ip); });
      out.push('  Distance: (default is 120)', '');
    }
    if (!out.length) out.push('*** IP Routing is NSF aware ***', '');
    return ok(out);
  };
  function areaNum(id) { var p = String(id).split('.'); return p.length === 4 ? String(((+p[0] << 24) >>> 0) + (+p[1] << 16) + (+p[2] << 8) + +p[3]) : String(id); }
  R.show_acl = function (dev) {
    var out = [];
    if (fam(dev) === 'asa') {
      var A = dev.cisco.asa.acls;
      Object.keys(A).forEach(function (n) {
        out.push('access-list ' + n + '; ' + A[n].length + ' elements; name hash: 0x' + (n.length * 2654435761 >>> 0).toString(16).slice(0, 8));
        A[n].forEach(function (x, i) { out.push('access-list ' + n + ' line ' + (i + 1) + ' extended ' + x.text + ' (hitcnt=0)'); });
      });
      return ok(out);
    }
    var C = dev.cisco.acls;
    Object.keys(C).forEach(function (n) {
      var a = C[n];
      out.push((a.ext ? 'Extended' : 'Standard') + ' IP access list ' + n);
      a.aces.forEach(function (x) {
        var t = aceText(x);
        if (!a.ext) t = t.replace(/^(permit|deny) (\S+) (\d+\.\d+\.\d+\.\d+)$/, '$1 $2, wildcard bits $3').replace(/host /, '');
        out.push('    ' + x.seq + ' ' + t);
      });
    });
    return ok(out);
  };
  R.show_nat = function (dev) {
    var r = vrp(dev, ['display nat session all'], true), asa = fam(dev) === 'asa', out = [];
    var rows = [];
    r.out.forEach(function (l) {
      var m = l.match(/^\s*(\w+)\s+(\d+\.\d+\.\d+\.\d+):(\d+)\s+(\d+\.\d+\.\d+\.\d+):(\d+)\s+(\d+\.\d+\.\d+\.\d+):(\d+)/);
      if (m) rows.push({ pro: m[1].toLowerCase(), il: m[2] + ':' + m[3], ig: m[4] + ':' + m[5], og: m[6] + ':' + m[7] });
    });
    if (asa) {
      out.push(rows.length + ' in use, ' + rows.length + ' most used');
      rows.forEach(function (x) { out.push('ICMP PAT from inside:' + x.il.replace(':', '/') + ' to outside:' + x.ig.replace(':', '/') + ' flags ri idle 0:00:01 timeout 0:00:30'); });
      return ok(out);
    }
    out.push('Pro  Inside global         Inside local          Outside local         Outside global');
    rows.forEach(function (x) { out.push(pad(x.pro, 5) + pad(x.ig, 22) + pad(x.il, 22) + pad(x.og, 22) + x.og); });
    dev.cisco.natRules.filter(function (n) { return n.kind !== 'pat'; }).forEach(function (n) {
      out.push(pad(n.proto || '---', 5) + pad(n.global + (n.gport ? ':' + n.gport : ''), 22) + pad(n.local + (n.lport ? ':' + n.lport : ''), 22) + pad('---', 22) + '---');
    });
    out.push('Total number of translations: ' + (rows.length + dev.cisco.natRules.filter(function (n) { return n.kind !== 'pat'; }).length));
    return ok(out);
  };
  R.show_dhcpb = function (dev) {
    var out = ['Bindings from all pools not associated with VRF:', 'IP address      Client-ID/              Lease expiration        Type       State      Interface', '                Hardware address/', '                User name'];
    (dev.dhcp && dev.dhcp.leases || []).forEach(function (l) {
      var exp = new Date((l.t || Date.now()) + 86400000), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      var hh = exp.getHours() % 12 || 12, ap = exp.getHours() < 12 ? 'AM' : 'PM';
      out.push(pad(l.ip, 16) + pad('01' + ciscoMac(l.mac).replace(/\./g, '').replace(/(.{4})/g, '$1.').replace(/\.$/, ''), 24) + pad(M[exp.getMonth()] + ' ' + String(exp.getDate()).padStart(2, '0') + ' ' + exp.getFullYear() + ' ' + String(hh).padStart(2, '0') + ':' + String(exp.getMinutes()).padStart(2, '0') + ' ' + ap, 24) + pad('Automatic', 11) + pad('Active', 11) + 'Unknown');
    });
    return ok(out);
  };
  R.show_dhcpp = function (dev) {
    var out = [];
    (dev.dhcp && dev.dhcp.pools || []).forEach(function (p) {
      var used = (dev.dhcp.leases || []).filter(function (l) { return l.poolName === p.name; }).length;
      var total = Math.pow(2, 32 - (p.mask || 24)) - 2;
      out.push('', 'Pool ' + p.name + ' :', ' Utilization mark (high/low)    : 100 / 0', ' Subnet size (first/next)       : 0 / 0', ' Total addresses                : ' + total,
        ' Leased addresses               : ' + used, ' Excluded addresses             : ' + (p.excluded || []).length, ' Pending event                  : none',
        ' 1 subnet is currently in the pool :', ' Current index        IP address range                    Leased/Excluded/Total',
        ' ' + pad(p.network || '-', 21) + pad((p.network || '') + ' - ' + (p.network ? NE.intToIp(NE.ipToInt(p.network) + total) : ''), 36) + used + ' / ' + (p.excluded || []).length + ' / ' + total);
    });
    return ok(out);
  };
  R.show_stp = function (dev) {
    if (!isSwitch(dev)) return bad('invalid');
    var r = vrp(dev, ['display stp brief'], true), out = [];
    var prio = (dev.stp && dev.stp.priority != null) ? dev.stp.priority : 32768;
    var mac = ciscoMac(NE.macOf(dev));
    dev.vlans.forEach(function (v) {
      out.push('', 'VLAN' + String(v).padStart(4, '0'), '  Spanning tree enabled protocol ' + (dev.cisco.stpMode === 'pvst' ? 'ieee' : dev.cisco.stpMode === 'mst' ? 'mstp' : 'rstp'),
        '  Root ID    Priority    ' + (prio + v), '             Address     ' + mac, '', '  Bridge ID  Priority    ' + (prio + v) + '  (priority ' + prio + ' sys-id-ext ' + v + ')',
        '             Address     ' + mac, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '',
        'Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------');
      r.out.forEach(function (l) {
        var m = l.match(/^\s*\d+\s+(\S+)\s+(\w+)\s+(\w+)/);
        if (!m) return;
        var p = dev.ports.find(function (x) { return x.name === m[1]; });
        if (!p || !(p.mode === 'trunk' || (p.vlan || 1) === v)) return;
        var role = { ROOT: 'Root', DESI: 'Desg', ALTE: 'Altn', BACK: 'Back' }[m[2]] || 'Desg', st = /FORWARD/i.test(m[3]) ? 'FWD' : (/LEARN/.test(m[3]) ? 'LRN' : 'BLK');
        out.push(pad(cShort(dev, p.name), 20) + pad(role, 5) + pad(st, 4) + pad(/^Ten/.test(p.name) ? '2' : '4', 10) + pad('128.' + (dev.ports.indexOf(p) + 1), 9) + 'P2p' + (p.stpEdged ? ' Edge' : ''));
      });
    });
    return ok(out);
  };
  R.show_ec = function (dev) {
    var t = NE.ethTrunks ? NE.ethTrunks(dev) : [];
    var out = ['Flags:  D - down        P - bundled in port-channel', '        I - stand-alone s - suspended', '        R - Layer3      S - Layer2', '        U - in use      f - failed to allocate aggregator', '',
      'Number of channel-groups in use: ' + t.length, 'Number of aggregators:           ' + t.length, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------'];
    t.forEach(function (g) {
      var AG = root.NEX_AGG, bund = function (p) { return linkUp(dev, p) && (!AG || AG.memberUp(dev, p)); };
      var up = g.members.some(bund);
      var r0 = g.members[0].lacpRole || ((dev.cisco.ifx[g.members[0].name] || {}).chmode) || 'active';
      var proto = r0 === 'on' || r0 === 'manual' ? '-' : /desirable|auto/.test(r0) ? 'PAgP' : 'LACP';
      out.push(pad(g.id, 7) + pad('Po' + g.id + '(S' + (up ? 'U' : 'D') + ')', 14) + pad(proto, 12) + g.members.map(function (p) { return cShort(dev, p.name) + '(' + (!linkUp(dev, p) ? 'D' : bund(p) ? 'P' : proto === 'LACP' ? 'I' : 's') + ')'; }).join(' '));
    });
    return ok(out);
  };
  R.show_vrrp = function (dev) {
    var st = NE.vrrpStatus ? NE.vrrpStatus(dev) : [];
    var out = ['Interface          Grp Pri Time  Own Pre State   Master addr     Group addr'];
    st.forEach(function (s) {
      var nm = s.iface && s.iface.name ? cShort(dev, s.iface.name) : '-';
      var maddr = '-';
      if (s.master) { var mi = NE.vrrpIface(s.master, (s.master.vrrp || []).find(function (g) { return g.vrid === s.group.vrid; })); maddr = mi && mi.ip ? mi.ip : '-'; }
      out.push(pad(nm, 19) + pad(s.group.vrid, 4) + pad(s.priority, 4) + pad('3609', 6) + pad('', 4) + pad('Y', 4) + pad(s.role === 'Master' ? 'Master' : s.role === 'Backup' ? 'Backup' : 'Init', 8) + pad(maddr, 16) + s.group.virtualIp);
    });
    return ok(out);
  };
  R.show_cdp = function (dev) {
    var out = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone,', '                  D - Remote, C - CVTA, M - Two-port Mac Relay', '',
      'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID'];
    var n = 0;
    dev.ports.forEach(function (p) {
      if (!linkUp(dev, p)) return;
      var peer = NE.Net.peerOf(dev, p);
      if (!peer || !isCisco(peer.device)) return;
      var d = peer.device; n++;
      var cap = d.type === 'router' ? 'R B S I' : d.type === 'firewall' ? 'R' : 'R S I';
      out.push(pad(d.hostname, 17) + pad(cShort(dev, p.name).replace(/^(Gi|Te)/, '$1 ').replace('Gi ', 'Gig ').replace('Te ', 'Ten '), 18) + pad('150', 11) + pad(cap, 12) + pad(d.model.split(' ')[0].replace('/K9', ''), 10) + cShort(d, peer.port.name).replace(/^(Gi|Te)/, '$1 ').replace('Gi ', 'Gig ').replace('Te ', 'Ten '));
    });
    out.push('', 'Total cdp entries displayed : ' + n);
    return ok(out);
  };
  R.show_v6ib = function (dev) {
    var out = [];
    dev.ports.forEach(function (p) {
      var st = p.shutdown ? '[administratively down/down]' : (linkUp(dev, p) ? '[up/up]' : '[down/down]');
      out.push(pad(cName(dev, p.name), 23) + st);
      if (p.ipv6 && p.ipv6.addr) { out.push('    FE80::5250:FF:FE00:' + (dev.ports.indexOf(p) + 1)); out.push('    ' + String(p.ipv6.addr).toUpperCase()); }
      else out.push('    unassigned');
    });
    return ok(out);
  };
  R.show_v6route = function (dev) {
    var r = vrp(dev, ['display ipv6 routing-table'], true);
    var out = ['IPv6 Routing Table - default - entries', 'Codes: C - Connected, L - Local, S - Static, O - OSPF Intra', ''];
    var cur = null;
    r.out.forEach(function (l) {
      var m;
      if ((m = l.match(/Destination\s*:\s*(\S+)\s+PrefixLength\s*:\s*(\d+)/))) cur = { d: m[1], l: m[2] };
      else if (cur && (m = l.match(/NextHop\s*:\s*(\S+)/))) cur.nh = m[1];
      else if (cur && (m = l.match(/Interface\s*:\s*(\S+)/))) cur.ifn = m[1];
      else if (cur && (m = l.match(/Protocol\s*:\s*(\S+)/))) {
        var code = /Direct/i.test(m[1]) ? (cur.l === '128' ? 'L' : 'C') : 'S';
        out.push(pad(code, 3) + cur.d.toUpperCase() + '/' + cur.l + ' [' + (code === 'S' ? '1' : '0') + '/0]');
        out.push('     via ' + (code === 'S' ? cur.nh.toUpperCase() : cName(dev, cur.ifn || '')) + (code === 'C' ? ', directly connected' : code === 'L' ? ', receive' : ''));
        cur = null;
      }
    });
    return ok(out);
  };
  R.show_nameif = function (dev) {
    var a = dev.cisco.asa, out = ['Interface                Name                     Security'];
    dev.ports.forEach(function (p) { if (a.nameif[p.name]) out.push(pad(cName(dev, p.name), 25) + pad(a.nameif[p.name], 25) + lpad(a.sec[p.name] == null ? 0 : a.sec[p.name], 3)); });
    return ok(out);
  };
  R.show_asanat = function (dev) {
    var a = dev.cisco.asa, out = ['', 'Auto NAT Policies (Section 2)'], k = 0;
    Object.keys(a.objs).forEach(function (n) {
      var o = a.objs[n]; if (!o.nat) return; k++;
      out.push(k + ' (' + o.nat.inn + ') to (' + o.nat.out + ') source ' + (o.nat.kind === 'dynamic' ? 'dynamic ' + n + ' interface' : 'static ' + n + ' ' + o.nat.global + (o.nat.proto ? '   service ' + o.nat.proto + ' ' + o.nat.lport + ' ' + o.nat.gport : '')));
      out.push('    translate_hits = 0, untranslate_hits = 0');
    });
    return ok(out);
  };
  R.show_conn = function (dev) {
    var s = dev.fwSessions || [], a = dev.cisco.asa;
    var zn = function (z) { var m = { trust: 'inside', untrust: 'outside', dmz: 'dmz' }; return m[z] || z; };
    var out = [s.length + ' in use, ' + s.length + ' most used'];
    s.forEach(function (x) { out.push((x.service === 'icmp' ? 'ICMP' : 'TCP') + ' ' + zn(x.dstZone) + ' ' + x.dstIp + ' ' + zn(x.srcZone) + ' ' + x.srcIp + ', idle 0:00:02, bytes 64, flags ' + (x.service === 'icmp' ? '' : 'UIO')); });
    return ok(out);
  };

  /* ---- 全局配置 ---- */
  R.hostname = function (dev, a) { var r = vrp(dev, ['sysname ' + a[1]]); if (r.errs.length) return bad('invalid', 1); return ok([]); };
  R.en_secret = function (dev, a) { dev.cisco.enable = a[2]; dev.cisco.enableKind = a[1]; if (fam(dev) === 'asa') syncMgmt(dev); return ok([]); };
  R.no_en_secret = function (dev) { dev.cisco.enable = null; return ok([]); };
  R.user_add = function (dev, a) {
    var name = a[1], pw, priv = null;
    if (fam(dev) === 'asa') { pw = a[3]; if (a.length > 4) priv = +a[5]; }
    else if (a[2] === 'privilege') { priv = +a[3]; pw = a[5]; }
    else pw = a[3];
    dev.cisco.users[name] = { pw: pw, priv: priv != null ? priv : 1, kind: a[2] === 'privilege' ? a[4] : a[2] };
    syncMgmt(dev); return ok([]);
  };
  R.user_del = function (dev, a) { delete dev.cisco.users[a[2]]; vrp(dev, ['aaa', 'undo local-user ' + a[2], 'quit']); syncMgmt(dev); return ok([]); };
  R.domain = function (dev, a) { dev.cisco.domain = a[a.length - 1]; return ok([]); };
  R.nolookup = function (dev) { dev.cisco.nolookup = true; return ok([]); };
  R.pwenc = function (dev) { dev.cisco.pwenc = true; return ok([]); };
  R.banner = function (dev, a) { dev.cisco.banner = a[2]; return ok([]); };
  R.rsa = function (dev, a) {
    var c = dev.cisco;
    if (fam(dev) === 'ios' && !c.domain) return { lines: ['% Please define a domain-name first.'], fail: true, hint: '先 ip domain-name 域名，再生成密钥。' };
    if (fam(dev) === 'ios' && (dev.hostname === 'Router' || dev.hostname === 'Switch')) return { lines: ['% Please define a hostname other than ' + dev.hostname + '.'], fail: true, hint: '先 hostname 改个名字（不能是默认的 Router / Switch）。' };
    var mod = a.length > 4 ? +a[a.length - 1] : null;
    if (!mod) { c.pending = { kind: 'rsa', prompt: 'How many bits in the modulus [2048]: ', st: snapshot(c) }; return nolog(['The name for the keys will be: ' + dev.hostname + '.' + (c.domain || 'local'), 'Choose the size of the key modulus in the range of 512 to 4096 for your', '  General Purpose Keys. Choosing a key modulus greater than 512 may take', '  a few minutes.', '']); }
    return finishRsa(dev, mod);
  };
  function finishRsa(dev, mod) {
    var c = dev.cisco;
    if (!(mod >= 512 && mod <= 4096)) return { lines: ['% Key modulus size must be between 512 and 4096'], fail: true };
    c.rsa = mod; syncMgmt(dev);
    return ok(['% Generating ' + mod + ' bit RSA keys, keys will be non-exportable...', '[OK] (elapsed time was 1 seconds)', '', '%SSH-5-ENABLED: SSH 1.99 has been enabled']);
  }
  R.sshv2 = function (dev) { if (!dev.cisco.rsa) return { lines: ['Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).'], fail: true }; dev.cisco.sshv2 = true; return ok([]); };
  R.vlan = function (dev, a) {
    if (!isSwitch(dev)) return bad('invalid', 0);
    var vs = parseVlist(a[1]); if (!vs.length) return bad('invalid', 1);
    vrp(dev, ['vlan batch ' + vs.join(' ')]);
    enterMode(dev.cisco, 'vlan', { vlanIds: vs });
    return ok([]);
  };
  R.novlan = function (dev, a) {
    if (!isSwitch(dev)) return bad('invalid', 0);
    var vs = parseVlist(a[2]);
    if (vs.indexOf(1) >= 0) return { lines: ['%Default VLAN 1 may not be deleted.'], fail: true };
    vrp(dev, vs.map(function (v) { return 'undo vlan ' + v; })); return ok([]);
  };
  R.vlanname = function (dev, a) { var c = dev.cisco; vrp(dev, [].concat.apply([], c.vlanIds.map(function (v) { return ['vlan ' + v, 'name ' + a[1], 'quit']; }))); return ok([]); };
  R.iface = function (dev, a) {
    var r = normIf(dev, a[1]);
    if (!r) return bad('invalid', 1);
    var c = dev.cisco;
    if (r.sub != null) {
      if (isSwitch(dev) || fam(dev) === 'asa') return bad('invalid', 1);
      var v = vrp(dev, ['interface ' + r.name + '.' + r.sub, 'quit']);
      if (v.errs.length) return bad('invalid', 1);
      enterMode(c, 'subif', { ifName: r.name, sub: r.sub });
      return ok([]);
    }
    enterMode(c, 'if', { ifName: r.name, sub: null });
    return ok([]);
  };
  R.svi = function (dev, a) {
    if (!isSwitch(dev)) return bad('invalid', 1);
    var n = +a[2];
    vrp(dev, ['vlan batch ' + n, 'interface Vlanif' + n, 'quit']);
    enterMode(dev.cisco, 'svi', { svi: n, ifName: null });
    return ok([]);
  };
  R.nosvi = function (dev, a) { vrp(dev, ['undo interface Vlanif' + a[3]]); return ok([]); };
  R.range = function (dev, a) {
    var parts = String(a[2]).split(','), list = [];
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/\s+/g, '');
      var m = s.match(/^([a-z]+)((?:\d+\/)+)(\d+)(?:-(\d+))?$/i);
      if (!m) return bad('invalid', 2);
      for (var k = +m[3]; k <= +(m[4] || m[3]); k++) {
        var r = normIf(dev, m[1] + m[2] + k);
        if (!r) return bad('invalid', 2);
        list.push(r.name);
      }
    }
    enterMode(dev.cisco, 'range', { rangeList: list, ifName: null });
    return ok([]);
  };
  R.iprouting = function (dev) { dev.cisco.iprouting = true; return ok([]); };
  R.noiprouting = function (dev) { dev.cisco.iprouting = false; return ok([]); };
  R.route = function (dev, a) {
    if (!validMask(a[3])) return bad('invalid', 3);
    var r = vrp(dev, ['ip route-static ' + a[2] + ' ' + a[3] + ' ' + a[4]]);
    if (r.errs.length) return { lines: ['%Invalid next hop address (it\'s this router)'], fail: true };
    return ok([]);
  };
  R.noroute = function (dev, a) { vrp(dev, ['undo ip route-static ' + a[3] + ' ' + a[4] + ' ' + a[5]]); return ok([]); };
  R.defgw = function (dev, a) { dev.cisco.defgw = a[2]; vrp(dev, ['ip route-static 0.0.0.0 0 ' + a[2]]); return ok([]); };
  R.route_asa = function (dev, a) {
    if (!asaIfByName(dev, a[1])) return { lines: ['ERROR: % Invalid input detected at \'^\' marker.'], fail: true, hint: '接口名要写 nameif 起的名字，如 outside。' };
    vrp(dev, ['ip route-static ' + a[2] + ' ' + (a[3] === '0' ? '0' : a[3]) + ' ' + a[4]]);
    dev.cisco.asa.routes.push({ ifn: a[1], dest: a[2], mask: a[3], nh: a[4] });
    return ok([]);
  };
  R.noroute_asa = function (dev, a) {
    vrp(dev, ['undo ip route-static ' + a[3] + ' ' + a[4] + ' ' + a[5]]);
    dev.cisco.asa.routes = dev.cisco.asa.routes.filter(function (r) { return !(r.dest === a[3] && r.nh === a[5]); });
    return ok([]);
  };
  R.ospf = function (dev, a) {
    if (isSwitch(dev) && !dev.cisco.iprouting) return { lines: ['% IP routing not enabled'], fail: true };
    var pid = +a[2];
    if (!(dev.ospf && dev.ospf.enabled && dev.ospf.pid === pid)) vrp(dev, ['ospf ' + pid, 'quit']);
    enterMode(dev.cisco, 'router', { ospf: pid, rip: false });
    return ok([]);
  };
  R.noospf = function (dev, a) { vrp(dev, ['undo ospf ' + a[3]]); return ok([]); };
  R.rip = function (dev) { vrp(dev, ['rip 1', 'quit']); enterMode(dev.cisco, 'router', { ospf: null, rip: true }); return ok([]); };
  R.norip = function (dev) { vrp(dev, ['undo rip 1']); return ok([]); };
  R.ospf_rid = function (dev, a) {
    if (!dev.cisco.ospf) return bad('invalid', 0);
    var pid = dev.cisco.ospf;
    if (dev.ospf) dev.ospf.routerId = a[1];
    vrp(dev, ['ospf ' + pid + ' router-id ' + a[1], 'quit']);
    if (dev.ospf) dev.ospf.routerId = a[1];
    dev.cisco.ospfRidSet = true;
    return ok([]);
  };
  R.ospf_net = function (dev, a) {
    if (!dev.cisco.ospf) return bad('invalid', 0);
    var r = vrp(dev, ['ospf ' + dev.cisco.ospf, 'area ' + a[4], 'network ' + a[1] + ' ' + a[2], 'quit', 'quit']);
    if (r.errs.length) return bad('invalid', 1);
    return ok([]);
  };
  R.ospf_nonet = function (dev, a) { vrp(dev, ['ospf ' + dev.cisco.ospf, 'area ' + a[5], 'undo network ' + a[2] + ' ' + a[3], 'quit', 'quit']); return ok([]); };
  R.ospf_def = function (dev) { vrp(dev, ['ospf ' + dev.cisco.ospf, 'default-route-advertise', 'quit']); dev.cisco.ospfDef = true; return ok([]); };
  R.rip_ver = function (dev, a) { if (!dev.cisco.rip) return bad('invalid', 0); vrp(dev, ['rip 1', 'version ' + a[1], 'quit']); return ok([]); };
  R.rip_net = function (dev, a) { if (!dev.cisco.rip) return bad('invalid', 0); vrp(dev, ['rip 1', 'network ' + a[1], 'quit']); return ok([]); };
  R.pool = function (dev, a) { vrp(dev, ['dhcp enable', 'ip pool ' + a[3], 'quit']); enterMode(dev.cisco, 'dhcp', { pool: a[3] }); return ok([]); };
  R.nopool = function (dev, a) { vrp(dev, ['undo ip pool ' + a[4]]); return ok([]); };
  function curPool(dev) { return (dev.dhcp && dev.dhcp.pools || []).find(function (p) { return p.name === dev.cisco.pool; }); }
  R.dhcp_net = function (dev, a) {
    if (!validMask(a[2])) return bad('invalid', 2);
    var r = vrp(dev, ['ip pool ' + dev.cisco.pool, 'network ' + a[1] + ' mask ' + a[2], 'quit']);
    if (r.errs.length) return bad('invalid', 1);
    applyDhcpEx(dev); syncDhcpIface(dev, curPool(dev));
    return ok([]);
  };
  R.dhcp_gw = function (dev, a) { vrp(dev, ['ip pool ' + dev.cisco.pool, 'gateway-list ' + a[1], 'quit']); syncDhcpIface(dev, curPool(dev)); return ok([]); };
  R.dhcp_dns = function (dev, a) { vrp(dev, ['ip pool ' + dev.cisco.pool, 'dns-list ' + a[1], 'quit']); return ok([]); };
  R.dhcp_lease = function (dev, a) { vrp(dev, ['ip pool ' + dev.cisco.pool, 'lease day ' + a[1], 'quit']); return ok([]); };
  R.dhcpex = function (dev, a) { dev.cisco.dhcpEx.push([a[3], a[4] || null]); applyDhcpEx(dev); return ok([]); };
  R.acl_num = function (dev, a) {
    var n = +a[1], ext;
    if (n >= 1 && n <= 99) ext = false; else if (n >= 100 && n <= 199) ext = true; else return bad('invalid', 1);
    var p = parseAce(ext, a[2], a[3]);
    if (!p.rule) return p.incomplete ? { incomplete: true } : bad('invalid', 3 + (p.pos || 0));
    var acl = dev.cisco.acls[a[1]] || (dev.cisco.acls[a[1]] = { ext: ext, num: true, aces: [] });
    var seq = acl.aces.length ? acl.aces[acl.aces.length - 1].seq + 10 : 10;
    acl.aces.push({ seq: seq, rule: p.rule, text: a[2] + ' ' + a[3] });
    syncAcl(dev, a[1]); return ok([]);
  };
  R.noacl_num = function (dev, a) { delete dev.cisco.acls[a[2]]; syncAcl(dev, a[2]); return ok([]); };
  R.acl_named = function (dev, a) {
    var ext = a[2] === 'extended', name = a[3];
    var acl = dev.cisco.acls[name] || (dev.cisco.acls[name] = { ext: ext, num: /^\d+$/.test(name), aces: [] });
    aclIdFor(dev, name, ext);
    enterMode(dev.cisco, 'nacl', { acl: { name: name, ext: acl.ext } });
    return ok([]);
  };
  R.noacl_named = function (dev, a) { delete dev.cisco.acls[a[4]]; syncAcl(dev, a[4]); return ok([]); };
  function naclAdd(dev, seq, action, rest) {
    var c = dev.cisco, acl = c.acls[c.acl.name];
    var p = parseAce(acl.ext, action, rest);
    if (!p.rule) return p;
    if (seq == null) seq = acl.aces.length ? acl.aces[acl.aces.length - 1].seq + 10 : 10;
    acl.aces = acl.aces.filter(function (x) { return x.seq !== seq; });
    acl.aces.push({ seq: seq, rule: p.rule, text: action + ' ' + rest });
    acl.aces.sort(function (x, y) { return x.seq - y.seq; });
    syncAcl(dev, c.acl.name);
    return { ok: true };
  }
  R.nacl_rule = function (dev, a) { var r = naclAdd(dev, null, a[0], a[1]); return r.ok ? ok([]) : (r.incomplete ? { incomplete: true } : bad('invalid', 1 + (r.pos || 0))); };
  R.nacl_rule_n = function (dev, a) { var r = naclAdd(dev, +a[0], a[1], a[2]); return r.ok ? ok([]) : (r.incomplete ? { incomplete: true } : bad('invalid', 2 + (r.pos || 0))); };
  R.nacl_del = function (dev, a) { var c = dev.cisco, acl = c.acls[c.acl.name]; acl.aces = acl.aces.filter(function (x) { return x.seq !== +a[1]; }); syncAcl(dev, c.acl.name); return ok([]); };
  R.nat_pat = function (dev, a) {
    var r = normIf(dev, a[7]); if (!r) return bad('invalid', 7);
    dev.cisco.natRules = dev.cisco.natRules.filter(function (x) { return !(x.kind === 'pat' && x.list === a[5]); });
    dev.cisco.natRules.push({ kind: 'pat', list: a[5], iface: r.name });
    syncNat(dev); return ok([]);
  };
  R.no_nat_pat = function (dev, a) { dev.cisco.natRules = dev.cisco.natRules.filter(function (x) { return !(x.kind === 'pat' && x.list === a[6]); }); syncNat(dev); return ok([]); };
  R.nat_static = function (dev, a) { dev.cisco.natRules.push({ kind: 'static', local: a[5], global: a[6] }); syncNat(dev); return ok([]); };
  R.nat_static_port = function (dev, a) { dev.cisco.natRules.push({ kind: 'static', proto: a[5], local: a[6], lport: +a[7], global: a[8], gport: +a[9] }); syncNat(dev); return ok([]); };
  R.stpmode = function (dev, a) { if (!isSwitch(dev)) return bad('invalid', 0); dev.cisco.stpMode = a[2]; vrp(dev, ['stp mode ' + (a[2] === 'pvst' ? 'stp' : a[2] === 'mst' ? 'mstp' : 'rstp')]); return ok([]); };
  R.stpprio = function (dev, a) {
    var pr = +a[4];
    if (pr % 4096) return { lines: ['% Bridge Priority must be in increments of 4096.', '% Allowed values are:', '  0     4096  8192  12288 16384 20480 24576 28672', '  32768 36864 40960 45056 49152 53248 57344 61440'], fail: true };
    dev.cisco.stpPrio = { vl: a[2], p: pr }; vrp(dev, ['stp priority ' + pr]); return ok([]);
  };
  R.stproot = function (dev, a) { dev.cisco.stpPrio = { vl: a[2], p: 24576 }; vrp(dev, ['stp priority 24576']); return ok([]); };
  R.line = function (dev, a) { enterMode(dev.cisco, 'line', { line: 'vty ' + a[2] + ' ' + a[3] }); return ok([]); };
  R.linecon = function (dev) { enterMode(dev.cisco, 'line', { line: 'con 0' }); return ok([]); };
  function isVty(dev) { return /^vty/.test(dev.cisco.line); }
  // 模拟器只建模 vty 0 4；vty 5 15 的配置保持出厂（login），敲了也不覆盖 0-4 的设置
  function isVtyExtra(dev) { var m = /^vty (\d+)/.exec(dev.cisco.line || ''); return !!(m && +m[1] >= 5); }
  R.line_pw = function (dev, a) { if (isVtyExtra(dev)) return ok([]); if (isVty(dev)) { dev.cisco.vty.pw = a[1]; syncMgmt(dev); } else dev.cisco.con.pw = a[1]; return ok([]); };
  R.login = function (dev) { if (isVtyExtra(dev)) return ok([]); if (isVty(dev)) { dev.cisco.vty.login = 'pw'; syncMgmt(dev); } else dev.cisco.con.login = 'pw'; return ok([]); };
  R.login_local = function (dev) { if (isVtyExtra(dev)) return ok([]); if (isVty(dev)) { dev.cisco.vty.login = 'local'; syncMgmt(dev); } else dev.cisco.con.login = 'local'; return ok([]); };
  R.transport = function (dev, a) { if (!isVty(dev)) return bad('invalid', 0); dev.cisco.vty.transport = a[2]; syncMgmt(dev); return ok([]); };
  R.v6routing = function (dev) { dev.cisco.v6 = true; vrp(dev, ['ipv6']); return ok([]); };
  R.v6route = function (dev, a) {
    var m = String(a[2]).match(/^(.+)\/(\d+)$/); if (!m) return bad('invalid', 2);
    var r = vrp(dev, ['ipv6', 'ipv6 route-static ' + m[1] + ' ' + m[2] + ' ' + a[3]]);
    if (r.errs.length) return bad('invalid', 3);
    dev.cisco.v6routes = (dev.cisco.v6routes || []).concat([a[2] + ' ' + a[3]]);
    return ok([]);
  };

  /* ---- 接口 ---- */
  R.desc = function (dev, a) {
    if (dev.cisco.mode === 'svi') { var v = dev.vlanifs.find(function (x) { return x.vlanId === dev.cisco.svi; }); if (v) v.desc = a[1]; return ok([]); }
    inEach(dev, ['description ' + a[1]]); return ok([]);
  };
  R.nodesc = function (dev) { inEach(dev, ['undo description']); return ok([]); };
  R.shut = function (dev) {
    var c = dev.cisco;
    if (c.mode === 'svi') { var v = dev.vlanifs.find(function (x) { return x.vlanId === c.svi; }); if (v) v.enabled = false; return ok([]); }
    inEach(dev, ['shutdown']);
    return ok(curPorts(dev).map(function (p) { return '%LINK-5-CHANGED: Interface ' + cName(dev, p.name) + ', changed state to administratively down'; }));
  };
  R.noshut = function (dev) {
    var c = dev.cisco;
    if (c.mode === 'svi') { var v = dev.vlanifs.find(function (x) { return x.vlanId === c.svi; }); if (v) v.enabled = true; return ok([]); }
    if (c.mode === 'subif') { var s = (dev.subifs || []).find(function (x) { var par = dev.ports.find(function (p) { return p.id === x.parentPortId; }); return par && par.name === c.ifName && x.num === c.sub; }); if (s) s.shutdown = false; return ok([]); }
    var was = curPorts(dev).filter(function (p) { return p.shutdown; });
    inEach(dev, ['undo shutdown']);
    var out = [];
    was.forEach(function (p) {
      out.push('%LINK-3-UPDOWN: Interface ' + cName(dev, p.name) + ', changed state to ' + (linkUp(dev, p) ? 'up' : 'down'));
      if (linkUp(dev, p)) out.push('%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + cName(dev, p.name) + ', changed state to up');
    });
    return ok(out);
  };
  function needSwitchport(dev) { if (!isSwitch(dev) || dev.cisco.mode === 'svi') return bad('invalid', 0); return null; }
  R.sw_access = function (dev) { var e = needSwitchport(dev); if (e) return e; inEach(dev, ['port link-type access']); return ok([]); };
  R.sw_trunk = function (dev) {
    var e = needSwitchport(dev); if (e) return e;
    // 和真机一样：先敲的 allowed vlan 会保留，等端口变成 trunk 时生效
    inEach(dev, ['port link-type trunk', 'port trunk allow-pass vlan all']);
    curPorts(dev).forEach(function (p) { var x = ifx(dev, p.name); if (x.allowed) applyAllowed(dev, p, x.allowed); });
    return ok([]);
  };
  R.sw_vlan = function (dev, a) {
    var e = needSwitchport(dev); if (e) return e;
    var v = +a[3], out = [];
    if (dev.vlans.indexOf(v) < 0) { vrp(dev, ['vlan batch ' + v]); out.push('% Access VLAN does not exist. Creating vlan ' + v); }
    curPorts(dev).forEach(function (p) { p.vlan = v; });
    inEach(dev, ['port default vlan ' + v]);
    return ok(out);
  };
  R.sw_novlan = function (dev) { inEach(dev, ['undo port default vlan']); curPorts(dev).forEach(function (p) { p.vlan = 1; }); return ok([]); };
  function applyAllowed(dev, p, list) {
    ifx(dev, p.name).allowed = list;
    if (p.mode !== 'trunk') return;
    if (list === 'all') { p.allowedVlans = 'all'; return; }
    p.allowedVlans = list.slice().sort(function (x, y) { return x - y; });
  }
  function curAllowed(p) { return p.allowedVlans === 'all' ? null : p.allowedVlans.slice(); }
  R.sw_allow = function (dev, a) {
    var e = needSwitchport(dev); if (e) return e;
    var vs = parseVlist(a[4]); if (!vs.length) return bad('invalid', 4);
    curPorts(dev).forEach(function (p) { applyAllowed(dev, p, vs); }); return ok([]);
  };
  R.sw_allow_all = function (dev) { curPorts(dev).forEach(function (p) { applyAllowed(dev, p, 'all'); }); return ok([]); };
  R.sw_allow_add = function (dev, a) {
    var vs = parseVlist(a[5]);
    curPorts(dev).forEach(function (p) { var cur = curAllowed(p); if (!cur) return; vs.forEach(function (v) { if (cur.indexOf(v) < 0) cur.push(v); }); applyAllowed(dev, p, cur); });
    return ok([]);
  };
  R.sw_allow_rm = function (dev, a) {
    var vs = parseVlist(a[5]);
    curPorts(dev).forEach(function (p) {
      var cur = curAllowed(p) || range(4094, function (i) { return i + 1; });
      applyAllowed(dev, p, cur.filter(function (v) { return vs.indexOf(v) < 0; }));
    });
    return ok([]);
  };
  R.sw_native = function (dev, a) { var e = needSwitchport(dev); if (e) return e; inEach(dev, ['port trunk pvid vlan ' + a[4]]); curPorts(dev).forEach(function (p) { ifx(dev, p.name).native = +a[4]; }); return ok([]); };
  R.nosw = function (dev) { if (!isSwitch(dev) || dev.cisco.mode !== 'if' && dev.cisco.mode !== 'range') return bad('invalid', 0); inEach(dev, ['undo portswitch']); return ok([]); };
  R.sw = function (dev) { if (!isSwitch(dev)) return bad('invalid', 0); inEach(dev, ['undo ip address', 'portswitch']); return ok([]); };
  R.portfast = function (dev) {
    if (!isSwitch(dev)) return bad('invalid', 0);
    inEach(dev, ['stp edged-port enable']);
    return ok(['%Warning: portfast should only be enabled on ports connected to a single', ' host. Connecting hubs, concentrators, switches, bridges, etc... to this', ' interface  when portfast is enabled, can cause temporary bridging loops.', ' Use with CAUTION']);
  };
  R.chgroup = function (dev, a) {
    if (!isSwitch(dev)) return bad('invalid', 0);
    var n = +a[1];
    curPorts(dev).forEach(function (p) { ifx(dev, p.name).chmode = a[3]; });
    inEach(dev, ['eth-trunk ' + n]);
    if (a[3] !== 'on') vrp(dev, ['interface Eth-Trunk' + n, 'mode lacp-static', 'quit']);
    return ok(['Creating a port-channel interface Port-channel ' + n]);
  };
  R.ipaddr = function (dev, a) {
    var c = dev.cisco;
    // 掩码不连续：IOS 原文 Bad mask 0xFF00FF00 for address x（格式对但不是连续的 1）
    if (!validMask(a[3])) {
      if (/^\d+\.\d+\.\d+\.\d+$/.test(a[3]) && a[3].split('.').every(function (o) { return +o <= 255; })) return { lines: ['Bad mask 0x' + ((NE.ipToInt(a[3]) >>> 0).toString(16).toUpperCase().padStart(8, '0')) + ' for address ' + a[2]], fail: true };
      return bad('invalid', 3);
    }
    if (isSwitch(dev) && c.mode === 'if') {
      var p = curPort(dev);
      if (p && p.mode !== 'routed') return { lines: ['% IP addresses may not be configured on L2 links.'], fail: true, hint: '交换口要先 no switchport 变成三层口；或者把地址配在 interface vlan 上。' };
    }
    var ctx = vrpView(dev);
    // IOS 原文：0.x / 127.x / 组播 → Not a valid host address - x；网络号或广播 → Bad mask /N for address x
    var o1 = +String(a[2]).split('.')[0], plen = NE.maskToPrefix(a[3]);
    if (o1 === 0 || o1 === 127 || o1 >= 224) return { lines: ['Not a valid host address - ' + a[2]], fail: true };
    if (plen != null && plen <= 30) {
      var hv = (NE.ipToInt(a[2]) >>> 0) & (0xffffffff >>> plen), all = (0xffffffff >>> plen) >>> 0;
      if (hv === 0 || (hv >>> 0) === all) return { lines: ['Bad mask /' + plen + ' for address ' + a[2]], fail: true };
    }
    var r = vrp(dev, ctx.concat(['ip address ' + a[2] + ' ' + a[3]]));
    if (r.errs.length) {
      var ov = r.errs.join(' ');
      if (/overlap|conflict|same|already/i.test(ov)) {
        var net = plen != null ? NE.intToIp(((NE.ipToInt(a[2]) >>> 0) & (plen ? (0xffffffff << (32 - plen)) >>> 0 : 0)) >>> 0) : a[2];
        return { lines: ['% ' + net + ' overlaps with ' + (dev.__ipConflictWith ? cName(dev, dev.__ipConflictWith) : 'another interface')], fail: true };
      }
      return bad('invalid', 2);
    }
    if (fam(dev) === 'asa' && c.mode === 'if') vrp(dev, ctx.concat(['service-manage ping permit']));
    (dev.dhcp && dev.dhcp.pools || []).forEach(function (pl) { if (pl.gateway === a[2]) syncDhcpIface(dev, pl); });
    if (fam(dev) === 'ios' && c.mode === 'if' && ifx(dev, c.ifName).nat === 'outside') syncNat(dev);
    return ok([]);
  };
  R.noipaddr = function (dev) { vrp(dev, vrpView(dev).concat(['undo ip address'])); return ok([]); };
  R.natin = function (dev) { var n = dev.cisco.ifName; if (!n) return bad('invalid', 0); ifx(dev, n).nat = 'inside'; syncNat(dev); return ok([]); };
  R.natout = function (dev) { var n = dev.cisco.ifName; if (!n) return bad('invalid', 0); ifx(dev, n).nat = 'outside'; syncNat(dev); return ok([]); };
  R.agroup = function (dev, a) {
    var name = a[2], acl = dev.cisco.acls[name];
    var id = aclIdFor(dev, name, acl ? acl.ext : !/^\d+$/.test(name) || +name >= 100);
    if (!acl) syncAcl(dev, name);
    var dir = a[3] === 'in' ? 'inbound' : 'outbound';
    // IOS 允许引用还没建的 ACL（不报错，等于不过滤；以后建了 ACL 自动生效）：临时放一个空 ACL 让绑定落下，再拿掉
    if (!acl) dev.acl.push({ id: id, rules: [] });
    var r = vrp(dev, vrpView(dev).concat(['traffic-filter ' + dir + ' acl ' + id]));
    if (!acl) dev.acl = dev.acl.filter(function (x) { return x.id !== id; });
    if (r.errs.length) return bad('invalid', 2);
    var k = dev.cisco.mode === 'svi' ? 'Vlanif' + dev.cisco.svi : (dev.cisco.mode === 'subif' ? dev.cisco.ifName + '.' + dev.cisco.sub : dev.cisco.ifName);
    var x = ifx(dev, k); x.ag = x.ag || {}; x.ag[a[3]] = name;
    return ok([]);
  };
  R.noagroup = function (dev, a) {
    var id = aclIdFor(dev, a[3]);
    vrp(dev, vrpView(dev).concat(['undo traffic-filter ' + (a[4] === 'in' ? 'inbound' : 'outbound') + ' acl ' + id]));
    var k = dev.cisco.mode === 'svi' ? 'Vlanif' + dev.cisco.svi : dev.cisco.ifName;
    var x = ifx(dev, k); if (x.ag) delete x.ag[a[4]];
    return ok([]);
  };
  R.helper = function (dev, a) {
    var r = vrp(dev, ['dhcp enable'].concat(vrpView(dev), ['dhcp select relay', 'dhcp relay server-ip ' + a[2]]));
    if (r.errs.length) return bad('invalid', 2);
    var k = dev.cisco.mode === 'svi' ? 'Vlanif' + dev.cisco.svi : (dev.cisco.mode === 'subif' ? dev.cisco.ifName + '.' + dev.cisco.sub : dev.cisco.ifName);
    ifx(dev, k).helper = a[2];
    return ok([]);
  };
  R.encap = function (dev, a) {
    var r = vrp(dev, vrpView(dev).concat(['dot1q termination vid ' + a[2], 'arp broadcast enable']));
    if (r.errs.length) return bad('invalid', 2);
    ifx(dev, dev.cisco.ifName + '.' + dev.cisco.sub).encap = +a[2];
    return ok([]);
  };
  R.vrrp_ip = function (dev, a) { var r = vrp(dev, vrpView(dev).concat(['vrrp vrid ' + a[1] + ' virtual-ip ' + a[3]])); if (r.errs.length) return bad('invalid', 3); ifx(dev, dev.cisco.ifName || 'Vlanif' + dev.cisco.svi)[a[0] === 'standby' ? 'hsrp' : 'vrrp'] = true; return ok([]); };
  R.vrrp_prio = function (dev, a) { vrp(dev, vrpView(dev).concat(['vrrp vrid ' + a[1] + ' priority ' + a[3]])); return ok([]); };
  R.v6addr = function (dev, a) {
    var m = String(a[2]).match(/^(.+)\/(\d+)$/); if (!m) return bad('invalid', 2);
    var r = vrp(dev, ['ipv6'].concat(vrpView(dev), ['ipv6 enable', 'ipv6 address ' + m[1] + ' ' + m[2]]));
    if (r.errs.length) return bad('invalid', 2);
    return ok([]);
  };
  R.v6enable = function (dev) { vrp(dev, ['ipv6'].concat(vrpView(dev), ['ipv6 enable'])); return ok([]); };

  /* ---- ASA ---- */
  R.nameif = function (dev, a) {
    var c = dev.cisco, p = curPort(dev); if (!p) return bad('invalid', 0);
    var nif = a[1].toLowerCase(), out = [];
    c.asa.nameif[p.name] = nif;
    if (c.asa.sec[p.name] == null) {
      c.asa.sec[p.name] = nif === 'inside' ? 100 : 0;
      out.push('INFO: Security level for "' + nif + '" set to ' + c.asa.sec[p.name] + ' by default.');
    }
    syncAsa(dev); return ok(out);
  };
  R.seclevel = function (dev, a) { var p = curPort(dev); if (!p || +a[1] > 100) return bad('invalid', 1); dev.cisco.asa.sec[p.name] = +a[1]; syncAsa(dev); return ok([]); };
  R.asa_acl = function (dev, a) {
    var name = a[1], p = parseAsaAce(dev, a[4]);
    if (!p.proto) return bad('invalid', 4 + (p.pos || 0));
    var A = dev.cisco.asa.acls;
    (A[name] = A[name] || []).push({ action: a[3], svc: p.svc, src: p.src, dst: p.dst, text: a[3] + ' ' + a[4] });
    syncAsa(dev); return ok([]);
  };
  R.asa_noacl = function (dev, a) { var A = dev.cisco.asa.acls, t = a[4] + ' ' + a[5]; if (A[a[2]]) A[a[2]] = A[a[2]].filter(function (x) { return x.text !== t; }); syncAsa(dev); return ok([]); };
  R.asa_agroup = function (dev, a) {
    if (!dev.cisco.asa.acls[a[1]]) return { lines: ['ERROR: access-list <' + a[1] + '> does not exist'], fail: true };
    if (!asaIfByName(dev, a[4])) return { lines: ['ERROR: % Invalid input detected at \'^\' marker.'], fail: true, hint: '接口名写 nameif 起的名字，如 outside。' };
    dev.cisco.asa.agroups[a[4]] = a[1]; syncAsa(dev); return ok([]);
  };
  R.asa_noagroup = function (dev, a) { delete dev.cisco.asa.agroups[a[5]]; syncAsa(dev); return ok([]); };
  R.asa_obj = function (dev, a) { var o = dev.cisco.asa.objs; o[a[2]] = o[a[2]] || {}; enterMode(dev.cisco, 'obj', { obj: a[2] }); return ok([]); };
  R.obj_host = function (dev, a) { var o = dev.cisco.asa.objs[dev.cisco.obj]; o.host = a[1]; o.subnet = null; syncAsa(dev); return ok([]); };
  R.obj_subnet = function (dev, a) { if (!validMask(a[2])) return bad('invalid', 2); var o = dev.cisco.asa.objs[dev.cisco.obj]; o.subnet = a[1]; o.mask = a[2]; o.host = null; syncAsa(dev); return ok([]); };
  function natPair(dev, s) {
    var m = String(s).match(/^\((\w+),(\w+)\)$/);
    if (!m) return null;
    if (!asaIfByName(dev, m[1]) || !asaIfByName(dev, m[2])) return { err: true, inn: m[1], out: m[2] };
    return { inn: m[1], out: m[2] };
  }
  R.obj_pat = function (dev, a) {
    var pr = natPair(dev, a[1]); if (!pr) return bad('invalid', 1);
    if (pr.err) return { lines: ['ERROR: Nameif ' + (asaIfByName(dev, pr.inn) ? pr.out : pr.inn) + ' does not exist'], fail: true };
    dev.cisco.asa.objs[dev.cisco.obj].nat = { kind: 'dynamic', inn: pr.inn, out: pr.out };
    syncAsa(dev); return ok([]);
  };
  R.obj_static = function (dev, a) {
    var pr = natPair(dev, a[1]); if (!pr) return bad('invalid', 1);
    if (pr.err) return { lines: ['ERROR: Nameif does not exist'], fail: true };
    dev.cisco.asa.objs[dev.cisco.obj].nat = { kind: 'static', inn: pr.inn, out: pr.out, global: a[3] };
    syncAsa(dev); return ok([]);
  };
  R.obj_static_port = function (dev, a) {
    var pr = natPair(dev, a[1]); if (!pr) return bad('invalid', 1);
    if (pr.err) return { lines: ['ERROR: Nameif does not exist'], fail: true };
    var PORT = { www: 80, http: 80, https: 443, ftp: 21, ssh: 22, telnet: 23, domain: 53 };
    var lp = PORT[a[6]] || +a[6], gp = PORT[a[7]] || +a[7];
    if (!lp || !gp) return bad('invalid', 6);
    dev.cisco.asa.objs[dev.cisco.obj].nat = { kind: 'static', inn: pr.inn, out: pr.out, global: a[3], proto: 'tcp', lport: lp, gport: gp, ltxt: a[6], gtxt: a[7] };
    syncAsa(dev); return ok([]);
  };
  R.asa_samesec = function (dev) { dev.cisco.asa.samesec = true; syncAsa(dev); return ok([]); };
  R.asa_mgmt = function (dev, a) { dev.cisco.asa.mgmt.push({ kind: a[0], net: a[1], mask: a[2], ifn: a[3] }); syncMgmt(dev); return ok([]); };

  /* ======================= 运行配置 ======================= */
  function enc(c, pw) { return c.pwenc ? '7 ' + Array.prototype.map.call(pw, function (ch, i) { return ((ch.charCodeAt(0) ^ (0x2a + i)) & 255).toString(16).toUpperCase().padStart(2, '0'); }).join('') : pw; }
  /* 密文：模拟器里的“加密”要能读回（导出再导入不能丢密码），所以最后一段是可还原的编码，前面像真机一样带盐。 */
  function pwPack(pw) {
    var b = Array.prototype.map.call(String(pw), function (ch) { return String.fromCharCode(ch.charCodeAt(0) ^ 0x5a); }).join('');
    try { b = btoa(unescape(encodeURIComponent(b))); } catch (e) { b = btoa(b); }
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function pwUnpack(code) {
    try {
      var b = String(code).replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      var raw = decodeURIComponent(escape(atob(b)));
      return Array.prototype.map.call(raw, function (ch) { return String.fromCharCode(ch.charCodeAt(0) ^ 0x5a); }).join('');
    } catch (e) { return null; }
  }
  function secretHash(pw) { var h = 0; for (var i = 0; i < pw.length; i++) h = (h * 31 + pw.charCodeAt(i)) >>> 0; return '9 $9$' + h.toString(36) + 'Xq1mZpN2bE$' + pwPack(pw); }
  function asaHash(pw) { return '$sha512$5000$' + pwPack(pw); }
  function type7Decode(hex) {
    if (!/^([0-9A-F]{2})+$/i.test(hex)) return null;
    var out = ''; for (var i = 0; i < hex.length / 2; i++) out += String.fromCharCode(parseInt(hex.substr(i * 2, 2), 16) ^ (0x2a + i)); return out;
  }
  /** 把配置里的密文写法还原成明文命令（enable secret 9 …、password 7 …、ASA 的 … pbkdf2） */
  function decodeSecrets(line) {
    var t = String(line);
    t = t.replace(/\b(secret|password) 9 \$9\$[^$\s]*\$(\S+)/i, function (all, k, code) { var p = pwUnpack(code); return p == null ? all : k + ' ' + p; });
    t = t.replace(/\b(secret|password) 5 \S+/i, function (all) { return all; });
    t = t.replace(/\b(secret|password) 7 ([0-9A-F]+)\b/i, function (all, k, hex) { var p = type7Decode(hex); return p == null ? all : k + ' ' + p; });
    t = t.replace(/\bpassword \$sha512\$\d+\$(\S+) pbkdf2\b/i, function (all, code) { var p = pwUnpack(code); return p == null ? all : 'password ' + p; });
    return t;
  }
  root.__ciscoDecodeSecrets = decodeSecrets;
  function runningConfig(dev, forSave) {
    init(dev);
    return fam(dev) === 'asa' ? asaConfig(dev) : iosConfig(dev, forSave);
  }
  function iosConfig(dev) {
    var c = dev.cisco, o = [];
    var body = [];
    function L(s) { body.push(s); }
    L('!'); L('version 17.9'); L('service timestamps debug datetime msec'); L('service timestamps log datetime msec');
    if (c.pwenc) L('service password-encryption');
    if (dev.type === 'router') L('platform qfp utilization monitor load 80');
    L('!'); L('hostname ' + dev.hostname); L('!'); L('boot-start-marker'); if (dev.cfgBoot) L('boot config ' + dev.cfgBoot); L('boot-end-marker'); L('!');
    if (c.enable) L(c.enableKind === 'password' ? 'enable password ' + enc(c, c.enable) : 'enable secret ' + secretHash(c.enable));
    if (c.enable) L('!');
    L('no aaa new-model');
    if (isSwitch(dev) && c.iprouting) L('ip routing');
    if (c.nolookup) L('no ip domain lookup');
    if (c.domain) L('ip domain name ' + c.domain);
    c.dhcpEx.forEach(function (ex) { L('ip dhcp excluded-address ' + ex[0] + (ex[1] ? ' ' + ex[1] : '')); });
    L('!');
    (dev.dhcp && dev.dhcp.pools || []).forEach(function (p) {
      L('ip dhcp pool ' + p.name);
      if (p.network) L(' network ' + p.network + ' ' + lenToMask(p.mask));
      if (p.gateway) L(' default-router ' + p.gateway);
      if (p.dns) L(' dns-server ' + p.dns);
      if (p.leaseDays && p.leaseDays !== 1) L(' lease ' + p.leaseDays);
      L('!');
    });
    if (c.v6) L('ipv6 unicast-routing');
    if (isSwitch(dev)) {
      L('spanning-tree mode ' + c.stpMode); L('spanning-tree extend system-id');
      if (c.stpPrio) L('spanning-tree vlan ' + c.stpPrio.vl + ' priority ' + c.stpPrio.p);
      L('!');
    }
    Object.keys(c.users).forEach(function (u) { var x = c.users[u]; L('username ' + u + (x.priv != null && x.priv !== 1 ? ' privilege ' + x.priv : '') + (x.kind === 'password' ? ' password ' + enc(c, x.pw) : ' secret ' + secretHash(x.pw))); });
    if (Object.keys(c.users).length) L('!');
    if (isSwitch(dev)) {
      dev.vlans.filter(function (v) { return v !== 1; }).forEach(function (v) { L('vlan ' + v); var m = dev.vlanMeta && dev.vlanMeta[v]; if (m && m.name) L(' name ' + m.name); L('!'); });
    }
    // 端口聚合
    (NE.ethTrunks ? NE.ethTrunks(dev) : []).forEach(function (t) { L('interface Port-channel' + t.id); if (t.members[0].mode === 'trunk') L(' switchport mode trunk'); L('!'); });
    dev.ports.forEach(function (p) {
      var x = c.ifx[p.name] || {};
      L('interface ' + cName(dev, p.name));
      if (p.desc) L(' description ' + p.desc);
      if (isSwitch(dev) && p.mode !== 'routed') {
        if (p.mode === 'trunk') {
          if (x.native && x.native !== 1) L(' switchport trunk native vlan ' + x.native);
          if (p.allowedVlans !== 'all') L(' switchport trunk allowed vlan ' + vlistText(p.allowedVlans));
          L(' switchport mode trunk');
        } else {
          if ((p.vlan || 1) !== 1) L(' switchport access vlan ' + p.vlan);
          if (p.mode === 'access' && x.modeSet !== false && (p.vlan || 1) !== 1 || x.access) L(' switchport mode access');
        }
        if (p.trunkId != null) L(' channel-group ' + p.trunkId + ' mode ' + (x.chmode || 'active'));
        if (p.stpEdged) L(' spanning-tree portfast');
      } else {
        if (isSwitch(dev)) L(' no switchport');
        L(p.ip ? ' ip address ' + p.ip + ' ' + lenToMask(p.mask) : ' no ip address');
        iosIfExtras(dev, p.name, p, L);
      }
      if (p.ipv6 && p.ipv6.addr) L(' ipv6 address ' + String(p.ipv6.addr).toUpperCase() + '/' + p.ipv6.prefix);
      if (p.shutdown) L(' shutdown');
      if (dev.type === 'router') L(' negotiation auto');
      L('!');
      (dev.subifs || []).filter(function (s) { return s.parentPortId === p.id; }).forEach(function (s) {
        var nm = p.name + '.' + s.num, sx = c.ifx[nm] || {};
        L('interface ' + cName(dev, nm));
        if (s.vid != null || sx.encap) L(' encapsulation dot1Q ' + (sx.encap || s.vid));
        if (s.ip) L(' ip address ' + s.ip + ' ' + lenToMask(s.mask));
        iosIfExtras(dev, nm, s, L);
        L('!');
      });
    });
    if (isSwitch(dev)) {
      var vis = (dev.vlanifs || []).slice().sort(function (a, b) { return a.vlanId - b.vlanId; });
      if (!vis.some(function (v) { return v.vlanId === 1; })) { L('interface Vlan1'); L(' no ip address'); L(' shutdown'); L('!'); }
      vis.forEach(function (v) {
        L('interface Vlan' + v.vlanId);
        if (v.desc) L(' description ' + v.desc);
        L(v.ip ? ' ip address ' + v.ip + ' ' + lenToMask(v.mask) : ' no ip address');
        iosIfExtras(dev, 'Vlanif' + v.vlanId, v, L);
        if (v.enabled === false) L(' shutdown');
        L('!');
      });
    }
    if (dev.ospf && dev.ospf.enabled) {
      L('router ospf ' + dev.ospf.pid);
      // 只有手工配过 router-id 才写（真机自动选出的 Router ID 不进配置）
      if (dev.ospf.routerId && c.ospfRidSet) L(' router-id ' + dev.ospf.routerId);
      if (c.ospfDef) L(' default-information originate');
      (dev.ospf.areas || []).forEach(function (ar) { ar.networks.forEach(function (n) { L(' network ' + n.ip + ' ' + n.wildcard + ' area ' + areaNum(ar.areaId)); }); });
      L('!');
    }
    if (dev.rip && dev.rip.enabled) {
      L('router rip'); if (dev.rip.version === 2) L(' version 2');
      (dev.rip.networks || []).forEach(function (n) { L(' network ' + n.ip); });
      if (dev.rip.version === 2) L(' no auto-summary');
      L('!');
    }
    L('ip forward-protocol nd'); L('ip http server'); L('ip http secure-server');
    c.natRules.forEach(function (n) {
      if (n.kind === 'pat') L('ip nat inside source list ' + n.list + ' interface ' + cName(dev, n.iface) + ' overload');
      else if (n.proto) L('ip nat inside source static ' + n.proto + ' ' + n.local + ' ' + n.lport + ' ' + n.global + ' ' + n.gport);
      else L('ip nat inside source static ' + n.local + ' ' + n.global);
    });
    if (c.defgw) L('ip default-gateway ' + c.defgw);
    (dev.routes || []).filter(function (r) { return r.proto === 'Static' && r.family !== 'v6'; }).forEach(function (r) {
      if (c.defgw && r.dest === '0.0.0.0' && r.nextHop === c.defgw && !c.iprouting) return;
      L('ip route ' + r.dest + ' ' + lenToMask(r.mask) + ' ' + (r.nextHop || r.ifaceName));
    });
    if (c.sshv2) L('ip ssh version 2');
    L('!');
    Object.keys(c.acls).forEach(function (n) {
      var a = c.acls[n];
      if (a.num) a.aces.forEach(function (x) { L('access-list ' + n + ' ' + aceText(x)); });
      else { L('ip access-list ' + (a.ext ? 'extended ' : 'standard ') + n); a.aces.forEach(function (x) { L(' ' + x.seq + ' ' + aceText(x)); }); }
    });
    (c.v6routes || []).forEach(function (r) { L('ipv6 route ' + r); });
    L('!');
    // IOS 配置里固定有 control-plane 段（在 banner / line 之前）
    L('control-plane'); L('!');
    if (c.banner) { L('banner motd ' + c.banner); L('!'); }
    L('line con 0'); if (c.con.pw) L(' password ' + enc(c, c.con.pw)); if (c.con.login) L(c.con.login === 'local' ? ' login local' : ' login'); L(' stopbits 1');
    L('line vty 0 4');
    if (c.vty.pw) L(' password ' + enc(c, c.vty.pw));
    L(c.vty.login === 'local' ? ' login local' : (c.vty.login ? ' login' : ' login'));
    if (c.vty.transport) L(' transport input ' + c.vty.transport);
    L('line vty 5 15'); L(' login'); L('!'); L('end');
    if (root.NEX_CISCOX && root.NEX_CISCOX.inject) body = root.NEX_CISCOX.inject(dev, body);
    var size = body.join('\n').length;
    return ['Building configuration...', '', 'Current configuration : ' + size + ' bytes'].concat(body);
  }
  function iosIfExtras(dev, key, obj, L) {
    var x = dev.cisco.ifx[key] || {};
    if (x.helper) L(' ip helper-address ' + x.helper);
    if (x.ag) Object.keys(x.ag).forEach(function (d) { L(' ip access-group ' + x.ag[d] + ' ' + d); });
    if (x.nat) L(' ip nat ' + x.nat);
    (dev.vrrp || []).filter(function (g) { return obj.id ? g.portId === obj.id : (obj.vlanId != null && g.vlanifId === obj.vlanId); }).forEach(function (g) {
      var kw = x.hsrp ? 'standby' : 'vrrp';
      L(' ' + kw + ' ' + g.vrid + ' ip ' + g.virtualIp);
      if (g.priority != null && g.priority !== 100) L(' ' + kw + ' ' + g.vrid + ' priority ' + g.priority);
    });
  }
  function asaConfig(dev) {
    var c = dev.cisco, a = c.asa, b = [];
    function L(s) { b.push(s); }
    L(': Saved'); L(':'); L(': Serial Number: JAD2147ABCD（模拟）'); L(': Hardware:   ASA5506, 4096 MB RAM, CPU Atom C2000 series 1250 MHz, 1 CPU (4 cores)'); L(':');
    L('ASA Version 9.16(4)'); L('!'); L('hostname ' + dev.hostname);
    if (c.domain) L('domain-name ' + c.domain);
    L(c.enable ? 'enable password ' + asaHash(c.enable) + ' pbkdf2' : 'enable password ***** pbkdf2');
    Object.keys(c.users).forEach(function (u) { L('username ' + u + ' password ' + asaHash(c.users[u].pw) + ' pbkdf2' + (c.users[u].priv != null && c.users[u].priv !== 2 ? ' privilege ' + c.users[u].priv : '')); });
    L('names'); L('no mac-address auto'); L('!');
    dev.ports.forEach(function (p) {
      L('interface ' + cName(dev, p.name));
      if (p.desc) L(' description ' + p.desc);
      if (p.shutdown) L(' shutdown');
      L(a.nameif[p.name] ? ' nameif ' + a.nameif[p.name] : ' no nameif');
      L(a.nameif[p.name] || a.sec[p.name] != null ? ' security-level ' + (a.sec[p.name] || 0) : ' no security-level');
      L(p.ip ? ' ip address ' + p.ip + ' ' + lenToMask(p.mask) : ' no ip address');
      L('!');
    });
    L('interface Management1/1'); L(' management-only'); L(' no nameif'); L(' no security-level'); L(' no ip address'); L('!');
    L('ftp mode passive');
    if (a.samesec) L('same-security-traffic permit inter-interface');
    Object.keys(a.objs).forEach(function (n) {
      var o = a.objs[n]; L('object network ' + n);
      if (o.host) L(' host ' + o.host); if (o.subnet) L(' subnet ' + o.subnet + ' ' + o.mask);
    });
    Object.keys(a.acls).forEach(function (n) { a.acls[n].forEach(function (x) { L('access-list ' + n + ' extended ' + x.text); }); });
    L('pager lines 24'); L('logging enable'); L('mtu ' + 'outside 1500');
    Object.keys(a.objs).forEach(function (n) {
      var o = a.objs[n]; if (!o.nat) return;
      L('object network ' + n);
      L(' nat (' + o.nat.inn + ',' + o.nat.out + ') ' + (o.nat.kind === 'dynamic' ? 'dynamic interface' : 'static ' + o.nat.global + (o.nat.proto ? ' service tcp ' + o.nat.ltxt + ' ' + o.nat.gtxt : '')));
    });
    Object.keys(a.agroups).forEach(function (nif) { L('access-group ' + a.agroups[nif] + ' in interface ' + nif); });
    a.routes.forEach(function (r) { L('route ' + r.ifn + ' ' + r.dest + ' ' + r.mask + ' ' + r.nh + ' 1'); });
    L('timeout xlate 3:00:00'); L('user-identity default-domain LOCAL');
    a.mgmt.forEach(function (m) { L(m.kind + ' ' + m.net + ' ' + m.mask + ' ' + m.ifn); });
    if (c.rsa) L('ssh version 2');
    L('!'); L('class-map inspection_default'); L(' match default-inspection-traffic'); L('!');
    L('policy-map global_policy'); L(' class inspection_default'); L('  inspect dns preset_dns_map'); L('  inspect ftp'); L('  inspect http'); L('!');
    L('service-policy global_policy global');
    L('Cryptochecksum:3f1c9a2b7d04e5c19a6b2f8011d3c7e4'); L(': end');
    return b;
  }

  /* ======================= 入口 ======================= */
  var ERR_HINT = {
    invalid: '// 提示：这里写错了，或者这条命令不在当前模式下用。输入 ? 看能用哪些命令。',
    incomplete: '// 提示：命令没写完，后面加个空格和 ? 看还要什么参数。',
    ambiguous: '// 提示：缩写太短，对上了好几个命令，多打几个字母。',
    bad_pw: '// 提示：密码不对。'
  };
  var CONFIG_MODES = { pc: 1, xm: 1, mgmt: 1, config: 1, 'if': 1, svi: 1, subif: 1, range: 1, vlan: 1, line: 1, router: 1, dhcp: 1, nacl: 1, obj: 1 };
  var NOLOG = { end: 1, exit: 1, do: 1, rsa: 0 };
  function snapshot(c) { return { pcId: c.pcId, xm: c.xm, xctx: c.xctx, mode: c.mode, ifName: c.ifName, sub: c.sub, rangeList: c.rangeList, vlanIds: c.vlanIds, svi: c.svi, ospf: c.ospf, rip: c.rip, pool: c.pool, acl: c.acl, obj: c.obj, line: c.line }; }

  function run(dev, line, inner) {
    var c = dev.cisco;
    if (/ (secret|password) /i.test(line)) line = decodeSecrets(line);
    if (/^\s*enable password \*+ pbkdf2\s*$/i.test(line)) return { lines: [] }; // 没设过密码时 ASA 的默认行
    if (fam(dev) === 'asa' && c.mode === 'config' && /^\s*int(e(r(f(a(ce?)?)?)?)?)?\s+management\s*1\/1\s*$/i.test(line)) { c.mode = 'mgmt'; return { lines: [] }; }
    var toks = tokenize(line);
    if (!toks.length) return { lines: [] };
    var mt = match(dev, toks);
    // 和真机一样：在子模式里敲全局命令，会自动退回全局模式执行
    if (!mt.e && CONFIG_MODES[c.mode] && c.mode !== 'config') {
      var keep = snapshot(c); c.mode = 'config';
      var mt2 = match(dev, toks);
      if (mt2.e) mt = mt2; else Object.keys(keep).forEach(function (k) { c[k] = keep[k]; });
    }
    // ASA：配置模式下可以直接敲 show / write / copy / clear / ping（不用 do）
    if (!mt.e && fam(dev) === 'asa' && CONFIG_MODES[c.mode] && /^(sh|sho|show|wr|wri|writ|write|copy|clear|ping|traceroute|debug|undebug)$/i.test(toks[0])) {
      var keepA = snapshot(c); c.mode = 'priv';
      var mtA = match(dev, toks);
      if (mtA.e) { var rA; try { rA = run(dev, line, inner); } finally { Object.keys(keepA).forEach(function (k) { c[k] = keepA[k]; }); } return rA; }
      Object.keys(keepA).forEach(function (k) { c[k] = keepA[k]; });
    }
    if (mt.ambiguous) return { lines: ['% Ambiguous command:  "' + line.trim() + '"', ERR_HINT.ambiguous] };
    if (mt.incomplete) return { lines: ['% Incomplete command.', '', ERR_HINT.incomplete] };
    if (mt.invalid) {
      var HW = { display: 'show', dis: 'show', 'system-view': 'configure terminal', sys: 'configure terminal', undo: 'no', quit: 'exit', 'return': 'end', save: 'write memory', sysname: 'hostname', 'port': 'switchport', 'tracert': 'traceroute' };
      var k0 = toks[0].toLowerCase();
      return { lines: [caretLine(dev, line, mt.pos), '% Invalid input detected at \'^\' marker.', '', HW[k0] && mt.pos === 0 ? '// 这是思科设备：华为的 ' + k0 + ' 在思科写 ' + HW[k0] + '。' : ERR_HINT.invalid] };
    }
    var e = mt.e, before = snapshot(c), wasConfig = !!CONFIG_MODES[c.mode];
    var res = (R[e.a] || R.noop)(dev, mt.r.args, toks, line);
    if (res.incomplete) return { lines: ['% Incomplete command.', '', ERR_HINT.incomplete] };
    if (res.err) {
      var pos = typeof res.hint === 'number' ? res.hint : 0;
      return { lines: [caretLine(dev, line, Math.min(pos, toks.length - 1)), '% Invalid input detected at \'^\' marker.', '', ERR_HINT.invalid] };
    }
    var lines = res.lines || [];
    if (res.fail) { if (res.hint) lines = lines.concat(['// 提示：' + res.hint]); return { lines: lines, failed: true }; }
    if (wasConfig && !NOLOG[e.a] && !res.nolog && !c.__replay) c.log.push({ st: before, cmd: line.trim() });
    if (!inner && root.NEX && root.NEX.notesOn && e.n && !res.passthru) lines = lines.concat(['# 备注：' + e.n]);
    return { lines: lines, remoteDevice: res.remoteDevice };
  }

  function helpFor(dev, line) {
    var body = line.replace(/\?$/, ''), partial = !/\s$/.test(body) && body.length > 0;
    var toks = tokenize(body), last = partial ? toks.pop() : null;
    var list = entriesFor(dev), seen = {}, out = [];
    list.forEach(function (e) {
      for (var i = 0; i < toks.length; i++) {
        var f = e.toks[i]; if (!f) return;
        if (f.param === 'rest') return;
        if (f.kw) { if (!f.kw.some(function (k) { return k.indexOf(toks[i].toLowerCase()) === 0; })) return; }
        else if (!paramOk(f.param, toks[i])) return;
      }
      var nx = e.toks[toks.length];
      if (!nx) { if (!partial && !seen['<cr>']) { seen['<cr>'] = 1; out.push(['<cr>', e.n]); } return; }
      var labels = nx.kw ? nx.kw : [{ ip: 'A.B.C.D', mask: 'A.B.C.D', wc: 'A.B.C.D', n: '<number>', vl: 'WORD', w: 'WORD', 'if': 'interface', rest: 'LINE' }[nx.param] || 'WORD'];
      labels.forEach(function (lb) {
        if (partial && (!nx.kw || lb.indexOf(last.toLowerCase()) !== 0)) return;
        if (seen[lb]) return; seen[lb] = 1;
        out.push([lb, e.toks.length === toks.length + 1 ? e.n : (nx.kw ? kwNote(lb) : e.n)]);
      });
    });
    if (!out.length) return [caretLine(dev, body, toks.length), '% Invalid input detected at \'^\' marker.', '', ERR_HINT.invalid];
    if (partial) return [out.map(function (x) { return x[0]; }).join('  ')];
    out.sort(function (a, b) { return a[0] === '<cr>' ? 1 : b[0] === '<cr>' ? -1 : a[0] < b[0] ? -1 : 1; });
    return out.map(function (x) { return '  ' + pad(x[0], 22) + (x[1] || ''); });
  }
  var KWN = { show: '查看信息', ip: 'IP 相关配置', no: '取消一条配置', interface: '进入接口', configure: '进入配置模式', switchport: '交换口设置', 'spanning-tree': '生成树设置',
    access: '接入口', trunk: '干道口', mode: '端口模式', router: '路由协议', line: '线路（console/vty）', username: '本地用户', enable: '特权模式 / 密码',
    crypto: '加密 / 密钥', nat: 'NAT 地址转换', dhcp: 'DHCP', route: '静态路由', 'access-list': '访问控制列表', ipv6: 'IPv6', vrrp: 'VRRP 网关冗余', standby: 'HSRP 网关冗余' };
  function kwNote(k) { return KWN[k] || ''; }

  function handlePending(dev, line) {
    var c = dev.cisco, p = c.pending, ans = String(line).trim(), low = ans.toLowerCase();
    c.pending = null;
    if (p.kind === 'enable') {
      if (p.open && !c.enable || ans === c.enable) { c.mode = 'priv'; return { lines: [] }; }
      p.tries++;
      if (p.tries >= 3) return { lines: ['% Bad secrets', '', ERR_HINT.bad_pw] };
      c.pending = p; return { lines: [] };
    }
    if (p.kind === 'rsa') { var mod = ans ? +ans : 2048, fr = finishRsa(dev, mod); if (!fr.fail) c.log.push({ st: p.st, cmd: 'crypto key generate rsa modulus ' + mod }); return fr; }
    if (p.kind === 'copy') {
      if (ans && ans !== 'startup-config') return { lines: ['%Error opening ' + ans + ' (Permission denied)'] };
      var r = R.save(dev); return r;
    }
    if (p.kind === 'copyf') {
      var nm = ans || p.prompt.replace(/^.*\[|\]\? $/g, ''), key = p.fs + ':' + nm;
      dev.cfgFiles = dev.cfgFiles || {};
      var txt = runningConfig(dev, true); dev.cfgFiles[key] = { log: c.log.slice(), text: txt };
      var n = String(Array.isArray(txt) ? txt.join('\n') : txt || '').length;
      return { lines: [n + ' bytes copied in 0.312 secs (' + Math.round(n / 0.312) + ' bytes/sec)'] };
    }
    if (p.kind === 'erase') {
      if (low && low !== 'y' && low !== 'yes') return { lines: [] };
      c.startup = []; c.startupText = null; dev.savedConfig = null;
      return { lines: ['[OK]', 'Erase of nvram: complete', '%SYS-7-NV_BLOCK_INIT: Initialized the geometry of nvram'] };
    }
    if (p.kind === 'reload-save') {
      if (/^y/.test(low)) R.save(dev);
      else if (!/^n/.test(low)) return { lines: ['% Please answer \'yes\' or \'no\'.'] };
      c.pending = { kind: 'reload', prompt: 'Proceed with reload? [confirm]' };
      return { lines: [] };
    }
    if (p.kind === 'reload') {
      if (low && low !== 'y' && low !== 'yes') return { lines: [] };
      doReload(dev);
      return { lines: ['', '%SYS-5-RELOAD: Reload requested by console. Reload Reason: Reload Command.', '', 'Initializing Hardware ...', '', 'System Bootstrap, Version 17.9.1r', 'Copyright (c) 1994-2023  by cisco Systems, Inc.', '',
        'Press RETURN to get started!', '', '（模拟器：已按启动配置重新启动）'] };
    }
    return { lines: [] };
  }

  /* 重启：恢复出厂（保留连线），再把启动配置重放一遍 */
  function doReload(dev) {
    var c = dev.cisco, startup = (c.startup || []).slice(), startupText = c.startupText, savedAt = c.savedAt;
    // boot config 指定了文件且文件在：按该文件启动；文件不在则退回 NVRAM 的 startup-config
    var bootF = dev.cfgBoot && dev.cfgFiles && dev.cfgFiles[dev.cfgBoot], keepF = { cfgFiles: dev.cfgFiles, cfgBoot: dev.cfgBoot };
    var replay = bootF ? bootF.log.slice() : startup;
    var fresh = NE.createDevice(dev.key, dev.x, dev.y);
    Object.keys(fresh).forEach(function (k) {
      if (['id', 'x', 'y', 'ports', 'logs', 'hostname', 'cli', '_mac'].indexOf(k) >= 0) return;
      dev[k] = fresh[k];
    });
    // LoopBack / Tunnel 等逻辑口是运行中加在 ports 后面的，没连线，重启后去掉
    dev.ports = dev.ports.filter(function (p, i) { return i < fresh.ports.length || (p.cableId && !p.virtual); });
    // 运行中才加上的键（LoopBack、聚合、各协议表等）出厂时没有，重启要清掉
    Object.keys(dev).forEach(function (k) { if (!(k in fresh) && ['id', 'x', 'y', 'ports', 'logs', 'hostname', 'cli', '_mac', 'cisco', 'vendor', 'key', 'model', 'type'].indexOf(k) < 0 && !/^__/.test(k) && !(k in keepF)) delete dev[k]; });
    dev.ports.forEach(function (p, i) {
      var f = fresh.ports[i]; if (!f) return;
      Object.keys(f).forEach(function (k) { if (['id', 'cableId', 'name'].indexOf(k) < 0) p[k] = f[k]; });
    });
    dev.hostname = T[dev.key] ? T[dev.key].defaultHost : dev.hostname;
    delete dev.cisco; NE.resetCli(dev); init(dev);
    var nc = dev.cisco;
    nc.__replay = true;
    var saveNotes = root.NEX && root.NEX.notesOn; if (root.NEX) root.NEX.notesOn = false;
    Object.keys(keepF).forEach(function (k) { if (keepF[k] !== undefined) dev[k] = keepF[k]; });
    replay.forEach(function (x) { Object.keys(x.st).forEach(function (k) { nc[k] = x.st[k]; }); run(dev, x.cmd, true); });
    if (root.NEX) root.NEX.notesOn = saveNotes;
    nc.__replay = false;
    nc.log = replay.slice(); nc.startup = startup; dev.cfgBootUsed = bootF ? dev.cfgBoot : null; nc.startupText = startupText; nc.savedAt = savedAt; nc.mode = 'user'; nc.bootAt = Date.now();
    ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach(function (f) { try { NE[f] && NE[f](); } catch (e) {} });
  }

  function execute(dev, rawLine) {
    var c = init(dev), line = String(rawLine == null ? '' : rawLine);
    // 正在 telnet 输用户名/密码（共用引擎的交互）：原样交给引擎
    if (dev.cli && dev.cli.pending) {
      dev.__vrp = 1; var r;
      try { r = NE.execute(dev, line); } finally { dev.__vrp = 0; }
      return r;
    }
    if (c.pending) return handlePending(dev, line);
    var t = line.trim();
    if (!t) return { lines: [] };
    if (/\?$/.test(t)) return { lines: helpFor(dev, line.replace(/^\s+/, '')) };
    c.hist.push(t); if (c.hist.length > 50) c.hist.shift();
    var pipe = null, pm = t.match(/^(.*?)\s*\|\s*(i|in|inc|incl|include|e|ex|exc|excl|exclude|b|be|beg|begin|s|se|sec|section)\s+(.+)$/i);
    if (pm) { t = pm[1]; pipe = { k: pm[2].charAt(0).toLowerCase(), re: new RegExp(pm[3].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }; }
    var res = run(dev, t);
    if (pipe && res.lines) {
      var L = res.lines.filter(function (l) { return !/^# 备注/.test(l); }), keep = [];
      if (pipe.k === 'i') keep = L.filter(function (l) { return pipe.re.test(l); });
      else if (pipe.k === 'e') keep = L.filter(function (l) { return !pipe.re.test(l); });
      else if (pipe.k === 'b') { var on = false; L.forEach(function (l) { if (!on && pipe.re.test(l)) on = true; if (on) keep.push(l); }); }
      else { var inS = false; L.forEach(function (l) { if (!/^\s/.test(l)) inS = pipe.re.test(l); if (inS) keep.push(l); }); }
      res.lines = keep;
    }
    ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach(function (f) { try { NE[f] && NE[f](); } catch (e) {} });
    return res;
  }

  function candidates(dev) {
    var c = init(dev), ex = (LIB.ciscoExamples || {})[fam(dev)] || {};
    var mk = modeKey(c);
    var list = (ex[mk] || ((LIB.ciscoExamples || {}).ios || {})[mk] || []).slice();
    if (fam(dev) === 'asa' && !ex[mk]) list = (LIB.ciscoExamples.ios[mk] || []).slice();
    // 把设备真实接口名补进候选
    if (mk === 'config') dev.ports.slice(0, 8).forEach(function (p) { list.push('interface ' + cName(dev, p.name)); });
    return list;
  }

  /* 配置 + 备注：思科设备按思科配置逐行配备注 */
  var NOTE_ENTRIES = { ios: COMPILED.ios, asa: COMPILED.asa };
  function noteForCfg(dev, text, mode) {
    var toks = tokenize(text); if (!toks.length) return '';
    var best = null, bs = -1;
    NOTE_ENTRIES[fam(dev)].forEach(function (e) {
      if (mode && e.m.indexOf(mode) < 0) return;
      var r = matchOne(e, toks);
      if (r.ok && r.score > bs) { bs = r.score; best = e; }
    });
    return best ? best.n : '';
  }
  var CFG_EXTRA = [
    [/^version /, '系统软件版本'], [/^service timestamps/, '日志带时间戳'], [/^boot-(start|end)-marker/, '启动文件标记'], [/^no aaa new-model/, '不启用 AAA（用传统的线路密码）'],
    [/^spanning-tree extend system-id/, '网桥 ID 里带上 VLAN 号'], [/^ip forward-protocol nd/, '默认转发的 UDP 协议'], [/^ip http (secure-)?server/, '开启网页管理'],
    [/^ stopbits/, '串口停止位'], [/^line vty 5 15/, '—— 第 6–16 条远程线路 ——'], [/^Building configuration/, ''], [/^Current configuration/, '配置文件大小'],
    [/^ negotiation auto/, '速率双工自动协商'], [/^interface Port-channel/, '—— 链路聚合口 ——'], [/^interface Vlan1$/, '—— 默认 VLAN 1 的三层口 ——'], [/^interface /, '—— 下面是这个接口的配置 ——'],
    [/^ no ip address/, '这个口没有 IP'], [/^ nameif /, '接口名称（决定区域）'], [/^ security-level /, '安全级别 0-100'], [/^ no nameif/, '还没起名字（不转发流量）'],
    [/^: /, ''], [/^ASA Version/, '系统版本'], [/^names$/, ''], [/^end$|^: end$/, '配置结束'], [/^ match default-inspection|^class-map|^policy-map|^ class |^  inspect|^service-policy/, '默认的应用层检测策略'],
    [/^Cryptochecksum/, '配置校验和'], [/^ management-only/, '管理口只走管理流量'], [/^ switchport mode access/, '接入模式（接终端）'], [/^ switchport mode trunk/, '干道模式（连交换机）'],
    [/^ip routing/, '开启三层路由'], [/^platform /, '平台参数'], [/^pager|^logging enable|^mtu|^timeout|^user-identity|^ftp mode|^no mac-address/, '系统默认参数'], [/^vlan \d+$/, '创建的 VLAN'], [/^router ospf/, '—— OSPF 进程 ——'], [/^router rip/, '—— RIP ——']
  ];
  function annotate(dev) {
    var lines = runningConfig(dev), mode = null;
    return lines.map(function (l) {
      var s = String(l);
      if (s === '!' || !s.trim()) { return { t: s, n: '' }; }
      for (var i = 0; i < CFG_EXTRA.length; i++) if (CFG_EXTRA[i][0].test(s)) return { t: s, n: CFG_EXTRA[i][1] };
      var ind = /^\s/.test(s);
      s = s; var probe = s.replace(/ (secret|password) [579] \S+/, ' $1 x').replace(/ password \*+ pbkdf2/, ' password x');
      if (!ind) {
        mode = /^interface /.test(s) ? 'if' : /^router /.test(s) ? 'router' : /^ip dhcp pool/.test(s) ? 'dhcp' : /^line /.test(s) ? 'line' : /^ip access-list/.test(s) ? 'nacl' : /^object network/.test(s) ? 'obj' : /^vlan /.test(s) ? 'vlan' : null;
        return { t: s, n: noteForCfg(dev, probe.trim(), 'config') || noteForCfg(dev, probe.trim(), null) };
      }
      var txt = s.trim();
      if (mode === 'nacl') txt = txt.replace(/^\d+\s+/, '');
      var secret = txt.match(/^(enable secret|username \S+.*secret) 9 \S+/);
      if (secret) txt = txt.replace(/ 9 \S+/, ' x');
      return { t: s, n: noteForCfg(dev, txt, mode) || noteForCfg(dev, txt, null) };
    });
  }

  /** 给扩展模块用：加一条命令写法（d 系列 / m 模式逗号分隔 / p 写法 / a 动作 / n 备注） */
  function addCmd(d, m, p, a, n) {
    var toks = p.split(/\s+/).map(function (t) { if (/^<.*>$/.test(t)) return { param: t.slice(1, -1) }; return { kw: t.toLowerCase().split('|') }; });
    var ent = { m: m.split(','), toks: toks, a: a, n: n, p: p, plus: true };
    if (d === 'ios' || d === 'all') COMPILED.ios.push(ent);
    if (d === 'asa' || d === 'all') COMPILED.asa.push(ent);
  }
  root.NEX_CISCO = {
    isCisco: isCisco, execute: execute, promptOf: promptOf, candidates: candidates, runningConfig: runningConfig, annotate: annotate,
    init: init, _R: R, addCmd: addCmd, CONFIG_MODES: CONFIG_MODES, MODE_SUFFIX: MODE_SUFFIX,
    h: { vrp: vrp, inEach: inEach, curPorts: curPorts, curPort: curPort, ifx: ifx, ok: ok, bad: bad, enterMode: enterMode, cName: cName, normIf: normIf, fam: fam, isSwitch: isSwitch, vrpView: vrpView, lenToMask: lenToMask, validMask: validMask, aclIdFor: aclIdFor },
    noteFor: function (dev, text) { return noteForCfg(dev, text, null); }
  };
  if (typeof module !== 'undefined') module.exports = root.NEX_CISCO;
})(typeof window !== 'undefined' ? window : globalThis);
