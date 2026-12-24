/* 第二批 · 防火墙安全策略 FW_POLICY_DENY（排错 + 动画） */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const F = require('../diag/forward');
const C = require('../diag/common');
const s = suite('fw 防火墙安全策略');
const { assert } = s;
const first = (r) => r.findings[0];

/* ---------- 正常 ---------- */
s.normal('trust→untrust 有 permit 策略：去程放行，回程按会话放行', () => {
  const r = T.diagnose(f.fwTopo(), { src: 'pca', dst: '10.1.1.10' });
  assert.strictEqual(r.reachable, true);
  assert.ok(r.forward.events.some((e) => e.type === 'fw' && !e.session));
  assert.ok(r.back.events.some((e) => e.type === 'fw' && e.session), '回程应命中会话');
});
s.normal('trust→dmz 只放 http：http 通', () => {
  assert.strictEqual(T.diagnose(f.fwTopo(), { src: 'pca', dst: 'Web', service: 'http' }).reachable, true);
});
s.normal('trust→dmz 的 ping 没有匹配策略：DEFAULT_DENY，带区域信息与出接口定位', () => {
  const x = first(T.diagnose(f.fwTopo(), { src: 'pca', dst: '172.16.0.10' }));
  assert.strictEqual(x.code, 'FW_POLICY_DENY'); assert.strictEqual(x.title, '防火墙安全策略拒绝');
  assert.deepStrictEqual([x.fw.reason, x.fw.srcZone, x.fw.dstZone, x.fw.policy], ['DEFAULT_DENY', 'trust', 'dmz', null]);
  assert.strictEqual(x.at.hostname, 'FW'); assert.strictEqual(x.at.portName, 'GE1/0/3');
});
s.normal('显式 deny 策略：POLICY_DENY 并给出策略名', () => {
  const t = f.fwTopo();
  f.dev(t, 'fw').securityPolicies.unshift({ name: 'block-b', srcZone: 'trust', dstZone: 'untrust', action: 'deny', service: 'any', srcAddr: 'any', dstAddr: { ip: '10.1.1.10', prefix: 32 } });
  const x = first(T.diagnose(t, { src: 'pca', dst: '10.1.1.10' }));
  assert.strictEqual(x.fw.reason, 'POLICY_DENY'); assert.strictEqual(x.fw.policy, 'block-b'); assert.match(x.fix, /block-b/);
});
s.normal('untrust→trust 主动访问被缺省 deny', () => {
  const x = first(T.diagnose(f.fwTopo(), { src: 'srvb', dst: 'PCA' }));
  assert.strictEqual(x.code, 'FW_POLICY_DENY'); assert.strictEqual(x.fw.srcZone, 'untrust'); assert.strictEqual(x.direction, 'forward');
});
s.normal('出接口没加入安全区域：NO_ZONE_OUT', () => {
  const t = f.fwTopo(); f.dev(t, 'fw').zones.untrust = [];
  const x = first(T.diagnose(t, { src: 'pca', dst: '10.1.1.10' }));
  assert.strictEqual(x.fw.reason, 'NO_ZONE_OUT'); assert.strictEqual(x.at.portName, 'GE1/0/2');
});
s.normal('入接口没加入安全区域：NO_ZONE_IN，定位到入接口', () => {
  const t = f.fwTopo(); f.dev(t, 'fw').zones.trust = [];
  const x = first(T.diagnose(t, { src: 'pca', dst: '10.1.1.10' }));
  assert.strictEqual(x.fw.reason, 'NO_ZONE_IN'); assert.strictEqual(x.at.portName, 'GE1/0/1');
});
s.normal('动画：被防火墙拒绝时在 FW 处 drop，code=FW_POLICY_DENY', () => {
  const a = A.build(f.fwTopo(), { type: 'unicast', src: 'pca', dst: '172.16.0.10' });
  assert.strictEqual(a.summary.result, 'dropped'); assert.strictEqual(a.summary.dropCode, 'FW_POLICY_DENY'); assert.strictEqual(a.summary.dropAt.hostname, 'FW');
});
s.normal('动画：放行时正常到达', () => {
  assert.strictEqual(A.build(f.fwTopo(), { type: 'unicast', src: 'pca', dst: '10.1.1.10' }).summary.result, 'delivered');
});

/* ---------- 边界 ---------- */
s.edge('fwStateful:false（无状态）时回程被拒，标为回程', () => {
  const r = T.diagnose(f.fwTopo(), { src: 'pca', dst: '10.1.1.10' }, { fwStateful: false });
  assert.strictEqual(first(r).code, 'FW_POLICY_DENY'); assert.strictEqual(first(r).direction, 'return');
});
s.edge('策略自上而下：deny 在 permit 前面就先命中 deny', () => {
  const t = f.fwTopo();
  f.dev(t, 'fw').securityPolicies.unshift({ name: 'deny-all-out', srcZone: 'trust', dstZone: 'untrust', action: 'deny', service: 'any' });
  assert.strictEqual(first(T.diagnose(t, { src: 'pca', dst: '10.1.1.10' })).fw.policy, 'deny-all-out');
});
s.edge('permit 在 deny 前面：放行', () => {
  const t = f.fwTopo();
  f.dev(t, 'fw').securityPolicies.push({ name: 'deny-all', srcZone: 'any', dstZone: 'any', action: 'deny', service: 'any' });
  assert.strictEqual(T.diagnose(t, { src: 'pca', dst: '10.1.1.10' }).reachable, true);
});
s.edge('源区域 any 的策略也能匹配', () => {
  const t = f.fwTopo();
  f.dev(t, 'fw').securityPolicies.push({ name: 'any-dmz-icmp', srcZone: 'any', dstZone: 'dmz', action: 'permit', service: 'icmp' });
  assert.strictEqual(T.diagnose(t, { src: 'pca', dst: '172.16.0.10' }).reachable, true);
});
s.edge('源地址前缀不匹配时跳过该策略', () => {
  const t = f.fwTopo(); f.dev(t, 'fw').securityPolicies[1].srcAddr = { ip: '192.168.20.0', prefix: 24 };
  assert.strictEqual(first(T.diagnose(t, { src: 'pca', dst: 'Web', service: 'http' })).fw.reason, 'DEFAULT_DENY');
});
s.edge('访问防火墙自身接口（local 区）不需要策略', () => {
  assert.strictEqual(T.diagnose(f.fwTopo(), { src: 'pca', dst: '192.168.10.1' }).reachable, true);
});
s.edge('非防火墙设备的 zones / securityPolicies 不生效', () => {
  const t = f.office(); f.dev(t, 'r1').zones = { trust: [] }; f.dev(t, 'r1').securityPolicies = [{ name: 'x', action: 'deny' }];
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.edge('fwCheck 单元：没有入接口（防火墙自己发起）按 local 放行', () => {
  const t = f.fwTopo(); const idx = C.indexTopology(t); const fw = f.dev(t, 'fw');
  const eg = C.l3Interfaces(idx, fw).find((i) => i.name === 'GE1/0/2');
  assert.strictEqual(F.fwCheck(fw, null, eg, { srcIp: '10.1.1.1', dstIp: '10.1.1.10', service: 'icmp' }), null);
});

/* ---------- 异常 ---------- */
s.error('zones 为 null：按「接口不在区域」处理，不崩溃', () => {
  const t = f.fwTopo(); f.dev(t, 'fw').zones = null;
  const r = T.diagnose(t, { src: 'pca', dst: '10.1.1.10' });
  assert.strictEqual(r.ok, true); assert.strictEqual(first(r).code, 'FW_POLICY_DENY');
});
s.error('securityPolicies 非数组 / 含 null / 区域成员非数组：不崩溃，按缺省 deny', () => {
  const t = f.fwTopo(); const fw = f.dev(t, 'fw');
  fw.securityPolicies = 'oops';
  assert.strictEqual(first(T.diagnose(t, { src: 'pca', dst: '10.1.1.10' })).fw.reason, 'DEFAULT_DENY');
  fw.securityPolicies = [null, { name: 'bad', srcAddr: { ip: 'x' }, dstAddr: { ip: '1.1.1.1', prefix: 'zz' } }];
  fw.zones.dmz = 'GE1/0/3';
  assert.strictEqual(T.diagnose(t, { src: 'pca', dst: '10.1.1.10' }).ok, true);
  assert.strictEqual(T.diagnose(t, { src: 'pca', dst: '172.16.0.10' }).ok, true);
});
s.error('随机打乱防火墙配置 200 次不抛异常', () => {
  let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const zs = ['trust', 'untrust', 'dmz', 'any', 'local', null, 42];
  for (let k = 0; k < 200; k++) {
    const t = f.fwTopo(); const fw = f.dev(t, 'fw');
    fw.securityPolicies.forEach((p) => { if (rnd() < 0.3) p.srcZone = zs[Math.floor(rnd() * zs.length)]; if (rnd() < 0.3) p.action = rnd() < 0.5 ? 'deny' : 'permit'; if (rnd() < 0.2) p.service = ['any', 'icmp', 'http', null][Math.floor(rnd() * 4)]; });
    Object.keys(fw.zones).forEach((z) => { if (rnd() < 0.2) fw.zones[z] = []; });
    if (rnd() < 0.2) fw.ports[Math.floor(rnd() * 3)].shutdown = true;
    const r = T.diagnose(t, { src: ['pca', 'srvb', 'web'][k % 3], dst: ['10.1.1.10', '172.16.0.10', '192.168.10.10'][k % 3], service: k % 2 ? 'http' : 'icmp' });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
    assert.strictEqual(A.build(t, { type: 'unicast', src: 'pca', dst: '172.16.0.10' }).ok, true);
  }
});

if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
