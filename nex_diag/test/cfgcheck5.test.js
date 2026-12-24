/* 第五批 · 配置体检补规则：无线 AC/AP 未上线、DHCP 地址池耗尽预警、接口错误计数高 */
const { suite } = require('./harness');
const f = require('./fixtures');
const K = require('../diag/cfgcheck');
const s = suite('cfgcheck5 无线/地址池/接口错误');
const { assert } = s;
const of = (r, code) => r.issues.filter((i) => i.code === code);
const FIELDS = ['code', 'category', 'severity', 'deviceId', 'hostname', 'target', 'message', 'fix'];
const ap = (t) => f.dev(t, 'ap1'), ac = (t) => f.dev(t, 'ac');
const apIssue = (t) => of(K.check(t), 'WLAN_AP_OFFLINE')[0];
const leases = (n, pool) => Array.from({ length: n }, (_, i) => ({ ip: '10.0.100.' + (i + 2), mac: 'm' + i, poolName: pool }));

s.normal('无线正常：AP 经 DHCP + option43 跨网段找到 AC，MAC 在白名单，上线 → 无线 0 问题', () => {
  const r = K.check(f.wlanTopo());
  assert.strictEqual(of(r, 'WLAN_AP_OFFLINE').length, 0); assert.strictEqual(of(r, 'WLAN_AC_NO_SOURCE').length, 0);
});
s.normal('AP MAC 不在白名单 → WLAN_AP_OFFLINE(error) / AUTH_FAIL', () => {
  const t = f.wlanTopo(); ac(t).wlan.aps = [];
  const x = apIssue(t); assert.strictEqual(x.severity, 'error'); assert.strictEqual(x.reason, 'AUTH_FAIL'); assert.strictEqual(x.category, '无线'); assert.match(x.fix, /ap-mac/);
});
s.normal('地址池没配 option 43、跨网段 → NO_AC_ADDR', () => {
  const t = f.wlanTopo(); delete f.dev(t, 'sw2').dhcp.pools[0].option43;
  assert.strictEqual(apIssue(t).reason, 'NO_AC_ADDR');
});
s.normal('AC 没配 CAPWAP 源 → WLAN_AC_NO_SOURCE + AP 离线 AC_NO_SOURCE', () => {
  const t = f.wlanTopo(); delete ac(t).wlan.capwapSource;
  const r = K.check(t);
  assert.strictEqual(of(r, 'WLAN_AC_NO_SOURCE').length, 1); assert.strictEqual(of(r, 'WLAN_AP_OFFLINE')[0].reason, 'AC_NO_SOURCE');
});
s.normal('AP 拿不到地址（地址池网段不对）→ NO_IP', () => {
  const t = f.wlanTopo(); f.dev(t, 'sw2').dhcp.pools[0].network = '10.0.99.0';
  assert.strictEqual(apIssue(t).reason, 'NO_IP');
});
s.normal('AP 到 AC 不通（R1 到 AC 的链路故障）→ AC_UNREACHABLE', () => {
  const t = f.wlanTopo(); f.cableOf(t, 'ac', 'GE0/0/1').fault = true;
  const x = apIssue(t); assert.strictEqual(x.reason, 'AC_UNREACHABLE'); assert.ok(x.inner);
});
s.normal('地址池使用率 ≥80% → DHCP_POOL_LOW(warn)', () => {
  const t = f.wlanTopo(); f.dev(t, 'sw2').dhcp.leases = leases(210, 'ap');
  const x = of(K.check(t), 'DHCP_POOL_LOW')[0];
  assert.strictEqual(x.severity, 'warn'); assert.strictEqual(x.capacity, 253); assert.ok(x.usagePct >= 80);
});
s.normal('地址池分完 + 还有设备在等 → DHCP_POOL_EXHAUSTED(error)', () => {
  const t = f.wlanTopo(); const pl = f.dev(t, 'sw2').dhcp.pools[0];
  pl.excluded = [{ start: '10.0.100.2', end: '10.0.100.254' }]; // 只剩 0 个可分配
  const x = of(K.check(t), 'DHCP_POOL_EXHAUSTED')[0];
  assert.strictEqual(x.severity, 'error'); assert.strictEqual(x.capacity, 0);
});
s.normal('接口错包率 ≥1% → IF_ERRORS_HIGH(error)；双工不一致写进修复建议', () => {
  const t = f.office(); const p = f.prt(t, 'sw1', 'GE0/0/24'); p.counters = { inPackets: 10000, outPackets: 0, inErrors: 150, crc: 50 };
  p.duplex = 'half'; f.prt(t, 'sw2', 'GE0/0/24').duplex = 'full';
  const x = of(K.check(t), 'IF_ERRORS_HIGH')[0];
  assert.strictEqual(x.severity, 'error'); assert.strictEqual(x.errorPct, 2); assert.strictEqual(x.category, '接口错误'); assert.match(x.fix, /双工不一致/);
});
s.normal('错包率 0.1%~1% 或 CRC ≥100 → warn', () => {
  const t = f.office(); f.prt(t, 'r1', 'GE0/0/0').counters = { inPackets: 100000, crc: 300 };
  assert.strictEqual(of(K.check(t), 'IF_ERRORS_HIGH')[0].severity, 'warn');
});
s.normal('链路震荡（flaps ≥5 或 cable.fault=flapping）→ IF_FLAPPING(warn)', () => {
  const t = f.office(); f.prt(t, 'r1', 'GE0/0/1').counters = { flaps: 8 };
  assert.strictEqual(of(K.check(t), 'IF_FLAPPING')[0].flaps, 8);
  const u = f.office(); f.cableOf(u, 'sw1', 'GE0/0/24').fault = 'flapping';
  assert.strictEqual(of(K.check(u), 'IF_FLAPPING').length, 2, '两端各报一次');
});
s.normal('报告格式沿用：字段齐全、计入 byCategory 与评分', () => {
  const t = f.wlanTopo(); ac(t).wlan.aps = []; f.prt(t, 'r1', 'GE0/0/0').counters = { inPackets: 100, inErrors: 50 };
  const r = K.check(t);
  r.issues.forEach((i) => FIELDS.forEach((k) => assert.ok(k in i, k)));
  assert.ok(r.byCategory['无线'] >= 1 && r.byCategory['接口错误'] >= 1);
  assert.strictEqual(r.score, Math.max(0, 100 - r.issues.reduce((a, i) => a + { error: 15, warn: 5, info: 1 }[i.severity], 0)));
});

s.edge('AP 和 AC 同网段：不配 option 43 也能广播发现', () => {
  const t = f.wlanTopo(); const pl = f.dev(t, 'sw2').dhcp.pools[0]; delete pl.option43;
  ac(t).wlan.capwapSource = 'Vlanif100'; f.dev(t, 'ac').vlanifs = [{ vlanId: 100, ip: '10.0.100.200', mask: 24, enabled: true }];
  assert.notStrictEqual((apIssue(t) || {}).reason, 'NO_AC_ADDR');
});
s.edge('AC 免认证（no-auth，配置行写法）：白名单为空也上线', () => {
  const t = f.wlanTopo(); ac(t).wlan.aps = []; delete ac(t).wlan.authMode; ac(t).xcfg = { g: [{ t: 'ap auth-mode no-auth' }] };
  assert.strictEqual(apIssue(t), undefined);
});
s.edge('AP 静态地址 + wlan.acIp 指定 AC', () => {
  const t = f.wlanTopo(); const p = ap(t).ports[0]; p.dhcp = false; p.ip = '10.0.100.50'; p.mask = 24; p.gateway = '10.0.100.1'; ap(t).wlan.acIp = '10.9.0.10';
  assert.strictEqual(apIssue(t), undefined);
});
s.edge('UI 记录 AP 离线（wlan.state=offline）', () => {
  const t = f.wlanTopo(); ap(t).wlan.state = 'offline';
  assert.strictEqual(apIssue(t).reason, 'REPORTED_OFFLINE');
});
s.edge('还没拿地址的 DHCP 客户端计入需求；阈值 dhcpWarnPct 可调', () => {
  const t = f.wlanTopo(); f.dev(t, 'sw2').dhcp.leases = leases(100, 'ap');
  assert.strictEqual(of(K.check(t), 'DHCP_POOL_LOW').length, 0);
  const x = of(K.check(t, { dhcpWarnPct: 30 }), 'DHCP_POOL_LOW')[0]; assert.strictEqual(x.waiting, 1); assert.strictEqual(x.used, 100);
});
s.edge('excluded 写成单个 IP 字符串（引擎格式）也算', () => {
  const t = f.wlanTopo(); const pl = f.dev(t, 'sw2').dhcp.pools[0]; pl.mask = 29; pl.network = '10.0.100.0'; pl.excluded = ['10.0.100.2', '10.0.100.3'];
  f.dev(t, 'sw2').dhcp.leases = leases(3, 'ap');
  assert.strictEqual(of(K.check(t), 'DHCP_POOL_EXHAUSTED')[0].capacity, 3);
});
s.edge('rules5:false 关闭第五批规则；没有计数器的接口不报', () => {
  const t = f.wlanTopo(); ac(t).wlan.aps = [];
  assert.strictEqual(of(K.check(t, { rules5: false }), 'WLAN_AP_OFFLINE').length, 0);
  assert.strictEqual(of(K.check(f.office()), 'IF_ERRORS_HIGH').length, 0);
});

s.error('wlan / counters / pools 字段垃圾：不崩溃', () => {
  const t = f.wlanTopo(); ac(t).wlan = { aps: 'x', capwapSource: 5 }; ap(t).wlan = null; f.dev(t, 'sw2').dhcp.pools.push(null, { name: 'bad', network: 'x', mask: 'y' }); f.dev(t, 'sw2').dhcp.leases = 'zz';
  f.prt(t, 'r1', 'GE0/0/0').counters = { inPackets: 'a', inErrors: -5, crc: {} };
  assert.strictEqual(K.check(t).ok, true);
});
s.error('只有 AP 没有 AC：NO_AC', () => {
  const t = f.wlanTopo(); t.devices = t.devices.filter((d) => d.id !== 'ac'); t.cables = t.cables.filter((c) => c.aDeviceId !== 'ac' && c.bDeviceId !== 'ac');
  assert.strictEqual(apIssue(t).reason, 'NO_AC');
});
s.error('随机打乱 150 次不抛异常', () => {
  let seed = 111; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 150; k++) {
    const t = f.wlanTopo();
    if (rnd() < 0.3) ac(t).wlan.aps = []; if (rnd() < 0.2) delete ac(t).wlan.capwapSource; if (rnd() < 0.2) f.dev(t, 'sw2').dhcp.pools[0].option43 = 'x';
    t.devices.forEach((d) => d.ports.forEach((p) => { if (rnd() < 0.1) p.counters = { inPackets: Math.floor(rnd() * 1000), inErrors: Math.floor(rnd() * 50), flaps: Math.floor(rnd() * 10) }; }));
    t.cables.forEach((c) => { if (rnd() < 0.05) c.fault = ['crc', 'flapping', true][Math.floor(rnd() * 3)]; });
    if (rnd() < 0.3) f.dev(t, 'sw2').dhcp.leases = leases(Math.floor(rnd() * 260), 'ap');
    const r = K.check(t); assert.strictEqual(r.ok, true); assert.ok(r.score >= 0 && r.score <= 100);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
