/* 独立运行样例（不依赖 UI）：node demo.js
 * 在示例拓扑上演示三个模块：正常 + 各类故障。 */
const f = require('./test/fixtures');
const T = require('./diag/troubleshoot');
const K = require('./diag/cfgcheck');
const A = require('./diag/packetanim');

function show(title, r) { console.log(`\n# ${title}\n` + (r.ok ? (r.summary || '') : `错误：${r.error.code} ${r.error.message}`)); }

console.log('======== 排错模式 ========');
show('正常：PC1 → Server', T.diagnose(f.office(), { src: 'PC1', dst: 'Server' }));
const faults = [
  ['接口 down（SW1 上联 shutdown）', (t) => { f.prt(t, 'sw1', 'GE0/0/24').shutdown = true; }],
  ['VLAN 不一致（PC2 接入口划到 VLAN 30）', (t) => { f.prt(t, 'sw1', 'GE0/0/2').vlan = 30; }],
  ['网关缺失（PC1 没配网关）', (t) => { f.prt(t, 'pc1', 'Eth0/0/1').gateway = null; }],
  ['路由缺失（SW2 没缺省路由）', (t) => { f.dev(t, 'sw2').routes = []; }],
  ['ACL 拦截（R1 入方向 deny 10.0.10.0/24）', (t) => {
    const r1 = f.dev(t, 'r1');
    r1.acl.push({ id: 3000, rules: [{ ruleId: 5, action: 'deny', src: '10.0.10.0', srcWildcard: '0.0.0.255' }] });
    r1.aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 3000 });
  }]
];
for (const [name, mut] of faults) {
  const t = f.office(); mut(t);
  const r = T.diagnose(t, { src: name.includes('PC2') ? 'PC2' : 'PC1', dst: 'Server' });
  show(name, r);
  if (r.findings[0]) console.log(`  位置：${r.findings[0].at.hostname} ${r.findings[0].at.portName || ''}\n  建议：${r.findings[0].fix}`);
}
show('异常输入：null 拓扑', T.diagnose(null, {}));

console.log('\n======== 配置体检 ========');
const t = f.hardened();
f.dev(t, 'sw1').aaa.users.push({ name: 'admin', password: 'admin@123' });
f.prt(t, 'r1', 'GE0/0/0').desc = '';
f.dev(t, 'sw2').savedConfig = null;
f.prt(t, 'pc3', 'Eth0/0/1').ip = '10.0.10.10';
f.prt(t, 'sw1', 'GE0/0/3').vlan = 99;
const c = K.check(t);
console.log(`评分 ${c.score}；${JSON.stringify(c.counts)}；${JSON.stringify(c.byCategory)}`);
c.issues.forEach((i) => console.log(`  [${i.severity}] ${i.category} · ${i.hostname} ${i.target || ''}：${i.message}`));

console.log('\n======== 数据包动画 ========');
const pr = (a) => a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type + '@' + ((e.to || e.at || {}).hostname || '')).join('  ')));
let a = A.build(f.office(), { type: 'unicast', src: 'PC1', dst: '192.168.1.10' });
console.log('# 正常转发', JSON.stringify(a.summary)); pr(a);
const t2 = f.office(); f.dev(t2, 'sw2').routes = [];
a = A.build(t2, { type: 'unicast', src: 'PC1', dst: '192.168.1.10' });
console.log('# 某跳丢弃', JSON.stringify({ result: a.summary.result, dropCode: a.summary.dropCode, at: a.summary.dropAt.hostname })); pr(a);
a = A.build(f.office(), { type: 'broadcast', src: 'PC1' });
console.log('# 广播扩散', JSON.stringify({ vlan: a.vlan, reached: a.summary.reached.map((r) => r.hostname), copies: a.summary.copies })); pr(a);
