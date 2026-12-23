/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：拓扑推断 —— 只拿到一台核心的配置时，按「路由口地址 + 静态路由下一跳 + 链路聚合」推出周边设备并接好线。
 * 推出来的设备带 ph（占位）标记，之后导入真实配置时由「关联导入」模块替换。
 */
(function (root) {
  var NE = root.NE, H = root.NEX_H3C;
  if (!NE || !H) return;
  var U = H.util, isIp = U.isIp, lenMask = U.lenMask, ip2n = U.ip2n, n2ip = U.n2ip, inNet = U.inNet, esc = U.esc;
  var translate = H.translate, looksH3C = H.looksH3C, origExec = H.vrpExec;
  /* ======================= 按配置搭周边 ======================= */
  function run(dev, cmds) { cmds.forEach(function (c) { origExec(dev, c); }); }
  function freePort(dev, kind) {
    return dev.ports.filter(function (p) { return !p.cableId && (!kind || p.kind === kind || (kind !== 'SFP' && p.kind === 'COMBO')); })[0];
  }

  function buildNeighbors(core, info) {
    var N = NE.Net, made = [], wires = [], bx = core.x, by = core.y;
    var used = {};
    function uniqName(n) { var b = n, k = 2; while (N.devices.some(function (d) { return d.hostname === n; }) || used[n]) n = b + '-' + (k++); used[n] = 1; return n; }
    var defNh = (info.routes.filter(function (r) { return r.net === '0.0.0.0' && r.len === 0; })[0] || {}).nh;
    var connected = info.routed.map(function (r) { return { net: r.ip, len: r.len }; }).concat(info.vlanifs.map(function (v) { return { net: v.ip, len: v.len }; }));
    var peers = [];
    function addPeer(corePort, coreIp, len, nh) {
      var descs = info.routes.filter(function (r) { return r.nh === nh && r.desc; }).map(function (r) { return r.desc; });
      var nets = info.routes.filter(function (r) { return r.nh === nh; });
      var name = nh === defNh ? '上联出口' : (descs[0] || ('R-' + nh));
      peers.push({ corePort: corePort, coreIp: coreIp, len: len, nh: nh, name: name, nets: nets, up: nh === defNh });
    }
    info.routed.forEach(function (r) {
      var nhs = []; info.routes.forEach(function (x) { if (isIp(x.nh) && inNet(x.nh, r.ip, r.len) && nhs.indexOf(x.nh) < 0) nhs.push(x.nh); });
      if (!nhs.length && r.len === 30) { var b = ip2n(r.ip) & ((~0 << 2) >>> 0); var o = [n2ip(b + 1), n2ip(b + 2)].filter(function (x) { return x !== r.ip; })[0]; nhs.push(o); }
      if (nhs.length) addPeer(r.port, r.ip, r.len, nhs[0]);
    });
    info.vlanifs.forEach(function (v) {
      var nhs = []; info.routes.forEach(function (x) { if (isIp(x.nh) && inNet(x.nh, v.ip, v.len) && nhs.indexOf(x.nh) < 0) nhs.push(x.nh); });
      if (!nhs.length) return;
      var ap = info.access.filter(function (a) { return a.vlan === v.vlan && !a.edge; })[0];
      if (ap) addPeer(ap.port, v.ip, v.len, nhs[0]);
    });

    // 路由器摆上排
    var colW = 175, startX = bx - (peers.length - 1) * colW / 2;
    peers.forEach(function (p, k) {
      var r = N.addDevice('AR6121', Math.round(startX + k * colW), by - 300);
      r.hostname = uniqName(p.name);
      var cp = core.ports.filter(function (x) { return x.name === p.corePort; })[0];
      var rp = cp && cp.kind === 'SFP' ? r.ports.filter(function (x) { return x.kind === 'SFP'; })[0] : r.ports[0];
      var cmds = ['system-view', 'sysname ' + r.hostname, 'interface ' + rp.name, 'ip address ' + p.nh + ' ' + lenMask(p.len), 'quit'];
      if (p.up) {
        connected.concat(info.routes.filter(function (x) { return x.nh !== p.nh && !(x.net === '0.0.0.0'); }).map(function (x) { return { net: x.net, len: x.len }; }))
          .forEach(function (c) { var m = c.len === 0 ? 0 : (~0 << (32 - c.len)) >>> 0; cmds.push('ip route-static ' + n2ip((ip2n(c.net) & m) >>> 0) + ' ' + c.len + ' ' + p.coreIp); });
      } else cmds.push('ip route-static 0.0.0.0 0 ' + p.coreIp);
      cmds.push('return');
      run(r, cmds);
      r.ph = { kind: 'peer', coreId: core.id, corePort: p.corePort, nh: p.nh, len: p.len };
      var res = cp ? N.addCable(core, cp, r, rp) : { ok: false };
      made.push(r.hostname + '（' + p.nh + '，接 ' + p.corePort + (p.nets.length ? '，' + p.nets.length + ' 条路由指向它' : '') + '）');
      if (!res.ok) wires.push(r.hostname + ' 没连上：' + ((res && res.message) || '端口不存在'));
    });

    // 聚合下联的交换机摆下排
    var ids = Object.keys(info.aggs).map(Number).sort(function (a, b) { return a - b; });
    var sx = bx - (ids.length - 1) * 220 / 2, firstSw = null, firstVlan = null;
    ids.forEach(function (id, k) {
      var g = info.aggs[id];
      if (!g.members.length) return;
      var s = N.addDevice('S5700', Math.round(sx + k * 220), by + 300);
      s.hostname = uniqName(g.desc ? g.desc.replace(/^To-/i, '') : 'BAGG' + id + '-下联');
      var vlan = g.vlan || 1;
      s.ph = { kind: 'agg', coreId: core.id, coreMembers: g.members.slice(), aggId: id, desc: g.desc || '' };
      var cmds = ['system-view', 'sysname ' + s.hostname, 'vlan ' + vlan, 'quit'];
      g.members.forEach(function (m, j) { cmds.push('interface GigabitEthernet0/0/' + (j + 1), 'port link-type access', 'port default vlan ' + vlan, 'eth-trunk 1', 'quit'); });
      cmds.push('return'); run(s, cmds);
      g.members.forEach(function (m, j) {
        var cp = core.ports.filter(function (x) { return x.name === m; })[0], sp = s.ports[j];
        var res = cp && sp ? N.addCable(core, cp, s, sp) : { ok: false };
        if (!res.ok) wires.push(s.hostname + ' ' + m + ' 没连上');
      });
      made.push(s.hostname + '（Bridge-Aggregation' + id + '，' + g.members.length + ' 根成员线）');
      if (!firstSw) { firstSw = s; firstVlan = vlan; }
    });

    // 业务网段放一台测试 PC
    var biz = info.vlanifs.filter(function (v) { return v.vlan === firstVlan; })[0];
    if (firstSw && biz) {
      var pcd = N.addDevice('PC', firstSw.x, firstSw.y + 230);
      pcd.hostname = uniqName('测试PC');
      var m = (~0 << (32 - biz.len)) >>> 0, host = n2ip((((ip2n(biz.ip) & m) >>> 0) + 100) >>> 0);
      origExec(firstSw, 'system-view'); origExec(firstSw, 'interface GigabitEthernet0/0/10'); origExec(firstSw, 'port link-type access'); origExec(firstSw, 'port default vlan ' + firstVlan); origExec(firstSw, 'return');
      origExec(pcd, 'ip ' + host + ' ' + lenMask(biz.len) + ' ' + biz.ip);
      N.addCable(firstSw, firstSw.ports[9], pcd, pcd.ports[0]);
      made.push(pcd.hostname + '（' + host + '，网关 ' + biz.ip + '）');
    }
    return { made: made, warn: wires };
  }

  root.NEX_INFER = { buildNeighbors: buildNeighbors };
})(window);
