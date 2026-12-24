/* 第六批 · 配置体检补规则：端口安全未启用、风暴控制未配置、光模块收光异常 */
const { suite } = require('./harness');
const f = require('./fixtures');
const K = require('../diag/cfgcheck');
const s = suite('cfgcheck6 端口安全/风暴控制/光模块');
const { assert } = s;
const of = (r, code) => r.issues.filter((i) => i.code === code);
const FIELDS = ['code', 'category', 'severity', 'deviceId', 'hostname', 'target', 'message', 'fix'];
const ps = (t, port, on) => { f.prt(t, 'sw1', port).portSec = { enabled: on, maxMac: 1 }; return t; };
const optic = (t, dev, port, o) => { f.prt(t, dev, port).transceiver = o; return t; };

s.normal('加固拓扑：第六批规则 0 问题', () => { assert.strictEqual(K.check(f.hardened()).issues.length, 0); });
s.normal('同交换机部分接入口开了端口安全，其它没开 → PORT_SECURITY_DISABLED(warn)', () => {
  const r = K.check(ps(f.office(), 'GE0/0/1', true));
  const x = of(r, 'PORT_SECURITY_DISABLED');
  assert.deepStrictEqual(x.map((i) => i.target).sort(), ['GE0/0/2', 'GE0/0/3']); assert.strictEqual(x[0].severity, 'warn'); assert.strictEqual(x[0].category, '端口安全');
  assert.match(x[0].fix, /port-security enable/);
});
s.normal('opts.portSecurity=required：所有没开的接入口都报', () => {
  assert.strictEqual(of(K.check(f.office(), { portSecurity: 'required' }), 'PORT_SECURITY_DISABLED').length, 3);
});
s.normal('开了 802.1X 的接入口算有接入控制，不报', () => {
  const t = ps(f.office(), 'GE0/0/1', true); f.prt(t, 'sw1', 'GE0/0/2').dot1x = true; f.prt(t, 'sw1', 'GE0/0/3').dot1x = { enabled: true };
  assert.strictEqual(of(K.check(t), 'PORT_SECURITY_DISABLED').length, 0);
});
s.normal('端口安全允许 MAC 太多 → PORT_SECURITY_MAX_HIGH(info)', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/1').portSec = { enabled: true, maxMac: 64 };
  assert.strictEqual(of(K.check(t), 'PORT_SECURITY_MAX_HIGH')[0].maxMac, 64);
});
s.normal('关了 STP 又有多条交换机互联、没配风暴控制 → STORM_CONTROL_MISSING(warn, STP_OFF)', () => {
  const t = f.stpTopo(); f.dev(t, 's1').stp.disabled = true;
  const x = of(K.check(t), 'STORM_CONTROL_MISSING').find((i) => i.reason === 'STP_OFF');
  assert.strictEqual(x.hostname, 'SW1'); assert.strictEqual(x.severity, 'warn'); assert.strictEqual(x.category, '风暴控制'); assert.strictEqual(x.ports.length, 2);
});
s.normal('接入口风暴控制不一致 → info；required → warn', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/1').stormControl = { broadcast: 10 };
  const x = of(K.check(t), 'STORM_CONTROL_MISSING'); assert.strictEqual(x.length, 2); assert.ok(x.every((i) => i.severity === 'info' && i.reason === 'INCONSISTENT'));
  assert.strictEqual(of(K.check(f.office(), { stormControl: 'required' }), 'STORM_CONTROL_MISSING').filter((i) => i.severity === 'warn').length, 3);
});
s.normal('收光低于下限 → OPTIC_RX_LOW(error)；余量不足 2dB → warn', () => {
  const t = optic(f.office(), 'sw1', 'GE0/0/24', { type: '10G-LR', rxPower: -16.2 });
  const x = of(K.check(t), 'OPTIC_RX_LOW')[0]; assert.strictEqual(x.severity, 'error'); assert.strictEqual(x.rxLow, -14.4); assert.strictEqual(x.category, '光模块');
  const u = optic(f.office(), 'sw1', 'GE0/0/24', { type: '10G-LR', rxPower: -13.5 });
  assert.strictEqual(of(K.check(u), 'OPTIC_RX_LOW')[0].severity, 'warn');
});
s.normal('收光过载 → OPTIC_RX_HIGH；无光 → OPTIC_NO_LIGHT(error)', () => {
  const t = optic(f.office(), 'sw1', 'GE0/0/24', { type: '10G-SR', rxPower: 3.0 });
  assert.strictEqual(of(K.check(t), 'OPTIC_RX_HIGH')[0].severity, 'warn');
  const u = optic(f.office(), 'sw2', 'GE0/0/24', { type: '10G-SR', rxPower: -40 });
  assert.strictEqual(of(K.check(u), 'OPTIC_NO_LIGHT')[0].hostname, 'SW2');
});
s.normal('两端光模块类型 / 波长不一致 → OPTIC_MISMATCH(warn)，只报一次', () => {
  const t = optic(optic(f.office(), 'sw1', 'GE0/0/24', { type: '10G-SR', wavelength: 850, rxPower: -3 }), 'sw2', 'GE0/0/24', { type: '10G-LR', wavelength: 1310, rxPower: -5 });
  assert.strictEqual(of(K.check(t), 'OPTIC_MISMATCH').length, 1);
});
s.normal('报告格式沿用：字段齐全、计入 byCategory 与评分', () => {
  const t = optic(ps(f.office(), 'GE0/0/1', true), 'sw1', 'GE0/0/24', { type: 'LR', rxPower: -20 });
  const r = K.check(t);
  r.issues.forEach((i) => FIELDS.forEach((k) => assert.ok(k in i, k)));
  assert.ok(r.byCategory['端口安全'] >= 1 && r.byCategory['光模块'] >= 1);
  assert.strictEqual(r.score, Math.max(0, 100 - r.issues.reduce((a, i) => a + { error: 15, warn: 5, info: 1 }[i.severity], 0)));
});

s.edge('交换机一个接入口都没开端口安全、也没要求：不报（假设 G1）', () => {
  assert.strictEqual(of(K.check(f.office()), 'PORT_SECURITY_DISABLED').length, 0);
});
s.edge('配置行写法：port-security enable / switchport port-security / storm-control', () => {
  const t = f.office(); f.dev(t, 'sw1').xcfg = { ifc: { 'GE0/0/1': [{ t: 'port-security enable' }], 'GE0/0/2': [{ t: 'switchport port-security' }, { t: 'storm-control broadcast cir 100' }] } };
  const r = K.check(t);
  assert.deepStrictEqual(of(r, 'PORT_SECURITY_DISABLED').map((i) => i.target), ['GE0/0/3']);
  assert.deepStrictEqual(of(r, 'STORM_CONTROL_MISSING').map((i) => i.target).sort(), ['GE0/0/1', 'GE0/0/3']);
});
s.edge('cable.fault=optic-down → 两端都报 OPTIC_NO_LIGHT', () => {
  const t = f.office(); f.cableOf(t, 'sw1', 'GE0/0/24').fault = 'optic-down';
  assert.strictEqual(of(K.check(t), 'OPTIC_NO_LIGHT').length, 2);
});
s.edge('自定义阈值 rxLow / rxHigh；BIDI 两端波长不同不算不匹配', () => {
  const t = optic(f.office(), 'sw1', 'GE0/0/24', { type: 'X', rxPower: -19, rxLow: -20, rxHigh: 0 });
  assert.strictEqual(of(K.check(t), 'OPTIC_RX_LOW')[0].severity, 'warn');
  const u = optic(optic(f.office(), 'sw1', 'GE0/0/24', { type: 'BIDI', wavelength: 1270, rxPower: -5 }), 'sw2', 'GE0/0/24', { type: 'BIDI', wavelength: 1330, rxPower: -5 });
  assert.strictEqual(of(K.check(u), 'OPTIC_MISMATCH').length, 0);
});
s.edge('shutdown 的口、没插模块（present:false）的口不报光模块', () => {
  const t = optic(f.office(), 'sw1', 'GE0/0/24', { present: false, rxPower: -40 }); assert.strictEqual(of(K.check(t), 'OPTIC_NO_LIGHT').length, 0);
  const u = optic(f.office(), 'sw1', 'GE0/0/4', { type: 'LR', rxPower: -40 }); f.prt(u, 'sw1', 'GE0/0/4').shutdown = true; assert.strictEqual(of(K.check(u), 'OPTIC_NO_LIGHT').length, 0);
});
s.edge('rules6:false 关闭第六批规则', () => {
  const t = optic(ps(f.office(), 'GE0/0/1', true), 'sw1', 'GE0/0/24', { type: 'LR', rxPower: -20 });
  const r = K.check(t, { rules6: false });
  assert.strictEqual(of(r, 'PORT_SECURITY_DISABLED').length + of(r, 'OPTIC_RX_LOW').length, 0);
});

s.error('portSec / transceiver / stormControl 垃圾值：不崩溃', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/1').portSec = 'x'; f.prt(t, 'sw1', 'GE0/0/2').transceiver = { rxPower: 'abc', type: 5 }; f.prt(t, 'sw1', 'GE0/0/3').stormControl = 9;
  assert.strictEqual(K.check(t).ok, true);
});
s.error('transceiver 为 null / 数组：忽略', () => {
  const t = f.office(); f.prt(t, 'sw1', 'GE0/0/24').transceiver = null; f.prt(t, 'sw2', 'GE0/0/24').transceiver = [1, 2];
  assert.strictEqual(K.check(t).ok, true);
});
s.error('随机打乱 200 次不抛异常', () => {
  let seed = 141; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 200; k++) {
    const t = rnd() < 0.5 ? f.office() : f.stpTopo();
    t.devices.forEach((d) => { if (d.stp && rnd() < 0.3) d.stp.disabled = true; d.ports.forEach((p) => { if (rnd() < 0.2) p.portSec = { enabled: rnd() < 0.5, maxMac: Math.floor(rnd() * 100) }; if (rnd() < 0.1) p.stormControl = { broadcast: 5 }; if (rnd() < 0.1) p.transceiver = { type: ['SR', 'LR', 'ER'][Math.floor(rnd() * 3)], rxPower: Math.round((rnd() * 50 - 42) * 10) / 10, wavelength: [850, 1310][Math.floor(rnd() * 2)] }; }); });
    const r = K.check(t, rnd() < 0.3 ? { portSecurity: 'required', stormControl: 'required' } : {}); assert.strictEqual(r.ok, true); assert.ok(r.score >= 0 && r.score <= 100);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
