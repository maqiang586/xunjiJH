/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：路由补全（OSPF / RIP 引入外部路由、默认路由下发、Stub 区域，BGP）
 * ------------------------------------------------------------
 * 共用引擎算完 OSPF / RIP 之后再跑这一层：
 *   · OSPF import-route static|direct|rip|bgp、default-route-advertise → 其它 OSPF 路由器学到 O_ASE 路由（优先级 150）；
 *     Stub / NSSA 区域里的路由器不收外部路由，由 ABR 给一条缺省路由（和真机一致）。
 *   · RIP import-route、default-route originate → 其它 RIP 路由器学到 RIP 路由。
 *   · BGP：peer 两端互配且地址可达才建立邻居（EBGP/IBGP），network / import-route 发布，
 *     按 AS_PATH 最短选路、EBGP 学到的可发给 IBGP、IBGP 学到的不再发给 IBGP（水平分割），带 AS 环路检测；
 *     peer x next-hop-local 改下一跳。装进路由表的协议为 BGP，优先级 255。
 * 配置命令在 vrp_plus.js 的表里注册（同一套视图机制）。
 */
(function (root) {
  'use strict';
  var NE = root.NE, VX = root.NEX_VRPX;
  if (!NE || !VX) return;
  var X = VX.X, cmd = VX.cmd, ok = VX.ok, err = VX.err, put = VX.put;

  function isIp(s) { return /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(String(s || '')); }
  function devs() { return NE.Net.devices || []; }
  function connected(d) {
    return NE.l3Interfaces(d).filter(function (i) { return i.ip && (i.kind !== 'port' || i.up); })
      .map(function (i) { return { dest: NE.networkOf(i.ip, i.mask), mask: i.mask, iface: i }; });
  }
  function ownsIp(d, ip) { return NE.l3Interfaces(d).some(function (i) { return i.ip === ip; }); }
  function routerOf(ip) { return devs().filter(function (d) { return ownsIp(d, ip); })[0] || null; }
  function hasBetter(d, dest, mask, pre) {
    return d.routes.some(function (r) { return r.dest === dest && r.mask === mask && (r.pre || 0) <= pre; }) ||
      connected(d).some(function (c) { return c.dest === dest && c.mask === mask; });
  }
  function addRoute(d, r) {
    d.routes = d.routes.filter(function (x) { return !(x.dest === r.dest && x.mask === r.mask && x.proto === r.proto && x.ext === r.ext); });
    d.routes.push(r);
  }
  /** d 到 target 设备的下一跳（走 target 的任一接口地址）：{ nextHop, ifaceName, cost } */
  function pathTo(d, target, proto) {
    var best = null;
    NE.l3Interfaces(target).forEach(function (ti) {
      if (!ti.ip) return;
      var lk = NE.routeLookup(d, ti.ip);
      if (lk.type === 'direct') { var c = { nextHop: ti.ip, ifaceName: lk.iface && lk.iface.name, cost: 0 }; if (!best || c.cost < best.cost) best = c; return; }
      if (lk.type === 'route' && lk.route && !lk.unreachable && (!proto || lk.route.proto === proto)) {
        var c2 = { nextHop: lk.route.nextHop, ifaceName: lk.iface && lk.iface.name, cost: lk.route.cost || 1 };
        if (!best || c2.cost < best.cost) best = c2;
      }
    });
    return best;
  }

  /* ======================= OSPF 外部路由 ======================= */
  function ospfx(d) { return d.xcfg && d.xcfg.ospf; }
  function areaType(d, a) { var o = ospfx(d); var t = o && o.areas && (o.areas[a] || o.areas[String(a)]); return t || null; }
  function areaKey(a) { return String(a) === '0' || String(a) === '0.0.0.0' ? '0' : String(a); }
  function ospfAreas(d) { return (d.ospfActiveIfaces || []).map(function (i) { return areaKey(i.area); }).filter(function (a, i, s) { return s.indexOf(a) === i; }); }
  function onlyStub(d) {
    var as = ospfAreas(d); if (!as.length) return false;
    return as.every(function (a) { return a !== '0' && /^(stub|nssa)$/.test(areaType(d, a) || '') || (a !== '0' && anyStub(a)); });
  }
  // 区域类型以任一台设备上的声明为准（真机要求区域内所有路由器一致）
  function anyStub(a) { return devs().some(function (d) { var t = areaType(d, a); return t && /^(stub|nssa)$/.test(t); }); }
  function ospfExternals() {
    devs().forEach(function (d) { if (d.routes) d.routes = d.routes.filter(function (r) { return r.proto !== 'O_ASE'; }); });
    var ospfDevs = devs().filter(function (d) { return d.ospf && d.ospf.enabled && (d.ospfActiveIfaces || []).length; });
    ospfDevs.forEach(function (asbr) {
      var o = ospfx(asbr); if (!o) return;
      var ext = [];
      var im = o.imports || {};
      if (im.static) asbr.routes.forEach(function (r) { if (r.proto === 'Static' && r.mask > 0) ext.push({ dest: r.dest, mask: r.mask, cost: im.static.cost, type: im.static.type }); });
      if (im.direct) connected(asbr).forEach(function (c) {
        var adv = (asbr.ospfActiveIfaces || []).some(function (i) { return NE.networkOf(i.ip, i.mask) === c.dest && i.mask === c.mask; });
        if (!adv) ext.push({ dest: c.dest, mask: c.mask, cost: im.direct.cost, type: im.direct.type });
      });
      if (im.rip) asbr.routes.forEach(function (r) { if (r.proto === 'RIP') ext.push({ dest: r.dest, mask: r.mask, cost: im.rip.cost, type: im.rip.type }); });
      if (im.bgp) asbr.routes.forEach(function (r) { if (r.proto === 'BGP') ext.push({ dest: r.dest, mask: r.mask, cost: im.bgp.cost, type: im.bgp.type }); });
      if (o.defaultRoute) {
        var hasDef = asbr.routes.some(function (r) { return r.mask === 0 && r.proto !== 'OSPF' && r.proto !== 'O_ASE'; });
        if (hasDef || o.defaultRoute.always) ext.push({ dest: '0.0.0.0', mask: 0, cost: o.defaultRoute.cost, type: 2 });
      }
      if (!ext.length) return;
      ospfDevs.forEach(function (r) {
        if (r === asbr) return;
        if (onlyStub(r)) return; // Stub 区域不收外部路由
        var p = pathTo(r, asbr, 'OSPF'); if (!p) return;
        ext.forEach(function (e) {
          var cost = e.type === 1 ? e.cost + (p.cost || 1) : e.cost;
          if (hasBetter(r, e.dest, e.mask, 150)) return;
          addRoute(r, { dest: e.dest, mask: e.mask, nextHop: p.nextHop, ifaceName: p.ifaceName, proto: 'O_ASE', pre: 150, cost: cost, ext: 'ospf' });
        });
      });
    });
    // Stub 区域：ABR 给区域内路由器一条缺省路由
    ospfDevs.forEach(function (abr) {
      var as = ospfAreas(abr); if (as.indexOf('0') < 0) return;
      as.forEach(function (a) {
        if (a === '0' || !(/^(stub|nssa)$/.test(areaType(abr, a) || '') || anyStub(a))) return;
        ospfDevs.forEach(function (r) {
          if (r === abr || ospfAreas(r).indexOf(a) < 0 || ospfAreas(r).indexOf('0') >= 0) return;
          var p = pathTo(r, abr, 'OSPF'); if (!p) return;
          if (hasBetter(r, '0.0.0.0', 0, 10)) return;
          addRoute(r, { dest: '0.0.0.0', mask: 0, nextHop: p.nextHop, ifaceName: p.ifaceName, proto: 'OSPF', pre: 10, cost: (p.cost || 1) + 1, ext: 'stub-default', area: a });
        });
      });
    });
  }

  /* ======================= RIP 外部路由 ======================= */
  function ripExternals() {
    var ripDevs = devs().filter(function (d) { return d.rip && d.rip.enabled; });
    ripDevs.forEach(function (src) {
      var o = src.xcfg && src.xcfg.rip; if (!o) return;
      var ext = [], im = o.imports || {};
      if (im.static) src.routes.forEach(function (r) { if (r.proto === 'Static' && r.mask > 0) ext.push({ dest: r.dest, mask: r.mask, cost: im.static.cost }); });
      if (im.direct) connected(src).forEach(function (c) { if (!(src.ripActiveIfaces || []).some(function (i) { return NE.networkOf(i.ip, i.mask) === c.dest; })) ext.push({ dest: c.dest, mask: c.mask, cost: im.direct.cost }); });
      if (im.ospf) src.routes.forEach(function (r) { if (r.proto === 'OSPF' || r.proto === 'O_ASE') ext.push({ dest: r.dest, mask: r.mask, cost: im.ospf.cost }); });
      if (im.bgp) src.routes.forEach(function (r) { if (r.proto === 'BGP') ext.push({ dest: r.dest, mask: r.mask, cost: im.bgp.cost }); });
      if (o.defaultRoute) ext.push({ dest: '0.0.0.0', mask: 0, cost: o.defaultRoute.cost });
      if (!ext.length) return;
      ripDevs.forEach(function (r) {
        if (r === src) return;
        var p = pathTo(r, src, 'RIP'); if (!p) return;
        ext.forEach(function (e) {
          var metric = (p.cost || 1) + 1 + (e.cost || 0); if (metric >= 16) return;
          if (hasBetter(r, e.dest, e.mask, 100)) return;
          addRoute(r, { dest: e.dest, mask: e.mask, nextHop: p.nextHop, ifaceName: p.ifaceName, proto: 'RIP', pre: 100, cost: metric, ext: 'rip' });
        });
      });
    });
  }

  /* ======================= BGP ======================= */
  function bgpOf(d) { var x = d.xcfg; return x && x.bgp && x.bgp.as ? x.bgp : null; }
  function bgpRid(d, b) { return b.rid || (d.ospf && d.ospf.routerId) || ((NE.primaryIp(d) || {}).ip) || '0.0.0.0'; }
  function localAddrTo(d, ip) {
    var lk = NE.routeLookup(d, ip);
    return lk && lk.iface ? lk.iface.ip : null;
  }
  function sessions() {
    var out = [];
    devs().forEach(function (a) {
      var ba = bgpOf(a); if (!ba) return;
      Object.keys(ba.peers || {}).forEach(function (pip) {
        var pr = ba.peers[pip], b = routerOf(pip), st = 'Idle', why = '';
        var bb = b && bgpOf(b);
        if (!b) why = '对端地址 ' + pip + ' 不属于任何设备';
        else if (!bb) why = b.hostname + ' 没有启用 BGP';
        else if (+pr.as !== +bb.as) why = 'peer 指定的 AS ' + pr.as + ' 与 ' + b.hostname + ' 的 AS ' + bb.as + ' 不一致';
        else {
          // 对端要反过来指向本端的某个地址
          var back = Object.keys(bb.peers || {}).filter(function (ip) { return ownsIp(a, ip); })[0];
          if (!back) why = b.hostname + ' 没有配置指向本端的 peer';
          else if (+bb.peers[back].as !== +ba.as) why = b.hostname + ' 上 peer ' + back + ' 的 AS 写成了 ' + bb.peers[back].as + '（本端是 ' + ba.as + '）';
          else {
            var lk = NE.routeLookup(a, pip);
            if (lk.type === 'none' || lk.unreachable) why = '到 ' + pip + ' 没有路由';
            else if (+ba.as !== +bb.as && lk.type !== 'direct' && !pr.multihop) why = 'EBGP 邻居不直连，需要 peer ' + pip + ' ebgp-max-hop';
            else { st = 'Established'; out.push({ a: a, b: b, peerIp: pip, backIp: back, ebgp: +ba.as !== +bb.as, cfg: pr }); }
          }
        }
        // R15：保持时间。已建立的会话因路由丢失（非直连口断开）收不到 Keepalive 时，等协商保持时间（两端取小，缺省 180 秒，0 表示不超时）到期才 Down；按虚拟时钟。
        // 简化：保持期间只保留邻居状态显示，BGP 路由按当前可达性即时重算（见 HANDOFF 1zd）。
        var tnow = root.NEX_CLOCK ? root.NEX_CLOCK.now() : Date.now();
        if (st === 'Established') { pr.estab = true; pr.lostAt = null; }
        else if (pr.estab && /没有路由/.test(why)) {
          var hb = bb && back && bb.peers[back] && bb.peers[back].hold, ha = pr.hold;
          var hold = (ha === 0 || hb === 0) ? 0 : Math.min(ha == null ? 180 : ha, hb == null ? 180 : hb);
          if (pr.lostAt == null) pr.lostAt = tnow;
          if (hold === 0 || tnow - pr.lostAt < hold * 1000) { st = 'Established'; why = ''; }
          else { pr.estab = false; pr.lostAt = null; why += '（保持时间 ' + hold + ' 秒到期，邻居 Down）'; }
        } else { pr.estab = false; pr.lostAt = null; }
        back = undefined;
        pr.state = st; pr.why = why;
      });
    });
    return out;
  }
  function recomputeBgp() {
    devs().forEach(function (d) { if (d.routes) d.routes = d.routes.filter(function (r) { return r.proto !== 'BGP'; }); if (d.xcfg && d.xcfg.bgp) d.xcfg.bgp.table = {}; });
    var bgpDevs = devs().filter(bgpOf); if (!bgpDevs.length) return;
    var ss = sessions();
    // 本地发布
    bgpDevs.forEach(function (d) {
      var b = bgpOf(d), t = b.table = {};
      function orig(dest, mask, how) { t[dest + '/' + mask] = { dest: dest, mask: mask, path: [], nextHop: '0.0.0.0', from: null, local: true, how: how, ibgp: false }; }
      (b.networks || []).forEach(function (n) {
        var have = connected(d).some(function (c) { return c.dest === n.dest && c.mask === n.mask; }) || d.routes.some(function (r) { return r.dest === n.dest && r.mask === n.mask; });
        if (have) orig(n.dest, n.mask, 'network');
      });
      var im = b.imports || {};
      if (im.direct) connected(d).forEach(function (c) { orig(c.dest, c.mask, 'direct'); });
      if (im.static) d.routes.forEach(function (r) { if (r.proto === 'Static') orig(r.dest, r.mask, 'static'); });
      if (im.ospf) d.routes.forEach(function (r) { if (r.proto === 'OSPF' || r.proto === 'O_ASE') orig(r.dest, r.mask, 'ospf'); });
      if (im.rip) d.routes.forEach(function (r) { if (r.proto === 'RIP') orig(r.dest, r.mask, 'rip'); });
    });
    // 迭代传播，直到不再变化
    for (var round = 0; round < 16; round++) {
      var changed = false;
      ss.forEach(function (s) {
        var ba = bgpOf(s.a), bb = bgpOf(s.b);
        Object.keys(ba.table).forEach(function (k) {
          var e = ba.table[k];
          if (!s.ebgp && e.ibgp) return; // IBGP 学到的不再发给 IBGP 邻居
          var path = s.ebgp ? [+ba.as].concat(e.path) : e.path.slice();
          if (path.indexOf(+bb.as) >= 0) return; // AS 环路
          var nh = e.local || s.ebgp || s.cfg.nextHopLocal ? s.backIp : e.nextHop;
          var cand = { dest: e.dest, mask: e.mask, path: path, nextHop: nh, from: s.a.id, fromIp: s.backIp, ibgp: !s.ebgp, local: false };
          var cur = bb.table[k];
          if (cur && cur.local) return;
          var better = !cur || path.length < cur.path.length || (path.length === cur.path.length && cur.ibgp && !cand.ibgp);
          if (better && (!cur || JSON.stringify([cur.path, cur.nextHop]) !== JSON.stringify([cand.path, cand.nextHop]))) { bb.table[k] = cand; changed = true; }
        });
      });
      if (!changed) break;
    }
    // 装进路由表
    bgpDevs.forEach(function (d) {
      var b = bgpOf(d);
      Object.keys(b.table).forEach(function (k) {
        var e = b.table[k]; if (e.local) return;
        if (hasBetter(d, e.dest, e.mask, 255)) { e.inRib = false; return; }
        var lk = NE.routeLookup(d, e.nextHop);
        if (lk.type === 'none' || lk.unreachable) { e.inRib = false; e.why = '下一跳 ' + e.nextHop + ' 不可达'; return; }
        e.inRib = true;
        addRoute(d, { dest: e.dest, mask: e.mask, nextHop: e.nextHop, proto: 'BGP', pre: 255, cost: 0 });
      });
    });
  }

  /* ======================= 挂到引擎的重算上 ======================= */
  var busy = false;
  function after() {
    if (busy) return; busy = true;
    try { ospfExternals(); ripExternals(); recomputeBgp(); ospfExternals(); ripExternals(); } catch (e) { /* 计算失败不影响原有路由 */ }
    busy = false;
  }
  ['recomputeOspf', 'recomputeRip'].forEach(function (f) {
    var orig = NE[f]; if (!orig) return;
    NE[f] = function () { var r = orig.apply(this, arguments); after(); return r; };
  });

  /* ======================= BGP 配置命令 ======================= */
  function bgpCfg(dev) { var x = X(dev); return x.bgp || (x.bgp = { as: null, rid: null, peers: {}, networks: [], imports: {} }); }
  function bgpLines(dev) {
    var b = bgpCfg(dev), L = [];
    if (b.rid) L.push({ k: 'router-id', t: 'router-id ' + b.rid });
    Object.keys(b.peers).forEach(function (ip) {
      var p = b.peers[ip];
      L.push({ k: 'peer|' + ip, t: 'peer ' + ip + ' as-number ' + p.as });
      if (p.multihop) L.push({ k: 'peer|' + ip + '|hop', t: 'peer ' + ip + ' ebgp-max-hop ' + p.multihop });
      if (p.connectIf) L.push({ k: 'peer|' + ip + '|if', t: 'peer ' + ip + ' connect-interface ' + p.connectIf });
      if (p.desc) L.push({ k: 'peer|' + ip + '|desc', t: 'peer ' + ip + ' description ' + p.desc });
      if (p.hold != null) L.push({ k: 'peer|' + ip + '|timer', t: 'peer ' + ip + ' timer keepalive ' + p.keepalive + ' hold ' + p.hold });
    });
    L.push({ k: 'ipv4-family unicast', t: 'ipv4-family unicast' }, { k: 'undo synchronization', t: '  undo synchronization' });
    (b.networks || []).forEach(function (n) { L.push({ k: 'net|' + n.dest, t: '  network ' + n.dest + ' ' + NE.prefixToMask(n.mask) }); });
    Object.keys(b.imports).forEach(function (k) { L.push({ k: 'imp|' + k, t: '  import-route ' + k }); });
    Object.keys(b.peers).forEach(function (ip) {
      var p = b.peers[ip];
      L.push({ k: 'peer|' + ip + '|en', t: '  peer ' + ip + ' enable' });
      if (p.nextHopLocal) L.push({ k: 'peer|' + ip + '|nhl', t: '  peer ' + ip + ' next-hop-local' });
    });
    var bk = VX.blk(dev, 'bgp', 'bgp ' + b.as, 60); bk.sub = L;
  }
  function recompute() { try { NE.recomputeOspf(); NE.recomputeRip(); } catch (e) {} }
  cmd(['sys'], /^bgp (\d+)$/i, function (dev, m) {
    if (dev.type === 'switch' && dev.l2only) return err('unrec');
    var b = bgpCfg(dev);
    if (b.as && +b.as !== +m[1]) return err('text', 'BGP is already running with AS number ' + b.as + '.', '一台设备只能跑一个 BGP 进程：先 undo bgp ' + b.as + '。');
    b.as = +m[1]; bgpLines(dev);
    return VX.enterX(dev, 'bgp', 'bgp');
  });
  cmd(['sys'], /^undo bgp( \d+)?$/i, function (dev) { var x = X(dev); delete x.bgp; delete x.blk.bgp; recompute(); return ok(['Warning: The BGP process will be deleted. Continue? [Y/N]:y']); });
  cmd(['bgp'], /^router-id (\S+)$/i, function (dev, m) { if (!isIp(m[1])) return err('wrong'); bgpCfg(dev).rid = m[1]; bgpLines(dev); return ok([]); });
  cmd(['bgp'], /^peer (\S+) as-number (\d+)$/i, function (dev, m) {
    if (!isIp(m[1])) return err('wrong');
    var b = bgpCfg(dev); b.peers[m[1]] = Object.assign(b.peers[m[1]] || {}, { as: +m[2] }); bgpLines(dev); recompute(); return ok([]);
  });
  cmd(['bgp'], /^undo peer (\S+)( as-number \d+)?$/i, function (dev, m) { delete bgpCfg(dev).peers[m[1]]; bgpLines(dev); recompute(); return ok([]); });
  cmd(['bgp', 'bgpaf'], /^peer (\S+) (ebgp-max-hop( (\d+))?|connect-interface (\S+)|next-hop-local|description (.+)|enable|password (cipher|simple) \S+|timer keepalive \d+ hold \d+)$/i, function (dev, m) {
    var p = bgpCfg(dev).peers[m[1]]; if (!p) return err('text', 'The peer ' + m[1] + ' does not exist.', '先 peer ' + m[1] + ' as-number <AS号>。');
    var k = m[2].toLowerCase();
    if (/^ebgp-max-hop/.test(k)) p.multihop = m[4] ? +m[4] : 255;
    if (m[5]) p.connectIf = VX.normIf(m[5]);
    if (k === 'next-hop-local') p.nextHopLocal = true;
    if (m[6]) p.desc = m[6];
    // R15：BGP 定时器（华为命令参考 peer timer：keepalive 0–21845，hold 0 或 3–65535，缺省 60 / 180）
    var tm = /^timer keepalive (\d+) hold (\d+)$/.exec(k);
    if (tm) { var ka = +tm[1], ho = +tm[2]; if (ka > 21845 || ho > 65535 || (ho > 0 && ho < 3)) return err('wrong'); p.keepalive = ka; p.hold = ho; }
    bgpLines(dev); recompute(); return ok([]);
  });
  cmd(['bgp', 'bgpaf'], /^network (\S+)( (\S+))?$/i, function (dev, m) {
    if (!isIp(m[1])) return err('wrong');
    var len = m[3] ? (/^\d+$/.test(m[3]) ? +m[3] : NE.maskToPrefix(m[3])) : (+m[1].split('.')[0] < 128 ? 8 : +m[1].split('.')[0] < 192 ? 16 : 24);
    var net = NE.networkOf(m[1], len), b = bgpCfg(dev);
    if (!b.networks.some(function (n) { return n.dest === net && n.mask === len; })) b.networks.push({ dest: net, mask: len });
    bgpLines(dev); recompute(); return ok([]);
  });
  cmd(['bgp', 'bgpaf'], /^undo network (\S+)( (\S+))?$/i, function (dev, m) { var b = bgpCfg(dev); b.networks = b.networks.filter(function (n) { return n.dest !== m[1]; }); bgpLines(dev); recompute(); return ok([]); });
  cmd(['bgp', 'bgpaf'], /^import-route (direct|static|ospf( \d+)?|rip( \d+)?)$/i, function (dev, m) { bgpCfg(dev).imports[m[1].split(' ')[0].toLowerCase()] = {}; bgpLines(dev); recompute(); return ok([]); });
  cmd(['bgp', 'bgpaf'], /^undo import-route (direct|static|ospf|rip).*$/i, function (dev, m) { delete bgpCfg(dev).imports[m[1].toLowerCase()]; bgpLines(dev); recompute(); return ok([]); });
  cmd(['bgp'], /^ipv4-family unicast$/i, function (dev) { return VX.enterX(dev, 'bgpaf', 'bgp-af-ipv4'); });
  cmd(['bgp', 'bgpaf'], /^(undo synchronization|summary automatic|preference \d+ \d+ \d+|maximum load-balancing \d+)$/i, function (dev) { return ok([]); });

  /* ======================= 查看 ======================= */
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
  function bgpPeerLines(dev) {
    var b = bgpOf(dev);
    if (!b) return ['Info: BGP is not configured.', '// 提示：系统视图 bgp <AS号> 进入，再 peer <对端地址> as-number <对端AS>。'];
    recomputeBgp();
    var out = [' BGP local router ID : ' + bgpRid(dev, b), ' Local AS number : ' + b.as, ' Total number of peers : ' + Object.keys(b.peers).length + '\t\t  Peers in established state : ' + Object.keys(b.peers).filter(function (ip) { return b.peers[ip].state === 'Established'; }).length, '',
      '  Peer            V          AS  MsgRcvd  MsgSent  OutQ  Up/Down       State  PrefRcv'];
    Object.keys(b.peers).forEach(function (ip) {
      var p = b.peers[ip], rcv = Object.keys(b.table || {}).filter(function (k) { return b.table[k].fromIp === ip; }).length;
      out.push('  ' + pad(ip, 16) + pad('4', 11) + pad(p.as, 4) + pad(p.state === 'Established' ? '      12' : '       0', 9) + pad(p.state === 'Established' ? '      13' : '       0', 9) + pad('     0', 6) + pad(p.state === 'Established' ? '  00:05:12' : '  00:00:00', 14) + pad(p.state, 13) + rcv);
    });
    Object.keys(b.peers).forEach(function (ip) { if (b.peers[ip].state !== 'Established' && b.peers[ip].why) out.push('// ' + ip + '：' + b.peers[ip].why); });
    return out;
  }
  function bgpTableLines(dev) {
    var b = bgpOf(dev); if (!b) return ['Info: BGP is not configured.'];
    recomputeBgp();
    var out = [' BGP Local router ID is ' + bgpRid(dev, b), ' Status codes: * - valid, > - best, d - damped,', '               h - history,  i - internal, s - suppressed, S - Stale', '               Origin : i - IGP, e - EGP, ? - incomplete', '',
      ' Total Number of Routes: ' + Object.keys(b.table || {}).length, '      Network            NextHop        MED        LocPrf    PrefVal Path/Ogn', ''];
    Object.keys(b.table || {}).forEach(function (k) {
      var e = b.table[k];
      out.push(' ' + (e.local || e.inRib !== false ? '*>' : '* ') + (e.ibgp ? 'i' : ' ') + ' ' + pad(e.dest + '/' + e.mask, 19) + pad(e.local ? '0.0.0.0' : e.nextHop, 15) + pad('0', 11) + pad(e.ibgp ? '100' : '', 10) + pad('0', 8) + (e.path.join(' ') + (e.local && e.how !== 'network' ? '?' : 'i')).trim());
    });
    return out;
  }
  cmd('*', /^(display|dis) bgp peer( verbose)?$/i, function (dev) { return ok(bgpPeerLines(dev)); });
  cmd('*', /^(display|dis) bgp routing-table( .*)?$/i, function (dev) { return ok(bgpTableLines(dev)); });
  cmd('*', /^(display|dis) ospf( \d+)? lsdb( brief)?$/i, function (dev) {
    if (!dev.ospf || !dev.ospf.enabled) return err('text', 'OSPF is not enabled.');
    try { NE.recomputeOspf(); } catch (e) {}
    var rid = dev.ospf.routerId || '0.0.0.0';
    var out = ['', '\t OSPF Process ' + (dev.ospf.pid || 1) + ' with Router ID ' + rid, '\t\t Link State Database', ''];
    var areas = ospfAreas(dev);
    areas.forEach(function (a) {
      out.push('\t\t         Area: ' + NE.intToIp(+a || 0));
      out.push(' Type      LinkState ID    AdvRouter          Age  Len   Sequence   Metric');
      var members = devs().filter(function (d) { return d.ospf && d.ospf.enabled && ospfAreas(d).indexOf(a) >= 0 && (d === dev || reachableOspf(dev, d)); });
      members.forEach(function (d) {
        var r = d.ospf.routerId || '0.0.0.0';
        out.push(' ' + pad('Router', 10) + pad(r, 16) + pad(r, 19) + pad('  62', 5) + pad('  48', 6) + pad('80000005', 11) + '1');
      });
      (dev.ospfNeighbors || []).filter(function (n) { return areaKey(n.area) === a; }).forEach(function (n) {
        out.push(' ' + pad('Network', 10) + pad(n.address, 16) + pad(n.routerId, 19) + pad('  60', 5) + pad('  32', 6) + pad('80000002', 11) + '0');
      });
      out.push('');
    });
    var ase = dev.routes.filter(function (r) { return r.proto === 'O_ASE'; });
    if (ase.length) {
      out.push('\t\t AS External Database', ' Type      LinkState ID    AdvRouter          Age  Len   Sequence   Metric');
      ase.forEach(function (r) { var src = routerOf(r.nextHop); out.push(' ' + pad('External', 10) + pad(r.dest, 16) + pad(src && src.ospf ? src.ospf.routerId : r.nextHop, 19) + pad('  40', 5) + pad('  36', 6) + pad('80000001', 11) + r.cost); });
    }
    return ok(out);
  });
  function reachableOspf(a, b) { return a.routes.some(function (r) { return r.proto === 'OSPF' && ownsNet(b, r.dest, r.mask); }) || (a.ospfNeighbors || []).some(function (n) { return ownsIp(b, n.address); }); }
  function ownsNet(d, dest, mask) { return NE.l3Interfaces(d).some(function (i) { return i.ip && NE.networkOf(i.ip, i.mask) === dest && i.mask === mask; }); }

  root.NEX_ROUTEX = { recomputeBgp: recomputeBgp, ospfExternals: ospfExternals, ripExternals: ripExternals, sessions: sessions, bgpPeerLines: bgpPeerLines, bgpTableLines: bgpTableLines, bgpCfg: bgpCfg };
})(window);
