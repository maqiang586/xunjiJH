/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：日志与告警（R11，NEX_LOG）—— 小哈 2026-12-25
 * ------------------------------------------------------------
 * 只新增，不改引擎 / UI：在 NE.execute 最外层再接一层（和 vrp_plus / comware 同样的做法），
 * 另外用状态比对（scan）发现变化：每执行一条命令后比一次，浏览器里每秒再比一次（拔插线、删设备这类不经过命令行的改动）。
 *
 * 产生的日志（三家各按真机原文格式，见下方 TPL）：
 *   端口 up / down / 管理性 down、OSPF 邻居建立 / 断开、STP 端口转发 / 阻塞、配置变更、远程登录。
 * 级别过滤（按手册缺省值）：
 *   华为：logbuffer（通道 4）缺省 warning；loghost（通道 2）缺省 informational；trapbuffer 收告警。
 *         info-center source default channel 4|logbuffer log level <级别>；channel 2|loghost 同理；info-center logbuffer size N；
 *         undo info-center enable / undo info-center logbuffer 关掉。
 *   H3C：logbuffer / loghost 缺省 informational；info-center source default logbuffer|loghost level <级别>；info-center logbuffer size N。
 *   思科：logging buffered 缺省 debugging；logging trap 缺省 informational；logging buffered [大小] [级别]、logging trap <级别>、no logging on。
 * 查看：display logbuffer [level x] [size n] / display trapbuffer [size n] / reset logbuffer / reset trapbuffer（华为、H3C）；
 *       show logging / clear logging（思科）。华为最新的在最上面，H3C、思科按时间顺序。
 * Syslog：日志同时发往 info-center loghost / logging host 配置的服务器（要能 ping 通），服务器收到的行和本机缓冲区里的行完全相同；
 *         旧模块（vrp_plus / comware）对同一条配置命令发的旧格式行会被替换成这一条，不会重复。
 * 日志状态存在模块内（按设备 id），不写进设备对象，所以不进存档、不进导出。
 *
 * 对外：NEX_LOG = {
 *   scan()                    立即比对一次状态并产生日志（测试 / 外部改动后调用）
 *   entries(dev, which?)      该设备的日志对象数组（which：'log' 缓冲区 | 'trap'），每条 { time, level, text, line }
 *   lines(dev)                缓冲区里的原文行（按时间顺序）
 *   push(dev, kind, args)     手动产生一条（kind：link | admin | ospf | stp | config | login）
 *   levels                    级别表 [emergencies … debugging]
 *   reset(dev?)               清空（不传 dev 清空全部）
 * }
 */
(function (root) {
  'use strict';
  var NE = root.NE;
  if (!NE || !NE.execute || root.NEX_LOG) return;
  var LV = ['emergencies', 'alert', 'critical', 'error', 'warning', 'notification', 'informational', 'debugging'];
  function lvOf(s) {
    if (s == null) return null; s = String(s).toLowerCase();
    if (/^[0-7]$/.test(s)) return +s;
    for (var i = 0; i < LV.length; i++) if (LV[i].indexOf(s.replace(/s$/, '')) === 0 || s.indexOf(LV[i].replace(/s$/, '')) === 0 || (i === 1 && /^alerts?$/.test(s)) || (i === 3 && /^errors?$/.test(s)) || (i === 4 && /^warnings?$/.test(s)) || (i === 5 && /^notifications?$/.test(s))) return i;
    return null;
  }
  function vendor(dev) { return dev.vendor === 'Cisco' ? 'cisco' : dev.vendor === 'H3C' ? 'h3c' : 'huawei'; }
  function isNet(dev) { return dev && dev.type !== 'pc' && dev.type !== 'server'; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function p3(n) { return (n < 10 ? '00' : n < 100 ? '0' : '') + n; }
  var clock = function () { return new Date(); };
  function stamp(v, d) {
    var dd = (d.getDate() < 10 ? ' ' : '') + d.getDate(), hms = p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
    if (v === 'huawei') return MON[d.getMonth()] + ' ' + p2(d.getDate()) + ' ' + d.getFullYear() + ' ' + hms;
    if (v === 'h3c') return '%' + MON[d.getMonth()] + ' ' + p2(d.getDate()) + ' ' + hms + ':' + p3(d.getMilliseconds()) + ' ' + d.getFullYear();
    return '*' + MON[d.getMonth()] + ' ' + dd + ' ' + hms + '.' + p3(d.getMilliseconds());
  }
  /* ---------------- 每台设备的状态 ---------------- */
  var ST = {};
  function S(dev) {
    var s = ST[dev.id];
    if (!s) {
      var v = vendor(dev);
      s = ST[dev.id] = { v: v, buf: [], trap: [], seq: 0, base: null, on: true, bufOn: true, size: 512, trapSize: 256,
        bufLv: v === 'huawei' ? 4 : v === 'h3c' ? 6 : 7, hostLv: 6, logged: 0, hostLogged: 0, dropped: 0, over: 0 };
    }
    return s;
  }
  /* ---------------- 三家原文模板 ----------------
   * 每个模板返回 [{ lv, body, trap? }]；body 不含时间戳和主机名。可信度见 HANDOFF（real = 手册 / 真机原文；typical = 常见格式）。 */
  function hwSeq(s) { return '[' + (s.seq++) + ']'; }
  var TPL = {
    huawei: {
      link: function (s, a) {
        var up = a.up, out = [{ lv: 4, body: '%%01IFPDT/4/IF_STATE(l)' + hwSeq(s) + ':Interface ' + a.ifn + ' has turned into ' + (up ? 'UP' : 'DOWN') + ' state.' }];
        out.push({ lv: up ? 2 : 1, trap: true, body: 'IFNET/' + (up ? '2' : '1') + '/IF_LINK' + (up ? 'UP' : 'DOWN') + ':OID 1.3.6.1.6.3.1.1.5.' + (up ? 4 : 3) + ' Interface ' + a.idx + ' turned into ' + (up ? 'UP' : 'DOWN') + ' state.(AdminStatus=' + (a.admin ? 'DOWN' : 'UP') + ',OperStatus=' + (up ? 'UP' : 'DOWN') + ',InterfaceName=' + a.ifn + ')' });
        return out;
      },
      ospf: function (s, a) {
        return [{ lv: 4, body: '%%01OSPF/4/NBR_CHANGE_E(l)' + hwSeq(s) + ':Neighbor changes event: neighbor status changed. (ProcessId=' + a.pid + ', NeighborAddress=' + a.addr + ', NeighborEvent=' + (a.up ? 'LoadingDone' : 'KillNbr') + ', NeighborPreviousState=' + (a.up ? 'Loading' : 'Full') + ', NeighborCurrentState=' + (a.up ? 'Full' : 'Down') + ')' }];
      },
      stp: function (s, a) {
        return [{ lv: 6, body: '%%01MSTP/6/SET_PORT_' + (a.fwd ? 'FORWARDING' : 'DISCARDING') + '(l)' + hwSeq(s) + ':In MSTP process 0 instance 0, MSTP set port ' + a.ifn + ' state as ' + (a.fwd ? 'forwarding' : 'discarding') + '.' }];
      },
      config: function (s, a) {
        return [{ lv: 5, body: '%%01SHELL/5/CMDRECORD(s)' + hwSeq(s) + ':Recorded command information. (Task=CO0, Ip=**, VpnName=, User=_SYSTEM_, AuthenticationMethod="Null", Command="' + a.cmd + '", Result=Success)' }];
      },
      login: function (s, a) {
        return [{ lv: 5, body: '%%01SHELL/5/LOGIN(l)' + hwSeq(s) + ':The user succeeded in logging in to VTY0. (UserType=' + (a.proto || 'Telnet') + ', UserName=**, AuthenticationMethod="Password", Ip=' + (a.ip || '**') + ', VpnName= )' }];
      }
    },
    h3c: {
      link: function (s, a) {
        return [{ lv: 3, body: 'IFNET/3/PHY_UPDOWN: Physical state on the interface ' + a.ifn + ' changed to ' + (a.up ? 'up' : 'down') + '.' },
          { lv: 5, body: 'IFNET/5/LINK_UPDOWN: Line protocol state on the interface ' + a.ifn + ' changed to ' + (a.up ? 'up' : 'down') + '.' }];
      },
      ospf: function (s, a) { return [{ lv: 5, body: 'OSPF/5/OSPF_NBR_CHG: OSPF ' + a.pid + ' Neighbor ' + a.addr + '(' + a.ifn + ') changed from ' + (a.up ? 'LOADING to FULL' : 'FULL to DOWN') + '.' }]; },
      stp: function (s, a) { return [{ lv: 6, body: 'STP/6/STP_' + (a.fwd ? 'FORWARDING' : 'DISCARDING') + ': Instance 0\'s port ' + a.ifn + ' has been set to ' + (a.fwd ? 'forwarding' : 'discarding') + ' state.' }]; },
      config: function (s, a) { return [{ lv: 6, body: 'SHELL/6/SHELL_CMD: -Line=con0-IPAddr=**-User=**; Command is ' + a.cmd }]; },
      login: function (s, a) { return [{ lv: 5, body: 'SHELL/5/SHELL_LOGIN: -Line=vty0-IPAddr=' + (a.ip || '**') + '-User=**; User logged in.' }]; }
    },
    cisco: {
      link: function (s, a) {
        var w = a.up ? 'up' : 'down';
        var l1 = a.admin ? { lv: 5, body: '%LINK-5-CHANGED: Interface ' + a.ifn + ', changed state to administratively down' } : { lv: 3, body: '%LINK-3-UPDOWN: Interface ' + a.ifn + ', changed state to ' + w };
        return [l1, { lv: 5, body: '%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + a.ifn + ', changed state to ' + w }];
      },
      ospf: function (s, a) { return [{ lv: 5, body: '%OSPF-5-ADJCHG: Process ' + a.pid + ', Nbr ' + a.rid + ' on ' + a.ifn + ' from ' + (a.up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: Interface down or detached') }]; },
      stp: function () { return []; }, // 思科缺省不记 STP 端口状态日志（要 debug / spanning-tree logging）
      config: function () { return [{ lv: 5, body: '%SYS-5-CONFIG_I: Configured from console by console' }]; },
      login: function (s, a) { return [{ lv: 5, body: '%SEC_LOGIN-5-LOGIN_SUCCESS: Login Success [user: ] [Source: ' + (a.ip || '0.0.0.0') + '] [localport: 23]' }]; }
    }
  };
  /* ---------------- Syslog 服务器 ---------------- */
  function loghosts(dev, s) {
    var hosts = [];
    try {
      // 只读：不调用 NEX_VRPX.X / NEX_CISCOX.C（它们会在设备对象上新建字段，进存档、干扰撤销）
      if (s.v === 'cisco') hosts = (dev.cisco && dev.cisco.loghost) || [];
      else hosts = ((dev.xcfg && dev.xcfg.g) || []).filter(function (e) { return /^info-center loghost\|/.test(e.k); }).map(function (e) { return e.k.split('|')[1]; });
    } catch (e) {}
    return hosts.concat(s.extraHosts || []).filter(function (h, i, a) { return h && a.indexOf(h) === i; });
  }
  function serverByIp(ip) {
    var all = NE.Net.devices;
    for (var i = 0; i < all.length; i++) { var d = all[i]; if (d.type !== 'server') continue; if ((d.ports || []).some(function (p) { return p.ip === ip; }) || d.ip === ip) return d; }
    return null;
  }
  function reachable(dev, ip) { try { var r = NE.reach(dev, ip); return !!(r && r.ok); } catch (e) { return false; } }
  function toServer(dev, s, line) {
    loghosts(dev, s).forEach(function (ip) {
      var t = serverByIp(ip); if (!t || !reachable(dev, ip)) return;
      t.syslog = (t.syslog || []).concat([line]).slice(-200);
      if (t.fs && t.fs.files) t.fs.files['/var/log/messages'] = (t.fs.files['/var/log/messages'] ? t.fs.files['/var/log/messages'] + '\n' : '') + line;
      s.hostLogged++;
    });
  }
  /* ---------------- 产生一条 ---------------- */
  function push(dev, kind, a) {
    if (!isNet(dev)) return [];
    var s = S(dev), fn = TPL[s.v][kind]; if (!fn) return [];
    var made = [];
    fn(s, a || {}).forEach(function (m) {
      var d = clock(), line = stamp(s.v, d) + (s.v === 'cisco' ? ': ' : ' ' + dev.hostname + ' ') + (m.trap ? '#' : '') + m.body;
      if (s.v === 'huawei' && m.trap) line = '#' + stamp(s.v, d) + ' ' + dev.hostname + ' ' + m.body;
      var e = { time: d.getTime(), level: m.lv, text: m.body, line: line, kind: kind, trap: !!m.trap };
      made.push(e);
      if (!s.on) return;
      if (m.trap) { s.trap.push(e); if (s.trap.length > s.trapSize) { s.trap.shift(); s.over++; } return; }
      if (s.bufOn && m.lv <= s.bufLv) { s.buf.push(e); s.logged++; while (s.buf.length > s.size) { s.buf.shift(); s.over++; } }
      if (m.lv <= s.hostLv) toServer(dev, s, line);
    });
    return made;
  }
  /* ---------------- 状态比对 ---------------- */
  function peer(dev, p) { try { return NE.Net.peerOf(dev, p); } catch (e) { return null; } }
  function linkState(dev, p) {
    if (p.shutdown) return 'admin';
    if (p.errDown || !p.cableId) return 'down';
    var pr = peer(dev, p), pp = pr && (pr.port || pr.p || pr[1]);
    if (pp && (pp.shutdown || pp.errDown)) return 'down';
    return 'up';
  }
  function fwdOf(dev, p, link) {
    var r = dev.stpState && dev.stpState.portRole && dev.stpState.portRole[p.id];
    if (!r || link !== 'up' || p.mode === 'routed') return null;
    return /alternate|backup|disabled/.test(r) ? 'disc' : 'fwd';
  }
  function snap(dev) {
    var o = { links: {}, stp: {}, ospf: {} };
    (dev.ports || []).forEach(function (p, i) {
      if (p.virtual || !p.name) return;
      var l = linkState(dev, p); o.links[p.id] = l;
      if (dev.stp && dev.stp.enabled !== false) { var f = fwdOf(dev, p, l); if (f) o.stp[p.id] = f; }
    });
    (dev.ospfNeighbors || []).forEach(function (n) { o.ospf[n.iface + '|' + n.address] = n; });
    return o;
  }
  function scan() {
    var seen = {};
    (NE.Net.devices || []).forEach(function (dev) {
      if (!isNet(dev)) return; seen[dev.id] = 1;
      var s = S(dev), now = snap(dev), was = s.base; s.base = now;
      if (!was) return; // 第一次见到这台设备：记基线，不补发历史日志
      (dev.ports || []).forEach(function (p, i) {
        var a = was.links[p.id], b = now.links[p.id]; if (a == null || b == null || a === b) return;
        var upNow = b === 'up', upWas = a === 'up';
        if (upNow === upWas) { if (b === 'admin' && s.v === 'cisco') push(dev, 'link', { ifn: p.name, idx: i + 1, up: false, admin: true }); return; }
        push(dev, 'link', { ifn: p.name, idx: i + 1, up: upNow, admin: b === 'admin' });
      });
      Object.keys(now.stp).forEach(function (k) {
        if (was.stp[k] === now.stp[k]) return;
        var p = (dev.ports || []).filter(function (x) { return x.id === k; })[0]; if (p) push(dev, 'stp', { ifn: p.name, fwd: now.stp[k] === 'fwd' });
      });
      var pid = (dev.ospf && dev.ospf.pid) || 1;
      Object.keys(now.ospf).forEach(function (k) { if (!was.ospf[k]) { var n = now.ospf[k]; push(dev, 'ospf', { pid: pid, addr: n.address, rid: n.routerId, ifn: n.iface, up: true }); } });
      Object.keys(was.ospf).forEach(function (k) { if (!now.ospf[k]) { var n = was.ospf[k]; push(dev, 'ospf', { pid: pid, addr: n.address, rid: n.routerId, ifn: n.iface, up: false }); } });
    });
    Object.keys(ST).forEach(function (id) { if (!seen[id] && !NE.Net.getDevice(id)) delete ST[id]; });
  }
  /* ---------------- 命令：级别配置 + 查看 ---------------- */
  function ok(lines) { return { lines: lines || [] }; }
  function hwHeader(s, which) {
    var t = which === 'trap';
    return [(t ? 'Trapping' : 'Logging') + ' buffer configuration and contents : ' + (s.on && (t || s.bufOn) ? 'enabled' : 'disabled'), 'Allowed max buffer size : 1024', 'Actual buffer size : ' + (t ? s.trapSize : s.size),
      'Channel number : ' + (t ? '3' : '4') + ' , Channel name : ' + (t ? 'trapbuffer' : 'logbuffer'), 'Dropped messages : 0', 'Overwritten messages : ' + s.over, 'Current messages : ' + (t ? s.trap : s.buf).length];
  }
  function showBuf(dev, s, which, lvl, size, reverse) {
    var list = (which === 'trap' ? s.trap : s.buf).filter(function (e) { return lvl == null || e.level <= lvl; });
    if (size) list = list.slice(-size);
    if (s.v === 'huawei') return hwHeader(s, which).concat([''], list.slice().reverse().map(function (e) { return e.line; }));
    var out = ['Log buffer: ' + (s.on && s.bufOn ? 'Enabled' : 'Disabled'), 'Max buffer size: 1024', 'Actual buffer size: ' + s.size, 'Dropped messages: 0', 'Overwritten messages: ' + s.over, 'Current messages: ' + s.buf.length];
    return out.concat((reverse ? list.slice().reverse() : list).map(function (e) { return e.line; }));
  }
  function ciscoShow(dev, s) {
    var hosts = loghosts(dev, s), n = s.buf.length;
    var out = ['Syslog logging: ' + (s.on ? 'enabled' : 'disabled') + ' (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', '',
      '    Console logging: level debugging, ' + s.logged + ' messages logged, xml disabled,', '                     filtering disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled',
      '    Buffer logging:  ' + (s.bufOn ? 'level ' + LV[s.bufLv].replace(/^(alert|error|warning|notification)$/, '$1s') + ', ' + s.logged + ' messages logged' : 'disabled') + ', xml disabled,', '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '',
      '    Trap logging: level ' + LV[s.hostLv].replace(/^(alert|error|warning|notification)$/, '$1s') + ', ' + s.hostLogged + ' message lines logged'];
    hosts.forEach(function (h) { out.push('        Logging to ' + h + '  (udp port 514, audit disabled,', '              link up),', '              ' + s.hostLogged + ' message lines logged,', '              0 message lines rate-limited,', '              0 message lines dropped-by-MD,', '              xml disabled, sequence number disabled', '              filtering disabled'); });
    out.push('        Logging Source-Interface:       VRF Name:', '', 'Log Buffer (' + (s.bufBytes || 4096) + ' bytes):', '');
    return out.concat(s.buf.map(function (e) { return e.line; }));
  }
  var RX = {
    disp: /^dis(?:p(?:l(?:a(?:y)?)?)?)?\s+/i,
    logb: /^log(?:b(?:u(?:f(?:f(?:e(?:r)?)?)?)?)?)?$/i,
    trapb: /^trapb(?:u(?:f(?:f(?:e(?:r)?)?)?)?)?$/i
  };
  function ciscoMode(dev) { return dev.cisco && dev.cisco.mode; }
  function inCfg(dev, s) { return s.v === 'cisco' ? /config|if|line|router|vlan|sub/i.test(ciscoMode(dev) || '') && ciscoMode(dev) !== 'priv' : !!(dev.cli && dev.cli.view && dev.cli.view !== 'user-view'); }
  function handle(dev, line, s) {
    var t = line.trim(), w = t.split(/\s+/), m;
    if (s.v !== 'cisco') {
      if (RX.disp.test(t) && w.length >= 2 && (RX.logb.test(w[1]) || RX.trapb.test(w[1]))) {
        var trap = RX.trapb.test(w[1]), lvl = null, size = null, rev = false;
        for (var i = 2; i < w.length; i++) {
          if (/^lev/i.test(w[i])) { lvl = lvOf(w[++i]); if (lvl == null) return { lines: [s.v === 'h3c' ? '% Wrong parameter found at \'^\' position.' : 'Error: Wrong parameter found at \'^\' position.'], failed: true }; }
          else if (/^siz/i.test(w[i])) size = +w[++i] || null;
          else if (/^rev/i.test(w[i]) && s.v === 'h3c') rev = true;
          else return null;
        }
        if (trap && s.v === 'h3c') return null;
        return ok(showBuf(dev, s, trap ? 'trap' : 'log', lvl, size, rev));
      }
      if ((m = /^reset\s+(logbuffer|trapbuffer)$/i.exec(t))) { if (/^log/i.test(m[1])) s.buf = []; else s.trap = []; return ok([]); }
      if (!inCfg(dev, s)) return null;
      if ((m = /^info-center source default channel (4|logbuffer) log (?:state on )?level (\S+)$/i.exec(t)) && s.v === 'huawei') return cfgLv(dev, s, 'bufLv', m[2], t);
      if ((m = /^info-center source default channel (2|loghost) log (?:state on )?level (\S+)$/i.exec(t)) && s.v === 'huawei') return cfgLv(dev, s, 'hostLv', m[2], t);
      if ((m = /^info-center source default logbuffer level (\S+)$/i.exec(t)) && s.v === 'h3c') return cfgLv(dev, s, 'bufLv', m[1], t);
      if ((m = /^info-center source default loghost level (\S+)$/i.exec(t)) && s.v === 'h3c') return cfgLv(dev, s, 'hostLv', m[1], t);
      if ((m = /^info-center logbuffer size (\d+)$/i.exec(t))) { s.size = Math.max(0, Math.min(1024, +m[1])); while (s.buf.length > s.size) { s.buf.shift(); s.over++; } return pass(dev, t); }
      if (/^undo info-center enable$/i.test(t)) { s.on = false; return pass(dev, t); }
      if (/^info-center enable$/i.test(t)) { s.on = true; return pass(dev, t); }
      if (/^undo info-center logbuffer$/i.test(t)) { s.bufOn = false; return pass(dev, t); }
      if (/^info-center logbuffer$/i.test(t)) { s.bufOn = true; return pass(dev, t); }
      return null;
    }
    // 思科
    var mode = ciscoMode(dev), isCfg = inCfg(dev, s);
    if (isCfg && /^do\s+/i.test(t)) { t = t.replace(/^do\s+/i, ''); isCfg = false; mode = 'priv'; }
    if (!isCfg) {
      if (/^sh(?:o(?:w)?)?\s+log(?:g(?:i(?:n(?:g)?)?)?)?$/i.test(t)) return (!mode || mode === 'user') ? null : ok(ciscoShow(dev, s));
      if (/^clear\s+logging$/i.test(t) && mode && mode !== 'user') { s.buf = []; return ok(['Clear logging buffer [confirm]']); }
      return null;
    }
    if ((m = /^logging buffered(?: (\d{4,}))?(?: (\S+))?$/i.exec(t))) { s.bufOn = true; if (m[1]) s.bufBytes = +m[1]; if (m[2]) { var l = lvOf(m[2]); if (l == null) return null; s.bufLv = l; } return pass(dev, t); }
    if (/^no logging buffered$/i.test(t)) { s.bufOn = false; return pass(dev, t); }
    if ((m = /^logging trap (\S+)$/i.exec(t))) return cfgLv(dev, s, 'hostLv', m[1], t);
    if (/^no logging on$/i.test(t)) { s.on = false; return pass(dev, t); }
    if (/^logging on$/i.test(t)) { s.on = true; return pass(dev, t); }
    return null;
  }
  function cfgLv(dev, s, key, word, line) { var l = lvOf(word); if (l == null) return null; s[key] = l; return pass(dev, line); }
  // 级别配置：交给原来的命令层记进配置；原来不认的，替它记进配置（display current-configuration / show running 能看到）
  function pass(dev, line) {
    var r = inner(dev, line) || { lines: [] };
    if (vendor(dev) !== 'cisco') push(dev, 'config', { cmd: line.trim() }); // 级别配置命令本身也记一条（按新级别过滤）
    if (!r.failed && !(r.lines || []).some(function (x) { return /^(Error|%)/.test(String(x).trim()); })) return r;
    try {
      if (vendor(dev) === 'cisco' && root.NEX_CISCOX && root.NEX_CISCOX.putG) root.NEX_CISCOX.putG(dev, 'nexlog|' + line.split(' ').slice(0, 2).join(' '), line);
      else if (root.NEX_VRPX && root.NEX_VRPX.putG) root.NEX_VRPX.putG(dev, 'nexlog|' + line.replace(/ level \S+$| \d+$/, ''), line);
    } catch (e) {}
    return { lines: [] };
  }
  var inner = NE.execute;
  function serversFor(dev) { var s = S(dev); return loghosts(dev, s).map(serverByIp).filter(Boolean); }
  NE.execute = function (dev, rawLine) {
    if (!dev || !isNet(dev)) return inner.apply(this, arguments);
    var s = S(dev), line = String(rawLine == null ? '' : rawLine);
    if (!s.base) scan();
    var h = handle(dev, line, s);
    if (h) { scan(); return h; }
    var wasCfg = inCfg(dev, s), mode0 = ciscoMode(dev), logs0 = (dev.logs || []).length;
    // 旧模块对配置命令发的旧格式 Syslog 行：先记下服务器上的条数，执行后去掉，换成本模块的同一行
    var srv = s.v !== 'cisco' && wasCfg ? serversFor(dev).map(function (t) { return [t, (t.syslog || []).length, t.fs && t.fs.files ? t.fs.files['/var/log/messages'] : undefined]; }) : [];
    var res = inner.apply(this, arguments);
    var failed = res && (res.failed || (res.lines || []).some(function (x) { return /^(Error:|% ?(Unrecognized|Incomplete|Wrong|Invalid|Ambiguous))/.test(String(x).trim()); }));
    srv.forEach(function (x) { var t = x[0]; if (t.syslog && t.syslog.length > x[1]) { t.syslog.length = x[1]; if (x[2] !== undefined && t.fs && t.fs.files) t.fs.files['/var/log/messages'] = x[2]; } });
    try {
      var cmd = line.trim();
      if (s.v !== 'cisco') {
        if (wasCfg && cmd && !failed && !/^(dis|display|quit|return|ping|tracert|undo terminal|screen-length|\?)/i.test(cmd) && !/\?$/.test(cmd)) push(dev, 'config', { cmd: cmd });
      } else {
        var mode1 = ciscoMode(dev);
        if (mode0 && mode0 !== 'priv' && mode0 !== 'user' && mode1 === 'priv') push(dev, 'config', {});
      }
      // 远程登录：引擎登录成功会在本机命令行写「已登录 X」
      if (/^(telnet|ssh|stelnet)\b/i.test(cmd) && dev.logs && dev.logs.length > logs0) {
        var hit = dev.logs.slice(logs0).map(function (l) { return l.t || ''; }).join('\n'), mm = /已登录\s*(\S+)/.exec(hit);
        if (mm) { var tgt = NE.Net.devices.filter(function (d) { return d.hostname === mm[1]; })[0]; var src = (dev.ports || []).filter(function (p) { return p.ip; })[0]; if (tgt) push(tgt, 'login', { ip: src ? src.ip : '', proto: /^ssh|^stel/i.test(cmd) ? 'SSH' : 'Telnet' }); }
      }
      scan();
    } catch (e) {}
    return res;
  };
  // 浏览器里定时比对（拔插线、删设备这类不经过命令行的改动）；放到空闲时执行，不和界面操作抢时间
  if (root.setInterval && root.document) root.setInterval(function () {
    var run = function () { try { scan(); } catch (e) {} };
    if (root.requestIdleCallback) root.requestIdleCallback(run, { timeout: 1000 }); else run();
  }, 1000);
  root.NEX_LOG = {
    scan: scan, push: push, levels: LV.slice(), levelOf: lvOf,
    entries: function (dev, which) { var s = S(dev); return (which === 'trap' ? s.trap : s.buf).slice(); },
    lines: function (dev) { return S(dev).buf.map(function (e) { return e.line; }); },
    reset: function (dev) { if (dev) delete ST[dev.id]; else ST = {}; },
    _setClock: function (fn) { clock = fn || function () { return new Date(); }; },
    _state: function (dev) { return S(dev); }
  };
})(typeof window !== 'undefined' ? window : this);
