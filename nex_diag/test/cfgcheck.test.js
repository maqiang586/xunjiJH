const { suite } = require('./harness');
const f = require('./fixtures');
const K = require('../diag/cfgcheck');
const s = suite('cfgcheck 配置体检');
const { assert } = s;
const codes = (r) => r.issues.map((i) => i.code);
const of = (r, code) => r.issues.filter((i) => i.code === code);

/* ---------- 正常 ---------- */
s.normal('加固后的拓扑：0 问题、满分 100', () => {
  const r = K.check(f.hardened());
  assert.strictEqual(r.ok, true); assert.strictEqual(r.issues.length, 0, JSON.stringify(r.issues)); assert.strictEqual(r.score, 100);
});
s.normal('弱口令：常见密码 admin@123', () => {
  const t = f.hardened(); f.dev(t, 'sw1').aaa.users.push({ name: 'admin', password: 'admin@123' });
  const x = of(K.check(t), 'WEAK_PASSWORD');
  assert.strictEqual(x.length, 1); assert.strictEqual(x[0].hostname, 'SW1'); assert.match(x[0].message, /常见弱口令/); assert.strictEqual(x[0].category, '弱口令');
});
s.normal('弱口令：太短 / 单一字符类 / 与用户名相同 / VTY 密码', () => {
  const t = f.hardened();
  f.dev(t, 'r1').aaa.users.push({ name: 'u1', password: 'Ab1!' }, { name: 'u2', password: 'abcdefghij' }, { name: 'bob12345', password: 'Bob12345' });
  f.dev(t, 'sw2').vty.password = '1234';
  const x = of(K.check(t), 'WEAK_PASSWORD');
  assert.strictEqual(x.length, 4);
  assert.ok(x.some((i) => /长度只有 4 位/.test(i.message)));
  assert.ok(x.some((i) => /只有一种字符/.test(i.message)));
  assert.ok(x.some((i) => /与用户名相同/.test(i.message)));
  assert.ok(x.some((i) => i.target === 'user-interface vty'));
});
s.normal('弱口令：开了 Telnet 但 VTY 不认证', () => {
  const t = f.hardened(); const d = f.dev(t, 'r1'); d.telnetServer = true; d.vty.authMode = 'none';
  assert.match(of(K.check(t), 'WEAK_PASSWORD')[0].message, /不需要认证/);
});
s.normal('接口未描述：在用的口没 description', () => {
  const t = f.hardened(); f.prt(t, 'sw1', 'GE0/0/1').desc = '';
  const x = of(K.check(t), 'IF_NO_DESC');
  assert.strictEqual(x.length, 1); assert.strictEqual(x[0].target, 'GE0/0/1'); assert.strictEqual(x[0].severity, 'warn');
});
s.normal('配置未保存：从没 save / 与运行配置不一致', () => {
  const t = f.hardened(); f.dev(t, 'sw1').savedConfig = null;
  const r = K.check(t, { runningConfig: (d) => (d.id === 'r1' ? 'changed' : 'cfg-' + d.id) });
  const x = of(r, 'CONFIG_UNSAVED');
  assert.deepStrictEqual(x.map((i) => i.hostname).sort(), ['R1', 'SW1']);
});
s.normal('地址冲突：两台主机同 IP（两边都报）', () => {
  const t = f.hardened(); f.prt(t, 'pc3', 'Eth0/0/1').ip = '10.0.10.10';
  const x = of(K.check(t), 'IP_CONFLICT');
  assert.strictEqual(x.length, 2); assert.strictEqual(x[0].severity, 'error'); assert.strictEqual(x[0].conflictWith.length, 1);
});
s.normal('地址冲突：主机占用了网关地址', () => {
  const t = f.hardened(); f.prt(t, 'pc2', 'Eth0/0/1').ip = '10.0.20.1';
  const x = of(K.check(t), 'IP_CONFLICT');
  assert.ok(x.some((i) => i.hostname === 'SW2' && i.target === 'Vlanif20'));
});
s.normal('VLAN 冲突：链路两端 access VLAN 不同', () => {
  const t = f.hardened();
  const sw1 = f.dev(t, 'sw1'), sw2 = f.dev(t, 'sw2');
  sw1.ports.push(f.port('GE0/0/23', { vlan: 10, desc: 'x' })); sw2.ports.push(f.port('GE0/0/23', { vlan: 20, desc: 'x' }));
  f.connect(t, 'sw1', 'GE0/0/23', 'sw2', 'GE0/0/23');
  const x = of(K.check(t), 'VLAN_LINK_MISMATCH');
  assert.strictEqual(x.length, 1); assert.deepStrictEqual(x[0].vlans, [10, 20]); assert.strictEqual(x[0].category, 'VLAN 冲突');
});
s.normal('VLAN 冲突：Trunk 放行列表两端不同', () => {
  const t = f.hardened(); f.prt(t, 'sw2', 'GE0/0/24').allowedVlans = [10, 30, 40]; f.dev(t, 'sw2').vlans.push(40);
  const x = of(K.check(t), 'VLAN_LINK_MISMATCH')[0];
  assert.deepStrictEqual(x.onlyA.concat(x.onlyB).sort(), [20, 40]);
});
s.normal('VLAN 冲突：端口划进未创建的 VLAN、Vlanif 无 VLAN', () => {
  const t = f.hardened(); f.prt(t, 'sw1', 'GE0/0/3').vlan = 99; f.dev(t, 'sw2').vlanifs.push({ vlanId: 77, ip: '10.7.7.1', mask: 24, desc: 'x' });
  const x = of(K.check(t), 'VLAN_UNDEFINED');
  assert.strictEqual(x.length, 2);
});
s.normal('VLAN 冲突：同号不同名（info）', () => {
  const t = f.hardened(); f.dev(t, 'sw1').vlanMeta = { 10: { name: 'Office' } }; f.dev(t, 'sw2').vlanMeta = { 10: { name: 'Sales' } };
  const x = of(K.check(t), 'VLAN_NAME_CONFLICT'); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].severity, 'info');
});
s.normal('五类问题同时存在：分组计数与评分', () => {
  const t = f.hardened();
  f.dev(t, 'sw1').aaa.users.push({ name: 'a', password: '123456' });
  f.prt(t, 'r1', 'GE0/0/0').desc = '';
  f.dev(t, 'sw2').savedConfig = null;
  f.prt(t, 'pc3', 'Eth0/0/1').ip = '10.0.10.10';
  f.prt(t, 'sw1', 'GE0/0/3').vlan = 99;
  const r = K.check(t);
  ['弱口令', '接口未描述', '配置未保存', '地址冲突', 'VLAN 冲突'].forEach((c) => assert.ok(r.byCategory[c] > 0, c));
  assert.strictEqual(r.score, 100 - (15 + 5 + 5 + 15 * 2 + 15));
  assert.strictEqual(r.issues[0].severity, 'error', '按严重度排序');
});

/* ---------- 边界 ---------- */
s.edge('刚好 8 位、两类字符：不算弱口令', () => assert.strictEqual(K.weakReason('abcd1234', { user: 'x' }), null));
s.edge('7 位：算弱口令', () => assert.match(K.weakReason('abc1234', {}), /7 位/));
s.edge('已是密文的口令不判定', () => assert.strictEqual(K.weakReason('%^%#abc%^%#', {}), null));
s.edge('空字符串密码 = 弱口令', () => assert.strictEqual(K.weakReason('', {}), '密码为空'));
s.edge('没接线、没 IP、shutdown 的口不要求描述', () => {
  const t = f.hardened(); f.dev(t, 'sw1').ports.push(f.port('GE0/0/9')); f.prt(t, 'r1', 'GE0/0/2').desc = ''; f.prt(t, 'r1', 'GE0/0/2').shutdown = true;
  assert.strictEqual(of(K.check(t), 'IF_NO_DESC').length, 0);
});
s.edge('主机（PC/Server）不查描述、不查保存', () => {
  const t = f.hardened();
  assert.ok(!K.check(t).issues.some((i) => ['pc1', 'pc2', 'pc3', 'srv'].includes(i.deviceId)));
});
s.edge('网络地址 / 广播地址配在接口上', () => {
  const t = f.hardened(); f.prt(t, 'pc1', 'Eth0/0/1').ip = '10.0.10.0'; f.prt(t, 'pc3', 'Eth0/0/1').ip = '10.0.10.255';
  assert.strictEqual(of(K.check(t), 'IP_RESERVED').length, 2);
});
s.edge('/31、/32 不报网络/广播地址', () => {
  const t = f.hardened(); f.prt(t, 'r1', 'GE0/0/2').ip = '172.16.0.0'; f.prt(t, 'r1', 'GE0/0/2').mask = 31;
  assert.strictEqual(of(K.check(t), 'IP_RESERVED').length, 0);
});
s.edge('同一设备两接口网段重叠', () => {
  const t = f.hardened(); f.prt(t, 'r1', 'GE0/0/2').ip = '192.168.1.200'; f.prt(t, 'r1', 'GE0/0/2').mask = 25;
  assert.strictEqual(of(K.check(t), 'SUBNET_OVERLAP').length, 1);
});
s.edge('Trunk 一端 all 一端有限：不算冲突', () => {
  const t = f.hardened(); f.prt(t, 'sw2', 'GE0/0/24').allowedVlans = 'all';
  assert.strictEqual(of(K.check(t), 'VLAN_LINK_MISMATCH').length, 0);
});
s.edge('only 过滤只看指定问题', () => {
  const t = f.hardened(); f.dev(t, 'sw1').savedConfig = null; f.prt(t, 'sw1', 'GE0/0/1').desc = '';
  assert.deepStrictEqual(codes(K.check(t, { only: ['CONFIG_UNSAVED'] })), ['CONFIG_UNSAVED']);
});
s.edge('评分下限为 0', () => {
  const t = f.hardened(); for (let i = 0; i < 20; i++) f.dev(t, 'r1').aaa.users.push({ name: 'u' + i, password: '1' });
  assert.strictEqual(K.check(t).score, 0);
});
s.edge('空拓扑：0 问题', () => assert.strictEqual(K.check({ devices: [], cables: [] }).issues.length, 0));

/* ---------- 异常 ---------- */
[undefined, null, 'x', 5, { devices: null }, { devices: [{}] }, { devices: [{ id: 1, ports: 'x' }] }].forEach((topo, i) =>
  s.error(`非法拓扑 #${i} 返回 BAD_INPUT`, () => { const r = K.check(topo); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'BAD_INPUT'); }));
s.error('runningConfig 回调抛异常：不崩溃', () => {
  const r = K.check(f.hardened(), { runningConfig: () => { throw new Error('boom'); } });
  assert.strictEqual(r.ok, true);
});
s.error('字段缺失 / 类型奇怪（aaa=null、vty 缺、users 里有 null 密码、vlans 非数组）', () => {
  const t = f.hardened(); const d = f.dev(t, 'sw1');
  d.aaa = null; delete d.vty; d.vlans = 'bad'; f.dev(t, 'r1').aaa.users.push({ name: 'x', password: null });
  f.prt(t, 'sw2', 'GE0/0/1').mask = 'garbage'; f.dev(t, 'sw2').vlanMeta = null;
  assert.strictEqual(K.check(t).ok, true);
});
s.error('随机脏数据 200 次不抛异常', () => {
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const junk = [null, undefined, '', 'x', -1, 999, '1.2.3', {}, [], '255.0.255.0'];
  for (let k = 0; k < 200; k++) {
    const t = f.office();
    t.devices.forEach((d) => d.ports.forEach((p) => {
      if (rnd() < 0.2) p.ip = junk[Math.floor(rnd() * junk.length)];
      if (rnd() < 0.2) p.mask = junk[Math.floor(rnd() * junk.length)];
      if (rnd() < 0.1) p.allowedVlans = junk[Math.floor(rnd() * junk.length)];
      if (rnd() < 0.1) p.mode = 'trunk';
    }));
    const r = K.check(t);
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});

if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
