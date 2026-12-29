/* NEX_CMDCOVER 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> <仓库根> [实验核对 json] */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const REPO = path.resolve(process.argv[3]); const LR = process.argv[4] ? path.resolve(process.argv[4]) : '';
const R = []; const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { keyOf, literals, kindOf } = require('../cmd_coverage.js');
const k = (s) => keyOf(s).join(' ');
ck('keyOf：全关键字命令取全部（display ip interface brief）', k('display ip interface brief') === 'display ip interface brief', k('display ip interface brief'));
ck('keyOf：遇到参数停（ip address <ip> <掩码> → ip address）', k('ip address <ip> <掩码>') === 'ip address');
ck('keyOf：几选一写成分组（mode lacp|manual）', /mode \(\?:lacp\|manual\)/.test(k('mode lacp|manual')), k('mode lacp|manual'));
ck('keyOf：「A / B」两种写法取第一种', k('display ospf peer / display ospf peer brief') === 'display ospf peer', k('display ospf peer / display ospf peer brief'));
ck('literals：取出字符串并带行号', (() => { const l = literals("a\nx('display vlan');\ny(\"ping 1.1.1.1\")"); return l.length === 2 && l[0].s === 'display vlan' && l[0].line === 2; })());
ck('kindOf：cmd_gap / cmd_ext 判识别扫描，checklist.json 判清单，其余判功能测试', kindOf('test/cmd_gap.js') === 'recog' && kindOf('x/checklist.json') === 'checklist' && kindOf('test/r4_acl_nat.js') === 'func');
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
const run = (extra, name) => { let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'cmd_coverage.js'), T, '--repo', REPO, '--out', d, '--name', name].concat(extra), { encoding: 'utf8', env: process.env, timeout: 300000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); } return { rc, out, j: fs.existsSync(path.join(d, name + '.json')) ? JSON.parse(fs.readFileSync(path.join(d, name + '.json'), 'utf8')) : null }; };
const full = run(LR ? ['--labreport', LR] : [], 'full'); const j = full.j;
ck('运行退出码 0，生成 md / json / csv', full.rc === 0 && j && fs.existsSync(path.join(d, 'full.csv')), full.out.slice(-200));
ck('合计 = 已覆盖 + 部分 + 未覆盖 = 行数', j.totals.total === j.rows.length && j.totals.covered + j.totals.partial + j.totals.uncovered === j.totals.total);
ck('每行状态只取三种之一；已覆盖 / 部分覆盖都有证据（文件:行 或 LABLIB 位置）', j.rows.every((r) => ['covered', 'partial', 'uncovered'].includes(r.status) && (r.status === 'uncovered' ? !r.evidence : !!r.evidence)));
ck('缺口 = 部分 + 未覆盖，按优先级排序且未覆盖排在前', j.gaps.length === j.totals.partial + j.totals.uncovered && j.gaps.findIndex((g) => g.status === 'partial') >= j.gaps.filter((g) => g.status === 'uncovered').length && j.gaps.every((g) => g.suggest));
ck('盘点条数 = CMDLIB 三个库按「厂商 + 写法」去重', j.rows.length > 400 && new Set(j.rows.map((r) => r.vendor + '|' + r.cmd.toLowerCase())).size === j.rows.length);
// 反例 1：加一个功能测试源，写一条原本未覆盖的命令 → 该命令应变为已覆盖
const target = j.rows.find((r) => r.status === 'uncovered' && !r.generic);
const fsrc = path.join(d, 'fake_func'); fs.mkdirSync(fsrc); fs.writeFileSync(path.join(fsrc, 'fake_test.js'), `exec(dev, ${JSON.stringify(target.cmd.split(' / ')[0].replace(/<[^>]*>/g, 'X'))});\n`);
const j2 = run((LR ? ['--labreport', LR] : []).concat(['--src', fsrc]), 'f2').j;
const t2 = j2.rows.find((r) => r.vendor === target.vendor && r.cmd === target.cmd);
ck(`反例：功能测试里加「${target.cmd}」→ 变为已覆盖，未覆盖总数减少`, t2 && t2.status === 'covered' && j2.totals.uncovered < j.totals.uncovered, t2 && t2.status);
// 反例 2：同一命令只放进识别扫描源 → 部分覆盖
const rsrc = path.join(d, 'fake_recog'); fs.mkdirSync(rsrc); fs.writeFileSync(path.join(rsrc, 'cmd_ext.js'), fs.readFileSync(path.join(fsrc, 'fake_test.js')));
const j3 = run((LR ? ['--labreport', LR] : []).concat(['--src', rsrc]), 'f3').j;
const t3 = j3.rows.find((r) => r.vendor === target.vendor && r.cmd === target.cmd);
ck('反例：只放进识别扫描（cmd_ext.js）→ 部分覆盖', t3 && t3.status === 'partial', t3 && t3.status);
// 反例 3：不给实验核对报告 → LABLIB 命令只能算部分覆盖，已覆盖数不增
const j4 = run([], 'f4').j;
ck('反例：不给实验核对报告 → 已覆盖不多于给报告时', j4.totals.covered <= j.totals.covered);
const bad = run([], 'f5'); let rc5 = 0; try { cp.execFileSync('node', [path.join(ROOT, 'cmd_coverage.js'), path.join(d, 'nope.html'), '--repo', REPO, '--out', d], { stdio: 'pipe' }); } catch (e) { rc5 = e.status; }
ck('反例：页面文件不存在 → 退出码 2', rc5 === 2);
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_CMDCOVER 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_CMDCOVER 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
