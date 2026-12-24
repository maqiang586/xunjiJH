/* 第四批 · 配置体检补规则：SNMP 弱团体字、NTP / Syslog 未配置、AAA 未启用 */
const { suite } = require('./harness');
const f = require('./fixtures');
const K = require('../diag/cfgcheck');
const s = suite('cfgcheck4 管理面规则');
const { assert } = s;
const of = (r, code) => r.issues.filter((i) => i.code === code);
const FIELDS = ['code', 'category', 'severity', 'deviceId', 'hostname', 'target', 'message', 'fix'];
const g = (d, t, k) => { d.xcfg = d.xcfg || {}; d.xcfg.g = d.xcfg.g || []; d.xcfg.g.push({ k: k || t, t }); };
const r1 = (t) => f.dev(t, 'r1');

s.normal('加固拓扑（含 NTP、日志服务器、AAA）：第四批规则 0 问题', () => {
  assert.strictEqual(K.check(f.hardened()).issues.length, 0);
});
s.normal('SNMP 只读团体字 public → SNMP_WEAK_COMMUNITY(warn)', () => {
  const t = f.hardened(); g(r1(t), 'snmp-agent community read public', 'snmp-agent community|public');
  const x = of(K.check(t), 'SNMP_WEAK_COMMUNITY')[0];
  assert.strictEqual(x.severity, 'warn'); assert.strictEqual(x.category, 'SNMP'); assert.strictEqual(x.access, 'ro'); assert.match(x.reason, /默认/);
});
s.normal('SNMP 读写团体字 private → error', () => {
  const t = f.hardened(); g(r1(t), 'snmp-agent community write private');
  assert.strictEqual(of(K.check(t), 'SNMP_WEAK_COMMUNITY')[0].severity, 'error');
});
s.normal('思科写法 dev.cisco.snmp：短团体字也算弱', () => {
  const t = f.hardened(); r1(t).cisco = { snmp: { abc12: 'RO' } };
  assert.match(of(K.check(t), 'SNMP_WEAK_COMMUNITY')[0].reason, /长度/);
});
s.normal('强团体字的读写团体字：只给 info 提醒 SNMP_RW_COMMUNITY', () => {
  const t = f.hardened(); g(r1(t), 'snmp-agent community write Nm$-Ops-2026x');
  const r = K.check(t);
  assert.strictEqual(of(r, 'SNMP_WEAK_COMMUNITY').length, 0); assert.strictEqual(of(r, 'SNMP_RW_COMMUNITY')[0].severity, 'info');
});
s.normal('受管设备没配 NTP → NTP_NOT_CONFIGURED(warn)', () => {
  const t = f.hardened(); f.dev(t, 'sw1').xcfg.g = f.dev(t, 'sw1').xcfg.g.filter((e) => !/ntp/.test(e.t));
  const x = of(K.check(t), 'NTP_NOT_CONFIGURED');
  assert.strictEqual(x.length, 1); assert.strictEqual(x[0].hostname, 'SW1'); assert.strictEqual(x[0].severity, 'warn'); assert.match(x[0].fix, /ntp-service unicast-server/);
});
s.normal('受管设备没配日志服务器 → SYSLOG_NOT_CONFIGURED(warn)', () => {
  const t = f.hardened(); f.dev(t, 'sw2').xcfg.g = f.dev(t, 'sw2').xcfg.g.filter((e) => !/loghost/.test(e.t));
  assert.strictEqual(of(K.check(t), 'SYSLOG_NOT_CONFIGURED')[0].hostname, 'SW2');
});
s.normal('undo info-center enable → SYSLOG_DISABLED', () => {
  const t = f.hardened(); g(r1(t), 'undo info-center enable', 'info-center enable');
  assert.strictEqual(of(K.check(t), 'SYSLOG_DISABLED').length, 1);
});
s.normal('VTY 用密码认证、没开 AAA → AAA_NOT_ENABLED(warn)', () => {
  const t = f.hardened(); const d = f.dev(t, 'sw1'); d.sshServer = false; d.telnetServer = true; d.vty = { authMode: 'password', password: 'Xy#2026-strong', protocol: 'telnet' }; d.aaa = { enabled: false, users: [] };
  const x = of(K.check(t), 'AAA_NOT_ENABLED')[0];
  assert.strictEqual(x.severity, 'warn'); assert.strictEqual(x.category, 'AAA'); assert.match(x.fix, /authentication-mode aaa/);
});
s.normal('AAA 开了、VTY 走 AAA，却没有本地用户 → AAA_NO_LOCAL_USER(error)', () => {
  const t = f.hardened(); const d = f.dev(t, 'sw1'); d.sshServer = false; d.telnetServer = true; d.aaa.users = [];
  assert.strictEqual(of(K.check(t), 'AAA_NO_LOCAL_USER')[0].severity, 'error');
});
s.normal('报告格式沿用：字段齐全、计入 byCategory 与评分', () => {
  const t = f.hardened(); g(r1(t), 'snmp-agent community read public'); f.dev(t, 'sw1').xcfg.g = [];
  const r = K.check(t);
  r.issues.forEach((i) => FIELDS.forEach((k) => assert.ok(k in i, k)));
  assert.ok(r.byCategory.SNMP >= 1 && r.byCategory.NTP >= 1 && r.byCategory.Syslog >= 1);
  assert.strictEqual(r.score, 100 - r.issues.reduce((a, i) => a + { error: 15, warn: 5, info: 1 }[i.severity], 0));
});

s.edge('没有任何管理配置的设备不报 NTP/Syslog/AAA（假设 E1）', () => {
  const r = K.check(f.office());
  ['NTP_NOT_CONFIGURED', 'SYSLOG_NOT_CONFIGURED', 'AAA_NOT_ENABLED'].forEach((c) => assert.strictEqual(of(r, c).length, 0, c));
});
s.edge('本机作 NTP 主时钟（refclock-master / cisco ntpMaster）不报未配置', () => {
  const t = f.hardened(); const d = f.dev(t, 'sw1'); d.xcfg.g = d.xcfg.g.filter((e) => !/ntp/.test(e.t)); d.cisco = { ntpMaster: true };
  assert.strictEqual(of(K.check(t), 'NTP_NOT_CONFIGURED').length, 0);
});
s.edge('NTP / 日志服务器地址不在拓扑里 → info 提醒', () => {
  const t = f.hardened(); g(f.dev(t, 'sw1'), 'ntp-service unicast-server 1.2.3.4'); g(f.dev(t, 'sw1'), 'info-center loghost 5.6.7.8');
  const r = K.check(t);
  assert.strictEqual(of(r, 'NTP_SERVER_UNKNOWN')[0].severity, 'info'); assert.strictEqual(of(r, 'SYSLOG_HOST_UNKNOWN')[0].server, '5.6.7.8');
});
s.edge('cipher 密文团体字判定不了，不报弱', () => {
  const t = f.hardened(); g(r1(t), 'snmp-agent community read cipher %^%#abcdefg%^%#');
  assert.strictEqual(of(K.check(t), 'SNMP_WEAK_COMMUNITY').length, 0);
});
s.edge('思科：aaa new-model + logging host + ntp server 都算已配', () => {
  const t = f.hardened(); const d = f.dev(t, 'r1'); d.xcfg.g = []; d.cisco = { x: { g: [{ k: 'aaa', t: 'aaa new-model' }] }, ntp: ['10.0.30.1'], loghost: ['192.168.1.10'] };
  const r = K.check(t);
  ['NTP_NOT_CONFIGURED', 'SYSLOG_NOT_CONFIGURED', 'AAA_NOT_ENABLED'].forEach((c) => assert.strictEqual(of(r, c).filter((i) => i.hostname === 'R1').length, 0, c));
});
s.edge('SSH 认证方式已被第二批报过 SSH_AUTH_MODE 时不重复报 AAA_NOT_ENABLED', () => {
  const t = f.hardened(); f.dev(t, 'sw1').vty.authMode = 'password';
  const r = K.check(t);
  assert.strictEqual(of(r, 'SSH_AUTH_MODE').length, 1); assert.strictEqual(of(r, 'AAA_NOT_ENABLED').length, 0);
});
s.edge('rules4:false 关闭第四批规则；rules2:false 也一并关闭', () => {
  const t = f.hardened(); g(r1(t), 'snmp-agent community write private');
  assert.strictEqual(of(K.check(t, { rules4: false }), 'SNMP_WEAK_COMMUNITY').length, 0);
  assert.strictEqual(of(K.check(t, { rules2: false }), 'SNMP_WEAK_COMMUNITY').length, 0);
});

s.error('xcfg / cisco 字段垃圾：不崩溃', () => {
  const t = f.hardened(); r1(t).xcfg = { g: [null, 5, { t: 7 }, 'snmp-agent community read public'], blk: 'x' }; f.dev(t, 'sw1').cisco = { snmp: 'q', ntp: 'x', loghost: {}, x: { g: 'bad' } };
  const r = K.check(t); assert.strictEqual(r.ok, true);
  assert.strictEqual(of(r, 'SNMP_WEAK_COMMUNITY').length, 1);
});
s.error('vty / aaa 为 null：不崩溃', () => {
  const t = f.hardened(); f.dev(t, 'sw1').vty = null; f.dev(t, 'sw1').aaa = null;
  assert.strictEqual(K.check(t).ok, true);
});
s.error('随机管理配置 200 次不抛异常', () => {
  let seed = 81; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const lines = ['snmp-agent community read public', 'snmp-agent community write Abc#12345x', 'ntp-service unicast-server 10.0.30.2', 'info-center loghost 1.1.1.1', 'undo info-center enable', 'ntp-service refclock-master', 'aaa new-model', 'garbage'];
  for (let k = 0; k < 200; k++) {
    const t = rnd() < 0.5 ? f.hardened() : f.office();
    t.devices.forEach((d) => { if (rnd() < 0.5) d.xcfg = { g: lines.filter(() => rnd() < 0.3).map((x) => ({ k: x, t: x })) }; if (rnd() < 0.2) d.aaa = { enabled: rnd() < 0.5, users: [] }; if (rnd() < 0.2) d.vty = { authMode: ['aaa', 'password', 'none'][Math.floor(rnd() * 3)] }; });
    const r = K.check(t); assert.strictEqual(r.ok, true); assert.ok(r.score >= 0 && r.score <= 100);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
