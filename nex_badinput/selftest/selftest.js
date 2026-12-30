/* NEX_BADINPUT 自测（小哈 2026-12-30）。用法：node selftest/selftest.js [网络设备模拟器.html]（给了页面才跑矩阵部分） */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = process.argv[2] ? path.resolve(process.argv[2]) : null; const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const B = require('../badinput.js'); const CASES = require('../fixtures/cases.js');
CASES.forEach((c) => {
  const t0 = Date.now(); let r, err = null; try { r = B.classify(c.text); } catch (e) { err = e.message; }
  const miss = r ? (c.expect.codes || []).filter((k) => !r.codes.includes(k)) : [], extra = r ? (c.expect.not || []).filter((k) => r.codes.includes(k)) : [];
  ck(`${c.id} ${c.desc}`, !err && !miss.length && !extra.length && r.reconcile.lines && r.reconcile.eol && r.reconcile.evidence && Date.now() - t0 < 5000, err || ('代码 ' + r.codes.join(',') + (miss.length ? ' 缺 ' + miss : '') + (extra.length ? ' 多 ' + extra : '') + ' 对账 ' + JSON.stringify(r.reconcile)));
});
const a = B.classify(CASES.find((c) => c.id === 'N7').text);
ck('证据：NUL 给出行号、位置与转义片段（\\0）', a.anomalies[0].evidence[0].line > 0 && /\\0/.test(a.anomalies[0].evidence[0].raw));
ck('确定性：同一输入两次结果 JSON 相同', CASES.every((c) => JSON.stringify(B.classify(c.text)) === JSON.stringify(B.classify(c.text))));
ck('Buffer 输入与字符串结果一致（代码相同）', JSON.stringify(B.classify(Buffer.from(CASES[0].text, 'utf8')).codes) === JSON.stringify(B.classify(CASES[0].text).codes));
const many = B.classify('"\n'.repeat(500), { evidence: 20 }).anomalies.find((x) => x.code === 'UNBALANCED_QUOTE');
ck('证据上限：500 处只留 20 条，omitted 480，count 500', many.count === 500 && many.evidence.length === 20 && many.omitted === 480);
ck('不改输入：classify 前后字符串相同', (() => { const t = CASES.find((c) => c.id === 'N24').text; const t2 = t.slice(); B.classify(t); return t === t2; })());
const nz = B.normalize('\ufeffa\r\nb\u0000c\u001b[31md\r');
ck('normalize：去 BOM、统一 LF、去 NUL 与 ANSI，并列出改动', nz.text === 'a\nbcd\n' && nz.changes.length === 4, JSON.stringify(nz));
ck('严重程度表覆盖全部代码', CASES.every((c) => B.classify(c.text).codes.every((k) => B.SEV[k])));
if (T) {
  const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bi-'));
  let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'matrix.js'), T, '--out', d, '--name', 'a'], { encoding: 'utf8', env: process.env, timeout: 900000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
  const j = rc === 0 ? JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8')) : null;
  ck('矩阵：运行退出码 0', rc === 0, out.slice(-300));
  if (j) {
    ck('矩阵：每个样例 × 5 个解析器都有结果', j.rows.length === j.cases.length * 5);
    ck('矩阵：没有任何解析器抛异常', j.rows.every((r) => r.status === 'ok'), j.rows.filter((r) => r.status !== 'ok').map((r) => r.id + r.parser + r.error).join('；'));
    ck('矩阵：没有挂起（每格 < 30 秒）', j.rows.every((r) => r.ms < 30000));
    ck('矩阵：每格两遍结果相同（确定性）', j.rows.every((r) => r.deterministic));
    ck('矩阵：汇总与逐项一致', j.summary.tests === j.tests.length && j.summary.pass === j.tests.filter((t) => t.pass).length);
    ck('矩阵：既有已覆盖样例（C1–C4）单列', j.cases.filter((c) => c.covered).length === 4);
  }
  let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'matrix.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
  ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
  ck('只读：被测页面 sha256 不变', sha(T) === h0);
}
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_BADINPUT 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + (T || '（未给，只跑离线样例）'), `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_BADINPUT 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
