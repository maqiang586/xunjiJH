/* 第三批 · STP 阻塞计算（逐 VLAN；转发与广播都避开阻塞口） */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const s = suite('stp 阻塞计算');
const { assert } = s;
const v1 = (t) => T.stpView(t, { vlan: 1 }).vlans[0];
const l2 = (r) => r.forward.events.filter((e) => e.type === 'l2').map((e) => e.to.hostname);
const role = (v, h, p) => (v.ports.find((x) => x.hostname === h && x.portName === p) || {}).role;

s.normal('三角环：SW2（优先级 4096）为根桥，阻塞 1 个口', () => {
  const v = v1(f.stpTopo());
  assert.strictEqual(v.roots[0].hostname, 'SW2'); assert.strictEqual(v.blocked.length, 1); assert.strictEqual(v.storm, false);
});
s.normal('端口角色：根桥端口指定，非根桥上联为根端口，SW1–SW3 链路上桥 ID 大的 SW3 一端阻塞', () => {
  const v = v1(f.stpTopo());
  assert.strictEqual(role(v, 'SW2', 'GE0/0/2'), 'designated'); assert.strictEqual(role(v, 'SW1', 'GE0/0/2'), 'root');
  assert.strictEqual(role(v, 'SW1', 'GE0/0/3'), 'designated'); assert.strictEqual(role(v, 'SW3', 'GE0/0/3'), 'alternate');
  assert.strictEqual(v.ports.find((x) => x.role === 'alternate').state, 'discarding');
});
s.normal('单播绕开阻塞口：PC1→PC3 经根桥 SW2', () => {
  assert.deepStrictEqual(l2(T.diagnose(f.stpTopo(), { src: 'pc1', dst: '10.0.0.3' })), ['SW1', 'SW2', 'SW3', 'PC3']);
});
s.normal('stp:false 时不考虑阻塞，走直连 SW1–SW3', () => {
  assert.deepStrictEqual(l2(T.diagnose(f.stpTopo(), { src: 'pc1', dst: '10.0.0.3' }, { stp: false })), ['SW1', 'SW3', 'PC3']);
});
s.normal('广播：阻塞口处出现 STP_BLOCKED，每台只收一次，不算风暴', () => {
  const a = A.build(f.stpTopo(), { type: 'broadcast', src: 'pc1' });
  const evs = a.frames.flatMap((x) => x.events);
  assert.strictEqual(evs.filter((e) => e.code === 'STP_BLOCKED').length, 1);
  assert.deepStrictEqual(a.summary.reached.map((r) => r.hostname), ['PC3']);
  assert.strictEqual(a.summary.storm, false); assert.strictEqual(a.summary.stpBlocked.length, 1);
});
s.normal('根桥上联断开：原阻塞口转为转发，PC1→PC3 走直连', () => {
  const t = f.stpTopo(); f.prt(t, 's2', 'GE0/0/3').shutdown = true;
  const v = v1(t);
  assert.strictEqual(v.blocked.length, 0);
  assert.deepStrictEqual(l2(T.diagnose(t, { src: 'pc1', dst: '10.0.0.3' })), ['SW1', 'SW3', 'PC3']);
});
s.normal('SW1、SW3 关 STP：SW2 两个口落在同一共享网段，阻塞其一，不算风暴', () => {
  const t = f.stpTopo(); f.dev(t, 's1').stp.disabled = true; f.dev(t, 's3').stp.disabled = true;
  // SW2 两个口挂在同一个共享网段（SW1+SW3）上：一个根/指定，一个阻塞
  const v = v1(t);
  assert.strictEqual(v.storm, false); assert.strictEqual(v.blocked.length, 1); assert.strictEqual(v.blocked[0].hostname, 'SW2');
});
s.normal('全部关闭 STP：环路标为广播风暴', () => {
  const t = f.stpTopo(); ['s1', 's2', 's3'].forEach((id) => { f.dev(t, id).stp.disabled = true; });
  assert.strictEqual(v1(t).storm, true);
  assert.strictEqual(A.build(t, { type: 'broadcast', src: 'pc1' }).summary.storm, true);
});
s.normal('逐 VLAN：只在 VLAN 10 放行的 Trunk 不参与 VLAN 1 的树', () => {
  const t = f.stpTopo(); const sws = ['s1', 's2', 's3'].map((id) => f.dev(t, id)); sws.forEach((d) => d.vlans.push(10));
  f.prt(t, 's1', 'GE0/0/3').allowedVlans = [10]; f.prt(t, 's3', 'GE0/0/3').allowedVlans = [10];
  assert.strictEqual(v1(t).blocked.length, 0);
});

s.edge('同优先级比 MAC：MAC 小的 SW1 为根', () => {
  const t = f.stpTopo(); f.dev(t, 's2').stp.priority = 32768;
  assert.strictEqual(v1(t).roots[0].hostname, 'SW1');
});
s.edge('没有 MAC 时按设备 id 兜底，结果稳定', () => {
  const t = f.stpTopo(); ['s1', 's2', 's3'].forEach((id) => { delete f.dev(t, id)._mac; });
  assert.strictEqual(v1(t).roots[0].hostname, 'SW2'); assert.strictEqual(v1(t).blocked.length, 1);
});
s.edge('单台交换机自成根桥、无阻塞', () => {
  const v = T.stpView(f.office(), { vlan: 10 }).vlans[0];
  assert.strictEqual(v.roots.length, 1); assert.strictEqual(v.blocked.length, 0);
});
s.edge('不给 vlan 时列出所有用到的 VLAN', () => {
  assert.deepStrictEqual(T.stpView(f.office()).vlans.map((v) => v.vlan), [10, 20, 30]);
});
s.edge('只有一台交换机关 STP：其余仍阻塞环路，不算风暴', () => {
  const t = f.stpTopo(); f.dev(t, 's1').stp.disabled = true;
  const v = v1(t);
  // SW1 不发 BPDU 但会转发 BPDU（假设 D4），SW2、SW3 仍能互相看到，环路由它们阻塞
  assert.strictEqual(v.storm, false); assert.strictEqual(v.blocked.length, 1); assert.notStrictEqual(v.blocked[0].hostname, 'SW1');
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '10.0.0.3' }).reachable, true);
});

s.error('stpView 非法拓扑：BAD_INPUT', () => {
  assert.strictEqual(T.stpView(null).ok, false); assert.strictEqual(T.stpView({ devices: 'x' }).error.code, 'BAD_INPUT');
});
s.error('stp 字段垃圾（priority 非数、stp 为 null）：不崩溃', () => {
  const t = f.stpTopo(); f.dev(t, 's1').stp = null; f.dev(t, 's2').stp.priority = 'abc';
  assert.strictEqual(T.stpView(t).ok, true); assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '10.0.0.3' }).ok, true);
});
s.error('随机打乱 200 次（优先级 / 关 STP / shutdown）不抛异常且单播可达性不受 STP 影响', () => {
  let seed = 61; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 200; k++) {
    const t = f.stpTopo();
    ['s1', 's2', 's3'].forEach((id) => { const d = f.dev(t, id); d.stp.priority = [0, 4096, 32768, 61440][Math.floor(rnd() * 4)]; if (rnd() < 0.2) d.stp.disabled = true; d.ports.forEach((p) => { if (rnd() < 0.1) p.shutdown = true; }); });
    const on = T.diagnose(t, { src: 'pc1', dst: '10.0.0.3' }), off = T.diagnose(t, { src: 'pc1', dst: '10.0.0.3' }, { stp: false });
    assert.strictEqual(on.ok && off.ok, true);
    assert.strictEqual(on.reachable, off.reachable, '生成树覆盖整个连通块，可达性应一致');
    assert.strictEqual(A.build(t, { type: 'broadcast', src: 'pc1' }).ok, true);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
