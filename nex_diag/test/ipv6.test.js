/* 第三批 · IPv6（直连 + 路由表；与引擎 forward6 一致，不做 ACL / 防火墙 / NAT） */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const C = require('../diag/common');
const s = suite('ipv6');
const { assert } = s;
const first = (r) => r.findings[0];

s.normal('PA → PB 跨两台路由器可达（去程回程）', () => {
  const r = T.diagnose(f.v6Topo(), { src: 'pa', dst: '2001:db8:2::10' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.family, 'v6');
  assert.deepStrictEqual(r.path.map((p) => p.hostname), ['PA', 'R6', 'R7']);
});
s.normal('目的写设备名 + family:v6', () => {
  const r = T.diagnose(f.v6Topo(), { src: 'PA', dst: 'PB', family: 'v6' });
  assert.strictEqual(r.dstIp, '2001:db8:2::10'); assert.strictEqual(r.reachable, true);
});
s.normal('双栈：同一拓扑 IPv4 也通，互不影响', () => {
  const r = T.diagnose(f.v6Topo(), { src: 'pa', dst: '192.168.2.10' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.family, 'v4');
});
s.normal('主机没配 IPv6 网关：NO_GATEWAY', () => {
  const t = f.v6Topo(); f.prt(t, 'pa', 'Eth0/0/1').ipv6.gw = null;
  const x = first(T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' }));
  assert.strictEqual(x.code, 'NO_GATEWAY'); assert.match(x.message, /IPv6/);
});
s.normal('路由器缺 IPv6 路由：NO_ROUTE 在 R6', () => {
  const t = f.v6Topo(); f.dev(t, 'r6').routes = f.dev(t, 'r6').routes.filter((r) => r.family !== 'v6');
  const x = first(T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' }));
  assert.strictEqual(x.code, 'NO_ROUTE'); assert.strictEqual(x.at.hostname, 'R6');
});
s.normal('路由器没开全局 ipv6：网关地址无人应答', () => {
  const t = f.v6Topo(); f.dev(t, 'r6').ipv6Enabled = false;
  const x = first(T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' }));
  assert.strictEqual(x.code, 'HOST_UNREACHABLE'); assert.match(x.message, /2001:db8:1::1/);
});
s.normal('IPv6 下 VLAN 不一致照样能定位', () => {
  const t = f.v6Topo(); f.prt(t, 'sw6', 'GE0/0/2').vlan = 1;
  assert.strictEqual(first(T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' })).code, 'VLAN_MISMATCH');
});
s.normal('IPv6 下接口 down', () => {
  const t = f.v6Topo(); f.prt(t, 'r7', 'GE0/0/1').shutdown = true;
  assert.strictEqual(first(T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' })).code, 'IF_DOWN');
});
s.normal('动画：IPv6 单播到达', () => {
  const a = A.build(f.v6Topo(), { type: 'unicast', src: 'pa', dst: '2001:db8:2::10' });
  assert.strictEqual(a.summary.result, 'delivered'); assert.strictEqual(a.summary.hops, 3);
});

s.edge('地址写法不同也能识别（补零、大写、::）', () => {
  const r = T.diagnose(f.v6Topo(), { src: 'pa', dst: '2001:0DB8:0002:0000:0000:0000:0000:0010' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.dstIp, '2001:db8:2::10');
});
s.edge('IPv6 不查接口 ACL（与引擎一致），IPv4 照查', () => {
  const t = f.v6Topo(); const r6 = f.dev(t, 'r6');
  r6.acl.push({ id: 3000, rules: [{ ruleId: 5, action: 'deny' }] });
  r6.aclBindings.push({ portId: f.prt(t, 'r6', 'GE0/0/0').id, direction: 'inbound', aclId: 3000 });
  assert.strictEqual(T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' }).reachable, true);
  assert.strictEqual(first(T.diagnose(t, { src: 'pa', dst: '192.168.2.10' })).code, 'ACL_DENY');
});
s.edge('源只有 IPv4、目的是 IPv6：源没有 IPv6 地址', () => {
  const t = f.v6Topo(); f.prt(t, 'pa', 'Eth0/0/1').ipv6 = null;
  const r = T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' });
  assert.strictEqual(r.reachable, false); assert.match(r.summary, /IPv6/);
});
s.edge('同网段直达不经网关', () => {
  const r = T.diagnose(f.v6Topo(), { src: 'pa', dst: '2001:db8:1::1' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.path[0].via, 'connected');
});
s.edge('工具函数：规范化与同网段', () => {
  assert.strictEqual(C.normIp6('2001:DB8:0:0:0:0:0:1'), '2001:db8::1');
  assert.strictEqual(C.normIp6('::ffff:192.168.1.1'), '::ffff:c0a8:101');
  assert.strictEqual(C.sameSubnet('2001:db8:1::10', 64, '2001:db8:1::ff'), true);
  assert.strictEqual(C.sameSubnet('2001:db8:1::10', 64, '2001:db8:2::10'), false);
  assert.strictEqual(C.isValidIp6('2001:db8::1::2'), false);
});

s.error('非法 IPv6 目的：BAD_INPUT', () => {
  const r = T.diagnose(f.v6Topo(), { src: 'pa', dst: '2001:db8::zz' });
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'BAD_INPUT');
});
s.error('ipv6 字段为字符串 / 前缀非法 / 路由 prefix 垃圾：不崩溃', () => {
  const t = f.v6Topo(); f.prt(t, 'r6', 'GE0/0/0').ipv6 = 'x'; f.prt(t, 'r7', 'GE0/0/1').ipv6.prefix = 999;
  f.dev(t, 'r6').routes.push({ family: 'v6', dest: 'bad', prefix: 'q', nextHop: 7 });
  assert.strictEqual(T.diagnose(t, { src: 'pa', dst: '2001:db8:2::10' }).ok, true);
});
s.error('随机打乱 IPv6 配置 200 次不抛异常', () => {
  let seed = 41; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const junk = [null, 'x', {}, { addr: '2001:db8:1::99', prefix: 64 }, { addr: 'zz' }, { addr: '2001:db8:2::1', prefix: 200 }];
  for (let k = 0; k < 200; k++) {
    const t = f.v6Topo();
    t.devices.forEach((d) => d.ports.forEach((p) => { if (rnd() < 0.15) p.ipv6 = junk[Math.floor(rnd() * junk.length)]; if (rnd() < 0.1) p.shutdown = true; }));
    if (rnd() < 0.2) f.dev(t, 'r7').ipv6Enabled = false;
    const r = T.diagnose(t, { src: k % 2 ? 'pa' : 'pb', dst: k % 2 ? '2001:db8:2::10' : '2001:db8:1::10' });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
    assert.strictEqual(A.build(t, { type: 'unicast', src: 'pa', dst: '2001:db8:2::10' }).ok, true);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
