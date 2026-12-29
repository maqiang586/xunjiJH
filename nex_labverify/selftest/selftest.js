/* NEX_LABVERIFY 自测（小哈 2026-12-29）：测本模块本身。用法：node selftest/selftest.js <网络设备模拟器.html> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]);
const E = require('../expect.js'); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const run = (a) => { try { return { rc: 0, out: cp.execFileSync('node', [path.join(ROOT, 'lab_verify.js'), ...a], { encoding: 'utf8', env: process.env, timeout: 900000 }) }; } catch (e) { return { rc: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; } };
// 1 预期表格式
const ids = Object.keys(E);
ck('预期表：32 个实验都有条目（含只写 skip 的）', ids.length === 32, ids.length);
const bad = []; ids.forEach((id) => ['pre', 'post'].forEach((ph) => (E[id][ph] || []).forEach((c, i) => { const [h, cmd, exp, goal] = c; const okExp = exp === 'ok' || exp === 'fail' || (exp && (exp.re || exp.nre)); if (!h || !cmd || !okExp || !goal) bad.push(id + '.' + ph + i); if (exp && exp.re) try { new RegExp(exp.re); } catch (x) { bad.push(id + ' 正则错'); } })));
ck('预期表：每条检查都有 设备 / 命令 / 预期 / 目标原文，正则可编译', !bad.length, bad);
ck('预期表：没有检查项的实验都写了不核对原因', ids.every((id) => (E[id].pre || []).length + (E[id].post || []).length > 0 || (E[id].skip || []).length), ids.filter((id) => !((E[id].pre || []).length + (E[id].post || []).length) && !(E[id].skip || []).length));
// 2 实际跑
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-'));
let r = run([T, '--out', d, '--name', 'a', '--repeat', '2']); const j = JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8'));
ck('全量运行退出码 0，生成 md 与 json', r.rc === 0 && fs.existsSync(path.join(d, 'a.md')), r.out.slice(-200));
ck('页面实验 id 与预期表一一对应（32 个，没有多也没有少）', j.coverage.length === 32 && j.coverage.every((c) => c.inExpect), j.coverage.filter((c) => !c.inExpect).map((c) => c.id));
ck('每行都有 实验 / 阶段 / 设备 / 命令 / 预期 / 实际 / 结果', j.rows.every((x) => x.lab && x.phase && x.cmd && x.expect && x.actual != null && typeof x.pass === 'boolean'));
ck('失败行都写了可能原因', j.rows.every((x) => x.pass || x.cause), j.rows.filter((x) => !x.pass && !x.cause).map((x) => x.lab));
ck('有成品配置的实验都记了「套用成品配置」一行', j.coverage.filter((c) => c.hasAnswer).every((c) => j.rows.some((x) => x.lab === c.id && x.phase === '套用成品配置')));
ck('排错实验（fault-*）都有「套用前不通」检查', j.coverage.filter((c) => /^fault-/.test(c.id)).every((c) => j.rows.some((x) => x.lab === c.id && x.phase === '套用前' && x.expect === '不通')));
ck('重复 2 次结果一致', j.stable === true);
ck('汇总数字与逐行一致', j.summary.checks === j.rows.length && j.summary.pass === j.rows.filter((x) => x.pass).length);
// 3 反例
fs.writeFileSync(path.join(d, 'expect_bad.js'), '');
r = run([T, '--out', d, '--name', 'b', '--only', 'no-such-lab']); const jb = JSON.parse(fs.readFileSync(path.join(d, 'b.json'), 'utf8'));
ck('反例：不存在的实验 id → 记一行失败（预期表里的实验 id 在页面找不到），不崩溃', r.rc === 0 && jb.rows.length === 1 && !jb.rows[0].pass && /找不到/.test(jb.rows[0].cause));
r = run([path.join(d, 'nope.html'), '--out', d, '--name', 'c']);
ck('反例：页面文件不存在 → 退出码 2 并给出原因', r.rc === 2 && /运行失败/.test(r.out), r.out.slice(-200));
// 判定函数的反例：把一条已通过的 ping 预期改成相反，必须变成失败
const tmpE = path.join(d, 'flip'); fs.mkdirSync(tmpE); fs.copyFileSync(path.join(ROOT, 'lab_verify.js'), path.join(tmpE, 'lab_verify.js'));
const F = JSON.parse(JSON.stringify(E)); F.static.post[0][2] = 'fail'; F.trunk.post[0][2] = { re: 'ZZZ_NEVER' };
fs.writeFileSync(path.join(tmpE, 'expect.js'), 'module.exports=' + JSON.stringify(F));
try { cp.execFileSync('node', [path.join(tmpE, 'lab_verify.js'), T, '--out', d, '--name', 'f', '--only', 'static,trunk'], { encoding: 'utf8', env: process.env }); } catch (x) {}
const jf = JSON.parse(fs.readFileSync(path.join(d, 'f.json'), 'utf8'));
ck('反例：把 static 的「通」改成「不通」、trunk 改成不可能的正则 → 两条都判失败', jf.rows.filter((x) => x.phase === '套用后' && ((x.lab === 'static' && /ping/.test(x.cmd) && x.expect === '不通') || (x.lab === 'trunk'))).every((x) => !x.pass) && jf.rows.some((x) => x.lab === 'trunk' && !x.pass));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_LABVERIFY 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_LABVERIFY 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
