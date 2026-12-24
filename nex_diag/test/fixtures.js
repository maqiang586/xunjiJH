/* 测试用拓扑：字段形状与 xunjiJH 引擎一致（engine/core/02_templates.js makePort/createDevice）。
 * 每次调用返回全新对象，测试之间互不影响。
 *
 *  PC1 10.0.10.10 ─┐                                   ┌─ Server 192.168.1.10
 *  PC3 10.0.10.11 ─┤ SW1(接入) ══trunk══ SW2(核心三层) ─ R1 ─┘
 *  PC2 10.0.20.20 ─┘   10/20/30          Vlanif10/20/30   10.0.30.2 / 192.168.1.1
 */
let n = 0;
function port(name, extra) {
  return Object.assign({ id: 'p' + (++n), name, mode: 'access', vlan: 1, allowedVlans: 'all', ip: null, mask: null, desc: '', shutdown: false, cableId: null }, extra || {});
}
function device(id, type, hostname, ports, extra) {
  return Object.assign({
    id, type, hostname, vendor: 'huawei', ports, vlans: [1], vlanifs: [], subifs: [], routes: [], acl: [], aclBindings: [],
    aaa: { enabled: false, users: [] }, vty: { authMode: 'none', protocol: 'all', idleTimeout: 10, password: null },
    vlanMeta: {}, savedConfig: 'saved', telnetServer: false, sshServer: false
  }, extra || {});
}
function host(id, hostname, ip, mask, gw, type) {
  return device(id, type || 'pc', hostname, [port('Eth0/0/1', { mode: 'routed', ip, mask, gateway: gw })], { savedConfig: null });
}

function connect(topo, a, ap, b, bp) {
  const A = topo.devices.find((d) => d.id === a), B = topo.devices.find((d) => d.id === b);
  const pa = A.ports.find((p) => p.name === ap), pb = B.ports.find((p) => p.name === bp);
  const c = { id: 'c' + (++n), aDeviceId: A.id, aPortId: pa.id, bDeviceId: B.id, bPortId: pb.id };
  pa.cableId = c.id; pb.cableId = c.id;
  topo.cables.push(c);
  return c;
}

function office() {
  const t = { devices: [], cables: [] };
  const pc1 = host('pc1', 'PC1', '10.0.10.10', 24, '10.0.10.1');
  const pc3 = host('pc3', 'PC3', '10.0.10.11', 24, '10.0.10.1');
  const pc2 = host('pc2', 'PC2', '10.0.20.20', 24, '10.0.20.1');
  const srv = host('srv', 'Server', '192.168.1.10', 24, '192.168.1.1', 'server');
  const sw1 = device('sw1', 'switch', 'SW1', [
    port('GE0/0/1', { vlan: 10, desc: 'to PC1' }), port('GE0/0/2', { vlan: 20, desc: 'to PC2' }), port('GE0/0/3', { vlan: 10, desc: 'to PC3' }),
    port('GE0/0/4', { vlan: 10 }), port('GE0/0/24', { mode: 'trunk', allowedVlans: [10, 20, 30], desc: 'to SW2' })
  ], { vlans: [1, 10, 20, 30] });
  const sw2 = device('sw2', 'switch', 'SW2', [
    port('GE0/0/1', { vlan: 30, desc: 'to R1' }), port('GE0/0/24', { mode: 'trunk', allowedVlans: [10, 20, 30], desc: 'to SW1' })
  ], {
    vlans: [1, 10, 20, 30],
    vlanifs: [
      { vlanId: 10, enabled: true, ip: '10.0.10.1', mask: 24, desc: 'PC-A' },
      { vlanId: 20, enabled: true, ip: '10.0.20.1', mask: 24, desc: 'PC-B' },
      { vlanId: 30, enabled: true, ip: '10.0.30.1', mask: 24, desc: 'uplink' }
    ],
    routes: [{ dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2' }]
  });
  const r1 = device('r1', 'router', 'R1', [
    port('GE0/0/0', { mode: 'routed', ip: '10.0.30.2', mask: 24, desc: 'to SW2' }),
    port('GE0/0/1', { mode: 'routed', ip: '192.168.1.1', mask: 24, desc: 'to Server' }),
    port('GE0/0/2', { mode: 'routed' })
  ], { routes: [{ dest: '10.0.0.0', mask: 16, nextHop: '10.0.30.1' }] });
  t.devices.push(pc1, pc2, pc3, srv, sw1, sw2, r1);
  connect(t, 'pc1', 'Eth0/0/1', 'sw1', 'GE0/0/1');
  connect(t, 'pc2', 'Eth0/0/1', 'sw1', 'GE0/0/2');
  connect(t, 'pc3', 'Eth0/0/1', 'sw1', 'GE0/0/3');
  connect(t, 'sw1', 'GE0/0/24', 'sw2', 'GE0/0/24');
  connect(t, 'sw2', 'GE0/0/1', 'r1', 'GE0/0/0');
  connect(t, 'r1', 'GE0/0/1', 'srv', 'Eth0/0/1');
  return t;
}

/** 安全配置齐全的版本（体检应 0 问题） */
function hardened() {
  const t = office();
  t.devices.forEach((d) => {
    if (d.type === 'switch' || d.type === 'router') {
      d.ports.forEach((p) => { if (!p.desc) p.desc = 'spare'; });
      d.aaa = { enabled: true, users: [{ name: 'netops', password: 'N3t@ops-2026', serviceType: 'ssh' }] };
      d.vty = { authMode: 'aaa', protocol: 'ssh', idleTimeout: 10, password: null };
      d.savedConfig = 'cfg-' + d.id;
      d.sshServer = true; // 第二批：体检新增 SSH 规则，「加固」拓扑要开 SSH
      // 第四批：体检新增 NTP / Syslog 规则，「加固」拓扑要配时钟源和日志服务器（R1 作 NTP 主时钟，日志发到 Server）
      d.xcfg = { g: d.id === 'r1' ? [{ k: 'ntp-service refclock-master', t: 'ntp-service refclock-master 2' }] : [{ k: 'ntp-service unicast-server|10.0.30.2', t: 'ntp-service unicast-server 10.0.30.2' }] };
      d.xcfg.g.push({ k: 'info-center loghost|192.168.1.10', t: 'info-center loghost 192.168.1.10' });
    }
    if (d.type === 'switch') d.stp = { mode: 'rstp', priority: d.id === 'sw2' ? 4096 : 32768 }; // 第二批：核心为根桥
  });
  return t;
}


/* ---------- 第二批：防火墙拓扑 ----------
 *  PCA 192.168.10.10 ─ GE1/0/1(trust) FW GE1/0/2(untrust) ─ SrvB 10.1.1.10
 *                                     GE1/0/3(dmz)     ─ Web 172.16.0.10
 *  策略：trust→untrust 全放行；trust→dmz 只放 http；其余缺省 deny。 */
function fwTopo() {
  const t = { devices: [], cables: [] };
  const pca = host('pca', 'PCA', '192.168.10.10', 24, '192.168.10.1');
  const srvb = host('srvb', 'SrvB', '10.1.1.10', 24, '10.1.1.1', 'server');
  const web = host('web', 'Web', '172.16.0.10', 24, '172.16.0.1', 'server');
  const fw = device('fw', 'firewall', 'FW', [
    port('GE1/0/1', { mode: 'routed', ip: '192.168.10.1', mask: 24, desc: 'trust' }),
    port('GE1/0/2', { mode: 'routed', ip: '10.1.1.1', mask: 24, desc: 'untrust' }),
    port('GE1/0/3', { mode: 'routed', ip: '172.16.0.1', mask: 24, desc: 'dmz' })
  ], {
    zones: { local: [], trust: ['GE1/0/1'], untrust: ['GE1/0/2'], dmz: ['GE1/0/3'] },
    securityPolicies: [
      { name: 'trust-out', srcZone: 'trust', dstZone: 'untrust', action: 'permit', service: 'any', srcAddr: 'any', dstAddr: 'any' },
      { name: 'trust-web', srcZone: 'trust', dstZone: 'dmz', action: 'permit', service: 'http', srcAddr: { ip: '192.168.10.0', prefix: 24 }, dstAddr: { ip: '172.16.0.10', prefix: 32 } }
    ]
  });
  t.devices.push(pca, srvb, web, fw);
  connect(t, 'pca', 'Eth0/0/1', 'fw', 'GE1/0/1');
  connect(t, 'srvb', 'Eth0/0/1', 'fw', 'GE1/0/2');
  connect(t, 'web', 'Eth0/0/1', 'fw', 'GE1/0/3');
  return t;
}

/* ---------- 第二批：NAT 拓扑 ----------
 *  PC 192.168.1.10 ┐                                   ┌ Inet 8.8.8.8
 *  WebIn 192.168.1.100 ┴ SW ─ R1 ═ 202.100.1.0/29 ═ R2 ┘
 *  R1 GE0/0/1 nat outbound 2000（Easy IP），nat server 202.100.1.5 → 192.168.1.100；R2 没有到私网的路由。 */
function natTopo() {
  const t = { devices: [], cables: [] };
  const pc = host('pc', 'PC', '192.168.1.10', 24, '192.168.1.1');
  const webin = host('webin', 'WebIn', '192.168.1.100', 24, '192.168.1.1', 'server');
  const inet = host('inet', 'Inet', '8.8.8.8', 24, '8.8.8.1', 'server');
  const sw = device('sw', 'switch', 'SW', [port('GE0/0/1', { desc: 'pc' }), port('GE0/0/2', { desc: 'webin' }), port('GE0/0/3', { desc: 'r1' })]);
  const r1 = device('r1', 'router', 'R1', [
    port('GE0/0/0', { mode: 'routed', ip: '192.168.1.1', mask: 24, desc: 'lan' }),
    port('GE0/0/1', { mode: 'routed', ip: '202.100.1.1', mask: 29, desc: 'wan', nat: { aclId: 2000, addrGroup: null },
      natServers: [{ proto: 'tcp', globalIp: '202.100.1.5', globalPort: 80, insideIp: '192.168.1.100', insidePort: 80 }] })
  ], {
    acl: [{ id: 2000, rules: [{ ruleId: 5, action: 'permit', src: '192.168.1.0', srcWildcard: '0.0.0.255' }] }],
    routes: [{ dest: '0.0.0.0', mask: 0, nextHop: '202.100.1.2' }],
    natAddrGroups: [{ id: 1, sections: [{ index: 0, start: '202.100.1.6', end: '202.100.1.6' }] }]
  });
  const r2 = device('r2', 'router', 'R2', [
    port('GE0/0/0', { mode: 'routed', ip: '202.100.1.2', mask: 29, desc: 'to R1' }),
    port('GE0/0/1', { mode: 'routed', ip: '8.8.8.1', mask: 24, desc: 'inet' })
  ]);
  t.devices.push(pc, webin, inet, sw, r1, r2);
  connect(t, 'pc', 'Eth0/0/1', 'sw', 'GE0/0/1');
  connect(t, 'webin', 'Eth0/0/1', 'sw', 'GE0/0/2');
  connect(t, 'sw', 'GE0/0/3', 'r1', 'GE0/0/0');
  connect(t, 'r1', 'GE0/0/1', 'r2', 'GE0/0/0');
  connect(t, 'r2', 'GE0/0/1', 'inet', 'Eth0/0/1');
  return t;
}

/* ---------- 第三批：VRRP 拓扑 ----------
 *  PC 10.0.1.10 gw 10.0.1.254 ─ SW ─┬─ R1 GE0/0/0 10.0.1.1（VRID 1 优先级 120）─ GE0/0/1 10.0.12.1 ─┐
 *                                   └─ R2 GE0/0/0 10.0.1.2（VRID 1 优先级 100）─ GE0/0/1 10.0.23.2 ─┴ R3 ─ Srv 10.9.9.9
 *  R3 回 10.0.1.0/24：经 R1（pre 60）。 */
function vrrpTopo() {
  const t = { devices: [], cables: [] };
  const pc = host('pc', 'PC', '10.0.1.10', 24, '10.0.1.254');
  const srv = host('srv', 'Srv', '10.9.9.9', 24, '10.9.9.1', 'server');
  const sw = device('sw', 'switch', 'SW', [port('GE0/0/1'), port('GE0/0/2'), port('GE0/0/3')]);
  const mk = (id, name, lanIp, wanIp, prio) => {
    const d = device(id, 'router', name, [port('GE0/0/0', { mode: 'routed', ip: lanIp, mask: 24 }), port('GE0/0/1', { mode: 'routed', ip: wanIp, mask: 24 })],
      { routes: [{ dest: '0.0.0.0', mask: 0, nextHop: wanIp.replace(/\.\d+$/, '.3'), proto: 'Static', pre: 60 }] });
    d.vrrp = [{ vrid: 1, virtualIp: '10.0.1.254', priority: prio, preempt: true, portId: d.ports[0].id }];
    return d;
  };
  const r1 = mk('r1', 'R1', '10.0.1.1', '10.0.12.1', 120);
  const r2 = mk('r2', 'R2', '10.0.1.2', '10.0.23.2', 100);
  const r3 = device('r3', 'router', 'R3', [
    port('GE0/0/0', { mode: 'routed', ip: '10.0.12.3', mask: 24 }), port('GE0/0/1', { mode: 'routed', ip: '10.0.23.3', mask: 24 }), port('GE0/0/2', { mode: 'routed', ip: '10.9.9.1', mask: 24 })
  ], { routes: [{ dest: '10.0.1.0', mask: 24, nextHop: '10.0.12.1', proto: 'Static', pre: 60 }] });
  t.devices.push(pc, srv, sw, r1, r2, r3);
  connect(t, 'pc', 'Eth0/0/1', 'sw', 'GE0/0/1');
  connect(t, 'sw', 'GE0/0/2', 'r1', 'GE0/0/0');
  connect(t, 'sw', 'GE0/0/3', 'r2', 'GE0/0/0');
  connect(t, 'r1', 'GE0/0/1', 'r3', 'GE0/0/0');
  connect(t, 'r2', 'GE0/0/1', 'r3', 'GE0/0/1');
  connect(t, 'r3', 'GE0/0/2', 'srv', 'Eth0/0/1');
  return t;
}

/* ---------- 第三批：IPv6 拓扑 ----------
 *  PA 2001:db8:1::10 ─ SW6(VLAN 10) ─ R6 GE0/0/0 2001:db8:1::1 │ GE0/0/1 2001:db8:12::1 ─ R7 2001:db8:12::7 │ 2001:db8:2::1 ─ PB 2001:db8:2::10
 *  R6 ipv6 route-static 2001:db8:2:: 64 → 2001:db8:12::7；R7 回 2001:db8:1:: 64 → 2001:db8:12::1。同时保留 IPv4 地址（双栈）。 */
function v6Topo() {
  const t = { devices: [], cables: [] };
  const h6 = (id, name, a, gw, ip4, gw4) => { const h = host(id, name, ip4, 24, gw4); h.ports[0].ipv6 = { addr: a, prefix: 64, gw }; return h; };
  const pa = h6('pa', 'PA', '2001:db8:1::10', '2001:db8:1::1', '192.168.1.10', '192.168.1.1');
  const pb = h6('pb', 'PB', '2001:db8:2::10', '2001:db8:2::1', '192.168.2.10', '192.168.2.1');
  const sw = device('sw6', 'switch', 'SW6', [port('GE0/0/1', { vlan: 10 }), port('GE0/0/2', { vlan: 10 })], { vlans: [1, 10] });
  const r6 = device('r6', 'router', 'R6', [
    port('GE0/0/0', { mode: 'routed', ip: '192.168.1.1', mask: 24, ipv6: { addr: '2001:db8:1::1', prefix: 64 } }),
    port('GE0/0/1', { mode: 'routed', ip: '10.12.0.1', mask: 24, ipv6: { addr: '2001:db8:12::1', prefix: 64 } })
  ], { ipv6Enabled: true, routes: [
    { family: 'v6', dest: '2001:db8:2::', prefix: 64, nextHop: '2001:db8:12::7', proto: 'Static', pre: 60 },
    { dest: '192.168.2.0', mask: 24, nextHop: '10.12.0.7', proto: 'Static', pre: 60 }] });
  const r7 = device('r7', 'router', 'R7', [
    port('GE0/0/0', { mode: 'routed', ip: '10.12.0.7', mask: 24, ipv6: { addr: '2001:db8:12::7', prefix: 64 } }),
    port('GE0/0/1', { mode: 'routed', ip: '192.168.2.1', mask: 24, ipv6: { addr: '2001:db8:2::1', prefix: 64 } })
  ], { ipv6Enabled: true, routes: [
    { family: 'v6', dest: '2001:db8:1::', prefix: 64, nextHop: '2001:db8:12::1', proto: 'Static', pre: 60 },
    { dest: '192.168.1.0', mask: 24, nextHop: '10.12.0.1', proto: 'Static', pre: 60 }] });
  t.devices.push(pa, pb, sw, r6, r7);
  connect(t, 'pa', 'Eth0/0/1', 'sw6', 'GE0/0/1');
  connect(t, 'sw6', 'GE0/0/2', 'r6', 'GE0/0/0');
  connect(t, 'r6', 'GE0/0/1', 'r7', 'GE0/0/0');
  connect(t, 'r7', 'GE0/0/1', 'pb', 'Eth0/0/1');
  return t;
}

/** 第三批：office 拓扑上把 SW1–SW2 改成两条成员链路组成的 Eth-Trunk 1（两端 LACP） */
function lacpTopo() {
  const t = office();
  const sw1 = dev(t, 'sw1'), sw2 = dev(t, 'sw2');
  sw1.ports.push(port('GE0/0/23', { mode: 'trunk', allowedVlans: [10, 20, 30], desc: 'to SW2 #2' }));
  sw2.ports.push(port('GE0/0/23', { mode: 'trunk', allowedVlans: [10, 20, 30], desc: 'to SW1 #2' }));
  connect(t, 'sw1', 'GE0/0/23', 'sw2', 'GE0/0/23');
  ['GE0/0/23', 'GE0/0/24'].forEach((n) => { [sw1, sw2].forEach((d) => { const p = d.ports.find((x) => x.name === n); p.trunkId = 1; p.trunkMode = 'lacp'; }); });
  return t;
}

/* ---------- 第三批：STP 三角环 ----------
 *  PC1 10.0.0.1 ─ SW1 ══ SW2(根，优先级 4096) ══ SW3 ─ PC3 10.0.0.3，另有 SW1 ══ SW3 直连（成环）。全部 VLAN 1。 */
function stpTopo() {
  const t = { devices: [], cables: [] };
  const pc1 = host('pc1', 'PC1', '10.0.0.1', 24, null);
  const pc3 = host('pc3', 'PC3', '10.0.0.3', 24, null);
  const sw = (id, name, prio, mac) => device(id, 'switch', name, [port('GE0/0/1'), port('GE0/0/2', { mode: 'trunk' }), port('GE0/0/3', { mode: 'trunk' })], { stp: { mode: 'rstp', priority: prio }, _mac: mac });
  const s1 = sw('s1', 'SW1', 32768, '00e0-fc00-0001');
  const s2 = sw('s2', 'SW2', 4096, '00e0-fc00-0002');
  const s3 = sw('s3', 'SW3', 32768, '00e0-fc00-0003');
  t.devices.push(pc1, pc3, s1, s2, s3);
  connect(t, 'pc1', 'Eth0/0/1', 's1', 'GE0/0/1');
  connect(t, 'pc3', 'Eth0/0/1', 's3', 'GE0/0/1');
  connect(t, 's1', 'GE0/0/2', 's2', 'GE0/0/2');
  connect(t, 's2', 'GE0/0/3', 's3', 'GE0/0/2');
  connect(t, 's1', 'GE0/0/3', 's3', 'GE0/0/3');
  return t;
}

/* ---------- 第四批：BFD 双链路 ----------
 *  PA 10.10.1.10 ─ R1 ═ 主链路 10.1.12.0/24（GE0/0/1）═ R2 ─ PB 10.10.2.10
 *                    ═ 备链路 10.2.12.0/24（GE0/0/2）═
 *  主路由 pre 60 绑 BFD 会话 b12/b21；备份路由 pre 100 不绑 BFD。 */
function bfdTopo() {
  const t = { devices: [], cables: [] };
  const pa = host('pa', 'PA', '10.10.1.10', 24, '10.10.1.1');
  const pb = host('pb', 'PB', '10.10.2.10', 24, '10.10.2.1');
  const mk = (id, name, lan, a, b, peerA, peerB, dst, sess, ld, rd) => device(id, 'router', name, [
    port('GE0/0/0', { mode: 'routed', ip: lan, mask: 24 }), port('GE0/0/1', { mode: 'routed', ip: a, mask: 24 }), port('GE0/0/2', { mode: 'routed', ip: b, mask: 24 })
  ], {
    routes: [{ dest: dst, mask: 24, nextHop: peerA, proto: 'Static', pre: 60, trackBfd: sess }, { dest: dst, mask: 24, nextHop: peerB, proto: 'Static', pre: 100 }],
    bfdEnabled: true, bfd: [{ name: sess, peerIp: peerA, localDisc: ld, remoteDisc: rd, commit: true }]
  });
  const r1 = mk('r1', 'R1', '10.10.1.1', '10.1.12.1', '10.2.12.1', '10.1.12.2', '10.2.12.2', '10.10.2.0', 'b12', 10, 20);
  const r2 = mk('r2', 'R2', '10.10.2.1', '10.1.12.2', '10.2.12.2', '10.1.12.1', '10.2.12.1', '10.10.1.0', 'b21', 20, 10);
  t.devices.push(pa, pb, r1, r2);
  connect(t, 'pa', 'Eth0/0/1', 'r1', 'GE0/0/0');
  connect(t, 'r1', 'GE0/0/1', 'r2', 'GE0/0/1');
  connect(t, 'r1', 'GE0/0/2', 'r2', 'GE0/0/2');
  connect(t, 'r2', 'GE0/0/0', 'pb', 'Eth0/0/1');
  return t;
}
const cableOf = (t, devId, portName) => { const p = prt(t, devId, portName); return t.cables.find((c) => c.id === p.cableId); };

/** 第四批：office 上做 DHCP 中继——PC1 改 DHCP，SW2 Vlanif10 中继到 R1（10.0.30.2），R1 上有 10.0.10.0/24 地址池 */
function relayTopo() {
  const t = office();
  const pc = prt(t, 'pc1', 'Eth0/0/1'); pc.ip = null; pc.mask = null; pc.gateway = null; pc.dhcp = true;
  const sw2 = dev(t, 'sw2'), r1 = dev(t, 'r1');
  sw2.dhcp = { enabled: true, pools: [] };
  sw2.vlanifs[0].dhcpRelay = { enabled: true, servers: ['10.0.30.2'] };
  r1.dhcp = { enabled: true, pools: [{ name: 'v10', network: '10.0.10.0', mask: 24, gateway: '10.0.10.1', dns: '10.0.30.53', excluded: [] }] };
  return t;
}

/* ---------- 第五批：IPSec 站点到站点 ----------
 *  PA 192.168.1.10 ─ RA 192.168.1.1 │ 202.1.1.1/30 ─ ISP 202.1.1.2 │ 202.2.2.2 ─ 202.2.2.1/30 RB │ 192.168.2.1 ─ PB 192.168.2.10
 *  RA/RB 缺省路由指向 ISP；ISP 没有私网路由，私网互通只能走隧道。 */
function ipsecTopo() {
  const t = { devices: [], cables: [] };
  const pa = host('pa', 'PA', '192.168.1.10', 24, '192.168.1.1');
  const pb = host('pb', 'PB', '192.168.2.10', 24, '192.168.2.1');
  const site = (id, name, lan, wan, gw, peerWan, mine, theirs) => device(id, 'router', name, [
    port('GE0/0/0', { mode: 'routed', ip: lan, mask: 24 }), port('GE0/0/1', { mode: 'routed', ip: wan, mask: 30 })
  ], {
    routes: [{ dest: '0.0.0.0', mask: 0, nextHop: gw, proto: 'Static', pre: 60 }],
    acl: [{ id: 3000, rules: [{ ruleId: 5, action: 'permit', src: mine, srcWildcard: '0.0.0.255', dst: theirs, dstWildcard: '0.0.0.255' }] }],
    ipsec: {
      proposals: [{ name: 'p1', enc: 'aes-128', auth: 'sha2-256' }],
      ikePeers: [{ name: 'peer', remoteAddress: peerWan, psk: 'Hark@2026', version: 1 }],
      policies: [{ name: 'vpn', seq: 10, aclId: 3000, peerName: 'peer', proposalName: 'p1', ifaceName: 'GE0/0/1', applied: true }],
      sas: []
    }
  });
  const ra = site('ra', 'RA', '192.168.1.1', '202.1.1.1', '202.1.1.2', '202.2.2.1', '192.168.1.0', '192.168.2.0');
  const rb = site('rb', 'RB', '192.168.2.1', '202.2.2.1', '202.2.2.2', '202.1.1.1', '192.168.2.0', '192.168.1.0');
  const isp = device('isp', 'router', 'ISP', [port('GE0/0/0', { mode: 'routed', ip: '202.1.1.2', mask: 30 }), port('GE0/0/1', { mode: 'routed', ip: '202.2.2.2', mask: 30 })]);
  t.devices.push(pa, pb, ra, rb, isp);
  connect(t, 'pa', 'Eth0/0/1', 'ra', 'GE0/0/0');
  connect(t, 'ra', 'GE0/0/1', 'isp', 'GE0/0/0');
  connect(t, 'isp', 'GE0/0/1', 'rb', 'GE0/0/1');
  connect(t, 'rb', 'GE0/0/0', 'pb', 'Eth0/0/1');
  return t;
}

/* ---------- 第五批：无线 ----------
 *  AP1（DHCP，VLAN 100）─ SW2 ... office 拓扑上：SW2 Vlanif100 10.0.100.1 作网关并本地 DHCP；AC 挂 R1 后面 10.9.0.10（跨网段，靠 option 43） */
function wlanTopo() {
  const t = office();
  const sw2 = dev(t, 'sw2'), r1 = dev(t, 'r1');
  sw2.vlans.push(100);
  sw2.vlanifs.push({ vlanId: 100, ip: '10.0.100.1', mask: 24, enabled: true, dhcpSelect: true });
  sw2.ports.push(port('GE0/0/10', { vlan: 100, desc: 'to AP1' }));
  sw2.dhcp = { enabled: true, pools: [{ name: 'ap', network: '10.0.100.0', mask: 24, gateway: '10.0.100.1', option43: '10.9.0.10', excluded: [] }], leases: [] };
  const ap = device('ap1', 'ap', 'AP1', [port('GE0/0/0', { mode: 'routed', dhcp: true })], { wlan: { mac: '00e0-fc12-0001' }, savedConfig: null });
  r1.ports.push(port('GE0/0/3', { mode: 'routed', ip: '10.9.0.1', mask: 24, desc: 'to AC' }));
  const ac = device('ac', 'ac', 'AC', [port('GE0/0/1', { mode: 'routed', ip: '10.9.0.10', mask: 24, gateway: '10.9.0.1', desc: 'uplink' })], {
    routes: [{ dest: '0.0.0.0', mask: 0, nextHop: '10.9.0.1' }], wlan: { capwapSource: '10.9.0.10', authMode: 'mac', aps: [{ mac: '00e0-fc12-0001', name: 'AP1' }] }
  });
  r1.routes.push({ dest: '10.0.100.0', mask: 24, nextHop: '10.0.30.1' });
  t.devices.push(ap, ac);
  connect(t, 'ap1', 'GE0/0/0', 'sw2', 'GE0/0/10');
  connect(t, 'r1', 'GE0/0/3', 'ac', 'GE0/0/1');
  return t;
}

const loop = (ip) => port('LoopBack0', { mode: 'routed', ip, mask: 32, virtual: true, cableId: 'loopback' });

/* ---------- 第六批：BGP ----------
 *  PA 10.1.1.10 ─ R1(AS100) 10.1.1.1 │ 12.0.0.1/30 ═EBGP═ 12.0.0.2/30 │ R2(AS200) 10.2.2.1 ─ PB 10.2.2.10
 *  两端各自发布 LAN 网段；dev.routes 里放引擎算好的 BGP 路由（邻居断了就该删掉，见 bgpBreak）。 */
function bgpTopo() {
  const t = { devices: [], cables: [] };
  const pa = host('pa', 'PA', '10.1.1.10', 24, '10.1.1.1');
  const pb = host('pb', 'PB', '10.2.2.10', 24, '10.2.2.1');
  const mk = (id, name, lan, wan, as, peerIp, peerAs, rid, other) => device(id, 'router', name, [
    port('GE0/0/0', { mode: 'routed', ip: lan, mask: 24 }), port('GE0/0/1', { mode: 'routed', ip: wan, mask: 30 }), loop(rid)
  ], {
    routes: [{ dest: other, mask: 24, nextHop: peerIp, proto: 'BGP', pre: 255 }],
    xcfg: { bgp: { as, rid, peers: { [peerIp]: { as: peerAs } }, networks: [{ dest: lan.replace(/\.\d+$/, '.0'), mask: 24 }], imports: {} } }
  });
  const r1 = mk('r1', 'R1', '10.1.1.1', '12.0.0.1', 100, '12.0.0.2', 200, '1.1.1.1', '10.2.2.0');
  const r2 = mk('r2', 'R2', '10.2.2.1', '12.0.0.2', 200, '12.0.0.1', 100, '2.2.2.2', '10.1.1.0');
  t.devices.push(pa, pb, r1, r2);
  connect(t, 'pa', 'Eth0/0/1', 'r1', 'GE0/0/0');
  connect(t, 'r1', 'GE0/0/1', 'r2', 'GE0/0/1');
  connect(t, 'r2', 'GE0/0/0', 'pb', 'Eth0/0/1');
  return t;
}
/** 模拟引擎行为：邻居断了，BGP 学到的路由消失 */
function bgpBreak(t) { t.devices.forEach((d) => { if (d.routes) d.routes = d.routes.filter((r) => r.proto !== 'BGP'); }); return t; }

/* ---------- 第六批：MPLS ----------
 *  PA 10.1.1.10 ─ PE1 ─ 10.0.12.0/30 ─ P ─ 10.0.23.0/30 ─ PE2 ─ PB 10.2.2.10
 *  LoopBack：PE1 1.1.1.1、P 2.2.2.2、PE2 3.3.3.3；静态路由全通；三台都 mpls lsr-id + mpls ldp，核心口 mpls + mpls ldp，lsp-trigger all */
function mplsTopo() {
  const t = { devices: [], cables: [] };
  const pa = host('pa', 'PA', '10.1.1.10', 24, '10.1.1.1');
  const pb = host('pb', 'PB', '10.2.2.10', 24, '10.2.2.1');
  const M = { enabled: true, ldp: true, lspTrigger: 'all' };
  const core = (ip) => port(ip.p, { mode: 'routed', ip: ip.ip, mask: 30, mpls: { enabled: true, ldp: true } });
  const pe1 = device('pe1', 'router', 'PE1', [port('GE0/0/0', { mode: 'routed', ip: '10.1.1.1', mask: 24 }), core({ p: 'GE0/0/1', ip: '10.0.12.1' }), loop('1.1.1.1')], {
    mpls: Object.assign({ lsrId: '1.1.1.1' }, M), routes: ['2.2.2.2/32', '3.3.3.3/32', '10.0.23.0/30', '10.2.2.0/24'].map((x) => ({ dest: x.split('/')[0], mask: +x.split('/')[1], nextHop: '10.0.12.2' })) });
  const pp = device('p', 'router', 'P', [core({ p: 'GE0/0/0', ip: '10.0.12.2' }), core({ p: 'GE0/0/1', ip: '10.0.23.1' }), loop('2.2.2.2')], {
    mpls: Object.assign({ lsrId: '2.2.2.2' }, M), routes: [{ dest: '1.1.1.1', mask: 32, nextHop: '10.0.12.1' }, { dest: '10.1.1.0', mask: 24, nextHop: '10.0.12.1' }, { dest: '3.3.3.3', mask: 32, nextHop: '10.0.23.2' }, { dest: '10.2.2.0', mask: 24, nextHop: '10.0.23.2' }] });
  const pe2 = device('pe2', 'router', 'PE2', [core({ p: 'GE0/0/1', ip: '10.0.23.2' }), port('GE0/0/0', { mode: 'routed', ip: '10.2.2.1', mask: 24 }), loop('3.3.3.3')], {
    mpls: Object.assign({ lsrId: '3.3.3.3' }, M), routes: ['1.1.1.1/32', '2.2.2.2/32', '10.0.12.0/30', '10.1.1.0/24'].map((x) => ({ dest: x.split('/')[0], mask: +x.split('/')[1], nextHop: '10.0.23.1' })) });
  t.devices.push(pa, pb, pe1, pp, pe2);
  connect(t, 'pa', 'Eth0/0/1', 'pe1', 'GE0/0/0');
  connect(t, 'pe1', 'GE0/0/1', 'p', 'GE0/0/0');
  connect(t, 'p', 'GE0/0/1', 'pe2', 'GE0/0/1');
  connect(t, 'pe2', 'GE0/0/0', 'pb', 'Eth0/0/1');
  return t;
}

/* ---------- 第六批：802.1X ----------
 *  office 上：SW1 GE0/0/1（PC1）开 802.1X，RADIUS 服务器是 Server 192.168.1.10；SW1 用 Vlanif30 10.0.30.3 作 NAS 地址 */
function dot1xTopo() {
  const t = office();
  const sw1 = dev(t, 'sw1');
  sw1.vlanifs = [{ vlanId: 30, enabled: true, ip: '10.0.30.3', mask: 24, desc: 'mgmt' }];
  sw1.routes = [{ dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2' }];
  sw1.dot1x = { enabled: true, authMode: 'radius', radius: { server: '192.168.1.10', key: 'Rad@2026' } };
  prt(t, 'sw1', 'GE0/0/1').dot1x = { enabled: true };
  dev(t, 'pc1').dot1x = { user: 'alice', password: 'Alice@123' };
  dev(t, 'srv').radius = { enabled: true, clients: [{ ip: '10.0.30.3', key: 'Rad@2026' }], users: [{ user: 'alice', password: 'Alice@123' }] };
  return t;
}

/* ---------- 第七批：IS-IS ----------
 *  PA 10.1.1.10 ─ R1 ─ 10.0.12.0/30 ─ R2 ─ 10.0.23.0/30 ─ R3 ─ PB 10.3.3.10，三台都 Level-2、区域 49.0001，互联口 isis enable
 *  dev.routes 里放 IS-IS 学到的路由（proto ISIS）；邻居断了用 isisBreak 删掉 */
function isisTopo() {
  const t = { devices: [], cables: [] };
  const pa = host('pa', 'PA', '10.1.1.10', 24, '10.1.1.1');
  const pb = host('pb', 'PB', '10.3.3.10', 24, '10.3.3.1');
  const I = { enabled: true };
  const isis = (k) => ({ enabled: true, net: `49.0001.0000.0000.000${k}.00`, level: 'level-2' });
  const r = (x, dest, mask, nh) => ({ dest, mask, nextHop: nh, proto: 'ISIS', pre: 15 });
  const r1 = device('r1', 'router', 'R1', [port('GE0/0/0', { mode: 'routed', ip: '10.1.1.1', mask: 24, isis: { enabled: true, passive: true } }), port('GE0/0/1', { mode: 'routed', ip: '10.0.12.1', mask: 30, isis: I })],
    { isis: isis(1), routes: [r(0, '10.0.23.0', 30, '10.0.12.2'), r(0, '10.3.3.0', 24, '10.0.12.2')] });
  const r2 = device('r2', 'router', 'R2', [port('GE0/0/0', { mode: 'routed', ip: '10.0.12.2', mask: 30, isis: I }), port('GE0/0/1', { mode: 'routed', ip: '10.0.23.1', mask: 30, isis: I })],
    { isis: isis(2), routes: [r(0, '10.1.1.0', 24, '10.0.12.1'), r(0, '10.3.3.0', 24, '10.0.23.2')] });
  const r3 = device('r3', 'router', 'R3', [port('GE0/0/1', { mode: 'routed', ip: '10.0.23.2', mask: 30, isis: I }), port('GE0/0/0', { mode: 'routed', ip: '10.3.3.1', mask: 24, isis: { enabled: true, passive: true } })],
    { isis: isis(3), routes: [r(0, '10.0.12.0', 30, '10.0.23.1'), r(0, '10.1.1.0', 24, '10.0.23.1')] });
  t.devices.push(pa, pb, r1, r2, r3);
  connect(t, 'pa', 'Eth0/0/1', 'r1', 'GE0/0/0');
  connect(t, 'r1', 'GE0/0/1', 'r2', 'GE0/0/0');
  connect(t, 'r2', 'GE0/0/1', 'r3', 'GE0/0/1');
  connect(t, 'r3', 'GE0/0/0', 'pb', 'Eth0/0/1');
  return t;
}
function isisBreak(t) { t.devices.forEach((d) => { if (d.routes) d.routes = d.routes.filter((r) => r.proto !== 'ISIS'); }); return t; }

/* ---------- 第七批：VXLAN ----------
 *  PA 10.10.10.1 ─(VLAN10)─ LEAF1 [Lo 1.1.1.1] ─ 10.0.1.0/30 ─ SPINE ─ 10.0.2.0/30 ─ LEAF2 [Lo 2.2.2.2] ─(VLAN10)─ PB 10.10.10.2
 *  两台 LEAF 都把 VLAN10 映射到 VNI 5010，静态头端复制互指 */
function vxlanTopo() {
  const t = { devices: [], cables: [] };
  const pa = host('pa', 'PA', '10.10.10.1', 24, '10.10.10.254');
  const pb = host('pb', 'PB', '10.10.10.2', 24, '10.10.10.254');
  const leaf = (id, name, up, lo, peer, nh) => device(id, 'switch', name, [port('GE0/0/1', { vlan: 10 }), port('GE0/0/24', { mode: 'routed', ip: up, mask: 30 }), loop(lo)], {
    vlans: [1, 10], routes: [{ dest: peer, mask: 32, nextHop: nh }], vxlan: { source: 'LoopBack0', mode: 'static', vnis: [{ vni: 5010, vlan: 10, peers: [peer] }] } });
  const l1 = leaf('leaf1', 'LEAF1', '10.0.1.1', '1.1.1.1', '2.2.2.2', '10.0.1.2');
  const l2 = leaf('leaf2', 'LEAF2', '10.0.2.1', '2.2.2.2', '1.1.1.1', '10.0.2.2');
  const sp = device('spine', 'router', 'SPINE', [port('GE0/0/1', { mode: 'routed', ip: '10.0.1.2', mask: 30 }), port('GE0/0/2', { mode: 'routed', ip: '10.0.2.2', mask: 30 })],
    { routes: [{ dest: '1.1.1.1', mask: 32, nextHop: '10.0.1.1' }, { dest: '2.2.2.2', mask: 32, nextHop: '10.0.2.1' }] });
  t.devices.push(pa, pb, l1, l2, sp);
  connect(t, 'pa', 'Eth0/0/1', 'leaf1', 'GE0/0/1');
  connect(t, 'leaf1', 'GE0/0/24', 'spine', 'GE0/0/1');
  connect(t, 'spine', 'GE0/0/2', 'leaf2', 'GE0/0/24');
  connect(t, 'leaf2', 'GE0/0/1', 'pb', 'Eth0/0/1');
  return t;
}

/* ---------- 第七批：堆叠 ----------
 *  S1(成员 1，优先级 200) ═ 两根堆叠线 GE0/0/27、GE0/0/28 ═ S2(成员 2)；PC1 接 S1，PC2 接 S2，同在 VLAN10；MAD 缺省没配 */
function stackTopo() {
  const t = { devices: [], cables: [] };
  const pc1 = host('pc1', 'PC1', '10.0.10.1', 24, '10.0.10.254');
  const pc2 = host('pc2', 'PC2', '10.0.10.2', 24, '10.0.10.254');
  const sp = (nm) => port(nm, { mode: 'trunk', allowedVlans: [10], stack: true });
  const s1 = device('s1', 'switch', 'S1', [port('GE0/0/1', { vlan: 10 }), sp('GE0/0/27'), sp('GE0/0/28')], { vlans: [1, 10], stack: { domain: 'STK1', memberId: 1, priority: 200, version: 'V200R019C10' } });
  const s2 = device('s2', 'switch', 'S2', [port('GE0/0/1', { vlan: 10 }), sp('GE0/0/27'), sp('GE0/0/28')], { vlans: [1, 10], stack: { domain: 'STK1', memberId: 2, priority: 100, version: 'V200R019C10' } });
  t.devices.push(pc1, pc2, s1, s2);
  connect(t, 'pc1', 'Eth0/0/1', 's1', 'GE0/0/1');
  connect(t, 's1', 'GE0/0/27', 's2', 'GE0/0/27');
  connect(t, 's1', 'GE0/0/28', 's2', 'GE0/0/28');
  connect(t, 's2', 'GE0/0/1', 'pc2', 'Eth0/0/1');
  return t;
}

const dev = (t, id) => t.devices.find((d) => d.id === id);
const prt = (t, id, name) => dev(t, id).ports.find((p) => p.name === name);

module.exports = { office, hardened, fwTopo, natTopo, ipsecTopo, wlanTopo, bgpTopo, bgpBreak, mplsTopo, dot1xTopo, isisTopo, isisBreak, vxlanTopo, stackTopo, vrrpTopo, v6Topo, lacpTopo, stpTopo, bfdTopo, relayTopo, cableOf, dev, prt, port, device, host, connect };
