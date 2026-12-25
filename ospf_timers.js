/* R14 OSPF 定时器与邻居协商（H）· Copyright (c) 2026 MQ
 * 判定（两端接口参数比对，RFC 2328 10.5 收 Hello 的检查项 + 厂商手册）：
 *   Hello 间隔、Dead 间隔不一致 → 丢 Hello，邻居起不来（三家一致）；缺省广播/P2P 10/40，NBMA/P2MP 30/120；只改 hello 时 dead = 4×hello（思科手册明确；华为/H3C 待真机核对）。
 *   认证方式或密钥不一致（接口认证优先，没有再看区域认证）→ 邻居起不来。
 *   区域类型（stub / nssa）不一致 → E/N 位不符，邻居起不来。
 *   MTU 不一致：思科缺省检查 MTU；华为、H3C 缺省不检查（DD 报文 MTU 填 0），配 ospf mtu-enable 后才检查 → 检查的一端卡 ExStart。
 * 定时：邻居 Dead 倒计时、建立时长按虚拟时钟（sim_clock.js）；邻居在对端消失、本端接口仍 up 时（如中间交换机后面断线），
 *   保留到 Dead 时间到才删（期间状态 Full，路由已不可用，和真机黑洞期一致；路由表不保留旧路由是简化，见 HANDOFF）；本端接口 down 立即删。
 * 显示：华为 display ospf peer 的 Dead timer / Neighbor is up for；H3C display ospf peer 按 Comware 7 版式；思科 show ip ospf neighbor 的 Pri / 角色 / Dead Time。 */
(function (root) {
  var NE = root.NE; if (!NE) return;
  var CK = function () { return root.NEX_CLOCK ? root.NEX_CLOCK.now() : Date.now(); };
  var seen = {}, ghosts = {}, mism = {};
  function xo(d) { return (d.xcfg && d.xcfg.ospf) || {}; }
  function ifx(d, n) { var o = xo(d).ifc || {}; return o[n] || {}; }
  function areaNorm(a) { a = String(a == null ? '0' : a); if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) { var p = a.split('.').map(Number); return String(((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]); } return String(+a); }
  function netType(d, i) { if (/^loop/i.test(i.name)) return 'p2p'; return ifx(d, i.name).netType || 'broadcast'; }
  function timers(d, i) {
    var x = ifx(d, i.name), nb = /^(nbma|p2mp)$/.test(netType(d, i));
    var h = x.hello || (nb ? 30 : 10), dd = x.dead || (x.hello ? 4 * x.hello : (nb ? 120 : 40));
    return { hello: h, dead: dd };
  }
  function auth(d, i) {
    var x = ifx(d, i.name);
    if (x.auth && typeof x.auth === 'object') return x.auth;
    if (x.auth === 'message-digest') return { mode: 'md5', key: x.key || '' };
    if (x.auth === 'null') return { mode: 'none', key: '' };
    if (x.authType === 'simple') return { mode: 'simple', key: x.skey || '' };
    var aa = xo(d).areaAuth || {}, k = Object.keys(aa).filter(function (z) { return areaNorm(z) === areaNorm(i.area); })[0];
    return k ? aa[k] : { mode: 'none', key: '' };
  }
  function areaType(d, i) { var ar = xo(d).areas || {}, k = Object.keys(ar).filter(function (z) { return areaNorm(z) === areaNorm(i.area); })[0]; return k ? String(ar[k]).split(' ')[0] : 'normal'; }
  function mtu(d, i) {
    var x = ifx(d, i.name); if (x.mtu) return x.mtu;
    var lines = (d.xcfg && d.xcfg.ifc && d.xcfg.ifc[i.name]) || [];
    for (var k = 0; k < lines.length; k++) { var m = /mtu (\d+)/.exec(lines[k].t || ''); if (m && lines[k].k === 'mtu') return +m[1]; }
    return 1500;
  }
  function checksMtu(d, i) { return d.vendor === 'Cisco' || !!ifx(d, i.name).mtuEnable; }
  function check(a, ai, b, bi) {
    var ta = timers(a, ai), tb = timers(b, bi), why = null;
    if (ta.hello !== tb.hello) why = { why: 'hello', a: ta.hello, b: tb.hello };
    else if (ta.dead !== tb.dead) why = { why: 'dead', a: ta.dead, b: tb.dead };
    else { var x = auth(a, ai), y = auth(b, bi); if (x.mode !== y.mode || (x.mode !== 'none' && x.key !== y.key)) why = { why: 'auth', a: x.mode, b: y.mode }; }
    if (!why && areaType(a, ai) !== areaType(b, bi)) why = { why: 'areatype', a: areaType(a, ai), b: areaType(b, bi) };
    if (!why && mtu(a, ai) !== mtu(b, bi) && (checksMtu(a, ai) || checksMtu(b, bi))) why = { why: 'mtu', a: mtu(a, ai), b: mtu(b, bi), state: 'ExStart' };
    if (why) { mism[a.id + '|' + ai.name] = Object.assign({ peer: b.hostname }, why); mism[b.id + '|' + bi.name] = Object.assign({ peer: a.hostname }, why, { a: why.b, b: why.a }); }
    return why;
  }
  function ifUp(d, iname) {
    var i = (d.ospfActiveIfaces || []).filter(function (x) { return x.name === iname; })[0]; if (!i) return false;
    if (i.kind === 'port') { var p = NE.Net.getPort(d, i.portId); return !!(p && NE.Net.physUp(p) && !p.shutdown); }
    return true;
  }
  function phase(k) { var h = 0; for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0; return h % 997 / 997; }
  function after() {
    var t = CK(), cur = {};
    NE.Net.devices.forEach(function (d) {
      (d.ospfNeighbors || []).forEach(function (n) {
        var k = d.id + '|' + n.routerId + '|' + n.iface; cur[k] = 1;
        if (!seen[k]) seen[k] = { since: t, ph: phase(k) };
        if (!n.ghost) { var ii = (d.ospfActiveIfaces || []).filter(function (x) { return x.name === n.iface; })[0]; if (ii) seen[k].tm = timers(d, ii); }
        delete ghosts[k];
      });
    });
    Object.keys(seen).forEach(function (k) {
      if (cur[k]) return;
      var p = k.split('|'), d = NE.Net.getDevice(p[0]);
      if (!d || !d.ospf || !d.ospf.enabled || !ifUp(d, p[2])) { delete seen[k]; delete ghosts[k]; return; }
      if (!ghosts[k]) { var i = (d.ospfActiveIfaces || []).filter(function (x) { return x.name === p[2]; })[0], tm = seen[k].tm || timers(d, i); ghosts[k] = { until: t + rem(k, tm) * 1000, area: i.area, addr: seen[k].addr || '' }; }
      if (ghosts[k].until <= t) { delete ghosts[k]; delete seen[k]; return; }
      var g = ghosts[k]; d.ospfNeighbors = d.ospfNeighbors || [];
      d.ospfNeighbors.push({ routerId: p[1], address: g.addr, iface: p[2], state: 'Full', area: g.area, priority: 1, ghost: true });
    });
    NE.Net.devices.forEach(function (d) { (d.ospfNeighbors || []).forEach(function (n) { var k = d.id + '|' + n.routerId + '|' + n.iface; if (seen[k] && n.address) seen[k].addr = n.address; }); });
  }
  function rem(k, tm) { var s = seen[k]; if (!s) return tm.dead; var el = (CK() - s.since) / 1000 + s.ph * tm.hello; return Math.max(1, Math.round(tm.dead - (el % tm.hello))); }
  function nbrTimes(d, n) {
    var k = d.id + '|' + n.routerId + '|' + n.iface, i = (d.ospfActiveIfaces || []).filter(function (x) { return x.name === n.iface; })[0] || { name: n.iface }, tm = timers(d, i);
    var dead = ghosts[k] ? Math.max(0, Math.round((ghosts[k].until - CK()) / 1000)) : rem(k, tm);
    var up = seen[k] ? Math.max(0, Math.floor((CK() - seen[k].since) / 1000)) : 0;
    return { dead: dead, up: up, hello: tm.hello, deadInt: tm.dead };
  }
  function hms(s) { var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return [h, m, x].map(function (v) { return ('0' + v).slice(-2); }).join(':'); }
  function peerPri(n) {
    var pd = NE.Net.devices.filter(function (d) { return d.ospf && d.ospf.routerId === n.routerId; })[0];
    var pi = pd && (pd.ospfActiveIfaces || []).filter(function (i) { return i.ip === n.address; })[0];
    var x = pd && pi ? ifx(pd, pi.name) : {}; return x.drPrio != null ? x.drPrio : 1;
  }
  /* 邻居在本网段的角色：DR / BDR / DROther；P2P 为 '-' */
  function role(d, n) {
    var i = (d.ospfActiveIfaces || []).filter(function (x) { return x.name === n.iface; })[0]; if (!i) return '-';
    if (netType(d, i) === 'p2p') return '-';
    var c = [{ rid: d.ospf.routerId, pri: ifx(d, i.name).drPrio != null ? ifx(d, i.name).drPrio : 1 }];
    (d.ospfNeighbors || []).forEach(function (m) { if (m.iface === n.iface && !m.ghost) c.push({ rid: m.routerId, pri: peerPri(m) }); });
    var el = c.filter(function (x) { return x.pri > 0; }).sort(function (x, y) { return y.pri - x.pri || NE.ipToInt(y.rid) - NE.ipToInt(x.rid); });
    return el[0] && el[0].rid === n.routerId ? 'DR' : el[1] && el[1].rid === n.routerId ? 'BDR' : 'DROther';
  }
  function meRole(d, n) { var i = (d.ospfActiveIfaces || []).filter(function (x) { return x.name === n.iface; })[0]; if (!i || netType(d, i) === 'p2p') return '-'; return role(d, { routerId: d.ospf.routerId, iface: n.iface }); }
  function shownState(d, n) { if (n.state !== 'Full') return n.state; var r = role(d, n), me = meRole(d, n); if (r === '-') return 'Full'; return (r === 'DROther' && me === 'DROther') ? '2-Way' : 'Full'; }
  function h3If(nm) { return String(nm).replace(/^GigabitEthernet/i, 'GE').replace(/^Ten-GigabitEthernet/i, 'XGE').replace(/^Vlan-interface/i, 'Vlan').replace(/^Vlanif/i, 'Vlan').replace(/^LoopBack/i, 'Loop'); }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
  /* H3C display ospf peer（Comware 7 版式，依据 H3C OSPF 命令参考 display ospf peer 示例） */
  function h3Peer(dev) {
    if (!dev.ospf || !dev.ospf.enabled) return null;
    NE.recomputeOspf();
    var out = ['', '         OSPF Process ' + (dev.ospf.pid || 1) + ' with Router ID ' + (dev.ospf.routerId || '0.0.0.0'), '               Neighbor Brief Information'];
    var by = {}; (dev.ospfNeighbors || []).forEach(function (n) { var a = String(n.area); (by[a] = by[a] || []).push(n); });
    Object.keys(by).forEach(function (a) {
      out.push('', ' Area: ' + (/\./.test(a) ? a : [a >>> 24 & 255, a >>> 16 & 255, a >>> 8 & 255, a & 255].join('.')));
      out.push(' Router ID       Address         Pri Dead-Time  State             Interface');
      by[a].forEach(function (n) { var t = nbrTimes(dev, n), st = shownState(dev, n), r = role(dev, n); out.push(' ' + pad(n.routerId, 16) + pad(n.address, 16) + pad(peerPri(n), 4) + pad(t.dead, 11) + pad(st === 'Full' || st === '2-Way' ? st + '/' + (r === '-' ? ' -' : r) : st, 18) + h3If(n.iface)); });
    });
    return out;
  }
  /* 思科 show ip ospf neighbor 行（IOS 配置指南 OSPF 示例：Neighbor ID / Pri / State / Dead Time / Address / Interface） */
  function ciscoRows(dev, cname) {
    NE.recomputeOspf();
    return (dev.ospfNeighbors || []).map(function (n) {
      var t = nbrTimes(dev, n), st = shownState(dev, n), r = role(dev, n);
      var s = ({ Full: 'FULL', '2-Way': '2WAY', ExStart: 'EXSTART', Init: 'INIT' })[st] || String(st).toUpperCase();
      s += '/' + (r === '-' ? '  -' : r.toUpperCase());
      return pad(n.routerId, 16) + pad(String(peerPri(n)).padStart(3), 6) + pad(s, 16) + pad(hms(t.dead), 12) + pad(n.address, 16) + cname(n.iface);
    });
  }
  function why(dev) { var o = []; Object.keys(mism).forEach(function (k) { var p = k.split('|'); if (p[0] !== dev.id) return; var m = mism[k];
    o.push(p[1] + ' 与 ' + m.peer + '：' + ({ hello: 'Hello 间隔不一致（本端 ' + m.a + ' 秒，对端 ' + m.b + ' 秒），收到的 Hello 被丢弃', dead: 'Dead 间隔不一致（本端 ' + m.a + ' 秒，对端 ' + m.b + ' 秒）', auth: '认证不一致（本端 ' + m.a + '，对端 ' + m.b + '，或密钥不同）', areatype: '区域类型不一致（本端 ' + m.a + '，对端 ' + m.b + '）', mtu: 'MTU 不一致（本端 ' + m.a + '，对端 ' + m.b + '），卡在 ExStart' })[m.why]); });
    return o; }
  function reset() { seen = {}; ghosts = {}; mism = {}; }
  root.NEX_OSPFT = { begin: function () { mism = {}; }, check: function (a, ai, b, bi) { return check(a, ai, b, bi); }, after: function () { after(); }, times: nbrTimes, hms: hms, role: role, shownState: shownState, peerPri: peerPri, timers: timers, h3Peer: h3Peer, ciscoRows: ciscoRows, why: why, reset: reset, _clearMism: function () { mism = {}; } };
  if (root.NEX_CLOCK) root.NEX_CLOCK.onTick(function () { if (Object.keys(ghosts).length) try { NE.recomputeOspf(); } catch (e) {} });
  // H3C：display ospf peer（不带 verbose）按 Comware 7 版式
  var prev = NE.execute;
  NE.execute = function (dev, raw) {
    var line = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (dev && dev.vendor === 'H3C' && !(dev.cli && dev.cli.pending) && /^dis(p(l(ay?)?)?)? ospf( \d+)? peer$/i.test(line)) { var o = h3Peer(dev); if (o) return { lines: o }; }
    return prev.apply(this, arguments);
  };
})(typeof window !== 'undefined' ? window : this);
