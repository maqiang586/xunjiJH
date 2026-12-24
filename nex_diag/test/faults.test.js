/* 第四批 · 排错补三类故障：BFD/链路故障、聚合口成员 down、DHCP 中继故障 */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const s = suite('faults 三类故障');
const { assert } = s;
const first = (r) => r.findings[0];
const hopsNh = (r) => r.path.map((p) => p.nextHop);
const bundle = (t, id, names) => names.map((n) => f.prt(t, id, n));
const dh = (t, src) => T.diagnoseDhcp(t, { src: src || 'pc1' });

/* ---------- BFD / 链路故障 ---------- */
s.normal('链路故障：线缆 fault，两端都没 shutdown → LINK_FAULT，给出故障类型', () => {
  const t = f.office(); f.cableOf(t, 'sw1', 'GE0/0/24').fault = 'cut';
  const x = first(T.diagnose(t, { src: 'pc1', dst: 'PC2' }));
  assert.strictEqual(x.code, 'LINK_FAULT'); assert.strictEqual(x.fault, 'cut'); assert.match(x.message, /线缆断开/); assert.ok(x.fix.length > 10);
});
s.normal('BFD 正常：走绑 BFD 的主链路', () => {
  const r = T.diagnose(f.bfdTopo(), { src: 'pa', dst: 'pb' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(hopsNh(r)[1], '10.1.12.2'); assert.strictEqual(r.alerts.length, 0);
});
s.normal('主链路故障：BFD down 撤销主路由，切到备份路由，提醒 BFD_ROUTE_WITHDRAWN', () => {
  const t = f.bfdTopo(); f.cableOf(t, 'r1', 'GE0/0/1').fault = true;
  const r = T.diagnose(t, { src: 'pa', dst: 'pb' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(hopsNh(r)[1], '10.2.12.2');
  assert.ok(r.alerts.some((a) => a.code === 'BFD_ROUTE_WITHDRAWN' && a.bfd.reason === 'PEER_UNREACHABLE'));
});
s.normal('没有备份路由：BFD_DOWN，带会话与路由信息', () => {
  const t = f.bfdTopo(); f.cableOf(t, 'r1', 'GE0/0/1').down = true; f.dev(t, 'r1').routes.pop();
  const x = first(T.diagnose(t, { src: 'pa', dst: 'pb' }));
  assert.strictEqual(x.code, 'BFD_DOWN'); assert.strictEqual(x.bfd.name, 'b12'); assert.strictEqual(x.route.nextHop, '10.1.12.2'); assert.strictEqual(x.at.hostname, 'R1');
});
s.normal('描述符不匹配：会话 down（DISC_MISMATCH），流量走备份', () => {
  const t = f.bfdTopo(); f.dev(t, 'r2').bfd[0].localDisc = 99;
  const v = T.bfdView(t).sessions;
  assert.ok(v.every((x) => x.state === 'down' && x.reason === 'DISC_MISMATCH'));
  assert.strictEqual(hopsNh(T.diagnose(t, { src: 'pa', dst: 'pb' }))[1], '10.2.12.2');
});
s.normal('对端没配会话：NO_PEER_SESSION', () => {
  const t = f.bfdTopo(); f.dev(t, 'r2').bfd = []; f.dev(t, 'r2').bfdEnabled = true;
  assert.strictEqual(T.bfdView(t).sessions[0].reason, 'NO_PEER_SESSION');
});
s.normal('xcfg 写法的 BFD 会话（引擎扩展命令）能识别', () => {
  const t = f.bfdTopo();
  [['r1', 'b12', '10.1.12.2', 10, 20], ['r2', 'b21', '10.1.12.1', 20, 10]].forEach(([id, n, ip, l, r]) => {
    const d = f.dev(t, id); delete d.bfd; delete d.bfdEnabled;
    d.xcfg = { g: [], blk: { 'bfdg|bfd': { head: 'bfd', sub: [] }, ['bfds|' + n]: { head: `bfd ${n} bind peer-ip ${ip}`, sub: [{ k: 'disc local', t: 'discriminator local ' + l }, { k: 'disc remote', t: 'discriminator remote ' + r }, { k: 'commit', t: 'commit' }] } } };
  });
  assert.ok(T.bfdView(t).sessions.every((x) => x.state === 'up'));
});

/* ---------- 聚合口成员 down ---------- */
s.normal('聚合口两个成员都 down（一个 shutdown、一个链路故障）→ AGG_DOWN，列出每个成员原因', () => {
  const t = f.lacpTopo(); f.prt(t, 'sw1', 'GE0/0/23').shutdown = true; f.cableOf(t, 'sw1', 'GE0/0/24').fault = 'optic-down';
  const x = first(T.diagnose(t, { src: 'pc1', dst: 'PC2' }));
  assert.strictEqual(x.code, 'AGG_DOWN'); assert.strictEqual(x.agg.active, 0); assert.strictEqual(x.agg.total, 2);
  assert.match(x.message, /GE0\/0\/23 shutdown/); assert.match(x.message, /光模块无光/);
});
s.normal('活动成员低于下限（least active-linknumber 2）→ 整组 down', () => {
  const t = f.lacpTopo(); f.dev(t, 'sw1').trunkLeast = { 1: 2 }; f.prt(t, 'sw1', 'GE0/0/23').shutdown = true;
  const x = first(T.diagnose(t, { src: 'pc1', dst: 'PC2' }));
  assert.strictEqual(x.code, 'AGG_DOWN'); assert.strictEqual(x.agg.least, 2); assert.match(x.message, /低于下限 2/);
});
s.normal('部分成员 down 仍可达：alerts 里提醒 AGG_MEMBER_DOWN（带宽下降、无冗余）', () => {
  const t = f.lacpTopo(); f.cableOf(t, 'sw1', 'GE0/0/24').fault = true;
  const r = T.diagnose(t, { src: 'pc1', dst: 'PC2' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.findings.length, 0);
  const a = r.alerts.find((x) => x.code === 'AGG_MEMBER_DOWN'); assert.ok(a); assert.strictEqual(a.agg.active, 1);
});

/* ---------- DHCP 中继 ---------- */
s.normal('DHCP 中继正常：能经 SW2 中继从 R1 拿地址', () => {
  const r = dh(f.relayTopo());
  assert.strictEqual(r.obtained, true); assert.strictEqual(r.mode, 'relay'); assert.strictEqual(r.relay.iface, 'Vlanif10'); assert.strictEqual(r.pool, 'v10');
});
s.normal('只配 server-ip 没 dhcp select relay → DHCP_RELAY_NOT_ENABLED', () => {
  const t = f.relayTopo(); f.dev(t, 'sw2').vlanifs[0].dhcpRelay.enabled = false;
  assert.strictEqual(first(dh(t)).code, 'DHCP_RELAY_NOT_ENABLED');
});
s.normal('中继设备没 dhcp enable → DHCP_RELAY_DHCP_DISABLED', () => {
  const t = f.relayTopo(); f.dev(t, 'sw2').dhcp.enabled = false;
  assert.strictEqual(first(dh(t)).code, 'DHCP_RELAY_DHCP_DISABLED');
});
s.normal('服务器上地址池网段不对 → DHCP_POOL_MISMATCH', () => {
  const t = f.relayTopo(); f.dev(t, 'r1').dhcp.pools[0].network = '10.0.99.0';
  const x = first(dh(t)); assert.strictEqual(x.code, 'DHCP_POOL_MISMATCH'); assert.strictEqual(x.dhcp.giaddr, '10.0.10.1');
});
s.normal('服务器没有回程路由 → DHCP_RELAY_NO_RETURN', () => {
  const t = f.relayTopo(); f.dev(t, 'r1').routes = [];
  const x = first(dh(t)); assert.strictEqual(x.code, 'DHCP_RELAY_NO_RETURN'); assert.strictEqual(x.dhcp.inner.code, 'NO_ROUTE');
});
s.normal('中继到服务器不通（中途链路故障）→ DHCP_RELAY_UNREACHABLE，带内层原因', () => {
  const t = f.relayTopo(); f.cableOf(t, 'sw2', 'GE0/0/1').fault = true;
  const x = first(dh(t)); assert.strictEqual(x.code, 'DHCP_RELAY_UNREACHABLE');
});
s.normal('diagnose 遇到 DHCP 客户端没地址：直接给 DHCP 排错结论', () => {
  const t = f.relayTopo(); f.dev(t, 'r1').dhcp.enabled = false;
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, false); assert.strictEqual(first(r).code, 'DHCP_SERVER_DISABLED'); assert.ok(r.dhcp);
});

/* ---------- 边界 ---------- */
s.edge('cable.fault 为 "none"/"ok"/false 视为正常', () => {
  const t = f.office(); f.cableOf(t, 'sw1', 'GE0/0/24').fault = 'none'; f.cableOf(t, 'sw2', 'GE0/0/1').fault = false;
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.edge('链路故障也让广播停在故障处', () => {
  const t = f.office(); f.cableOf(t, 'sw1', 'GE0/0/24').fault = 'cut';
  const a = A.build(t, { type: 'broadcast', src: 'pc1' });
  assert.ok(!a.summary.reached.some((x) => x.hostname === 'PC2'));
});
s.edge('全部成员 LACP 失败仍报更具体的 LACP_DOWN（不被 AGG_DOWN 覆盖）', () => {
  const t = f.lacpTopo(); bundle(t, 'sw1', ['GE0/0/23', 'GE0/0/24']).forEach((p) => { p.trunkMode = 'manual'; });
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: 'PC2' })).code, 'LACP_DOWN');
});
s.edge('下限写在 xcfg 接口段（least active-linknumber）', () => {
  const t = f.lacpTopo(); f.dev(t, 'sw2').xcfg = { ifc: { 'Eth-Trunk1': [{ k: 'least', t: 'least active-linknumber 2' }] } };
  f.cableOf(t, 'sw1', 'GE0/0/23').fault = true;
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: 'PC2' })).code, 'AGG_DOWN');
});
s.edge('BFD 全局没开：会话 down（BFD_DISABLED），路由撤销', () => {
  const t = f.bfdTopo(); f.dev(t, 'r1').bfdEnabled = false;
  assert.strictEqual(T.bfdView(t).sessions.find((x) => x.hostname === 'R1').reason, 'BFD_DISABLED');
  assert.strictEqual(hopsNh(T.diagnose(t, { src: 'pa', dst: 'pb', return: false }))[1], '10.2.12.2');
});
s.edge('路由 track 写法（track bfd-session b12）与 trackBfd 等价', () => {
  const t = f.bfdTopo(); const r0 = f.dev(t, 'r1').routes[0]; delete r0.trackBfd; r0.track = 'bfd-session b12';
  f.cableOf(t, 'r1', 'GE0/0/1').fault = true;
  assert.strictEqual(hopsNh(T.diagnose(t, { src: 'pa', dst: 'pb' }))[1], '10.2.12.2');
});
s.edge('路由不绑 BFD 时：下一跳所在链路故障直接报 LINK_FAULT（指出出接口）', () => {
  const t = f.bfdTopo(); f.dev(t, 'r1').routes = [{ dest: '10.10.2.0', mask: 24, nextHop: '10.1.12.2' }]; f.cableOf(t, 'r1', 'GE0/0/1').fault = true;
  const x = first(T.diagnose(t, { src: 'pa', dst: 'pb' }));
  assert.strictEqual(x.code, 'LINK_FAULT'); assert.strictEqual(x.at.portName, 'GE0/0/1');
});
s.edge('本网段直接有 DHCP 服务器（不经中继）', () => {
  const t = f.relayTopo(); const sw2 = f.dev(t, 'sw2'); sw2.vlanifs[0].dhcpRelay = null; sw2.vlanifs[0].dhcpSelect = true;
  sw2.dhcp.pools = [{ name: 'local10', network: '10.0.10.0', mask: 24, gateway: '10.0.10.1' }];
  const r = dh(t); assert.strictEqual(r.mode, 'local'); assert.strictEqual(r.pool, 'local10');
});
s.edge('网关什么都没配：DHCP_NO_SERVER 指向网关接口', () => {
  const t = f.relayTopo(); f.dev(t, 'sw2').vlanifs[0].dhcpRelay = null;
  const x = first(dh(t)); assert.strictEqual(x.code, 'DHCP_NO_SERVER'); assert.strictEqual(x.dhcp.iface, 'Vlanif10');
});

/* ---------- 异常 ---------- */
s.error('diagnoseDhcp 输入非法：BAD_INPUT', () => {
  assert.strictEqual(T.diagnoseDhcp(f.relayTopo(), null).error.code, 'BAD_INPUT');
  assert.strictEqual(T.diagnoseDhcp(f.relayTopo(), { src: 'SW1' }).error.code, 'BAD_INPUT');
  assert.strictEqual(T.diagnoseDhcp(f.relayTopo(), { src: 'nobody' }).ok, false);
});
s.error('bfd / dhcpRelay / trunkLeast / fault 字段垃圾：不崩溃', () => {
  const t = f.bfdTopo(); f.dev(t, 'r1').bfd = [null, { name: 'x', peerIp: 7 }, 'q']; f.dev(t, 'r1').routes[0].trackBfd = {}; f.dev(t, 'r2').xcfg = { blk: { a: null, b: { head: 5 } } };
  f.cableOf(t, 'r1', 'GE0/0/2').fault = 12;
  assert.strictEqual(T.diagnose(t, { src: 'pa', dst: 'pb' }).ok, true); assert.strictEqual(T.bfdView(t).ok, true);
  const u = f.relayTopo(); f.dev(u, 'sw2').vlanifs[0].dhcpRelay = { enabled: true, servers: [null, 'abc', 5] }; f.dev(u, 'sw1').trunkLeast = 'x';
  assert.strictEqual(dh(u).ok, true); assert.strictEqual(first(dh(u)).code, 'DHCP_SERVER_NOT_FOUND');
});
s.error('随机故障 300 次不抛异常（链路故障 / 成员 down / BFD / 中继）', () => {
  let seed = 71; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const faults = [true, 'cut', 'flapping', 'crc', null, false, 'none'];
  for (let k = 0; k < 300; k++) {
    const t = [f.bfdTopo, f.lacpTopo, f.relayTopo][k % 3]();
    t.cables.forEach((c) => { if (rnd() < 0.2) c.fault = faults[Math.floor(rnd() * faults.length)]; });
    t.devices.forEach((d) => { if (rnd() < 0.1) d.bfdEnabled = rnd() < 0.5; if (rnd() < 0.1) d.trunkLeast = { 1: Math.floor(rnd() * 4) }; });
    const r = k % 3 === 2 ? dh(t) : T.diagnose(t, k % 3 === 0 ? { src: 'pa', dst: 'pb' } : { src: 'pc1', dst: 'PC2' });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
