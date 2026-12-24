/* 第五批 · 排错补三类故障：QoS 限速丢包、VRF 路由隔离、IPSec VPN 隧道未建立 */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const s = suite('faults5 QoS/VRF/IPSec');
const { assert } = s;
const first = (r) => r.findings[0];
const q = (t, dev, port, dir, v) => { f.prt(t, dev, port).qos = { [dir]: v }; return t; };
const bind = (t, devId, vlanId, vrf) => { f.dev(t, devId).vlanifs.find((v) => v.vlanId === vlanId).vrf = vrf; return t; };
const ipsecErr = (t) => first(T.diagnose(t, { src: 'pa', dst: 'pb' }));

/* ---------- QoS ---------- */
s.normal('出方向限速 CIR 2000，流量 5000 kbps → QOS_RATE_LIMIT(warn)，丢约 60%，仍算可达', () => {
  const t = q(f.office(), 'r1', 'GE0/0/1', 'outbound', { cir: 2000 });
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10', rateKbps: 5000, return: false });
  assert.strictEqual(r.reachable, true); assert.strictEqual(first(r).code, 'QOS_RATE_LIMIT'); assert.strictEqual(first(r).severity, 'warn');
  assert.strictEqual(first(r).qos.lossPct, 60); assert.strictEqual(r.lossPct, 60); assert.match(r.summary, /丢包约 60%/);
});
s.normal('流量没超 CIR：不报丢包，只记录限速点', () => {
  const r = T.diagnose(q(f.office(), 'r1', 'GE0/0/1', 'outbound', { cir: 2000 }), { src: 'pc1', dst: '192.168.1.10', rateKbps: 1500 });
  assert.strictEqual(r.findings.length, 0); assert.strictEqual(r.qos[0].lossPct, 0);
});
s.normal('CIR 为 0：全丢，QOS_RATE_LIMIT(error) 不可达', () => {
  const x = first(T.diagnose(q(f.office(), 'r1', 'GE0/0/0', 'inbound', { cir: 0 }), { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'QOS_RATE_LIMIT'); assert.strictEqual(x.severity, 'error'); assert.strictEqual(x.at.hostname, 'R1');
});
s.normal('接口下 qos car inbound cir（xcfg 写法）', () => {
  const t = f.office(); f.dev(t, 'r1').xcfg = { ifc: { 'GE0/0/0': [{ k: 'qos car inbound', t: 'qos car inbound cir 1000' }] } };
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10', rateKbps: 4000, return: false });
  assert.strictEqual(first(r).qos.cir, 1000); assert.strictEqual(first(r).qos.lossPct, 75);
});
s.normal('流策略 behavior deny → QOS_POLICY_DENY', () => {
  const t = f.office(); const r1 = f.dev(t, 'r1');
  r1.acl.push({ id: 3001, rules: [{ ruleId: 5, action: 'permit', src: '10.0.10.0', srcWildcard: '0.0.0.255' }] });
  r1.xcfg = { ifc: { 'GE0/0/0': [{ t: 'traffic-policy P1 inbound' }] }, blk: {
    a: { head: 'traffic classifier C1 operator or', sub: [{ t: 'if-match acl 3001' }] }, b: { head: 'traffic behavior B1', sub: [{ t: 'deny' }] },
    c: { head: 'traffic policy P1', sub: [{ t: 'classifier C1 behavior B1' }] } } };
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'QOS_POLICY_DENY'); assert.match(x.message, /traffic-policy P1/);
  assert.strictEqual(T.diagnose(t, { src: 'pc2', dst: '192.168.1.10' }).reachable, true, '没命中 classifier 的流量不受影响');
});
s.normal('流策略 behavior car cir 限速', () => {
  const t = f.office(); f.dev(t, 'r1').xcfg = { ifc: { 'GE0/0/1': [{ t: 'traffic-policy P2 outbound' }] }, blk: {
    a: { head: 'traffic classifier ANY', sub: [{ t: 'if-match any' }] }, b: { head: 'traffic behavior LIM', sub: [{ t: 'car cir 500' }] }, c: { head: 'traffic policy P2', sub: [{ t: 'classifier ANY behavior LIM' }] } } };
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10', rateKbps: 1000, return: false }).lossPct, 50);
});

/* ---------- VRF ---------- */
s.normal('网关 Vlanif10 绑到 VRF A，目的网段在全局表 → VRF_ISOLATED', () => {
  const x = first(T.diagnose(bind(f.office(), 'sw2', 10, 'A'), { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'VRF_ISOLATED'); assert.strictEqual(x.vrf.current, 'A'); assert.strictEqual(x.vrf.target, null); assert.strictEqual(x.at.hostname, 'SW2');
  assert.match(x.fix, /vpn-instance/);
});
s.normal('两个 VLAN 网关分别在 VRF A/B：PC1→PC2 不通（直连网段在另一 VRF）', () => {
  const t = bind(bind(f.office(), 'sw2', 10, 'A'), 'sw2', 20, 'B');
  const x = first(T.diagnose(t, { src: 'pc1', dst: 'PC2' }));
  assert.strictEqual(x.code, 'VRF_ISOLATED'); assert.strictEqual(x.vrf.via, 'connected'); assert.strictEqual(x.vrf.target, 'B');
});
s.normal('同一 VRF 内互通；VRF 内补了路由即可出去', () => {
  const t = bind(bind(bind(f.office(), 'sw2', 10, 'A'), 'sw2', 20, 'A'), 'sw2', 30, 'A');
  f.dev(t, 'sw2').routes[0].vrf = 'A';
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: 'PC2' }).reachable, true);
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.normal('xcfg 写法 ip binding vpn-instance', () => {
  const t = f.office(); f.dev(t, 'sw2').xcfg = { ifc: { Vlanif10: [{ t: 'ip binding vpn-instance A' }] } };
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' })).code, 'VRF_ISOLATED');
});

/* ---------- IPSec ---------- */
s.normal('IPSec 正常：私网经隧道互通，结果里列出隧道', () => {
  const r = T.diagnose(f.ipsecTopo(), { src: 'pa', dst: 'pb' });
  assert.strictEqual(r.reachable, true); assert.deepStrictEqual(r.tunnels.map((x) => x.hostname), ['RA', 'RB']);
  assert.deepStrictEqual(r.tunnels[0].outer, { src: '202.1.1.1', dst: '202.2.2.1' });
});
s.normal('预共享密钥不一致 → IPSEC_DOWN / PSK_MISMATCH，修复建议对应', () => {
  const t = f.ipsecTopo(); f.dev(t, 'rb').ipsec.ikePeers[0].psk = 'other';
  const x = ipsecErr(t); assert.strictEqual(x.code, 'IPSEC_DOWN'); assert.strictEqual(x.ipsec.reason, 'PSK_MISMATCH'); assert.match(x.fix, /pre-shared-key/);
});
s.normal('对端没配反向策略 → NO_REVERSE_POLICY', () => {
  const t = f.ipsecTopo(); f.dev(t, 'rb').ipsec.policies[0].applied = false;
  assert.strictEqual(ipsecErr(t).ipsec.reason, 'NO_REVERSE_POLICY');
});
s.normal('公网不通（RA 缺缺省路由）→ UNDERLAY_DOWN，带内层原因', () => {
  const t = f.ipsecTopo(); f.dev(t, 'ra').routes = [{ dest: '192.168.2.0', mask: 24, nextHop: '202.1.1.2' }];
  const x = ipsecErr(t); assert.strictEqual(x.ipsec.reason, 'UNDERLAY_DOWN'); assert.strictEqual(x.ipsec.inner.code, 'NO_ROUTE');
});
s.normal('安全提议算法不一致 → PROPOSAL_MISMATCH', () => {
  const t = f.ipsecTopo(); f.dev(t, 'rb').ipsec.proposals[0].enc = '3des';
  assert.strictEqual(ipsecErr(t).ipsec.reason, 'PROPOSAL_MISMATCH');
});
s.normal('remote-address 写错（拓扑里没有）→ PEER_NOT_FOUND', () => {
  const t = f.ipsecTopo(); f.dev(t, 'ra').ipsec.ikePeers[0].remoteAddress = '203.0.113.9';
  assert.strictEqual(ipsecErr(t).ipsec.reason, 'PEER_NOT_FOUND');
});

/* ---------- 边界 ---------- */
s.edge('不在感兴趣流里的流量不走隧道（明文，ISP 无私网路由 → 不通但不是 IPSEC_DOWN）', () => {
  const t = f.ipsecTopo(); f.dev(t, 'ra').acl[0].rules[0].dst = '192.168.9.0';
  assert.notStrictEqual(ipsecErr(t).code, 'IPSEC_DOWN');
});
s.edge('IKE 版本不一致 / 对端 remote-address 没指回本端', () => {
  const t = f.ipsecTopo(); f.dev(t, 'rb').ipsec.ikePeers[0].version = 2;
  assert.strictEqual(ipsecErr(t).ipsec.reason, 'VERSION_MISMATCH');
  const u = f.ipsecTopo(); f.dev(u, 'rb').ipsec.ikePeers[0].remoteAddress = '202.1.1.2';
  assert.strictEqual(ipsecErr(u).ipsec.reason, 'REMOTE_MISMATCH');
});
s.edge('没配 psk / 没配 remote-address / ACL 不存在', () => {
  const a = f.ipsecTopo(); f.dev(a, 'ra').ipsec.ikePeers[0].psk = null; assert.strictEqual(ipsecErr(a).ipsec.reason, 'NO_PSK');
  const b = f.ipsecTopo(); f.dev(b, 'ra').ipsec.ikePeers[0].remoteAddress = null; assert.strictEqual(ipsecErr(b).ipsec.reason, 'NO_REMOTE');
  const c = f.ipsecTopo(); f.dev(c, 'ra').ipsec.policies[0].aclId = 3999; assert.strictEqual(ipsecErr(c).ipsec.reason, 'ACL_MISSING');
});
s.edge('多段限速：丢包率按串联估算', () => {
  const t = q(q(f.office(), 'r1', 'GE0/0/1', 'outbound', { cir: 2000 }), 'r1', 'GE0/0/0', 'inbound', { cir: 3000 });
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10', rateKbps: 4000, return: false });
  assert.strictEqual(r.qos.length, 2); assert.strictEqual(r.lossPct, 50);
});
s.edge('port.qos 带 match.aclId：只限匹配的流量', () => {
  const t = f.office(); f.dev(t, 'r1').acl.push({ id: 3002, rules: [{ ruleId: 5, action: 'permit', src: '10.0.20.0', srcWildcard: '0.0.0.255' }] });
  q(t, 'r1', 'GE0/0/1', 'outbound', { cir: 100, match: { aclId: 3002 } });
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10', rateKbps: 1000 }).lossPct, 0);
  assert.ok(T.diagnose(t, { src: 'pc2', dst: '192.168.1.10', rateKbps: 1000, return: false }).lossPct > 0);
});
s.edge('全部接口在同一 VRF（含主机侧）与全局表一样能通；未配 VRF 时行为不变', () => {
  assert.strictEqual(T.diagnose(f.office(), { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.edge('打到另一 VRF 接口的地址本身也隔离（via local）', () => {
  const t = bind(f.office(), 'sw2', 10, 'A');
  const x = first(T.diagnose(t, { src: 'pc1', dst: '10.0.20.1' }));
  assert.strictEqual(x.code, 'VRF_ISOLATED'); assert.strictEqual(x.vrf.via, 'local');
});

/* ---------- 异常 ---------- */
s.error('qos / ipsec / vrf 字段垃圾：不崩溃', () => {
  const t = f.ipsecTopo(); f.dev(t, 'ra').ipsec.policies.push(null, 'x'); f.dev(t, 'rb').ipsec = 'bad'; f.prt(t, 'ra', 'GE0/0/1').qos = { outbound: { cir: 'abc' } };
  f.dev(t, 'isp').routes = [null, { dest: '1.1.1.0', mask: 24, vrf: {} }];
  const r = T.diagnose(t, { src: 'pa', dst: 'pb', rateKbps: 'x' }); assert.strictEqual(r.ok, true);
});
s.error('xcfg 流策略引用不存在的块：忽略', () => {
  const t = f.office(); f.dev(t, 'r1').xcfg = { ifc: { 'GE0/0/0': [{ t: 'traffic-policy NOPE inbound' }] }, blk: { z: { head: 'traffic classifier X', sub: 'bad' } } };
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.error('随机打乱 300 次不抛异常', () => {
  let seed = 101; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 300; k++) {
    const t = k % 2 ? f.ipsecTopo() : f.office();
    t.devices.forEach((d) => {
      d.ports.forEach((p) => { if (rnd() < 0.1) p.qos = { [rnd() < 0.5 ? 'inbound' : 'outbound']: { cir: Math.floor(rnd() * 3000) } }; if (rnd() < 0.05) p.vrf = ['A', 'B', null][Math.floor(rnd() * 3)]; });
      (d.vlanifs || []).forEach((v) => { if (rnd() < 0.2) v.vrf = ['A', 'B'][Math.floor(rnd() * 2)]; });
      if (d.ipsec && rnd() < 0.3) { const pr = d.ipsec.ikePeers[0]; pr.psk = rnd() < 0.5 ? pr.psk : 'zz'; if (rnd() < 0.2) pr.remoteAddress = '9.9.9.9'; }
    });
    const r = T.diagnose(t, k % 2 ? { src: 'pa', dst: 'pb', rateKbps: 2000 } : { src: 'pc1', dst: '192.168.1.10', rateKbps: 2000 });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
