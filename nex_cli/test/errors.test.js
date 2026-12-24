/* A · 三家报错原文对照表（华为 VRP / H3C Comware / 思科 IOS） */
const { suite } = require('./harness');
const { ER } = require('./setup');
const s = suite('errors 三家报错对照');
const { assert } = s;

s.normal('语法类五种：三家原文齐全', () => {
  ['unrecognized', 'incomplete', 'ambiguous', 'wrong', 'toomany'].forEach((k) => { const x = ER.get(k); ['huawei', 'h3c', 'cisco'].forEach((v) => assert.ok(x[v], k + '/' + v)); });
  assert.strictEqual(ER.get('unrecognized').h3c, "% Unrecognized command found at '^' position.");
  assert.strictEqual(ER.get('unrecognized').cisco, "% Invalid input detected at '^' marker.");
});
s.normal('format 华为：带 ^ 指示行（提示符长度 + 位置）', () => {
  assert.deepStrictEqual(ER.format('wrong', 'huawei', { prompt: '[SW1]', pos: 5 }), ['          ^', "Error: Wrong parameter found at '^' position."]);
});
s.normal('format 思科：incomplete / ambiguous 不带 ^，ambiguous 带原命令', () => {
  assert.deepStrictEqual(ER.format('incomplete', 'cisco', { pos: 3 }), ['% Incomplete command.']);
  assert.deepStrictEqual(ER.format('ambiguous', 'cisco', { line: 'sh i', pos: 3 }), ['% Ambiguous command:  "sh i"']);
});
s.normal('classify：认出三家原文和类别', () => {
  assert.deepStrictEqual(ER.classify("Error: Unrecognized command found at '^' position."), { kind: 'unrecognized', vendor: 'huawei', cat: 'syntax', vars: {} });
  assert.strictEqual(ER.classify("% Wrong parameter found at '^' position.").vendor, 'h3c');
  assert.strictEqual(ER.classify("% Invalid input detected at '^' marker.").vendor, 'cisco');
});
s.normal('classify 抓变量：思科地址重叠、VLAN 自动创建、ACL 不存在', () => {
  assert.deepStrictEqual(ER.classify('% 10.1.1.0 overlaps with GigabitEthernet0/1').vars, { net: '10.1.1.0', 'if': 'GigabitEthernet0/1' });
  assert.strictEqual(ER.classify('% Access VLAN does not exist. Creating vlan 30').vars.vid, '30');
  assert.strictEqual(ER.classify('Error: ACL 3888 does not exist.').vars.acl, '3888');
});
s.normal('convert：一家原文换成另一家（变量照搬）', () => {
  assert.strictEqual(ER.convert("Error: Incomplete command found at '^' position.", 'h3c'), "% Incomplete command found at '^' position.");
  assert.strictEqual(ER.convert('% 10.1.1.0 overlaps with Gi0/1', 'huawei'), 'Error: The specified IP address conflicts with another address.');
  assert.strictEqual(ER.convert('Error: ACL 3000 does not exist.', 'h3c'), 'ACL 3000 does not exist.');
});
s.normal('hint：中文说明和修复建议（变量带进建议）', () => {
  const h = ER.hint('VLAN 20 does not exist.'); assert.strictEqual(h.kind, 'vlan_not_exist'); assert.strictEqual(h.vendor, 'h3c'); assert.match(h.fix, /vlan 20/);
});
s.normal('table：markdown 对照表含三家列，不报错的写「（不报错）」', () => {
  const md = ER.table('markdown'); assert.match(md, /\| 类型 \| 华为 VRP \| H3C Comware \| 思科 IOS \|/); assert.match(md, /（不报错）/);
  assert.ok(ER.table().length >= 25);
});
s.normal('和 xunjiJH 模拟器已用原文逐字一致（src=sim 的条目）', () => {
  const SIM = { huawei: ["Error: Unrecognized command found at '^' position.", "Error: Wrong parameter found at '^' position.", "Error: Incomplete command found at '^' position.", "Error: Too many parameters found at '^' position.", 'Error: The VLAN does not exist.', 'Error: OSPF is not enabled.', 'Error: RIP is not enabled.', 'Error: The IP pool does not exist.', 'Error: IPv6 is not enabled.', 'Error: The default VLAN cannot be deleted.', 'Error: The saved configuration file does not exist.', 'Error: Authentication fail.', 'Error: Connection lost.', 'Error: Can not connect to the remote host.', 'Error: Failed to connect to the remote host.', 'Error: The user is not allowed to use telnet service.', 'Error: The sub-interface is not supported on a layer 2 switch.'],
    h3c: ["% Unrecognized command found at '^' position.", "% Wrong parameter found at '^' position.", "% Incomplete command found at '^' position."], cisco: ["% Invalid input detected at '^' marker.", '% Incomplete command.'] };
  Object.keys(SIM).forEach((v) => SIM[v].forEach((t) => { const c = ER.classify(t); assert.ok(c && c.vendor === v, v + ' 认不出：' + t); }));
});
s.edge('华为老版本 "Error:Incomplete"（冒号后无空格）也认', () => { assert.strictEqual(ER.classify("Error:Incomplete command found at '^' position.").kind, 'incomplete'); });
s.edge('前后空格、回显缩进不影响 classify', () => { assert.strictEqual(ER.classify("   Error: Wrong parameter found at '^' position.  ").kind, 'wrong'); });
s.edge('目标厂商不报这个错：convert 返回 null（思科引用不存在的 ACL）', () => { assert.strictEqual(ER.convert('Error: ACL 3000 does not exist.', 'cisco'), null); assert.deepStrictEqual(ER.format('acl_not_exist', 'cisco', {}), []); });
s.edge('vendorOf：Comware / IOS / 大小写都认，未知按华为', () => { assert.strictEqual(ER.vendorOf('Comware'), 'h3c'); assert.strictEqual(ER.vendorOf('IOS'), 'cisco'); assert.strictEqual(ER.vendorOf('x'), 'huawei'); });
s.edge('每条都有中文说明、修复建议和三家可信度标注', () => { ER.list().forEach((x) => { assert.ok(x.zh && x.fix, x.kind); ['huawei', 'h3c', 'cisco'].forEach((v) => assert.ok(['sim', 'real', 'typical'].includes(x.src[v]), x.kind + v)); }); });
s.error('classify 非报错文本 / null / 数字：返回 null', () => { [null, undefined, 42, '', 'hello', 'Info: done.'].forEach((t) => assert.strictEqual(ER.classify(t), null)); });
s.error('format 未知类别返回空数组；convert 认不出原样返回', () => { assert.deepStrictEqual(ER.format('nope', 'huawei'), []); assert.strictEqual(ER.convert('random text', 'cisco'), 'random text'); });
s.error('随机拼接 300 行：classify 不抛异常，能认出的必为表内类别', () => {
  const kinds = new Set(ER.list().map((x) => x.kind)); const parts = ['Error:', '%', ' Unrecognized', ' command', ' found', " at '^'", ' position.', ' Invalid input', ' marker.', ' VLAN 10', ' does not exist.'];
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 300; i++) { const t = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => parts[Math.floor(rnd() * parts.length)]).join(''); const c = ER.classify(t); if (c) assert.ok(kinds.has(c.kind)); }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
