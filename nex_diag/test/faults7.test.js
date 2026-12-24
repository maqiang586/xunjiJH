/* 第七批 · 排错补三类故障：IS-IS 邻居、VXLAN 隧道、堆叠分裂 */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const s = suite('faults7 IS-IS/VXLAN/堆叠');
const { assert } = s;
const first = (r) => r.findings[0];
const codes = (r) => r.findings.map((x) => x.code);
const isisErr = (t) => first(T.diagnose(f.isisBreak(t), { src: 'pa', dst: 'pb' }));
const vx = (t) => T.diagnose(t, { src: 'pa', dst: 'pb' });
const cut = (t) => { t.cables.forEach((c) => { if (c.aDeviceId === 's1' && c.bDeviceId === 's2') c.fault = true; }); return t; };
const mad = (t, mode) => { t.devices.forEach((d) => { if (d.stack) d.stack.mad = { mode }; }); return t; };
const st = (t) => T.diagnose(t, { src: 'pc1', dst: 'pc2' });

/* ---------- IS-IS ---------- */
s.normal('IS-IS 正常：两条邻接都是 Up（Level-2），互通', () => {
  assert.strictEqual(T.diagnose(f.isisTopo(), { src: 'pa', dst: 'pb' }).reachable, true);
  const a = T.isisView(f.isisTopo()).adjacencies; assert.strictEqual(a.length, 2); assert.ok(a.every((x) => x.state === 'Up' && x.levels[0] === 'L2'));
});
s.normal('区域号不同又只跑 Level-1 → ISIS_ADJ_DOWN / AREA_MISMATCH，指到 R2-R3', () => {
  const t = f.isisTopo(); ['r1', 'r2', 'r3'].forEach((id) => { f.dev(t, id).isis.level = 'level-1'; }); f.dev(t, 'r3').isis.net = '49.0002.0000.0000.0003.00';
  const x = isisErr(t); assert.strictEqual(x.code, 'ISIS_ADJ_DOWN'); assert.strictEqual(x.isis.reason, 'AREA_MISMATCH'); assert.strictEqual(x.isis.peerHostname, 'R3'); assert.match(x.fix, /Level-2/);
});
s.normal('一端只 Level-1、一端只 Level-2 → LEVEL_MISMATCH（Init）', () => {
  const t = f.isisTopo(); f.dev(t, 'r3').isis.level = 'level-1';
  const x = isisErr(t); assert.strictEqual(x.isis.reason, 'LEVEL_MISMATCH'); assert.strictEqual(x.isis.state, 'Init');
});
s.normal('互联口没 isis enable → IF_NOT_ENABLED，标出哪一端', () => {
  const t = f.isisTopo(); f.prt(t, 'r2', 'GE0/0/0').isis = false;
  const x = isisErr(t); assert.strictEqual(x.isis.reason, 'IF_NOT_ENABLED'); assert.match(x.isis.side, /R2 GE0\/0\/0/); assert.match(x.fix, /isis enable/);
});
s.normal('System ID 重复 → SYSTEM_ID_DUP；认证不一致 → AUTH_MISMATCH', () => {
  const t = f.isisTopo(); f.dev(t, 'r2').isis.net = '49.0001.0000.0000.0001.00'; assert.strictEqual(isisErr(t).isis.reason, 'SYSTEM_ID_DUP');
  const u = f.isisTopo(); f.prt(u, 'r1', 'GE0/0/1').isis = { enabled: true, auth: { mode: 'md5', key: 'a' } }; f.prt(u, 'r2', 'GE0/0/0').isis = { enabled: true, auth: { mode: 'md5', key: 'b' } };
  assert.strictEqual(isisErr(u).isis.reason, 'AUTH_MISMATCH');
});
s.normal('网络类型不一致 → CIRCUIT_MISMATCH；互联口 silent → PASSIVE', () => {
  const t = f.isisTopo(); f.prt(t, 'r2', 'GE0/0/1').isis = { enabled: true, circuitType: 'p2p' }; assert.strictEqual(isisErr(t).isis.reason, 'CIRCUIT_MISMATCH');
  const u = f.isisTopo(); f.prt(u, 'r3', 'GE0/0/1').isis = { enabled: true, passive: true }; assert.strictEqual(isisErr(u).isis.reason, 'PASSIVE');
});
s.normal('MTU 不一致 → MTU_MISMATCH；没 NET → NO_NET', () => {
  const t = f.isisTopo(); f.prt(t, 'r2', 'GE0/0/1').mtu = 1500; f.prt(t, 'r3', 'GE0/0/1').mtu = 9000; assert.strictEqual(isisErr(t).isis.reason, 'MTU_MISMATCH');
  const u = f.isisTopo(); f.dev(u, 'r3').isis.net = null; assert.strictEqual(isisErr(u).isis.reason, 'NO_NET');
});

/* ---------- VXLAN ---------- */
s.normal('VXLAN 正常：同网段跨 VTEP 走隧道，外层 1.1.1.1 → 2.2.2.2 UDP 4789', () => {
  const r = vx(f.vxlanTopo());
  assert.strictEqual(r.reachable, true); assert.deepStrictEqual(r.vxlans[0].outer, { src: '1.1.1.1', dst: '2.2.2.2', udp: 4789 }); assert.strictEqual(r.vxlans[0].vni, 5010);
});
s.normal('VNI 不一致 → VXLAN_DOWN / VNI_MISMATCH', () => {
  const t = f.vxlanTopo(); f.dev(t, 'leaf2').vxlan.vnis[0].vni = 5020;
  const x = first(vx(t)); assert.strictEqual(x.code, 'VXLAN_DOWN'); assert.strictEqual(x.vxlan.reason, 'VNI_MISMATCH'); assert.strictEqual(x.vxlan.peerVni, 5020);
});
s.normal('头端复制列表缺对端 → PEER_LIST；EVPN 模式不查列表', () => {
  const t = f.vxlanTopo(); f.dev(t, 'leaf1').vxlan.vnis[0].peers = [];
  const x = first(vx(t)); assert.strictEqual(x.vxlan.reason, 'PEER_LIST'); assert.strictEqual(x.vxlan.missing, '2.2.2.2'); assert.match(x.fix, /head-end peer-list/);
  const u = f.vxlanTopo(); ['leaf1', 'leaf2'].forEach((id) => { const v = f.dev(u, id).vxlan; v.mode = 'evpn'; v.vnis[0].peers = []; });
  assert.strictEqual(vx(u).reachable, true);
});
s.normal('底层到对端 LoopBack 没路由 → UNDERLAY_DOWN，带内层原因', () => {
  const t = f.vxlanTopo(); f.dev(t, 'spine').routes = f.dev(t, 'spine').routes.filter((r) => r.dest !== '2.2.2.2');
  const x = first(vx(t)); assert.strictEqual(x.vxlan.reason, 'UNDERLAY_DOWN'); assert.strictEqual(x.vxlan.inner.code, 'NO_ROUTE');
});
s.normal('源地址没配 / 对端没 VTEP → NO_SOURCE / NO_REMOTE_VTEP', () => {
  const t = f.vxlanTopo(); delete f.dev(t, 'leaf2').vxlan.source; const x = first(vx(t)); assert.strictEqual(x.vxlan.reason, 'NO_SOURCE'); assert.strictEqual(x.vxlan.side, 'LEAF2');
  const u = f.vxlanTopo(); delete f.dev(u, 'leaf2').vxlan; assert.strictEqual(first(vx(u)).vxlan.reason, 'NO_REMOTE_VTEP');
});

/* ---------- 堆叠 ---------- */
s.normal('堆叠正常：同 VLAN 跨成员互通，无问题', () => { const r = st(f.stackTopo()); assert.strictEqual(r.reachable, true); assert.strictEqual(r.findings.length, 0); });
s.normal('两根堆叠线都断、没 MAD → STACK_SPLIT / DUAL_MASTER（error）', () => {
  const r = st(cut(f.stackTopo())); const x = r.findings.find((y) => y.code === 'STACK_SPLIT');
  assert.strictEqual(x.severity, 'error'); assert.strictEqual(x.stack.reason, 'DUAL_MASTER'); assert.deepStrictEqual(x.stack.groups.map((g) => g.master), ['S1', 'S2']); assert.match(x.fix, /MAD/);
});
s.normal('配了 MAD → MAD_RECOVERY，优先级低的 S2 进入 Recovery', () => {
  const x = st(mad(cut(f.stackTopo()), 'direct')).findings.find((y) => y.code === 'STACK_SPLIT');
  assert.strictEqual(x.stack.reason, 'MAD_RECOVERY'); assert.deepStrictEqual(x.stack.recovery, ['S2']);
});
s.normal('只断一根 → STACK_DEGRADED（warn），仍可达', () => {
  const t = f.stackTopo(); f.cableOf(t, 's1', 'GE0/0/27').fault = true;
  const r = st(t); assert.strictEqual(r.reachable, true); const x = r.findings.find((y) => y.code === 'STACK_DEGRADED'); assert.strictEqual(x.severity, 'warn');
});
s.normal('成员 ID 重复 / 版本不一致 → MEMBER_ID_CONFLICT / VERSION_MISMATCH', () => {
  const t = f.stackTopo(); f.dev(t, 's2').stack.memberId = 1; assert.strictEqual(T.stackView(t).stacks[0].reason, 'MEMBER_ID_CONFLICT');
  const u = f.stackTopo(); f.dev(u, 's2').stack.version = 'V200R021C00'; assert.strictEqual(st(u).findings.find((y) => y.code === 'STACK_SPLIT').stack.reason, 'VERSION_MISMATCH');
});

/* ---------- 边界 ---------- */
s.edge('IS-IS：路由还在时不误报；isisView 不含连终端的口', () => {
  const t = f.isisTopo(); f.dev(t, 'r3').isis.level = 'level-1';
  assert.strictEqual(T.diagnose(t, { src: 'pa', dst: 'pb' }).reachable, true);
  assert.ok(T.isisView(f.isisTopo()).adjacencies.every((a) => !/^P/.test(a.peerHostname) && !/^P/.test(a.hostname)));
});
s.edge('IS-IS：Level-1-2 与 Level-2 能建（取交集 L2）；配置行写法也认', () => {
  const t = f.isisTopo(); f.dev(t, 'r2').isis.level = 'level-1-2';
  assert.ok(T.isisView(t).adjacencies.every((a) => a.state === 'Up'));
  const u = f.isisTopo(); const r2 = f.dev(u, 'r2'); delete r2.isis; r2.ports.forEach((p) => { delete p.isis; });
  r2.xcfg = { g: [{ t: 'isis 1' }, { t: 'network-entity 49.0001.0000.0000.0002.00' }, { t: 'is-level level-2' }], ifc: { 'GE0/0/0': [{ t: 'isis enable 1' }], 'GE0/0/1': [{ t: 'isis enable 1' }] } };
  assert.ok(T.isisView(u).adjacencies.every((a) => a.state === 'Up'));
});
s.edge('VXLAN：两边都没 VTEP 时保持原来的二层诊断，不报 VXLAN', () => {
  const t = f.vxlanTopo(); delete f.dev(t, 'leaf1').vxlan; delete f.dev(t, 'leaf2').vxlan;
  const r = vx(t); assert.strictEqual(r.reachable, false); assert.ok(!codes(r).includes('VXLAN_DOWN'));
});
s.edge('VXLAN：底层 MTU 1500 → VXLAN_MTU 提醒（warn，仍可达）', () => {
  const t = f.vxlanTopo(); f.prt(t, 'leaf1', 'GE0/0/24').mtu = 1500;
  const r = vx(t); assert.strictEqual(r.reachable, true); assert.strictEqual(r.findings.find((x) => x.code === 'VXLAN_MTU').vxlan.minMtu, 1500);
});
s.edge('VXLAN：两端 VLAN 不同但映射同一 VNI 也能通', () => {
  const t = f.vxlanTopo(); const l2 = f.dev(t, 'leaf2'); l2.vlans.push(20); l2.vxlan.vnis[0].vlan = 20; f.prt(t, 'leaf2', 'GE0/0/1').vlan = 20;
  assert.strictEqual(vx(t).reachable, true);
});
s.edge('堆叠：路径不经过堆叠就不报；stackView 能单独看', () => {
  const t = cut(f.stackTopo()); t.devices.push(Object.assign(JSON.parse(JSON.stringify(f.dev(t, 'pc1'))), { id: 'pc9', hostname: 'PC9' }));
  assert.strictEqual(T.stackView(t).stacks[0].split, true);
  assert.deepStrictEqual(T.stackView(f.office()).stacks, []);
});
s.edge('堆叠：两端 MAD 方式不一致按没有 MAD 处理（双主）', () => {
  const t = cut(f.stackTopo()); f.dev(t, 's1').stack.mad = { mode: 'direct' };
  assert.strictEqual(T.stackView(t).stacks[0].dualMaster, true);
});

/* ---------- 异常 ---------- */
s.error('isis / vxlan / stack 字段垃圾：不崩溃', () => {
  const t = f.isisTopo(); f.dev(t, 'r2').isis = { net: 5 }; f.prt(t, 'r1', 'GE0/0/1').isis = 'x';
  assert.strictEqual(T.diagnose(f.isisBreak(t), { src: 'pa', dst: 'pb' }).ok, true); assert.strictEqual(T.isisView(t).ok, true);
  const v = f.vxlanTopo(); f.dev(v, 'leaf1').vxlan = { vnis: [null, { vni: 'x' }] }; f.dev(v, 'leaf2').vxlan = 'q';
  assert.strictEqual(vx(v).ok, true);
  const k = f.stackTopo(); f.dev(k, 's1').stack = { domain: 'STK1', mad: 'bad' }; f.dev(k, 's2').stack = 7;
  assert.strictEqual(st(k).ok, true); assert.strictEqual(T.stackView(k).ok, true);
});
s.error('isisView / stackView 空拓扑', () => {
  assert.deepStrictEqual(T.isisView({ devices: [], cables: [] }).adjacencies, []); assert.deepStrictEqual(T.stackView({ devices: [], cables: [] }).stacks, []);
});
s.error('随机打乱 300 次不抛异常', () => {
  let seed = 171; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 300; k++) {
    const kind = k % 3, t = [f.isisTopo, f.vxlanTopo, f.stackTopo][kind]();
    t.devices.forEach((d) => {
      if (d.isis && rnd() < 0.3) { d.isis.level = ['level-1', 'level-2', 'level-1-2'][Math.floor(rnd() * 3)]; if (rnd() < 0.3) d.isis.net = '49.000' + Math.floor(rnd() * 3) + '.0000.0000.0001.00'; }
      if (d.vxlan && rnd() < 0.3) { d.vxlan.vnis[0].vni = rnd() < 0.5 ? 5010 : 5020; if (rnd() < 0.3) d.vxlan.vnis[0].peers = []; }
      if (d.stack && rnd() < 0.3) { d.stack.mad = { mode: ['none', 'direct', 'bfd'][Math.floor(rnd() * 3)] }; if (rnd() < 0.2) d.stack.memberId = 1; }
      d.ports.forEach((p) => { if (rnd() < 0.05) p.mtu = rnd() < 0.5 ? 1500 : 9000; });
    });
    t.cables.forEach((c) => { if (rnd() < 0.15) c.fault = true; });
    if (kind === 0 && rnd() < 0.5) f.isisBreak(t);
    const r = T.diagnose(t, kind === 2 ? { src: 'pc1', dst: 'pc2' } : { src: 'pa', dst: 'pb' });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
