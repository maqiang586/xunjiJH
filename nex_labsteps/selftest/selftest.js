/* NEX_LABSTEPS 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { strip, codesOf, PLACE } = require('../labsteps_verify.js');
ck('codesOf：取出 <code> 里的命令并去标签', JSON.stringify(codesOf('配置 <code>ospf 1</code> → <code>area 0</code>')) === '["ospf 1","area 0"]');
ck('strip：去掉 HTML、还原 &lt; &gt;', strip('<b>a</b> &lt;R1&gt;') === 'a <R1>');
ck('占位判断：x.x.x.x / 中文 / <> 算占位，完整命令不算', PLACE.test('ospf 1 router-id x.x.x.x') && PLACE.test('network 网段 反掩码') && PLACE.test('<R1>') && !PLACE.test('display ospf peer brief'));
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-'));
const run = (extra, nm) => { let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'labsteps_verify.js'), T, '--out', d, '--name', nm].concat(extra), { encoding: 'utf8', env: process.env, timeout: 900000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); } return { rc, out, j: fs.existsSync(path.join(d, nm + '.json')) ? JSON.parse(fs.readFileSync(path.join(d, nm + '.json'), 'utf8')) : null }; };
const a = run([], 'a'); const j = a.j;
ck('全量运行退出码 0，生成 md / json', a.rc === 0 && !!j, a.out.slice(-200));
ck('每个实验都核对到（labsChecked = labs）', j.summary.labs > 0 && j.summary.labsChecked === j.summary.labs);
ck('每个实验都有 S8 完整度与 S8b 简介弹窗两项', j.labs.every((l) => ['S8 ', 'S8b '].every((k) => j.rows.some((r) => r.lab === l.id && r.check.startsWith(k)))));
ck('八类检查至少出现 S1、S2、S4、S5、S8', ['S1', 'S2', 'S4', 'S5', 'S8'].every((k) => j.byCheck[k] && j.byCheck[k].total > 0), Object.keys(j.byCheck));
ck('每行都有 实验 / 位置 / 检查 / 说明原文 / 实际 / 结果', j.rows.every((r) => r.lab && r.step && r.check && r.said != null && r.actual != null && typeof r.pass === 'boolean'));
ck('汇总与逐行一致', j.summary.checks === j.rows.length && j.summary.pass === j.rows.filter((r) => r.pass).length);
ck('命令逐条表：ok 只有 是 / 否 / 跳过 三种，跳过都写了原因', j.cmdRows.every((r) => r.ok === true || r.ok === false || (r.ok === null && r.where)));
const b = run(['--only', 'ospf'], 'b');
ck('--only 只跑指定实验（ospf）', b.rc === 0 && b.j && b.j.summary.labs === 1 && b.j.rows.every((r) => r.lab === 'ospf'));
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'labsteps_verify.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_LABSTEPS 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_LABSTEPS 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
