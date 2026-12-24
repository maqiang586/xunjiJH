/* 第四批 · 数据包动画：组播 / 广播风暴防护示意帧（只示意，不模拟真实风暴） */
const { suite } = require('./harness');
const f = require('./fixtures');
const A = require('../diag/packetanim');
const s = suite('storm 风暴防护示意');
const { assert } = s;
const evs = (a) => a.frames.flatMap((x) => x.events);
const marks = (a, m) => a.frames[0].events.filter((e) => e.type === 'mark' && e.mark === m);
const allOff = (t) => { ['s1', 's2', 's3'].forEach((id) => { f.dev(t, id).stp.disabled = true; }); return t; };

s.normal('三角环广播：第 0 帧标出 STP 阻塞口与根桥，结果 guarded', () => {
  const a = A.build(f.stpTopo(), { type: 'storm', src: 'pc1' });
  assert.strictEqual(a.ok, true); assert.strictEqual(a.kind, 'storm'); assert.strictEqual(a.summary.result, 'guarded');
  const b = marks(a, 'stp-blocked'); assert.strictEqual(b.length, 1); assert.strictEqual(b[0].at.hostname, 'SW3'); assert.strictEqual(b[0].at.portName, 'GE0/0/3');
  assert.strictEqual(marks(a, 'stp-root')[0].at.hostname, 'SW2');
});
s.normal('扩散途中在阻塞口出现 guard:stp 事件（报文被丢弃、环路切断）', () => {
  const g = evs(A.build(f.stpTopo(), { type: 'storm', src: 'pc1' })).filter((e) => e.type === 'guard' && e.guard === 'stp' && e.code === 'STP_BLOCKED');
  assert.strictEqual(g.length, 1); assert.strictEqual(g[0].at.hostname, 'SW3');
});
s.normal('最后一帧：每个阻塞口一个 ghost 虚影 + 结论，都标 illustrative', () => {
  const a = A.build(f.stpTopo(), { type: 'storm', src: 'pc1' });
  const last = a.frames[a.frames.length - 1].events;
  assert.strictEqual(last.filter((e) => e.type === 'ghost').length, 1); assert.ok(last.every((e) => e.illustrative === true));
  assert.match(last.find((e) => e.type === 'guard').label, /阻断了 1 处环路/);
});
s.normal('只示意不复制：每台设备只收一份，拷贝数有限', () => {
  const a = A.build(f.stpTopo(), { type: 'storm', src: 'pc1' });
  const moves = evs(a).filter((e) => e.type === 'move').map((e) => e.to.deviceId);
  assert.strictEqual(new Set(moves).size, moves.length); assert.ok(a.summary.copies < 10); assert.strictEqual(a.summary.illustrative, true);
});
s.normal('组播：kind=multicast，标组地址', () => {
  const a = A.build(f.stpTopo(), { type: 'storm', src: 'pc1', kind: 'multicast', group: '239.1.1.1' });
  assert.strictEqual(a.packetKind, 'multicast'); assert.strictEqual(a.group, '239.1.1.1'); assert.match(a.frames[0].events[0].label, /组播 239\.1\.1\.1/);
});
s.normal('全部关 STP：结果 storm-risk，给出风暴风险提示（不模拟复制）', () => {
  const a = A.build(allOff(f.stpTopo()), { type: 'storm', src: 'pc1' });
  assert.strictEqual(a.summary.result, 'storm-risk'); assert.strictEqual(a.summary.storm, true);
  const g = a.frames[a.frames.length - 1].events.find((e) => e.guard === 'none');
  assert.strictEqual(g.severity, 'error'); assert.match(g.label, /只示意/);
});
s.normal('风暴抑制口：port.stormControl 标成 storm-control', () => {
  const t = f.stpTopo(); f.prt(t, 's1', 'GE0/0/1').stormControl = { broadcast: 10, multicast: 10 };
  const a = A.build(t, { type: 'storm', src: 'pc1' });
  const m = marks(a, 'storm-control'); assert.strictEqual(m.length, 1); assert.deepStrictEqual(m[0].limit, { broadcast: 10, multicast: 10 });
  assert.strictEqual(a.summary.stormControl[0].portName, 'GE0/0/1');
});
s.normal('风暴抑制写在 xcfg 接口段也能识别', () => {
  const t = f.stpTopo(); f.dev(t, 's3').xcfg = { ifc: { 'GE0/0/1': [{ k: 'sc', t: 'storm-control broadcast min-rate 100' }] } };
  assert.strictEqual(marks(A.build(t, { type: 'storm', src: 'pc1' }), 'storm-control')[0].at.hostname, 'SW3');
});

s.edge('无环拓扑：no-loop，没有阻塞口和虚影', () => {
  const a = A.build(f.office(), { type: 'storm', src: 'pc1' });
  assert.strictEqual(a.summary.result, 'no-loop'); assert.strictEqual(evs(a).filter((e) => e.type === 'ghost').length, 0);
});
s.edge('组播且交换机开了 IGMP Snooping：加示意标记', () => {
  const t = f.stpTopo(); f.dev(t, 's2').igmpSnooping = true;
  assert.strictEqual(marks(A.build(t, { type: 'storm', src: 'pc1', kind: 'multicast' }), 'igmp-snooping').length, 1);
});
s.edge('组地址非法时用缺省 224.0.0.5', () => {
  assert.strictEqual(A.build(f.stpTopo(), { type: 'storm', src: 'pc1', kind: 'multicast', group: 'abc' }).group, '224.0.0.5');
});
s.edge('type 写 stormguard 等价；帧时间按 stepMs', () => {
  const a = A.build(f.stpTopo(), { type: 'stormguard', src: 'pc1' }, { stepMs: 100 });
  assert.strictEqual(a.kind, 'storm'); assert.strictEqual(a.frames[2].t, 200);
});
s.edge('只有一台交换机关 STP：其余仍阻塞，结果 guarded', () => {
  const t = f.stpTopo(); f.dev(t, 's1').stp.disabled = true;
  assert.strictEqual(A.build(t, { type: 'storm', src: 'pc1' }).summary.result, 'guarded');
});

s.error('源不存在 / 拓扑非法：BAD_INPUT', () => {
  assert.strictEqual(A.build(f.stpTopo(), { type: 'storm', src: 'nobody' }).error.code, 'BAD_INPUT');
  assert.strictEqual(A.build(null, { type: 'storm', src: 'pc1' }).ok, false);
});
s.error('stormControl / xcfg 垃圾值：不崩溃', () => {
  const t = f.stpTopo(); f.prt(t, 's1', 'GE0/0/1').stormControl = 'x'; f.dev(t, 's2').xcfg = { ifc: { 'GE0/0/2': [null, 5] } };
  assert.strictEqual(A.build(t, { type: 'storm', src: 'pc1' }).ok, true);
});
s.error('随机打乱 200 次不抛异常，帧都带合法事件类型', () => {
  let seed = 91; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ok = new Set(['emit', 'mark', 'move', 'receive', 'guard', 'drop', 'ghost']);
  for (let k = 0; k < 200; k++) {
    const t = f.stpTopo();
    ['s1', 's2', 's3'].forEach((id) => { const d = f.dev(t, id); if (rnd() < 0.3) d.stp.disabled = true; d.stp.priority = [0, 4096, 32768][Math.floor(rnd() * 3)]; d.ports.forEach((p) => { if (rnd() < 0.1) p.shutdown = true; if (rnd() < 0.1) p.stormControl = { broadcast: 5 }; }); });
    t.cables.forEach((c) => { if (rnd() < 0.1) c.fault = true; });
    const a = A.build(t, { type: 'storm', src: rnd() < 0.5 ? 'pc1' : 'pc3', kind: rnd() < 0.5 ? 'multicast' : 'broadcast' });
    assert.strictEqual(a.ok, true, JSON.stringify(a.error));
    assert.ok(evs(a).every((e) => ok.has(e.type)));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
