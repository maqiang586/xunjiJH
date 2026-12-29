/* NEX_SAVEOPEN 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { diffList, compare } = require('../saveopen_verify.js');
ck('diffList：相同 / 丢失 / 重复 / 顺序', diffList(['a', 'b'], ['a', 'b']).equal && diffList(['a', 'b'], ['a']).lost[0] === 'b' && diffList(['a'], ['a', 'a']).dup[0] === 'a' && diffList(['a', 'b'], ['b', 'a']).reordered);
const fp = (devs, cables) => ({ devices: devs.map(([h, x, cfg]) => ({ hostname: h, key: 'K', model: 'M', x, y: 0, config: cfg || '', pc: '' })), cables: cables || [], labels: [], zones: [] });
ck('compare：完全一致无差异', compare(fp([['R1', 0, 'a']], ['x']), fp([['R1', 0, 'a']], ['x'])).length === 0);
ck('compare：抓到丢设备、改名、坐标、配置、连线变化', (() => { const o = compare(fp([['R1', 0, 'a'], ['R2', 0]], ['c1']), fp([['R1', 5, 'b'], ['R9', 0]], ['c2'])); return o.some((x) => /丢失设备 R2/.test(x)) && o.some((x) => /多出.*R9/.test(x)) && o.some((x) => /R1\.x 变化：0 → 5/.test(x)) && o.some((x) => /R1\.运行配置 变化/.test(x)) && o.some((x) => /连线/.test(x)); })());
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'so-'));
let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'saveopen_verify.js'), T, '--out', d, '--name', 'a'], { encoding: 'utf8', env: process.env, timeout: 900000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
const j = JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8'));
ck('全量运行退出码 0，生成 md / json', rc === 0 && fs.existsSync(path.join(d, 'a.md')), out.slice(-200));
const need = ['S1-1', 'S1-2', 'S2-1', 'S3-1', 'S3-2', 'S3-3', 'S3-5', 'S3-6', 'S4-1', 'S5-1', 'S6-1', 'S6-2', 'S7-1', 'S7-2', 'S7-3', 'S8-1', 'S9-1', 'S9-2', 'S9-3', 'S9-4', 'S9-5', 'S9-6', 'S9-7'];
ck('要求的场景都有结果：空 / 单台 / 多设备 / 命令行状态 / 重名 / 覆盖 / 改动后重开 / 刷新 / 损坏 / 不完整 / 旧版', need.every((x) => j.rows.some((r) => r.id === x)), need.filter((x) => !j.rows.some((r) => r.id === x)));
ck('每行都有 用例 / 输入 / 预期 / 实际 / 结果', j.rows.every((r) => r.case && r.input && r.expect && r.actual && typeof r.pass === 'boolean'));
ck('「记录」类用例都写了说明', j.rows.filter((r) => r.expect === '记录').every((r) => r.note));
ck('汇总与逐行一致', j.summary.total === j.rows.length && j.summary.pass === j.rows.filter((r) => r.pass).length);
ck('核心往返（单台、多设备设备 / 连线 / 备注、刷新恢复）全部通过', ['S2-1', 'S3-1', 'S3-2', 'S3-3', 'S7-1', 'S7-2'].every((x) => (j.rows.find((r) => r.id === x) || {}).pass));
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'saveopen_verify.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_SAVEOPEN 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_SAVEOPEN 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
