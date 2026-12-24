/* 第六批 · 排错补三类故障：BGP 邻居未建立、MPLS 标签分发异常、802.1X 认证失败 */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const s = suite('faults6 BGP/MPLS/802.1X');
const { assert } = s;
const first = (r) => r.findings[0];
const bgp = (t, id) => f.dev(t, id).xcfg.bgp;
const bgpErr = (t) => first(T.diagnose(f.bgpBreak(t), { src: 'pa', dst: 'pb' }));
const dx = (t) => T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
const codes = (r) => r.findings.map((x) => x.code);

/* ---------- BGP ---------- */
s.normal('EBGP 正常：两端 Established，互通', () => {
  assert.strictEqual(T.diagnose(f.bgpTopo(), { src: 'pa', dst: 'pb' }).reachable, true);
  assert.ok(T.bgpView(f.bgpTopo()).sessions.every((x) => x.state === 'Established' && x.ebgp === true));
});
s.normal('peer AS 写错 → BGP_PEER_DOWN / AS_MISMATCH，带状态机与修复建议', () => {
  const t = f.bgpTopo(); bgp(t, 'r1').peers['12.0.0.2'].as = 300;
  const x = bgpErr(t);
  assert.strictEqual(x.code, 'BGP_PEER_DOWN'); assert.strictEqual(x.bgp.reason, 'AS_MISMATCH'); assert.strictEqual(x.bgp.state, 'Idle');
  assert.deepStrictEqual(x.bgp.fsm.map((y) => y.state), ['Idle', 'Connect', 'OpenSent', 'Idle']); assert.match(x.fix, /as-number/);
});
s.normal('对端没配反向 peer → NO_BACK_PEER（停在 Active）', () => {
  const t = f.bgpTopo(); bgp(t, 'r2').peers = {};
  const x = bgpErr(t); assert.strictEqual(x.bgp.reason, 'NO_BACK_PEER'); assert.strictEqual(x.bgp.state, 'Active');
});
s.normal('对端没启用 BGP → PEER_NO_BGP', () => {
  const t = f.bgpTopo(); delete f.dev(t, 'r2').xcfg.bgp;
  assert.strictEqual(bgpErr(t).bgp.reason, 'PEER_NO_BGP');
});
s.normal('EBGP 用 LoopBack 建邻居没配 ebgp-max-hop → EBGP_MULTIHOP', () => {
  const t = f.bgpTopo();
  bgp(t, 'r1').peers = { '2.2.2.2': { as: 200, connectIf: 'LoopBack0' } }; bgp(t, 'r2').peers = { '1.1.1.1': { as: 100, connectIf: 'LoopBack0' } };
  f.dev(t, 'r1').routes.push({ dest: '2.2.2.2', mask: 32, nextHop: '12.0.0.2' }); f.dev(t, 'r2').routes.push({ dest: '1.1.1.1', mask: 32, nextHop: '12.0.0.1' });
  const x = bgpErr(t); assert.strictEqual(x.bgp.reason, 'EBGP_MULTIHOP'); assert.match(x.fix, /ebgp-max-hop/);
});
s.normal('LoopBack 建邻居缺 connect-interface → SOURCE_MISMATCH', () => {
  const t = f.bgpTopo();
  bgp(t, 'r1').peers = { '2.2.2.2': { as: 200, multihop: 2 } }; bgp(t, 'r2').peers = { '1.1.1.1': { as: 100, multihop: 2, connectIf: 'LoopBack0' } };
  f.dev(t, 'r1').routes.push({ dest: '2.2.2.2', mask: 32, nextHop: '12.0.0.2' }); f.dev(t, 'r2').routes.push({ dest: '1.1.1.1', mask: 32, nextHop: '12.0.0.1' });
  const v = T.bgpView(t).sessions.find((x) => x.hostname === 'R1');
  assert.strictEqual(v.reason, 'SOURCE_MISMATCH'); assert.strictEqual(v.source, '12.0.0.1'); assert.match(v.fix, /connect-interface/);
});
s.normal('认证密码不一致 → PASSWORD_MISMATCH', () => {
  const t = f.bgpTopo(); bgp(t, 'r1').peers['12.0.0.2'].password = 'a1'; bgp(t, 'r2').peers['12.0.0.1'].password = 'b2';
  assert.strictEqual(bgpErr(t).bgp.reason, 'PASSWORD_MISMATCH');
});
s.normal('TCP 179 被 ACL 拦 → PEER_UNREACHABLE，带内层 ACL 原因', () => {
  const t = f.bgpTopo(); const r2 = f.dev(t, 'r2');
  r2.acl.push({ id: 3000, rules: [{ ruleId: 5, action: 'deny', proto: 'tcp', dport: { op: 'eq', a: 179 } }, { ruleId: 10, action: 'permit' }] });
  r2.aclBindings.push({ aclId: 3000, portId: f.prt(t, 'r2', 'GE0/0/1').id, direction: 'inbound' });
  const x = bgpErr(t); assert.strictEqual(x.bgp.reason, 'PEER_UNREACHABLE'); assert.strictEqual(x.bgp.inner.code, 'ACL_DENY');
});

/* ---------- MPLS ---------- */
s.normal('MPLS 正常（lsp-trigger all）：PE1 压标签、P 倒数第二跳弹出，无问题', () => {
  const r = T.diagnose(f.mplsTopo(), { src: 'pa', dst: 'pb' });
  assert.strictEqual(r.findings.length, 0);
  const l = r.mpls.lsps[0]; assert.strictEqual(l.ingress, 'PE1'); assert.strictEqual(l.egress, 'PE2');
  assert.deepStrictEqual(l.ops.map((o) => o.op + '@' + o.hostname), ['push@PE1', 'pop@P']); assert.strictEqual(l.ops[0].label, l.ops[1].inLabel);
});
s.normal('缺省 lsp-trigger host、目的是 /24 → MPLS_LABEL_MISSING / FEC_NOT_HOST（warn，仍可达）', () => {
  const t = f.mplsTopo(); t.devices.forEach((d) => { if (d.mpls) d.mpls.lspTrigger = 'host'; });
  const r = T.diagnose(t, { src: 'pa', dst: 'pb', return: false });
  assert.strictEqual(r.reachable, true); assert.strictEqual(first(r).code, 'MPLS_LABEL_MISSING'); assert.strictEqual(first(r).severity, 'warn'); assert.match(first(r).fix, /lsp-trigger all/);
});
s.normal('P 的接口没开 mpls ldp → MPLS_LDP_DOWN / IF_LDP_OFF，指到接口', () => {
  const t = f.mplsTopo(); f.prt(t, 'p', 'GE0/0/1').mpls.ldp = false;
  const x = first(T.diagnose(t, { src: 'pa', dst: 'pb', return: false }));
  assert.strictEqual(x.code, 'MPLS_LDP_DOWN'); assert.strictEqual(x.mpls.reason, 'IF_LDP_OFF'); assert.strictEqual(x.at.hostname, 'P'); assert.strictEqual(x.at.portName, 'GE0/0/1');
});
s.normal('到对端 LSR ID 没路由 → LSR_ID_UNREACHABLE', () => {
  const t = f.mplsTopo(); f.dev(t, 'pe1').routes = f.dev(t, 'pe1').routes.filter((r) => r.dest !== '2.2.2.2');
  assert.strictEqual(first(T.diagnose(t, { src: 'pa', dst: 'pb', return: false })).mpls.reason, 'LSR_ID_UNREACHABLE');
});
s.normal('query.mpls=required 时 MPLS 问题算 error，不可达', () => {
  const t = f.mplsTopo(); f.dev(t, 'pe2').mpls.lsrId = null;
  const r = T.diagnose(t, { src: 'pa', dst: 'pb', mpls: 'required' });
  assert.strictEqual(r.reachable, false); assert.strictEqual(first(r).mpls.reason, 'NO_LSR_ID'); assert.strictEqual(first(r).severity, 'error');
});

/* ---------- 802.1X ---------- */
s.normal('802.1X 正常：RADIUS 认证通过，可达', () => { assert.strictEqual(dx(f.dot1xTopo()).reachable, true); });
s.normal('终端没开客户端 → DOT1X_AUTH_FAIL / NO_SUPPLICANT，丢在接入口', () => {
  const t = f.dot1xTopo(); delete f.dev(t, 'pc1').dot1x;
  const x = first(dx(t)); assert.strictEqual(x.code, 'DOT1X_AUTH_FAIL'); assert.strictEqual(x.dot1x.reason, 'NO_SUPPLICANT'); assert.strictEqual(x.at.hostname, 'SW1'); assert.strictEqual(x.at.portName, 'GE0/0/1');
});
s.normal('共享密钥不一致 → KEY_MISMATCH', () => {
  const t = f.dot1xTopo(); f.dev(t, 'srv').radius.clients[0].key = 'other';
  const x = first(dx(t)); assert.strictEqual(x.dot1x.reason, 'KEY_MISMATCH'); assert.match(x.fix, /shared-key/);
});
s.normal('密码错 → BAD_CREDENTIAL；用户不存在 → USER_NOT_FOUND', () => {
  const t = f.dot1xTopo(); f.dev(t, 'pc1').dot1x.password = 'x'; assert.strictEqual(first(dx(t)).dot1x.reason, 'BAD_CREDENTIAL');
  const u = f.dot1xTopo(); f.dev(u, 'pc1').dot1x.user = 'bob'; assert.strictEqual(first(dx(u)).dot1x.reason, 'USER_NOT_FOUND');
});
s.normal('交换机到 RADIUS 不通 → RADIUS_UNREACHABLE；服务器没加 NAS → NAS_NOT_CLIENT', () => {
  const t = f.dot1xTopo(); f.dev(t, 'sw1').routes = []; assert.strictEqual(first(dx(t)).dot1x.reason, 'RADIUS_UNREACHABLE');
  const u = f.dot1xTopo(); f.dev(u, 'srv').radius.clients = []; assert.strictEqual(first(dx(u)).dot1x.reason, 'NAS_NOT_CLIENT');
});

/* ---------- 边界 ---------- */
s.edge('BGP 在路由还在时不误报（邻居断但目的有静态路由）', () => {
  const t = f.bgpTopo(); bgp(t, 'r1').peers['12.0.0.2'].as = 300;
  assert.strictEqual(T.diagnose(t, { src: 'pa', dst: 'pb' }).reachable, true);
});
s.edge('BGP Router ID 相同 → RID_CONFLICT；密码写在配置行里也能识别', () => {
  const t = f.bgpTopo(); bgp(t, 'r2').rid = '1.1.1.1'; assert.strictEqual(T.bgpView(t).sessions[0].reason, 'RID_CONFLICT');
  const u = f.bgpTopo(); f.dev(u, 'r1').xcfg.g = [{ t: 'peer 12.0.0.2 password cipher abc' }];
  assert.strictEqual(T.bgpView(u).sessions[0].reason, 'PASSWORD_MISMATCH');
});
s.edge('只有一跳 MPLS（PE1-P 之外的设备没开）：不报，不压标签', () => {
  const t = f.mplsTopo(); delete f.dev(t, 'pe2').mpls; delete f.dev(t, 'p').mpls;
  const r = T.diagnose(t, { src: 'pa', dst: 'pb' }); assert.strictEqual(r.findings.length, 0); assert.strictEqual(r.mpls.lsps.length, 0);
});
s.edge('MPLS 配置行写法（mpls lsr-id / mpls / mpls ldp / 接口 mpls、mpls ldp）', () => {
  const t = f.mplsTopo();
  t.devices.filter((d) => d.mpls).forEach((d) => {
    const id = d.mpls.lsrId; delete d.mpls; d.xcfg = { g: [{ t: 'mpls lsr-id ' + id }, { t: 'mpls' }, { t: 'mpls ldp' }, { t: 'lsp-trigger all' }], ifc: {} };
    d.ports.forEach((p) => { if (p.mpls) { delete p.mpls; d.xcfg.ifc[p.name] = [{ t: 'mpls' }, { t: 'mpls ldp' }]; } });
  });
  const r = T.diagnose(t, { src: 'pa', dst: 'pb' }); assert.strictEqual(r.findings.length, 0); assert.strictEqual(r.mpls.lsps.length, 2);
});
s.edge('目的是 LoopBack /32：缺省 host 触发也有标签', () => {
  const t = f.mplsTopo(); t.devices.forEach((d) => { if (d.mpls) d.mpls.lspTrigger = 'host'; });
  const r = T.diagnose(t, { src: 'pe1', dst: '3.3.3.3', return: false });
  assert.strictEqual(r.findings.length, 0); assert.strictEqual(r.mpls.lsps[0].fec, '3.3.3.3');
});
s.edge('802.1X 全局没开：接口配置不生效，不需要认证', () => {
  const t = f.dot1xTopo(); f.dev(t, 'sw1').dot1x.enabled = false; delete f.dev(t, 'pc1').dot1x;
  assert.strictEqual(dx(t).reachable, true);
});
s.edge('本地认证（authMode local）+ service-type', () => {
  const t = f.dot1xTopo(); const sw = f.dev(t, 'sw1'); sw.dot1x.authMode = 'local'; sw.aaa.users = [{ name: 'alice', password: 'Alice@123', serviceType: '8021x' }];
  assert.strictEqual(dx(t).reachable, true);
  sw.aaa.users[0].serviceType = 'telnet'; assert.strictEqual(first(dx(t)).dot1x.reason, 'SERVICE_TYPE');
});
s.edge('目的终端在未授权口上：回程报 DOT1X_AUTH_FAIL（回程）', () => {
  const t = f.dot1xTopo(); delete f.dev(t, 'pc1').dot1x;
  const r = T.diagnose(t, { src: 'srv', dst: 'PC1' });
  assert.strictEqual(first(r).code, 'DOT1X_AUTH_FAIL'); assert.strictEqual(first(r).direction, 'return');
});

/* ---------- 异常 ---------- */
s.error('bgp / mpls / dot1x 字段垃圾：不崩溃', () => {
  const t = f.bgpTopo(); bgp(t, 'r1').peers = { x: null, '9.9.9.9': 5 }; f.dev(t, 'r2').xcfg.bgp = 'bad';
  assert.strictEqual(T.diagnose(f.bgpBreak(t), { src: 'pa', dst: 'pb' }).ok, true); assert.strictEqual(T.bgpView(t).ok, true);
  const m = f.mplsTopo(); f.dev(m, 'p').mpls = 'x'; f.prt(m, 'pe1', 'GE0/0/1').mpls = 7;
  assert.strictEqual(T.diagnose(m, { src: 'pa', dst: 'pb' }).ok, true);
  const d = f.dot1xTopo(); f.dev(d, 'sw1').dot1x = { enabled: true, radius: 'q' }; f.dev(d, 'pc1').dot1x = 'y';
  assert.strictEqual(dx(d).ok, true);
});
s.error('bgpView 空拓扑 / 无 BGP 设备：sessions 为空', () => {
  assert.deepStrictEqual(T.bgpView({ devices: [], cables: [] }).sessions, []); assert.deepStrictEqual(T.bgpView(f.office()).sessions, []);
});
s.error('随机打乱 300 次不抛异常', () => {
  let seed = 131; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 300; k++) {
    const kind = k % 3, t = [f.bgpTopo, f.mplsTopo, f.dot1xTopo][kind]();
    t.devices.forEach((d) => {
      if (d.xcfg && d.xcfg.bgp && rnd() < 0.3) { const ip = Object.keys(d.xcfg.bgp.peers)[0]; d.xcfg.bgp.peers[ip].as = [100, 200, 300][Math.floor(rnd() * 3)]; if (rnd() < 0.2) d.xcfg.bgp.rid = '1.1.1.1'; }
      if (d.mpls && rnd() < 0.3) { d.mpls.ldp = rnd() < 0.5; if (rnd() < 0.2) d.mpls.lsrId = null; d.mpls.lspTrigger = rnd() < 0.5 ? 'host' : 'all'; }
      if (d.radius && rnd() < 0.3) d.radius.clients = []; if (d.dot1x && rnd() < 0.2) d.dot1x = { user: 'alice', password: rnd() < 0.5 ? 'x' : 'Alice@123' };
    });
    t.cables.forEach((c) => { if (rnd() < 0.05) c.fault = true; });
    if (kind === 0 && rnd() < 0.5) f.bgpBreak(t);
    const r = T.diagnose(t, kind === 2 ? { src: 'pc1', dst: '192.168.1.10' } : { src: 'pa', dst: 'pb', mpls: rnd() < 0.3 ? 'required' : undefined });
    assert.strictEqual(r.ok, true, JSON.stringify(r.error));
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
