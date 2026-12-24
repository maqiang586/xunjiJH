const { suite } = require('./harness');
const f = require('./fixtures');
const A = require('../diag/packetanim');
const s = suite('packetanim 数据包动画');
const { assert } = s;
const all = (a) => a.frames.flatMap((fr) => fr.events);
const TYPES = ['emit', 'move', 'route', 'drop', 'arrive', 'receive'];
function wellFormed(a) {
  assert.strictEqual(a.ok, true); assert.strictEqual(a.version, 1);
  a.frames.forEach((fr, i) => {
    assert.strictEqual(fr.index, i); assert.strictEqual(fr.t, i * a.stepMs);
    assert.ok(fr.events.length > 0, '空帧');
    fr.events.forEach((e) => { assert.ok(TYPES.includes(e.type), e.type); assert.ok(e.packetId, '缺 packetId'); });
  });
  assert.strictEqual(a.frames[0].events[0].type, 'emit');
  JSON.parse(JSON.stringify(a)); // 可序列化，UI/Worker 可直接传
}

/* ---------- 正常转发 ---------- */
s.normal('正常转发：PC1 → Server，帧序列 emit→move…→arrive', () => {
  const a = A.build(f.office(), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  wellFormed(a);
  assert.strictEqual(a.summary.result, 'delivered'); assert.strictEqual(a.summary.hops, 3);
  const last = a.frames[a.frames.length - 1].events[0];
  assert.strictEqual(last.type, 'arrive'); assert.strictEqual(last.at.hostname, 'Server');
  const moves = all(a).filter((e) => e.type === 'move');
  assert.deepStrictEqual(moves.map((m) => m.to.hostname), ['SW1', 'SW2', 'R1', 'Server']);
});
s.normal('正常转发：每段 move 首尾相接（上一段 to 设备 = 下一段 from 设备）', () => {
  const moves = all(A.build(f.office(), { type: 'unicast', src: 'pc2', dst: 'Server' })).filter((e) => e.type === 'move');
  for (let i = 1; i < moves.length; i++) assert.strictEqual(moves[i].from.deviceId, moves[i - 1].to.deviceId);
});
s.normal('正常转发：三层设备处有 route 标注（含下一跳）', () => {
  const routes = all(A.build(f.office(), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' })).filter((e) => e.type === 'route');
  assert.strictEqual(routes.length, 3);
  assert.deepStrictEqual(routes.map((r) => r.nextHop), ['10.0.10.1', '10.0.30.2', '192.168.1.10']);
});
s.normal('正常转发：VLAN 标在 move 上', () => {
  const moves = all(A.build(f.office(), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' })).filter((e) => e.type === 'move');
  assert.strictEqual(moves[0].vlan, 10); assert.strictEqual(moves[1].vlan, 10);
});

/* ---------- 某跳丢弃 ---------- */
s.normal('某跳丢弃：Trunk 不放行 → 在 SW1 丢弃，之后无帧', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/24').allowedVlans = [20, 30];
  const a = A.build(t, { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  wellFormed(a);
  assert.strictEqual(a.summary.result, 'dropped'); assert.strictEqual(a.summary.dropCode, 'VLAN_MISMATCH');
  const lastEv = a.frames[a.frames.length - 1].events[0];
  assert.strictEqual(lastEv.type, 'drop'); assert.strictEqual(lastEv.at.hostname, 'SW1');
});
s.normal('某跳丢弃：R1 ACL 拦截，丢在第 3 跳之前', () => {
  const t = f.office(); const r1 = f.dev(t, 'r1');
  r1.acl.push({ id: 3000, rules: [{ ruleId: 5, action: 'deny', src: '10.0.10.0', srcWildcard: '0.0.0.255' }] });
  r1.aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 3000 });
  const a = A.build(t, { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(a.summary.dropCode, 'ACL_DENY'); assert.strictEqual(a.summary.dropAt.hostname, 'R1');
  assert.strictEqual(all(a).filter((e) => e.type === 'move').length, 3);
});
s.normal('某跳丢弃：核心无路由，丢在 SW2', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [];
  const a = A.build(t, { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(a.summary.dropCode, 'NO_ROUTE'); assert.strictEqual(a.summary.dropAt.hostname, 'SW2');
});
s.normal('某跳丢弃：源主机没网关，第一帧后即丢弃', () => {
  const t = f.office(); f.prt(t, 'pc1', 'Eth0/0/1').gateway = null;
  const a = A.build(t, { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(a.frames.length, 2); assert.strictEqual(a.summary.dropCode, 'NO_GATEWAY');
});

/* ---------- 广播扩散 ---------- */
s.normal('广播扩散：PC1 发 ARP，同 VLAN 的 PC3 与 SW2 Vlanif10 收到，PC2 收不到', () => {
  const a = A.build(f.office(), { type: 'broadcast', src: 'pc1' });
  wellFormed(a);
  assert.strictEqual(a.vlan, 10); assert.strictEqual(a.summary.result, 'flooded');
  const got = a.summary.reached.map((r) => r.hostname).sort();
  assert.deepStrictEqual(got, ['PC3', 'SW2']);
  assert.ok(!all(a).some((e) => e.to && e.to.hostname === 'PC2'));
});
s.normal('广播扩散：按层级成帧（第 1 帧到 SW1，第 2 帧同时到 PC3 和 SW2）', () => {
  const a = A.build(f.office(), { type: 'broadcast', src: 'pc1' });
  assert.deepStrictEqual(a.frames[1].events.filter((e) => e.type === 'move').map((e) => e.to.hostname), ['SW1']);
  assert.deepStrictEqual(a.frames[2].events.filter((e) => e.type === 'move').map((e) => e.to.hostname).sort(), ['PC3', 'SW2']);
});
s.normal('广播扩散：每份拷贝有独立 packetId 和 parent', () => {
  const moves = all(A.build(f.office(), { type: 'broadcast', src: 'pc1' })).filter((e) => e.type === 'move');
  assert.strictEqual(new Set(moves.map((m) => m.packetId)).size, moves.length);
  assert.ok(moves.every((m) => m.parent));
});
s.normal('广播扩散：不跨三层（R1 后面的 Server 收不到）', () => {
  const a = A.build(f.office(), { type: 'broadcast', src: 'pc2' });
  assert.ok(!a.summary.reached.some((r) => r.hostname === 'Server'));
});
s.normal('广播扩散：Trunk 不放行时在该口产生 drop 事件', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/24').allowedVlans = [20, 30];
  const a = A.build(t, { type: 'broadcast', src: 'pc1' });
  assert.strictEqual(a.summary.drops, 1); assert.ok(all(a).some((e) => e.type === 'drop' && e.code === 'VLAN_MISMATCH'));
});

/* ---------- 边界 ---------- */
s.edge('stepMs 自定义；非法值回落 600', () => {
  assert.strictEqual(A.build(f.office(), { type: 'unicast', src: 'pc1', dst: 'PC3' }, { stepMs: 250 }).frames[1].t, 250);
  assert.strictEqual(A.build(f.office(), { type: 'unicast', src: 'pc1', dst: 'PC3' }, { stepMs: -5 }).stepMs, 600);
});
s.edge('源=目的：emit 后直接 arrive', () => {
  const a = A.build(f.office(), { type: 'unicast', src: 'pc1', dst: '10.0.10.10' });
  assert.deepStrictEqual(a.frames.map((x) => x.events[0].type), ['emit', 'arrive']);
});
s.edge('从交换机按指定 VLAN 发广播', () => {
  const a = A.build(f.office(), { type: 'broadcast', src: 'sw1', vlan: 20 });
  assert.deepStrictEqual(a.summary.reached.map((r) => r.hostname).sort(), ['PC2', 'SW2']);
});
s.edge('源主机网线没接：广播只有一个 drop', () => {
  const t = f.office(); f.prt(t, 'pc1', 'Eth0/0/1').shutdown = true;
  const a = A.build(t, { type: 'broadcast', src: 'pc1' });
  assert.strictEqual(a.summary.reached.length, 0); assert.strictEqual(a.summary.drops, 1);
});
s.edge('二层环路：广播不会无限扩散', () => {
  const t = f.office(); const sw1 = f.dev(t, 'sw1'), sw2 = f.dev(t, 'sw2');
  sw1.ports.push(f.port('GE0/0/23', { mode: 'trunk', allowedVlans: 'all' })); sw2.ports.push(f.port('GE0/0/23', { mode: 'trunk', allowedVlans: 'all' }));
  f.connect(t, 'sw1', 'GE0/0/23', 'sw2', 'GE0/0/23');
  const a = A.build(t, { type: 'broadcast', src: 'pc1' });
  assert.ok(a.frames.length < 10); assert.strictEqual(a.summary.reached.length, 2);
});
s.edge('frameAt：按时间取帧，越界夹住', () => {
  const a = A.build(f.office(), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' }, { stepMs: 100 });
  assert.strictEqual(A.frameAt(a, 0), 0); assert.strictEqual(A.frameAt(a, 250), 2); assert.strictEqual(A.frameAt(a, 1e9), a.frames.length - 1);
  assert.strictEqual(A.frameAt(null, 5), -1); assert.strictEqual(A.frameAt(a, -10), 0);
});

/* ---------- 异常 ---------- */
[undefined, null, 1, 'x', { devices: 0 }, { devices: [{ id: 'a' }] }].forEach((topo, i) =>
  s.error(`非法拓扑 #${i} 返回 BAD_INPUT`, () => { const r = A.build(topo, { type: 'unicast', src: 'a', dst: '1.1.1.1' }); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'BAD_INPUT'); }));
s.error('场景缺失 / 类型未知 / 源不存在 / 目的无效', () => {
  const t = f.office();
  assert.strictEqual(A.build(t).error.code, 'BAD_INPUT');
  assert.match(A.build(t, { type: 'multicast', src: 'pc1' }).error.message, /不支持的场景类型/);
  assert.strictEqual(A.build(t, { type: 'unicast', src: 'ghost', dst: '1.1.1.1' }).error.code, 'BAD_INPUT');
  assert.strictEqual(A.build(t, { type: 'unicast', src: 'pc1', dst: 'ghost' }).error.code, 'BAD_INPUT');
});
s.error('随机打乱 200 次（单播+广播交替）都不抛异常且结构合法', () => {
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 200; k++) {
    const t = f.office();
    t.devices.forEach((d) => d.ports.forEach((p) => { if (rnd() < 0.15) p.shutdown = true; if (rnd() < 0.1) p.vlan = Math.floor(rnd() * 40); if (rnd() < 0.05) p.allowedVlans = [Math.floor(rnd() * 40)]; }));
    const sc = k % 2 ? { type: 'broadcast', src: ['pc1', 'pc2', 'sw1'][k % 3], vlan: k % 3 === 2 ? 10 : undefined } : { type: 'unicast', src: ['pc1', 'pc2', 'srv'][k % 3], dst: ['192.168.1.10', '10.0.10.11', '10.0.20.20'][k % 3] };
    const a = A.build(t, sc);
    assert.strictEqual(a.ok, true, JSON.stringify(a.error));
    wellFormed(a);
  }
});

if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
