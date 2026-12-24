/* 第六批 · 数据包动画补帧：MPLS 标签压入/弹出、BGP 邻居状态机示意 */
const { suite } = require('./harness');
const f = require('./fixtures');
const A = require('../diag/packetanim');
const s = suite('anim6 MPLS/BGP 帧');
const { assert } = s;
const evs = (a) => a.frames.flatMap((x) => x.events);
const labels = (a) => evs(a).filter((e) => e.type === 'label');
const mpls = (sc, t) => A.build(t || f.mplsTopo(), Object.assign({ type: 'unicast', src: 'pa', dst: 'pb' }, sc || {}));
const bgp = (t, sc) => A.build(t || f.bgpTopo(), Object.assign({ type: 'bgp', src: 'r1' }, sc || {}));

s.normal('MPLS：PE1 压入、P 弹出（PHP），各占一帧', () => {
  const a = mpls(); const l = labels(a);
  assert.deepStrictEqual(l.map((e) => e.op + '@' + e.at.hostname), ['push@PE1', 'pop@P']);
  assert.strictEqual(l[0].label, l[1].inLabel); assert.deepStrictEqual(l[0].stack, [l[0].label]); assert.deepStrictEqual(l[1].stack, []);
});
s.normal('MPLS：标签帧在该跳上链路之前（push 帧后面紧跟 PE1→P 的 move）', () => {
  const a = mpls(); const i = a.frames.findIndex((x) => x.events.some((e) => e.type === 'label' && e.op === 'push'));
  const mv = a.frames[i + 1].events.find((e) => e.type === 'move'); assert.strictEqual(mv.from.hostname, 'PE1'); assert.strictEqual(mv.to.hostname, 'P');
});
s.normal('MPLS：四台 LSR 时中间做 swap', () => {
  const t = f.mplsTopo();
  // PE2 后面再接一台 LSR R9，PB 改接到 R9：PE1→P→PE2→R9，PE2 变成中转（swap），倒数第二跳是 PE2
  const pe2 = f.dev(t, 'pe2'), pb = f.dev(t, 'pb');
  const r = { id: 'r9', type: 'router', hostname: 'R9', vendor: 'huawei', ports: [{ id: 'q1', name: 'GE0/0/0', mode: 'routed', ip: '10.2.2.2', mask: 24, cableId: null }, { id: 'q2', name: 'GE0/0/1', mode: 'routed', ip: '10.3.3.1', mask: 24, cableId: null }], vlans: [1], vlanifs: [], subifs: [], routes: [{ dest: '0.0.0.0', mask: 0, nextHop: '10.2.2.1' }], acl: [], aclBindings: [], mpls: { lsrId: '10.3.3.1', ldp: true, lspTrigger: 'all' } };
  r.ports[0].mpls = true; f.prt(t, 'pe2', 'GE0/0/0').mpls = true;
  t.cables = t.cables.filter((c) => !(c.aDeviceId === 'pb' || c.bDeviceId === 'pb'));
  pb.ports[0].cableId = null; pb.ports[0].ip = '10.3.3.10'; pb.ports[0].gateway = '10.3.3.1'; f.prt(t, 'pe2', 'GE0/0/0').cableId = null;
  t.devices.push(r);
  const cab = (id, a, ap, b, bp) => { t.cables.push({ id, aDeviceId: a.id, aPortId: ap.id, bDeviceId: b.id, bPortId: bp.id }); ap.cableId = id; bp.cableId = id; };
  cab('x1', pe2, f.prt(t, 'pe2', 'GE0/0/0'), r, r.ports[0]); cab('x2', r, r.ports[1], pb, pb.ports[0]);
  [f.dev(t, 'pe1'), f.dev(t, 'p'), pe2].forEach((d) => d.routes.push({ dest: '10.3.3.0', mask: 24, nextHop: d.id === 'pe2' ? '10.2.2.2' : d.id === 'p' ? '10.0.23.2' : '10.0.12.2' }));
  const ops = labels(mpls({ dst: '10.3.3.10', return: false }, t)).map((e) => e.op + '@' + e.at.hostname);
  assert.deepStrictEqual(ops, ['push@PE1', 'swap@P', 'pop@PE2']);
});
s.normal('MPLS：summary.mpls 列出 LSP', () => {
  const sm = mpls().summary.mpls[0]; assert.strictEqual(sm.ingress, 'PE1'); assert.strictEqual(sm.egress, 'PE2'); assert.strictEqual(sm.fec, '10.2.2.10');
});
s.normal('BGP：正常邻居走完 Idle→Connect→OpenSent→OpenConfirm→Established，每帧带报文', () => {
  const a = bgp();
  assert.deepStrictEqual(a.summary.states, ['Idle', 'Connect', 'OpenSent', 'OpenConfirm', 'Established']); assert.strictEqual(a.summary.result, 'established');
  const msgs = evs(a).filter((e) => e.type === 'bgp-msg').map((e) => e.msg);
  assert.ok(msgs.includes('OPEN') && msgs.includes('KEEPALIVE') && msgs.includes('TCP SYN'));
  assert.strictEqual(a.frames[a.frames.length - 1].events[0].type, 'bgp-result');
});
s.normal('BGP：AS 写错，OpenSent 后收到 NOTIFICATION 回到 Idle', () => {
  const t = f.bgpTopo(); t.devices.find((d) => d.id === 'r1').xcfg.bgp.peers['12.0.0.2'].as = 300;
  const a = bgp(t); const n = evs(a).find((e) => e.type === 'bgp-msg' && e.error);
  assert.strictEqual(a.summary.result, 'down'); assert.match(n.msg, /NOTIFICATION/); assert.strictEqual(n.from.hostname, 'R2'); assert.strictEqual(a.summary.state, 'Idle');
});
s.normal('BGP：TCP 不通，停在 Active，最后一条 SYN 标 failed', () => {
  const t = f.bgpTopo(); t.devices.find((d) => d.id === 'r2').xcfg.bgp.peers = {};
  const a = bgp(t); const last = evs(a).filter((e) => e.type === 'bgp-msg').pop();
  assert.strictEqual(a.summary.state, 'Active'); assert.strictEqual(last.failed, true);
});

s.edge('mpls:false 关闭标签标注', () => { assert.strictEqual(labels(mpls({ mpls: false })).length, 0); });
s.edge('LDP 断了：没有标签帧，报文照常 IP 转发', () => {
  const t = f.mplsTopo(); f.prt(t, 'p', 'GE0/0/0').mpls.ldp = false;
  const a = mpls({}, t); assert.strictEqual(labels(a).length, 0); assert.strictEqual(a.summary.result, 'delivered');
});
s.edge('BGP：指定 peer；帧序号与时间连续', () => {
  const a = bgp(null, { peer: '12.0.0.2' }, null); const b = A.build(f.bgpTopo(), { type: 'bgp', src: 'r1' }, { stepMs: 250 });
  assert.strictEqual(a.summary.peerIp, '12.0.0.2'); b.frames.forEach((x, i) => { assert.strictEqual(x.index, i); assert.strictEqual(x.t, i * 250); });
});
s.edge('BGP：对端地址不存在只有 Idle', () => {
  const t = f.bgpTopo(); t.devices.find((d) => d.id === 'r1').xcfg.bgp.peers = { '9.9.9.9': { as: 200 } };
  assert.deepStrictEqual(bgp(t).summary.states, ['Idle']);
});

s.error('BGP：源设备没开 BGP / 指定不存在的 peer → BAD_INPUT', () => {
  assert.strictEqual(A.build(f.bgpTopo(), { type: 'bgp', src: 'pa' }).error.code, 'BAD_INPUT');
  assert.strictEqual(bgp(null, { peer: '1.2.3.4' }).error.code, 'BAD_INPUT');
});
s.error('mpls 字段垃圾：动画仍 ok', () => {
  const t = f.mplsTopo(); f.dev(t, 'p').mpls = { lsrId: 5 }; f.prt(t, 'pe1', 'GE0/0/1').mpls = 'x';
  assert.strictEqual(mpls({}, t).ok, true);
});
s.error('随机打乱 200 次，事件类型都在白名单内', () => {
  let seed = 151; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ok = new Set(['emit', 'route', 'move', 'nat', 'drop', 'arrive', 'encap', 'decap', 'queue', 'qdrop', 'label', 'bgp-state', 'bgp-msg', 'bgp-result']);
  for (let k = 0; k < 200; k++) {
    let a;
    if (k % 2) { const t = f.mplsTopo(); t.devices.forEach((d) => { if (d.mpls && rnd() < 0.3) { d.mpls.ldp = rnd() < 0.5; d.mpls.lspTrigger = rnd() < 0.5 ? 'all' : 'host'; } }); t.cables.forEach((c) => { if (rnd() < 0.05) c.fault = true; }); a = mpls({}, t); }
    else { const t = f.bgpTopo(); const b = t.devices.find((d) => d.id === 'r1').xcfg.bgp; if (rnd() < 0.5) b.peers['12.0.0.2'].as = [100, 200, 300][Math.floor(rnd() * 3)]; if (rnd() < 0.3) b.rid = '2.2.2.2'; a = bgp(t); }
    assert.strictEqual(a.ok, true, JSON.stringify(a.error)); assert.ok(evs(a).every((e) => ok.has(e.type)));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
