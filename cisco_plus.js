/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：思科命令补全（Cisco Plus）
 * ------------------------------------------------------------
 * 在 hark_cisco.js 之上补命令：每条命令用 addCmd 注册写法，处理函数改共用数据模型
 * （转发、路由、ACL、NAT、IPsec 由引擎计算），配置用 inject 插回 show running-config。
 * 新增的子模式统一用 mode 'xm'（c.xm 子模式名，c.xsuffix 提示符后缀）。
 */
(function (root) {
  'use strict';
  var NE = root.NE, CS = root.NEX_CISCO, VX = root.NEX_VRPX;
  if (!NE || !CS || !CS.addCmd) return;
  var R = CS._R, H = CS.h, add = CS.addCmd;
  var ok = H.ok, bad = H.bad;
  function C(dev) { return dev.cisco; }
  function X(dev) { var c = C(dev); return c.x || (c.x = { g: [], ifc: {}, sec: {} }); }
  function put(list, k, t) { for (var i = 0; i < list.length; i++) if (list[i].k === k) { list[i].t = t; return; } list.push({ k: k, t: t }); }
  function drop(list, k) { for (var i = list.length - 1; i >= 0; i--) if (list[i].k === k || list[i].k.indexOf(k + '|') === 0) list.splice(i, 1); }
  function putG(dev, k, t) { put(X(dev).g, k, t); }
  function putSec(dev, head, k, t) { var s = X(dev).sec; put(s[head] = s[head] || [], k, t); }
  function dropSec(dev, head, k) { var s = X(dev).sec[head]; if (s) drop(s, k); }
  function isIp(s) { return /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(String(s || '')); }
  function m2l(m) { return NE.maskToPrefix(m); }
  function vrp(dev, cmds) { return H.vrp(dev, cmds); }
  function curIfNames(dev) {
    var c = C(dev);
    if (c.mode === 'range' || c.mode === 'pc') return (c.rangeList || []).slice();
    if (c.mode === 'svi') return ['Vlanif' + c.svi];
    if (c.mode === 'subif') return [c.ifName + '.' + c.sub];
    if (c.mode === 'if') return [c.ifName];
    return [];
  }
  function ifHead(dev, name) { return 'interface ' + H.cName(dev, name); }
  function putIf(dev, k, t) {
    var c = C(dev);
    if (c.mode === 'pc') { putSec(dev, 'interface Port-channel' + c.pcId, k, ' ' + t); return; }
    curIfNames(dev).forEach(function (n) { putSec(dev, ifHead(dev, n), k, ' ' + t); });
  }
  function enterX(dev, xm, suffix, ctx, nested) {
    var c = C(dev);
    if (nested && c.mode === 'xm') c.xparent = { xm: c.xm, xsuffix: c.xsuffix, xctx: c.xctx };
    else c.xparent = null;
    c.mode = 'xm'; c.xm = xm; c.xsuffix = suffix; c.xctx = ctx || {};
    return ok([]);
  }
  var XMODES = [];
  function xmode(name) { if (XMODES.indexOf(name) < 0) { XMODES.push(name); add('all', 'xm-' + name, 'exit', 'exit', '退回上一级模式'); add('all', 'xm-' + name, 'end', 'end', '直接回到特权模式'); add('all', 'xm-' + name, 'do <rest>', 'do', '在配置模式里执行特权模式命令'); } return 'xm-' + name; }
  var n = 0;
  /** 注册一条命令：d 系列、m 模式、p 写法、note 备注、fn 处理函数(dev, args, toks, line) */
  function cmd(d, m, p, note, fn) { var a = 'xp' + (++n); R[a] = fn; add(d, m, p, a, note); }
  var EXEC = 'user,priv', PRIV = 'priv', CFG = 'config', IFM = 'if,range', IFR = 'if,subif', ALLIF = 'if,subif,range';

  /* ======================= 配置回显注入 ======================= */
  function inject(dev, body) {
    var x = C(dev).x, out = body.slice();
    if (!x) return out;
    // 已有的段里补行：找到段首，插到段尾（下一个 ! 或不缩进的行前）
    Object.keys(x.sec).forEach(function (head) {
      var lines = x.sec[head].map(function (e) { return e.t; }); if (!lines.length) return;
      var i = out.indexOf(head);
      if (i < 0) {
        var at = out.lastIndexOf('line con 0'); if (at < 0) at = out.lastIndexOf('end'); if (at < 0) at = out.length;
        Array.prototype.splice.apply(out, [at, 0].concat([head], lines.filter(function (l) { return l !== ''; }), ['!'])); return;
      }
      var j = i + 1; while (j < out.length && /^ /.test(out[j])) j++;
      Array.prototype.splice.apply(out, [j, 0].concat(lines));
    });
    // 全局行：放在 line con 0 之前
    var g = x.g.map(function (e) { return e.t; });
    if (g.length) {
      var at2 = out.lastIndexOf('line con 0'); if (at2 < 0) at2 = out.lastIndexOf('end'); if (at2 < 0) at2 = out.length;
      Array.prototype.splice.apply(out, [at2, 0].concat(g, ['!']));
    }
    // 静态路由的管理距离
    out = out.map(function (l) {
      var m = /^ip route (\S+) (\S+) (\S+)$/.exec(l); if (!m) return l;
      var r = (dev.routes || []).filter(function (r) { return r.proto === 'Static' && r.dest === m[1] && NE.prefixToMask(r.mask) === m[2] && (r.nextHop || r.ifaceName) === m[3]; })[0];
      return r && r.pre != null && r.pre !== 60 && r.pre !== 1 ? l + ' ' + r.pre : l + (r && r.track ? ' track ' + r.track : '');
    });
    return out;
  }
  root.NEX_CISCOX = { inject: inject };

  /* ======================= 接口：Loopback / Port-channel / Tunnel ======================= */
  var origIface = R.iface;
  R.iface = function (dev, a, toks, line) {
    var t = String(a[1]), m;
    if ((m = /^lo(o(p(b(a(ck?)?)?)?)?)?(\d+)$/i.exec(t))) {
      var r = vrp(dev, ['interface LoopBack' + m[m.length - 1], 'quit']);
      if (r.errs.length) return bad('invalid', 1);
      H.enterMode(C(dev), 'if', { ifName: 'LoopBack' + m[m.length - 1], sub: null });
      return ok([]);
    }
    if ((m = /^po(r(t(-(c(h(a(n(n(el?)?)?)?)?)?)?)?)?)?(\d+)$/i.exec(t))) {
      if (!H.isSwitch(dev)) return bad('invalid', 1);
      var id = +m[m.length - 1], mem = dev.ports.filter(function (p) { return String(p.trunkId) === String(id); }).map(function (p) { return p.name; });
      H.enterMode(C(dev), 'pc', { pcId: id, rangeList: mem, ifName: null });
      return ok([]);
    }
    if ((m = /^tu(n(n(el?)?)?)?(\d+)$/i.exec(t))) {
      if (H.isSwitch(dev) && dev.l2only) return bad('invalid', 1);
      var tid = m[m.length - 1];
      X(dev).tun = X(dev).tun || {}; X(dev).tun[tid] = X(dev).tun[tid] || {};
      putSec(dev, 'interface Tunnel' + tid, '_', '');
      return enterX(dev, 'tun', '(config-if)', { id: tid });
    }
    return origIface.apply(this, arguments);
  };
  xmode('tun');
  cmd('ios', 'xm-tun', 'ip address <ip> <mask>', '隧道口地址', function (dev, a) { var id = C(dev).xctx.id; X(dev).tun[id].ip = a[2]; putSec(dev, 'interface Tunnel' + id, 'ip', ' ip address ' + a[2] + ' ' + a[3]); return ok([]); });
  cmd('ios', 'xm-tun', 'tunnel source <w>', '隧道源（本端出接口或地址）', function (dev, a) { var id = C(dev).xctx.id; putSec(dev, 'interface Tunnel' + id, 'src', ' tunnel source ' + a[2]); return ok([]); });
  cmd('ios', 'xm-tun', 'tunnel destination <ip>', '隧道目的（对端公网地址）', function (dev, a) { var id = C(dev).xctx.id; putSec(dev, 'interface Tunnel' + id, 'dst', ' tunnel destination ' + a[2]); return ok([]); });
  cmd('ios', 'xm-tun', 'tunnel mode gre ip', 'GRE 隧道（默认）', function (dev) { var id = C(dev).xctx.id; putSec(dev, 'interface Tunnel' + id, 'mode', ' tunnel mode gre ip'); return ok([]); });
  cmd('ios', 'xm-tun', 'description <rest>', '接口描述', function (dev, a) { var id = C(dev).xctx.id; putSec(dev, 'interface Tunnel' + id, 'desc', ' description ' + a[1]); return ok([]); });
  cmd('ios', 'xm-tun', 'shutdown|no', '关闭 / 打开隧道', function () { return ok([]); });
  // Port-channel 口：描述等记在聚合口上
  cmd('ios', 'range', 'description <rest>', '接口描述', function (dev, a) {
    var c = C(dev);
    if (c.mode === 'pc') { putSec(dev, 'interface Port-channel' + c.pcId, 'desc', ' description ' + a[1]); return ok([]); }
    H.curPorts(dev).forEach(function (p) { p.desc = a[1]; }); return ok([]);
  });

  /* ======================= 接口二层 ======================= */
  cmd('ios', IFM, 'switchport voice vlan <n>', '语音 VLAN（IP 电话走这个 VLAN）', function (dev, a) {
    if (+a[3] < 1 || +a[3] > 4094) return bad('invalid', 3);
    putIf(dev, 'voice', 'switchport voice vlan ' + a[3]);
    vrp(dev, [].concat.apply([], H.curPorts(dev).map(function (p) { return ['interface ' + p.name, 'voice-vlan ' + a[3] + ' enable', 'quit']; })));
    return ok([]);
  });
  cmd('ios', IFM, 'channel-group <n> mode desirable|auto|passive', '加入聚合组（PAgP desirable/auto，LACP passive）', function (dev, a) {
    var r = R.chgroup(dev, ['channel-group', a[1], 'mode', a[3]]);
    H.curPorts(dev).forEach(function (p) { p.lacpRole = a[3]; });
    return r;
  });
  var origCh = R.chgroup;
  R.chgroup = function (dev, a) { var r = origCh.apply(this, arguments); H.curPorts(dev).forEach(function (p) { p.lacpRole = a[3]; p.trunkMode = a[3] === 'on' ? 'manual' : 'lacp'; }); return r; };
  cmd('ios', IFM, 'spanning-tree bpduguard enable', '端口收到 BPDU 就 err-disable 关闭', function (dev) { H.inEach(dev, ['stp bpdu-protection']); H.curPorts(dev).forEach(function (p) { p.bpduProtect = true; }); putIf(dev, 'bpduguard', 'spanning-tree bpduguard enable'); return ok([]); });
  cmd('ios', IFM, 'spanning-tree cost <n>', '端口 STP 开销', function (dev, a) { H.curPorts(dev).forEach(function (p) { p.stpCost = +a[2]; }); putIf(dev, 'stpcost', 'spanning-tree cost ' + a[2]); try { NE.recomputeStp(); } catch (e) {} return ok([]); });
  cmd('ios', IFM, 'spanning-tree port-priority <n>', '端口 STP 优先级', function (dev, a) { putIf(dev, 'stpprio', 'spanning-tree port-priority ' + a[2]); return ok([]); });
  cmd('ios', IFM, 'switchport port-security', '开启端口安全（默认只允许 1 个 MAC，违规就关口）', function (dev) {
    if (H.curPorts(dev).some(function (p) { return p.mode !== 'access'; })) return { lines: ['Command rejected: GigabitEthernet is a dynamic port.'], fail: true, hint: '端口安全只能配在 access 口：先 switchport mode access。' };
    H.inEach(dev, ['port-security enable']); putIf(dev, 'psec', 'switchport port-security'); return ok([]);
  });
  cmd('ios', IFM, 'switchport port-security maximum <n>', '端口最多允许几个 MAC', function (dev, a) { H.inEach(dev, ['port-security max-mac-num ' + a[3]]); putIf(dev, 'psec|max', 'switchport port-security maximum ' + a[3]); return ok([]); });
  cmd('ios', IFM, 'switchport port-security mac-address sticky', '自动学到的 MAC 写进配置（粘滞）', function (dev) { H.inEach(dev, ['port-security mac-address sticky']); putIf(dev, 'psec|sticky', 'switchport port-security mac-address sticky'); return ok([]); });
  cmd('ios', IFM, 'switchport port-security violation protect|restrict|shutdown', '违规处理：丢包 / 丢包并告警 / 关口', function (dev, a) { H.inEach(dev, ['port-security protect-action ' + a[3]]); H.curPorts(dev).forEach(function (p) { p.portSec = p.portSec || {}; p.portSec.action = a[3]; }); putIf(dev, 'psec|vio', 'switchport port-security violation ' + a[3]); return ok([]); });
  cmd('ios', ALLIF, 'storm-control broadcast|multicast|unicast level <w>', '风暴抑制（超过带宽百分比就丢）', function (dev, a) { putIf(dev, 'storm|' + a[1], 'storm-control ' + a[1] + ' level ' + a[3]); return ok([]); });
  cmd('ios', IFM, 'ip dhcp snooping trust', 'DHCP Snooping 信任口（连真 DHCP 服务器的口）', function (dev) { H.curPorts(dev).forEach(function (p) { p.dhcpTrust = true; }); putIf(dev, 'snoop', 'ip dhcp snooping trust'); return ok([]); });
  // 交换口上的 ACL（端口 ACL，PACL）
  cmd('ios', IFM, 'ip access-group <w> in', '在二层口上应用 ACL（端口 ACL）', function (dev, a) {
    var c = C(dev);
    // IOS 允许引用还没建的 ACL（不报错），这里同样收下
    if (H.curPorts(dev).some(function (p) { return p.mode === 'routed'; }) || c.mode === 'svi') return R.agroup.apply(this, arguments);
    var has = !!c.acls[a[2]], id = H.aclIdFor(dev, a[2], has ? c.acls[a[2]].ext : !/^\d+$/.test(a[2]) || +a[2] >= 100);
    if (!has) dev.acl.push({ id: id, rules: [] });
    H.inEach(dev, ['traffic-filter inbound acl ' + id]);
    if (!has) dev.acl = dev.acl.filter(function (x) { return x.id !== id; });
    putIf(dev, 'pacl', 'ip access-group ' + a[2] + ' in');
    return ok([]);
  });
  cmd('ios', 'priv', 'show running-config interface <if>', '只看某个接口的配置', function (dev, a) {
    var r = H.normIf(dev, a[3]); var nm = r ? H.cName(dev, r.name + (r.sub != null ? '.' + r.sub : '')) : String(a[3]);
    if (/^lo/i.test(a[3])) nm = 'Loopback' + String(a[3]).replace(/\D/g, '');
    if (/^po/i.test(a[3])) nm = 'Port-channel' + String(a[3]).replace(/\D/g, '');
    if (/^vlan/i.test(a[3])) nm = 'Vlan' + String(a[3]).replace(/\D/g, '');
    var cfg = CS.runningConfig(dev), i = cfg.indexOf('interface ' + nm);
    if (i < 0) return ok(['%Invalid interface type and number']);
    var out = ['Building configuration...', '', 'Current configuration : 120 bytes', '!', cfg[i]], j = i + 1;
    while (j < cfg.length && /^ /.test(cfg[j])) out.push(cfg[j++]);
    out.push('end');
    return ok(out);
  });

  /* ======================= 接口三层 ======================= */
  function ospfIf(dev) { var x = dev.xcfg || (dev.xcfg = {}); x.ospf = x.ospf || { imports: {}, defaultRoute: null, silent: [], areas: {}, ifc: {} }; return x.ospf; }
  function recompute() { try { NE.recomputeOspf(); NE.recomputeRip(); } catch (e) {} }
  cmd('ios', IFR, 'ip ospf cost <n>', '接口 OSPF 开销（小的优先）', function (dev, a) {
    curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).cost = +a[3]; });
    putIf(dev, 'ospfcost', 'ip ospf cost ' + a[3]); recompute(); return ok([]);
  });
  cmd('ios', IFR, 'ip ospf network point-to-point|broadcast|non-broadcast|point-to-multipoint', 'OSPF 网络类型', function (dev, a) { curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).netType = ({ 'point-to-point': 'p2p', broadcast: 'broadcast', 'non-broadcast': 'nbma', 'point-to-multipoint': 'p2mp' })[String(a[3]).toLowerCase()]; }); putIf(dev, 'ospfnet', 'ip ospf network ' + a[3]); recompute(); return ok([]); });
  cmd('ios', IFR, 'ip ospf authentication message-digest|null', '接口 OSPF 认证方式', function (dev, a) { putIf(dev, 'ospfauth', 'ip ospf authentication ' + a[3]); curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).auth = a[3]; }); recompute(); return ok([]); });
  cmd('ios', IFR, 'ip ospf authentication', '接口 OSPF 明文认证', function (dev) { curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).authType = 'simple'; }); putIf(dev, 'ospfauth', 'ip ospf authentication'); recompute(); return ok([]); });
  cmd('ios', IFR, 'ip ospf authentication-key <w>', 'OSPF 明文认证密钥（两端要一致）', function (dev, a) { curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).skey = a[3]; }); putIf(dev, 'ospfskey', 'ip ospf authentication-key ' + a[3]); recompute(); return ok([]); });
  cmd('ios', IFR, 'ip ospf message-digest-key <n> md5 <w>', 'OSPF MD5 密钥（两端要一致）', function (dev, a) { curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).key = a[5]; }); putIf(dev, 'ospfkey', 'ip ospf message-digest-key ' + a[3] + ' md5 ' + a[5]); recompute(); return ok([]); });
  cmd('ios', IFR, 'ip ospf hello-interval <n>', 'OSPF Hello 间隔（两端要一致）', function (dev, a) { curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).hello = +a[3]; }); putIf(dev, 'ospfhello', 'ip ospf hello-interval ' + a[3]); recompute(); return ok([]); });
  cmd('ios', IFR, 'ip ospf dead-interval <n>', 'OSPF 邻居失效时间', function (dev, a) { if (+a[3] < 1 || +a[3] > 65535) return bad('invalid', 3); curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).dead = +a[3]; }); putIf(dev, 'ospfdead', 'ip ospf dead-interval ' + a[3]); recompute(); return ok([]); });
  cmd('ios', IFR, 'ip ospf priority <n>', 'DR 选举优先级', function (dev, a) { if (+a[3] > 255) return bad('invalid', 3); curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).drPrio = +a[3]; }); putIf(dev, 'ospfprio', 'ip ospf priority ' + a[3]); recompute(); return ok([]); });
  cmd('ios', IFR, 'bandwidth <n>', '接口带宽（kbps，用来算 OSPF 开销）', function (dev, a) { putIf(dev, 'bw', 'bandwidth ' + a[1]); return ok([]); });
  cmd('ios', 'if,subif,range', 'mtu <n>', '接口 MTU', function (dev, a) { if (+a[1] < 64 || +a[1] > 9216) return bad('invalid', 1); curIfNames(dev).forEach(function (nm) { var o = ospfIf(dev); (o.ifc[nm] = o.ifc[nm] || {}).mtu = +a[1]; }); putIf(dev, 'mtu', 'mtu ' + a[1]); recompute(); return ok([]); });
  cmd('ios', 'if', 'ip address dhcp', '接口地址从 DHCP 服务器获取', function (dev) {
    var c = C(dev), nm = c.ifName; if (!nm) return bad('invalid', 0);
    var r = vrp(dev, ['interface ' + nm, 'ip address dhcp-alloc']);
    putIf(dev, 'ipdhcp', 'ip address dhcp');
    var got = (r.out || []).filter(function (l) { return /获得/.test(l); })[0];
    var m = got && /获得 (\S+)\/(\d+)/.exec(got);
    return ok(m ? ['%DHCP-6-ADDRESS_ASSIGN: Interface ' + H.cName(dev, nm) + ' assigned DHCP address ' + m[1] + ', mask ' + NE.prefixToMask(+m[2]) + ', hostname ' + dev.hostname] : []);
  });
  cmd('ios', 'if,subif', 'crypto map <w>', '在出接口上应用 IPsec 加密图', function (dev, a) {
    var cm = (X(dev).cmap || {})[a[2]];
    if (!cm) return { lines: ['% Crypto map ' + a[2] + ' does not exist'], fail: true, hint: '先 crypto map ' + a[2] + ' 10 ipsec-isakmp 配好 set peer / set transform-set / match address。' };
    syncCrypto(dev);
    var r = vrp(dev, H.vrpView(dev).concat(['ipsec policy ' + a[2]]));
    if (r.errs.length) return { lines: ['% ' + r.errs[0]], fail: true };
    putIf(dev, 'cmap', 'crypto map ' + a[2]);
    return ok(['%CRYPTO-6-ISAKMP_ON_OFF: ISAKMP is ON']);
  });
  cmd('ios', 'if,subif', 'tunnel <rest>', '隧道参数', function () { return bad('invalid', 0); });

  /* ======================= 全局：STP / VTP / LLDP / Snooping ======================= */
  cmd('ios', CFG, 'control-plane', '控制平面（真机配置里固定有这一段，这里只收下不做处理）', function () { return ok([]); });
  cmd('ios', CFG, 'spanning-tree portfast default', '所有接入口默认开 PortFast', function (dev) { vrp(dev, ['stp edged-port default']); dev.ports.forEach(function (p) { if (p.mode === 'access') p.stpEdged = true; }); putG(dev, 'pfdef', 'spanning-tree portfast default'); return ok(['%Warning: this command enables portfast by default on all interfaces. You', ' should now disable portfast explicitly on switched ports leading to hubs,', ' switches and bridges as they may create temporary bridging loops.']); });
  cmd('ios', CFG, 'spanning-tree portfast bpduguard default', 'PortFast 口默认开 BPDU 保护', function (dev) { vrp(dev, ['stp bpdu-protection']); putG(dev, 'bgdef', 'spanning-tree portfast bpduguard default'); return ok([]); });
  cmd('ios', CFG, 'errdisable recovery cause <w>', '端口被 err-disable 后自动恢复', function (dev, a) { putG(dev, 'errrec|' + a[3], 'errdisable recovery cause ' + a[3]); C(dev).errRecover = true; return ok([]); });
  cmd('ios', CFG, 'errdisable recovery interval <n>', '自动恢复间隔（秒）', function (dev, a) { putG(dev, 'errint', 'errdisable recovery interval ' + a[3]); return ok([]); });
  cmd('ios', CFG, 'vtp mode transparent|server|client|off', 'VTP 模式（transparent 不同步 VLAN）', function (dev, a) { C(dev).vtp = Object.assign(C(dev).vtp || {}, { mode: a[2] }); putG(dev, 'vtpmode', 'vtp mode ' + a[2]); syncVtp(); return ok(['Setting device to VTP ' + a[2].toUpperCase() + ' mode for VLANS.']); });
  cmd('ios', CFG, 'vtp domain <w>', 'VTP 域名（同域的交换机才同步）', function (dev, a) { C(dev).vtp = Object.assign(C(dev).vtp || { mode: 'server' }, { domain: a[2] }); putG(dev, 'vtpdom', 'vtp domain ' + a[2]); syncVtp(); return ok(['Changing VTP domain name from NULL to ' + a[2]]); });
  cmd('ios', CFG, 'vtp password <w>', 'VTP 密码', function (dev, a) { C(dev).vtp = Object.assign(C(dev).vtp || { mode: 'server' }, { pw: a[2] }); putG(dev, 'vtppw', 'vtp password ' + a[2]); syncVtp(); return ok(['Setting device VTP password to ' + a[2]]); });
  /** VTP：同域同密码、经 trunk 相连的 server/client 之间同步 VLAN 列表（server 的 VLAN 下发给 client） */
  function syncVtp() {
    var devs = NE.Net.devices.filter(function (d) { return d.vendor === 'Cisco' && d.cisco && d.cisco.vtp && d.cisco.vtp.domain && /^(server|client)$/.test(d.cisco.vtp.mode || 'server'); });
    devs.filter(function (d) { return (d.cisco.vtp.mode || 'server') === 'server'; }).forEach(function (srv) {
      var seen = {}, q = [srv]; seen[srv.id] = 1;
      while (q.length) {
        var cur = q.shift();
        cur.ports.forEach(function (p) {
          if (p.mode !== 'trunk' || !p.cableId) return;
          var pr = NE.Net.peerOf(cur, p); if (!pr || !pr.device || seen[pr.device.id]) return;
          var d = pr.device, v = d.cisco && d.cisco.vtp;
          if (!v || v.domain !== srv.cisco.vtp.domain || (v.pw || '') !== (srv.cisco.vtp.pw || '') || v.mode === 'transparent' || v.mode === 'off') return;
          seen[d.id] = 1; q.push(d);
          if (v.mode === 'client') { d.vlans = srv.vlans.slice(); d.vlanMeta = JSON.parse(JSON.stringify(srv.vlanMeta || {})); }
        });
      }
    });
  }
  cmd('ios', CFG, 'lldp run', '开启 LLDP（标准的邻居发现协议）', function (dev) { C(dev).lldp = true; putG(dev, 'lldp', 'lldp run'); vrp(dev, ['lldp enable']); return ok([]); });
  cmd('ios', CFG, 'no lldp run', '关闭 LLDP', function (dev) { C(dev).lldp = false; drop(X(dev).g, 'lldp'); return ok([]); });
  cmd('ios', CFG, 'no cdp run', '关闭 CDP', function (dev) { C(dev).nocdp = true; putG(dev, 'nocdp', 'no cdp run'); return ok([]); });
  cmd('ios', CFG, 'ip dhcp snooping', '开启 DHCP Snooping（防私接 DHCP 服务器）', function (dev) { C(dev).snoop = C(dev).snoop || { vlans: [] }; putG(dev, 'snoop', 'ip dhcp snooping'); return ok([]); });
  cmd('ios', CFG, 'ip dhcp snooping vlan <vl>', '在这些 VLAN 上做 DHCP Snooping', function (dev, a) { var s = C(dev).snoop = C(dev).snoop || { vlans: [] }; s.vlans = String(a[4]).split(',').map(Number); putG(dev, 'snoopvl', 'ip dhcp snooping vlan ' + a[4]); return ok([]); });
  cmd('ios', CFG, 'mac address-table aging-time <n>', 'MAC 表老化时间（秒）', function (dev, a) { putG(dev, 'macage', 'mac address-table aging-time ' + a[3]); return ok([]); });
  cmd('ios', CFG, 'mac address-table static <w> vlan <n> interface <if>', '静态 MAC', function (dev, a) { putG(dev, 'macst|' + a[3], 'mac address-table static ' + a[3] + ' vlan ' + a[5] + ' interface ' + a[7]); return ok([]); });

  /* ======================= 全局：管理协议 ======================= */
  cmd('all', CFG, 'snmp-server community <w> ro|rw|RO|RW', 'SNMP 团体字（RO 只读 / RW 读写）', function (dev, a) { var c = C(dev); c.snmp = c.snmp || {}; c.snmp[a[2]] = a[3].toUpperCase(); putG(dev, 'snmp|' + a[2], 'snmp-server community ' + a[2] + ' ' + a[3].toUpperCase()); return ok([]); });
  cmd('all', CFG, 'snmp-server location|contact <rest>', 'SNMP 位置 / 联系人', function (dev, a) { putG(dev, 'snmp' + a[1], 'snmp-server ' + a[1] + ' ' + a[2]); return ok([]); });
  cmd('all', CFG, 'snmp-server host <ip> <rest>', 'SNMP Trap 接收主机', function (dev, a) { putG(dev, 'snmph|' + a[2], 'snmp-server host ' + a[2] + ' ' + a[3]); return ok([]); });
  cmd('all', CFG, 'ntp server <ip>', '向这台服务器同步时间', function (dev, a) { var c = C(dev); c.ntp = (c.ntp || []).filter(function (x) { return x !== a[2]; }).concat([a[2]]); putG(dev, 'ntp|' + a[2], 'ntp server ' + a[2]); return ok([]); });
  cmd('all', CFG, 'ntp master <n>', '本机作为 NTP 主时钟', function (dev, a) { C(dev).ntpMaster = true; putG(dev, 'ntpm', 'ntp master ' + a[2]); dev.xcfg = dev.xcfg || {}; dev.xcfg.g = (dev.xcfg.g || []).filter(function (e) { return e.k !== 'ntp-service refclock-master'; }).concat([{ k: 'ntp-service refclock-master', t: '' }]); return ok([]); });
  cmd('all', CFG, 'ntp master', '本机作为 NTP 主时钟', function (dev) { return R[findAct('ntp master <n>')](dev, ['ntp', 'master', '8']); });
  cmd('ios', CFG, 'logging host <ip>', '把日志发到 Syslog 服务器', function (dev, a) { var c = C(dev); c.loghost = (c.loghost || []).filter(function (x) { return x !== a[2]; }).concat([a[2]]); putG(dev, 'log|' + a[2], 'logging host ' + a[2]); return ok([]); });
  cmd('asa', CFG, 'logging host <w> <ip>', '把日志发到 Syslog 服务器', function (dev, a) { var c = C(dev); c.loghost = (c.loghost || []).concat([a[3]]); putG(dev, 'log|' + a[3], 'logging host ' + a[2] + ' ' + a[3]); return ok([]); });
  cmd('ios', CFG, 'logging trap <w>', '发往 Syslog 的日志级别', function (dev, a) { putG(dev, 'logtrap', 'logging trap ' + a[2]); return ok([]); });
  cmd('ios', CFG, 'logging buffered <rest>', '日志缓存', function (dev, a) { putG(dev, 'logbuf', 'logging buffered ' + a[2]); return ok([]); });
  cmd('all', CFG, 'clock timezone <w> <w>', '时区（北京时间：clock timezone BJ 8）', function (dev, a) { C(dev).tz = { n: a[2], off: a[3] }; putG(dev, 'tz', 'clock timezone ' + a[2] + ' ' + a[3] + ' 0'); return ok([]); });
  cmd('all', CFG, 'clock timezone <w> <w> <n>', '时区', function (dev, a) { C(dev).tz = { n: a[2], off: a[3] }; putG(dev, 'tz', 'clock timezone ' + a[2] + ' ' + a[3] + ' ' + a[4]); return ok([]); });
  cmd('ios', CFG, 'ip domain-lookup', '允许域名解析', function (dev) { C(dev).nolookup = false; return ok([]); });
  function findAct(p) { var hit = null; Object.keys(R).forEach(function (k) { if (R[k].__p === p) hit = k; }); return hit; }

  /* Syslog：配置变化时把 %SYS-5-CONFIG_I 发到日志服务器（服务器可达才收得到） */
  function syslog(dev, msg) {
    (C(dev).loghost || []).forEach(function (ip) {
      var t = NE.Net.devices.filter(function (d) { return d.type === 'server' && d.ports.some(function (p) { return p.ip === ip; }); })[0];
      if (!t) return; var r; try { r = NE.ping(dev, ip); } catch (e) { return; } if (!r || !r.ok) return;
      var d = new Date(), line = d.toString().slice(4, 15) + ' ' + d.toTimeString().slice(0, 8) + ' ' + dev.hostname + ' ' + msg;
      t.syslog = (t.syslog || []).concat([line]).slice(-200);
      if (t.fs && t.fs.files) t.fs.files['/var/log/messages'] = (t.fs.files['/var/log/messages'] ? t.fs.files['/var/log/messages'] + '\n' : '') + line;
    });
  }

  /* ======================= 全局：路由 ======================= */
  cmd('ios', CFG, 'ip route <ip> <mask> <w> <n>', '静态路由并指定管理距离（浮动静态路由：比主路由大）', function (dev, a) {
    if (!H.validMask(a[3])) return bad('invalid', 3);
    if (+a[5] < 1 || +a[5] > 255) return bad('invalid', 5);
    var r = R.route(dev, ['ip', 'route', a[2], a[3], a[4]]);
    if (r.err || r.fail) return r;
    var len = m2l(a[3]), net = NE.networkOf(a[2], len);
    (dev.routes || []).forEach(function (x) { if (x.proto === 'Static' && x.dest === net && x.mask === len && (x.nextHop === a[4] || x.ifaceName)) x.pre = +a[5]; });
    return ok([]);
  });
  cmd('ios', CFG, 'ip route <ip> <mask> <ip> track <n>', '静态路由跟踪（被跟踪的目标不可达时路由失效）', function (dev, a) {
    var r = R.route(dev, ['ip', 'route', a[2], a[3], a[4]]); if (r.err || r.fail) return r;
    var len = m2l(a[3]), net = NE.networkOf(a[2], len);
    (dev.routes || []).forEach(function (x) { if (x.proto === 'Static' && x.dest === net && x.mask === len && x.nextHop === a[4]) x.track = +a[6]; });
    applyTracks(); return ok([]);
  });
  // IP SLA + track：周期探测目标，失败时把关联的静态路由撤掉
  cmd('ios', CFG, 'ip sla <n>', '定义一个 IP SLA 探测', function (dev, a) { var s = X(dev).sla = X(dev).sla || {}; s[a[2]] = s[a[2]] || {}; putSec(dev, 'ip sla ' + a[2], '_', ''); return enterX(dev, 'sla', '(config-ip-sla)', { id: a[2] }); });
  xmode('sla');
  cmd('ios', 'xm-sla', 'icmp-echo <ip>', '用 ping 探测这个地址', function (dev, a) { X(dev).sla[C(dev).xctx.id].target = a[1]; putSec(dev, 'ip sla ' + C(dev).xctx.id, 'echo', ' icmp-echo ' + a[1]); return enterX(dev, 'slae', '(config-ip-sla-echo)', C(dev).xctx, true); });
  cmd('ios', 'xm-sla', 'icmp-echo <ip> source-interface <if>', '用 ping 探测这个地址（指定源接口）', function (dev, a) { X(dev).sla[C(dev).xctx.id].target = a[1]; putSec(dev, 'ip sla ' + C(dev).xctx.id, 'echo', ' icmp-echo ' + a[1] + ' source-interface ' + a[3]); return enterX(dev, 'slae', '(config-ip-sla-echo)', C(dev).xctx, true); });
  xmode('slae');
  cmd('ios', 'xm-slae', 'frequency <n>', '探测间隔（秒）', function (dev, a) { putSec(dev, 'ip sla ' + C(dev).xctx.id, 'freq', '  frequency ' + a[1]); return ok([]); });
  cmd('ios', 'xm-slae', 'timeout <n>', '超时（毫秒）', function (dev, a) { putSec(dev, 'ip sla ' + C(dev).xctx.id, 'to', '  timeout ' + a[1]); return ok([]); });
  cmd('ios', CFG, 'ip sla schedule <n> <rest>', '启动 IP SLA 探测', function (dev, a) { var s = (X(dev).sla || {})[a[3]]; if (!s) return { lines: ['%No such SLA operation ' + a[3]], fail: true }; s.on = true; putG(dev, 'slasch|' + a[3], 'ip sla schedule ' + a[3] + ' ' + a[4]); applyTracks(); return ok([]); });
  cmd('ios', CFG, 'track <n> ip sla <n> reachability|state', '跟踪对象：SLA 探测通不通', function (dev, a) { var t = X(dev).track = X(dev).track || {}; t[a[1]] = { sla: a[4] }; putG(dev, 'track|' + a[1], 'track ' + a[1] + ' ip sla ' + a[4] + ' ' + a[5]); applyTracks(); return ok([]); });
  cmd('ios', CFG, 'track <n> interface <if> line-protocol', '跟踪对象：接口状态', function (dev, a) { var t = X(dev).track = X(dev).track || {}; var r = H.normIf(dev, a[3]); t[a[1]] = { iface: r && r.name }; putG(dev, 'track|' + a[1], 'track ' + a[1] + ' interface ' + a[3] + ' line-protocol'); applyTracks(); return ok([]); });
  function trackUp(dev, id) {
    var t = (X(dev).track || {})[id]; if (!t) return true;
    if (t.iface) { var p = dev.ports.filter(function (x) { return x.name === t.iface; })[0]; return !!(p && p.cableId && !p.shutdown); }
    var s = (X(dev).sla || {})[t.sla]; if (!s || !s.on || !s.target) return false;
    try { return !!NE.ping(dev, s.target).ok; } catch (e) { return false; }
  }
  var applying = false;
  function applyTracks() {
    if (applying) return; applying = true;
    try {
      NE.Net.devices.forEach(function (d) {
        if (d.vendor !== 'Cisco' || !d.cisco || !d.cisco.x) return;
        var keep = d.cisco.x.trackParked = d.cisco.x.trackParked || [];
        // 先放回所有暂存的路由，再按跟踪结果撤掉
        keep.splice(0).forEach(function (r) { d.routes.push(r); });
        d.routes.filter(function (r) { return r.track != null; }).forEach(function (r) { if (!trackUp(d, r.track)) { keep.push(r); d.routes.splice(d.routes.indexOf(r), 1); } });
      });
    } finally { applying = false; }
  }
  cmd('ios', CFG, 'ip prefix-list <w> permit|deny <w>', '前缀列表（配合 route-map 过滤路由）', function (dev, a) { prefixList(dev, a[2], null, a[3], a[4], ''); return ok([]); });
  cmd('ios', CFG, 'ip prefix-list <w> seq <n> permit|deny <w>', '前缀列表（带序号）', function (dev, a) { prefixList(dev, a[2], a[4], a[5], a[6], ''); return ok([]); });
  cmd('ios', CFG, 'ip prefix-list <w> permit|deny <w> <rest>', '前缀列表（ge / le 范围）', function (dev, a) { prefixList(dev, a[2], null, a[3], a[4], a[5]); return ok([]); });
  function prefixList(dev, name, seq, act, pfx, rest) {
    var pl = X(dev).pl = X(dev).pl || {}; var list = pl[name] = pl[name] || [];
    var s = seq ? +seq : (list.length ? list[list.length - 1].seq + 5 : 5);
    var m = /^(\S+)\/(\d+)$/.exec(pfx); var ge = /ge (\d+)/.exec(rest || ''), le = /le (\d+)/.exec(rest || '');
    list.push({ seq: s, act: act, net: m ? m[1] : pfx, len: m ? +m[2] : 32, ge: ge ? +ge[1] : null, le: le ? +le[1] : null });
    putG(dev, 'pl|' + name + '|' + s, 'ip prefix-list ' + name + ' seq ' + s + ' ' + act + ' ' + pfx + (rest ? ' ' + rest : ''));
  }
  /** 前缀列表匹配（route-map 里 match ip address prefix-list 用） */
  function plMatch(dev, name, dest, mask) {
    var list = ((X(dev).pl || {})[name]) || [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i], inNet = NE.sameSubnet(e.net, e.len, dest) && mask >= e.len;
      var lenOk = e.ge == null && e.le == null ? mask === e.len : (mask >= (e.ge || e.len) && mask <= (e.le == null ? 32 : e.le));
      if (inNet && lenOk) return e.act === 'permit';
    }
    return false;
  }
  cmd('ios', CFG, 'route-map <w> permit|deny <n>', '路由策略（重分发 / BGP 时过滤或修改路由）', function (dev, a) {
    var rm = X(dev).rm = X(dev).rm || {}; var list = rm[a[2]] = rm[a[2]] || [];
    var node = list.filter(function (x) { return x.seq === +a[4]; })[0]; if (!node) { node = { seq: +a[4], act: a[3], match: [], set: [] }; list.push(node); list.sort(function (x, y) { return x.seq - y.seq; }); }
    node.act = a[3];
    putSec(dev, 'route-map ' + a[2] + ' ' + a[3] + ' ' + a[4], '_', '');
    return enterX(dev, 'rmap', '(config-route-map)', { name: a[2], seq: +a[4] });
  });
  xmode('rmap');
  function rmNode(dev) { var x = C(dev).xctx; return X(dev).rm[x.name].filter(function (n2) { return n2.seq === x.seq; })[0]; }
  function rmHead(dev) { var x = C(dev).xctx, nd = rmNode(dev); return 'route-map ' + x.name + ' ' + nd.act + ' ' + x.seq; }
  cmd('ios', 'xm-rmap', 'match ip address prefix-list <w>', '匹配前缀列表', function (dev, a) { rmNode(dev).match.push({ pl: a[4] }); putSec(dev, rmHead(dev), 'm|' + a[4], ' match ip address prefix-list ' + a[4]); return ok([]); });
  cmd('ios', 'xm-rmap', 'match ip address <w>', '匹配 ACL', function (dev, a) { rmNode(dev).match.push({ acl: a[3] }); putSec(dev, rmHead(dev), 'm|' + a[3], ' match ip address ' + a[3]); return ok([]); });
  cmd('ios', 'xm-rmap', 'set metric <n>', '设置度量值', function (dev, a) { rmNode(dev).set.push({ metric: +a[2] }); putSec(dev, rmHead(dev), 's|metric', ' set metric ' + a[2]); return ok([]); });
  cmd('ios', 'xm-rmap', 'set metric-type type-1|type-2', '设置 OSPF 外部路由类型', function (dev, a) { putSec(dev, rmHead(dev), 's|mt', ' set metric-type ' + a[2]); return ok([]); });
  cmd('ios', 'xm-rmap', 'set local-preference <n>', 'BGP 本地优先级', function (dev, a) { putSec(dev, rmHead(dev), 's|lp', ' set local-preference ' + a[2]); return ok([]); });
  /** route-map 判定一条路由放不放（没有这个 route-map 时全部放行） */
  function rmPermit(dev, name, dest, mask) {
    var list = ((X(dev).rm || {})[name]); if (!list) return true;
    for (var i = 0; i < list.length; i++) {
      var nd = list[i], hit = nd.match.every(function (m) { return m.pl ? plMatch(dev, m.pl, dest, mask) : true; });
      if (hit) return nd.act === 'permit';
    }
    return false;
  }

  /* ======================= OSPF 进阶 ======================= */
  cmd('ios', 'router', 'redistribute static|connected|rip|bgp', '把静态 / 直连 / RIP / BGP 路由引入 OSPF', function (dev, a) { return redis(dev, a[1], ''); });
  cmd('ios', 'router', 'redistribute static|connected|rip|bgp <rest>', '引入外部路由（subnets 带上子网、metric、route-map）', function (dev, a) { return redis(dev, a[1], a[2]); });
  function redis(dev, what, rest) {
    var c = C(dev), kind = c.rip ? 'rip' : 'ospf';
    var key = what === 'connected' ? 'direct' : what;
    var mt = /metric (\d+)/.exec(rest || ''), rm = /route-map (\S+)/.exec(rest || ''), typ = /metric-type ([12])/.exec(rest || '');
    if (kind === 'ospf' || !/router rip/.test(curRouter(dev))) {
      var o = ospfIf(dev); o.imports[key === 'bgp' ? 'bgp' : key] = { cost: mt ? +mt[1] : 20, type: typ ? +typ[1] : 2, routeMap: rm ? rm[1] : null };
      putSec(dev, 'router ospf ' + (dev.ospf.pid || 1), 'redis|' + what, ' redistribute ' + what + (rest ? ' ' + rest : ''));
    } else {
      var x = dev.xcfg || (dev.xcfg = {}); x.rip = x.rip || { imports: {}, defaultRoute: null, summary: true };
      x.rip.imports[key] = { cost: mt ? +mt[1] - 1 : 0 };
      putSec(dev, 'router rip', 'redis|' + what, ' redistribute ' + what + (rest ? ' ' + rest : ''));
    }
    recompute(); return ok([]);
  }
  function curRouter(dev) { var c = C(dev); return c.rip ? 'router rip' : 'router ospf'; }
  cmd('ios', 'router', 'area <w> stub', '把区域设成 Stub（不收外部路由，ABR 给默认路由）', function (dev, a) { if (!dev.ospf || !dev.ospf.enabled) return bad('invalid', 0); ospfIf(dev).areas[normArea(a[1])] = 'stub'; putSec(dev, 'router ospf ' + dev.ospf.pid, 'area|' + a[1] + '|stub', ' area ' + a[1] + ' stub'); recompute(); return ok([]); });
  cmd('ios', 'router', 'area <w> stub no-summary', '完全 Stub 区域', function (dev, a) { ospfIf(dev).areas[normArea(a[1])] = 'stub'; putSec(dev, 'router ospf ' + dev.ospf.pid, 'area|' + a[1] + '|stub', ' area ' + a[1] + ' stub no-summary'); recompute(); return ok([]); });
  cmd('ios', 'router', 'area <w> nssa', 'NSSA 区域', function (dev, a) { ospfIf(dev).areas[normArea(a[1])] = 'nssa'; putSec(dev, 'router ospf ' + dev.ospf.pid, 'area|' + a[1] + '|stub', ' area ' + a[1] + ' nssa'); recompute(); return ok([]); });
  cmd('ios', 'router', 'area <w> authentication', '区域明文认证', function (dev, a) { putSec(dev, 'router ospf ' + dev.ospf.pid, 'area|' + a[1] + '|auth', ' area ' + a[1] + ' authentication'); return ok([]); });
  cmd('ios', 'router', 'area <w> authentication message-digest', '区域 MD5 认证（接口上配 message-digest-key）', function (dev, a) { ospfIf(dev).areaAuth = Object.assign(ospfIf(dev).areaAuth || {}, (function () { var o = {}; o[normArea(a[1])] = 'md5'; return o; })()); putSec(dev, 'router ospf ' + dev.ospf.pid, 'area|' + a[1] + '|auth', ' area ' + a[1] + ' authentication message-digest'); recompute(); return ok([]); });
  cmd('ios', 'router', 'auto-cost reference-bandwidth <n>', '参考带宽（Mbps），算接口开销用', function (dev, a) { ospfIf(dev).bwRef = +a[2]; putSec(dev, 'router ospf ' + dev.ospf.pid, 'refbw', ' auto-cost reference-bandwidth ' + a[2]); return ok(['% OSPF: Reference bandwidth is changed.', '        Please ensure reference bandwidth is consistent across all routers.']); });
  cmd('ios', 'router', 'maximum-paths <n>', '等价路由条数', function (dev, a) { putSec(dev, curRouter(dev) + (C(dev).rip ? '' : ' ' + dev.ospf.pid), 'maxp', ' maximum-paths ' + a[1]); return ok([]); });
  cmd('ios', 'router', 'distance <n>', '管理距离', function (dev, a) { putSec(dev, curRouter(dev) + (C(dev).rip ? '' : ' ' + dev.ospf.pid), 'dist', ' distance ' + a[1]); return ok([]); });
  function normArea(a) { return /^\d+$/.test(a) ? a : String(NE.ipToInt(a)); }

  /* ======================= EIGRP ======================= */
  cmd('ios', CFG, 'router eigrp <n>', '进入 EIGRP 配置（思科距离矢量协议，管理距离 90）', function (dev, a) {
    var x = X(dev); x.eigrp = x.eigrp || { as: +a[2], networks: [], rid: null, auto: false, passive: [] }; x.eigrp.as = +a[2];
    putSec(dev, 'router eigrp ' + a[2], '_', '');
    return enterX(dev, 'eigrp', '(config-router)', { as: a[2] });
  });
  cmd('ios', CFG, 'no router eigrp <n>', '删除 EIGRP', function (dev, a) { delete X(dev).eigrp; delete X(dev).sec['router eigrp ' + a[3]]; recompute(); return ok([]); });
  xmode('eigrp');
  function eH(dev) { return 'router eigrp ' + X(dev).eigrp.as; }
  cmd('ios', 'xm-eigrp', 'network <ip>', '在主类网络里的接口上运行 EIGRP', function (dev, a) { X(dev).eigrp.networks.push({ ip: a[1], wc: null }); putSec(dev, eH(dev), 'n|' + a[1], ' network ' + a[1]); recompute(); return ok([]); });
  cmd('ios', 'xm-eigrp', 'network <ip> <ip>', '在这些接口上运行 EIGRP（反掩码）', function (dev, a) { X(dev).eigrp.networks.push({ ip: a[1], wc: a[2] }); putSec(dev, eH(dev), 'n|' + a[1], ' network ' + a[1] + ' ' + a[2]); recompute(); return ok([]); });
  cmd('ios', 'xm-eigrp', 'no auto-summary', '关闭自动汇总', function (dev) { X(dev).eigrp.auto = false; putSec(dev, eH(dev), 'as', ' no auto-summary'); return ok([]); });
  cmd('ios', 'xm-eigrp', 'auto-summary', '开启自动汇总', function (dev) { X(dev).eigrp.auto = true; putSec(dev, eH(dev), 'as', ' auto-summary'); return ok([]); });
  cmd('ios', 'xm-eigrp', 'eigrp router-id <ip>', 'EIGRP 路由器 ID', function (dev, a) { X(dev).eigrp.rid = a[2]; putSec(dev, eH(dev), 'rid', ' eigrp router-id ' + a[2]); return ok([]); });
  cmd('ios', 'xm-eigrp', 'passive-interface <if>', '这个口不发 Hello、不建邻居（网段照样通告）', function (dev, a) { var r = H.normIf(dev, a[1]); X(dev).eigrp.passive.push(r ? r.name : a[1]); putSec(dev, eH(dev), 'p|' + a[1], ' passive-interface ' + a[1]); recompute(); return ok([]); });
  cmd('ios', 'xm-eigrp', 'redistribute static|connected', '引入静态 / 直连路由', function (dev, a) { X(dev).eigrp.redis = X(dev).eigrp.redis || {}; X(dev).eigrp.redis[a[1]] = true; putSec(dev, eH(dev), 'r|' + a[1], ' redistribute ' + a[1]); recompute(); return ok([]); });
  function classful(ip) { var f = +String(ip).split('.')[0]; return f < 128 ? 8 : f < 192 ? 16 : 24; }
  function eigrpIfs(d) {
    var e = d.cisco && d.cisco.x && d.cisco.x.eigrp; if (!e) return [];
    return NE.l3Interfaces(d).filter(function (i) {
      if (!i.ip || (i.kind === 'port' && !i.up)) return false;
      return e.networks.some(function (n) { var pfx = n.wc ? NE.wildcardToPrefix(n.wc) : classful(n.ip); return pfx != null && NE.sameSubnet(n.ip, pfx, i.ip); });
    });
  }
  /** EIGRP：同 AS、直连、两端接口都被 network 覆盖且不是 passive 的路由器互为邻居；按跳数（带宽相同时等价于复合度量）学路由 */
  function recomputeEigrp() {
    var devs = NE.Net.devices.filter(function (d) { return d.cisco && d.cisco.x && d.cisco.x.eigrp; });
    NE.Net.devices.forEach(function (d) { if (d.routes) d.routes = d.routes.filter(function (r) { return r.proto !== 'EIGRP' && r.proto !== 'EIGRP_EX'; }); if (d.cisco && d.cisco.x) d.cisco.x.eigrpNb = []; });
    if (!devs.length) return;
    var adj = {};
    devs.forEach(function (a) {
      eigrpIfs(a).forEach(function (ai) {
        if (a.cisco.x.eigrp.passive.indexOf(ai.name) >= 0) return;
        devs.forEach(function (b) {
          if (a === b || b.cisco.x.eigrp.as !== a.cisco.x.eigrp.as) return;
          eigrpIfs(b).forEach(function (bi) {
            if (b.cisco.x.eigrp.passive.indexOf(bi.name) >= 0) return;
            if (!NE.sameSubnet(ai.ip, ai.mask, bi.ip)) return;
            var rr; try { rr = NE.routeLookup(a, bi.ip); } catch (e) { return; } if (!rr || rr.type !== 'direct') return;
            (adj[a.id] = adj[a.id] || []).push({ peer: b, myIf: ai, peerIf: bi });
          });
        });
      });
    });
    devs.forEach(function (d) {
      d.cisco.x.eigrpNb = (adj[d.id] || []).map(function (n) { return { addr: n.peerIf.ip, iface: n.myIf.name, host: n.peer.hostname }; });
      var mine = eigrpIfs(d).map(function (i) { return NE.networkOf(i.ip, i.mask) + '/' + i.mask; });
      var seen = {}; seen[d.id] = 1; var q = (adj[d.id] || []).map(function (n) { return { dev: n.peer, nh: n.peerIf.ip, via: n.myIf.name, hops: 1 }; });
      var learned = {};
      while (q.length) {
        var cur = q.shift(); if (seen[cur.dev.id]) continue; seen[cur.dev.id] = 1;
        eigrpIfs(cur.dev).forEach(function (i) {
          var k = NE.networkOf(i.ip, i.mask) + '/' + i.mask; if (mine.indexOf(k) >= 0 || learned[k]) return;
          learned[k] = { dest: NE.networkOf(i.ip, i.mask), mask: i.mask, nextHop: cur.nh, ifaceName: cur.via, proto: 'EIGRP', pre: 90, cost: 2816 * 256 + cur.hops * 256 * 10 };
        });
        var red = cur.dev.cisco.x.eigrp.redis || {};
        if (red.static) cur.dev.routes.forEach(function (r) { if (r.proto === 'Static') { var k = r.dest + '/' + r.mask; if (!learned[k]) learned[k] = { dest: r.dest, mask: r.mask, nextHop: cur.nh, ifaceName: cur.via, proto: 'EIGRP_EX', pre: 170, cost: 3072 * 256 }; } });
        if (red.connected) NE.l3Interfaces(cur.dev).forEach(function (i) { if (!i.ip) return; var k = NE.networkOf(i.ip, i.mask) + '/' + i.mask; if (mine.indexOf(k) < 0 && !learned[k]) learned[k] = { dest: NE.networkOf(i.ip, i.mask), mask: i.mask, nextHop: cur.nh, ifaceName: cur.via, proto: 'EIGRP_EX', pre: 170, cost: 3072 * 256 }; });
        (adj[cur.dev.id] || []).forEach(function (n) { if (!seen[n.peer.id]) q.push({ dev: n.peer, nh: cur.nh, via: cur.via, hops: cur.hops + 1 }); });
      }
      Object.keys(learned).forEach(function (k) {
        var r = learned[k];
        if (d.routes.some(function (x) { return x.dest === r.dest && x.mask === r.mask && (x.pre || 0) <= r.pre; })) return;
        d.routes = d.routes.filter(function (x) { return !(x.dest === r.dest && x.mask === r.mask && (x.pre || 0) > r.pre); });
        d.routes.push(r);
      });
    });
  }
  var busy = false;
  function afterRecompute() {
    if (busy) return; busy = true;
    try { recomputeEigrp(); applyTracks(); syncVtp(); } catch (e) {}
    busy = false;
  }
  ['recomputeOspf', 'recomputeRip'].forEach(function (f) { var o = NE[f]; if (!o) return; NE[f] = function () { var r = o.apply(this, arguments); afterRecompute(); return r; }; });

  /* ======================= BGP（与华为共用 route_plus.js 的计算） ======================= */
  function bgpCfg(dev) { var x = dev.xcfg || (dev.xcfg = {}); return x.bgp || (x.bgp = { as: null, rid: null, peers: {}, networks: [], imports: {} }); }
  function bH(dev) { return 'router bgp ' + bgpCfg(dev).as; }
  cmd('ios', CFG, 'router bgp <n>', '进入 BGP 配置（本端 AS 号）', function (dev, a) {
    var b = bgpCfg(dev); if (b.as && b.as !== +a[2]) return { lines: ['BGP is already running; AS is ' + b.as], fail: true };
    b.as = +a[2]; putSec(dev, 'router bgp ' + a[2], '_', ' bgp log-neighbor-changes');
    return enterX(dev, 'bgp', '(config-router)', {});
  });
  cmd('ios', CFG, 'no router bgp <n>', '删除 BGP', function (dev, a) { delete dev.xcfg.bgp; delete X(dev).sec['router bgp ' + a[3]]; recompute(); return ok([]); });
  xmode('bgp');
  cmd('ios', 'xm-bgp', 'bgp router-id <ip>', 'BGP 路由器 ID', function (dev, a) { bgpCfg(dev).rid = a[2]; putSec(dev, bH(dev), 'rid', ' bgp router-id ' + a[2]); recompute(); return ok([]); });
  cmd('ios', 'xm-bgp', 'bgp log-neighbor-changes', '记录邻居变化', function () { return ok([]); });
  cmd('ios', 'xm-bgp', 'neighbor <ip> remote-as <n>', '指定 BGP 邻居和它的 AS（AS 相同是 IBGP，不同是 EBGP）', function (dev, a) {
    var b = bgpCfg(dev); b.peers[a[1]] = Object.assign(b.peers[a[1]] || {}, { as: +a[3] });
    putSec(dev, bH(dev), 'nb|' + a[1], ' neighbor ' + a[1] + ' remote-as ' + a[3]); recompute();
    var st = b.peers[a[1]].state;
    return ok(st === 'Established' ? ['%BGP-5-ADJCHANGE: neighbor ' + a[1] + ' Up'] : []);
  });
  cmd('ios', 'xm-bgp', 'neighbor <ip> update-source <if>', '用这个接口（通常是 Loopback）的地址建邻居', function (dev, a) { var p = bgpCfg(dev).peers[a[1]]; if (!p) return { lines: ['% Specify remote-as or peer-group commands first'], fail: true }; p.connectIf = a[3]; putSec(dev, bH(dev), 'nb|' + a[1] + '|us', ' neighbor ' + a[1] + ' update-source ' + a[3]); recompute(); return ok([]); });
  cmd('ios', 'xm-bgp', 'neighbor <ip> ebgp-multihop <n>', 'EBGP 邻居不直连时允许多跳', function (dev, a) { var p = bgpCfg(dev).peers[a[1]]; if (!p) return { lines: ['% Specify remote-as or peer-group commands first'], fail: true }; p.multihop = +a[3]; putSec(dev, bH(dev), 'nb|' + a[1] + '|mh', ' neighbor ' + a[1] + ' ebgp-multihop ' + a[3]); recompute(); return ok([]); });
  cmd('ios', 'xm-bgp', 'neighbor <ip> next-hop-self', '发给 IBGP 邻居时把下一跳改成自己', function (dev, a) { var p = bgpCfg(dev).peers[a[1]]; if (!p) return { lines: ['% Specify remote-as or peer-group commands first'], fail: true }; p.nextHopLocal = true; putSec(dev, bH(dev), 'nb|' + a[1] + '|nhs', ' neighbor ' + a[1] + ' next-hop-self'); recompute(); return ok([]); });
  cmd('ios', 'xm-bgp', 'neighbor <ip> description <rest>', '邻居描述', function (dev, a) { putSec(dev, bH(dev), 'nb|' + a[1] + '|d', ' neighbor ' + a[1] + ' description ' + a[3]); return ok([]); });
  cmd('ios', 'xm-bgp', 'neighbor <ip> password <w>', '邻居 MD5 认证', function (dev, a) { putSec(dev, bH(dev), 'nb|' + a[1] + '|pw', ' neighbor ' + a[1] + ' password ' + a[3]); return ok([]); });
  cmd('ios', 'xm-bgp', 'network <ip> mask <mask>', '把这个网段发布进 BGP（路由表里要有完全一样的路由）', function (dev, a) {
    var b = bgpCfg(dev), len = m2l(a[3]), net = NE.networkOf(a[1], len);
    if (!b.networks.some(function (x) { return x.dest === net && x.mask === len; })) b.networks.push({ dest: net, mask: len });
    putSec(dev, bH(dev), 'net|' + net + '|' + len, ' network ' + net + ' mask ' + a[3]); recompute(); return ok([]);
  });
  cmd('ios', 'xm-bgp', 'network <ip>', '发布主类网段', function (dev, a) { var b = bgpCfg(dev), len = classful(a[1]), net = NE.networkOf(a[1], len); b.networks.push({ dest: net, mask: len }); putSec(dev, bH(dev), 'net|' + net + '|' + len, ' network ' + net); recompute(); return ok([]); });
  cmd('ios', 'xm-bgp', 'redistribute connected|static|ospf <rest>', '把直连 / 静态 / OSPF 路由引入 BGP', function (dev, a) { bgpCfg(dev).imports[a[1] === 'connected' ? 'direct' : a[1]] = {}; putSec(dev, bH(dev), 'r|' + a[1], ' redistribute ' + a[1] + ' ' + a[2]); recompute(); return ok([]); });
  cmd('ios', 'xm-bgp', 'redistribute connected|static', '把直连 / 静态路由引入 BGP', function (dev, a) { bgpCfg(dev).imports[a[1] === 'connected' ? 'direct' : a[1]] = {}; putSec(dev, bH(dev), 'r|' + a[1], ' redistribute ' + a[1]); recompute(); return ok([]); });
  cmd('ios', 'xm-bgp', 'no synchronization', '关闭 IBGP 同步（新版本默认关）', function () { return ok([]); });
  cmd('ios', 'xm-bgp', 'address-family ipv4', '进入 IPv4 地址族', function (dev) { return enterX(dev, 'bgp', '(config-router-af)', {}); });
  cmd('ios', 'xm-bgp', 'exit-address-family', '退出地址族', function (dev) { return enterX(dev, 'bgp', '(config-router)', {}); });

  /* ======================= NAT 地址池 ======================= */
  cmd('ios', CFG, 'ip nat pool <w> <ip> <ip> netmask <mask>', 'NAT 地址池（公网地址段）', function (dev, a) {
    var x = X(dev); x.natPool = x.natPool || {};
    var ids = Object.keys(x.natPool).map(function (k) { return x.natPool[k].gid; }); var gid = 1; while (ids.indexOf(gid) >= 0) gid++;
    var old = x.natPool[a[3]]; if (old) gid = old.gid;
    x.natPool[a[3]] = { start: a[4], end: a[5], mask: a[7], gid: gid };
    vrp(dev, ['undo nat address-group ' + gid, 'nat address-group ' + gid + ' ' + a[4] + ' ' + a[5]]);
    putG(dev, 'natpool|' + a[3], 'ip nat pool ' + a[3] + ' ' + a[4] + ' ' + a[5] + ' netmask ' + a[7]);
    applyNatPools(dev); return ok([]);
  });
  cmd('ios', CFG, 'ip nat inside source list <w> pool <w>', '动态 NAT：内网（ACL 匹配的）用地址池里的公网地址', function (dev, a) { return natPoolRule(dev, a[5], a[7], false); });
  cmd('ios', CFG, 'ip nat inside source list <w> pool <w> overload', 'PAT：多个内网地址共用地址池', function (dev, a) { return natPoolRule(dev, a[5], a[7], true); });
  function natPoolRule(dev, list, pool, ovl) {
    var x = X(dev); if (!(x.natPool || {})[pool]) return { lines: ['%Pool ' + pool + ' not found'], fail: true };
    x.natRulesPool = (x.natRulesPool || []).filter(function (r) { return r.list !== list; }).concat([{ list: list, pool: pool, ovl: ovl }]);
    putG(dev, 'natrule|' + list, 'ip nat inside source list ' + list + ' pool ' + pool + (ovl ? ' overload' : ''));
    applyNatPools(dev); return ok([]);
  }
  function applyNatPools(dev) {
    var x = X(dev); if (!x.natRulesPool) return;
    var outs = dev.ports.filter(function (p) { return (C(dev).ifx[p.name] || {}).nat === 'outside'; });
    x.natRulesPool.forEach(function (r) {
      var pl = x.natPool[r.pool]; if (!pl) return;
      outs.forEach(function (p) { p.nat = { aclId: H.aclIdFor(dev, r.list, false), addrGroup: pl.gid }; });
    });
  }
  cmd('ios', PRIV, 'clear ip nat translation *', '清空 NAT 转换表', function (dev) { dev.natSessions = []; return ok([]); });
  cmd('ios', PRIV, 'show ip nat statistics', '查看 NAT 统计', function (dev) {
    var c = C(dev), ins = [], outs = [];
    dev.ports.forEach(function (p) { var k = (c.ifx[p.name] || {}).nat; if (k === 'inside') ins.push(H.cName(dev, p.name)); if (k === 'outside') outs.push(H.cName(dev, p.name)); });
    var ses = (dev.natSessions || []).length, st = c.natRules.filter(function (r) { return r.kind !== 'pat'; }).length;
    var out = ['Total active translations: ' + (ses + st) + ' (' + st + ' static, ' + ses + ' dynamic; ' + ses + ' extended)', 'Outside interfaces:', '  ' + (outs.join(', ') || ''), 'Inside interfaces: ', '  ' + (ins.join(', ') || ''), 'Hits: ' + ses * 5 + '  Misses: 0', 'Expired translations: 0', 'Dynamic mappings:'];
    c.natRules.filter(function (r) { return r.kind === 'pat'; }).forEach(function (r) { out.push('-- Inside Source', '[Id: 1] access-list ' + r.list + ' interface ' + H.cName(dev, r.iface) + ' refcount ' + ses); });
    ((X(dev).natRulesPool) || []).forEach(function (r) { var p = X(dev).natPool[r.pool]; out.push('-- Inside Source', '[Id: 2] access-list ' + r.list + ' pool ' + r.pool + ' refcount ' + ses, ' pool ' + r.pool + ': netmask ' + p.mask, '\tstart ' + p.start + ' end ' + p.end, '\ttype generic, total addresses ' + (NE.ipToInt(p.end) - NE.ipToInt(p.start) + 1) + ', allocated 0 (0%), misses 0'); });
    return ok(out);
  });

  /* ======================= IPsec（与华为共用 IPsec 计算） ======================= */
  cmd('ios', CFG, 'crypto isakmp policy <n>', 'IKE 第一阶段策略（加密、认证、DH 组）', function (dev, a) { var x = X(dev); x.isakmp = x.isakmp || {}; x.isakmp[a[3]] = x.isakmp[a[3]] || {}; putSec(dev, 'crypto isakmp policy ' + a[3], '_', ''); return enterX(dev, 'isakmp', '(config-isakmp)', { id: a[3] }); });
  xmode('isakmp');
  cmd('ios', 'xm-isakmp', 'encryption des|3des|aes', '加密算法', function (dev, a) { putSec(dev, 'crypto isakmp policy ' + C(dev).xctx.id, 'enc', ' encr ' + a[1]); return ok([]); });
  cmd('ios', 'xm-isakmp', 'encr des|3des|aes', '加密算法', function (dev, a) { putSec(dev, 'crypto isakmp policy ' + C(dev).xctx.id, 'enc', ' encr ' + a[1]); return ok([]); });
  cmd('ios', 'xm-isakmp', 'encryption aes <n>', '加密算法（AES 密钥长度）', function (dev, a) { putSec(dev, 'crypto isakmp policy ' + C(dev).xctx.id, 'enc', ' encr aes ' + a[2]); return ok([]); });
  cmd('ios', 'xm-isakmp', 'hash md5|sha|sha256', '完整性算法', function (dev, a) { putSec(dev, 'crypto isakmp policy ' + C(dev).xctx.id, 'hash', ' hash ' + a[1]); return ok([]); });
  cmd('ios', 'xm-isakmp', 'authentication pre-share|rsa-sig', '认证方式（pre-share 预共享密钥）', function (dev, a) { putSec(dev, 'crypto isakmp policy ' + C(dev).xctx.id, 'auth', ' authentication ' + a[1]); return ok([]); });
  cmd('ios', 'xm-isakmp', 'group <n>', 'DH 组', function (dev, a) { putSec(dev, 'crypto isakmp policy ' + C(dev).xctx.id, 'grp', ' group ' + a[1]); return ok([]); });
  cmd('ios', 'xm-isakmp', 'lifetime <n>', 'SA 生存时间（秒）', function (dev, a) { putSec(dev, 'crypto isakmp policy ' + C(dev).xctx.id, 'life', ' lifetime ' + a[1]); return ok([]); });
  cmd('ios', CFG, 'crypto isakmp key <w> address <ip>', '和这个对端用的预共享密钥（两端要一样）', function (dev, a) { var x = X(dev); x.isakey = x.isakey || {}; x.isakey[a[5]] = a[3]; putG(dev, 'isakey|' + a[5], 'crypto isakmp key ' + a[3] + ' address ' + a[5]); syncCrypto(dev); return ok([]); });
  cmd('ios', CFG, 'crypto ipsec transform-set <w> <rest>', 'IPsec 第二阶段加密方式（esp-aes esp-sha-hmac）', function (dev, a) {
    var x = X(dev); x.tset = x.tset || {}; x.tset[a[3]] = a[4];
    vrp(dev, ['ipsec proposal ' + a[3], 'quit']);
    putG(dev, 'tset|' + a[3], 'crypto ipsec transform-set ' + a[3] + ' ' + a[4]);
    return enterX(dev, 'tset', '(cfg-crypto-trans)', { name: a[3] });
  });
  xmode('tset');
  cmd('ios', 'xm-tset', 'mode tunnel|transport', '隧道模式 / 传输模式', function (dev, a) { putG(dev, 'tset|' + C(dev).xctx.name + '|mode', ' mode ' + a[1]); return ok([]); });
  cmd('ios', CFG, 'crypto map <w> <n> ipsec-isakmp', '加密图：哪些流量（match address）发给哪个对端（set peer）怎么加密', function (dev, a) {
    var x = X(dev); x.cmap = x.cmap || {}; x.cmap[a[2]] = x.cmap[a[2]] || {}; var e = x.cmap[a[2]][a[3]] = x.cmap[a[2]][a[3]] || {};
    putSec(dev, 'crypto map ' + a[2] + ' ' + a[3] + ' ipsec-isakmp', '_', '');
    return enterX(dev, 'cmap', '(config-crypto-map)', { name: a[2], seq: a[3] });
  });
  xmode('cmap');
  function cmE(dev) { var x = C(dev).xctx; return X(dev).cmap[x.name][x.seq]; }
  function cmH(dev) { var x = C(dev).xctx; return 'crypto map ' + x.name + ' ' + x.seq + ' ipsec-isakmp'; }
  cmd('ios', 'xm-cmap', 'set peer <ip>', '对端公网地址', function (dev, a) { cmE(dev).peer = a[2]; putSec(dev, cmH(dev), 'peer', ' set peer ' + a[2]); syncCrypto(dev); return ok([]); });
  cmd('ios', 'xm-cmap', 'set transform-set <w>', '用哪个 transform-set', function (dev, a) { if (!(X(dev).tset || {})[a[2]]) return { lines: ['ERROR: transform set with tag "' + a[2] + '" does not exist.'], fail: true }; cmE(dev).ts = a[2]; putSec(dev, cmH(dev), 'ts', ' set transform-set ' + a[2]); syncCrypto(dev); return ok([]); });
  cmd('ios', 'xm-cmap', 'match address <w>', '感兴趣流（哪条 ACL 匹配的流量要加密）', function (dev, a) { cmE(dev).acl = a[2]; putSec(dev, cmH(dev), 'acl', ' match address ' + a[2]); syncCrypto(dev); return ok([]); });
  /** 把思科 IPsec 配置落到共用的 IPsec 对象（华为同名对象），转发时加解密由引擎完成 */
  function syncCrypto(dev) {
    var x = X(dev);
    Object.keys(x.cmap || {}).forEach(function (name) {
      Object.keys(x.cmap[name]).forEach(function (seq) {
        var e = x.cmap[name][seq]; if (!e.peer || !e.ts || !e.acl) return;
        var key = (x.isakey || {})[e.peer]; if (!key) return;
        var aclId = (C(dev).acls[e.acl]) ? H.aclIdFor(dev, e.acl, C(dev).acls[e.acl].ext) : null; if (!aclId) return;
        var peerName = 'cisco-' + e.peer.replace(/\./g, '-');
        vrp(dev, ['ike peer ' + peerName, 'pre-shared-key cipher ' + key, 'remote-address ' + e.peer, 'quit',
          'ipsec policy ' + name + ' ' + seq + ' isakmp', 'security acl ' + aclId, 'proposal ' + e.ts, 'ike-peer ' + peerName, 'quit']);
      });
    });
  }
  function ipsecShow(dev, phase) {
    var sas = (dev.ipsec && dev.ipsec.sas) || [];
    if (phase === 1) {
      var out = ['IPv4 Crypto ISAKMP SA', 'dst             src             state          conn-id status'];
      sas.forEach(function (s) { out.push((s.peer + '                ').slice(0, 16) + ((s.local || '') + '                ').slice(0, 16) + 'QM_IDLE           1001 ACTIVE'); });
      if (!sas.length) out.push('', '// 还没有 SA：从感兴趣流里的主机 ping 对端内网，IKE 才会协商');
      return out;
    }
    var o2 = ['', 'interface: ' + (sas[0] ? sas[0].iface || '' : '') + '', '    Crypto map tag: ' + Object.keys(X(dev).cmap || {}).join(',') + ', local addr ' + (sas[0] ? sas[0].local || '' : '')];
    sas.forEach(function (s) { o2.push('', '   current_peer ' + s.peer + ' port 500', '     PERMIT, flags={origin_is_acl,}', '    #pkts encaps: ' + (s.out || 4) + ', #pkts encrypt: ' + (s.out || 4) + ', #pkts digest: ' + (s.out || 4), '    #pkts decaps: ' + (s.in || 4) + ', #pkts decrypt: ' + (s.in || 4) + ', #pkts verify: ' + (s.in || 4)); });
    if (!sas.length) o2.push('', '// 还没有 IPsec SA');
    return o2;
  }
  cmd('ios', EXEC, 'show crypto isakmp sa', '查看 IKE 第一阶段 SA', function (dev) { return ok(ipsecShow(dev, 1)); });
  cmd('ios', EXEC, 'show crypto ipsec sa', '查看 IPsec SA 和加解密计数', function (dev) { return ok(ipsecShow(dev, 2)); });

  /* ======================= DHCP 池 / ACL / Line ======================= */
  cmd('ios', 'dhcp', 'domain-name <w>', '下发给客户端的域名', function (dev, a) { putSec(dev, 'ip dhcp pool ' + C(dev).pool, 'dn', ' domain-name ' + a[1]); return ok([]); });
  cmd('ios', 'dhcp', 'option <n> ascii|hex|ip <rest>', 'DHCP 选项（如 option 43 给 AP 指 AC 地址）', function (dev, a) { putSec(dev, 'ip dhcp pool ' + C(dev).pool, 'opt|' + a[1], ' option ' + a[1] + ' ' + a[2] + ' ' + a[3]); var pl = (dev.dhcp.pools || []).filter(function (p) { return p.name === C(dev).pool; })[0]; if (pl) { pl.options = pl.options || {}; pl.options[a[1]] = a[3]; } return ok([]); });
  cmd('ios', 'dhcp', 'netbios-name-server <ip>', 'WINS 服务器', function (dev, a) { putSec(dev, 'ip dhcp pool ' + C(dev).pool, 'nb', ' netbios-name-server ' + a[1]); return ok([]); });
  cmd('ios', 'nacl', 'remark <rest>', 'ACL 注释（不影响匹配）', function (dev, a) {
    var c = C(dev), acl = c.acls[c.acl.name]; var seq = acl.aces.length ? acl.aces[acl.aces.length - 1].seq + 10 : 10;
    acl.aces.push({ seq: seq, remark: a[1], rule: null }); return ok([]);
  });
  cmd('ios', CFG, 'access-list <n> remark <rest>', '编号 ACL 的注释', function (dev, a) {
    var c = C(dev), n2 = a[1]; c.acls[n2] = c.acls[n2] || { num: true, ext: +n2 >= 100, aces: [] };
    var acl = c.acls[n2]; acl.aces.push({ seq: (acl.aces.length + 1) * 10, remark: a[3], rule: null }); return ok([]);
  });
  cmd('ios', 'line', 'access-class <w> in', '只允许 ACL 放行的地址远程登录', function (dev, a) {
    var c = C(dev); if (!c.acls[a[1]]) return { lines: ['% Access-list ' + a[1] + ' not found'], fail: true };
    var id = H.aclIdFor(dev, a[1], c.acls[a[1]].ext);
    if (/^vty/.test(c.line || '')) { dev.vty = dev.vty || {}; dev.vty.acl = { id: id, dir: 'inbound' }; }
    putSec(dev, 'line ' + (c.line || 'vty 0 4'), 'acl', ' access-class ' + a[1] + ' in'); return ok([]);
  });
  cmd('ios', 'line', 'privilege level <n>', '这条线路登录后直接进入的权限级别（15 = 特权）', function (dev, a) { var c = C(dev); if (+a[2] > 15) return bad('invalid', 2); if (/^vty/.test(c.line || '')) { dev.vty = dev.vty || {}; dev.vty.privilege = +a[2]; } putSec(dev, 'line ' + (c.line || 'vty 0 4'), 'priv', ' privilege level ' + a[2]); return ok([]); });
  cmd('ios', 'line', 'logging synchronous', '日志不打断正在输入的命令', function (dev) { var c = C(dev); putSec(dev, 'line ' + (c.line || 'con 0'), 'ls', ' logging synchronous'); return ok([]); });
  cmd('ios', 'line', 'exec-timeout <n> <n>', '空闲多久自动断开（分 秒，0 0 永不断开）', function (dev, a) { var c = C(dev); if (/^vty/.test(c.line || '')) { dev.vty = dev.vty || {}; dev.vty.idleTimeout = +a[1]; } putSec(dev, 'line ' + (c.line || 'con 0'), 'et', ' exec-timeout ' + a[1] + ' ' + a[2]); return ok([]); });
  // 访问控制真正生效：vty ACL 不放行的源地址 telnet/ssh 被拒
  var origTel = R.telnet;
  R.telnet = function (dev, a) {
    if (a[1] === '127.0.0.1') return selfLogin(dev, 'telnet');
    var t = NE.Net.devices.filter(function (d) { return NE.l3Interfaces(d).some(function (i) { return i.ip === a[1]; }); })[0];
    if (t && t.vty && t.vty.acl && t.vendor === 'Cisco') {
      var src = (NE.routeLookup(dev, a[1]).iface || {}).ip || ((NE.primaryIp(dev) || {}).ip);
      var acl = (t.acl || []).filter(function (x) { return x.id === t.vty.acl.id; })[0];
      var hit = acl && acl.rules.filter(function (r) { return !r.src || NE.sameSubnet(r.src, NE.wildcardToPrefix(r.srcWildcard || '0.0.0.0'), src); })[0];
      if (!hit || hit.action !== 'permit') return ok(['Trying ' + a[1] + ' ...', '% Connection refused by remote host']);
    }
    return origTel.apply(this, arguments);
  };
  function selfLogin(dev, how) {
    var c = C(dev);
    if (how === 'ssh' && !(c.rsa && (c.sshv2 || true))) return ok(['% Connection refused by remote host', '// 本机还没生成 RSA 密钥（crypto key generate rsa），SSH 服务没起来。']);
    if (c.vty.transport && c.vty.transport !== 'all' && c.vty.transport !== how) return ok(['% Connection refused by remote host', '// line vty 只允许 ' + c.vty.transport + ' 登录。']);
    if (c.vty.login === 'local') { c.pendingSelf = { step: 'user', how: how }; return ok(how === 'ssh' ? ['Password:'] : ['Trying 127.0.0.1 ... Open', '', 'User Access Verification', '', 'Username: ']); }
    if (!c.vty.pw) return ok(['Trying 127.0.0.1 ... Open', '', '', 'Password required, but none set', '', '[Connection to 127.0.0.1 closed by foreign host]']);
    c.pendingSelf = { step: 'pass', how: how };
    return ok(['Trying 127.0.0.1 ... Open', '', 'User Access Verification', '', 'Password: ']);
  }
  cmd('ios', EXEC, 'ssh -l <w> <ip>', '用 SSH 登录另一台设备', function (dev, a) {
    if (a[3] === '127.0.0.1') { var r0 = selfLogin(dev, 'ssh'); if (C(dev).pendingSelf) C(dev).pendingSelf.user = a[2]; if (C(dev).pendingSelf) C(dev).pendingSelf.step = 'pass'; return r0; }
    var t = NE.Net.devices.filter(function (d) { return NE.l3Interfaces(d).some(function (i) { return i.ip === a[3]; }); })[0];
    if (!t) return ok(['% Connection timed out; remote host not responding']);
    var sshOn = t.vendor === 'Cisco' ? !!(t.cisco && t.cisco.rsa && (!t.cisco.vty.transport || /ssh|all/.test(t.cisco.vty.transport))) : !!(t.sshServer || (t.xcfg && (t.xcfg.g || []).some(function (e) { return e.k === 'stelnet server enable'; })));
    if (!sshOn) return ok(['% Connection refused by remote host']);
    return R.telnet(dev, ['telnet', a[3]]);
  });
  cmd('ios', EXEC, 'ssh <w> <ip>', '用 SSH 登录（ssh -l 用户名 地址）', function () { return bad('invalid', 1); });

  /* ======================= 查看与调试 ======================= */
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
  cmd('ios', EXEC, 'show interfaces <if> switchport', '查看交换口的模式、Access/Native VLAN、放行的 VLAN', function (dev, a) {
    var r = H.normIf(dev, a[2]); var p = r && dev.ports.filter(function (x) { return x.name === r.name; })[0];
    if (!p) return ok(['% Invalid input detected at \'^\' marker.']);
    var x = C(dev).ifx[p.name] || {}, sw = p.mode !== 'routed';
    return ok(['Name: ' + H.cName(dev, p.name).replace('GigabitEthernet', 'Gi'), 'Switchport: ' + (sw ? 'Enabled' : 'Disabled'),
      'Administrative Mode: ' + (p.mode === 'trunk' ? 'trunk' : p.mode === 'access' ? 'static access' : 'dynamic auto'), 'Operational Mode: ' + (p.mode === 'trunk' ? 'trunk' : p.cableId ? 'static access' : 'down'),
      'Administrative Trunking Encapsulation: dot1q', 'Negotiation of Trunking: ' + (p.mode === 'trunk' ? 'On' : 'Off'), 'Access Mode VLAN: ' + (p.mode === 'access' ? p.vlan : 1) + ' (' + (p.vlan === 1 ? 'default' : 'VLAN' + String(p.vlan).padStart(4, '0')) + ')',
      'Trunking Native Mode VLAN: ' + (x.native || 1) + ' (default)', 'Voice VLAN: none', 'Trunking VLANs Enabled: ' + (p.allowedVlans === 'all' ? 'ALL' : (p.allowedVlans || []).join(',')), 'Pruning VLANs Enabled: 2-1001', 'Protected: ' + (p.isolate ? 'true' : 'false')]);
  });
  cmd('ios', EXEC, 'show spanning-tree summary', '查看 STP 模式和各状态端口数', function (dev) {
    var c = C(dev), ports = dev.ports.filter(function (p) { return p.mode !== 'routed' && p.cableId && !p.shutdown; });
    var blk = ports.filter(function (p) { return p.stpState === 'discarding' || p.stpRole === 'alternate'; }).length;
    var vl = dev.vlans.slice().sort(function (x, y) { return x - y; });
    var out = ['Switch is in ' + (c.stpMode || 'rapid-pvst') + ' mode', 'Root bridge for: ' + (dev.stpIsRoot ? vl.map(function (v) { return 'VLAN' + String(v).padStart(4, '0'); }).join(', ') : 'none'),
      'EtherChannel misconfig guard            is enabled', 'Extended system ID                      is enabled', 'Portfast Default                        is ' + (X(dev).g.some(function (e) { return e.k === 'pfdef'; }) ? 'enabled' : 'disabled'),
      'PortFast BPDU Guard Default             is ' + (X(dev).g.some(function (e) { return e.k === 'bgdef'; }) ? 'enabled' : 'disabled'), 'Portfast BPDU Filter Default            is disabled', 'Loopguard Default                       is disabled', 'UplinkFast                              is disabled', 'BackboneFast                            is disabled', '',
      'Name                   Blocking Listening Learning Forwarding STP Active', '---------------------- -------- --------- -------- ---------- ----------'];
    vl.forEach(function (v) { var n2 = ports.filter(function (p) { return NE.portPassesVlan(p, v); }).length; out.push(pad('VLAN' + String(v).padStart(4, '0'), 23) + pad('       ' + (v === 1 ? blk : 0), 9) + pad('         0', 10) + pad('        0', 9) + pad('         ' + (n2 - (v === 1 ? blk : 0)), 11) + '         ' + n2); });
    return ok(out);
  });
  cmd('ios', EXEC, 'show lldp neighbors', '查看 LLDP 邻居（要两端都开 lldp run / lldp enable）', function (dev) {
    if (!C(dev).lldp) return ok(['% LLDP is not enabled']);
    var rows = [];
    dev.ports.forEach(function (p) {
      var pr = NE.Net.peerOf(dev, p); if (!pr || !pr.device) return; var d = pr.device;
      var on = d.vendor === 'Cisco' ? d.cisco && d.cisco.lldp : (d.xcfg && (d.xcfg.g || []).some(function (e) { return e.k === 'lldp enable'; }));
      if (!on || d.type === 'pc' || d.type === 'server') return;
      rows.push(pad(d.hostname, 21) + pad(H.cName(dev, p.name).replace('GigabitEthernet', 'Gi'), 16) + pad('120', 11) + pad(d.type === 'router' ? 'R' : 'B', 16) + pr.port.name);
    });
    return ok(['Capability codes:', '    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device', '    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other', '', 'Device ID           Local Intf     Hold-time  Capability      Port ID'].concat(rows, ['', 'Total entries displayed: ' + rows.length]));
  });
  cmd('ios', EXEC, 'show port-security', '查看端口安全', function (dev) {
    var rows = dev.ports.filter(function (p) { return p.portSec && p.portSec.enabled; });
    return ok(['Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action', '                (Count)       (Count)          (Count)', '---------------------------------------------------------------------------']
      .concat(rows.map(function (p) { return pad('     ' + H.cName(dev, p.name).replace('GigabitEthernet', 'Gi'), 13) + pad('       ' + (p.portSec.maxMac || 1), 15) + pad('      ' + (p.cableId ? 1 : 0), 13) + pad('         0', 19) + '   ' + ({ protect: 'Protect', restrict: 'Restrict' }[p.portSec.action] || 'Shutdown'); }),
        ['---------------------------------------------------------------------------', 'Total Addresses in System (excluding one mac per port)     : 0', 'Max Addresses limit in System (excluding one mac per port) : 4096']));
  });
  cmd('ios', EXEC, 'show users', '查看谁登录着', function (dev) { return ok(['    Line       User       Host(s)              Idle       Location', '*  0 con 0                idle                 00:00:00', '', '  Interface    User               Mode         Idle     Peer Address']); });
  cmd('ios', PRIV, 'clock set <rest>', '设置设备时间（如 clock set 10:00:00 22 Dec 2026）', function (dev, a) {
    if (!/^\d{1,2}:\d{2}(:\d{2})? (\d{1,2} \w{3}|\w{3} \d{1,2}) \d{4}$/.test(a[2])) return bad('invalid', 2);
    C(dev).clockSet = a[2]; return ok(['*' + a[2] + ': %SYS-6-CLOCKUPDATE: System clock has been updated from ' + new Date().toTimeString().slice(0, 8) + ' to ' + a[2] + ', configured from console by console.']);
  });
  cmd('ios', PRIV, 'debug ip ospf adj', '调试：OSPF 邻居建立过程', function (dev) {
    var c = C(dev); c.dbg = Object.assign(c.dbg || {}, { ospfadj: true });
    var out = ['OSPF adjacency debugging is on'];
    (dev.ospfNeighbors || []).forEach(function (nb) { out.push('*' + new Date().toTimeString().slice(0, 8) + ': OSPF-1 ADJ   ' + H.cName(dev, nb.iface).replace('GigabitEthernet', 'Gi') + ': 2 Way Communication to ' + nb.routerId + ', state 2WAY', '*' + new Date().toTimeString().slice(0, 8) + ': OSPF-1 ADJ   ' + H.cName(dev, nb.iface).replace('GigabitEthernet', 'Gi') + ': Synchronized with ' + nb.routerId + ', state FULL', '%OSPF-5-ADJCHG: Process 1, Nbr ' + nb.routerId + ' on ' + H.cName(dev, nb.iface) + ' from LOADING to FULL, Loading Done'); });
    if (!(dev.ospfNeighbors || []).length) out.push('// 当前没有 OSPF 邻居，邻居建立时会在这里打印过程');
    return ok(out);
  });
  cmd('ios', PRIV, 'debug ip icmp|packet', '调试：ICMP / IP 报文（之后 ping 会打印收发记录）', function (dev, a) { var c = C(dev); c.dbg = Object.assign(c.dbg || {}, {}); c.dbg[a[2]] = true; return ok([a[2] === 'icmp' ? 'ICMP packet debugging is on' : 'IP packet debugging is on']); });
  cmd('ios', PRIV, 'undebug all', '关闭所有调试', function (dev) { C(dev).dbg = {}; return ok(['All possible debugging has been turned off']); });
  cmd('ios', PRIV, 'no debug all', '关闭所有调试', function (dev) { C(dev).dbg = {}; return ok(['All possible debugging has been turned off']); });
  cmd('ios', PRIV, 'terminal monitor', '把日志和调试输出显示到当前终端（远程登录时要开）', function (dev) { C(dev).termMon = true; return ok([]); });
  cmd('ios', PRIV, 'terminal no monitor', '不显示日志', function (dev) { C(dev).termMon = false; return ok([]); });
  cmd('ios', PRIV, 'show debugging', '查看开了哪些调试', function (dev) { var d = C(dev).dbg || {}; var o = []; if (d.ospfadj) o.push('OSPF:', '  OSPF adjacency debugging is on'); if (d.icmp) o.push('IP:', '  ICMP packet debugging is on'); if (d.packet) o.push('Generic IP:', '  IP packet debugging is on'); return ok(o); });
  cmd('ios', EXEC, 'show ntp status', '查看 NTP 同步状态', function (dev) {
    var c = C(dev), hit = null;
    (c.ntp || []).forEach(function (ip) { var t = NE.Net.devices.filter(function (d) { return NE.l3Interfaces(d).some(function (i) { return i.ip === ip; }); })[0]; var master = t && (t.type === 'server' || (t.cisco && t.cisco.ntpMaster) || (t.xcfg && (t.xcfg.g || []).some(function (e) { return e.k === 'ntp-service refclock-master'; }))); if (!hit && master) { try { if (NE.ping(dev, ip).ok) hit = ip; } catch (e) {} } });
    if (c.ntpMaster) return ok(['Clock is synchronized, stratum 8, reference is 127.127.1.1']);
    return ok(hit ? ['Clock is synchronized, stratum 3, reference is ' + hit, 'nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10'] : ['Clock is unsynchronized, stratum 16, no reference clock', (c.ntp || []).length ? '// NTP 服务器不可达或对端不是时钟源' : '// 还没配置 ntp server']);
  });
  cmd('ios', EXEC, 'show ip ospf database', '查看 OSPF 链路状态数据库', function (dev) {
    if (!dev.ospf || !dev.ospf.enabled) return ok(['%OSPF: Router process 1 is not running, please configure a router-id']);
    try { NE.recomputeOspf(); } catch (e) {}
    var rid = dev.ospf.routerId || '0.0.0.0', out = ['', '            OSPF Router with ID (' + rid + ') (Process ID ' + dev.ospf.pid + ')'];
    var areas = {}; (dev.ospfActiveIfaces || []).forEach(function (i) { areas[i.area] = 1; });
    Object.keys(areas).forEach(function (a) {
      out.push('', '                Router Link States (Area ' + (a === '0.0.0.0' ? '0' : a) + ')', '', 'Link ID         ADV Router      Age         Seq#       Checksum Link count');
      var rids = [rid].concat((dev.ospfNeighbors || []).filter(function (n) { return String(n.area) === String(a); }).map(function (n) { return n.routerId; }));
      NE.Net.devices.forEach(function (d) { if (d.ospf && d.ospf.enabled && d.routes && rids.indexOf(d.ospf.routerId) < 0 && dev.routes.some(function (r) { return r.proto === 'OSPF' && NE.l3Interfaces(d).some(function (i) { return i.ip && NE.networkOf(i.ip, i.mask) === r.dest; }); })) rids.push(d.ospf.routerId); });
      rids.forEach(function (r) { out.push(pad(r, 16) + pad(r, 16) + pad('62', 12) + '0x80000004 0x00A1B2 2'); });
    });
    var ext = dev.routes.filter(function (r) { return r.proto === 'O_ASE'; });
    if (ext.length) { out.push('', '                Type-5 AS External Link States', '', 'Link ID         ADV Router      Age         Seq#       Checksum Tag'); ext.forEach(function (r) { out.push(pad(r.dest, 16) + pad(r.nextHop, 16) + pad('40', 12) + '0x80000001 0x00C3D4 0'); }); }
    return ok(out);
  });
  cmd('ios', EXEC, 'show ip ospf interface brief', '查看运行 OSPF 的接口、区域、开销、状态', function (dev) {
    if (!dev.ospf || !dev.ospf.enabled) return ok([]);
    try { NE.recomputeOspf(); } catch (e) {}
    var out = ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'];
    (dev.ospfActiveIfaces || []).forEach(function (i) {
      var oc = dev.xcfg && dev.xcfg.ospf && dev.xcfg.ospf.ifc && dev.xcfg.ospf.ifc[i.name];
      var nb = (dev.ospfNeighbors || []).filter(function (n) { return n.iface === i.name; }).length;
      out.push(pad(H.cName(dev, i.name).replace('GigabitEthernet', 'Gi').replace('Loopback', 'Lo'), 13) + pad(dev.ospf.pid, 6) + pad(i.area === '0.0.0.0' ? '0' : i.area, 16) + pad(i.ip + '/' + i.mask, 19) + pad(oc && oc.cost ? oc.cost : 1, 6) + pad(/^LoopBack/.test(i.name) ? 'LOOP' : nb ? 'DR' : 'WAIT', 6) + nb + '/' + nb);
    });
    return ok(out);
  });
  cmd('ios', EXEC, 'show ip route ospf', '只看 OSPF 学到的路由', function (dev) { return ok(routeLines(dev, function (r) { return r.proto === 'OSPF' || r.proto === 'O_ASE'; })); });
  cmd('ios', EXEC, 'show ip route eigrp', '只看 EIGRP 学到的路由', function (dev) { return ok(routeLines(dev, function (r) { return /^EIGRP/.test(r.proto); })); });
  cmd('ios', EXEC, 'show ip route bgp', '只看 BGP 学到的路由', function (dev) { return ok(routeLines(dev, function (r) { return r.proto === 'BGP'; })); });
  cmd('ios', EXEC, 'show ip route static', '只看静态路由', function (dev) { return ok(routeLines(dev, function (r) { return r.proto === 'Static'; })); });
  function routeLines(dev, f) {
    try { NE.recomputeOspf(); NE.recomputeRip(); } catch (e) {}
    var code = { OSPF: 'O', O_ASE: 'O E2', RIP: 'R', Static: 'S', BGP: 'B', EIGRP: 'D', EIGRP_EX: 'D EX' };
    var out = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area', '       E1 - OSPF external type 1, E2 - OSPF external type 2', '', 'Gateway of last resort is not set', ''];
    dev.routes.filter(f).forEach(function (r) {
      var lk = r.nextHop ? NE.routeLookup(dev, r.nextHop) : null, via = lk && lk.iface ? ', ' + H.cName(dev, lk.iface.name) : '';
      var ad = { OSPF: 110, O_ASE: 110, RIP: 120, Static: 1, BGP: 20, EIGRP: 90, EIGRP_EX: 170 }[r.proto];
      out.push(pad(code[r.proto] || r.proto, 9) + r.dest + '/' + r.mask + ' [' + (r.proto === 'Static' && r.pre !== 60 ? r.pre : ad) + '/' + (r.cost || 0) + '] via ' + (r.nextHop || '') + ', 00:01:12' + via);
    });
    return out;
  }
  cmd('ios', PRIV, 'clear ip ospf process', '重启 OSPF 进程（router-id 改了要执行这条才生效）', function (dev) { if (!dev.ospf || !dev.ospf.enabled) return ok([]); C(dev).pendingClear = true; return ok(['Reset ALL OSPF processes? [no]: ']); });
  cmd('ios', EXEC, 'show ip rip database', '查看 RIP 数据库', function (dev) {
    if (!dev.rip || !dev.rip.enabled) return ok([]);
    try { NE.recomputeRip(); } catch (e) {}
    var out = [];
    (dev.ripActiveIfaces || []).forEach(function (i) { out.push(NE.networkOf(i.ip, i.mask) + '/' + i.mask + '    directly connected, ' + H.cName(dev, i.name)); });
    dev.routes.filter(function (r) { return r.proto === 'RIP'; }).forEach(function (r) { out.push(r.dest + '/' + r.mask, '    [' + (r.cost || 1) + '] via ' + r.nextHop + ', 00:00:12'); });
    return ok(out);
  });
  cmd('ios', EXEC, 'show ip eigrp neighbors', '查看 EIGRP 邻居', function (dev) {
    var e = X(dev).eigrp; if (!e) return ok([]);
    try { NE.recomputeOspf(); } catch (er) {}
    var out = ['EIGRP-IPv4 Neighbors for AS(' + e.as + ')', 'H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq', '                                                   (sec)         (ms)       Cnt Num'];
    (X(dev).eigrpNb || []).forEach(function (n2, i) { out.push(pad(i, 4) + pad(n2.addr, 24) + pad(H.cName(dev, n2.iface).replace('GigabitEthernet', 'Gi'), 23) + pad('13', 5) + pad('00:02:17', 9) + pad('1', 7) + pad('100', 5) + pad('0', 3) + '3'); });
    return ok(out);
  });
  cmd('ios', EXEC, 'show ip eigrp topology', '查看 EIGRP 拓扑表', function (dev) { return ok(routeLines(dev, function (r) { return /^EIGRP/.test(r.proto); })); });
  cmd('ios', EXEC, 'show ip bgp summary', '查看 BGP 邻居状态', function (dev) {
    var b = dev.xcfg && dev.xcfg.bgp; if (!b || !b.as) return ok(['% BGP not active']);
    var RX = root.NEX_ROUTEX; if (RX) RX.recomputeBgp();
    var out = ['BGP router identifier ' + (b.rid || (NE.primaryIp(dev) || {}).ip) + ', local AS number ' + b.as, 'BGP table version is 5, main routing table version 5', '', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd'];
    Object.keys(b.peers).forEach(function (ip) { var p = b.peers[ip], rc = Object.keys(b.table || {}).filter(function (k) { return b.table[k].fromIp === ip; }).length; out.push(pad(ip, 16) + pad('4', 6) + pad(String(p.as).padStart(7), 8) + pad('     12', 8) + pad('     13', 8) + pad('       5', 9) + pad('   0', 5) + pad('   0', 5) + pad('00:05:12', 9) + (p.state === 'Established' ? rc : (p.state === 'Idle' ? 'Idle' : 'Active'))); });
    Object.keys(b.peers).forEach(function (ip) { if (b.peers[ip].state !== 'Established' && b.peers[ip].why) out.push('// ' + ip + '：' + b.peers[ip].why); });
    return ok(out);
  });
  cmd('ios', EXEC, 'show ip bgp', '查看 BGP 表', function (dev) { var RX = root.NEX_ROUTEX; return ok(RX ? RX.bgpTableLines(dev) : []); });

  /* ======================= ASA 补充 ======================= */
  cmd('asa', CFG, 'dhcpd address <w> <w>', 'ASA 当 DHCP 服务器：地址范围和接口名', function (dev, a) {
    var m = /^(\S+)-(\S+)$/.exec(a[2]); if (!m || !isIp(m[1]) || !isIp(m[2])) return bad('invalid', 2);
    var x = X(dev); x.dhcpd = x.dhcpd || {}; x.dhcpd[a[3]] = Object.assign(x.dhcpd[a[3]] || {}, { start: m[1], end: m[2] });
    putG(dev, 'dhcpd|' + a[3], 'dhcpd address ' + a[2] + ' ' + a[3]); syncDhcpd(dev); return ok([]);
  });
  cmd('asa', CFG, 'dhcpd enable <w>', '在这个接口上开启 DHCP 服务', function (dev, a) { var x = X(dev); x.dhcpd = x.dhcpd || {}; x.dhcpd[a[2]] = Object.assign(x.dhcpd[a[2]] || {}, { on: true }); putG(dev, 'dhcpde|' + a[2], 'dhcpd enable ' + a[2]); return syncDhcpd(dev) || ok([]); });
  cmd('asa', CFG, 'dhcpd dns <ip>', '下发的 DNS', function (dev, a) { X(dev).dhcpdDns = a[2]; putG(dev, 'dhcpdns', 'dhcpd dns ' + a[2]); syncDhcpd(dev); return ok([]); });
  function syncDhcpd(dev) {
    var x = X(dev), a = C(dev).asa; if (!x.dhcpd) return null;
    dev.dhcp.enabled = true;
    dev.dhcp.pools = (dev.dhcp.pools || []).filter(function (p) { return !/^__asa_/.test(p.name); });
    var err = null;
    Object.keys(x.dhcpd).forEach(function (nif) {
      var d = x.dhcpd[nif]; if (!d.on || !d.start) return;
      var pn = Object.keys(a.nameif).filter(function (k) { return a.nameif[k] === nif; })[0];
      var p = pn && dev.ports.filter(function (q) { return q.name === pn; })[0];
      if (!p || !p.ip) { err = { lines: ['DHCPD: Interface ' + nif + ' must be configured with an IP address'], fail: true }; return; }
      if (!NE.sameSubnet(p.ip, p.mask, d.start)) { err = { lines: ['Address range subnet ' + d.start + ' is not the same as the interface ' + nif + ' subnet'], fail: true }; return; }
      var ex = []; if (NE.ipToInt(d.start) > NE.ipToInt(NE.networkOf(p.ip, p.mask)) + 1) ex.push({ start: NE.intToIp(NE.ipToInt(NE.networkOf(p.ip, p.mask)) + 1), end: NE.intToIp(NE.ipToInt(d.start) - 1) });
      dev.dhcp.pools.push({ name: '__asa_' + nif, network: NE.networkOf(p.ip, p.mask), mask: p.mask, gateway: p.ip, dns: x.dhcpdDns || null, excluded: ex.concat([{ start: NE.intToIp(NE.ipToInt(d.end) + 1), end: NE.intToIp(NE.ipToInt(NE.networkOf(p.ip, p.mask)) + Math.pow(2, 32 - p.mask) - 2) }]), leaseDays: 1, leases: [] });
      p.dhcpSelect = true;
    });
    return err;
  }
  cmd('asa', CFG, 'http server enable', '开启 ASDM 网页管理', function (dev) { putG(dev, 'http', 'http server enable'); return ok([]); });
  cmd('asa', CFG, 'http <ip> <mask> <w>', '允许这些地址用 ASDM 管理', function (dev, a) { putG(dev, 'http|' + a[1], 'http ' + a[1] + ' ' + a[2] + ' ' + a[3]); return ok([]); });
  cmd('asa', CFG, 'policy-map <w>', '策略映射（应用层检测）', function (dev, a) { return enterX(dev, 'pmap', '(config-pmap)', { name: a[1] }); });
  xmode('pmap');
  cmd('asa', 'xm-pmap', 'class <w>', '流分类', function (dev, a) { return enterX(dev, 'pmapc', '(config-pmap-c)', { name: a[1] }, true); });
  xmode('pmapc');
  cmd('asa', 'xm-pmapc', 'inspect <rest>', '对这类流量做应用层检测（如 inspect icmp 让 ping 回包能回来）', function (dev, a) {
    var w = a[1].split(' ')[0].toLowerCase(); var s = C(dev).asa.inspect = C(dev).asa.inspect || {}; s[w] = true;
    putG(dev, 'insp|' + w, '# policy-map global_policy / class inspection_default / inspect ' + a[1]);
    try { NE.__asaInspect && NE.__asaInspect(dev); } catch (e) {}
    return ok([]);
  });

  /* ======================= 执行包装：子模式里的交互与日志 ======================= */
  var origExec = CS.execute;
  CS.execute = function (dev, rawLine) {
    var c = dev.cisco || CS.init(dev), line = String(rawLine == null ? '' : rawLine).trim();
    if (c.pendingClear) { c.pendingClear = false; if (/^y(es)?$/i.test(line)) { try { NE.recomputeOspf(); } catch (e) {} return { lines: ['%OSPF-5-ADJCHG: Process ' + dev.ospf.pid + ', Nbr reset: Adjacency rebuilt'] }; } return { lines: [] }; }
    if (c.pendingSelf) {
      var ps = c.pendingSelf; c.pendingSelf = null;
      if (ps.step === 'user') { c.pendingSelf = { step: 'pass', how: ps.how, user: line }; return { lines: ['Password: '] }; }
      var okp = ps.user ? !!(c.users[ps.user] && c.users[ps.user].pw === line) : c.vty.pw === line;
      return { lines: okp ? ['', dev.hostname + (ps.user && c.users[ps.user].priv === 15 ? '#' : '>'), '// 已登录到本机（环回地址）'] : ['% Login invalid', '', '[Connection to 127.0.0.1 closed by foreign host]'] };
    }
    var before = c.mode, r = origExec.apply(this, arguments);
    var failed = (r.lines || []).some(function (l) { return /^%\s*(Invalid|Incomplete|Ambiguous)/.test(String(l).trim()); }) || r.failed;
    if (!failed && line && before !== 'priv' && before !== 'user' && c.mode === 'priv' && /^(end|exit)$/i.test(line)) syslog(dev, '%SYS-5-CONFIG_I: Configured from console by console');
    if (!failed && X(dev).natRulesPool) applyNatPools(dev);
    if (!failed && c.dbg && (c.dbg.icmp || c.dbg.packet) && /^ping /i.test(line)) {
      var m = /(\d+\.\d+\.\d+\.\d+)/.exec(line), src = (NE.primaryIp(dev) || {}).ip;
      if (m) for (var i = 0; i < 2; i++) r.lines = (r.lines || []).concat([c.dbg.icmp ? '*' + new Date().toTimeString().slice(0, 8) + ': ICMP: echo reply rcvd, src ' + m[1] + ', dst ' + src + ', topology BASE, dscp 0 topoid 0' : '*' + new Date().toTimeString().slice(0, 8) + ': IP: s=' + src + ' (local), d=' + m[1] + ', len 100, sending']);
    }
    return r;
  };

  /* ======================= LACP / PAgP 协商（两端模式要配得上才成组） ======================= */
  root.NEX_AGG = {
    /** 这个成员口能不能转发：两端都在聚合组时按协商规则判断；对端没聚合时 LACP / PAgP 不成组 */
    memberUp: function (dev, p) {
      if (p.trunkId == null) return true;
      var pr = NE.Net.peerOf(dev, p); if (!pr || !pr.port) return true;
      var a = role(p), b = pr.port.trunkId == null ? 'none' : role(pr.port);
      if (a === 'on') return b === 'on' || b === 'none';
      if (b === 'none') return false;
      if (a === 'active') return b === 'active' || b === 'passive';
      if (a === 'passive') return b === 'active';
      if (a === 'desirable') return b === 'desirable' || b === 'auto';
      if (a === 'auto') return b === 'desirable';
      return true;
    }
  };
  function role(p) {
    if (p.lacpRole) return p.lacpRole === 'manual' ? 'on' : p.lacpRole;
    return p.trunkMode === 'manual' ? 'on' : 'active';
  }

  /* ======================= 2026-12-23 补充 ======================= */
  // 已在特权模式再敲 enable：真机直接回到提示符
  cmd('ios', 'priv', 'enable', '进入特权模式（已经在特权模式就不变）', function () { return ok([]); });
  cmd('asa', 'priv', 'enable', '进入特权模式（已经在特权模式就不变）', function () { return ok([]); });
  // ASA 全局 twice NAT：nat (inside,outside) source dynamic any|对象 interface
  cmd('asa', CFG, 'nat <w> source dynamic <w> interface', '动态 PAT（twice NAT 写法）：源地址用出接口地址上网', function (dev, a, toks) {
    var c = C(dev), objs = c.asa.objs, name = toks[4];
    if (/^any$/i.test(name)) { name = 'obj_any'; objs[name] = objs[name] || { subnet: '0.0.0.0', mask: '0.0.0.0', host: null }; }
    if (!objs[name]) return { lines: ['ERROR: object (' + name + ') does not exist'], fail: true, hint: '先建对象：object network ' + name };
    var keep = c.obj; c.obj = name;
    var r = R.obj_pat(dev, ['nat', a[1], 'dynamic', 'interface']);
    c.obj = keep;
    if (r && (r.fail || r.err)) return r;
    putG(dev, 'twicenat|' + a[1] + '|' + name, 'nat ' + a[1] + ' source dynamic ' + toks[4] + ' interface');
    return ok([]);
  });
  // 给扩展命令模块（ext_cmds.js）用的工具
  Object.assign(root.NEX_CISCOX, { cmd: cmd, xmode: xmode, enterX: enterX, X: X, C: C, putG: putG, putSec: putSec, dropSec: dropSec, putIf: putIf, curIfNames: curIfNames, ifHead: ifHead, ok: ok, bad: bad, vrp: vrp, isIp: isIp });
})(window);
