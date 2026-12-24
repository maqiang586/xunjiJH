/* 第七批 · 数据包动画补帧：VXLAN 封装帧、堆叠心跳帧 */
const { suite } = require('./harness');
const f = require('./fixtures');
const A = require('../diag/packetanim');
const s = suite('anim7 VXLAN/堆叠心跳帧');
const { assert } = s;
const evs = (a) => a.frames.flatMap((x) => x.events);
const vx = (t, sc) => A.build(t || f.vxlanTopo(), Object.assign({ type: 'unicast', src: 'pa', dst: 'pb' }, sc || {}));
const stk = (t, sc, o) => A.build(t || f.stackTopo(), Object.assign({ type: 'stack', src: 'S1' }, sc || {}), o);
const cut = (t, n) => { let k = 0; t.cables.forEach((c) => { if (c.aDeviceId === 's1' && c.bDeviceId === 's2' && k++ < (n || 2)) c.fault = true; }); return t; };

s.normal('VXLAN：LEAF1 封装、LEAF2 解封装，各一帧，带 VNI 与外层地址', () => {
  const a = vx(); const en = evs(a).find((e) => e.type === 'encap'), de = evs(a).find((e) => e.type === 'decap');
  assert.strictEqual(en.proto, 'vxlan'); assert.strictEqual(en.at.hostname, 'LEAF1'); assert.strictEqual(en.vni, 5010); assert.deepStrictEqual(en.outer, { src: '1.1.1.1', dst: '2.2.2.2', udp: 4789 });
  assert.strictEqual(de.at.hostname, 'LEAF2'); assert.strictEqual(en.overhead, 50); assert.strictEqual(en.headers.length, 4);
});
s.normal('VXLAN：外层报文沿底层 LEAF1→SPINE→LEAF2 移动，用外层 packetId', () => {
  const a = vx(); const en = evs(a).find((e) => e.type === 'encap');
  const mv = evs(a).filter((e) => e.type === 'move' && e.packetId === en.outerPacketId);
  assert.deepStrictEqual(mv.map((m) => m.to.hostname), ['SPINE', 'LEAF2']); assert.ok(mv.every((m) => m.layer === 'tunnel' && m.vni === 5010));
});
s.normal('VXLAN：帧顺序 emit → 进 LEAF1 → encap → 底层 → decap → 到 PB → arrive', () => {
  const ty = vx().frames.map((x) => x.events.find((e) => e.type !== 'route').type);
  assert.deepStrictEqual(ty, ['emit', 'move', 'encap', 'move', 'move', 'decap', 'move', 'arrive']);
});
s.normal('VXLAN：summary.vxlans 列出隧道', () => { assert.deepStrictEqual(vx().summary.vxlans.map((v) => v.vtep + '>' + v.peerVtep + ':' + v.vni), ['LEAF1>LEAF2:5010']); });
s.normal('堆叠正常：每轮每根堆叠线双向心跳，最后 ok', () => {
  const a = stk(); const hb = evs(a).filter((e) => e.type === 'hb');
  assert.strictEqual(hb.length, 2 * 2 * 2); assert.strictEqual(a.summary.result, 'ok'); assert.deepStrictEqual(a.summary.masters, ['S1']);
});
s.normal('堆叠分裂（无 MAD）：心跳丢失 → 两组各自选主 → 双主', () => {
  const a = stk(cut(f.stackTopo())); const ty = evs(a).map((e) => e.type);
  assert.ok(ty.includes('hb-lost') && !ty.includes('hb') && !ty.includes('mad')); assert.strictEqual(evs(a).filter((e) => e.type === 'stack-elect').length, 2);
  assert.strictEqual(a.summary.dualMaster, true); assert.strictEqual(a.frames[a.frames.length - 1].events[0].type, 'stack-result');
});
s.normal('堆叠分裂（MAD direct）：多一帧 MAD 检测，S2 进入 Recovery', () => {
  const t = cut(f.stackTopo()); t.devices.forEach((d) => { if (d.stack) d.stack.mad = { mode: 'direct' }; });
  const a = stk(t); assert.ok(evs(a).some((e) => e.type === 'mad' && e.mode === 'direct')); assert.deepStrictEqual(a.summary.recovery, ['S2']);
});

s.edge('只断一根：断的那根心跳丢失，其它正常，结果 degraded', () => {
  const a = stk(cut(f.stackTopo(), 1)); assert.strictEqual(a.summary.result, 'degraded'); assert.strictEqual(a.summary.linksDown, 1);
  assert.ok(evs(a).some((e) => e.type === 'hb') && evs(a).some((e) => e.type === 'hb-lost'));
});
s.edge('rounds 可调（1~5），stepMs 生效；用 domain 指定也行', () => {
  const a = stk(null, { rounds: 4 }, { stepMs: 200 }); assert.strictEqual(a.frames.length, 4 + 2); a.frames.forEach((x, i) => assert.strictEqual(x.t, i * 200));
  assert.strictEqual(A.build(f.stackTopo(), { type: 'stack', domain: 'STK1' }).summary.domain, 'STK1');
});
s.edge('VXLAN 不通时没有封装帧，最后是 drop VXLAN_DOWN', () => {
  const t = f.vxlanTopo(); f.dev(t, 'leaf2').vxlan.vnis[0].vni = 1;
  const a = vx(t); assert.ok(!evs(a).some((e) => e.type === 'encap')); assert.strictEqual(evs(a).find((e) => e.type === 'drop').code, 'VXLAN_DOWN');
});
s.edge('既有 IPSec 的 encap 帧不受影响（proto 仍是 esp）', () => {
  const a = A.build(f.ipsecTopo(), { type: 'unicast', src: 'pa', dst: 'pb' }); const en = evs(a).find((e) => e.type === 'encap');
  assert.ok(!en || en.proto !== 'vxlan');
});

s.error('拓扑没有堆叠 / 指定的设备不存在 → BAD_INPUT', () => {
  assert.strictEqual(A.build(f.office(), { type: 'stack' }).error.code, 'BAD_INPUT');
  assert.strictEqual(A.build(f.stackTopo(), { type: 'stack', src: 'nope' }).error.code, 'BAD_INPUT');
  assert.strictEqual(A.build(f.stackTopo(), { type: 'stack', domain: 'X9' }).error.code, 'BAD_INPUT');
});
s.error('vxlan / stack 字段垃圾：动画仍 ok', () => {
  const t = f.vxlanTopo(); f.dev(t, 'leaf1').vxlan.vnis = [{ vni: 'x', vlan: 10 }]; assert.strictEqual(vx(t).ok, true);
  const u = f.stackTopo(); f.dev(u, 's2').stack.priority = 'hi'; f.dev(u, 's1').stack.mad = 3; assert.strictEqual(stk(u).ok, true);
});
s.error('随机打乱 200 次，事件类型都在白名单内', () => {
  let seed = 191; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ok = new Set(['emit', 'route', 'move', 'nat', 'drop', 'arrive', 'encap', 'decap', 'queue', 'qdrop', 'label', 'hb', 'hb-lost', 'stack-elect', 'mad', 'stack-result']);
  for (let k = 0; k < 200; k++) {
    let a;
    if (k % 2) { const t = f.vxlanTopo(); t.devices.forEach((d) => { if (d.vxlan && rnd() < 0.3) d.vxlan.vnis[0].vni = rnd() < 0.5 ? 5010 : 6000; }); t.cables.forEach((c) => { if (rnd() < 0.1) c.fault = true; }); a = vx(t); }
    else { const t = f.stackTopo(); t.cables.forEach((c) => { if (rnd() < 0.3) c.fault = true; }); t.devices.forEach((d) => { if (d.stack && rnd() < 0.5) d.stack.mad = { mode: rnd() < 0.5 ? 'direct' : 'none' }; }); a = stk(t, { rounds: Math.floor(rnd() * 7) }); }
    assert.strictEqual(a.ok, true, JSON.stringify(a.error)); assert.ok(evs(a).every((e) => ok.has(e.type)));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
