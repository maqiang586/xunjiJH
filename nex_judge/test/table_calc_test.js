/* 运行：node --expose-gc nex_tables/test/table_calc_test.js（不加 --expose-gc 也能跑，只是内存一栏不准）
 * NEX_TABLES 验收（第 2 批 R16 表项老化 / 容量 / 规模）：纯 Node，不依赖页面；规模测量写到 test/scale_report.json */
const T = require('../table_calc.js'); const fs = require('fs');
const R = []; const ok = (n, c, x) => R.push([n, !!c, x || '']);

/* ---------- 老化配置校验 ---------- */
ok('正常：三家 MAC 缺省老化 300 s，ARP 华为/H3C 1200 s、思科 14400 s', ['huawei', 'h3c', 'cisco'].every((v) => T.DEFAULTS[v].macAging === 300) && T.DEFAULTS.huawei.arpAging === 1200 && T.DEFAULTS.h3c.arpAging === 1200 && T.DEFAULTS.cisco.arpAging === 14400);
ok('边界：MAC 老化 10 与 1000000 合法，9 与 1000001 越界', T.checkAging('huawei', 'mac', 10).ok && T.checkAging('cisco', 'mac', 1000000).ok && T.checkAging('huawei', 'mac', 9).error === 'E_RANGE' && T.checkAging('h3c', 'mac', 1000001).error === 'E_RANGE');
ok('边界：不老化 —— 华为/思科 0，H3C no-aging（H3C 给 0 越界）', T.checkAging('huawei', 'mac', 0).never && T.checkAging('cisco', 'mac', 0).never && T.checkAging('h3c', 'mac', 'no-aging').never && T.checkAging('h3c', 'mac', 0).error === 'E_RANGE');
ok('正常：H3C ARP 按分钟输入（20 → 1200 s），1–1440 之外越界', T.checkAging('h3c', 'arp', 20).seconds === 1200 && T.checkAging('h3c', 'arp', 0).error === 'E_RANGE' && T.checkAging('h3c', 'arp', 1441).error === 'E_RANGE');
ok('边界：华为 ARP 60–86400，59 越界；思科 arp timeout 0 = 不老化', T.checkAging('huawei', 'arp', 60).ok && T.checkAging('huawei', 'arp', 59).error === 'E_RANGE' && T.checkAging('cisco', 'arp', 0).never);
ok('异常：非整数 / 字符串 / 未知表类型', T.checkAging('huawei', 'mac', 30.5).error === 'E_TYPE' && T.checkAging('huawei', 'arp', 'x').error === 'E_TYPE' && T.checkAging('huawei', 'nd', 300).error === 'E_KIND');
ok('正常：厂商名宽松识别（Comware→h3c、IOS→cisco、未知→huawei）', T.vendorOf('Comware') === 'h3c' && T.vendorOf('IOS-XE') === 'cisco' && T.vendorOf('') === 'huawei');

/* ---------- 老化到期（虚拟秒） ---------- */
ok('边界：300 s 老化 —— 299 s 在、300 s 到期；剩余时间随之减少', !T.expired(0, 300, 299) && T.expired(0, 300, 300) && T.remaining(100, 300, 250) === 150);
ok('边界：aging=0 永不到期，剩余 Infinity', !T.expired(0, 0, 1e9) && T.remaining(0, 0, 5) === Infinity);
{
  const t = new T.Table({ aging: 300 });
  t.learn('a', { port: 'P1' }, 0); t.learn('b', { port: 'P1' }, 100); t.learn('s', { port: 'P2', static: true }, 0);
  t.learn('a', { port: 'P1' }, 250); // 刷新
  ok('正常：刷新后从新时间起算（a 在 250 刷新，到 549 仍在）', t.lookup('a', 549) && !t.lookup('b', 400));
  ok('正常：age() 删除到期动态项，静态项不老化', t.age(10000) === 1 && t.lookup('s', 1e9) && t.count().total === 1 && t.count().static === 1);
  const m = new T.Table({ aging: 300 }); m.learn('x', { port: 'P1' }, 0); const mv = m.learn('x', { port: 'P2' }, 10);
  ok('正常：MAC 漂移（同 MAC 换口）→ move，端口计数随之迁移', mv.action === 'move' && m.byPort('P1') === 0 && m.byPort('P2') === 1);
  ok('正常：已老化的地址再学到算新学（不是刷新）', m.learn('x', { port: 'P2' }, 400).action === 'new');
}

/* ---------- 容量上限与满表行为 ---------- */
{
  const t = new T.Table({ capacity: 3, aging: 300 });
  ['a', 'b', 'c'].forEach((k, i) => t.learn(k, { port: 'P1' }, i));
  const r = t.learn('d', { port: 'P1' }, 10);
  ok('边界：容量 3 满表后第 4 条不学（no-learn），记 FULL 告警', !r.ok && r.reason === 'FULL' && t.count().total === 3 && t.alarms[0].reason === 'FULL');
  ok('正常：满表时已有地址仍可刷新', t.learn('a', { port: 'P1' }, 11).action === 'refresh');
  ok('正常：老化腾出空间后可再学（满表时先尝试老化）', t.learn('d', { port: 'P1' }, 400).ok && t.count().total === 1);
  const l = new T.Table({ capacity: 2, aging: 0, full: 'lru' });
  l.learn('a', { port: 'P1' }, 0); l.learn('b', { port: 'P1' }, 1); l.learn('a', { port: 'P1' }, 2);
  const e = l.learn('c', { port: 'P1' }, 3);
  ok('对照：lru 策略淘汰最久未刷新的 b（a 刚刷新过）', e.ok && e.evicted === 'b' && l.lookup('a', 3) && !l.lookup('b', 3));
  const s = new T.Table({ capacity: 1, aging: 0, full: 'lru' }); s.learn('st', { port: 'P1', static: true }, 0);
  ok('边界：表里只剩静态项时 lru 也不淘汰静态，新地址 FULL', s.learn('n', { port: 'P1' }, 1).reason === 'FULL' && s.lookup('st', 1));
  const z = new T.Table({ capacity: 0 });
  ok('边界：容量 0 一条都学不进', z.learn('a', { port: 'P1' }, 0).reason === 'FULL');
}
/* ---------- 端口学习上限（mac-limit 式） ---------- */
{
  const t = new T.Table({ aging: 300, portLimit: { P1: 2 } });
  t.learn('a', { port: 'P1', vlan: 10 }, 0); t.learn('b', { port: 'P1', vlan: 10 }, 0);
  const r = t.learn('c', { port: 'P1', vlan: 10 }, 0);
  ok('边界：P1 上限 2，第 3 个 MAC → PORT_LIMIT，缺省丢弃', !r.ok && r.reason === 'PORT_LIMIT' && r.action === 'discard' && t.byPort('P1') === 2);
  ok('正常：其他端口不受影响', t.learn('d', { port: 'P2' }, 0).ok);
  ok('正常：漂移进已满端口同样受限，原端口条目不变', t.learn('d', { port: 'P1' }, 1).reason === 'PORT_LIMIT' && t.lookup('d', 1).port === 'P2');
  ok('正常：P1 有条目老化后可再学', t.learn('c', { port: 'P1' }, 300).ok);
  const f = new T.Table({ portLimit: { P1: 0 }, limitAction: 'forward' });
  ok('边界：上限 0 + forward：不学习但转发（forward-no-learn）', f.learn('a', { port: 'P1' }, 0).action === 'forward-no-learn');
  ok('正常：告警文案带端口与地址，标注 inferred', /P1/.test(T.alarmText('huawei', t.alarms[0]).text) && T.alarmText('cisco', t.alarms[0]).basis === 'inferred');
  ok('正常：remove 后端口计数减少（a、b 已在 300 s 老化，只剩 c）', t.remove('c') && t.byPort('P1') === 0 && !t.remove('zz'));
}
/* ---------- 路由表最长匹配 ---------- */
{
  const rt = new T.RouteTable({ capacity: 4 });
  rt.add('0.0.0.0', 0, 'def'); rt.add('10.0.0.0', 8, 'r8'); rt.add('10.1.0.0', 16, 'r16'); rt.add('10.1.2.0', 24, 'r24');
  ok('正常：最长匹配 10.1.2.3→/24，10.1.9.9→/16，10.9.9.9→/8，8.8.8.8→缺省', rt.lookup('10.1.2.3').route === 'r24' && rt.lookup('10.1.9.9').route === 'r16' && rt.lookup('10.9.9.9').route === 'r8' && rt.lookup('8.8.8.8').route === 'def');
  ok('边界：容量 4 满后新前缀 FULL，同前缀替换仍可', rt.add('192.168.0.0', 16, 'x').reason === 'FULL' && rt.add('10.1.2.0', 24, 'r24b').action === 'replace');
  ok('正常：删掉 /24 后回落到 /16', rt.remove('10.1.2.0', 24) && rt.lookup('10.1.2.3').route === 'r16');
  ok('边界：/32 主机路由与 255.255.255.255', rt.add('1.1.1.1', 32, 'h').ok && rt.lookup('1.1.1.1').len === 32 && rt.lookup('255.255.255.255').route === 'def');
  ok('异常：非法前缀 / 掩码长度 / 查询地址', rt.add('10.0.0', 8, 'x').reason === 'E_PREFIX' && rt.add('10.0.0.0', 33, 'x').reason === 'E_PREFIX' && rt.add('300.0.0.0', 8, 'x').reason === 'E_PREFIX' && rt.lookup('abc') === null);
  const e = new T.RouteTable(); ok('边界：空路由表查不到', e.lookup('1.2.3.4') === null);
}
/* ---------- 生成确定性 ---------- */
ok('正常：生成器确定性（同种子相同、MAC 不重复、单播）', JSON.stringify(T.genMac(500, 3)) === JSON.stringify(T.genMac(500, 3)) && new Set(T.genMac(50000, 1).map((x) => x.key)).size === 50000 && T.genMac(10, 1).every((x) => parseInt(x.key.slice(0, 2), 16) % 2 === 0));
ok('正常：路由生成 50k 条互不相同（含缺省）', (() => { const r = T.genRoutes(50000, 1); return r.length === 50000 && new Set(r.map((x) => x.pfx + '/' + x.len)).size === 50000; })());

/* ---------- 规模 1k / 10k / 50k ---------- */
const report = [];
for (const kind of ['mac', 'arp', 'route']) for (const n of [1000, 10000, 50000]) {
  const b = T.bench(kind, n, { seed: 1, samples: 2000 }); report.push(b);
  ok(`规模：${kind} ${n} 条全部插入、抽查无错（${b.correct} 对 / ${b.mismatches} 错）`, b.inserted === n && b.mismatches === 0 && b.correct > 0, JSON.stringify(b));
}
{
  // 50k 满表 + 老化行为：容量 50000，满后再学 1000 条全被拒；虚拟时钟过 300 s 全部老化
  const t = new T.Table({ capacity: 50000, aging: 300 }); const d = T.genMac(51000, 5);
  let rej = 0; d.forEach((x, i) => { if (!t.learn(x.key, x, i < 50000 ? 0 : 1).ok) rej++; });
  ok('规模：50k 容量满表后再学 1000 条全部拒绝（no-learn）', rej === 1000 && t.count().total === 50000);
  ok('规模：虚拟时间到 300 s 时 50k 条一次老化清空', t.age(300) === 50000 && t.count().total === 0);
}
const out = report.map((b) => ({ 表: b.kind, 条数: b.n, 插入: b.inserted, 建表ms: b.buildMs, 查询次数: b.lookups, 查询ms: b.lookupMs, 抽查正确: b.correct, 抽查错误: b.mismatches, 堆增量MB: b.heapMeasured ? b.heapDeltaMB : '未测(需 --expose-gc)' }));
fs.writeFileSync(__dirname + '/scale_report.json', JSON.stringify({ 说明: '本沙箱 Node ' + process.version + ' 单次测量值，仅供量级参考，不是真机数据', 结果: out }, null, 1));
console.table(out);
let n = 0; R.forEach(([k, c, x]) => { console.log((c ? '✔ ' : '✘ ') + k + (c || !x ? '' : '  ← ' + x)); if (c) n++; });
console.log(`NEX_TABLES 表项老化容量：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
