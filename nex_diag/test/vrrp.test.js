/* 第三批 · VRRP */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const K = require('../diag/cfgcheck');
const C = require('../diag/common');
const s = suite('vrrp 虚拟网关');
const { assert } = s;
const first = (r) => r.findings[0];
const hops = (r) => r.path.map((p) => p.hostname);
const g1 = (t) => f.dev(t, 'r1').vrrp[0];

s.normal('网关为虚拟地址：经 Master（R1，优先级 120）转发', () => {
  const r = T.diagnose(f.vrrpTopo(), { src: 'pc', dst: '10.9.9.9' });
  assert.strictEqual(r.reachable, true); assert.deepStrictEqual(hops(r), ['PC', 'R1', 'R3']);
});
s.normal('ping 虚拟地址：由 Master 应答', () => {
  const r = T.diagnose(f.vrrpTopo(), { src: 'pc', dst: '10.0.1.254' });
  assert.strictEqual(r.reachable, true);
  assert.strictEqual(r.forward.events.find((e) => e.type === 'deliver').at.hostname, 'R1');
});
s.normal('Master 接口 down：R2 接管，去程改走 R2', () => {
  const t = f.vrrpTopo(); f.prt(t, 'r1', 'GE0/0/0').shutdown = true;
  const r = T.diagnose(t, { src: 'pc', dst: '10.9.9.9', return: false });
  assert.strictEqual(r.reachable, true); assert.deepStrictEqual(hops(r), ['PC', 'R2', 'R3']);
});
s.normal('接管后回程：R3 静态路由仍指向 R1，R1 LAN 口 down 后按缺省路由打回 R3 → 回程环路', () => {
  const t = f.vrrpTopo(); f.prt(t, 'r1', 'GE0/0/0').shutdown = true;
  const x = first(T.diagnose(t, { src: 'pc', dst: '10.9.9.9' }));
  assert.strictEqual(x.direction, 'return'); assert.strictEqual(x.code, 'TTL_EXPIRED');
});
s.normal('改优先级：R2 优先级更高时 R2 为 Master', () => {
  const t = f.vrrpTopo(); f.dev(t, 'r2').vrrp[0].priority = 150;
  assert.strictEqual(C.vrrpMaster(C.indexTopology(t), g1(t)).dev.id, 'r2');
});
s.normal('动画：报文先到 R1（Master）', () => {
  const a = A.build(f.vrrpTopo(), { type: 'unicast', src: 'pc', dst: '10.9.9.9' });
  const moves = a.frames.flatMap((x) => x.events).filter((e) => e.type === 'move').map((e) => e.to.hostname);
  assert.deepStrictEqual(moves.slice(0, 2), ['SW', 'R1']);
});
s.normal('体检：VRRP 虚拟地址与接口同网段不误报网段重叠', () => {
  assert.strictEqual(K.check(f.vrrpTopo()).issues.filter((i) => i.code === 'SUBNET_OVERLAP').length, 0);
});
s.normal('体检：DHCP 网关写虚拟地址，Backup 上也不报「不是本机地址」', () => {
  const t = f.vrrpTopo(); const r2 = f.dev(t, 'r2'); r2.ports[0].dhcpSelect = true;
  r2.dhcp = { enabled: true, pools: [{ name: 'lan', network: '10.0.1.0', mask: 24, gateway: '10.0.1.254', dns: '8.8.8.8' }] };
  assert.strictEqual(K.check(t).issues.filter((i) => i.code === 'DHCP_GATEWAY_NOT_LOCAL').length, 0);
});

s.edge('同优先级：接口 IP 大者为 Master（R2 10.0.1.2）', () => {
  const t = f.vrrpTopo(); g1(t).priority = 100;
  assert.strictEqual(C.vrrpMaster(C.indexTopology(t), g1(t)).dev.id, 'r2');
});
s.edge('优先级缺省按 100', () => {
  const t = f.vrrpTopo(); delete g1(t).priority; f.dev(t, 'r2').vrrp[0].priority = 101;
  assert.strictEqual(C.vrrpMaster(C.indexTopology(t), g1(t)).dev.id, 'r2');
});
s.edge('虚拟地址不在接口网段：该成员不参选', () => {
  const t = f.vrrpTopo(); g1(t).virtualIp = '10.0.9.254'; f.dev(t, 'r2').vrrp[0].virtualIp = '10.0.9.254';
  assert.strictEqual(C.vrrpMaster(C.indexTopology(t), g1(t)), null);
  assert.strictEqual(first(T.diagnose(t, { src: 'pc', dst: '10.9.9.9' })).code, 'HOST_UNREACHABLE');
});
s.edge('两台都 down：网关不可达', () => {
  const t = f.vrrpTopo(); f.prt(t, 'r1', 'GE0/0/0').shutdown = true; f.prt(t, 'r2', 'GE0/0/0').shutdown = true;
  assert.match(first(T.diagnose(t, { src: 'pc', dst: '10.9.9.9' })).message, /10\.0\.1\.254/);
});
s.edge('VRRP 绑在 Vlanif 上（vlanifId 用引擎生成的 id）', () => {
  const t = f.office(); const sw2 = f.dev(t, 'sw2');
  sw2.vlanifs[0].id = 'vif-sw2-10';
  sw2.vrrp = [{ vrid: 10, virtualIp: '10.0.10.254', priority: 120, vlanifId: 'vif-sw2-10' }];
  f.prt(t, 'pc1', 'Eth0/0/1').gateway = '10.0.10.254';
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.edge('虚拟地址只出现在 Master 的接口列表里', () => {
  const t = f.vrrpTopo(); const idx = C.indexTopology(t);
  assert.ok(C.l3Interfaces(idx, f.dev(t, 'r1')).some((i) => i.ip === '10.0.1.254' && i.vrrp));
  assert.ok(!C.l3Interfaces(idx, f.dev(t, 'r2')).some((i) => i.ip === '10.0.1.254'));
});

s.error('vrrp 非数组 / 含 null / 绑定的端口不存在：不崩溃', () => {
  const t = f.vrrpTopo(); f.dev(t, 'r1').vrrp = 'x'; f.dev(t, 'r2').vrrp = [null, { vrid: 1, virtualIp: '10.0.1.254', portId: 'ghost' }];
  const r = T.diagnose(t, { src: 'pc', dst: '10.9.9.9' }); assert.strictEqual(r.ok, true); assert.strictEqual(r.reachable, false);
});
s.error('优先级、虚拟地址是垃圾值：不崩溃', () => {
  const t = f.vrrpTopo(); g1(t).priority = 'abc'; f.dev(t, 'r2').vrrp[0].virtualIp = 12345;
  assert.strictEqual(T.diagnose(t, { src: 'pc', dst: '10.9.9.9' }).ok, true); assert.strictEqual(K.check(t).ok, true);
});
s.error('随机打乱 VRRP 200 次不抛异常', () => {
  let seed = 21; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 200; k++) {
    const t = f.vrrpTopo();
    ['r1', 'r2'].forEach((id) => { const g = f.dev(t, id).vrrp[0]; if (rnd() < 0.3) g.priority = Math.floor(rnd() * 300) - 20; if (rnd() < 0.2) f.dev(t, id).ports[0].shutdown = true; if (rnd() < 0.1) g.vrid = 2; });
    const r = T.diagnose(t, { src: 'pc', dst: k % 2 ? '10.9.9.9' : '10.0.1.254' });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
