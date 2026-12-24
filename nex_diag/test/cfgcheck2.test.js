/* 第二批 · 配置体检新增 SSH / Telnet / STP / DHCP 规则 */
const { suite } = require('./harness');
const f = require('./fixtures');
const K = require('../diag/cfgcheck');
const s = suite('cfgcheck2 体检补规则');
const { assert } = s;
const of = (r, code) => r.issues.filter((i) => i.code === code);
const FIELDS = ['code', 'category', 'severity', 'deviceId', 'hostname', 'target', 'message', 'fix'];

function dhcpOk(t) {
  const sw2 = f.dev(t, 'sw2');
  sw2.dhcp = { enabled: true, pools: [{ name: 'v10', network: '10.0.10.0', mask: 24, gateway: '10.0.10.1', dns: '10.0.30.53', excluded: [] }] };
  sw2.vlanifs[0].dhcpSelect = true;
  return t;
}

/* ---------- 正常 ---------- */
s.normal('加固拓扑 + 正确 DHCP：新规则 0 问题', () => {
  const r = K.check(dhcpOk(f.hardened()));
  assert.strictEqual(r.issues.length, 0, JSON.stringify(r.issues));
});
s.normal('SSH：开了 SSH 但 VTY 只允许 telnet → SSH_VTY_PROTOCOL(error)', () => {
  const t = f.hardened(); f.dev(t, 'r1').vty.protocol = 'telnet';
  const x = of(K.check(t), 'SSH_VTY_PROTOCOL'); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].severity, 'error'); assert.strictEqual(x[0].category, 'SSH');
});
s.normal('SSH：VTY 不是 AAA 认证 → SSH_AUTH_MODE', () => {
  const t = f.hardened(); f.dev(t, 'sw1').vty.authMode = 'password'; f.dev(t, 'sw1').vty.password = 'Str0ng!Pass';
  assert.strictEqual(of(K.check(t), 'SSH_AUTH_MODE').length, 1);
});
s.normal('SSH：没有 service-type ssh 的用户 → SSH_NO_USER', () => {
  const t = f.hardened(); f.dev(t, 'sw2').aaa.users[0].serviceType = 'telnet';
  assert.strictEqual(of(K.check(t), 'SSH_NO_USER')[0].hostname, 'SW2');
});
s.normal('SSH：配了远程登录但没开 SSH → SSH_NOT_ENABLED(warn)', () => {
  const t = f.hardened(); f.dev(t, 'r1').sshServer = false;
  const x = of(K.check(t), 'SSH_NOT_ENABLED'); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].severity, 'warn');
});
s.normal('Telnet：开着 Telnet → TELNET_ENABLED(warn)', () => {
  const t = f.hardened(); const d = f.dev(t, 'r1'); d.telnetServer = true; d.vty.protocol = 'all'; d.aaa.users[0].serviceType = 'telnet ssh';
  const x = of(K.check(t), 'TELNET_ENABLED'); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].category, 'Telnet');
});
s.normal('Telnet：VTY 只允许 SSH → 只报 TELNET_UNUSABLE(info)', () => {
  const t = f.hardened(); f.dev(t, 'r1').telnetServer = true;
  const r = K.check(t); assert.strictEqual(of(r, 'TELNET_UNUSABLE').length, 1); assert.strictEqual(of(r, 'TELNET_ENABLED').length, 0);
});
s.normal('Telnet：AAA 下没有 telnet 用户 → TELNET_NO_USER', () => {
  const t = f.hardened(); const d = f.dev(t, 'r1'); d.telnetServer = true; d.vty.protocol = 'all';
  assert.strictEqual(of(K.check(t), 'TELNET_NO_USER').length, 1);
});
s.normal('STP：关了 STP 且有环路 → STP_DISABLED(error)', () => {
  const t = f.hardened(); const sw1 = f.dev(t, 'sw1'), sw2 = f.dev(t, 'sw2');
  sw1.ports.push(f.port('GE0/0/23', { mode: 'trunk', desc: 'x' })); sw2.ports.push(f.port('GE0/0/23', { mode: 'trunk', desc: 'x' }));
  f.connect(t, 'sw1', 'GE0/0/23', 'sw2', 'GE0/0/23');
  sw1.stp.disabled = true;
  const x = of(K.check(t), 'STP_DISABLED'); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].severity, 'error');
});
s.normal('STP：关了 STP 但没环路 → STP_DISABLED(warn)', () => {
  const t = f.hardened(); f.dev(t, 'sw1').stp.disabled = true;
  assert.strictEqual(of(K.check(t), 'STP_DISABLED')[0].severity, 'warn');
});
s.normal('STP：边缘端口接了交换机 → STP_EDGE_TO_SWITCH(error)', () => {
  const t = f.hardened(); const p = f.prt(t, 'sw1', 'GE0/0/24'); p.stpEdged = true; p.bpduProtect = true;
  const x = of(K.check(t), 'STP_EDGE_TO_SWITCH'); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].target, 'GE0/0/24');
});
s.normal('STP：边缘端口没开 BPDU 保护 → STP_EDGE_NO_BPDU_PROTECT(info)', () => {
  const t = f.hardened(); f.prt(t, 'sw1', 'GE0/0/1').stpEdged = true; f.prt(t, 'sw1', 'GE0/0/2').stpEdged = true;
  const x = of(K.check(t), 'STP_EDGE_NO_BPDU_PROTECT'); assert.strictEqual(x.length, 1); assert.match(x[0].message, /2 个/);
});
s.normal('STP：模式不一致 / 全是缺省优先级', () => {
  const t = f.hardened(); f.dev(t, 'sw1').stp.mode = 'stp'; f.dev(t, 'sw2').stp.priority = 32768;
  const r = K.check(t); assert.strictEqual(of(r, 'STP_MODE_MISMATCH').length, 1); assert.strictEqual(of(r, 'STP_ROOT_DEFAULT').length, 1);
});
s.normal('DHCP：有地址池没 dhcp enable → DHCP_NOT_ENABLED(error)', () => {
  const t = dhcpOk(f.hardened()); f.dev(t, 'sw2').dhcp.enabled = false;
  assert.strictEqual(of(K.check(t), 'DHCP_NOT_ENABLED').length, 1);
});
s.normal('DHCP：地址池没 network → DHCP_POOL_INCOMPLETE', () => {
  const t = dhcpOk(f.hardened()); f.dev(t, 'sw2').dhcp.pools.push({ name: 'empty' });
  assert.strictEqual(of(K.check(t), 'DHCP_POOL_INCOMPLETE')[0].target, 'ip pool empty');
});
s.normal('DHCP：网关缺失 / 不在网段 / 不是本机地址', () => {
  const t = dhcpOk(f.hardened()); const pl = f.dev(t, 'sw2').dhcp.pools[0];
  pl.gateway = null; assert.strictEqual(of(K.check(t), 'DHCP_NO_GATEWAY').length, 1);
  pl.gateway = '10.0.20.1'; assert.strictEqual(of(K.check(t), 'DHCP_GATEWAY_OUTSIDE')[0].severity, 'error');
  pl.gateway = '10.0.10.254'; assert.strictEqual(of(K.check(t), 'DHCP_GATEWAY_NOT_LOCAL').length, 1);
});
s.normal('DHCP：没有 DNS → DHCP_NO_DNS(info)', () => {
  const t = dhcpOk(f.hardened()); f.dev(t, 'sw2').dhcp.pools[0].dns = null;
  assert.strictEqual(of(K.check(t), 'DHCP_NO_DNS')[0].severity, 'info');
});
s.normal('DHCP：地址池网段没有接口开 dhcp select global → DHCP_POOL_UNUSED', () => {
  const t = dhcpOk(f.hardened()); f.dev(t, 'sw2').vlanifs[0].dhcpSelect = false;
  assert.strictEqual(of(K.check(t), 'DHCP_POOL_UNUSED').length, 1);
});
s.normal('DHCP：接口开了 select global 却没有对应地址池 → DHCP_SELECT_NO_POOL', () => {
  const t = dhcpOk(f.hardened()); f.dev(t, 'sw2').vlanifs[1].dhcpSelect = true;
  const x = of(K.check(t), 'DHCP_SELECT_NO_POOL'); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].target, 'Vlanif20');
});
s.normal('报告格式沿用第一批：字段齐全、按严重度排序、计入 byCategory 与评分', () => {
  const t = dhcpOk(f.hardened()); f.dev(t, 'r1').telnetServer = true; f.dev(t, 'r1').vty.protocol = 'all'; f.dev(t, 'r1').aaa.users[0].serviceType = 'ssh telnet';
  f.dev(t, 'sw2').dhcp.enabled = false;
  const r = K.check(t);
  r.issues.forEach((i) => FIELDS.forEach((k) => assert.ok(k in i, k)));
  assert.deepStrictEqual(r.byCategory, { DHCP: 1, Telnet: 1 });
  assert.strictEqual(r.score, 100 - 15 - 5); assert.strictEqual(r.issues[0].severity, 'error');
});

/* ---------- 边界 ---------- */
s.edge('serviceType 未写：按引擎缺省 telnet 处理', () => {
  const t = f.hardened(); delete f.dev(t, 'sw1').aaa.users[0].serviceType;
  assert.strictEqual(of(K.check(t), 'SSH_NO_USER').length, 1);
});
s.edge('VTY protocol all 时 SSH 不报协议问题', () => {
  const t = f.hardened(); f.dev(t, 'sw1').vty.protocol = 'all';
  assert.strictEqual(of(K.check(t), 'SSH_VTY_PROTOCOL').length, 0);
});
s.edge('同一 Eth-Trunk 的两条成员链路不算环路', () => {
  const t = f.hardened(); const sw1 = f.dev(t, 'sw1'), sw2 = f.dev(t, 'sw2');
  f.prt(t, 'sw1', 'GE0/0/24').trunkId = 1; f.prt(t, 'sw2', 'GE0/0/24').trunkId = 1;
  sw1.ports.push(f.port('GE0/0/23', { mode: 'trunk', desc: 'x', trunkId: 1 })); sw2.ports.push(f.port('GE0/0/23', { mode: 'trunk', desc: 'x', trunkId: 1 }));
  f.connect(t, 'sw1', 'GE0/0/23', 'sw2', 'GE0/0/23');
  sw1.stp.disabled = true;
  assert.strictEqual(of(K.check(t), 'STP_DISABLED')[0].severity, 'warn');
});
s.edge('shutdown 的冗余链路不算环路', () => {
  const t = f.hardened(); const sw1 = f.dev(t, 'sw1'), sw2 = f.dev(t, 'sw2');
  sw1.ports.push(f.port('GE0/0/23', { mode: 'trunk', desc: 'x', shutdown: true })); sw2.ports.push(f.port('GE0/0/23', { mode: 'trunk', desc: 'x' }));
  f.connect(t, 'sw1', 'GE0/0/23', 'sw2', 'GE0/0/23'); sw1.stp.disabled = true;
  assert.strictEqual(of(K.check(t), 'STP_DISABLED')[0].severity, 'warn');
});
s.edge('边缘端口接 PC 不报 STP_EDGE_TO_SWITCH', () => {
  const t = f.hardened(); const p = f.prt(t, 'sw1', 'GE0/0/1'); p.stpEdged = true; p.bpduProtect = true;
  assert.strictEqual(K.check(t).issues.length, 0);
});
s.edge('只有一台交换机：不报模式不一致和缺省根桥', () => {
  const t = f.hardened(); t.devices = t.devices.filter((d) => d.id !== 'sw2'); t.cables = t.cables.filter((c) => c.aDeviceId !== 'sw2' && c.bDeviceId !== 'sw2');
  const r = K.check(t); assert.strictEqual(of(r, 'STP_ROOT_DEFAULT').length + of(r, 'STP_MODE_MISMATCH').length, 0);
});
s.edge('主机（PC/Server）上的 telnet/dhcp 字段不检查', () => {
  const t = f.hardened(); const pc = f.dev(t, 'pc1'); pc.telnetServer = true; pc.dhcp = { enabled: false, pools: [{ name: 'x' }] };
  assert.strictEqual(K.check(t).issues.filter((i) => ['SSH', 'Telnet', 'STP', 'DHCP'].includes(i.category)).length, 0);
});
s.edge('rules2:false 关闭第二批规则（向后兼容）', () => {
  const t = f.hardened(); f.dev(t, 'r1').sshServer = false; f.dev(t, 'sw1').stp.disabled = true;
  assert.strictEqual(K.check(t, { rules2: false }).issues.length, 0);
});
s.edge('only 过滤也适用于新规则', () => {
  const t = f.hardened(); f.dev(t, 'r1').sshServer = false; f.dev(t, 'sw1').stp.disabled = true;
  assert.deepStrictEqual(K.check(t, { only: ['STP_DISABLED'] }).issues.map((i) => i.code), ['STP_DISABLED']);
});

/* ---------- 异常 ---------- */
s.error('dhcp 为 null / pools 为字符串 / 池条目为 null：不崩溃', () => {
  const t = f.hardened(); f.dev(t, 'sw2').dhcp = null; f.dev(t, 'sw1').dhcp = { enabled: true, pools: 'x' };
  f.dev(t, 'r1').dhcp = { enabled: true, pools: [null, { name: 'p', network: 'bad', mask: 99, gateway: 5 }] };
  const r = K.check(t); assert.strictEqual(r.ok, true); assert.strictEqual(of(r, 'DHCP_POOL_INCOMPLETE').length, 1);
});
s.error('stp 为 null / vty 缺失 / aaa.users 含 null：不崩溃', () => {
  const t = f.hardened(); f.dev(t, 'sw1').stp = null; delete f.dev(t, 'r1').vty; f.dev(t, 'sw2').aaa.users.push(null);
  f.dev(t, 'r1').telnetServer = true;
  assert.strictEqual(K.check(t).ok, true);
});
s.error('随机脏数据 200 次不抛异常', () => {
  let seed = 13; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const junk = [null, undefined, '', 'x', 0, 1, true, {}, [], { enabled: true, pools: [{}] }];
  for (let k = 0; k < 200; k++) {
    const t = f.hardened();
    t.devices.forEach((d) => {
      if (rnd() < 0.2) d.dhcp = junk[Math.floor(rnd() * junk.length)];
      if (rnd() < 0.2) d.stp = junk[Math.floor(rnd() * junk.length)];
      if (rnd() < 0.2) d.vty = junk[Math.floor(rnd() * junk.length)];
      if (rnd() < 0.2) d.telnetServer = rnd() < 0.5; if (rnd() < 0.2) d.sshServer = rnd() < 0.5;
      d.ports.forEach((p) => { if (rnd() < 0.1) p.stpEdged = true; });
    });
    const r = K.check(t);
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});

if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
