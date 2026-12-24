/* 第二批 · NAT（排错 / 转发推演 / 动画） */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const F = require('../diag/forward');
const C = require('../diag/common');
const s = suite('nat 地址转换');
const { assert } = s;
const first = (r) => r.findings[0];

/* ---------- 正常 ---------- */
s.normal('Easy IP：PC 访问公网可达，源地址转换前后正确', () => {
  const r = T.diagnose(f.natTopo(), { src: 'pc', dst: '8.8.8.8' });
  assert.strictEqual(r.reachable, true);
  assert.strictEqual(r.nat.length, 1);
  assert.deepStrictEqual([r.nat[0].type, r.nat[0].before.src, r.nat[0].after.src, r.nat[0].hostname], ['snat', '192.168.1.10', '202.100.1.1', 'R1']);
});
s.normal('回程：目的为转换后地址，到 R1 还原成内网地址再送达', () => {
  const r = T.diagnose(f.natTopo(), { src: 'pc', dst: '8.8.8.8' });
  assert.deepStrictEqual(r.back.nat.map((n) => [n.type, n.before.dst, n.after.dst]), [['un-snat', '202.100.1.1', '192.168.1.10']]);
  assert.ok(r.back.events.some((e) => e.type === 'deliver' && e.at.hostname === 'PC'));
});
s.normal('地址池（address-group）：源地址换成池里第一个地址，回程经代答送回', () => {
  const t = f.natTopo(); f.prt(t, 'r1', 'GE0/0/1').nat.addrGroup = 1;
  const r = T.diagnose(t, { src: 'pc', dst: '8.8.8.8' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.nat[0].after.src, '202.100.1.6'); assert.strictEqual(r.nat[0].pool, 1);
});
s.normal('NAT Server：公网访问 202.100.1.5 被转到内网 192.168.1.100', () => {
  const r = T.diagnose(f.natTopo(), { src: 'inet', dst: '202.100.1.5' });
  assert.strictEqual(r.reachable, true);
  assert.deepStrictEqual([r.nat[0].type, r.nat[0].before.dst, r.nat[0].after.dst], ['dnat', '202.100.1.5', '192.168.1.100']);
  assert.strictEqual(r.forward.finalDst, '192.168.1.100');
  assert.strictEqual(r.back.nat[0].type, 'un-dnat'); assert.strictEqual(r.back.nat[0].after.src, '202.100.1.5');
});
s.normal('出口没配 nat outbound：NAT_DENY / NO_NAT_CONFIG，定位到 R1 出接口', () => {
  const t = f.natTopo(); f.prt(t, 'r1', 'GE0/0/1').nat = null;
  const x = first(T.diagnose(t, { src: 'pc', dst: '8.8.8.8' }));
  assert.strictEqual(x.code, 'NAT_DENY'); assert.strictEqual(x.nat.reason, 'NO_NAT_CONFIG');
  assert.strictEqual(x.at.hostname, 'R1'); assert.strictEqual(x.at.portName, 'GE0/0/1'); assert.strictEqual(x.nat.before.src, '192.168.1.10');
});
s.normal('源地址不在 NAT ACL 里：NAT_DENY / ACL_MISS，带 ACL 编号', () => {
  const t = f.natTopo(); f.dev(t, 'r1').acl[0].rules[0].src = '192.168.9.0';
  const x = first(T.diagnose(t, { src: 'pc', dst: '8.8.8.8' }));
  assert.strictEqual(x.nat.reason, 'ACL_MISS'); assert.strictEqual(x.nat.aclId, 2000); assert.match(x.fix, /nat outbound/);
});
s.normal('动画：输出 nat 事件（转换前/后），并正常到达', () => {
  const a = A.build(f.natTopo(), { type: 'unicast', src: 'pc', dst: '8.8.8.8' });
  const n = a.frames.flatMap((x) => x.events).filter((e) => e.type === 'nat');
  assert.strictEqual(n.length, 1); assert.strictEqual(n[0].kind, 'snat'); assert.strictEqual(n[0].after.src, '202.100.1.1'); assert.strictEqual(n[0].at.hostname, 'R1');
  assert.strictEqual(a.summary.result, 'delivered'); assert.strictEqual(a.summary.nat.length, 1);
});
s.normal('动画：NAT 失败时在 R1 drop，code=NAT_DENY', () => {
  const t = f.natTopo(); f.prt(t, 'r1', 'GE0/0/1').nat = null;
  const a = A.build(t, { type: 'unicast', src: 'pc', dst: '8.8.8.8' });
  assert.strictEqual(a.summary.dropCode, 'NAT_DENY'); assert.strictEqual(a.summary.dropAt.hostname, 'R1');
});

/* ---------- 边界 ---------- */
s.edge('私网 → 私网不做 NAT', () => {
  const r = T.diagnose(f.natTopo(), { src: 'pc', dst: '192.168.1.100' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.nat.length, 0);
});
s.edge('公网源地址不做 NAT（R2 访问 Inet）', () => {
  const r = T.diagnose(f.natTopo(), { src: 'r2', dst: '8.8.8.8' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.nat.length, 0);
});
s.edge('出口本身是私网地址且没配 NAT：不拦（与引擎一致）', () => {
  const t = f.natTopo(); const p = f.prt(t, 'r1', 'GE0/0/1'); p.nat = null;
  const idx = C.indexTopology(t); const r1 = f.dev(t, 'r1');
  p.ip = '10.0.0.1';
  const eg = C.l3Interfaces(idx, r1).find((i) => i.name === 'GE0/0/1');
  assert.deepStrictEqual(F.natEgress(r1, eg, '192.168.1.10', '8.8.8.8'), {});
});
s.edge('NAT ACL 只有 deny 规则：视为未匹配（按「有 permit 命中」判定，与引擎一致）', () => {
  const t = f.natTopo(); f.dev(t, 'r1').acl[0].rules[0].action = 'deny';
  assert.strictEqual(first(T.diagnose(t, { src: 'pc', dst: '8.8.8.8' })).nat.reason, 'ACL_MISS');
});
s.edge('出口接口没有地址且地址池为空：NO_PUBLIC_ADDR', () => {
  const t = f.natTopo(); const r1 = f.dev(t, 'r1');
  const eg = { kind: 'port', name: 'GE0/0/1', port: Object.assign({}, f.prt(t, 'r1', 'GE0/0/1'), { ip: null, nat: { aclId: 2000, addrGroup: 9 } }) };
  assert.strictEqual(F.natEgress(r1, eg, '192.168.1.10', '8.8.8.8').blocked.reason, 'NO_PUBLIC_ADDR');
});
s.edge('NAT Server：设备自己发起时不转换', () => {
  const t = f.natTopo(); const idx = C.indexTopology(t);
  const tr = F.trace(idx, f.dev(t, 'r1'), '202.100.1.5', { srcIp: '202.100.1.1' });
  assert.ok(!tr.nat.some((n) => n.type === 'dnat'));
});
s.edge('NAT 后再遇到入向 ACL：按转换后的源地址匹配', () => {
  const t = f.natTopo(); const r2 = f.dev(t, 'r2');
  r2.acl.push({ id: 3000, rules: [{ ruleId: 5, action: 'deny', src: '192.168.1.0', srcWildcard: '0.0.0.255' }, { ruleId: 10, action: 'permit' }] });
  r2.aclBindings.push({ portId: f.prt(t, 'r2', 'GE0/0/0').id, direction: 'inbound', aclId: 3000 });
  assert.strictEqual(T.diagnose(t, { src: 'pc', dst: '8.8.8.8', return: false }).reachable, true);
});
s.edge('NAT + 防火墙：安全策略用转换前地址匹配（策略在 NAT 之前）', () => {
  const t = f.natTopo(); const r1 = f.dev(t, 'r1');
  r1.type = 'firewall';
  r1.zones = { trust: ['GE0/0/0'], untrust: ['GE0/0/1'] };
  r1.securityPolicies = [{ name: 'lan-out', srcZone: 'trust', dstZone: 'untrust', action: 'permit', service: 'any', srcAddr: { ip: '192.168.1.0', prefix: 24 } }];
  const r = T.diagnose(t, { src: 'pc', dst: '8.8.8.8' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.nat[0].type, 'snat');
});

s.edge('回程不做「私网源须 NAT」判定（与引擎 ping 只查去程一致，假设 A8）', () => {
  const t = f.natTopo(); f.prt(t, 'r1', 'GE0/0/1').nat = null;
  f.dev(t, 'r2').routes = [{ dest: '192.168.1.0', mask: 24, nextHop: '202.100.1.1' }];
  const r = T.diagnose(t, { src: 'inet', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, true, r.summary);
  // 同样的方向作为去程则要拦
  assert.strictEqual(T.diagnose(t, { src: 'pc', dst: '8.8.8.8' }).findings[0].code, 'NAT_DENY');
});

/* ---------- 异常 ---------- */
s.error('port.nat 为字符串 / natAddrGroups 为 null：不崩溃', () => {
  const t = f.natTopo(); f.prt(t, 'r1', 'GE0/0/1').nat = 'garbage'; f.dev(t, 'r1').natAddrGroups = null;
  const r = T.diagnose(t, { src: 'pc', dst: '8.8.8.8' });
  assert.strictEqual(r.ok, true); assert.strictEqual(first(r).nat.reason, 'NO_NAT_CONFIG');
});
s.error('natServers 非数组 / 条目缺字段 / insideIp 非法：不崩溃，不转换', () => {
  const t = f.natTopo(); const p = f.prt(t, 'r1', 'GE0/0/1');
  p.natServers = 'x';
  assert.strictEqual(T.diagnose(t, { src: 'inet', dst: '202.100.1.5' }).ok, true);
  p.natServers = [null, {}, { globalIp: '202.100.1.5', insideIp: 'bad' }];
  const r = T.diagnose(t, { src: 'inet', dst: '202.100.1.5' });
  assert.strictEqual(r.ok, true); assert.ok(!r.nat.some((n) => n.type === 'dnat'));
});
s.error('地址池条目残缺（sections 非数组 / start 非法）：回落到 Easy IP', () => {
  const t = f.natTopo(); f.prt(t, 'r1', 'GE0/0/1').nat.addrGroup = 1;
  f.dev(t, 'r1').natAddrGroups = [{ id: 1, sections: 'x' }];
  assert.strictEqual(T.diagnose(t, { src: 'pc', dst: '8.8.8.8' }).nat[0].after.src, '202.100.1.1');
  f.dev(t, 'r1').natAddrGroups = [{ id: 1, sections: [{ start: '300.1.1.1' }] }];
  assert.strictEqual(T.diagnose(t, { src: 'pc', dst: '8.8.8.8' }).nat[0].after.src, '202.100.1.1');
});
s.error('随机打乱 NAT 配置 200 次不抛异常', () => {
  let seed = 9; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const junk = [null, 'x', {}, { aclId: 2000 }, { aclId: 'zz' }, { aclId: 2000, addrGroup: 1 }, { aclId: 2000, addrGroup: 'q' }, 5];
  for (let k = 0; k < 200; k++) {
    const t = f.natTopo(); const p = f.prt(t, 'r1', 'GE0/0/1');
    p.nat = junk[Math.floor(rnd() * junk.length)];
    if (rnd() < 0.3) p.natServers = [junk[Math.floor(rnd() * junk.length)]];
    if (rnd() < 0.2) f.dev(t, 'r2').routes = [{ dest: '0.0.0.0', mask: 0, nextHop: '202.100.1.1' }];
    if (rnd() < 0.15) p.shutdown = true;
    const r = T.diagnose(t, { src: ['pc', 'inet', 'webin'][k % 3], dst: ['8.8.8.8', '202.100.1.5', '8.8.8.8'][k % 3] });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
    assert.strictEqual(A.build(t, { type: 'unicast', src: 'pc', dst: '8.8.8.8' }).ok, true);
  }
});

if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
