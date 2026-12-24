/* 第二批 · ACL 缺省动作与引擎一致为 deny（回程 ACL 基线不变：包仍查回程） */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const A = require('../diag/packetanim');
const s = suite('acl 缺省 deny');
const { assert } = s;
function onlyHttp(t) {
  const r1 = f.dev(t, 'r1');
  r1.acl.push({ id: 3100, rules: [{ ruleId: 5, action: 'permit', proto: 'tcp', dport: { op: 'eq', a: 80 } }] });
  r1.aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 3100 });
  return t;
}
s.normal('未命中任何规则：缺省 deny（不传 aclDefault）', () => {
  const x = T.diagnose(onlyHttp(f.office()), { src: 'pc1', dst: '192.168.1.10' }).findings[0];
  assert.strictEqual(x.code, 'ACL_DENY'); assert.strictEqual(x.acl.implicit, true); assert.match(x.message, /缺省 deny/);
});
s.normal('命中 permit：放行（http），回程仍查接口 ACL（基线不变）', () => {
  const r = T.diagnose(onlyHttp(f.office()), { src: 'pc1', dst: '192.168.1.10', service: 'http', return: false });
  assert.strictEqual(r.reachable, true);
});
s.normal('动画默认同样按 deny，不再依赖集成层补参数', () => {
  const a = A.build(onlyHttp(f.office()), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(a.summary.dropCode, 'ACL_DENY');
});
s.edge('显式 aclDefault:permit 仍可用（向后兼容）', () => {
  assert.strictEqual(T.diagnose(onlyHttp(f.office()), { src: 'pc1', dst: '192.168.1.10' }, { aclDefault: 'permit' }).reachable, true);
  assert.strictEqual(A.build(onlyHttp(f.office()), { type: 'unicast', src: 'pc1', dst: '192.168.1.10' }, { aclDefault: 'permit' }).summary.result, 'delivered');
});
s.edge('绑定了不存在的 ACL：放行（与引擎一致）', () => {
  const t = f.office(); f.dev(t, 'r1').aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 9999 });
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.error('aclDefault 传非法值：按 deny 处理，不崩溃', () => {
  const r = T.diagnose(onlyHttp(f.office()), { src: 'pc1', dst: '192.168.1.10' }, { aclDefault: 123 });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.findings[0].code, 'ACL_DENY');
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
