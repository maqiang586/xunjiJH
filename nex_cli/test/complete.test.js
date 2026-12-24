/* A · 命令补全：按词补全、缩写展开、? 帮助，三家 */
const { suite } = require('./harness');
const { C, H, HS, HI, X, XS, XI, K, KC, KI, KU } = require('./setup');
const s = suite('complete 命令补全');
const { assert } = s;
const full = (l, c) => { const r = C.expand(l, c); assert.ok(r.ok, l + ' → ' + JSON.stringify(r.error)); return r.full; };
const err = (l, c) => { const r = C.expand(l, c); assert.ok(!r.ok, l + ' 应报错'); return r.error; };

/* ---------- 正常 ---------- */
s.normal('华为缩写展开：dis ip int b / dis cur / sys', () => {
  assert.strictEqual(full('dis ip int b', H), 'display ip interface brief'); assert.strictEqual(full('dis cur', H), 'display current-configuration'); assert.strictEqual(full('sys', H), 'system-view');
});
s.normal('华为接口名缩写：int g0/0/1 → interface GigabitEthernet0/0/1；int vlanif 10', () => {
  assert.strictEqual(full('int g0/0/1', HS), 'interface GigabitEthernet0/0/1'); assert.strictEqual(full('int vlanif 10', HS).toLowerCase(), 'interface vlanif 10');
});
s.normal('华为接口视图：port link-type acc / port def vlan 10 / undo shut', () => {
  assert.strictEqual(full('port link-type acc', HI), 'port link-type access'); assert.strictEqual(full('port def vlan 10', HI), 'port default vlan 10'); assert.strictEqual(full('undo shut', HI), 'undo shutdown');
});
s.normal('华为任意视图都能 display / ping / save', () => {
  assert.strictEqual(full('dis vlan', HI), 'display vlan'); assert.strictEqual(full('ping 1.1.1.1', HS), 'ping 1.1.1.1'); assert.strictEqual(full('dis this', HI), 'display this');
});
s.normal('H3C：port acc vlan 10 / port trunk per vlan all / line vty 0 63 / acl adv 3000', () => {
  assert.strictEqual(full('port acc vlan 10', XI), 'port access vlan 10'); assert.strictEqual(full('port trunk per vlan all', XI), 'port trunk permit vlan all');
  assert.strictEqual(full('line vty 0 63', XS), 'line vty 0 63'); assert.strictEqual(full('acl adv 3000', XS), 'acl advanced 3000');
});
s.normal('H3C 接口名：int g1/0/1 → GigabitEthernet1/0/1；int vlan-int 10', () => {
  assert.strictEqual(full('int g1/0/1', XS), 'interface GigabitEthernet1/0/1'); assert.strictEqual(full('int vlan-int 10', XS), 'interface vlan-interface 10');
});
s.normal('思科：sh ip int br / conf t / en / int fa0/1 / sw mo acc / no shut', () => {
  assert.strictEqual(full('sh ip int br', K), 'show ip interface brief'); assert.strictEqual(full('conf t', K), 'configure terminal'); assert.strictEqual(full('en', KU), 'enable');
  assert.strictEqual(full('int fa0/1', KC), 'interface FastEthernet0/1'); assert.strictEqual(full('sw mo acc', KI), 'switchport mode access'); assert.strictEqual(full('no shut', KI), 'no shutdown');
});
s.normal('思科配置模式 do + 特权命令；特权模式含用户模式命令', () => { assert.strictEqual(full('do sh ip int br', KI), 'do show ip interface brief'); assert.strictEqual(full('ping 8.8.8.8', K), 'ping 8.8.8.8'); });
s.normal('Tab：唯一补全加空格；多个补到公共前缀；再多列出', () => {
  assert.strictEqual(C.complete('dis', H).line, 'display '); assert.strictEqual(C.complete('display cu', H).line, 'display current-configuration ');
  const r = C.complete('port link-type ', HI); assert.strictEqual(r.status, 'list'); assert.ok(r.candidates.some((x) => x.word === 'access'));
  const c2 = C.complete('sh ip int br', K); assert.strictEqual(c2.line, 'sh ip int brief ');
});
s.normal('Tab 补接口名：int g0/0/2 → GigabitEthernet0/0/2；带设备时补本机接口', () => {
  assert.strictEqual(C.complete('int g0/0/2', HS).line, 'int GigabitEthernet0/0/2 ');
  const dev = { vendor: 'Huawei', ports: [{ name: 'Ethernet0/0/1' }, { name: 'Ethernet0/0/2' }], vlanifs: [], cli: { view: 'system-view' } };
  const r = C.complete('int Ethernet0/0/', Object.assign(C.ctxOf(dev))); assert.strictEqual(r.status, 'list'); assert.strictEqual(r.candidates.length, 2);
});
s.normal('Tab 轮换（VRP 连按 Tab）：cycle 0/1 依次给出候选', () => {
  const a = C.complete('display i', H, { cycle: 0 }), b = C.complete('display i', H, { cycle: 1 });
  assert.strictEqual(a.status, 'cycle'); assert.notStrictEqual(a.line, b.line);
});
s.normal('?：行尾空格列下一词（关键字、参数范围、<cr>）；紧跟词列前缀匹配', () => {
  const h = C.help('vlan ', HS); assert.ok(h.items.some((x) => x.word === 'INTEGER<1-4094>'));
  const h2 = C.help('display ', H); assert.ok(h2.items.some((x) => x.word === 'version'));
  const h3 = C.help('display vlan ', H); assert.ok(h3.cr && h3.items.some((x) => x.word === '<cr>'));
  const h4 = C.help('dis', H); assert.ok(h4.items.some((x) => x.word === 'display'));
});
s.normal('出错时给出三家原文（带 ^ 位置）', () => {
  const r = C.expand('dis ip intt', H); const lines = C.errorLines(r, H, { line: 'dis ip intt', prompt: '<SW1>' });
  assert.deepStrictEqual(lines, ['            ^', "Error: Unrecognized command found at '^' position."]);
  const k = C.expand('sh ip intt', K); assert.deepStrictEqual(C.errorLines(k, K, { line: 'sh ip intt', prompt: 'SW1#' }).slice(-1), ["% Invalid input detected at '^' marker."]);
});
s.normal('candidates：当前视图的整条命令清单', () => { const c = C.candidates(HI); assert.ok(c.length > 20 && c.some((x) => x.cmd === 'port link-type access')); });
s.normal('ctxOf：从模拟器设备取厂商和视图', () => {
  assert.deepStrictEqual(Object.assign({}, C.ctxOf({ vendor: 'Cisco', cisco: { mode: 'if' } }), { dev: null }), { vendor: 'cisco', view: 'if', dev: null });
  assert.strictEqual(C.ctxOf({ vendor: 'H3C', cli: { view: 'x-cwuser' } }).view, 'luser');
});

/* ---------- 边界 ---------- */
s.edge('完全相同的关键字优先于更长的同前缀词（ip 与 ipv6）', () => { assert.strictEqual(full('ip address 10.0.0.1 24', HI), 'ip address 10.0.0.1 24'); });
s.edge('VLAN 号范围：vlan 4094 可以、vlan 4095 / 0 报 wrong 且标 range', () => {
  assert.strictEqual(full('vlan 4094', HS), 'vlan 4094'); const e = err('vlan 4095', HS); assert.strictEqual(e.kind, 'wrong'); assert.strictEqual(e.range, true); assert.strictEqual(err('vlan 0', HS).kind, 'wrong');
});
s.edge('掩码：长度 0~32 和点分掩码都认，33 / 非连续掩码不认', () => {
  assert.ok(C.expand('ip address 10.0.0.1 255.255.255.0', HI).ok); assert.ok(C.expand('ip address 10.0.0.1 32', HI).ok);
  assert.ok(!C.expand('ip address 10.0.0.1 33', HI).ok); assert.ok(!C.expand('ip address 10.0.0.1 255.0.255.0', HI).ok);
});
s.edge('IP 地址校验：256 段不认', () => { assert.ok(!C.expand('ping 1.2.3.256', H).ok); });
s.edge('接口名分开写（interface g 0/0/1）也认', () => { assert.strictEqual(full('interface g 0/0/1', HS), 'interface GigabitEthernet0/0/1'); });
s.edge('带设备时校验接口存在（Loopback / Vlanif 等虚接口不查）', () => {
  const dev = { vendor: 'Huawei', ports: [{ name: 'GigabitEthernet0/0/1' }], vlanifs: [], cli: { view: 'system-view' } };
  assert.ok(C.expand('int g0/0/1', C.ctxOf(dev)).ok); const e = C.expand('int g0/0/9', C.ctxOf(dev)); assert.ok(!e.ok && e.error.noIf);
  assert.ok(C.expand('int loopback 0', C.ctxOf(dev)).ok || C.expand('interface LoopBack0', C.ctxOf(dev)).ok);
});
s.edge('大小写不敏感；多余空格不影响', () => { assert.strictEqual(full('  DIS   IP  INT  B ', H), 'display ip interface brief'); });
s.edge('空行：expand 报 incomplete；Tab 列出全部；? 列出全部', () => {
  assert.strictEqual(err('', H).kind, 'incomplete'); assert.strictEqual(C.complete('', H).status, 'list'); assert.ok(C.help('', H).items.length > 5);
});
s.edge('undo / no 后面跟命令前缀就算完整（undo vlan 10、no ip address）', () => { assert.ok(C.expand('undo vlan 10', HS).ok); assert.ok(C.expand('no ip address', KI).ok); });
s.edge('add 自定义命令立即可补全；reset 后回到基础集', () => {
  C.add('huawei', 'system', 'nex-test-cmd {alpha|beta}', '测试'); assert.strictEqual(full('nex-test alp', HS), 'nex-test-cmd alpha');
});
s.edge('只有基础集（命令库都没装）时也能用', () => {
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
  ['errors.js', 'complete.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../cli', f), 'utf8'), ctx));
  const r = vm.runInContext("NEX_CLI.complete.expand('dis ip int b', { vendor: 'huawei', view: 'user' })", ctx);
  assert.strictEqual(r.full, 'display ip interface brief');
});

s.edge('并入命令表后，VLAN 范围和掩码校验仍然有效（具体命令按上下文推参数类型）', () => {
  const tmp = { vendor: 'huawei', view: 'system' }; C.addConcrete('huawei', 'system', 'vlan 77', ''); C.addConcrete('huawei', 'interface', 'ip address 10.9.9.1 24', '');
  assert.ok(!C.expand('vlan 4095', tmp).ok); assert.ok(!C.expand('ip address 10.0.0.1 33', HI).ok); assert.ok(!C.expand('ip address 10.0.0.1 255.0.255.0', HI).ok);
});

/* ---------- 异常 ---------- */
s.error('乱码 / null / 超长输入不抛异常', () => {
  [null, undefined, 123, '\u0000\u0001', 'x'.repeat(5000), '? ? ?', '[]{}<>|'].forEach((l) => { C.expand(l, H); C.complete(l, H); C.help(l, H); });
  assert.strictEqual(C.expand('xyzzy', H).error.kind, 'unrecognized');
});
s.error('未知厂商 / 视图：按华为、用户视图兜底，不崩溃', () => { assert.ok(C.expand('dis ver', { vendor: 'juniper', view: 'nope' }) !== null); assert.ok(C.candidates({}).length > 0); });
s.error('随机 500 条输入：结果结构完整、不抛异常', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const words = ['dis', 'ip', 'int', 'b', 'vlan', '10', 'port', 'link-type', 'acc', 'sh', 'conf', 't', 'g0/0/1', '1.1.1.1', 'undo', 'no', 'xx', '4096', '255.255.255.0'];
  const ctxs = [H, HS, HI, X, XS, XI, K, KC, KI];
  for (let i = 0; i < 500; i++) {
    const line = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => words[Math.floor(rnd() * words.length)]).join(' ') + (rnd() < 0.3 ? ' ' : '');
    const c = ctxs[Math.floor(rnd() * ctxs.length)];
    const e = C.expand(line, c); assert.ok(e.ok ? typeof e.full === 'string' : ['unrecognized', 'ambiguous', 'incomplete', 'wrong', 'toomany'].includes(e.error.kind));
    const t = C.complete(line, c); assert.ok(typeof t.line === 'string');
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
