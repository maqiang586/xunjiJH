/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：协议事件与调试输出（OSPF 邻居变化）
 * ------------------------------------------------------------
 * 每敲一条命令，比较全网 OSPF 邻居表的前后变化：
 *   - 邻居建立 / 断开时，在这台设备的终端打出真机同样的日志（思科 %OSPF-5-ADJCHG，华为/H3C NBR_CHANGE）；
 *   - 打开了 OSPF 调试的设备（思科 debug ip ospf adj / events，华为/H3C debugging ospf … + terminal monitor/debugging），
 *     再打出邻接建立的调试过程（2WAY → EXSTART → EXCHANGE → LOADING → FULL）。
 * 变化发生在别的设备上时，消息先排队，等你在那台设备上敲下一条命令时一起显示（和真机的控制台日志一样是“异步”到达的）。
 */
(function (root) {
  'use strict';
  var NE = root.NE;
  if (!NE || !NE.execute || !NE.Net) return;
  var prev = NE.execute;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function tsCisco() { var d = new Date(); return '*' + MON[d.getMonth()] + ' ' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + '.' + String(d.getMilliseconds() + 1000).slice(1); }
  function tsVrp() { var d = new Date(); return MON[d.getMonth()] + ' ' + pad2(d.getDate()) + ' ' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }
  function isNet(d) { return d && d.type !== 'pc' && d.type !== 'server'; }

  function snap() {
    var m = {};
    NE.Net.devices.forEach(function (d) {
      if (!isNet(d)) return;
      (d.ospfNeighbors || []).forEach(function (n) { m[d.id + '|' + n.routerId + '|' + n.iface] = { dev: d, n: n }; });
    });
    return m;
  }
  function dbgOn(d) {
    if (d.vendor === 'Cisco') { var g = d.cisco && d.cisco.dbg; return !!(g && (g.ospfadj || g.ospf || g.ospfev)); }
    var x = d.xcfg || {};
    return !!(x.debug && /ospf/i.test(x.debug) && x.term !== false);
  }
  function cName(d, n) { return root.NEX_CISCO && root.NEX_CISCO.h && root.NEX_CISCO.h.cName ? root.NEX_CISCO.h.cName(d, n) : n; }
  function cShort(n) { return String(n).replace(/^GigabitEthernet/, 'Gi').replace(/^TenGigabitEthernet/, 'Te').replace(/^Vlan/, 'Vl'); }
  function pid(d) { return (d.ospf && d.ospf.pid) || 1; }

  function linesFor(d, n, up) {
    var out = [], dbg = dbgOn(d);
    if (d.vendor === 'Cisco') {
      var ifn = cName(d, n.iface), t = tsCisco(), p = 'OSPF-' + pid(d) + ' ADJ   ' + cShort(ifn) + ': ';
      if (up && dbg) out.push(t + ': ' + p + '2 Way Communication to ' + n.routerId + ', state 2WAY', t + ': ' + p + 'Nbr ' + n.routerId + ': Prepare dbase exchange', t + ': ' + p + 'Send DBD to ' + n.routerId + ' seq 0x1A2B opt 0x52 flag 0x7 len 32', t + ': ' + p + 'NBR Negotiation Done. We are the SLAVE', t + ': ' + p + 'Exchange Done with ' + n.routerId, t + ': ' + p + 'Synchronized with ' + n.routerId + ', state FULL');
      if (!up && dbg) out.push(t + ': ' + p + 'Nbr ' + n.routerId + ': Neighbor Down: Dead timer expired');
      out.push(t + ': %OSPF-5-ADJCHG: Process ' + pid(d) + ', Nbr ' + n.routerId + ' on ' + ifn + ' from ' + (up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: Interface down or detached'));
      return out;
    }
    var ts = tsVrp(), h = d.hostname, ifv = d.vendor === 'H3C' ? String(n.iface).replace(/^Vlanif/, 'Vlan-interface') : n.iface;
    if (d.vendor === 'H3C') {
      out.push('%' + ts + ' ' + h + ' OSPF/5/OSPF_NBR_CHG: OSPF ' + pid(d) + ' Neighbor ' + n.address + '(' + ifv + ') changed from ' + (up ? 'LOADING to FULL.' : 'FULL to DOWN.'));
    } else {
      out.push(ts + ' ' + h + ' %%01OSPF/4/NBR_CHANGE_E(l)[0]:Neighbor changes event: neighbor status changed. (ProcessId=' + pid(d) + ', NeighborAddress=' + n.address + ', NeighborEvent=' + (up ? 'LoadingDone' : 'KillNbr') + ', NeighborPreviousState=' + (up ? 'Loading' : 'Full') + ', NeighborCurrentState=' + (up ? 'Full' : 'Down') + ')');
    }
    if (dbg) {
      var st = up ? ['Init', '2Way', 'ExStart', 'Exchange', 'Loading', 'Full'] : ['Full', 'Down'];
      for (var i = 1; i < st.length; i++) out.push(ts + '.' + (100 + i * 7) + ' ' + h + ' RM/6/RMDEBUG:', ' OSPF ' + pid(d) + ': Nbr ' + n.address + ' Rcv ' + (up ? 'HelloReceived' : 'InactivityTimer') + ' State ' + st[i - 1] + ' -> ' + st[i] + '.');
    }
    return out;
  }

  NE.execute = function (dev, rawLine) {
    if (!isNet(dev) || dev.__vrp || (dev.fs && dev.fs.editing)) return prev.apply(this, arguments);
    var before = snap();
    var res = prev.apply(this, arguments);
    // 华为 / H3C 的配置命令不一定当场重算 OSPF：这里补一次，邻居变化才能当场看到
    var t = String(rawLine == null ? '' : rawLine).trim();
    if (dev.vendor !== 'Cisco' && t && !/^(dis|display|ping|tracert|\?)/i.test(t) && dev.cli && dev.cli.view !== 'user-view') { try { NE.recomputeOspf(); } catch (e) {} }
    var after = snap(), mine = [];
    function emit(d, lines) {
      if (!lines.length) return;
      if (d === dev) mine = mine.concat(lines);
      else d.__evq = (d.__evq || []).concat(lines).slice(-60);
    }
    Object.keys(after).forEach(function (k) { if (!before[k]) emit(after[k].dev, linesFor(after[k].dev, after[k].n, true)); });
    Object.keys(before).forEach(function (k) { if (!after[k] && NE.Net.devices.indexOf(before[k].dev) >= 0) emit(before[k].dev, linesFor(before[k].dev, before[k].n, false)); });
    var q = dev.__evq || []; dev.__evq = null;
    if (!q.length && !mine.length) return res;
    var r = Object.assign({}, res);
    r.lines = q.concat(res.lines || [], mine);
    return r;
  };
  root.NEX_DBG = { snapshot: snap };
})(window);
