/* 第三批 · 动态路由表（OSPF / RIP / BGP 由引擎写进 dev.routes）：优先级、最长匹配、递归、出接口名 */
const { suite } = require('./harness');
const f = require('./fixtures');
const T = require('../diag/troubleshoot');
const s = suite('routing 动态路由表');
const { assert } = s;
const first = (r) => r.findings[0];
const at = (r, h) => r.path.find((p) => p.hostname === h);

s.normal('OSPF 学到的缺省路由：可达，路径标 via=ospf 并带路由信息', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [{ dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2', proto: 'OSPF', pre: 10, cost: 2 }];
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(at(r, 'SW2').via, 'ospf'); assert.strictEqual(at(r, 'SW2').route.proto, 'ospf');
});
s.normal('RIP 路由：via=rip', () => {
  const t = f.office(); f.dev(t, 'r1').routes = [{ dest: '10.0.0.0', mask: 8, nextHop: '10.0.30.1', proto: 'RIP', pre: 100 }];
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(r.back.events.find((e) => e.type === 'l3' && e.from.hostname === 'R1').via, 'rip');
});
s.normal('同前缀比优先级：OSPF(10) 胜过静态(60)', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.99', proto: 'Static', pre: 60 },
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2', proto: 'OSPF', pre: 10 }];
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.normal('同前缀比优先级：静态改成 5 后走静态（黑洞）→ 不通', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.99', proto: 'Static', pre: 5 },
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2', proto: 'OSPF', pre: 10 }];
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' })).code, 'HOST_UNREACHABLE');
});
s.normal('最长前缀优先于优先级', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [
    { dest: '192.168.1.0', mask: 24, nextHop: '10.0.30.2', proto: 'RIP', pre: 100 },
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.99', proto: 'Static', pre: 1 }];
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(at(r, 'SW2').via, 'rip');
});
s.normal('路由递归：下一跳不在直连网段，按路由表再查一次', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [
    { dest: '192.168.1.0', mask: 24, nextHop: '172.31.0.1', proto: 'BGP', pre: 255 },
    { dest: '172.31.0.0', mask: 16, nextHop: '10.0.30.2', proto: 'Static', pre: 60 }];
  const r = T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' });
  assert.strictEqual(r.reachable, true); assert.strictEqual(at(r, 'SW2').via, 'bgp'); assert.strictEqual(at(r, 'SW2').nextHop, '10.0.30.2');
});
s.normal('最优路由下一跳不可达：不回退到次优（与引擎一致），报 NO_ROUTE 并带路由', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [
    { dest: '0.0.0.0', mask: 0, nextHop: '172.20.0.1', proto: 'OSPF', pre: 10 },
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2', proto: 'Static', pre: 60 }];
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'NO_ROUTE'); assert.strictEqual(x.route.proto, 'ospf'); assert.match(x.message, /OSPF/);
});
s.normal('指定出接口名的路由：按名字选出接口', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [{ dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2', ifaceName: 'Vlanif30', proto: 'Static' }];
  assert.strictEqual(at(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }), 'SW2').egress, 'Vlanif30');
});
s.normal('二层交换机（l2only）的 Vlanif 不能当网关', () => {
  const t = f.office(); f.dev(t, 'sw2').l2only = true;
  const x = first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }));
  assert.strictEqual(x.code, 'NO_ROUTE'); assert.strictEqual(x.at.hostname, 'SW2');
});

s.edge('IPv6 路由不参与 IPv4 选路', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [{ family: 'v6', dest: '::', prefix: 0, nextHop: 'fe80::1' }];
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' })).code, 'NO_ROUTE');
});
s.edge('pre 缺省按 0', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2' },
    { dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.99', pre: 1 }];
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});
s.edge('递归互指不会死循环（最多 4 层）', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [
    { dest: '192.168.1.0', mask: 24, nextHop: '172.16.0.1' },
    { dest: '172.16.0.0', mask: 16, nextHop: '172.17.0.1' },
    { dest: '172.17.0.0', mask: 16, nextHop: '172.16.0.1' }];
  assert.strictEqual(first(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' })).code, 'NO_ROUTE');
});
s.edge('掩码写点分十进制的动态路由', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = [{ dest: '0.0.0.0', mask: '0.0.0.0', nextHop: '10.0.30.2', proto: 'OSPF' }];
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).reachable, true);
});

s.error('routes 非数组 / 含 null / 字段垃圾：不崩溃', () => {
  const t = f.office(); f.dev(t, 'sw2').routes = 'x';
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).ok, true);
  f.dev(t, 'sw2').routes = [null, { dest: 5 }, { dest: '1.1.1.0', mask: 'zz' }, { dest: '0.0.0.0', mask: 0, nextHop: {}, pre: 'a', proto: 7 }];
  assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).ok, true);
});
s.error('随机路由表 200 次不抛异常', () => {
  let seed = 31; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const nhs = ['10.0.30.2', '10.0.30.1', '10.0.30.99', '172.16.0.1', null, 'x'];
  for (let k = 0; k < 200; k++) {
    const t = f.office();
    ['sw2', 'r1'].forEach((id) => { f.dev(t, id).routes = Array.from({ length: Math.floor(rnd() * 4) }, () => ({ dest: ['0.0.0.0', '10.0.0.0', '192.168.1.0', '172.16.0.0'][Math.floor(rnd() * 4)], mask: [0, 8, 16, 24][Math.floor(rnd() * 4)], nextHop: nhs[Math.floor(rnd() * nhs.length)], proto: ['OSPF', 'RIP', 'Static', 'BGP'][Math.floor(rnd() * 4)], pre: Math.floor(rnd() * 200) })); });
    assert.strictEqual(T.diagnose(t, { src: 'pc1', dst: '192.168.1.10' }).ok, true);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
