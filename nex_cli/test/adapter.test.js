/* A · 接入 xunjiJH：命令表并入、Tab / ? / 展开 的设备级接口 */
const { suite } = require('./harness');
const fs = require('fs'), path = require('path');
const { C, A } = require('./setup');
const s = suite('adapter 接入模拟器');
const { assert } = s;
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'repo_lib', 'cmd_gap.json'), 'utf8'));
let n = null; const load = () => { if (n == null) n = A.loadGapTable(rows); return n; };
const hw = { vendor: 'Huawei', ports: [{ name: 'GigabitEthernet0/0/1' }, { name: 'GigabitEthernet0/0/2' }], vlanifs: [{ vlanId: 10 }], cli: { view: 'user-view' } };
const sys = Object.assign({}, hw, { cli: { view: 'system-view' } });
const cs = { vendor: 'Cisco', ports: [{ name: 'GigabitEthernet1/0/1' }], vlanifs: [], cisco: { mode: 'priv' } };
const h3 = { vendor: 'H3C', ports: [{ name: 'GigabitEthernet1/0/1' }], vlanifs: [], cli: { view: 'system-view' } };

s.normal('743 条命令表并入（不支持的 1 条跳过）', () => { assert.strictEqual(load(), 742); });
s.normal('并入后模拟器支持的命令都能补全（display lldp neighbor brief / clock datetime …）', () => {
  assert.ok(C.expand('dis lldp nei b', { vendor: 'huawei', view: 'user' }).ok);
  assert.ok(C.expand('show spanning-tree summary', { vendor: 'cisco', view: 'priv' }).ok);
});
s.normal('tab(dev, value)：唯一补全；n>0 轮换', () => {
  assert.strictEqual(A.tab(hw, 'dis cur').value, 'dis current-configuration ');
  const a = A.tab(hw, 'display i', 1), b = A.tab(hw, 'display i', 2); assert.strictEqual(a.status, 'cycle'); assert.notStrictEqual(a.value, b.value);
});
s.normal('help(dev, value)：打印行对齐、含说明；出错给该厂商原文', () => {
  const l = A.help(sys, 'vlan '); assert.ok(l.some((x) => /INTEGER<1-4094>/.test(x)));
  assert.deepStrictEqual(A.help(cs, 'show xyz').slice(-1), ["% Invalid input detected at '^' marker."]);
});
s.normal('expand(dev, value)：三家缩写展开', () => {
  assert.strictEqual(A.expand(sys, 'int g0/0/2').full, 'interface GigabitEthernet0/0/2');
  assert.strictEqual(A.expand(cs, 'sh ip int br').full, 'show ip interface brief');
  assert.strictEqual(A.expand(h3, 'vl 20').full, 'vlan 20');
});
s.normal('candidatesFor(dev)：字符串数组，参数位留空格（可直接替换 14_input 的候选）', () => {
  const c = A.candidatesFor(sys); assert.ok(c.length > 30 && c.includes('vlan ') && c.every((x) => typeof x === 'string'));
});
s.edge('设备上没有的接口：expand 报 wrong 并给原文', () => { const r = A.expand(sys, 'interface g0/0/9'); assert.strictEqual(r.ok, false); assert.match(r.lines.join('\n'), /Wrong parameter/); });
s.edge('VIEW_MAP 覆盖命令表里出现的全部视图名', () => { const miss = [...new Set(rows.map((r) => r['视图']))].filter((v) => !A.VIEW_MAP[v]); assert.deepStrictEqual(miss, []); });
s.edge('loadGapTable 重复调用不重复计数、不出错', () => { assert.strictEqual(A.loadGapTable(rows), 742); assert.ok(C.expand('dis ip int b', { vendor: 'huawei', view: 'user' }).ok); });
s.error('loadGapTable 垃圾输入返回 0', () => { assert.strictEqual(A.loadGapTable(null), 0); assert.strictEqual(A.loadGapTable([{ 厂商: '?' }, 5, null]), 0); });
s.error('设备对象缺字段：按华为用户视图兜底', () => { assert.ok(A.expand({}, 'dis ver').ok); assert.ok(Array.isArray(A.candidatesFor(null))); });
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
