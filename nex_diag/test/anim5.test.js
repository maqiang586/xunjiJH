/* 第五批 · 数据包动画补帧：VPN 封装/解封装、QoS 队列丢弃 */
const { suite } = require('./harness');
const f = require('./fixtures');
const A = require('../diag/packetanim');
const s = suite('anim5 VPN/QoS 帧');
const { assert } = s;
const evs = (a) => a.frames.flatMap((x) => x.events);
const types = (a) => a.frames.map((x) => x.events.map((e) => e.type));
const vpn = () => A.build(f.ipsecTopo(), { type: 'unicast', src: 'pa', dst: 'pb' });
const qosT = (cir) => { const t = f.office(); f.prt(t, 'r1', 'GE0/0/1').qos = { outbound: { cir } }; return t; };

s.normal('VPN：出现 encap 与 decap 帧，内外层地址正确', () => {
  const a = vpn();
  const en = evs(a).find((e) => e.type === 'encap'), de = evs(a).find((e) => e.type === 'decap');
  assert.ok(en && de); assert.strictEqual(en.at.hostname, 'RA'); assert.strictEqual(de.at.hostname, 'RB');
  assert.deepStrictEqual(en.inner, { src: '192.168.1.10', dst: '192.168.2.10' }); assert.deepStrictEqual(en.outer, { src: '202.1.1.1', dst: '202.2.2.1' });
  assert.strictEqual(en.proto, 'ESP'); assert.ok(/^[0-9A-F]{8}$/.test(en.spi));
});
s.normal('VPN：封装与解封装之间是外层报文沿公网逐段移动（layer=tunnel，经过 ISP）', () => {
  const a = vpn(); const fs = a.frames;
  const i = fs.findIndex((x) => x.events.some((e) => e.type === 'encap')), j = fs.findIndex((x) => x.events.some((e) => e.type === 'decap'));
  const mid = fs.slice(i + 1, j).flatMap((x) => x.events);
  assert.ok(mid.length >= 2 && mid.every((e) => e.type === 'move' && e.layer === 'tunnel'));
  assert.ok(mid.some((e) => e.to.hostname === 'ISP')); assert.strictEqual(mid[0].packetId, evs(a).find((e) => e.type === 'encap').outerPacketId);
});
s.normal('VPN：summary.tunnels 列出隧道，结果 delivered', () => {
  const a = vpn(); assert.strictEqual(a.summary.result, 'delivered'); assert.strictEqual(a.summary.tunnels[0].peerHostname, 'RB');
});
s.normal('VPN 建不起来：没有 encap 帧，drop 码 IPSEC_DOWN', () => {
  const t = f.ipsecTopo(); f.dev(t, 'rb').ipsec.ikePeers[0].psk = 'x';
  const a = A.build(t, { type: 'unicast', src: 'pa', dst: 'pb' });
  assert.strictEqual(evs(a).filter((e) => e.type === 'encap').length, 0); assert.strictEqual(a.summary.dropCode, 'IPSEC_DOWN');
});
s.normal('QoS 超限：单独一帧 queue + qdrop，原报文继续送达', () => {
  const a = A.build(qosT(1000), { type: 'unicast', src: 'pc1', dst: '192.168.1.10', rateKbps: 4000 });
  const fr = a.frames.find((x) => x.events.some((e) => e.type === 'qdrop'));
  assert.ok(fr); assert.deepStrictEqual(fr.events.map((e) => e.type), ['queue', 'qdrop']);
  const qd = fr.events[1]; assert.strictEqual(qd.lossPct, 75); assert.strictEqual(qd.parent, fr.events[0].packetId); assert.strictEqual(qd.code, 'QOS_RATE_LIMIT');
  assert.strictEqual(a.summary.result, 'delivered'); assert.strictEqual(a.summary.lossPct, 75);
});
s.normal('QoS 队列按 DSCP：46 → EF 队列', () => {
  const a = A.build(qosT(1000), { type: 'unicast', src: 'pc1', dst: '192.168.1.10', rateKbps: 2000, dscp: 46 });
  assert.strictEqual(evs(a).find((e) => e.type === 'queue').queue, 'EF');
});
s.normal('QoS CIR 0：qdrop 100% 后 drop', () => {
  const a = A.build(qosT(0), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  const t = types(a).slice(-2).map((x) => x[0]); assert.deepStrictEqual(t, ['qdrop', 'drop']); assert.strictEqual(a.summary.dropCode, 'QOS_RATE_LIMIT');
});

s.edge('没给速率：只在当前帧挂 queue 事件，不出 qdrop 帧', () => {
  const a = A.build(qosT(1000), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(evs(a).filter((e) => e.type === 'qdrop').length, 0); assert.strictEqual(evs(a).filter((e) => e.type === 'queue').length, 1);
});
s.edge('AF 队列（DSCP 26 → AF3）与 BE 缺省', () => {
  assert.strictEqual(evs(A.build(qosT(1), { type: 'unicast', src: 'pc1', dst: '192.168.1.10', dscp: 26 })).find((e) => e.type === 'queue').queue, 'AF3');
  assert.strictEqual(evs(A.build(qosT(1), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' })).find((e) => e.type === 'queue').queue, 'BE');
});
s.edge('帧序号与时间连续（stepMs）', () => {
  const a = A.build(f.ipsecTopo(), { type: 'unicast', src: 'pa', dst: 'pb' }, { stepMs: 200 });
  a.frames.forEach((x, i) => { assert.strictEqual(x.index, i); assert.strictEqual(x.t, i * 200); });
});
s.edge('旧场景不受影响：没有隧道和限速时 summary.tunnels/qos 为空、lossPct 0', () => {
  const a = A.build(f.office(), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  assert.deepStrictEqual(a.summary.tunnels, []); assert.deepStrictEqual(a.summary.qos, []); assert.strictEqual(a.summary.lossPct, 0);
});

s.error('rateKbps / dscp 垃圾值：不崩溃', () => {
  assert.strictEqual(A.build(qosT(100), { type: 'unicast', src: 'pc1', dst: '192.168.1.10', rateKbps: 'abc', dscp: {} }).ok, true);
});
s.error('隧道对端设备 ipsec 字段损坏：动画仍返回 ok', () => {
  const t = f.ipsecTopo(); f.dev(t, 'rb').ipsec = { policies: 'x' };
  assert.strictEqual(A.build(t, { type: 'unicast', src: 'pa', dst: 'pb' }).ok, true);
});
s.error('随机打乱 200 次，事件类型都在白名单内', () => {
  let seed = 121; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ok = new Set(['emit', 'route', 'move', 'nat', 'drop', 'arrive', 'encap', 'decap', 'queue', 'qdrop']);
  for (let k = 0; k < 200; k++) {
    const t = k % 2 ? f.ipsecTopo() : f.office();
    t.devices.forEach((d) => d.ports.forEach((p) => { if (rnd() < 0.1) p.qos = { outbound: { cir: Math.floor(rnd() * 2000) } }; }));
    t.cables.forEach((c) => { if (rnd() < 0.05) c.fault = true; });
    const a = A.build(t, k % 2 ? { type: 'unicast', src: 'pa', dst: 'pb', rateKbps: 1500, dscp: 46 } : { type: 'unicast', src: 'pc1', dst: '192.168.1.10', rateKbps: 1500 });
    assert.strictEqual(a.ok, true, JSON.stringify(a.error)); assert.ok(evs(a).every((e) => ok.has(e.type)), JSON.stringify([...new Set(evs(a).map((e) => e.type))]));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
