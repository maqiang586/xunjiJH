const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const s = suite('troubleshoot 排错模式');
const { assert } = s;
const first = (r) => r.findings[0];

/* ---------- 正常 ---------- */
s.normal('PC1 → Server 跨三层可达，去程 3 跳', () => {
  const r = T.diagnose(f.office(), { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.reachable, true); assert.strictEqual(r.findings.length, 0);
  assert.ok(r.back && !r.back.drop, '回程也应通');
  assert.strictEqual(r.forward.events.filter((e) => e.type === 'l3').length, 3);
});
s.normal('PC1 → PC2 经核心交换机 Vlanif 互通', () => {
  const r = T.diagnose(f.office(), { src: 'PC1', dst: 'PC2' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.dstIp, '10.0.20.20');
});
s.normal('PC1 → PC3 同 VLAN 直接二层送达', () => {
  const r = T.diagnose(f.office(), { src: 'pc1', dst: '10.0.10.11' });
  assert.strictEqual(r.reachable, true);
  assert.strictEqual(r.forward.events.filter((e) => e.type === 'l3').length, 1);
  assert.ok(r.forward.events.every((e) => e.type !== 'l2' || e.vlan === 10));
});
s.normal('PC1 ping 自己的网关 Vlanif10', () => {
  assert.strictEqual(T.diagnose(f.office(), { src: 'pc1', dst: '10.0.10.1' }).reachable, true);
});
s.normal('diagnoseAll 全部主机两两互通', () => {
  const r = T.diagnoseAll(f.office());
  assert.strictEqual(r.ok, true); assert.strictEqual(r.rows.length, 12); assert.strictEqual(r.failed, 0);
});

/* ---------- 故障：接口 down ---------- */
s.normal('接口 down：SW1 上联口 shutdown', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/24').shutdown = true;
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'IF_DOWN'); assert.strictEqual(x.at.hostname, 'SW1'); assert.strictEqual(x.at.portName, 'GE0/0/24');
});
s.normal('接口 down：路由器出接口 shutdown，报在 R1', () => {
  const t = f.office(); f.prt(t, 'r1', 'GE0/0/1').shutdown = true;
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'IF_DOWN'); assert.strictEqual(x.at.hostname, 'R1');
});
s.normal('接口 down：PC 网线没接', () => {
  const t = f.office(); const c = t.cables.find((c) => c.aDeviceId === 'pc1'); t.cables = t.cables.filter((x) => x !== c);
  f.prt(t, 'pc1', 'Eth0/0/1').cableId = null; f.prt(t, 'sw1', 'GE0/0/1').cableId = null;
  const x = first(T.diagnose(t, { src: 'pc1', dst: '10.0.10.11' }));
  assert.strictEqual(x.code, 'IF_DOWN'); assert.match(x.message, /没有接线/);
});

/* ---------- 故障：VLAN 不一致 ---------- */
s.normal('VLAN 不一致：PC2 接入口划错 VLAN', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/2').vlan = 30;
  const x = first(T.diagnose(t, { src: 'pc2', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'VLAN_MISMATCH'); assert.strictEqual(x.at.portName, 'GE0/0/2');
});
s.normal('VLAN 不一致：Trunk 没放行 VLAN 20', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/24').allowedVlans = [10, 30];
  const x = first(T.diagnose(t, { src: 'pc2', dst: 'PC1' }));
  assert.strictEqual(x.code, 'VLAN_MISMATCH'); assert.match(x.message, /没有放行 VLAN 20/);
});
s.normal('VLAN 不一致：接入交换机上没创建 VLAN', () => {
  const t = f.office(); f.dev(t, 'sw1').vlans = [1, 20, 30];
  const x = first(T.diagnose(t, { src: 'pc1', dst: 'PC2' }));
  assert.strictEqual(x.code, 'VLAN_MISMATCH'); assert.match(x.message, /没有创建 VLAN 10/);
});

/* ---------- 故障：网关 / 路由缺失 ---------- */
s.normal('网关缺失：PC1 没配网关', () => {
  const t = f.office(); f.prt(t, 'pc1', 'Eth0/0/1').gateway = null;
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'NO_GATEWAY'); assert.strictEqual(x.at.hostname, 'PC1');
});
s.normal('网关错误：网关不在本网段', () => {
  const t = f.office(); f.prt(t, 'pc1', 'Eth0/0/1').gateway = '10.0.20.1';
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' })).code, 'NO_GATEWAY');
});
s.normal('网关不存在：配了同网段但无人持有的地址', () => {
  const t = f.office(); f.prt(t, 'pc1', 'Eth0/0/1').gateway = '10.0.10.254';
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'HOST_UNREACHABLE'); assert.match(x.message, /下一跳 10\.0\.10\.254/);
});
s.normal('路由缺失：核心交换机没有缺省路由', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [];
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'NO_ROUTE'); assert.strictEqual(x.at.hostname, 'SW2'); assert.strictEqual(x.direction, 'forward');
});
s.normal('路由缺失（回程）：R1 没有回 10.0.0.0/16 的路由', () => {
  const t = f.office(); f.dev(t, 'r1').routes = [];
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, false); assert.strictEqual(first(r).code, 'NO_ROUTE'); assert.strictEqual(first(r).direction, 'return');
});

/* ---------- 故障：ACL ---------- */
function denyAcl(t) {
  const r1 = f.dev(t, 'r1');
  // 第二批：包的 ACL 缺省改为 deny（与引擎一致），按真机写法在末尾补 permit，断言不变
  r1.acl.push({ id: 3000, rules: [{ ruleId: 5, action: 'deny', proto: 'ip', src: '10.0.10.0', srcWildcard: '0.0.0.255', dst: '192.168.1.10', dstWildcard: '0' }, { ruleId: 100, action: 'permit' }] });
  r1.aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 3000 });
  return t;
}
s.normal('ACL 拦截：R1 入方向 deny VLAN10 网段', () => {
  const x = first(T.diagnose(denyAcl(f.office()), { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'ACL_DENY'); assert.strictEqual(x.acl.aclId, 3000); assert.strictEqual(x.acl.ruleId, 5); assert.strictEqual(x.at.hostname, 'R1');
});
s.normal('ACL 不误伤：同一条 ACL 下 PC2 仍可达', () => {
  assert.strictEqual(T.diagnose(denyAcl(f.office()), { src: 'pc2', dst: '192.168.1.10' }).reachable, true);
});
s.normal('ACL 出方向 + 按业务：只拦 http，不拦 ping', () => {
  const t = f.office(); const r1 = f.dev(t, 'r1');
  r1.acl.push({ id: 3001, rules: [{ ruleId: 5, action: 'deny', proto: 'tcp', dst: '192.168.1.10', dstWildcard: '0', dport: { op: 'eq', a: 80 } }, { ruleId: 100, action: 'permit' }] });
  r1.aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/1').id, direction: 'outbound', aclId: 3001 });
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10', service: 'http' }));
  assert.strictEqual(x.code, 'ACL_DENY'); assert.strictEqual(x.acl.direction, 'outbound');
});
s.normal('ACL 绑在 Vlanif 上也生效', () => {
  const t = f.office(); const sw2 = f.dev(t, 'sw2');
  sw2.acl.push({ id: 3002, rules: [{ ruleId: 5, action: 'deny', src: '10.0.20.0', srcWildcard: '0.0.0.255' }] });
  sw2.aclBindings.push({ vlanifId: 20, direction: 'inbound', aclId: 3002 });
  const x = first(T.diagnose(t, { src: 'pc2', dst: 'PC1' }));
  assert.strictEqual(x.code, 'ACL_DENY'); assert.strictEqual(x.acl.iface, 'Vlanif20');
});

/* ---------- 边界 ---------- */
s.edge('源 = 目的（ping 自己）', () => {
  const r = T.diagnose(f.office(), { src: 'pc1', dst: '10.0.10.10' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.back, null);
});
s.edge('ACL 先 permit 后 deny：按规则号顺序命中 permit', () => {
  const t = f.office(); const r1 = f.dev(t, 'r1');
  r1.acl.push({ id: 3003, rules: [
    { ruleId: 10, action: 'deny', src: '10.0.0.0', srcWildcard: '0.0.255.255' },
    { ruleId: 5, action: 'permit', src: '10.0.10.10', srcWildcard: '0' }] });
  r1.aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 3003 });
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
  assert.strictEqual(first(T.diagnose(t, { src: 'pc3', dst: '192.168.1.10' })).code, 'ACL_DENY');
});
s.edge('ACL 绑了不存在的编号：按放行', () => {
  const t = f.office(); f.dev(t, 'r1').aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 3999 });
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.edge('最长匹配：更具体的静态路由指向黑洞下一跳时报 NO_ROUTE/不可达而不是走缺省', () => {
  const t = f.office(); f.dev(t, 'sw2').routes.push({ dest: '192.168.1.0', mask: 24, nextHop: '10.0.30.99' });
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, false); assert.strictEqual(first(r).code, 'HOST_UNREACHABLE');
});
s.edge('路由环路：两台设备互指缺省路由 → TTL_EXPIRED', () => {
  const t = f.office(); f.dev(t, 'r1').routes = [{ dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.1' }];
  const r = T.diagnose(t, { src: 'pc1', dst: '172.16.0.1' });
  assert.strictEqual(first(r).code, 'TTL_EXPIRED');
});
s.edge('目的 IP 全网不存在', () => {
  const x = first(T.diagnose(f.office(), { src: 'pc1', dst: '10.0.10.200' }));
  assert.strictEqual(x.code, 'HOST_UNREACHABLE'); assert.match(x.message, /没有设备持有/);
});
s.edge('掩码写成点分十进制也能识别', () => {
  const t = f.office(); f.prt(t, 'pc1', 'Eth0/0/1').mask = '255.255.255.0';
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'Server' }).reachable, true);
});
s.edge('源设备没有 IP', () => {
  const t = f.office(); f.prt(t, 'pc1', 'Eth0/0/1').ip = null;
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.reachable, false);
});
s.edge('return:false 只查去程', () => {
  const t = f.office(); f.dev(t, 'r1').routes = [];
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10', return: false }).reachable, true);
});

/* ---------- 异常输入：不崩溃，返回 ok:false ---------- */
const BAD = [undefined, null, 42, 'x', [], {}, { devices: 'x' }, { devices: [null] }, { devices: [{ id: 'a' }] },
  { devices: [{ id: 'a', ports: [] }, { id: 'a', ports: [] }] }, { devices: [], cables: 'x' }];
BAD.forEach((topo, i) => s.error(`非法拓扑 #${i} 返回 BAD_INPUT 不抛异常`, () => {
  const r = T.diagnose(topo, { src: 'a', dst: '1.1.1.1' });
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'BAD_INPUT');
}));
s.error('query 缺失 / 源不存在 / 目的不存在', () => {
  const t = f.office();
  assert.strictEqual(T.diagnose(t).ok, false);
  assert.strictEqual(T.diagnose(t, { src: 'nope', dst: '1.1.1.1' }).error.code, 'BAD_INPUT');
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'nope' }).error.code, 'BAD_INPUT');
});
s.error('连线指向不存在的端口：忽略并给 warning', () => {
  const t = f.office(); t.cables.push({ id: 'bad', aDeviceId: 'pc1', aPortId: 'zzz', bDeviceId: 'ghost', bPortId: 'q' });
  const r = T.diagnose(t, { src: 'pc1', dst: '10.0.10.11' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.warnings.length, 1);
});
s.error('脏字段（非法 IP、奇怪掩码、ACL 规则缺字段）不崩溃', () => {
  const t = f.office();
  f.prt(t, 'r1', 'GE0/0/2').ip = '999.1.1.1'; f.prt(t, 'r1', 'GE0/0/2').mask = 'abc';
  f.dev(t, 'sw2').routes.push({ dest: null }, { dest: '1.1.1.0', mask: 99, nextHop: 'x' });
  f.dev(t, 'r1').acl.push({ id: 1, rules: [{}, { action: 'deny', src: '1.1.1.1', srcWildcard: '0.255.0.255' }] });
  f.dev(t, 'r1').aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, aclId: 1 });
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.ok, true);
});
s.error('随机打乱 200 次（随机 shutdown / VLAN / 路由清空）都不抛异常', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 200; k++) {
    const t = f.office();
    t.devices.forEach((d) => d.ports.forEach((p) => { if (rnd() < 0.15) p.shutdown = true; if (rnd() < 0.1) p.vlan = Math.floor(rnd() * 40); if (rnd() < 0.05) p.mode = 'trunk'; }));
    if (rnd() < 0.3) f.dev(t, 'sw2').routes = [];
    const hosts = ['pc1', 'pc2', 'pc3', 'srv'];
    const r = T.diagnose(t, { src: hosts[k % 4], dst: ['10.0.10.10', '10.0.20.20', '192.168.1.10', '10.0.30.2'][k % 4] });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});

if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
