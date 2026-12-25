/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：H3C Comware 命令行（独立写法层）
 * ------------------------------------------------------------
 * H3C 设备（vendor === 'H3C'）敲的命令先到这里：
 *   1. Comware 特有的视图和命令（local-user 视图、line class、stp global enable、port-isolate group、
 *      broadcast-suppression、loopback-detection …）在本模块自己处理并记进配置；
 *   2. 和华为只是写法不同的（acl advanced/basic、dhcp server ip-pool、line vty、packet-filter、
 *      dhcp select server、forbidden-ip、expired、authentication-mode scheme …）翻成 VRP 写法，
 *      再交给“华为命令补全 + 共用引擎”（dev.__vrp 方式，和思科模块同一套落地办法），转发/路由/ACL 全通用；
 *   3. 回显换回 Comware 写法（display current-configuration / display this 里看到的是 H3C 的样子），
 *      报错用 Comware 的 “% Unrecognized command …”。
 * 配置导出仍是引擎内部格式（导入时 hark_h3c.translate 两种写法都认），不影响 33 个实验往返。
 */
(function (root) {
  'use strict';
  var NE = root.NE, VX = root.NEX_VRPX, H3 = root.NEX_H3C;
  if (!NE || !NE.execute || !VX || !H3) return;
  var prev = NE.execute;

  function isH3C(dev) { return dev && dev.vendor === 'H3C' && dev.type !== 'pc' && dev.type !== 'server'; }
  /** 用 VRP 写法落地（经过华为命令补全和共用引擎） */
  function vx(dev, line) {
    var k = dev.__vrp; dev.__vrp = 1;
    try { return prev.call(NE, dev, line); } finally { dev.__vrp = k; }
  }
  function ok(lines) { return { lines: lines || [] }; }
  function err(kind, hint) {
    var msg = kind === 'incomplete' ? '% Incomplete command found at \'^\' position.' : kind === 'wrong' ? '% Wrong parameter found at \'^\' position.' : '% Unrecognized command found at \'^\' position.';
    var out = [msg]; if (hint) out.push('// 提示：' + hint);
    return { lines: out, failed: true };
  }
  function view(dev) { return (dev.cli && dev.cli.view) || 'user-view'; }
  var IFV = /^(interface-view|vlanif-view|trunk-view|subif-view|portgroup-view|x-loop)$/;

  /* ======================= Comware 自己的视图 ======================= */
  // local-user <名字> [class manage|network]
  function enterUser(dev, name, cls) {
    VX.enterX(dev, 'cwuser', 'luser-' + (cls || 'manage') + '-' + name, { name: name, cls: cls || 'manage' });
    VX.blk(dev, 'luser|' + name, 'local-user ' + name + ' class ' + (cls || 'manage'), 80);
    if (!dev.aaa) dev.aaa = { enabled: true, users: [] };
    var u = dev.aaa.users.filter(function (x) { return x.name === name; })[0];
    if (!u) { u = { name: name, password: null, level: 0, serviceType: 'telnet', cw: true }; dev.aaa.users.push(u); }
    u.cw = true;
    return ok([]);
  }
  function curUser(dev) { var n = dev.cli.xctx && dev.cli.xctx.name; return (dev.aaa.users || []).filter(function (x) { return x.name === n; })[0]; }
  function userLine(dev, k, t) { var b = VX.blk(dev, 'luser|' + dev.cli.xctx.name); VX.put(b.sub, k, ' ' + t); }

  /* ======================= 命令表 ======================= */
  // [视图正则 或 null(任意), 命令正则, 处理] —— 处理返回 结果对象 或 VRP 命令数组（逐条落地）
  var T = [];
  function c(v, re, fn) { T.push({ v: v, re: re, fn: fn }); }
  function store(v, re, key) { c(v, re, function (dev, m, line) { VX.putG(dev, key ? key(m, line) : line, line); return ok([]); }); }
  function storeIf(re, key) {
    c(IFV, re, function (dev, m, line) {
      var n = VX.curIfName(dev); if (!n) return err('wrong');
      VX.putIf(dev, n, key ? key(m, line) : line, line); return ok([]);
    });
  }
  var SYS = /^system-view$/, USER = /^user-view$/;

  /* ---- 用户视图：查看 / 维护 ---- */
  c(null, /^(display|dis) lldp neighbor-information( list)?$/i, function () { return ['display lldp neighbor brief']; });
  c(null, /^(display|dis) dhcp server ip-in-use$/i, function (dev) {
    var r = vx(dev, 'display ip pool');
    return ok(['IP address       Client identifier/    Lease expiration      Type', '                 Hardware address'].concat((r.lines || []).filter(function (l) { return /\d+\.\d+\.\d+\.\d+/.test(l) && /bind|static|auto|Used|used/i.test(l); })));
  });
  c(null, /^(display|dis) dhcp server (pool|statistics)( .*)?$/i, function (dev, m) { return [m[2] === 'pool' ? 'display ip pool' : 'display dhcp server statistics']; });
  c(null, /^(display|dis) link-aggregation (summary|verbose|member-port)( .*)?$/i, function () { return ['display eth-trunk']; });
  c(null, /^(display|dis) vlan brief$/i, function () { return ['display vlan']; });
  c(null, /^(display|dis) ip interface brief$/i, function () { return ['display ip interface brief']; });
  c(null, /^(display|dis) (ospf peer|ospf)( verbose)?$/i, function () { return ['display ospf peer brief']; });
  c(null, /^(display|dis) ospf (lsdb|interface|routing)( .*)?$/i, function (dev, m) { return ['display ospf ' + m[2]]; });
  c(null, /^(display|dis) rip( \d+)?( route)?$/i, function (dev, m) { return ['display rip ' + ((m[2] || ' 1').trim()) + (m[3] ? ' route' : '')]; });
  c(null, /^(display|dis) vrrp( verbose| brief)?$/i, function () { return ['display vrrp brief']; });
  c(null, /^(display|dis) (packet-filter|acl) (all|\d+)$/i, function (dev, m) { return ['display acl ' + m[3]]; });
  c(null, /^(display|dis) local-user$/i, function (dev) {
    var us = (dev.aaa && dev.aaa.users) || [];
    var out = ['Device management user ' + (us[0] ? us[0].name : '') + ':'];
    out = [];
    us.forEach(function (u) { out.push('Device management user ' + u.name + ':', '  State:                     Active', '  Service type:              ' + String(u.serviceType || 'telnet').toUpperCase().replace(/ /g, '/'), '  User group:                system', '  Bind attributes:', '  Authorization attributes:', '    Work directory:          flash:', '    User role list:          ' + (u.role || 'network-operator'), ''); });
    out.push('Total ' + us.length + ' local users matched.');
    return ok(out);
  });
  c(null, /^ssh2 (\S+)( .*)?$/i, function (dev, m) { return ['stelnet ' + m[1]]; });
  c(null, /^save force$/i, function () { return ['save']; });
  c(null, /^reset saved-configuration$/i, function () { return ['reset saved-configuration']; });

  /* ---- 系统视图 ---- */
  store(SYS, /^stp global enable$/i, function () { return 'stp global enable'; });
  c(SYS, /^undo stp global enable$/i, function (dev) { VX.X(dev).g = VX.X(dev).g.filter(function (e) { return e.k !== 'stp global enable'; }); return ok([]); });
  c(SYS, /^lldp global enable$/i, function () { return ['lldp enable']; });
  c(SYS, /^undo lldp global enable$/i, function () { return ['undo lldp enable']; });
  c(SYS, /^dhcp server ip-pool (\S+)$/i, function (dev, m) { return ['ip pool ' + m[1]]; });
  c(SYS, /^undo dhcp server ip-pool (\S+)$/i, function (dev, m) { return ['undo ip pool ' + m[1]]; });
  store(SYS, /^dhcp server forbidden-ip (\S+)( \S+)?$/i, function (m) { return 'dhcp server forbidden-ip|' + m[1]; });
  c(SYS, /^ssh server enable$/i, function () { return ['stelnet server enable']; });
  c(SYS, /^undo ssh server enable$/i, function () { return ['undo stelnet server enable']; });
  c(SYS, /^public-key local create (rsa|dsa|ecdsa)( .*)?$/i, function () { return ['rsa local-key-pair create']; });
  c(SYS, /^local-user (\S+)( class (manage|network))?$/i, function (dev, m) { return enterUser(dev, m[1], m[3]); });
  c(SYS, /^undo local-user (\S+)( class (manage|network))?$/i, function (dev, m) {
    if (dev.aaa) dev.aaa.users = (dev.aaa.users || []).filter(function (u) { return u.name !== m[1]; });
    delete VX.X(dev).blk['luser|' + m[1]]; return ok([]);
  });
  c(SYS, /^(line|user-interface) vty (\d+)( (\d+))?$/i, function (dev, m) { return ['user-interface vty ' + m[2] + (m[4] ? ' ' + m[4] : '')]; });
  c(SYS, /^(line|user-interface) (console|con|aux) (\d+)$/i, function (dev, m) { return ['user-interface console ' + m[3]]; });
  c(SYS, /^line class (vty|console|aux)$/i, function (dev, m) {
    VX.blk(dev, 'lcls|' + m[1], 'line class ' + m[1].toLowerCase(), 85);
    return VX.enterX(dev, 'cwlcls', 'line-class-' + m[1].toLowerCase(), { cls: m[1].toLowerCase() });
  });
  c(SYS, /^acl (advanced|basic|mac) (\d+)( match-order (auto|config))?$/i, function (dev, m) { return ['acl ' + m[2]]; });
  c(SYS, /^acl (advanced|basic) name (\S+)$/i, function (dev, m) { return ['acl name ' + m[2] + ' ' + (/adv/i.test(m[1]) ? 'advance' : 'basic')]; });
  c(SYS, /^acl number (\d+)( name \S+)?$/i, function (dev, m) { return ['acl ' + m[1]]; });
  c(SYS, /^mac-address timer aging (\d+)$/i, function (dev, m) { return ['mac-address aging-time ' + m[1]]; });
  c(SYS, /^mac-address timer no-aging$/i, function () { return ['mac-address aging-time 0']; });
  store(SYS, /^port-isolate group (\d+)$/i, function (m) { return 'port-isolate group|' + m[1]; });
  store(SYS, /^loopback-detection global enable( vlan .+)?$/i, function () { return 'loopback-detection global enable'; });
  store(SYS, /^irf member \d+ priority \d+$/i);
  store(SYS, /^password-recovery enable$/i, function () { return 'password-recovery'; });
  c(SYS, /^undo password-recovery enable$/i, function (dev) { VX.putG(dev, 'password-recovery', 'undo password-recovery enable'); return ok([]); });
  c(SYS, /^stp mode (stp|rstp|mstp|pvst)$/i, function (dev, m) { return [m[1].toLowerCase() === 'pvst' ? 'stp mode mstp' : 'stp mode ' + m[1].toLowerCase()]; });
  c(SYS, /^stp (instance \d+ )?root (primary|secondary)$/i, function (dev, m) { return ['stp ' + (m[1] || '') + 'root ' + m[2]]; });
  c(SYS, /^stp (instance \d+ )?priority (\d+)$/i, function (dev, m) { return ['stp ' + (m[1] || '') + 'priority ' + m[2]]; });
  c(SYS, /^ip route-static (\S+) (\S+) (null ?0)( preference \d+)?$/i, function (dev, m) { return ['ip route-static ' + m[1] + ' ' + m[2] + ' NULL0' + (m[4] || '')]; });
  c(SYS, /^info-center loghost (\S+)( .*)?$/i, function (dev, m) { return ['info-center loghost ' + m[1]]; });
  c(SYS, /^snmp-agent sys-info version (v1|v2c|v3|all)( .*)?$/i, function (dev, m) { return ['snmp-agent sys-info version ' + m[1]]; });
  c(SYS, /^snmp-agent community (read|write) (simple |cipher )?(\S+)( .*)?$/i, function (dev, m) { return ['snmp-agent community ' + m[1] + ' ' + m[3]]; });
  c(SYS, /^ntp-service unicast-server (\S+)( .*)?$/i, function (dev, m) { return ['ntp-service unicast-server ' + m[1]]; });
  store(SYS, /^ntp-service enable$/i, function () { return 'ntp-service enable'; });
  store(SYS, /^clock protocol (ntp|none)( .*)?$/i, function () { return 'clock protocol'; });
  c(SYS, /^dhcp snooping enable$/i, function () { return ['dhcp snooping enable']; });
  c(SYS, /^vlan (\d+) to (\d+)$/i, function (dev, m) { return ['vlan batch ' + m[1] + ' to ' + m[2]]; });

  /* ---- 接口视图 ---- */
  c(IFV, /^port-isolate enable( group (\d+))?$/i, function (dev, m) { return ['port-isolate enable']; });
  c(IFV, /^packet-filter (\d+|name \S+) (inbound|outbound)$/i, function (dev, m) { return ['traffic-filter ' + m[2] + ' acl ' + m[1].replace(/^name /, 'name ')]; });
  c(IFV, /^undo packet-filter (\d+) (inbound|outbound)$/i, function (dev, m) { return ['undo traffic-filter ' + m[2]]; });
  storeIf(/^broadcast-suppression (\d+|pps \d+|kbps \d+)$/i, function () { return 'broadcast-suppression'; });
  storeIf(/^multicast-suppression (\d+|pps \d+|kbps \d+)$/i, function () { return 'multicast-suppression'; });
  // R15：H3C 成员口 LACP 被动模式与短超时（Comware 7 二层链路聚合命令参考：lacp mode passive、lacp period short；协商效果留给下一片）
  c(IFV, /^lacp mode passive$/i, function (dev, m, line) {
    var n = VX.curIfName(dev); if (!n) return err('wrong');
    VX.putIf(dev, n, 'lacp|mode', line);
    // 记到端口上，NEX_AGG.memberUp 按 LACP 协商判（两端 passive 不成组）
    (dev.ports || []).forEach(function (p) { if (p.name === n) p.lacpRole = 'passive'; });
    return ok([]);
  });
  storeIf(/^lacp period short$/i, function () { return "lacp|period"; });
  storeIf(/^unicast-suppression (\d+|pps \d+|kbps \d+)$/i, function () { return 'unicast-suppression'; });
  storeIf(/^loopback-detection enable( vlan .+)?$/i, function () { return 'loopback-detection'; });
  storeIf(/^loopback-detection action (block|no-learning|shutdown)$/i, function () { return 'loopback-detection action'; });
  c(IFV, /^dhcp snooping trust$/i, function () { return ['dhcp snooping trusted']; });
  c(IFV, /^dhcp select server$/i, function () { return ['dhcp select global']; });
  c(IFV, /^dhcp relay server-address (\S+)$/i, function (dev, m) {
    var r1 = vx(dev, 'dhcp select relay'); if ((r1.lines || []).some(function (l) { return /^Error/.test(l); })) return r1;
    return ['dhcp relay server-ip ' + m[1]];
  });
  c(IFV, /^vrrp vrid (\d+) preempt-mode delay (\d+)$/i, function (dev, m) { return ['vrrp vrid ' + m[1] + ' preempt-mode timer delay ' + m[2]]; });
  c(IFV, /^vrrp vrid (\d+) track interface (\S+) reduced (\d+)$/i, function (dev, m) { return ['vrrp vrid ' + m[1] + ' track interface ' + H3.ifName(m[2]) + ' reduced ' + m[3]]; });
  c(IFV, /^stp edged-port( enable)?$/i, function () { return ['stp edged-port enable']; });
  c(IFV, /^undo stp edged-port( enable)?$/i, function () { return ['undo stp edged-port enable']; });
  c(IFV, /^port hybrid vlan ([\d ]+(?:to [\d ]+)*) (untagged|tagged)$/i, function (dev, m) { return ['port hybrid ' + m[2].toLowerCase() + ' vlan ' + m[1].trim()]; });
  c(IFV, /^link-aggregation mode (dynamic|static)$/i, function (dev, m) { return [m[1].toLowerCase() === 'dynamic' ? 'mode lacp' : 'mode manual load-balance']; });
  // Comware 7：成员口退出聚合组（undo port link-aggregation group）
  c(IFV, /^undo port link-aggregation group$/i, function () { return ["undo eth-trunk"]; });
  c(IFV, /^broadcast-suppression$/i, function () { return err('incomplete'); });
  c(IFV, /^ospf (cost|timer hello|timer dead|network-type) (.+)$/i, function (dev, m) { return ['ospf ' + m[1] + ' ' + m[2]]; });
  c(IFV, /^ospf authentication-mode (md5|hmac-md5) (\d+) (plain|cipher) (\S+)$/i, function (dev, m) { return ['ospf authentication-mode ' + m[1] + ' ' + m[2] + ' cipher ' + m[4]]; });

  /* ---- OSPF 区域 / RIP ---- */
  c(/^ospf-area-view$/, /^authentication-mode (md5|hmac-md5)( (\d+) (plain|cipher) (\S+))?$/i, function (dev, m) { return ['authentication-mode ' + m[1] + (m[2] ? ' ' + m[3] + ' cipher ' + m[5] : '')]; });
  c(/^ospf-area-view$/, /^authentication-mode simple (plain|cipher) (\S+)$/i, function (dev, m) { return ['authentication-mode simple cipher ' + m[2]]; });

  /* ---- 地址池视图 ---- */
  c(/^pool-view$/, /^network (\S+) (\d{1,2})$/i, function (dev, m) { return ['network ' + m[1] + ' mask ' + NE.prefixToMask(+m[2])]; });
  c(/^pool-view$/, /^forbidden-ip (\S+)( (\S+))?$/i, function (dev, m) { return ['excluded-ip-address ' + m[1] + (m[3] ? ' ' + m[3] : '')]; });
  c(/^pool-view$/, /^expired (day (\d+)( hour \d+)?( minute \d+)?|unlimited)$/i, function (dev, m) { return [m[2] ? 'lease day ' + m[2] : 'lease unlimited']; });
  c(/^pool-view$/, /^gateway-list (.+)$/i, function (dev, m) { return ['gateway-list ' + m[1]]; });
  c(/^pool-view$/, /^dns-list (.+)$/i, function (dev, m) { return ['dns-list ' + m[1]]; });
  c(/^pool-view$/, /^static-bind ip-address (\S+)( mask \S+)? (hardware-address|client-identifier) (\S+)$/i, function (dev, m) { return ['static-bind ip-address ' + m[1] + ' mac-address ' + m[4]]; });

  /* ---- 登录线路（line vty → VRP user-interface） ---- */
  var VTY = /^vty-view$/;
  c(VTY, /^authentication-mode (scheme|password|none)$/i, function (dev, m) { return ['authentication-mode ' + ({ scheme: 'aaa', password: 'password', none: 'none' })[m[1].toLowerCase()]]; });
  c(VTY, /^set authentication password (simple|cipher|hash) (\S+)$/i, function (dev, m) { return ['set authentication password cipher ' + m[2]]; });
  c(VTY, /^user-role (network-admin|network-operator|level-\d+)$/i, function (dev, m) { var lv = /admin/.test(m[1]) ? 15 : /level-(\d+)/.test(m[1]) ? +RegExp.$1 : 1; return ['user privilege level ' + lv]; });
  c(VTY, /^protocol inbound (ssh|telnet|all)$/i, function (dev, m) { return ['protocol inbound ' + m[1].toLowerCase()]; });
  c(VTY, /^idle-timeout (\d+)( \d+)?$/i, function (dev, m) { return ['idle-timeout ' + m[1]]; });

  /* ---- local-user 视图 ---- */
  var LU = /^x-cwuser$/;
  c(LU, /^password (simple|cipher|hash) (\S+)$/i, function (dev, m) { var u = curUser(dev); u.password = m[2]; userLine(dev, 'pw', 'password hash $h$6$' + btoa(m[2]).replace(/=/g, '') + '=='); return ok([]); });
  c(LU, /^service-type ((ssh|telnet|terminal|http|https|ftp)( (ssh|telnet|terminal|http|https|ftp))*)$/i, function (dev, m) { var u = curUser(dev); u.serviceType = m[1].toLowerCase(); userLine(dev, 'svc', 'service-type ' + m[1].toLowerCase()); return ok([]); });
  c(LU, /^authorization-attribute user-role (\S+)$/i, function (dev, m) { var u = curUser(dev); u.role = m[1]; u.level = /admin/.test(m[1]) ? 15 : /level-(\d+)/.test(m[1]) ? +RegExp.$1 : 1; userLine(dev, 'role', 'authorization-attribute user-role ' + m[1]); return ok([]); });
  c(LU, /^state (active|block)$/i, function (dev, m) { userLine(dev, 'state', 'state ' + m[1]); return ok([]); });
  /* ---- line class 视图（只记配置） ---- */
  c(/^x-cwlcls$/, /^(user-role \S+|authentication-mode (scheme|password|none)|idle-timeout \d+( \d+)?|protocol inbound \S+)$/i, function (dev, m, line) { var b = VX.blk(dev, 'lcls|' + dev.cli.xctx.cls); VX.put(b.sub, line.split(' ')[0], ' ' + line); return ok([]); });

  function lookup(dev, line) {
    var v = view(dev);
    for (var i = 0; i < T.length; i++) {
      var e = T[i];
      if (e.v && !e.v.test(v)) continue;
      var m = e.re.exec(line); if (m) return { e: e, m: m };
    }
    return null;
  }

  /* ======================= 回显换回 Comware 写法 ======================= */
  var MAP = [
    [/^ traffic-filter (inbound|outbound) acl (\S+)$/, ' packet-filter $2 $1'], [/^user-interface vty /, 'line vty '], [/^user-interface con(sole)? /, 'line console '],
    [/^ip pool (\S+)$/, 'dhcp server ip-pool $1'], [/^ excluded-ip-address /, ' forbidden-ip '], [/^ lease day (\d+)( hour \d+ minute \d+)?$/, ' expired day $1'],
    [/^stelnet server enable$/, 'ssh server enable'], [/^lldp enable$/, 'lldp global enable'], [/^mac-address aging-time (\d+)$/, 'mac-address timer aging $1'],
    [/^ dhcp snooping trusted$/, ' dhcp snooping trust'], [/^ dhcp select global$/, ' dhcp select server'], [/^ dhcp relay server-ip /, ' dhcp relay server-address '],
    [/^ authentication-mode aaa$/, ' authentication-mode scheme'], [/^ user privilege level 15$/, ' user-role network-admin'], [/^ vrrp vrid (\d+) preempt-mode timer delay /, ' vrrp vrid $1 preempt-mode delay '],
    [/^ mode lacp(-static)?$/, ' link-aggregation mode dynamic'], [/^ port hybrid (untagged|tagged) vlan (.+)$/, ' port hybrid vlan $2 $1'], [/^ network (\S+) mask (\S+)$/, function (m) { return ' network ' + m[1] + ' mask ' + m[2]; }]
  ];
  function aclKind(n) { n = +n; return n >= 2000 && n < 3000 ? 'basic' : n >= 3000 && n < 4000 ? 'advanced' : n >= 4000 && n < 5000 ? 'mac' : 'number'; }
  function toCW(dev, lines) {
    var cwUsers = {}; ((dev.aaa && dev.aaa.users) || []).forEach(function (u) { if (u.cw) cwUsers[u.name] = 1; });
    var out = [];
    (lines || []).forEach(function (l) {
      if (typeof l !== 'string' || /^#\s*备注|^\/\//.test(l)) { out.push(l); return; }
      var m;
      if ((m = /^ local-user (\S+) /.exec(l)) && cwUsers[m[1]]) return;
      if ((m = /^acl (?:number )?(\d+)( .*)?$/.exec(l))) { out.push('acl ' + aclKind(m[1]) + ' ' + m[1] + (m[2] || '')); return; }
      // Comware 7 display current-configuration 每个 VLAN 单独一段（vlan 10 / # / vlan 20），不用 vlan batch
      if ((m = /^vlan batch (.+)$/.exec(l))) {
        var ids = [], t = m[1].split(' ');
        for (var q = 0; q < t.length; q++) { if (t[q + 1] === 'to') { for (var v = +t[q]; v <= +t[q + 2]; v++) ids.push(v); q += 2; } else ids.push(+t[q]); }
        ids.forEach(function (v, k) { if (k) out.push('#'); out.push('vlan ' + v); });
        return;
      }
      // Comware 缺省就是 access 口，真机配置里不显示 port link-type access
      if (l === ' port link-type access') return;
      // Trunk：Comware 配置里放行列表带上缺省的 VLAN 1（port trunk permit vlan 1 10 20）；去掉 VLAN 1 时写 undo port trunk permit vlan 1
      if (l === ' undo port trunk allow-pass vlan 1') { out.push(' undo port trunk permit vlan 1'); out.__noV1 = true; return; }
      if ((m = /^ port trunk (?:allow-pass|permit) vlan (.+)$/.exec(l))) { out.push(' port trunk permit vlan ' + (m[1] === '2 to 4094' && !out.__noV1 ? 'all' : (out.__noV1 ? '' : '1 ') + m[1])); out.__noV1 = false; return; }
      if (/^interface /.test(l)) out.__noV1 = false;
      l = l.replace(/\bVlanif(\d+)/g, 'Vlan-interface$1').replace(/\bEth-Trunk(\d+)/g, 'Bridge-Aggregation$1')
        .replace(/^ port default vlan (\d+)$/, ' port access vlan $1').replace(/^ eth-trunk (\d+)$/, ' port link-aggregation group $1')
        .replace(/^ undo portswitch$/, ' port link-mode route').replace(/^ stp edged-port enable$/, ' stp edged-port')
        .replace(/^ port trunk allow-pass vlan /, ' port trunk permit vlan ').replace(/^vlan batch /, 'vlan ');
      for (var i = 0; i < MAP.length; i++) {
        var mm = MAP[i][0].exec(l);
        if (mm) { l = typeof MAP[i][1] === 'function' ? MAP[i][1](mm) : l.replace(MAP[i][0], MAP[i][1]); break; }
      }
      out.push(l);
    });
    // 整份配置（含 sysname）时补上 vlan 1 段：Comware 真机配置里总有 vlan 1
    var si = out.findIndex(function (x) { return /^sysname /.test(x); });
    if (si >= 0 && si < 3 && out.indexOf('vlan 1') < 0) {
      var h = si + 1; if (out[h] === '#') h++;
      out.splice(h, 0, 'vlan 1', '#');
    }
    return out;
  }
  /* ping 回显改成 Comware 写法：56 bytes from x: icmp_seq=0 ttl=255 time=2.000 ms */
  function cwPing(lines) {
    var out = [], dst = '', times = [], sent = 0, recv = 0;
    (lines || []).forEach(function (l) {
      if (typeof l !== 'string') { out.push(l); return; }
      var m;
      if ((m = /^\s*PING (\S+): (\d+) data bytes/.exec(l))) { dst = m[1]; out.push('Ping ' + dst + ' (' + dst + '): 56 data bytes, press CTRL+C to break'); return; }
      if ((m = /^\s*Reply from (\S+): bytes=(\d+) Sequence=(\d+) ttl=(\d+) time=(\d+) ms/.exec(l))) { times.push(+m[5]); out.push(m[2] + ' bytes from ' + m[1] + ': icmp_seq=' + (m[3] - 1) + ' ttl=' + m[4] + ' time=' + (+m[5]).toFixed(3) + ' ms'); return; }
      if (/^\s*Request time out/.test(l)) { out.push('Request time out'); return; }
      if ((m = /^\s*--- (\S+) ping statistics ---/.exec(l))) { out.push('--- Ping statistics for ' + m[1] + ' ---'); return; }
      if ((m = /^\s*(\d+) packet\(s\) transmitted/.exec(l))) { sent = +m[1]; return; }
      if ((m = /^\s*(\d+) packet\(s\) received/.exec(l))) { recv = +m[1]; return; }
      if ((m = /^\s*([\d.]+)% packet loss/.exec(l))) { out.push(sent + ' packet(s) transmitted, ' + recv + ' packet(s) received, ' + (+m[1]).toFixed(1) + '% packet loss'); return; }
      if (/^\s*round-trip/.test(l)) {
        if (times.length) { var mn = Math.min.apply(null, times), mx = Math.max.apply(null, times), av = times.reduce(function (a, b) { return a + b; }, 0) / times.length;
          var sd = Math.sqrt(times.reduce(function (a, b) { return a + (b - av) * (b - av); }, 0) / times.length);
          out.push('round-trip min/avg/max/std-dev = ' + [mn, av, mx, sd].map(function (x) { return x.toFixed(3); }).join('/') + ' ms'); }
        return;
      }
      out.push(l);
    });
    return out;
  }
  /* 语义类报错：VRP 是 “Error: xxx”，Comware 不带 Error: 前缀，用自己的说法 */
  var CW_RE = /^Error: (.+)$/;
  var CW_MSG = {
    'OSPF is not enabled.': 'The OSPF process does not exist.',
    'RIP is not enabled.': 'The RIP process does not exist.',
    'The ACL does not exist.': 'The ACL does not exist.',
    'The VLAN does not exist.': 'The VLAN does not exist.',
    // 知了社区 S3100V2 / S3110 实测原文
    'The default VLAN cannot be deleted.': 'Error: Can\'t delete default VLAN.',
    // 知了社区 Comware 7 实测原文（网络号 / 广播地址 / 掩码不对）
    'The specified IP address is invalid.': 'Invalid IP address or subnet mask!',
    'The IP pool does not exist.': 'The DHCP address pool does not exist.',
    'IPv6 is not enabled.': 'IPv6 is not enabled on the interface.',
    'Can not connect to the remote host.': 'Failed to connect to the remote host!',
    // Comware 原文（H3C 手册 / 知了社区）：同网段冲突、地址不可达
    'The specified address conflicts with another address.': 'This subnet overlaps with another interface!',
    'Failed to connect to the remote host.': 'Failed to connect to the remote host!',
    'Connection lost.': 'The connection was closed by the remote host!',
    'Authentication fail.': 'AAA authentication failed.',
    'The user is not allowed to use telnet service.': 'The user is not authorized to use the Telnet service.',
    'The saved configuration file does not exist.': 'The startup configuration file does not exist.',
    'This is a layer 2 switch, RIP is not supported.': 'RIP is not supported on this device.',
    'The sub-interface is not supported on a layer 2 switch.': 'Subinterfaces are not supported on Layer 2 Ethernet interfaces.',
    'The interface does not exist.': 'The interface does not exist.'
  };
  function cwText(msg) {
    return msg.replace(/^ACL (\d+) does not exist\.$/, 'ACL $1 does not exist.')
      .replace(/^The interface Vlanif(\d+) does not exist\.$/, 'Vlan-interface$1 does not exist.')
      .replace(/^The interface Eth-Trunk(\d+) does not exist\.$/, 'Bridge-Aggregation$1 does not exist.')
      .replace(/^Eth-Trunk(\d+) does not exist\.$/, 'Bridge-Aggregation$1 does not exist.')
      .replace(/Vlanif(\d+)/g, 'Vlan-interface$1').replace(/Eth-Trunk(\d+)/g, 'Bridge-Aggregation$1')
      .replace(/^Please (.+)$/, 'Please $1');
  }
  function cwErr(lines, dev) {
    var out = (lines || []).map(function (l) {
      if (typeof l !== 'string') return l;
      // telnet 连不上：Comware 是 Press CTRL+K to abort + Can't connect to the remote host!（H3C 命令手册 telnet 示例）
      if (/^\s*Press CTRL_\] to quit telnet mode$/.test(l)) return 'Press CTRL+K to abort';
      if (/^\s*Error: Can't connect to the remote host$/.test(l)) return "Can't connect to the remote host!";
      if (/^\s+Trying \S+ \.\.\.$/.test(l)) return l.trim();
      return l.replace(/^Error: Unrecognized command found at '\^' position\.$/, '% Unrecognized command found at \'^\' position.')
        .replace(/^Error: Wrong parameter found at '\^' position\.$/, '% Wrong parameter found at \'^\' position.')
        .replace(/^Error: Incomplete command found at '\^' position\.$/, '% Incomplete command found at \'^\' position.')
        .replace(/^Error: Too many parameters found at '\^' position\.$/, '% Too many parameters found at \'^\' position.')
        .replace(/^Error: Ambiguous command found at '\^' position\.$/, '% Ambiguous command found at \'^\' position.')
        .replace(CW_RE, function (all, msg) { return CW_MSG[msg] || cwText(msg); });
    });
    // save 提示与结果按 Comware 7 原文（H3C 基础配置手册 save 示例）；文件名一问模拟器省略，直接存 flash:/startup.cfg
    for (var z = 0; z + 1 < out.length; z++) if (out[z] === 'The current configuration will be written to the device.' && out[z + 1] === 'Are you sure to continue? (y/n)[n]:') out.splice(z, 2, 'The current configuration will be written to the device. Are you sure? [Y/N]:');
    for (var z2 = 0; z2 < out.length; z2++) {
      if (out[z2] === 'Now saving the current configuration to the slot 0.') out[z2] = 'Validating file. Please wait...';
      if (/^Info: Please input the file name\(\*\.cfg, \*\.zip\)\[[^\]]*\]:$/.test(out[z2])) out.splice(z2, 1, 'Please input the file name(*.cfg)[flash:/' + ((dev && dev.nextStartup) || 'startup.cfg') + ']', '(To leave the existing filename unchanged, press the enter key):');
      if (out[z2] === 'Save the configuration successfully.') out[z2] = 'Saved the current configuration to mainboard device successfully.';
    }
    // Comware 顺序是 Trying 在前、Press CTRL+K 在后
    for (var q = 0; q + 1 < out.length; q++) if (out[q] === 'Press CTRL+K to abort' && /^Trying /.test(out[q + 1])) { var t = out[q]; out[q] = out[q + 1]; out[q + 1] = t; }
    return out;
  }

  /* ======================= 入口 ======================= */
  NE.execute = function (dev, rawLine) {
    if (!isH3C(dev) || dev.__vrp || (dev.fs && dev.fs.editing)) return prev.apply(this, arguments);
    var line = String(rawLine == null ? '' : rawLine).replace(/\s+/g, ' ').trim();
    // 待答提示（save 确认、文件名等）的回应也按 Comware 原文改写
    if (dev.cli && dev.cli.pending) { var pr = Object.assign({}, vx(dev, rawLine)); pr.lines = cwErr(pr.lines, dev); return pr; }
    // display 带 | include / begin / exclude
    var pipe = null, pm = line.match(/^(.*?)\s*\|\s*(include|exclude|begin|in|ex|be)\s+(.+)$/i);
    if (pm && /^(display|dis)\b/i.test(pm[1])) { line = pm[1]; pipe = { k: pm[2].charAt(0).toLowerCase(), re: new RegExp(pm[3].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }; }
    var res, hit = line ? lookup(dev, line) : null, prevView = view(dev), vrpFirst = null;
    if (hit) {
      var r = hit.e.fn(dev, hit.m, line);
      if (Array.isArray(r)) vrpFirst = r[r.length - 1];
      if (Array.isArray(r)) {
        var lines = [], last = null;
        for (var i = 0; i < r.length; i++) { last = vx(dev, r[i]); lines = lines.concat(last.lines || []); if (last.failed) break; }
        res = Object.assign({}, last || {}); res.lines = lines;
      } else res = r;
    } else {
      vrpFirst = H3.translateCmd(line)[0];
      res = vx(dev, H3.translateCmd(line).length === 1 ? H3.translateCmd(line)[0] : line);
      if (H3.translateCmd(line).length > 1) {
        var ls = [], lr = null; H3.translateCmd(line).forEach(function (x) { lr = vx(dev, x); ls = ls.concat(lr.lines || []); });
        res = Object.assign({}, lr); res.lines = ls;
      }
    }
    res = Object.assign({}, res);
    // 配置命令记日志（发往 info-center loghost），和华为一样
    if (VX.sendSyslog && dev.cli && dev.cli.view !== 'user-view' && line && !/^(display|dis|quit|return|ping|tracert)\b/i.test(line) && !(res.lines || []).some(function (l) { return /^(Error|%)/.test(l); })) {
      try { VX.sendSyslog(dev, 'SHELL/5/SHELL_CMD: -Line=vty0-IPAddr=**-User=**; Command is ' + line); } catch (e) {}
    }
    if (/^(display|dis)\b/i.test(line)) res.lines = toCW(dev, res.lines);
    if (/^ping\b/i.test(line)) res.lines = cwPing(res.lines);
    // 语义报错去掉 Error: 前缀后，靠 failed 标记告诉导入 / 测试“这条没生效”
    if ((res.lines || []).some(function (l) { return typeof l === 'string' && /^Error: /.test(l); })) res.failed = true;
    res.lines = cwErr(res.lines, dev);
    // 中文备注（默认开）：先按 H3C 原写法找，找不到再按落地的华为写法找
    var NX = root.NEX;
    if (NX && NX.notesOn && NX.noteFor && line && !res.failed && !/\?$/.test(line) && !/^(y|n|yes|no)$/i.test(line) && !(dev.cli && dev.cli.pending)
      && !(res.lines || []).some(function (l) { return typeof l === 'string' && (/^# 备注/.test(l) || /^%/.test(l)); })) {
      // 先按落地的华为写法找（语义准确），再按 H3C 原写法找：H3C 原写法常被前缀误配到别的命令（如 port trunk permit 配成 port-group）
      var nt = (vrpFirst && vrpFirst !== line ? NX.noteFor(vrpFirst, prevView) : '') || NX.noteFor(line, prevView);
      if (nt) res.lines = (res.lines || []).concat(['# 备注：' + nt]);
    }
    if (pipe) {
      var L = res.lines.filter(function (l) { return !/^# 备注/.test(l); }), keep = [], on = false;
      if (pipe.k === 'i') keep = L.filter(function (l) { return pipe.re.test(l); });
      else if (pipe.k === 'e') keep = L.filter(function (l) { return !pipe.re.test(l); });
      else L.forEach(function (l) { if (!on && pipe.re.test(l)) on = true; if (on) keep.push(l); });
      res.lines = keep;
    }
    return res;
  };

  root.NEX_COMWARE = { toCW: toCW, table: T, vx: vx };
})(window);
