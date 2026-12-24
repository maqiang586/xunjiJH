/* 第三批 · 聚合口 LACP / PAgP 状态 */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const C = require('../diag/common');
const s = suite('lacp 聚合口');
const { assert } = s;
const first = (r) => r.findings[0];
const members = (t) => ['sw1', 'sw2'].flatMap((id) => ['GE0/0/23', 'GE0/0/24'].map((n) => f.prt(t, id, n)));
const setSide = (t, id, prop, v) => ['GE0/0/23', 'GE0/0/24'].forEach((n) => { f.prt(t, id, n)[prop] = v; });
const st = (t, id, n) => C.aggState(C.indexTopology(t), f.dev(t, id), f.prt(t, id, n));

s.normal('两端 LACP：聚合正常，跨聚合链路可达', () => {
  assert.strictEqual(T.diagnose(f.lacpTopo(), { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
  assert.strictEqual(st(f.lacpTopo(), 'sw1', 'GE0/0/24').up, true);
});
s.normal('一端 manual 一端 LACP：LACP_DOWN，给出两端模式与原因', () => {
  const t = f.lacpTopo(); setSide(t, 'sw1', 'trunkMode', 'manual');
  const x = first(T.diagnose(t, { src: 'pc1', dst: 'PC2' }));
  assert.strictEqual(x.code, 'LACP_DOWN'); assert.strictEqual(x.title, '链路聚合协商失败');
  assert.deepStrictEqual([x.lacp.local, x.lacp.peer], ['on', 'active']); assert.strictEqual(x.at.hostname, 'SW1');
});
s.normal('思科 passive / passive：协商不起来', () => {
  const t = f.lacpTopo(); setSide(t, 'sw1', 'lacpRole', 'passive'); setSide(t, 'sw2', 'lacpRole', 'passive');
  const x = first(T.diagnose(t, { src: 'pc1', dst: 'PC2' }));
  assert.strictEqual(x.code, 'LACP_DOWN'); assert.match(x.message, /passive/);
});
s.normal('active / passive：正常', () => {
  const t = f.lacpTopo(); setSide(t, 'sw1', 'lacpRole', 'active'); setSide(t, 'sw2', 'lacpRole', 'passive');
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'PC2' }).reachable, true);
});
s.normal('PAgP desirable / auto 正常，auto / auto 不行', () => {
  const t = f.lacpTopo(); setSide(t, 'sw1', 'lacpRole', 'desirable'); setSide(t, 'sw2', 'lacpRole', 'auto');
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'PC2' }).reachable, true);
  setSide(t, 'sw1', 'lacpRole', 'auto');
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: 'PC2' })).code, 'LACP_DOWN');
});
s.normal('对端没加入聚合组（LACP）：成员口不转发', () => {
  const t = f.lacpTopo(); setSide(t, 'sw2', 'trunkId', null);
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: 'PC2' })).code, 'LACP_DOWN');
});
s.normal('动画：广播在协商失败的成员口上 drop（LACP_DOWN）', () => {
  const t = f.lacpTopo(); setSide(t, 'sw1', 'trunkMode', 'manual');
  const a = A.build(t, { type: 'broadcast', src: 'pc1' });
  assert.ok(a.frames.flatMap((x) => x.events).some((e) => e.type === 'drop' && e.code === 'LACP_DOWN'));
  assert.ok(!a.summary.reached.some((r) => r.hostname === 'SW2'));
});
s.normal('聚合两条成员链路算一条逻辑链路：STP 不阻塞', () => {
  const v = T.stpView(f.lacpTopo(), { vlan: 10 }).vlans[0];
  assert.strictEqual(v.blocked.length, 0); assert.strictEqual(v.storm, false);
});

s.edge('手工聚合（on）对端没加入聚合：按引擎规则仍转发', () => {
  const t = f.lacpTopo(); setSide(t, 'sw1', 'trunkMode', 'manual'); setSide(t, 'sw2', 'trunkId', null);
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'PC2' }).reachable, true);
});
s.edge('一条成员链路 shutdown，另一条还在：仍可达', () => {
  const t = f.lacpTopo(); f.prt(t, 'sw1', 'GE0/0/24').shutdown = true;
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'PC2' }).reachable, true);
});
s.edge('lacpRole 优先于 trunkMode；manual 视为 on', () => {
  const t = f.lacpTopo(); f.prt(t, 'sw1', 'GE0/0/24').lacpRole = 'manual';
  assert.strictEqual(st(t, 'sw1', 'GE0/0/24').local, 'on');
});
s.edge('非聚合口 aggState 返回 null', () => {
  const t = f.office(); assert.strictEqual(C.aggState(C.indexTopology(t), f.dev(t, 'sw1'), f.prt(t, 'sw1', 'GE0/0/24')), null);
});
s.edge('没接线的成员口：不判协商（up）', () => {
  const t = f.lacpTopo(); f.dev(t, 'sw1').ports.push(f.port('GE0/0/22', { trunkId: 1, trunkMode: 'lacp' }));
  assert.strictEqual(st(t, 'sw1', 'GE0/0/22').up, true);
});

s.error('lacpRole / trunkMode 是垃圾值：不崩溃', () => {
  const t = f.lacpTopo(); setSide(t, 'sw1', 'lacpRole', 123); setSide(t, 'sw2', 'trunkMode', {});
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'PC2' }).ok, true);
  assert.strictEqual(A.build(t, { type: 'broadcast', src: 'pc1' }).ok, true);
});
s.error('随机聚合配置 200 次不抛异常', () => {
  let seed = 51; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const roles = [undefined, 'active', 'passive', 'on', 'manual', 'desirable', 'auto', 'x'];
  for (let k = 0; k < 200; k++) {
    const t = f.lacpTopo();
    members(t).forEach((p) => { p.lacpRole = roles[Math.floor(rnd() * roles.length)]; if (rnd() < 0.2) p.trunkId = rnd() < 0.5 ? null : 2; if (rnd() < 0.1) p.shutdown = true; });
    assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: k % 2 ? 'PC2' : '192.168.1.10' }).ok, true);
    assert.strictEqual(A.build(t, { type: 'broadcast', src: 'pc1' }).ok, true);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
