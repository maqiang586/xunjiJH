/* NEX_BADINPUT · 异常输入 × 既有解析器 矩阵（小哈 2026-12-30）
 * 对 fixtures/cases.js 的每个样例，依次喂给：
 *   P1 NEX_BADINPUT.classify（本批预检）   P2 NEX_ASAMARK.inspectFile（第 1 批标记清单）
 *   P3 NE.CfgCheck.checkText（既有 R8 自检）  P4 NE.Import.parse（既有配置解析）  P5 NE.Import.applyConfigText（既有导入，先清空画布）
 * 每个调用记：结果 ok / 抛异常（原文）/ 超时，耗时，结果摘要；每个样例跑两遍比对摘要（确定性）。
 * 再判「有没有给出提示」：与正常导出 B0 的问题数比，异常样例的问题数没有增加 = 静默（记录为发现，不算自测失败）。
 * 用法：node matrix.js <网络设备模拟器.html> [--out out] [--name badinput_report] [--timeout 秒]
 * 整个矩阵在子进程里跑，超时即判挂起并报告最后开始的样例。需要 jsdom（NODE_PATH）。只读。 */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out'))); const name = opt('name', 'badinput_report');
const TO = (+opt('timeout', 600)) * 1000;
const HANG_MS = 30000, SLOW_MS = 3000;   // 超过 30 秒判挂起（自测失败）；超过 3 秒只记为「慢」（发现）

if (process.env.NEX_BADINPUT_CHILD) { child(); } else parent();

function parent() {
  if (!fs.existsSync(target)) { console.error('运行失败：页面文件不存在 ' + target); process.exit(2); }
  const r = cp.spawnSync(process.execPath, [__filename, target], { env: Object.assign({}, process.env, { NEX_BADINPUT_CHILD: '1' }), encoding: 'utf8', timeout: TO, maxBuffer: 256 * 1024 * 1024 });
  const prog = String(r.stderr || '').split('\n').filter((l) => l.startsWith('@start ')).pop();
  if (r.error || r.status !== 0) { console.error('运行失败：' + (r.error && r.error.code === 'ETIMEDOUT' ? '矩阵超时（挂起），最后开始：' + (prog || '?') : '子进程退出码 ' + r.status + ' ' + String(r.stderr).slice(-600))); process.exit(2); }
  const data = JSON.parse(r.stdout);
  report(data);
}

function summarize(P, out) {
  if (P === 'P1') return { status: out.status, codes: out.codes, lines: out.lines.total, reconcile: out.reconcile, problems: out.anomalies.filter((a) => a.severity !== 'info').length };
  if (P === 'P2') { const d = out.devices; return { devices: d.length, families: d.map((x) => x.result.family).join(','), codes: [...new Set([].concat(...d.map((x) => x.result.issues.map((i) => i.code))))].sort(), problems: d.reduce((a, x) => a + x.result.issues.filter((i) => i.severity !== 'info').length, 0) }; }
  if (P === 'P3') { const d = out.devices || []; return { ok: out.ok, devices: d.length, vendors: d.map((x) => x.vendor).join(','), issues: d.reduce((a, x) => a + x.issues.length, 0), problems: d.reduce((a, x) => a + x.issues.length, 0) }; }
  if (P === 'P4') return { headered: out.headered, blocks: out.blocks.length, hosts: out.blocks.map((b) => b.hostname || '(无)').join(','), lines: out.blocks.reduce((a, b) => a + b.lines.length, 0), topoDevices: out.topo && out.topo.devices ? out.topo.devices.length : 0, topoCables: out.topo && out.topo.cables ? out.topo.cables.length : 0, problems: null };
  if (P === 'P5') { const R = out.results || []; const fails = R.reduce((a, x) => a + (x.failed || []).length + (x.unknown || []).length + (x.skip ? 1 : 0), 0); return { ok: out.ok, created: out.created, wires: out.wires, results: R.map((x) => `${x.hostname}:${x.applied}/${x.total}${(x.failed || []).length ? ' 失败' + x.failed.length : ''}${(x.unknown || []).length ? ' 未知' + x.unknown.length : ''}${x.skip ? ' 跳过' : ''}`).join('；'), warnings: (out.warnings || []).length, message: String(out.message || '').slice(0, 160), problems: fails + (out.warnings || []).length + (out.ok ? 0 : 1) }; }
}

function child() {
  const { JSDOM, VirtualConsole } = require('jsdom');
  const B = require('./badinput.js'); const A = require('../nex_asamark/asamark.js'); const CASES = require('./fixtures/cases.js');
  const vc = new VirtualConsole(); vc.on('jsdomError', () => {});
  const dom = new JSDOM(fs.readFileSync(target, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } });
  setTimeout(() => {
    const NE = dom.window.NE;
    const P = {
      P1: (t) => B.classify(t), P2: (t) => A.inspectFile(t), P3: (t) => NE.CfgCheck.checkText(t), P4: (t) => NE.Import.parse(t),
      P5: (t) => { NE.UI.clearAll(); return NE.Import.applyConfigText(t, {}); }
    };
    const rows = [];
    for (const c of CASES) for (const k of Object.keys(P)) {
      const runs = [];
      for (let rep = 0; rep < 2; rep++) {
        process.stderr.write(`@start ${c.id} ${k} ${rep}\n`);
        const t0 = Date.now(); let st = 'ok', err = null, sum = null;
        try { sum = summarize(k, P[k](c.text)); } catch (e) { st = 'throw'; err = (e && e.name ? e.name + ': ' : '') + (e && e.message || String(e)); }
        runs.push({ st, err, sum, ms: Date.now() - t0 });
      }
      const same = JSON.stringify([runs[0].st, runs[0].err, runs[0].sum]) === JSON.stringify([runs[1].st, runs[1].err, runs[1].sum]);
      rows.push({ id: c.id, parser: k, status: runs[0].st, error: runs[0].err, summary: runs[0].sum, ms: Math.max(runs[0].ms, runs[1].ms), deterministic: same });
    }
    process.stdout.write(JSON.stringify({ target, cases: CASES.map((c) => ({ id: c.id, desc: c.desc, covered: c.covered || '', expect: c.expect })), rows }));
    process.exit(0);
  }, 1600);
}

function report(data) {
  const B = require('./badinput.js'); const CASES = require('./fixtures/cases.js');
  const PN = { P1: '本批预检 classify', P2: '第 1 批 ASAMARK', P3: 'R8 自检 CfgCheck', P4: '导入解析 Import.parse', P5: '导入执行 applyConfigText' };
  const base = {}; data.rows.filter((r) => r.id === 'B0').forEach((r) => { base[r.parser] = r.summary; });
  const tests = [], findings = [];
  data.rows.forEach((r) => {
    tests.push({ id: r.id, parser: r.parser, check: '不崩溃', pass: r.status === 'ok', actual: r.status === 'ok' ? 'ok' : '抛异常：' + r.error });
    tests.push({ id: r.id, parser: r.parser, check: '不挂起（< ' + HANG_MS + ' ms）', pass: r.ms < HANG_MS, actual: r.ms + ' ms' });
    if (r.ms >= SLOW_MS) findings.push({ id: r.id, parser: r.parser, kind: '慢（≥ ' + SLOW_MS + ' ms）', detail: r.ms + ' ms', desc: (data.cases.find((x) => x.id === r.id) || {}).desc });
    tests.push({ id: r.id, parser: r.parser, check: '两遍结果相同', pass: r.deterministic, actual: r.deterministic ? '相同' : '不同' });
    const c = data.cases.find((x) => x.id === r.id); const cls = B.classify(CASES.find((x) => x.id === r.id).text);
    if (r.status !== 'ok') findings.push({ id: r.id, parser: r.parser, kind: '抛异常', detail: r.error, desc: c.desc });
    else if (r.id !== 'B0' && cls.status !== 'ok' && r.parser !== 'P1' && r.summary && base[r.parser] && (r.summary.problems == null || r.summary.problems <= base[r.parser].problems)) {
      const strip = (o) => { const x = Object.assign({}, o); delete x.problems; return JSON.stringify(x); };
      const same = strip(r.summary) === strip(base[r.parser]);
      findings.push({ id: r.id, parser: r.parser, kind: same ? '容忍（结果与正常导出相同，无提示）' : '静默（结果与正常导出不同，且没多给提示）', detail: JSON.stringify(r.summary).slice(0, 220), desc: c.desc });
    }
    if (r.parser === 'P5' && r.status === 'ok' && r.summary.ok && cls.status === 'error') findings.push({ id: r.id, parser: r.parser, kind: '严重异常输入仍报导入成功', detail: r.summary.message || r.summary.results, desc: c.desc });
  });
  // P1 期望代码
  data.cases.forEach((c) => { const r = B.classify(CASES.find((x) => x.id === c.id).text); const miss = (c.expect.codes || []).filter((k) => !r.codes.includes(k)), extra = (c.expect.not || []).filter((k) => r.codes.includes(k)); tests.push({ id: c.id, parser: 'P1', check: '预检代码符合预期', pass: !miss.length && !extra.length, actual: r.codes.join(',') + (miss.length ? ' 缺 ' + miss.join(',') : '') + (extra.length ? ' 多 ' + extra.join(',') : '') }); tests.push({ id: c.id, parser: 'P1', check: '计数对账', pass: r.reconcile.lines && r.reconcile.eol && r.reconcile.evidence, actual: JSON.stringify(r.reconcile) }); });
  const S = { cases: data.cases.length, covered: data.cases.filter((c) => c.covered).length, added: data.cases.filter((c) => !c.covered && c.id !== 'B0').length, calls: data.rows.length * 2, tests: tests.length, pass: tests.filter((t) => t.pass).length, fail: tests.filter((t) => !t.pass).length, findings: findings.length, throws: findings.filter((f) => f.kind === '抛异常').length, silent: findings.filter((f) => /^静默/.test(f.kind)).length, tolerated: findings.filter((f) => /^容忍/.test(f.kind)).length, slow: findings.filter((f) => /^慢/.test(f.kind)).length };
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 异常输入 × 解析器矩阵', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${data.target}`, `- 样例 ${S.cases}（对照基准 1、既有已覆盖 ${S.covered}、本批新增 ${S.added}）× 解析器 5，每格跑 2 遍，共 ${S.calls} 次调用`, `- 检查 ${S.tests} 项，通过 ${S.pass}，失败 ${S.fail}；发现 ${S.findings} 条（抛异常 ${S.throws}、静默且结果不同 ${S.silent}、容忍且结果相同 ${S.tolerated}、慢 ${S.slow}）`, '',
    '## 发现（只记录未修）', '', '| 样例 | 说明 | 解析器 | 类别 | 证据 |', '|---|---|---|---|---|'].concat(findings.map((f) => `| ${f.id} | ${cell(f.desc)} | ${PN[f.parser]} | ${f.kind} | ${cell(f.detail)} |`))
    .concat(['', '## 矩阵', '', '| 样例 | 说明 | 既有覆盖 | 解析器 | 结果 | 耗时 ms | 确定 | 摘要 |', '|---|---|---|---|---|---|---|---|']).concat(data.rows.map((r) => { const c = data.cases.find((x) => x.id === r.id); return `| ${r.id} | ${cell(c.desc)} | ${cell(c.covered || '本批新增')} | ${PN[r.parser]} | ${r.status === 'ok' ? 'ok' : '抛异常：' + cell(r.error)} | ${r.ms} | ${r.deterministic ? '是' : '否'} | ${cell(JSON.stringify(r.summary))} |`; }))
    .concat(['', '## 失败的检查', '', '| 样例 | 解析器 | 检查 | 实际 |', '|---|---|---|---|']).concat(tests.filter((t) => !t.pass).map((t) => `| ${t.id} | ${PN[t.parser]} | ${t.check} | ${cell(t.actual)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md); fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target: data.target, summary: S, findings, tests, rows: data.rows, cases: data.cases }, null, 1));
  console.log(`异常输入矩阵：样例 ${S.cases}（已覆盖 ${S.covered} / 新增 ${S.added}），调用 ${S.calls}；检查 ${S.tests}，通过 ${S.pass}，失败 ${S.fail}；发现 ${S.findings}（抛异常 ${S.throws}、静默 ${S.silent}、容忍 ${S.tolerated}、慢 ${S.slow}）`);
  tests.filter((t) => !t.pass).forEach((t) => console.log(`  ✘ ${t.id} ${PN[t.parser]} ${t.check}：${String(t.actual).slice(0, 200)}`));
  findings.filter((f) => !/^容忍/.test(f.kind)).forEach((f) => console.log(`  • ${f.id} ${PN[f.parser]} ${f.kind}：${String(f.detail).slice(0, 140)}`));
  process.exit(0);
}
