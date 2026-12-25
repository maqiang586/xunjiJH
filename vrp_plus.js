/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：华为命令补全（VRP Plus）
 * ------------------------------------------------------------
 * 在共用引擎前面接一层：引擎不认的华为命令先在这里查表，认得就处理，认不得再交给引擎。
 * 三类命令：
 *   1. 有转发效果的：Eth-Trunk 新建与成员、Hybrid/PVID、Loopback、静态黑洞路由、接口地址池、VRRP 修正、
 *      OSPF/RIP 引入路由与默认路由、BGP（另见 bgp_lite.js）、ACL 端口号与时间段（另见 acl_plus.js）等；
 *   2. 只记配置的：SNMP、NTP、日志、时区、横幅、LLDP 开关等 —— 真机上也不影响模拟器关心的转发；
 *   3. 查看 / 维护类：display device / clock / users / lldp neighbor …，按当前拓扑生成回显。
 * 新增的视图（BGP、MSTP 域、NAT 策略、Tunnel…）用引擎的视图栈，quit / return 与原生视图一致。
 * 记下的配置会出现在 display current-configuration / display this 里，导出导入也能带上。
 */
(function (root) {
  'use strict';
  var NE = root.NE;
  if (!NE || !NE.execute) return;

  /* ======================= 小工具 ======================= */
  var IPRE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
  function isIp(s) { return IPRE.test(String(s || '')); }
  function maskLen(m) { if (m == null) return null; if (/^\d+$/.test(String(m))) return +m; return NE.maskToPrefix(m); }
  function lenMask(l) { return NE.prefixToMask(l); }
  function ok(lines) { return { lines: lines || [], __ok: true }; }
  function err(kind, word, hint) {
    var msg = kind === 'incomplete' ? 'Error: Incomplete command found at \'^\' position.'
      : kind === 'wrong' ? 'Error: Wrong parameter found at \'^\' position.'
      : kind === 'text' ? 'Error: ' + word : 'Error: Unrecognized command found at \'^\' position.';
    var out = [msg]; if (hint) out.push('// 提示：' + hint);
    return { lines: out, failed: true, __ok: true };
  }
  function now() { return new Date(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function hms(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }

  /* 接口名：缩写展开、大小写不敏感 */
  var IFABBR = [
    [/^(ge|gi|gig|gigabitethernet)\s*(?=\d)/i, 'GigabitEthernet'], [/^(xge|10ge)\s*(?=\d)/i, '10GE'], [/^(eth|ethernet)\s*(?=\d)/i, 'Ethernet'],
    [/^(eth-trunk|eth-t)\s*(?=\d)/i, 'Eth-Trunk'], [/^(vlanif|vlan-interface)\s*(?=\d)/i, 'Vlanif'], [/^(loopback|lo)\s*(?=\d)/i, 'LoopBack'],
    [/^(tunnel|tun)\s*(?=\d)/i, 'Tunnel'], [/^(dialer|di)\s*(?=\d)/i, 'Dialer'], [/^null\s*(?=\d)/i, 'NULL'], [/^(ten-gigabitethernet|xg)\s*(?=\d)/i, 'Ten-GigabitEthernet']
  ];
  function normIf(s) {
    var t = String(s || '').trim();
    for (var i = 0; i < IFABBR.length; i++) if (IFABBR[i][0].test(t)) return t.replace(IFABBR[i][0], IFABBR[i][1]);
    return t;
  }
  function findPort(dev, name) {
    var n = normIf(name).toLowerCase();
    return (dev.ports || []).filter(function (p) { return p.name.toLowerCase() === n; })[0] || null;
  }
  /** GigabitEthernet0/0/1 to 0/0/4 / to GigabitEthernet0/0/4 → 端口数组 */
  function portRange(dev, a, b) {
    var pa = findPort(dev, a); if (!pa) return null;
    if (!b) return [pa];
    var bn = /^\d/.test(b) ? pa.name.replace(/\d+\/\d+\/\d+$/, '') + b : normIf(b);
    var pb = findPort(dev, bn); if (!pb) return null;
    var ia = dev.ports.indexOf(pa), ib = dev.ports.indexOf(pb);
    if (ib < ia) { var t = ia; ia = ib; ib = t; }
    return dev.ports.slice(ia, ib + 1);
  }
  function parseVlans(tokens) {
    var out = [];
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (/^to$/i.test(t) && out.length && tokens[i + 1]) { var a = out[out.length - 1], b = +tokens[++i]; for (var v = a + 1; v <= b; v++) out.push(v); continue; }
      if (/^\d+$/.test(t)) out.push(+t);
      else if (/^\d+-\d+$/.test(t)) { var p = t.split('-'); for (var w = +p[0]; w <= +p[1]; w++) out.push(w); }
      else return null;
    }
    return out;
  }

  /* ======================= 额外配置的存放与回显 ======================= */
  /* dev.xcfg = { g: [ {k, t} ]  全局行；
   *              ifc: { 接口名: [ {k, t} ] } 接口下的行；
   *              blk: { 块名: { head, sub: [ {k, t} ], order } } 独立配置块（bgp、mstp 域、nat-policy …） } */
  function X(dev) {
    var x = dev.xcfg || (dev.xcfg = {});
    x.g = x.g || []; x.ifc = x.ifc || {}; x.blk = x.blk || {};
    return x;
  }
  function put(list, k, t) {
    for (var i = 0; i < list.length; i++) if (list[i].k === k) { list[i].t = t; return; }
    list.push({ k: k, t: t });
  }
  function drop(list, pred) {
    for (var i = list.length - 1; i >= 0; i--) if (pred(list[i])) list.splice(i, 1);
  }
  function putG(dev, k, t) { put(X(dev).g, k, t); }
  function dropG(dev, kpre) { drop(X(dev).g, function (e) { return e.k === kpre || e.k.indexOf(kpre + ' ') === 0 || e.k.indexOf(kpre + '|') === 0; }); }
  function ifList(dev, name) { var x = X(dev); return x.ifc[name] || (x.ifc[name] = []); }
  function putIf(dev, name, k, t) { put(ifList(dev, name), k, t); }
  function dropIf(dev, name, kpre) { drop(ifList(dev, name), function (e) { return e.k === kpre || e.k.indexOf(kpre + '|') === 0; }); }
  /** 放进已有配置段里的行：head 是段首那一行的原文（含缩进），t 自带缩进 */
  function putSec(dev, head, k, t) { var x = X(dev); x.sec = x.sec || {}; put(x.sec[head] = x.sec[head] || [], k, t); }
  function blk(dev, name, head, order) {
    var b = X(dev).blk;
    if (!b[name]) b[name] = { head: head, sub: [], order: order == null ? 50 : order };
    else if (head) b[name].head = head;
    return b[name];
  }

  /** 把额外配置插进 running-config（全局行放在 return 前；接口行放进对应接口段；独立块按顺序放在全局行前） */
  function inject(dev, lines) {
    if (!dev.xcfg || (dev.vendor !== 'Huawei' && dev.vendor !== 'H3C') || dev.type === 'pc' || dev.type === 'server') return lines;
    var x = X(dev), out = lines.slice();
    // 接口段
    Object.keys(x.ifc).forEach(function (name) {
      var add = x.ifc[name].map(function (e) { return ' ' + e.t; });
      var vpre = (x.ifhead && x.ifhead[name]) || [];
      if (!add.length && !vpre.length) return;
      var head = 'interface ' + name, i = out.indexOf(head);
      if (i < 0) {
        var r = lastReturn(out);
        out.splice(r, 0, head);
        out.splice(r + 1, 0, '#');
        i = r;
      }
      var j = i + 1; while (j < out.length && /^ /.test(out[j])) j++;
      // 引擎自己已经输出的同类行（如成员口带出的 mode lacp-static）不重复
      // 比较键：一般取前两个词；port 开头的取前三个词（port trunk pvid 和 port trunk allow-pass 是两条不同的配置，原来会被误判重复而丢掉）
      function k2of(l) { var w = l.trim().split(' '); return w.slice(0, w[0] === 'port' ? 3 : 2).join(' '); }
      var have = out.slice(i + 1, j).map(k2of);
      add = add.filter(function (l) { var k2 = k2of(l); return have.indexOf(k2) < 0 && !(k2 === 'mode lacp' && have.indexOf('mode lacp-static') >= 0); });
      Array.prototype.splice.apply(out, [j, 0].concat(add));
    });
    // 独立块
    var names = Object.keys(x.blk).sort(function (a, b) { return x.blk[a].order - x.blk[b].order; });
    var r = lastReturn(out), blocks = [];
    names.forEach(function (n) {
      var b = x.blk[n]; if (!b.head) return;
      blocks.push(b.head);
      b.sub.forEach(function (e) { blocks.push((e.t.charAt(0) === ' ' ? '' : ' ') + e.t); });
      blocks.push('#');
    });
    var g = x.g.map(function (e) { return e.t; });
    if (g.length) g.push('#');
    Array.prototype.splice.apply(out, [r, 0].concat(blocks, g));
    return out;
  }
  function lastReturn(out) {
    var r = out.lastIndexOf('return');
    return r < 0 ? out.length : r;
  }
  var origRun = NE.runningConfig;
  NE.runningConfig = function (dev) { return inject(dev, origRun.apply(this, arguments)); };

  /* ======================= 视图 ======================= */
  var V = {
    user: 'user-view', sys: 'system-view', 'if': 'interface-view', vlanif: 'vlanif-view', trunk: 'trunk-view', subif: 'subif-view',
    vlan: 'vlan-view', ospf: 'ospf-view', area: 'ospf-area-view', rip: 'rip-view', acl: 'acl-view', pool: 'pool-view', aaa: 'aaa-view',
    vty: 'vty-view', zone: 'zone-view', policy: 'policy-view', rule: 'policy-rule-view', ipsecprop: 'ipsec-proposal-view',
    ipsecpol: 'ipsec-policy-view', ikepeer: 'ike-peer-view', pg: 'portgroup-view', natgrp: 'nat-group-view'
  };
  function viewIs(dev, keys) {
    var v = dev.cli.view;
    return keys.some(function (k) { return V[k] ? V[k] === v : ('x-' + k) === v; });
  }
  /** 进入新视图：把当前视图压栈（引擎的 quit 会弹回来） */
  function enterX(dev, id, label, ctx) {
    var cli = dev.cli;
    var snap = { view: cli.view };
    ['ifaceId', 'ifaceIds', 'groupName', 'vlanifId', 'vlanId', 'trunkId', 'poolName', 'aclId', 'natGroupId', 'ospfPid', 'areaId', 'ripPid', 'zoneName', 'ruleName', 'ipsecName', 'ipsecSeq', 'ikePeerName', 'subifKey', 'xlabel', 'xctx'].forEach(function (k) { snap[k] = cli[k] === undefined ? null : cli[k]; });
    cli.stack.push(snap);
    cli.view = 'x-' + id; cli.xlabel = label; cli.xctx = ctx || {};
    return ok([]);
  }
  /** 当前接口类视图对应的接口名（接口 / Vlanif / Eth-Trunk / 子接口 / 新增接口） */
  function curIfName(dev) {
    var c = dev.cli;
    if (c.view === 'interface-view') { var p = NE.Net.getPort(dev, c.ifaceId); return p ? p.name : null; }
    if (c.view === 'vlanif-view') return 'Vlanif' + c.vlanifId;
    if (c.view === 'trunk-view') return 'Eth-Trunk' + c.trunkId;
    if (c.view === 'subif-view') { var s = (dev.subifs || []).filter(function (x) { return (x.parentPortId + '.' + x.num) === c.subifKey || x.id === c.subifKey; })[0]; return s ? NE.subifName(dev, s) : null; }
    if (/^x-(tunnel|dialer|loop)$/.test(c.view)) return c.xctx && c.xctx.name;
    return null;
  }
  function curPorts(dev) {
    var c = dev.cli;
    if (c.view === 'interface-view') { var p = NE.Net.getPort(dev, c.ifaceId); return p ? [p] : []; }
    if (c.view === 'portgroup-view') return (c.ifaceIds || []).map(function (id) { return NE.Net.getPort(dev, id); }).filter(Boolean);
    if (c.view === 'trunk-view') return trunkMembers(dev, c.trunkId);
    return [];
  }
  function trunkMembers(dev, id) { return (dev.ports || []).filter(function (p) { return String(p.trunkId) === String(id); }); }

  // 提示符：新增视图按真机写法显示
  var origPrompt = NE.promptOf;
  NE.promptOf = function (dev) {
    if (dev && dev.cli && /^x-/.test(dev.cli.view || '') && dev.vendor !== 'Cisco') return '[' + dev.hostname + '-' + (dev.cli.xlabel || '') + ']';
    return origPrompt.apply(this, arguments);
  };

  /* ======================= 命令表 ======================= */
  /* 每条：[视图键数组 或 '*', 正则, 处理函数(dev, m, line) ] —— 正则对整行（已去首尾空格、压缩空格）匹配，大小写不敏感 */
  var T = [];
  function cmd(views, re, fn) { T.push({ v: views, re: re, fn: fn }); }
  var SYS = ['sys'], ANYCFG = ['sys', 'if', 'vlanif', 'trunk', 'subif', 'vlan', 'ospf', 'area', 'rip', 'acl', 'pool', 'aaa', 'vty', 'zone', 'policy', 'rule', 'ipsecprop', 'ipsecpol', 'ikepeer', 'pg', 'natgrp'];
  var IFV = ['if', 'pg', 'trunk'];
  function storeG(re, keyFn, views) { cmd(views || SYS, re, function (dev, m, line) { putG(dev, keyFn ? keyFn(m, line) : line, line); return ok([]); }); }
  function undoG(re, keyFn, views) { cmd(views || SYS, re, function (dev, m, line) { dropG(dev, keyFn(m, line)); return ok([]); }); }
  function storeIf(re, keyFn, views) {
    cmd(views || ['if', 'vlanif', 'trunk', 'subif'], re, function (dev, m, line) {
      if (dev.cli.view === 'portgroup-view') { curPorts(dev).forEach(function (p) { putIf(dev, p.name, keyFn ? keyFn(m, line) : line, line); }); return ok([]); }
      var n = curIfName(dev); if (!n) return err('text', 'The interface does not exist.');
      putIf(dev, n, keyFn ? keyFn(m, line) : line, line); return ok([]);
    });
  }

  /* ---------- 系统：管理类（只记配置） ---------- */
  storeG(/^snmp-agent$/i, function () { return 'snmp-agent'; });
  storeG(/^snmp-agent community (read|write) (\S+)( .*)?$/i, function (m) { return 'snmp-agent community|' + m[2]; });
  storeG(/^snmp-agent sys-info version (v1|v2c|v3|all)( .*)?$/i, function () { return 'snmp-agent sys-info version'; });
  storeG(/^snmp-agent sys-info (contact|location) .+$/i, function (m) { return 'snmp-agent sys-info ' + m[1]; });
  storeG(/^snmp-agent target-host .+$/i);
  storeG(/^snmp-agent trap enable.*$/i, function () { return 'snmp-agent trap enable'; });
  undoG(/^undo snmp-agent( .*)?$/i, function (m) { return m[1] ? 'snmp-agent' + m[1].replace(/ (read|write) /, '|').replace(/^ community\|?/, ' community|').replace(/ +$/, '') : 'snmp-agent'; });
  storeG(/^ntp-service unicast-server (\S+)( .*)?$/i, function (m) { return 'ntp-service unicast-server|' + m[1]; });
  storeG(/^ntp-service (enable|refclock-master.*)$/i, function (m) { return 'ntp-service ' + m[1].split(' ')[0]; });
  undoG(/^undo ntp-service unicast-server (\S+)$/i, function (m) { return 'ntp-service unicast-server|' + m[1]; });
  storeG(/^info-center loghost (\S+)( .*)?$/i, function (m) { return 'info-center loghost|' + m[1]; });
  storeG(/^info-center (enable|timestamp .+|source .+)$/i, function (m) { return 'info-center ' + m[1].split(' ')[0]; });
  undoG(/^undo info-center loghost (\S+)$/i, function (m) { return 'info-center loghost|' + m[1]; });
  storeG(/^clock timezone (\S+) (add|minus) (\d{1,2}(:\d{2}(:\d{2})?)?)$/i, function () { return 'clock timezone'; });
  storeG(/^clock daylight-saving-time .+$/i, function () { return 'clock daylight-saving-time'; });
  storeG(/^header (login|shell) (information|file) .+$/i, function (m) { return 'header ' + m[1]; });
  undoG(/^undo header (login|shell)$/i, function (m) { return 'header ' + m[1]; });
  storeG(/^lldp enable$/i, function () { return 'lldp enable'; });
  undoG(/^undo lldp enable$/i, function () { return 'lldp enable'; });
  storeG(/^mac-address aging-time (\d+)$/i, function () { return 'mac-address aging-time'; });
  storeG(/^loopback-detect enable$/i, function () { return 'loopback-detect enable'; });
  storeG(/^storm-control( .+)?$/i, function () { return 'storm-control'; });
  storeG(/^dhcp snooping enable( ipv4| ipv6)?$/i, function () { return 'dhcp snooping enable'; });
  storeG(/^arp anti-attack check user-bind enable$/i, function () { return 'arp anti-attack check user-bind enable'; });
  storeG(/^vrrp recover-delay (\d+)$/i, function () { return 'vrrp recover-delay'; });
  storeG(/^ssh user (\S+) (authentication-type|service-type) (.+)$/i, function (m) { return 'ssh user|' + m[1] + '|' + m[2]; });
  storeG(/^ssh client first-time enable$/i);
  storeG(/^stelnet server enable$/i, function () { return 'stelnet server enable'; });
  cmd(SYS, /^rsa local-key-pair create$/i, function (dev) {
    X(dev).rsa = true;
    return ok(['The key name will be: ' + dev.hostname + '_Host', 'The range of public key size is (512 ~ 2048).', 'NOTES: If the key modulus is greater than 512,', '       it will take a few minutes.', 'Input the bits in the modulus[default = 2048]: 2048', 'Generating keys...', '.....+++++', '........+++++', 'Info: Succeeded in creating the RSA host keys.']);
  });
  storeG(/^firewall session aging-time (\S+) (\d+)$/i, function (m) { return 'firewall session aging-time|' + m[1]; });
  storeG(/^firewall detect (\S+)$/i, function (m) { return 'firewall detect|' + m[1]; });
  storeG(/^ip ip-prefix (\S+)( index \d+)? (permit|deny) (\S+) (\d+)( .*)?$/i, function (m, l) { return l; });
  storeG(/^ip as-path-filter .+$/i);
  storeG(/^ipv6 route-static (\S+) (\d+) (\S+)$/i, function (m) { return 'ipv6 route-static|' + m[1] + '|' + m[2]; });

  /* ---------- 系统：静态路由到 NULL0（黑洞）、带 track / preference ---------- */
  cmd(SYS, /^ip route-static (\S+) (\S+) (null0|NULL 0|null 0)( preference (\d+))?$/i, function (dev, m) {
    if (!isIp(m[1])) return err('wrong');
    var len = maskLen(m[2]); if (len == null || len > 32) return err('wrong');
    var net = NE.networkOf(m[1], len);
    dev.routes = dev.routes || [];
    if (!dev.routes.some(function (r) { return r.blackhole && r.dest === net && r.mask === len; })) {
      dev.routes.push({ dest: net, mask: len, nextHop: null, ifaceName: 'NULL0', proto: 'Static', pre: m[5] ? +m[5] : 60, blackhole: true });
    }
    return ok([]);
  });
  cmd(SYS, /^ip route-static (\S+) (\S+) (\S+) (track bfd-session \S+|track nqa \S+ \S+|tag \d+|description .+)$/i, function (dev, m, line) {
    var r = NE.execute(dev, 'ip route-static ' + m[1] + ' ' + m[2] + ' ' + m[3]);
    if ((r.lines || []).some(function (l) { return /^Error/.test(l); })) return r;
    var len2 = maskLen(m[2]), net2 = NE.networkOf(m[1], len2);
    dev.routes.forEach(function (r) { if (r.proto === 'Static' && r.dest === net2 && r.mask === len2 && r.nextHop === m[3]) r.extra = m[4]; });
    return ok([]);
  });

  /* ---------- LoopBack / Tunnel / Dialer 接口 ---------- */
  cmd(SYS, /^interface (loopback|lo) ?(\d+)$/i, function (dev, m) {
    var name = 'LoopBack' + m[2], p = findPort(dev, name);
    if (!p) {
      p = { id: 'lo-' + dev.id + '-' + m[2], name: name, kind: 'VIRTUAL', virtual: true, mode: 'routed', role: null, speed: null, shutdown: false, vlan: 1, allowedVlans: 'all',
        ip: null, mask: null, desc: '', trunkId: null, stpEdged: false, bpduProtect: false, portSec: { enabled: false, maxMac: 1 }, dhcpSelect: false, nat: null, natServers: [], ipv6: null,
        cableId: 'loopback', dhcpRelay: { enabled: false, servers: [] } };
      dev.ports.push(p);
    }
    // 用引擎的接口视图：ip address、description、ospf 等命令都能直接用
    var cli = dev.cli, snap = { view: 'system-view' };
    cli.stack = [snap]; cli.view = 'interface-view'; cli.ifaceId = p.id; cli.ifaceIds = null;
    return ok([]);
  });
  cmd(SYS, /^undo interface (loopback|lo) ?(\d+)$/i, function (dev, m) {
    var p = findPort(dev, 'LoopBack' + m[2]); if (!p) return err('text', 'The interface does not exist.');
    dev.ports.splice(dev.ports.indexOf(p), 1); delete X(dev).ifc[p.name]; return ok([]);
  });
  cmd(SYS, /^interface (tunnel) ?(\d+\/\d+\/\d+|\d+)$/i, function (dev, m) {
    var name = 'Tunnel' + m[2]; var x = X(dev); x.ifhead = x.ifhead || {}; x.ifhead[name] = ['#']; ifList(dev, name);
    return enterX(dev, 'tunnel', name, { name: name });
  });
  cmd(SYS, /^interface (dialer) ?(\d+)$/i, function (dev, m) {
    var name = 'Dialer' + m[2]; var x = X(dev); x.ifhead = x.ifhead || {}; x.ifhead[name] = ['#']; ifList(dev, name);
    return enterX(dev, 'dialer', name, { name: name });
  });
  storeIf(/^(tunnel-protocol (gre|ipsec|none)|source (\S+)|destination (\S+)|ip address unnumbered interface \S+|link-protocol ppp|ppp (chap|pap) .+|dialer (user|bundle) .+|dialer-group \d+|tcp adjust-mss \d+|keepalive( .+)?)$/i,
    function (m, l) { return l.split(' ').slice(0, 2).join(' '); }, ['tunnel', 'dialer']);
  cmd(['tunnel', 'dialer'], /^ip address (\S+) (\S+)$/i, function (dev, m) {
    if (!isIp(m[1])) return err('wrong'); var len = maskLen(m[2]); if (len == null) return err('wrong');
    putIf(dev, curIfName(dev), 'ip address', 'ip address ' + m[1] + ' ' + lenMask(len)); return ok([]);
  });
  cmd(['tunnel', 'dialer'], /^(description .+|shutdown|undo shutdown|mtu \d+)$/i, function (dev, m, l) { putIf(dev, curIfName(dev), l.split(' ')[0], l); return ok([]); });

  /* ---------- 接口：链路层参数（只记配置） ---------- */
  storeIf(/^speed (10|100|1000|10000|auto)$/i, function () { return 'speed'; }, IFV);
  storeIf(/^duplex (full|half|auto)$/i, function () { return 'duplex'; }, IFV);
  storeIf(/^undo negotiation auto$/i, function () { return 'negotiation'; }, IFV);
  storeIf(/^negotiation auto$/i, function () { return 'negotiation'; }, IFV);
  storeIf(/^jumboframe enable( \d+)?$/i, function () { return 'jumboframe'; }, IFV);
  storeIf(/^storm-control (broadcast|multicast|unicast) (min-rate \d+ max-rate \d+|cir \d+|.+)$/i, function (m) { return 'storm-control|' + m[1]; }, IFV);
  storeIf(/^dhcp snooping (trusted|enable)$/i, function (m) { return 'dhcp snooping ' + m[1]; }, IFV.concat(['vlanif']));
  storeIf(/^loopback-detect enable$/i, function () { return 'loopback-detect'; }, IFV);
  storeIf(/^qos lr (inbound|outbound) cir (\d+)( cbs \d+)?$/i, function (m) { return 'qos lr|' + m[1]; }, IFV.concat(['vlanif', 'subif']));
  storeIf(/^voice-vlan (\d+) enable( .+)?$/i, function () { return 'voice-vlan'; }, IFV);
  storeIf(/^lldp (enable|admin-status (tx|rx|txrx|disable))$/i, function () { return 'lldp'; }, IFV);
  storeIf(/^mtu (\d+)$/i, function () { return 'mtu'; }, ['if', 'vlanif', 'subif', 'trunk']);
  storeIf(/^arp-proxy enable$/i, function () { return 'arp-proxy'; }, ['if', 'vlanif', 'subif']);
  storeIf(/^pppoe-client dial-bundle-number (\d+)( .+)?$/i, function () { return 'pppoe-client'; }, ['if']);
  storeIf(/^port-isolate enable( group \d+)?$/i, function () { return 'port-isolate'; }, IFV);
  storeIf(/^port-security mac-address sticky$/i, function () { return 'port-security mac-address sticky'; }, IFV);
  storeIf(/^port-security protect-action (protect|restrict|shutdown)$/i, function () { return 'port-security protect-action'; }, IFV);

  /* ---------- 接口：STP ---------- */
  cmd(IFV, /^stp (disable|enable)$/i, function (dev, m) {
    curPorts(dev).forEach(function (p) { p.stpDisabled = /disable/i.test(m[1]); if (p.stpDisabled) putIf(dev, p.name, 'stp|state', 'stp disable'); else dropIf(dev, p.name, 'stp|state'); });
    try { NE.recomputeStp(); } catch (e) {}
    return ok([]);
  });
  cmd(IFV, /^stp (instance \d+ )?cost (\d+)$/i, function (dev, m) { curPorts(dev).forEach(function (p) { p.stpCost = +m[2]; putIf(dev, p.name, 'stp|cost|' + (m[1] || ''), 'stp ' + (m[1] || '') + 'cost ' + m[2]); }); return ok([]); });
  cmd(IFV, /^stp (instance \d+ )?port priority (\d+)$/i, function (dev, m) { curPorts(dev).forEach(function (p) { putIf(dev, p.name, 'stp|prio|' + (m[1] || ''), 'stp ' + (m[1] || '') + 'port priority ' + m[2]); }); return ok([]); });
  cmd(IFV, /^stp (root-protection|loop-protection)$/i, function (dev, m) { curPorts(dev).forEach(function (p) { putIf(dev, p.name, 'stp|' + m[1], 'stp ' + m[1]); }); return ok([]); });

  /* ---------- 接口：Trunk PVID / Hybrid ---------- */
  function vlanOk(dev, v) { return v >= 1 && v <= 4094; }
  cmd(IFV, /^port trunk pvid vlan (\d+)$/i, function (dev, m) {
    var v = +m[1]; if (!vlanOk(dev, v)) return err('wrong');
    var ps = curPorts(dev);
    if (ps.some(function (p) { return p.mode !== 'trunk'; })) return err('text', 'Please configure the port as a trunk port first.', '先 port link-type trunk。');
    ps.forEach(function (p) { p.vlan = v; putIf(dev, p.name, 'port trunk pvid', 'port trunk pvid vlan ' + v); });
    return ok([]);
  });
  function hyb(p) { return p.hyb || (p.hyb = { tagged: [], untagged: [] }); }
  function hybSync(p) {
    var h = hyb(p), all = h.tagged.concat(h.untagged);
    if (all.indexOf(p.vlan) < 0) all.push(p.vlan);
    p.allowedVlans = all.filter(function (v, i) { return all.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
  }
  function hybLines(dev, p) {
    var h = hyb(p), L = [];
    dropIf(dev, p.name, 'port hybrid');
    if (h.tagged.length) putIf(dev, p.name, 'port hybrid|tagged', 'port hybrid tagged vlan ' + vtext(h.tagged));
    if (h.untagged.length) putIf(dev, p.name, 'port hybrid|untagged', 'port hybrid untagged vlan ' + vtext(h.untagged));
    if (p.vlan !== 1) putIf(dev, p.name, 'port hybrid|pvid', 'port hybrid pvid vlan ' + p.vlan);
    return L;
  }
  function vtext(list) {
    var s = list.slice().sort(function (a, b) { return a - b; }), out = [], i = 0;
    while (i < s.length) { var j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; out.push(j > i + 1 ? s[i] + ' to ' + s[j] : (j === i + 1 ? s[i] + ' ' + s[j] : String(s[i]))); i = j + 1; }
    return out.join(' ');
  }
  cmd(IFV, /^(undo )?port hybrid (tagged|untagged) vlan (.+)$/i, function (dev, m) {
    var vs = parseVlans(m[3].split(' ')); if (!vs || !vs.length) return err('wrong');
    var ps = curPorts(dev);
    if (ps.some(function (p) { return p.mode !== 'hybrid'; })) return err('text', 'Please configure the port as a hybrid port first.', '先 port link-type hybrid。');
    ps.forEach(function (p) {
      var h = hyb(p), mine = m[2].toLowerCase() === 'tagged' ? h.tagged : h.untagged, other = mine === h.tagged ? h.untagged : h.tagged;
      vs.forEach(function (v) {
        var a = mine.indexOf(v), b = other.indexOf(v);
        if (m[1]) { if (a >= 0) mine.splice(a, 1); }
        else { if (a < 0) mine.push(v); if (b >= 0) other.splice(b, 1); }
      });
      hybSync(p); hybLines(dev, p);
    });
    return ok([]);
  });
  cmd(IFV, /^port hybrid pvid vlan (\d+)$/i, function (dev, m) {
    var v = +m[1]; if (!vlanOk(dev, v)) return err('wrong');
    var ps = curPorts(dev);
    if (ps.some(function (p) { return p.mode !== 'hybrid'; })) return err('text', 'Please configure the port as a hybrid port first.', '先 port link-type hybrid。');
    ps.forEach(function (p) { p.vlan = v; hybSync(p); hybLines(dev, p); });
    return ok([]);
  });
  // 改回别的模式时清掉 Hybrid 记录
  cmd(['if', 'pg'], /^port link-type (access|trunk|hybrid|dot1q-tunnel)$/i, function (dev, m, line) {
    var r = NE.__vrpPlusInner(dev, line);
    curPorts(dev).forEach(function (p) { if (p.mode !== 'hybrid') { delete p.hyb; dropIf(dev, p.name, 'port hybrid'); } else hybSync(p); if (p.mode !== 'trunk') dropIf(dev, p.name, 'port trunk pvid'); });
    return r;
  });

  /* ---------- VLAN 视图 ---------- */
  cmd(['vlan'], /^port (.+?)( to (\S+))?$/i, function (dev, m) {
    var ps = portRange(dev, m[1], m[3]); if (!ps) return err('wrong');
    var v = dev.cli.vlanId, bad = ps.filter(function (p) { return p.mode !== 'access'; });
    if (bad.length) return err('text', 'The port ' + bad[0].name + ' is not an access port.', 'VLAN 视图里 port 只能加 access 口。');
    ps.forEach(function (p) { p.vlan = v; });
    return ok([]);
  });
  cmd(['vlan'], /^mux-vlan$/i, function (dev) { putSec(dev, 'vlan ' + dev.cli.vlanId, 'mux-vlan', ' mux-vlan'); return ok([]); });

  /* ---------- 系统：VLAN 内过滤 ---------- */
  cmd(SYS, /^traffic-filter vlan (\d+) (inbound|outbound) acl (\d+)$/i, function (dev, m) {
    var acl = (dev.acl || []).filter(function (a) { return String(a.id) === m[3]; })[0];
    if (!acl) return err('text', 'ACL ' + m[3] + ' does not exist.', '先 acl ' + m[3] + ' 建好规则。');
    var vi = (dev.vlanifs || []).filter(function (v) { return v.vlanId === +m[1]; })[0];
    // 模拟器里按 VLAN 内所有接入口绑定（效果等同真机对该 VLAN 的过滤）
    var ports = dev.ports.filter(function (p) { return p.mode === 'access' && p.vlan === +m[1]; });
    ports.forEach(function (p) {
      if (!dev.aclBindings.some(function (b) { return b.portId === p.id && b.direction === m[2].toLowerCase() && String(b.aclId) === m[3]; }))
        dev.aclBindings.push({ portId: p.id, direction: m[2].toLowerCase(), aclId: +m[3], viaVlan: +m[1] });
    });
    putG(dev, 'traffic-filter vlan|' + m[1] + '|' + m[2], 'traffic-filter vlan ' + m[1] + ' ' + m[2].toLowerCase() + ' acl ' + m[3]);
    return ok(vi || ports.length ? [] : ['// 提示：VLAN ' + m[1] + ' 里还没有接入口，规则会在端口加入后由你重新下发。']);
  });

  /* ---------- 系统：静态 MAC / ARP ---------- */
  function macOk(s) { return /^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/i.test(s); }
  cmd(SYS, /^mac-address static (\S+) (\S+) vlan (\d+)$/i, function (dev, m) {
    if (!macOk(m[1])) return err('wrong'); var p = findPort(dev, m[2]); if (!p) return err('wrong');
    dev.staticMac = dev.staticMac || [];
    dev.staticMac.push({ mac: m[1].toLowerCase(), portId: p.id, port: p.name, vlan: +m[3] });
    putG(dev, 'mac-address static|' + m[1].toLowerCase(), 'mac-address static ' + m[1].toLowerCase() + ' ' + p.name + ' vlan ' + m[3]);
    return ok([]);
  });
  cmd(SYS, /^arp static (\S+) (\S+)( vid \d+ interface \S+)?$/i, function (dev, m) {
    if (!isIp(m[1]) || !macOk(m[2])) return err('wrong');
    X(dev).arpStatic = (X(dev).arpStatic || []).filter(function (a) { return a.ip !== m[1]; }).concat([{ ip: m[1], mac: m[2].toLowerCase() }]);
    putG(dev, 'arp static|' + m[1], 'arp static ' + m[1] + ' ' + m[2].toLowerCase() + (m[3] || ''));
    return ok([]);
  });
  undoG(/^undo arp static (\S+).*$/i, function (m) { return 'arp static|' + m[1]; });

  /* ---------- 系统：STP 全局 ---------- */
  cmd(SYS, /^stp (enable|disable)$/i, function (dev, m) {
    dev.stp = dev.stp || {}; dev.stp.disabled = /disable/i.test(m[1]);
    if (dev.stp.disabled) putG(dev, 'stp|state', 'stp disable'); else dropG(dev, 'stp|state');
    try { NE.recomputeStp(); } catch (e) {} return ok([]);
  });
  cmd(SYS, /^stp (instance (\d+) )?root (primary|secondary)$/i, function (dev, m) {
    dev.stp = dev.stp || {}; var pr = /primary/i.test(m[3]) ? 0 : 4096;
    if (!m[2] || m[2] === '0') dev.stp.priority = pr;
    putG(dev, 'stp|root|' + (m[2] || '0'), 'stp ' + (m[1] || '') + 'root ' + m[3].toLowerCase());
    try { NE.recomputeStp(); } catch (e) {} return ok([]);
  });
  cmd(SYS, /^stp instance (\d+) priority (\d+)$/i, function (dev, m) {
    if (+m[2] % 4096) return err('wrong'); if (m[1] === '0') { dev.stp.priority = +m[2]; try { NE.recomputeStp(); } catch (e) {} }
    putG(dev, 'stp|prio|' + m[1], 'stp instance ' + m[1] + ' priority ' + m[2]); return ok([]);
  });
  cmd(SYS, /^stp edged-port default$/i, function (dev) { dev.ports.forEach(function (p) { if (p.mode !== 'routed') p.stpEdged = true; }); putG(dev, 'stp edged-port default', 'stp edged-port default'); return ok([]); });
  cmd(SYS, /^stp bpdu-protection$/i, function (dev) { dev.stp.bpduProtection = true; putG(dev, 'stp bpdu-protection', 'stp bpdu-protection'); return ok([]); });
  cmd(SYS, /^stp (pathcost-standard (dot1d-1998|dot1t|legacy)|timer (?!forward-delay ).+|bridge-diameter \d+|tc-protection.*)$/i, function (dev, m, l) { putG(dev, 'stp|' + l.split(' ')[1], l); return ok([]); });
  cmd(SYS, /^stp region-configuration$/i, function (dev) { blk(dev, 'mstp', 'stp region-configuration', 10); return enterX(dev, 'mstp', 'mst-region'); });
  cmd(['mstp'], /^region-name (\S+)$/i, function (dev, m) { put(blk(dev, 'mstp').sub, 'region-name', 'region-name ' + m[1]); return ok([]); });
  cmd(['mstp'], /^revision-level (\d+)$/i, function (dev, m) { put(blk(dev, 'mstp').sub, 'revision-level', 'revision-level ' + m[1]); return ok([]); });
  cmd(['mstp'], /^instance (\d+) vlan (.+)$/i, function (dev, m) { var vs = parseVlans(m[2].split(' ')); if (!vs) return err('wrong'); put(blk(dev, 'mstp').sub, 'instance|' + m[1], 'instance ' + m[1] + ' vlan ' + vtext(vs)); return ok([]); });
  cmd(['mstp'], /^active region-configuration$/i, function (dev) { put(blk(dev, 'mstp').sub, 'active', 'active region-configuration'); return ok(['Info: This operation may take a few seconds. Please wait for a moment...done.']); });
  cmd(['mstp'], /^check region-configuration$/i, function (dev) { return ok(['Admin configuration'].concat(blk(dev, 'mstp').sub.map(function (e) { return '   ' + e.t; }))); });

  /* ---------- 系统：ACL 命名 ---------- */
  cmd(SYS, /^acl name (\S+)( (basic|advance|\d+))?$/i, function (dev, m) {
    var x = X(dev); x.aclNames = x.aclNames || {};
    var num = x.aclNames[m[1]];
    if (!num) {
      var base = /basic/i.test(m[3] || '') || (/^\d+$/.test(m[3] || '') && +m[3] < 3000) ? 2999 : 3999;
      if (/^\d+$/.test(m[3] || '')) base = +m[3];
      var used = (dev.acl || []).map(function (a) { return +a.id; });
      num = base; while (used.indexOf(num) >= 0) num--;
      x.aclNames[m[1]] = num;
    }
    var r = NE.__vrpPlusInner(dev, 'acl number ' + num);
    if (!(r.lines || []).some(function (l) { return /^Error/.test(l); })) {
      putSec(dev, 'acl number ' + num, 'name', ' description name:' + m[1]);
      dev.cli.xlabel = null;
      (r.lines = r.lines || []).push('// 模拟器里命名 ACL 用编号 ' + num + ' 存放，规则写法完全一样。');
    }
    return r;
  });

  /* ---------- 防火墙 ---------- */
  cmd(SYS, /^firewall zone name (\S+)( id \d+)?$/i, function (dev, m) {
    if (dev.type !== 'firewall') return err('unrec');
    var z = m[1].toLowerCase(); dev.zones = dev.zones || {}; if (!dev.zones[z]) dev.zones[z] = [];
    X(dev).zprio = X(dev).zprio || {}; if (X(dev).zprio[z] == null) X(dev).zprio[z] = 50;
    putG(dev, 'zone-name|' + z, 'firewall zone name ' + z);
    return NE.__vrpPlusInner(dev, 'firewall zone ' + z);
  });
  cmd(['zone'], /^set priority (\d+)$/i, function (dev, m) {
    var z = dev.cli.zoneName; if (/^(local|trust|untrust|dmz)$/.test(z)) return err('text', 'The priority of the default zone cannot be modified.', '系统自带的四个区域优先级固定（local 100、trust 85、dmz 50、untrust 5），自建区域才能设。');
    X(dev).zprio = X(dev).zprio || {}; X(dev).zprio[z] = +m[1];
    putSec(dev, 'firewall zone ' + z, 'set priority', ' set priority ' + m[1]); return ok([]);
  });
  cmd(['rule'], /^application app (\S+)$/i, function (dev, m) { putSec(dev, ' rule name ' + dev.cli.ruleName, 'app|' + m[1], '  application app ' + m[1]); return ok([]); });

  /* NAT 策略（防火墙）：source-nat easy-ip / address-group —— 映射到出接口的 nat outbound */
  cmd(SYS, /^nat-policy$/i, function (dev) { if (dev.type !== 'firewall') return err('unrec'); blk(dev, 'natpol', 'nat-policy', 40); return enterX(dev, 'natpol', 'policy-nat'); });
  cmd(['natpol'], /^rule name (\S+)$/i, function (dev, m) {
    var b = blk(dev, 'natpol'); b.rules = b.rules || {};
    if (!b.rules[m[1]]) { b.rules[m[1]] = { name: m[1] }; b.sub.push({ k: 'rule|' + m[1], t: ' rule name ' + m[1] }); }
    return enterX(dev, 'natrule', 'policy-nat-rule-' + m[1], { rule: m[1] });
  });
  function natRule(dev) { return blk(dev, 'natpol').rules[dev.cli.xctx.rule]; }
  function natRuleLines(dev) {
    var b = blk(dev, 'natpol'), out = [];
    Object.keys(b.rules || {}).forEach(function (n) {
      var r = b.rules[n]; out.push({ k: 'rule|' + n, t: ' rule name ' + n });
      ['srcZone', 'dstZone', 'srcAddr', 'dstAddr', 'action'].forEach(function (f) { if (r[f]) out.push({ k: f + '|' + n, t: '  ' + r[f + 'Text'] }); });
    });
    b.sub = out;
  }
  cmd(['natrule'], /^source-zone (\S+)$/i, function (dev, m) { var r = natRule(dev); r.srcZone = m[1].toLowerCase(); r.srcZoneText = 'source-zone ' + r.srcZone; natRuleLines(dev); applyNatPolicy(dev); return ok([]); });
  cmd(['natrule'], /^destination-zone (\S+)$/i, function (dev, m) { var r = natRule(dev); r.dstZone = m[1].toLowerCase(); r.dstZoneText = 'destination-zone ' + r.dstZone; natRuleLines(dev); applyNatPolicy(dev); return ok([]); });
  cmd(['natrule'], /^source-address (\S+) (mask )?(\S+)$/i, function (dev, m) { var r = natRule(dev); r.srcAddr = m[1] + '/' + maskLen(m[3]); r.srcAddrText = 'source-address ' + m[1] + ' ' + (m[2] ? 'mask ' : '') + m[3]; natRuleLines(dev); applyNatPolicy(dev); return ok([]); });
  cmd(['natrule'], /^destination-address (\S+) (mask )?(\S+)$/i, function (dev, m) { var r = natRule(dev); r.dstAddr = m[1] + '/' + maskLen(m[3]); r.dstAddrText = 'destination-address ' + m[1] + ' ' + (m[2] ? 'mask ' : '') + m[3]; natRuleLines(dev); return ok([]); });
  cmd(['natrule'], /^action (source-nat easy-ip|source-nat address-group (\S+)|no-nat)$/i, function (dev, m) {
    var r = natRule(dev); r.action = m[1].toLowerCase(); r.group = m[2] || null; r.actionText = 'action ' + r.action; natRuleLines(dev); applyNatPolicy(dev); return ok([]);
  });
  /** 把 NAT 策略落到出接口：源区域内网段 → 目的区域接口做 easy-ip（等同 nat outbound） */
  function applyNatPolicy(dev) {
    var b = blk(dev, 'natpol');
    Object.keys(b.rules || {}).forEach(function (n) {
      var r = b.rules[n]; if (!r.action || r.action === 'no-nat' || !r.dstZone) return;
      var outIfs = ((dev.zones || {})[r.dstZone] || []).map(function (nm) { return findPort(dev, nm); }).filter(Boolean);
      outIfs.forEach(function (p) {
        var aclId = r.aclId;
        if (!aclId) {
          var used = (dev.acl || []).map(function (a) { return +a.id; }); aclId = 2999; while (used.indexOf(aclId) >= 0) aclId--;
          r.aclId = aclId;
        }
        var src = r.srcAddr ? r.srcAddr.split('/') : ['0.0.0.0', '0'];
        var acl = (dev.acl || []).filter(function (a) { return +a.id === aclId; })[0];
        if (!acl) { acl = { id: aclId, rules: [], auto: true }; dev.acl.push(acl); }
        acl.rules = [{ id: 5, action: 'permit', proto: 'ip', src: src[0], srcWc: NE.intToIp((~(src[1] === '0' ? 0 : (0xffffffff << (32 - +src[1])) >>> 0)) >>> 0), dst: null, dstWc: null }];
        p.nat = { aclId: aclId, addrGroup: r.group && /^\d+$/.test(r.group) ? +r.group : null, fromPolicy: n };
      });
    });
  }

  /* ---------- AAA ---------- */
  function aaaTree(dev) { var x = X(dev); return x.aaa || (x.aaa = { schemes: [], domains: [] }); }
  function aaaSync(dev) {
    var t = aaaTree(dev), x = X(dev); x.sec = x.sec || {}; var L = [];
    t.schemes.forEach(function (s) { L.push({ k: 's|' + s.kind + '|' + s.name, t: ' ' + s.kind + '-scheme ' + s.name }); s.lines.forEach(function (l, i) { L.push({ k: 's|' + s.kind + '|' + s.name + '|' + i, t: '  ' + l }); }); });
    t.domains.forEach(function (d) { L.push({ k: 'd|' + d.name, t: ' domain ' + d.name }); d.lines.forEach(function (l, i) { L.push({ k: 'd|' + d.name + '|' + i, t: '  ' + l }); }); });
    var keep = (x.sec.aaa || []).filter(function (e) { return !/^[sd]\|/.test(e.k); });
    x.sec.aaa = L.concat(keep);
  }
  function aaaItem(list, name, extra) { var it = list.filter(function (s) { return s.name === name && (!extra || s.kind === extra); })[0]; if (!it) { it = { name: name, kind: extra, lines: [] }; list.push(it); } return it; }
  cmd(['aaa'], /^(authentication|authorization|accounting)-scheme (\S+)$/i, function (dev, m) {
    var s2 = aaaItem(aaaTree(dev).schemes, m[2], m[1].toLowerCase()); aaaSync(dev);
    return enterX(dev, 'authscheme', 'aaa-' + (m[1].toLowerCase() === 'authentication' ? 'authen' : m[1].toLowerCase() === 'authorization' ? 'author' : 'accounting') + '-' + m[2], { name: m[2], kind: m[1].toLowerCase() });
  });
  cmd(['authscheme'], /^(authentication-mode|authorization-mode|accounting-mode) (.+)$/i, function (dev, m, l) {
    var s2 = aaaItem(aaaTree(dev).schemes, dev.cli.xctx.name, dev.cli.xctx.kind);
    s2.lines = s2.lines.filter(function (x) { return x.split(' ')[0] !== m[1].toLowerCase(); }).concat([l]); aaaSync(dev); return ok([]);
  });
  cmd(['aaa'], /^domain (\S+)$/i, function (dev, m) { aaaItem(aaaTree(dev).domains, m[1]); aaaSync(dev); return enterX(dev, 'domain', 'aaa-domain-' + m[1], { name: m[1] }); });
  cmd(['domain'], /^(authentication|authorization|accounting)-scheme (\S+)$/i, function (dev, m, l) {
    var d = aaaItem(aaaTree(dev).domains, dev.cli.xctx.name);
    if (!aaaTree(dev).schemes.some(function (s) { return s.name === m[2] && s.kind === m[1].toLowerCase(); }) && m[2] !== 'default') return err('text', 'The ' + m[1].toLowerCase() + ' scheme does not exist.');
    d.lines = d.lines.filter(function (x) { return x.split(' ')[0] !== m[1].toLowerCase() + '-scheme'; }).concat([l]); aaaSync(dev); return ok([]);
  });
  cmd(['aaa'], /^local-user (\S+) (state (active|block)|access-limit \d+|idle-cut)$/i, function (dev, m, l) { putSec(dev, 'aaa', 'lu|' + m[1] + '|' + m[2].split(' ')[0], ' local-user ' + m[1] + ' ' + m[2]); return ok([]); });

  /* ---------- VTY ---------- */
  cmd(['vty'], /^acl (\d+) (inbound|outbound)$/i, function (dev, m) {
    if (!(dev.acl || []).some(function (a) { return String(a.id) === m[1]; })) return err('text', 'ACL ' + m[1] + ' does not exist.');
    dev.vty.acl = { id: +m[1], dir: m[2].toLowerCase() }; putSec(dev, 'user-interface vty 0 4', 'acl', ' acl ' + m[1] + ' ' + m[2].toLowerCase()); return ok([]);
  });
  cmd(['vty'], /^(history-command max-size \d+|screen-length \d+|shell|undo shell)$/i, function (dev, m, l) { putSec(dev, 'user-interface vty 0 4', l.split(' ')[0], ' ' + l); return ok([]); });

  /* ---------- IPsec / IKE ---------- */
  cmd(['ipsecprop'], /^transform (esp|ah|ah-esp)$/i, function (dev, m) { putSec(dev, 'ipsec proposal ' + dev.cli.ipsecName, 'transform', ' transform ' + m[1].toLowerCase()); return ok([]); });
  cmd(['ipsecprop'], /^encapsulation-mode (tunnel|transport)$/i, function (dev, m) { putSec(dev, 'ipsec proposal ' + dev.cli.ipsecName, 'encap', ' encapsulation-mode ' + m[1].toLowerCase()); return ok([]); });
  cmd(SYS, /^ike proposal (\d+)$/i, function (dev, m) { blk(dev, 'ikep-' + m[1], 'ike proposal ' + m[1], 20); return enterX(dev, 'ikeprop', 'ike-proposal-' + m[1], { id: m[1] }); });
  cmd(['ikeprop'], /^(encryption-algorithm|authentication-algorithm|authentication-method|dh|integrity-algorithm|sa duration) (.+)$/i, function (dev, m, l) { put(blk(dev, 'ikep-' + dev.cli.xctx.id).sub, m[1], l); return ok([]); });
  cmd(['ikepeer'], /^ike-proposal (\d+)$/i, function (dev, m) {
    if (!X(dev).blk['ikep-' + m[1]]) return err('text', 'The IKE proposal ' + m[1] + ' does not exist.', '先 ike proposal ' + m[1] + '。');
    putSec(dev, 'ike peer ' + dev.cli.ikePeerName, 'ike-proposal', ' ike-proposal ' + m[1]); return ok([]);
  });
  cmd(['ikepeer'], /^(version (1|2)|exchange-mode (main|aggressive)|local-address \S+|dpd .+)$/i, function (dev, m, l) { putSec(dev, 'ike peer ' + dev.cli.ikePeerName, l.split(' ')[0], ' ' + l); return ok([]); });

  /* ---------- 路由策略 / BFD ---------- */
  cmd(SYS, /^route-policy (\S+) (permit|deny) node (\d+)$/i, function (dev, m) {
    var key = 'rp-' + m[1] + '-' + m[3]; blk(dev, key, 'route-policy ' + m[1] + ' ' + m[2].toLowerCase() + ' node ' + m[3], 30);
    return enterX(dev, 'rp', 'route-policy', { key: key });
  });
  cmd(['rp'], /^(if-match|apply) .+$/i, function (dev, m, l) { put(blk(dev, dev.cli.xctx.key).sub, l, l); return ok([]); });
  cmd(SYS, /^bfd$/i, function (dev) { blk(dev, 'bfd', 'bfd', 5); return enterX(dev, 'bfd', 'bfd'); });
  cmd(SYS, /^bfd (\S+) bind peer-ip (\S+)( .+)?$/i, function (dev, m, l) {
    if (!X(dev).blk.bfd) return err('text', 'Please enable BFD in system view first.', '先 bfd 进入并退出一次，开启全局 BFD。');
    blk(dev, 'bfd-' + m[1], l, 6); return enterX(dev, 'bfds', 'bfd-session-' + m[1], { key: 'bfd-' + m[1] });
  });
  cmd(['bfds'], /^(discriminator (local|remote) \d+|min-(tx|rx)-interval \d+|commit)$/i, function (dev, m, l) { put(blk(dev, dev.cli.xctx.key).sub, l.split(' ').slice(0, 2).join(' '), l); return ok([]); });

  /* ---------- 系统：其它全局命令 ---------- */
  storeG(/^(set save-configuration( interval \d+)?|undo info-center enable|dns resolve|dns server \S+|dns domain \S+|ip host \S+ \S+)$/i, function (m, l) { return l.split(' ').slice(0, 2).join(' ') + (/^ip host/i.test(l) ? '|' + l.split(' ')[2] : ''); });
  // R15：stp timer forward-delay（华为 / H3C 单位为厘秒，400–3000，100 的倍数，缺省 1500；VRP / Comware 命令参考）
  cmd(SYS, /^stp timer forward-delay (\d+)$/i, function (dev, m, l) { var v = +m[1]; if (v < 400 || v > 3000 || v % 100) return err('wrong'); dev.stp = dev.stp || {}; dev.stp.fd = v / 100; putG(dev, 'stp timer forward-delay', l); return ok([]); });
  cmd(SYS, /^user-interface maximum-vty (\d+)$/i, function (dev, m, l) { putG(dev, 'maximum-vty', l); return ok([]); });

  /* ---------- 时间段（ACL 的 time-range 引用） ---------- */
  var DAYS = /^(mon|tue|wed|thu|fri|sat|sun|daily|working-day|off-day|[0-6])$/i;
  cmd(SYS, /^time-range (\S+) (\d{1,2}:\d{2}) to (\d{1,2}:\d{2}) (.+)$/i, function (dev, m) {
    var days = m[4].split(' '); if (!days.every(function (d) { return DAYS.test(d); })) return err('wrong');
    var x = X(dev); x.timeRanges = x.timeRanges || {}; (x.timeRanges[m[1]] = x.timeRanges[m[1]] || []).push({ from: m[2], to: m[3], days: days });
    putG(dev, 'time-range|' + m[1] + '|' + m[2] + '|' + m[4], 'time-range ' + m[1] + ' ' + m[2] + ' to ' + m[3] + ' ' + days.join(' ').toLowerCase());
    return ok([]);
  });
  cmd(SYS, /^time-range (\S+) from (\d{1,2}:\d{2}) (\d{4}\/\d{1,2}\/\d{1,2})( to (\d{1,2}:\d{2}) (\d{4}\/\d{1,2}\/\d{1,2}))?$/i, function (dev, m) {
    var d1 = new Date(m[3].replace(/\//g, '-') + 'T' + (m[2].length === 4 ? '0' + m[2] : m[2]) + ':00');
    var d2 = m[4] ? new Date(m[6].replace(/\//g, '-') + 'T' + (m[5].length === 4 ? '0' + m[5] : m[5]) + ':00') : null;
    var x = X(dev); x.timeRanges = x.timeRanges || {}; (x.timeRanges[m[1]] = x.timeRanges[m[1]] || []).push({ absFrom: d1, absTo: d2 });
    putG(dev, 'time-range|' + m[1] + '|abs', 'time-range ' + m[1] + ' from ' + m[2] + ' ' + m[3] + (m[4] ? ' to ' + m[5] + ' ' + m[6] : ''));
    return ok([]);
  });
  cmd(SYS, /^undo time-range (\S+)$/i, function (dev, m) { var x = X(dev); if (x.timeRanges) delete x.timeRanges[m[1]]; drop(x.g, function (e) { return e.k.indexOf('time-range|' + m[1] + '|') === 0; }); return ok([]); });
  cmd('*', /^(display|dis) time-range (all|\S+)$/i, function (dev, m) {
    var x = X(dev), trs = x.timeRanges || {}, out = ['Current time is ' + ymd(now()) + ' ' + hms(now())];
    Object.keys(trs).filter(function (n) { return m[2].toLowerCase() === 'all' || n === m[2]; }).forEach(function (n) {
      var act = (function () { try { return trs[n].some(function () { return true; }) && NE.__trActive ? NE.__trActive(dev, n) : null; } catch (e) { return null; } })();
      out.push('', 'Time-range : ' + n + ' ( ' + (act === false ? 'Inactive' : 'Active') + ' )');
      trs[n].forEach(function (t) { out.push(t.from ? ' ' + t.from + ' to ' + t.to + ' ' + t.days.join(' ') : ' from ' + t.absFrom.toLocaleString() + (t.absTo ? ' to ' + t.absTo.toLocaleString() : '')); });
    });
    return ok(out);
  });

  /* ---------- 地址池：Option ---------- */
  cmd(['pool'], /^option (\d+) (sub-option \d+ )?(ascii|hex|ip-address|cipher) (.+)$/i, function (dev, m, l) {
    if (+m[1] < 1 || +m[1] > 254) return err('wrong');
    var pl = (dev.dhcp.pools || []).filter(function (p) { return p.name === dev.cli.poolName; })[0]; if (!pl) return err('unrec');
    pl.options = pl.options || {}; pl.options[m[1] + (m[2] ? '|' + m[2].trim() : '')] = m[4];
    putSec(dev, 'ip pool ' + pl.name, 'option|' + m[1] + '|' + (m[2] || ''), ' ' + l);
    return ok([]);
  });
  cmd(['pool'], /^(domain-name \S+|nbns-list .+)$/i, function (dev, m, l) {
    var pl = (dev.dhcp.pools || []).filter(function (p) { return p.name === dev.cli.poolName; })[0]; if (!pl) return err('unrec');
    putSec(dev, 'ip pool ' + pl.name, l.split(' ')[0], ' ' + l);
    return ok([]);
  });

  /* ---------- 维护 / 查看（用户视图和任意视图） ---------- */
  function clockLines(dev) {
    var d = now(), x = X(dev);
    var tz = (x.g.filter(function (e) { return e.k === 'clock timezone'; })[0] || {}).t;
    var z = tz ? tz.split(' ')[2] + ' ' + tz.split(' ')[3] + ' ' + tz.split(' ')[4] : 'UTC+08:00';
    return [ymd(d) + ' ' + hms(d) + (tz ? ' ' + tz.split(' ')[2] : '+08:00'), ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()], 'Time Zone(' + (tz ? tz.split(' ')[2] : 'DefaultZoneName') + ') : ' + z];
  }
  function deviceLines(dev) {
    var name = dev.model || dev.key;
    return [name + '\'s Device status:', 'Slot  Sub  Type                   Online    Power    Register     Status   Role', '-------------------------------------------------------------------------------',
      '0     -    ' + (name + '                       ').slice(0, 23) + 'Present   PowerOn  Registered   Normal   Master',
      '      0    ' + ((dev.type === 'router' ? 'Main Board' : 'Board') + '                 ').slice(0, 23) + 'Present   PowerOn  Registered   Normal   NA',
      '      PWR1 POWER                  Present   PowerOn  Registered   Normal   NA', '      FAN1 FAN                    Present   PowerOn  Registered   Normal   NA'];
  }
  function upSecs() { return Math.floor((Date.now() - (root.__bootAt || (root.__bootAt = Date.now() - 3600 * 1000 * 26))) / 1000); }
  function lldpLines(dev) {
    var on = X(dev).g.some(function (e) { return e.k === 'lldp enable'; });
    if (!on) return ['Info: Global LLDP is not enabled.', '// 提示：先在系统视图 lldp enable（对端也要开）。'];
    var rows = [];
    dev.ports.forEach(function (p) {
      var pr = NE.Net.peerOf(dev, p); if (!pr || !pr.device || pr.device.type === 'pc' || pr.device.type === 'server') return;
      var pd = pr.device;
      var peerOn = pd.vendor === 'Cisco' || (pd.xcfg && (pd.xcfg.g || []).some(function (e) { return e.k === 'lldp enable'; }));
      if (!peerOn) return;
      rows.push((short(p.name) + '                    ').slice(0, 19) + (pd.hostname + '                         ').slice(0, 26) + (short(pr.port.name) + '                    ').slice(0, 20) + '120');
    });
    return ['Local Intf         Neighbor Dev              Neighbor Intf       Exptime(s)'].concat(rows.length ? rows : []).concat(['', 'Total Neighbors: ' + rows.length]);
  }
  function short(n) { return String(n).replace(/^GigabitEthernet/, 'GE').replace(/^Ethernet/, 'Eth').replace(/^Ten-GigabitEthernet/, 'XGE'); }
  var ANYV = '*';
  cmd(ANYV, /^(display|dis) device$/i, function (dev) { return ok(deviceLines(dev)); });
  cmd(ANYV, /^(display|dis) clock$/i, function (dev) { return ok(clockLines(dev)); });
  cmd(ANYV, /^(display|dis) users( all)?$/i, function (dev) {
    var d = now(); return ok(['  User-Intf    Delay    Type   Network Address     AuthenStatus    AuthorcmdFlag', '+ 0    CON 0   00:00:00                                pass', '', '  Username : Unspecified']);
  });
  cmd(ANYV, /^(display|dis) history-command$/i, function (dev) { var h = (dev.cli.hist || X(dev).hist || []).slice(-10); return ok(h.map(function (l) { return '  ' + l; })); });
  cmd(ANYV, /^(display|dis) cpu-usage( .+)?$/i, function (dev) {
    var u = 6 + (dev.hostname.length % 7);
    return ok(['CPU Usage Stat. Cycle: 60 (Second)', 'CPU Usage            : ' + u + '% Max: ' + (u + 11) + '%', 'CPU Usage Stat. Time : ' + ymd(now()) + '  ' + hms(now()), 'CPU utilization for five seconds: ' + u + '%: one minute: ' + u + '%: five minutes: ' + (u - 1) + '%', 'Max CPU Usage Stat. Time : ' + ymd(now()) + ' 08:00:01.', '', 'TaskName        CPU  Runtime(CPU Tick High/Tick Low)  Task Explanation', 'VIDL           ' + (100 - u) + '%         0/  1a8b4f0       DOPRA IDLE', 'OS              2%         0/   1e8480       Operation System', 'FTS             1%         0/    f4240       FTS', 'SOCK            1%         0/    f4240       SOCKSocket Transfer']);
  });
  cmd(ANYV, /^(display|dis) memory-usage( .+)?$/i, function (dev) {
    var tot = dev.type === 'router' ? 1048576 : 524288, used = Math.round(tot * (0.31 + (dev.hostname.length % 5) / 100));
    return ok(['Memory utilization statistics at ' + ymd(now()) + ' ' + hms(now()) + '+08:00', 'System Total Memory Is: ' + tot * 1024 + ' bytes', 'Total Memory Used Is: ' + used * 1024 + ' bytes', 'Memory Using Percentage Is: ' + Math.round(used * 100 / tot) + '%']);
  });
  cmd(ANYV, /^(display|dis) logbuffer( .+)?$/i, function (dev) {
    var lines = ['Logging buffer configuration and contents : enabled', 'Allowed max buffer size : 1024', 'Actual buffer size : 512', 'Channel number : 4 , Channel name : logbuffer', 'Dropped messages : 0', 'Overwritten messages : 0', 'Current messages : ' + (dev.ports.filter(function (p) { return p.cableId; }).length + 1), ''];
    dev.ports.forEach(function (p) { if (p.cableId && !p.virtual) lines.push(ymd(now()) + ' 08:00:0' + (lines.length % 10) + '+08:00 ' + dev.hostname + ' %%01IFNET/4/LINK_STATE(l)[0]:The line protocol IP on the interface ' + p.name + ' has entered the UP state.'); });
    lines.push(ymd(now()) + ' 08:00:00+08:00 ' + dev.hostname + ' %%01SHELL/5/CMDRECORD(s)[0]:System started.');
    return ok(lines);
  });
  cmd(ANYV, /^(display|dis) lldp neighbor brief$/i, function (dev) { return ok(lldpLines(dev)); });
  cmd(ANYV, /^(display|dis) lldp neighbor( interface \S+)?$/i, function (dev) { return ok(lldpLines(dev)); });
  cmd(ANYV, /^(display|dis) nat address-group( \d+)?$/i, function (dev, m) {
    var gs = (dev.natAddrGroups || []).filter(function (g) { return !m[2] || String(g.id) === m[2].trim(); });
    if (!gs.length) return ok(['// 没有 NAT 地址池（系统视图 nat address-group 1 起始IP 结束IP）']);
    var out = [' NAT Address-Group Information:', ' --------------------------------------', ' Index   Start-address      End-address', ' --------------------------------------'];
    gs.forEach(function (g) { (g.sections || []).forEach(function (s) { out.push(' ' + (g.id + '       ').slice(0, 8) + (s.start + '                   ').slice(0, 19) + s.end); }); });
    out.push(' --------------------------------------', '  Total : ' + gs.length);
    return ok(out);
  });
  cmd(ANYV, /^(display|dis) dhcp server statistics$/i, function (dev) {
    var leases = 0; (dev.dhcp && dev.dhcp.pools || []).forEach(function (p) { leases += (p.leases || p.used || []).length || 0; });
    return ok(['DHCP Server Statistics:', ' Client Request          : ' + leases * 2, '   Dhcp Discover         : ' + leases, '   Dhcp Request          : ' + leases, '   Dhcp Decline          : 0', '   Dhcp Release          : 0', '   Dhcp Inform           : 0', ' Server Reply            : ' + leases * 2, '   Dhcp Offer            : ' + leases, '   Dhcp Ack              : ' + leases, '   Dhcp Nak              : 0', ' Bad Messages            : 0']);
  });
  cmd(ANYV, /^(display|dis) zone( \S+)?$/i, function (dev, m) {
    if (dev.type !== 'firewall') return err('unrec');
    var zs = dev.zones || {}, pr = Object.assign({ local: 100, trust: 85, dmz: 50, untrust: 5 }, X(dev).zprio || {}), out = [];
    Object.keys(zs).filter(function (z) { return !m[2] || z === m[2].trim().toLowerCase(); }).forEach(function (z) {
      out.push(z, ' priority is ' + pr[z], ' interface of the zone is (' + zs[z].length + '):');
      zs[z].forEach(function (i) { out.push('    ' + i); });
      out.push('#');
    });
    return ok(out);
  });
  cmd(ANYV, /^(display|dis) firewall session aging-time$/i, function (dev) { return ok(['  tcp      : 1200(s)', '  udp      : 120(s)', '  icmp     : 20(s)']); });
  cmd(ANYV, /^(display|dis) (snmp-agent sys-info|ntp-service status|info-center|stp region-configuration|bfd session all|ike proposal|route-policy|ip ip-prefix)( .*)?$/i, function (dev, m) {
    var key = m[2].toLowerCase(), x = X(dev);
    if (key === 'snmp-agent sys-info') return ok(['   The contact person for this managed node:', '           R&D Beijing, Huawei Technologies co.,Ltd.', '', '   The physical location of this node:', '           Beijing China', '', '   SNMP version running in the system:', '           ' + ((x.g.filter(function (e) { return e.k === 'snmp-agent sys-info version'; })[0] || { t: 'SNMPv3' }).t.split(' ').pop())]);
    if (key === 'ntp-service status') { var s = x.g.filter(function (e) { return /^ntp-service unicast-server/.test(e.k); })[0]; return ok([' clock status: ' + (s ? 'unsynchronized' : 'unsynchronized'), ' clock stratum: 16', ' reference clock ID: none', s ? ' // 已配置 NTP 服务器 ' + s.t.split(' ')[2] + '，模拟器不做真实时间同步' : ' // 还没配置 NTP 服务器']); }
    if (key === 'info-center') return ok(['Information Center:enabled', 'Log host:'].concat(x.g.filter(function (e) { return /^info-center loghost/.test(e.k); }).map(function (e) { return '        ' + e.t.split(' ')[2] + ', channel number 2, channel name loghost, language english , host facility local7'; })));
    if (key === 'stp region-configuration') { var b = x.blk.mstp; return ok([' Oper configuration', '   Format selector    :0', '   Region name        :' + ((b && (b.sub.filter(function (e) { return e.k === 'region-name'; })[0] || {}).t || 'region-name ' + (dev.ports[0] || {}).mac || '').split(' ').pop() || dev.hostname), '   Revision level     :' + ((b && (b.sub.filter(function (e) { return e.k === 'revision-level'; })[0] || {}).t) || 'revision-level 0').split(' ').pop(), '', '   Instance   VLANs Mapped'].concat((b ? b.sub.filter(function (e) { return /^instance/.test(e.k); }) : []).map(function (e) { var p = e.t.split(' '); return '      ' + p[1] + '         ' + p.slice(3).join(' '); }))); }
    var hits = Object.keys(x.blk).filter(function (k) { return k.indexOf(key.split(' ')[0].replace('ip', 'ip').slice(0, 3)) >= 0 || (key === 'route-policy' && /^rp-/.test(k)) || (key === 'ike proposal' && /^ikep-/.test(k)) || (key === 'bfd session all' && /^bfd-/.test(k)); });
    var out = []; hits.forEach(function (k) { out.push(x.blk[k].head); x.blk[k].sub.forEach(function (e) { out.push(' ' + e.t.trim()); }); });
    if (key === 'ip ip-prefix') out = x.g.filter(function (e) { return /^ip ip-prefix/i.test(e.t); }).map(function (e) { return e.t; });
    return ok(out.length ? out : ['// 还没有相关配置']);
  });
  /* R9 重启：比较当前配置与保存配置，有改动先问是否保存，再确认重启；重启后按已保存配置启动，未保存的改动丢失。
   * 华为原文（S 系列 reboot 示例）：Info: The system is now comparing the configuration, please wait. /
   *   Warning: All the configuration will be saved to the next startup configuration. Continue ? [y/n]: / System will reboot! Continue ? [y/n]:
   * H3C 原文（Comware 7 基础配置手册 reboot 示例）：Start to check configuration with next startup configuration file, please wait.........DONE! /
   *   Current configuration may be lost after the reboot, save current configuration? [Y/N]: / This command will reboot the device. Continue? [Y/N]: / Now rebooting, please wait... */
  function cfgDirty(dev) { var f = function (a) { return JSON.stringify(a.filter(function (l) { return l !== 'return'; })); }; return !dev.savedConfig || f(NE.runningConfig(dev)) !== f(dev.savedConfig); }
  function isCw(dev) { return dev.vendor === 'H3C'; }
  cmd(['user'], /^reboot( fast)?$/i, function (dev) {
    var cw = isCw(dev), dirty = cfgDirty(dev);
    dev.cli.pending = { kind: dirty ? 'x-reboot' : 'x-reboot2' };
    if (cw) return ok(['Start to check configuration with next startup configuration file, please wait.........DONE!', dirty ? 'Current configuration may be lost after the reboot, save current configuration? [Y/N]:' : 'This command will reboot the device. Continue? [Y/N]:']);
    return ok(['Info: The system is now comparing the configuration, please wait.', dirty ? 'Warning: All the configuration will be saved to the next startup configuration. Continue ? [y/n]:' : 'System will reboot! Continue ? [y/n]:']);
  });
  /* 按已保存配置重新启动：恢复出厂（保留连线、主机名、保存的配置），再把保存的配置重放一遍 */
  function rebootFromSaved(dev) {
    var saved = dev.savedConfig ? dev.savedConfig.slice() : null, keep = { savedConfig: dev.savedConfig, savedFile: dev.savedFile, lastSaved: dev.lastSaved, cfgFiles: dev.cfgFiles, nextStartup: dev.nextStartup, nextBackup: dev.nextBackup, bootFile: saved ? (dev.nextStartup || dev.savedFile || null) : null };
    var fresh = NE.createDevice(dev.key, dev.x, dev.y);
    Object.keys(fresh).forEach(function (k) { if (['id', 'x', 'y', 'ports', 'logs', 'hostname', 'cli', '_mac'].indexOf(k) < 0) dev[k] = fresh[k]; });
    // LoopBack / Tunnel 等逻辑口是运行中加在 ports 后面的，没连线，重启后去掉
    dev.ports = dev.ports.filter(function (p, i) { return i < fresh.ports.length || (p.cableId && !p.virtual); });
    Object.keys(dev).forEach(function (k) { if (!(k in fresh) && ['id', 'x', 'y', 'ports', 'logs', 'hostname', 'cli', '_mac', 'vendor', 'key', 'model', 'type'].indexOf(k) < 0 && !/^__/.test(k) && !(k in keep)) delete dev[k]; });
    dev.ports.forEach(function (p, i) { var f = fresh.ports[i]; if (!f) return; Object.keys(f).forEach(function (k) { if (['id', 'cableId', 'name'].indexOf(k) < 0) p[k] = f[k]; }); });
    Object.keys(keep).forEach(function (k) { dev[k] = keep[k]; });
    NE.resetCli && NE.resetCli(dev); dev.cli.pending = null;
    if (saved && NE.Import && NE.Import.applyConfigText) {
      var notes = root.NEX && root.NEX.notesOn; if (root.NEX) root.NEX.notesOn = false;
      try { NE.Import.applyConfigText(['#'].concat(saved.filter(function (l) { return l !== 'return'; }), ['return']).join('\n'), { target: dev }); } finally { if (root.NEX) root.NEX.notesOn = notes; }
      Object.keys(keep).forEach(function (k) { dev[k] = keep[k]; });
      NE.resetCli && NE.resetCli(dev); dev.cli.pending = null;
    }
    dev.bootAt = Date.now();
    try { root.NEX_VER && root.NEX_VER.reboot && root.NEX_VER.reboot(dev); } catch (e) {}
    ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach(function (f) { try { NE[f] && NE[f](); } catch (e) {} });
  }
  NE.rebootFromSaved = rebootFromSaved;
  cmd(['user'], /^dir( .+)?$/i, function (dev) {
    var d = now(), saved = dev.savedConfig ? (dev.savedFile || 'vrpcfg.zip') : null;
    var rows = ['Directory of flash:/', '', '  Idx  Attr     Size(Byte)  Date        Time(LMT)  FileName',
      '    0  -rw-     ' + ('    ' + 41820480).slice(-11) + '  ' + ymd(d) + '  08:00:00   ' + (dev.type === 'router' ? 'ar6100-v300r021.cc' : 's5700-v200r022.cc'),
      '    1  drw-               -  ' + ymd(d) + '  08:00:00   logfile',
      '    2  -rw-          ' + ('     ' + 2268).slice(-5) + '  ' + ymd(d) + '  08:00:00   private-data.txt'];
    // 配置文件：save 存过的每个文件都列出来（startup saved-configuration 可指定其中一个下次启动）
    var files = dev.cfgFiles && Object.keys(dev.cfgFiles).length ? Object.keys(dev.cfgFiles) : (saved ? [saved] : []);
    files.forEach(function (f, k) { var body = (dev.cfgFiles && dev.cfgFiles[f]) || dev.savedConfig || []; rows.push('    ' + (3 + k) + '  -rw-          ' + ('     ' + (body.join('\n').length)).slice(-5) + '  ' + ymd(d) + '  ' + hms(d) + '   ' + f); });
    rows.push('', '510,484 KB total available (469,028 KB free)');
    return ok(rows);
  });
  cmd(['user'], /^clock datetime (\d{1,2}:\d{2}(:\d{2})?) (\d{4}-\d{1,2}-\d{1,2})$/i, function (dev, m) { X(dev).clockSet = m[3] + ' ' + m[1]; return ok([]); });
  cmd(['user'], /^language-mode (chinese|english)$/i, function (dev, m) { X(dev).lang = m[1].toLowerCase(); return ok([m[1].toLowerCase() === 'chinese' ? 'Change language mode, confirm? [Y/N] y' : 'Change language mode, confirm? [Y/N] y', '提示：改变语言模式成功。']); });
  cmd(['user'], /^reset ip ospf( (\d+))? process$/i, function (dev) {
    if (!dev.ospf || !dev.ospf.enabled) return err('text', 'OSPF is not enabled.');
    dev.cli.pending = { kind: 'x-ospf-reset' };
    return ok(['Warning: The OSPF process will be reset. Continue? [Y/N]:']);
  });
  cmd(['user'], /^(debugging|undo debugging|terminal debugging|undo terminal debugging|terminal monitor|undo terminal monitor) ?(.*)$/i, function (dev, m) {
    var k = m[1].toLowerCase();
    if (k === 'debugging') { X(dev).debug = m[2]; return ok(['// 已打开调试：' + m[2] + '。模拟器不产生真实调试报文，ping / 路由变化的过程请看 tracert 与 display 结果。']); }
    if (k === 'undo debugging') { X(dev).debug = null; return ok(['Info: All possible debugging has been turned off.']); }
    if (/terminal monitor|terminal debugging/.test(k)) { X(dev).term = !/^undo/.test(k); return ok(['Info: Current terminal ' + (/monitor/.test(k) ? 'monitor' : 'debugging') + ' is ' + (/^undo/.test(k) ? 'off' : 'on') + '.']); }
    return ok([]);
  });
  cmd(['user'], /^stelnet (\S+)( .+)?$/i, function (dev, m) {
    var t = NE.Net.devices.filter(function (d) { return (d.ports || []).some(function (p) { return p.ip === m[1]; }) || (d.vlanifs || []).some(function (v) { return v.ip === m[1]; }); })[0];
    if (t && !(t.sshServer || (t.xcfg && (t.xcfg.g || []).some(function (e) { return e.k === 'stelnet server enable'; })))) return err('text', 'Failed to connect to the remote host.', '对端没开 SSH：stelnet server enable，并给用户开 ssh 服务类型。');
    return NE.__vrpPlusInner(dev, 'telnet ' + m[1]);
  });

  T.unshift({ v: ['user'], re: /^(telnet|stelnet) 127\.0\.0\.1$/i, fn: function (dev, m) {
    var ssh = /^stelnet/i.test(m[1]);
    if (ssh ? !X(dev).g.some(function (e) { return e.k === 'stelnet server enable'; }) && !dev.sshServer : !dev.telnetServer) return err('text', 'Can not connect to the remote host.', '本机没开' + (ssh ? ' SSH（stelnet server enable）' : ' Telnet（telnet server enable）') + '。');
    var mode = (dev.vty && dev.vty.authMode) || 'none';
    var head = ['  Trying 127.0.0.1 ...', '  Press CTRL+K to abort', '  Connected to 127.0.0.1 ...', ''];
    if (mode === 'none') return ok(head.concat(['<' + dev.hostname + '>', '// 已登录到本机（环回地址）']));
    dev.cli.pending = { kind: mode === 'aaa' ? 'x-self-user' : 'x-self-pass' };
    return ok(head.concat([mode === 'aaa' ? 'Username:' : 'Password:']));
  } });

  /* ---------- Vlanif / 路由口：接口地址池（dhcp select interface） ---------- */
  cmd(['vlanif', 'if', 'subif'], /^dhcp select interface$/i, function (dev) {
    var n = curIfName(dev), ifc = NE.l3Interfaces(dev).filter(function (i) { return i.name === n; })[0];
    if (!ifc) return err('text', 'Please configure the IP address of the interface first.', '先给接口配 IP，接口地址池按接口所在网段分配。');
    if (!dev.dhcp.enabled) return err('text', 'DHCP is not enabled globally.', '系统视图先 dhcp enable。');
    var pname = '__if_' + n, pools = dev.dhcp.pools, pl = pools.filter(function (p) { return p.name === pname; })[0];
    if (!pl) {
      pl = { name: pname, network: NE.networkOf(ifc.ip, ifc.mask), mask: ifc.mask, gateway: ifc.ip, dns: [], excluded: [], leases: [], ifacePool: n };
      pools.push(pl);
    }
    var vi = dev.cli.view === 'vlanif-view' ? (dev.vlanifs || []).filter(function (v) { return v.vlanId === dev.cli.vlanifId; })[0] : null;
    if (vi) vi.dhcpSelect = true; else { var p = NE.Net.getPort(dev, dev.cli.ifaceId); if (p) p.dhcpSelect = true; }
    putIf(dev, n, 'dhcp select', 'dhcp select interface');
    return ok([]);
  });
  cmd(['vlanif', 'if', 'subif'], /^dhcp server (dns-list|gateway-list|excluded-ip-address|lease|domain-name) (.+)$/i, function (dev, m, l) {
    var n = curIfName(dev), pl = dev.dhcp.pools.filter(function (p) { return p.name === '__if_' + n; })[0];
    if (!pl) return err('text', 'The interface address pool is not configured.', '先 dhcp select interface。');
    var a = m[2].split(' ');
    if (/dns-list/i.test(m[1])) pl.dns = a.filter(isIp);
    if (/excluded/i.test(m[1])) pl.excluded.push({ start: a[0], end: a[1] || a[0] });
    putIf(dev, n, 'dhcp server ' + m[1].toLowerCase(), l);
    return ok([]);
  });
  cmd(SYS, /^dhcp server ip-pool (\S+)$/i, function (dev, m) { return NE.__vrpPlusInner(dev, 'ip pool ' + m[1]); });

  /* ---------- 路由口：DHCP 客户端 ---------- */
  cmd(['if', 'vlanif'], /^ip address dhcp-alloc$/i, function (dev) {
    var n = curIfName(dev), p = dev.cli.view === 'interface-view' ? NE.Net.getPort(dev, dev.cli.ifaceId) : null;
    var vi = dev.cli.view === 'vlanif-view' ? (dev.vlanifs || []).filter(function (v) { return v.vlanId === dev.cli.vlanifId; })[0] : null;
    putIf(dev, n, 'ip address', 'ip address dhcp-alloc');
    var got = dhcpClient(dev, p, vi);
    return ok(got ? ['// 已从 DHCP 服务器 ' + got.server + ' 获得 ' + got.ip + '/' + got.mask] : ['// 已开启 DHCP 客户端，暂时没有服务器应答（检查链路和对端 DHCP 配置）。']);
  });
  function dhcpClient(dev, p, vi) {
    if (!NE.findDhcpServer || !NE.allocateFromPool) return null;
    try {
      var res = NE.findDhcpServer(dev, p ? p.id : null, vi ? vi.vlanId : null);
      if (!res || !res.pool) return null;
      var lease = NE.allocateFromPool(res.server || res.device, res.pool, dev, p);
      if (!lease || !lease.ip) return null;
      if (p) { p.ip = lease.ip; p.mask = lease.mask != null ? lease.mask : res.pool.mask; }
      if (vi) { vi.ip = lease.ip; vi.mask = lease.mask != null ? lease.mask : res.pool.mask; }
      return { ip: lease.ip, mask: lease.mask != null ? lease.mask : res.pool.mask, server: (res.server || res.device || {}).hostname };
    } catch (e) { return null; }
  }

  /* ---------- 路由口：NAT ---------- */
  cmd(['if', 'subif'], /^nat server protocol (tcp|udp) global current-interface (\S+) inside (\S+) (\S+)$/i, function (dev, m) {
    var p = NE.Net.getPort(dev, dev.cli.ifaceId); if (!p || !p.ip) return err('text', 'Please configure the IP address of the interface first.');
    return NE.__vrpPlusInner(dev, 'nat server protocol ' + m[1] + ' global ' + p.ip + ' ' + m[2] + ' inside ' + m[3] + ' ' + m[4]);
  });
  cmd(['if', 'subif'], /^nat static global (\S+) inside (\S+)$/i, function (dev, m) {
    var p = NE.Net.getPort(dev, dev.cli.ifaceId); if (!p) return err('unrec');
    if (!isIp(m[1]) || !isIp(m[2])) return err('wrong');
    p.natServers = p.natServers || [];
    if (!p.natServers.some(function (s) { return s.static && s.globalIp === m[1]; })) p.natServers.push({ proto: 'any', globalIp: m[1], globalPort: null, insideIp: m[2], insidePort: null, static: true });
    putIf(dev, p.name, 'nat static|' + m[1], 'nat static global ' + m[1] + ' inside ' + m[2]);
    return ok([]);
  });

  /* ---------- VRRP 补充 ---------- */
  cmd(['vlanif', 'if'], /^vrrp vrid (\d+) (preempt-mode (timer delay (\d+)|disable)|track (interface \S+|bfd-session \d+) (reduced|increased) (\d+)|authentication-mode (simple|md5) .+|timer advertise \d+)$/i, function (dev, m, l) {
    var n = curIfName(dev), vid = +m[1];
    var g = (dev.vrrp || []).filter(function (x) { return x.vrid === vid && (x.vlanifId ? x.vlanifId === vifId(dev) : x.portId === dev.cli.ifaceId); })[0];
    if (!g) return err('incomplete', null, '本接口还没有 VRID ' + vid + '，先执行 vrrp vrid ' + vid + ' virtual-ip <虚拟IP>。');
    if (/^preempt-mode disable/i.test(m[2])) g.preempt = false;
    if (m[4]) { g.preempt = true; g.preemptDelay = +m[4]; }
    if (m[5]) { g.track = { what: m[5], dir: m[6].toLowerCase(), by: +m[7] }; }
    putIf(dev, n, 'vrrp|' + vid + '|' + m[2].split(' ')[0], l);
    return ok([]);
  });
  function vifId(dev) { var vi = (dev.vlanifs || []).filter(function (v) { return v.vlanId === dev.cli.vlanifId; })[0]; return vi ? vi.id : null; }

  /* ---------- Eth-Trunk ---------- */
  cmd(SYS, /^interface eth-trunk ?(\d+)$/i, function (dev, m) {
    var id = +m[1], x = X(dev); x.trunks = x.trunks || {};
    if (!x.trunks[id]) x.trunks[id] = { mode: 'manual' };
    ifList(dev, 'Eth-Trunk' + id);
    x.ifhead = x.ifhead || {}; x.ifhead['Eth-Trunk' + id] = ['#'];
    var cli = dev.cli;
    var snap = { view: cli.view }; ['ifaceId', 'ifaceIds', 'groupName', 'vlanifId', 'vlanId', 'trunkId', 'xlabel', 'xctx'].forEach(function (k) { snap[k] = cli[k] == null ? null : cli[k]; });
    // 在接口视图里直接 interface 切换时，回到系统视图再进
    if (cli.view !== 'system-view') { cli.stack = []; cli.view = 'system-view'; snap = { view: 'system-view' }; }
    cli.stack.push(snap);
    cli.view = 'trunk-view'; cli.trunkId = id;
    return ok([]);
  });
  cmd(['trunk'], /^mode (lacp|lacp-static|lacp-dynamic|manual( load-balance)?)$/i, function (dev, m) {
    var id = dev.cli.trunkId, x = X(dev); x.trunks = x.trunks || {}; var t = x.trunks[id] || (x.trunks[id] = {});
    t.mode = /lacp/i.test(m[1]) ? 'lacp' : 'manual';
    // 还没有成员口时只记模式（引擎的 Eth-Trunk 视图没成员会退出视图，后面的 trunkport 就报错了）；成员加入时按这里的模式
    if (trunkMembers(dev, id).length) NE.__vrpPlusInner(dev, 'mode ' + (t.mode === 'lacp' ? 'lacp-static' : 'manual load-balance'));
    putIf(dev, 'Eth-Trunk' + id, 'mode', 'mode ' + (t.mode === 'lacp' ? 'lacp' : 'manual load-balance'));
    return ok([]);
  });
  // 真机写法 trunkport GigabitEthernet 0/0/10 [to 0/0/11]（类型和编号之间有空格），也收连写 trunkport GigabitEthernet0/0/10
  cmd(['trunk'], /^trunkport ([A-Za-z-]+) ?(\d[\d\/]*)( to (\S+))?$/i, function (dev, m) {
    var ps = portRange(dev, m[1] + m[2], m[4]); if (!ps) return err('wrong');
    var id = dev.cli.trunkId, errs = [];
    ps.forEach(function (p) {
      var save = { view: dev.cli.view, trunkId: dev.cli.trunkId, stack: dev.cli.stack.slice() };
      dev.cli.view = 'system-view'; dev.cli.stack = [];
      var r1 = NE.__vrpPlusInner(dev, 'interface ' + p.name), r2 = NE.__vrpPlusInner(dev, 'eth-trunk ' + id);
      (r2.lines || []).forEach(function (l) { if (/^Error/.test(l)) errs.push(p.name + '：' + l); });
      dev.cli.view = save.view; dev.cli.trunkId = save.trunkId; dev.cli.stack = save.stack; dev.cli.ifaceId = null;
      // 成员口继承聚合口的二层配置
      var tc = X(dev).trunkL2 && X(dev).trunkL2[id];
      if (tc) applyTrunkL2(dev, id, tc);
    });
    if (errs.length) return { lines: errs, failed: true, __ok: true };
    return ok(['Info: This operation may take a few seconds. Please wait for a moment...done.']);
  });
  function applyTrunkL2(dev, id, tc) {
    trunkMembers(dev, id).forEach(function (p) {
      if (tc.type) { p.mode = tc.type; if (tc.type === 'trunk' && p.allowedVlans == null) p.allowedVlans = [1]; }
      if (tc.allowed) p.allowedVlans = tc.allowed === 'all' ? 'all' : tc.allowed.slice();
      if (tc.pvid) p.vlan = tc.pvid;
    });
  }
  cmd(['trunk'], /^port link-type (access|trunk|hybrid)$/i, function (dev, m) {
    var id = dev.cli.trunkId, x = X(dev); x.trunkL2 = x.trunkL2 || {}; var tc = x.trunkL2[id] || (x.trunkL2[id] = {});
    tc.type = m[1].toLowerCase(); if (tc.type === 'trunk' && !tc.allowed) tc.allowed = [1];
    applyTrunkL2(dev, id, tc); putIf(dev, 'Eth-Trunk' + id, 'port link-type', 'port link-type ' + tc.type);
    try { NE.recomputeStp(); } catch (e) {} return ok([]);
  });
  cmd(['trunk'], /^port trunk allow-pass vlan (.+)$/i, function (dev, m) {
    var id = dev.cli.trunkId, tc = (X(dev).trunkL2 || {})[id];
    if (!tc || tc.type !== 'trunk') return err('text', 'Please configure the port as a trunk port first.', '先 port link-type trunk。');
    if (/^all$/i.test(m[1].trim())) tc.allowed = 'all';
    else { var vs = parseVlans(m[1].split(' ')); if (!vs) return err('wrong'); var cur = tc.allowed === 'all' ? [] : (tc.allowed || []); vs.forEach(function (v) { if (cur.indexOf(v) < 0) cur.push(v); }); tc.allowed = cur.sort(function (a, b) { return a - b; }); }
    applyTrunkL2(dev, id, tc);
    putIf(dev, 'Eth-Trunk' + id, 'port trunk allow-pass', 'port trunk allow-pass vlan ' + (tc.allowed === 'all' ? '2 to 4094' : vtext(tc.allowed)));
    try { NE.recomputeStp(); } catch (e) {} return ok([]);
  });
  cmd(['trunk'], /^port default vlan (\d+)$/i, function (dev, m) {
    var id = dev.cli.trunkId, tc = (X(dev).trunkL2 || {})[id] || ((X(dev).trunkL2 = X(dev).trunkL2 || {})[id] = {});
    tc.pvid = +m[1]; applyTrunkL2(dev, id, tc); putIf(dev, 'Eth-Trunk' + id, 'port default vlan', 'port default vlan ' + m[1]); return ok([]);
  });
  cmd(['trunk'], /^(max active-linknumber (\d+)|least active-linknumber (\d+)|lacp priority (\d+)|lacp preempt enable|lacp timeout (fast|slow)|load-balance (src-mac|dst-mac|src-dst-mac|src-ip|dst-ip|src-dst-ip)|description .+)$/i, function (dev, m, l) {
    putIf(dev, 'Eth-Trunk' + dev.cli.trunkId, l.split(' ').slice(0, 2).join(' '), l); return ok([]);
  });

  /* ---------- 端口组：没有成员时也接受（真机同样不报错） ---------- */
  T.unshift({ v: ['pg'], re: /^(port .+|undo port .+|stp .+|shutdown|undo shutdown|description .+)$/i, fn: function (dev, m, line) {
    if (curPorts(dev).length) return null; // 有成员：交给引擎
    var g = dev.cli.groupName; if (g) { X(dev).pgcfg = X(dev).pgcfg || {}; (X(dev).pgcfg[g] = X(dev).pgcfg[g] || []).push(line); }
    return ok(['// 提示：端口组里还没有成员口，先 group-member 加口，命令才会下发到端口。']);
  } });

  /* ======================= OSPF / RIP 进阶（见 route_plus.js 的计算） ======================= */
  function ospfx(dev) { var x = X(dev); return x.ospf || (x.ospf = { imports: {}, defaultRoute: null, silent: [], areas: {}, ifc: {} }); }
  function ripx(dev) { var x = X(dev); return x.rip || (x.rip = { imports: {}, defaultRoute: null, summary: true }); }
  function recomputeAll() { ['recomputeOspf', 'recomputeRip'].forEach(function (f) { try { NE[f](); } catch (e) {} }); }
  function ospfSub(dev, k, t) { put(blk(dev, 'ospfx').sub, k, t); }
  cmd(['ospf'], /^import-route (static|direct|rip( \d+)?|bgp)( cost (\d+))?( type ([12]))?$/i, function (dev, m, l) {
    ospfx(dev).imports[m[1].split(' ')[0].toLowerCase()] = { cost: m[4] ? +m[4] : 1, type: m[6] ? +m[6] : 2 };
    putOspfLine(dev, 'import-route|' + m[1].split(' ')[0].toLowerCase(), l); recomputeAll(); return ok([]);
  });
  cmd(['ospf'], /^undo import-route (static|direct|rip|bgp).*$/i, function (dev, m) { delete ospfx(dev).imports[m[1].toLowerCase()]; dropOspfLine(dev, 'import-route|' + m[1].toLowerCase()); recomputeAll(); return ok([]); });
  cmd(['ospf'], /^default-route-advertise( always)?( cost (\d+))?( type ([12]))?$/i, function (dev, m, l) { ospfx(dev).defaultRoute = { always: !!m[1], cost: m[3] ? +m[3] : 1 }; putOspfLine(dev, 'default-route-advertise', l); recomputeAll(); return ok([]); });
  cmd(['ospf'], /^undo default-route-advertise$/i, function (dev) { ospfx(dev).defaultRoute = null; dropOspfLine(dev, 'default-route-advertise'); recomputeAll(); return ok([]); });
  cmd(['ospf'], /^silent-interface (all|\S+)$/i, function (dev, m) {
    var n = /^all$/i.test(m[1]) ? 'all' : normIf(m[1]);
    if (n !== 'all' && !NE.l3Interfaces(dev).some(function (i) { return i.name.toLowerCase() === n.toLowerCase(); }) && !findPort(dev, n) && !/^(Vlanif|LoopBack|Eth-Trunk)\d+$/i.test(n)) return err('wrong');
    if (n !== 'all') { var fp = findPort(dev, n); if (fp) n = fp.name; }
    var s = ospfx(dev).silent; if (s.indexOf(n) < 0) s.push(n);
    putOspfLine(dev, 'silent-interface|' + n, 'silent-interface ' + n); recomputeAll(); return ok([]);
  });
  cmd(['ospf'], /^(preference( ase)? \d+|bandwidth-reference \d+|filter-policy \S+ (import|export).*|maximum load-balancing \d+|spf-schedule-interval .+|lsa-originate-interval .+|stub-router.*)$/i, function (dev, m, l) {
    if (/^bandwidth-reference/i.test(l)) ospfx(dev).bwRef = +l.split(' ')[1];
    putOspfLine(dev, l.split(' ').slice(0, 2).join(' '), l); return ok([]);
  });
  cmd(['area'], /^(stub( no-summary)?|nssa( .*)?)$/i, function (dev, m, l) { ospfx(dev).areas[dev.cli.areaId] = l.split(' ')[0].toLowerCase(); putAreaLine(dev, 'type', l); recomputeAll(); return ok([]); });
  cmd(['area'], /^authentication-mode (md5|hmac-sha256|simple)( \d+)?( (cipher|plain) \S+)?$/i, function (dev, m, l) { var ox = ospfx(dev); ox.areaAuth = ox.areaAuth || {}; ox.areaAuth[String(dev.cli.areaId)] = { mode: m[1].toLowerCase() === 'simple' ? 'simple' : 'md5', key: m[3] ? m[3].trim().split(' ').pop() : '' }; putAreaLine(dev, 'auth', l); recomputeAll(); return ok([]); });
  cmd(['area'], /^abr-summary (\S+) (\S+)( not-advertise)?$/i, function (dev, m, l) { if (!isIp(m[1])) return err('wrong'); putAreaLine(dev, 'abr-summary|' + m[1], l); return ok([]); });
  cmd(['area'], /^(description .+|filter \S+ (import|export))$/i, function (dev, m, l) { putAreaLine(dev, l.split(' ')[0], l); return ok([]); });
  function ospfHead(dev) { return 'ospf ' + (dev.cli.ospfPid || dev.ospf.pid || 1); }
  /* OSPF 的额外行要放在引擎输出的 ospf 段里：记在 xcfg.ospfLines，由下面的 inject 补丁插入 */
  function putOspfLine(dev, k, t) { var x = X(dev); x.ospfLines = x.ospfLines || []; put(x.ospfLines, k, t); }
  function dropOspfLine(dev, k) { var x = X(dev); drop(x.ospfLines || [], function (e) { return e.k === k || e.k.indexOf(k + '|') === 0; }); }
  function putAreaLine(dev, k, t) { var x = X(dev); x.areaLines = x.areaLines || {}; var a = String(dev.cli.areaId); x.areaLines[a] = x.areaLines[a] || []; put(x.areaLines[a], k, t); }
  // 接口下的 OSPF / RIP 参数
  cmd(['if', 'vlanif', 'subif', 'trunk', 'loop'], /^ospf (cost (\d+)|network-type (p2p|broadcast|nbma|p2mp)|timer (hello|dead) (\d+)|authentication-mode (md5|hmac-sha256|simple) .+|dr-priority (\d+)|enable (\d+) area (\S+)|mtu-enable)$/i, function (dev, m, l) {
    var n = curIfName(dev); if (!n) return err('unrec');
    var oi = ospfx(dev).ifc[n] = ospfx(dev).ifc[n] || {};
    if (m[2]) oi.cost = +m[2];
    if (m[3]) oi.netType = m[3].toLowerCase();
    // 分组号：2 cost、3 network-type、4/5 timer、6 认证、7 dr-priority、8/9 enable 进程/区域（原来错位成 8/9/10，dr-priority 不生效）
    if (m[7] != null) oi.drPrio = +m[7];
    // R14：定时器、认证、MTU 检查记下来，邻居协商时比对（两端不一致邻居起不来 / MTU 不一致卡 ExStart）
    if (m[4]) { if (+m[5] < 1 || +m[5] > 65535) return err('wrong'); oi[m[4].toLowerCase()] = +m[5]; }
    if (m[6]) { var am = l.match(/authentication-mode (md5|hmac-sha256|simple)(?: (\d+))?(?: (?:cipher|plain))? (\S+)$/i); oi.auth = { mode: m[6].toLowerCase() === 'simple' ? 'simple' : 'md5', key: am ? am[3] : '' }; }
    if (/^ospf mtu-enable$/i.test(l)) oi.mtuEnable = true;
    if (m[8]) {
      // ospf enable 1 area 0：等同在 OSPF 区域里 network 这个接口
      var ifc = NE.l3Interfaces(dev).filter(function (i) { return i.name === n; })[0];
      if (!ifc) return err('text', 'Please configure the IP address of the interface first.');
      var save = { view: dev.cli.view, stack: dev.cli.stack.slice(), ifaceId: dev.cli.ifaceId, vlanifId: dev.cli.vlanifId, subifKey: dev.cli.subifKey };
      dev.cli.view = 'system-view'; dev.cli.stack = [];
      NE.__vrpPlusInner(dev, 'ospf ' + m[8]); NE.__vrpPlusInner(dev, 'area ' + m[9]); NE.__vrpPlusInner(dev, 'network ' + ifc.ip + ' 0.0.0.0');
      dev.cli.view = save.view; dev.cli.stack = save.stack; dev.cli.ifaceId = save.ifaceId; dev.cli.vlanifId = save.vlanifId; dev.cli.subifKey = save.subifKey;
    }
    putIf(dev, n, 'ospf|' + m[1].split(' ')[0] + (m[4] ? '|' + m[4] : ''), l);
    recomputeAll(); return ok([]);
  });
  cmd(['if', 'vlanif', 'subif'], /^rip (version (1|2)( broadcast| multicast)?|summary-address (\S+) (\S+)|authentication-mode .+|metricin \d+|metricout \d+|split-horizon|poison-reverse|input|output)$/i, function (dev, m, l) {
    var n = curIfName(dev); if (!n) return err('unrec');
    putIf(dev, n, 'rip|' + m[1].split(' ')[0], l); return ok([]);
  });
  cmd(['rip'], /^(undo summary|summary)$/i, function (dev, m) { ripx(dev).summary = !/^undo/i.test(m[1]); putRipLine(dev, 'summary', ripx(dev).summary ? null : 'undo summary'); return ok([]); });
  cmd(['rip'], /^import-route (static|direct|ospf( \d+)?|bgp)( cost (\d+))?$/i, function (dev, m, l) { ripx(dev).imports[m[1].split(' ')[0].toLowerCase()] = { cost: m[4] ? +m[4] : 0 }; putRipLine(dev, 'import-route|' + m[1].split(' ')[0].toLowerCase(), l); recomputeAll(); return ok([]); });
  cmd(['rip'], /^undo import-route (static|direct|ospf|bgp).*$/i, function (dev, m) { delete ripx(dev).imports[m[1].toLowerCase()]; putRipLine(dev, 'import-route|' + m[1].toLowerCase(), null); recomputeAll(); return ok([]); });
  cmd(['rip'], /^default-route originate( cost (\d+))?$/i, function (dev, m, l) { ripx(dev).defaultRoute = { cost: m[2] ? +m[2] : 0 }; putRipLine(dev, 'default-route', l); recomputeAll(); return ok([]); });
  cmd(['rip'], /^undo default-route originate$/i, function (dev) { ripx(dev).defaultRoute = null; putRipLine(dev, 'default-route', null); recomputeAll(); return ok([]); });
  cmd(['rip'], /^(preference \d+|timers rip .+|maximum load-balancing \d+|peer \S+|verify-source|undo verify-source|host-route|undo host-route)$/i, function (dev, m, l) { putRipLine(dev, l.split(' ')[0], l); return ok([]); });
  function putRipLine(dev, k, t) { var x = X(dev); x.ripLines = x.ripLines || []; if (t == null) drop(x.ripLines, function (e) { return e.k === k; }); else put(x.ripLines, k, t); }

  // OSPF / RIP 段内的额外行
  var inject0 = inject;
  inject = function (dev, lines) {
    var out = inject0(dev, lines), x = dev.xcfg;
    if (!x) return out;
    if (x.ospfLines && x.ospfLines.length) {
      var i = out.findIndex(function (l) { return /^ospf \d+/.test(l); });
      if (i >= 0) {
        var j = i + 1; while (j < out.length && /^ (?! )/.test(out[j]) && !/^ area /.test(out[j])) j++;
        Array.prototype.splice.apply(out, [j, 0].concat(x.ospfLines.map(function (e) { return ' ' + e.t; })));
      }
    }
    if (x.areaLines) Object.keys(x.areaLines).forEach(function (a) {
      var dotted = /^\d+$/.test(a) ? NE.intToIp(+a) : a;
      var i = out.findIndex(function (l) { return l === ' area ' + a || l === ' area ' + dotted; });
      if (i < 0) return;
      var j = i + 1; while (j < out.length && /^  /.test(out[j])) j++;
      Array.prototype.splice.apply(out, [j, 0].concat(x.areaLines[a].map(function (e) { return '  ' + e.t; })));
    });
    if (x.sec) Object.keys(x.sec).forEach(function (head) {
      var i = out.indexOf(head); if (i < 0 || !x.sec[head].length) return;
      var ind = (head.match(/^ */) || [''])[0].length, j = i + 1;
      while (j < out.length && (out[j].match(/^ */) || [''])[0].length > ind && out[j].trim() !== '#') j++;
      Array.prototype.splice.apply(out, [j, 0].concat(x.sec[head].map(function (e) { return e.t; })));
    });
    if (x.ripLines && x.ripLines.length) {
      var r = out.findIndex(function (l) { return /^rip( \d+)?$/.test(l); });
      if (r >= 0) {
        var k = r + 1; while (k < out.length && /^ /.test(out[k])) k++;
        Array.prototype.splice.apply(out, [k, 0].concat(x.ripLines.map(function (e) { return ' ' + e.t; })));
      }
    }
    return out;
  };

  /* ======================= display this（引擎没管的视图） ======================= */
  function sectionOf(dev, head) {
    var cfg = NE.runningConfig(dev), i = cfg.indexOf(head);
    if (i < 0) return ['#', head, '#', 'return'];
    var out = ['#', head], j = i + 1; while (j < cfg.length && /^ /.test(cfg[j])) out.push(cfg[j++]);
    out.push('#', 'return'); return out;
  }
  function displayThis(dev) {
    var v = dev.cli.view;
    if (/^x-(tunnel|dialer)$/.test(v)) return sectionOf(dev, 'interface ' + dev.cli.xctx.name);
    if (v === 'x-mstp') return sectionOf(dev, 'stp region-configuration');
    if (v === 'x-natpol') return sectionOf(dev, 'nat-policy');
    if (v === 'x-natrule') { var s = sectionOf(dev, 'nat-policy'); return s; }
    if (v === 'x-ikeprop') return sectionOf(dev, 'ike proposal ' + dev.cli.xctx.id);
    if (v === 'x-rp') return sectionOf(dev, X(dev).blk[dev.cli.xctx.key].head);
    if (v === 'x-bfd') return sectionOf(dev, 'bfd');
    if (v === 'x-bfds') return sectionOf(dev, X(dev).blk[dev.cli.xctx.key].head);
    if (v === 'x-bgp') return sectionOf(dev, 'bgp ' + (X(dev).bgp && X(dev).bgp.as));
    if (/^x-/.test(v)) return ['#', 'return'];
    if (v === 'trunk-view') return sectionOf(dev, 'interface Eth-Trunk' + dev.cli.trunkId);
    if (v === 'interface-view' || v === 'vlanif-view' || v === 'subif-view') { var n = curIfName(dev); return n ? sectionOf(dev, 'interface ' + n) : null; }
    if (v === 'ospf-view') { var c = NE.runningConfig(dev), i = c.findIndex(function (l) { return /^ospf \d+/.test(l); }); return i < 0 ? null : sectionOf(dev, c[i]); }
    if (v === 'rip-view') { var c2 = NE.runningConfig(dev), i2 = c2.findIndex(function (l) { return /^rip( \d+)?$/.test(l); }); return i2 < 0 ? null : sectionOf(dev, c2[i2]); }
    return null;
  }

  /* ======================= 管理协议的效果 ======================= */
  /* 这些协议在模拟器里没有独立的报文，但效果按真机做：
   *   NTP：服务器可达就同步（display ntp-service status 显示 synchronized 和参考源）；
   *   日志：loghost 可达时，设备上的配置操作会作为 syslog 送到那台服务器（Linux 的 /var/log/messages、Windows 的 display syslog）；
   *   SNMP：PC / 服务器上用 snmpget / snmpwalk 查询，团体字对、设备可达才有应答；
   *   调试：debugging ip packet / icmp + terminal monitor 打开后，在本机 ping 会打印调试信息。 */
  function reachable(dev, ip) { try { var r = NE.ping(dev, ip); return !!(r && r.ok); } catch (e) { return false; } }
  function deviceByIp(ip) { return NE.Net.devices.filter(function (d) { return NE.l3Interfaces(d).some(function (i) { return i.ip === ip; }); })[0] || null; }
  function ntpServers(dev) { return X(dev).g.filter(function (e) { return /^ntp-service unicast-server\|/.test(e.k); }).map(function (e) { return e.k.split('|')[1]; }); }
  function isNtpMaster(d) { return d && (d.type === 'server' || (d.xcfg && (d.xcfg.g || []).some(function (e) { return e.k === 'ntp-service refclock-master'; }))); }
  storeG(/^ntp-service refclock-master( \d+)?$/i, function () { return 'ntp-service refclock-master'; });
  T.unshift({ v: '*', re: /^(display|dis) ntp-service (status|sessions)$/i, fn: function (dev, m) {
    var sv = ntpServers(dev), hit = null;
    sv.forEach(function (ip) { var t = deviceByIp(ip); if (!hit && t && isNtpMaster(t) && reachable(dev, ip)) hit = ip; });
    if (/sessions/i.test(m[2])) return ok(sv.length ? sv.map(function (ip) { return ' clock source: ' + ip + '\n clock stratum: ' + (hit === ip ? 2 : 16) + '\n clock status: ' + (hit === ip ? 'configured, master, sane, valid' : 'configured, insane, invalid') + '\n reference clock ID: ' + (hit === ip ? '127.127.1.0' : '0.0.0.0'); }).join('\n').split('\n') : ['// 还没配置 NTP 服务器']);
    if (X(dev).g.some(function (e) { return e.k === 'ntp-service refclock-master'; })) return ok([' clock status: synchronized', ' clock stratum: 1', ' reference clock ID: LOCAL(0)', ' // 本机是 NTP 主时钟（ntp-service refclock-master）']);
    if (!sv.length) return ok([' clock status: unsynchronized', ' clock stratum: 16', ' reference clock ID: none', ' // 还没配置 NTP 服务器：ntp-service unicast-server <IP>']);
    if (!hit) return ok([' clock status: unsynchronized', ' clock stratum: 16', ' reference clock ID: none', ' // NTP 服务器不可达，或对端不是时钟源（路由器上要 ntp-service refclock-master，服务器默认提供 NTP）']);
    return ok([' clock status: synchronized', ' clock stratum: 2', ' reference clock ID: ' + hit, ' nominal frequency: 64.0000 Hz', ' actual frequency: 64.0000 Hz', ' clock precision: 2^7', ' clock offset: 0.0000 ms', ' root delay: 0.42 ms', ' root dispersion: 0.12 ms', ' peer dispersion: 10.00 ms', ' reference time: ' + hms(now()) + '.000 UTC ' + ymd(now())]);
  } });
  function sendSyslog(dev, text) {
    var hosts = X(dev).g.filter(function (e) { return /^info-center loghost\|/.test(e.k); }).map(function (e) { return e.k.split('|')[1]; });
    hosts.forEach(function (ip) {
      var t = deviceByIp(ip); if (!t || t.type !== 'server' || !reachable(dev, ip)) return;
      var line = ymd(now()).replace(/-/g, ' ').slice(5) + ' ' + hms(now()) + ' ' + dev.hostname + ' %%01' + text;
      t.syslog = (t.syslog || []).concat([line]).slice(-200);
      if (t.fs && t.fs.files) t.fs.files['/var/log/messages'] = (t.fs.files['/var/log/messages'] ? t.fs.files['/var/log/messages'] + '\n' : '') + line;
    });
  }
  function snmpAnswer(src, ip, community, oid) {
    var t = deviceByIp(ip);
    if (!t || t.type === 'pc' || t.type === 'server') return ['Timeout: No Response from ' + ip + '.'];
    if (!reachable(src, ip)) return ['Timeout: No Response from ' + ip + '.'];
    var g = (t.xcfg && t.xcfg.g) || [];
    var on = g.some(function (e) { return e.k === 'snmp-agent' || /^snmp-agent community\|/.test(e.k); }) || (t.vendor === 'Cisco' && t.cisco && t.cisco.snmp);
    var comms = g.filter(function (e) { return /^snmp-agent community\|/.test(e.k); }).map(function (e) { return e.k.split('|')[1]; }).concat(t.cisco && t.cisco.snmp ? Object.keys(t.cisco.snmp) : []);
    if (!on || comms.indexOf(community) < 0) return ['Timeout: No Response from ' + ip + '.', '// 对端没开 SNMP，或团体字不对（snmp-agent community read ' + community + '）'];
    var rows = [['SNMPv2-MIB::sysDescr.0', 'STRING: ' + (t.vendor === 'Cisco' ? 'Cisco IOS Software' : t.vendor === 'H3C' ? 'H3C Comware Platform Software, Software Version 7.1.070' : 'Huawei Versatile Routing Platform Software') + ', ' + t.model],
      ['SNMPv2-MIB::sysUpTime.0', 'Timeticks: (' + upSecs() * 100 + ')'], ['SNMPv2-MIB::sysName.0', 'STRING: ' + t.hostname]];
    t.ports.forEach(function (p, i) { if (!p.virtual) rows.push(['IF-MIB::ifDescr.' + (i + 1), 'STRING: ' + p.name], ['IF-MIB::ifOperStatus.' + (i + 1), 'INTEGER: ' + (p.cableId && !p.shutdown ? 'up(1)' : 'down(2)')]); });
    if (oid) { var o = String(oid).toLowerCase(); rows = rows.filter(function (r) { return r[0].toLowerCase().indexOf(o.replace(/^\.?1\.3\.6\.1\.2\.1\.1\.5.*/, 'sysname')) >= 0 || r[0].toLowerCase().indexOf(o) >= 0; }); }
    return rows.map(function (r) { return r[0] + ' = ' + r[1]; });
  }
  var hostInner = null;
  function hostWrap(dev, line) {
    var m = /^(snmpget|snmpwalk)( -v ?(1|2c|3))?( -c (\S+))? (\S+)( (\S+))?$/i.exec(line);
    if (!m) return null;
    return { lines: snmpAnswer(dev, m[6], m[5] || 'public', m[1].toLowerCase() === 'snmpget' ? (m[8] || 'sysName') : m[8]) };
  }
  function debugLines(dev, line, res) {
    var x = X(dev); if (!x.debug || !x.term) return res;
    var m = /^ping( -\S+( \S+)?)* (\S+)$/i.exec(line); if (!m) return res;
    var dst = m[3], add = [];
    for (var i = 0; i < 2; i++) {
      add.push(ymd(now()) + ' ' + hms(now()) + '.' + (120 + i * 7) + '+08:00 ' + dev.hostname + ' IP/7/debug_case:', '  Sending, interface = ' + ((NE.routeLookup(dev, dst).iface || {}).name || '-') + ', version = 4, headlen = 20, tos = 0,', '  pktlen = 84, pktid = ' + (4100 + i) + ', offset = 0, ttl = 255, protocol = 1,', '  checksum = ' + (51200 + i) + ', s = ' + (((NE.primaryIp(dev) || {}).ip) || '0.0.0.0') + ', d = ' + dst);
    }
    res.lines = (res.lines || []).concat(add);
    return res;
  }

  /* ======================= 入口 ======================= */
  var inner = NE.execute;
  NE.__vrpPlusInner = function (dev, line) { var r = inner.call(NE, dev, line); return r || { lines: [] }; };
  function viewKeys(dev) {
    var v = dev.cli.view, ks = [];
    Object.keys(V).forEach(function (k) { if (V[k] === v) ks.push(k); });
    if (/^x-/.test(v)) ks.push(v.slice(2));
    if (v === 'interface-view') { var p = NE.Net.getPort(dev, dev.cli.ifaceId); if (p && p.virtual) ks.push('loop'); }
    return ks;
  }
  function lookup(dev, line) {
    var ks = viewKeys(dev);
    for (var i = 0; i < T.length; i++) {
      var e = T[i];
      if (e.v !== '*' && !e.v.some(function (k) { return ks.indexOf(k) >= 0; })) continue;
      var m = e.re.exec(line); if (m) return { e: e, m: m };
    }
    return null;
  }
  function pending(dev, line) {
    var p = dev.cli.pending; if (!p || !/^x-/.test(p.kind)) return null;
    dev.cli.pending = null;
    var y = /^y(es)?$/i.test(line.trim());
    if (p.kind === 'x-reboot') {
      var cw1 = isCw(dev);
      if (!/^[yn](es|o)?$/i.test(line.trim())) { return ok([]); }
      if (y) { dev.savedConfig = NE.runningConfig(dev); dev.lastSaved = Date.now(); dev.savedFile = dev.savedFile || (cw1 ? 'startup.cfg' : 'vrpcfg.zip'); }
      dev.cli.pending = { kind: 'x-reboot2' };
      return ok([cw1 ? 'This command will reboot the device. Continue? [Y/N]:' : 'System will reboot! Continue ? [y/n]:']);
    }
    if (p.kind === 'x-reboot2') {
      if (!y) return ok([]);
      var cw2 = isCw(dev); rebootFromSaved(dev);
      return ok([cw2 ? 'Now rebooting, please wait...' : 'Info: system is rebooting ,please wait...', '',
        dev.savedConfig ? '// 模拟器：已按保存的配置重新启动，未保存的改动已丢失。' : '// 模拟器：没有保存的配置，已按出厂配置启动。']);
    }
    if (p.kind === 'x-self-user') { dev.cli.pending = { kind: 'x-self-pass', user: line.trim() }; return ok(['Password:']); }
    if (p.kind === 'x-self-pass') {
      var okp = p.user ? (dev.aaa.users || []).some(function (u) { return u.name === p.user && u.password === line.trim(); }) : dev.vty.password === line.trim();
      return okp ? ok(['', '<' + dev.hostname + '>', '// 已登录到本机（环回地址）']) : err('text', 'Local authentication is rejected.');
    }
    if (p.kind === 'x-ospf-reset') { if (y) { recomputeAll(); return ok(['Info: The OSPF process is being reset. Please wait...done.']); } return ok([]); }
    return ok([]);
  }
  NE.execute = function (dev, rawLine) {
    if (dev && (dev.type === 'pc' || dev.type === 'server') && !dev.__vrp && !(dev.fs && dev.fs.editing) && !(dev.cli && dev.cli.pending)) {
      var hw = hostWrap(dev, String(rawLine == null ? '' : rawLine).replace(/\s+/g, ' ').trim()); if (hw) return hw;
      if (dev.type === 'server' && /^display syslog$/i.test(String(rawLine).trim())) return { lines: (dev.syslog || []).length ? dev.syslog : ['// 还没收到日志（网络设备上 info-center loghost <本机IP>）'] };
    }
    // 思科模块内部用华为命令落地（dev.__vrp）时也走这里，补全的命令对思科同样生效
    if (!dev || !(dev.vendor === 'Huawei' && !dev.__vrp || (dev.vendor === 'Cisco' || dev.vendor === 'H3C') && dev.__vrp) || dev.type === 'pc' || dev.type === 'server' || (dev.fs && dev.fs.editing)) return inner.apply(this, arguments);
    var line = String(rawLine == null ? '' : rawLine).replace(/\s+/g, ' ').trim();
    var res0 = exec2.call(this, dev, line, rawLine, arguments);
    if (res0 && !dev.__vrp && dev.cli && dev.cli.view !== 'user-view' && line && !/^(display|dis|quit|return|ping|tracert)\b/i.test(line) && !(res0.lines || []).some(function (l) { return /^Error/.test(l); })) {
      sendSyslog(dev, 'SHELL/5/CMDRECORD(s)[0]:Recorded command information. (Task=CON0, Ip=**, VpnName=, User=_SYSTEM_, AuthenticationMethod="Null", Command="' + line + '")');
    }
    if (res0 && /^ping /i.test(line)) debugLines(dev, line, res0);
    return res0;
  };
  function exec2(dev, line, rawLine, args0) {
    if (!dev.cli) return inner.apply(this, args0);
    var pd = pending(dev, line); if (pd) return pd;
    if (dev.cli.pending) return inner.apply(this, args0);
    if (line) { var X0 = X(dev); X0.hist = (X0.hist || []).concat([line]).slice(-50); }
    // display this：新增视图与带额外配置的接口
    if (/^(display|dis) this$/i.test(line)) { var dt = displayThis(dev); if (dt) return { lines: dt }; }
    // quit / return 在新增视图里：引擎的视图栈本来就能弹回，这里只清掉新增视图的上下文
    if (/^x-/.test(dev.cli.view) && /^(quit|return)$/i.test(line)) {
      var r0 = inner.call(this, dev, line);
      if (!/^x-/.test(dev.cli.view)) { dev.cli.xlabel = null; dev.cli.xctx = null; }
      return r0;
    }
    var hit = lookup(dev, line);
    if (hit) {
      var res = hit.e.fn(dev, hit.m, line);
      if (res) { delete res.__ok; return res; }
    }
    if (/^x-/.test(dev.cli.view) && line && !/^(display|dis|ping|tracert)\b/i.test(line)) {
      // 新增视图里敲了这里不认的命令：和真机一样报不认识
      return { lines: ['Error: Unrecognized command found at \'^\' position.', '// 提示：这个视图里能用的命令输入 ? 查看；quit 返回上一级。'], failed: true };
    }
    return inner.apply(this, args0);
  }

  root.NEX_VRPX = { sendSyslog: function () { return sendSyslog.apply(null, arguments); }, X: X, put: put, putG: putG, putIf: putIf, blk: blk, enterX: enterX, cmd: cmd, curIfName: curIfName, findPort: findPort, normIf: normIf, err: err, ok: ok, vtext: vtext, parseVlans: parseVlans, inner: function (dev, l) { return NE.__vrpPlusInner(dev, l); } };
})(window);
