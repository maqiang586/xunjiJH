/* NEX_DEVPANEL 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { parseDesc, abbr } = require('../devpanel_verify.js');
const a = parseDesc('24×GE 电口 + 4×GE 光口（插卡）');
ck('parseDesc：「24×GE 电口 + 4×GE 光口」→ 合计 28，电 24、光 4', a.total === 28 && a.kinds.RJ45 === 24 && a.kinds.SFP === 4 && !a.partial, JSON.stringify(a));
const b = parseDesc('2×GE Combo WAN + 1×10GE + 9×GE LAN');
ck('parseDesc：有段没写类型 → partial，Combo 2', b.total === 12 && b.kinds.COMBO === 2 && b.partial, JSON.stringify(b));
ck('parseDesc：NIM-2GE-CU-SFP 算 Combo', parseDesc('3×GE 板载 + 2×GE（NIM-2GE-CU-SFP）').kinds.COMBO === 2);
ck('abbr：GigabitEthernet→GE、Ethernet→E', abbr('GigabitEthernet0/0/1') === 'GE0/0/1' && abbr('Ethernet0/0/3') === 'E0/0/3');
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-'));
let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'devpanel_verify.js'), T, '--out', d, '--name', 'a'], { encoding: 'utf8', env: process.env, timeout: 900000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
const j = JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8'));
ck('全量运行退出码 0，生成 md / json', rc === 0 && fs.existsSync(path.join(d, 'a.md')), out.slice(-200));
ck('每种模板设备都有结果，另有 Linux 服务器', j.summary.types === j.summary.templates + 1 && j.perDev.every((x) => x.checks > 0));
ck('每种设备都跑了端口（P1/P3/P4/P6/P9）与面板（D1–D5、D9、D12、D13）检查', j.perDev.every((x) => ['P1', 'P3', 'P4', 'P6', 'P9', 'D1', 'D2', 'D3', 'D4', 'D5', 'D9', 'D12', 'D13'].every((k) => j.rows.some((r) => r.device === x.device && new RegExp('^' + k + '[ 「]').test(r.item)))));
ck('网络设备另有命令行 ↔ 面板双向检查（D6–D8、D10、D11）', j.rows.filter((r) => /^D(6|7|8|10|11) /.test(r.item)).length >= (j.summary.templates - 2) * 5);
ck('每行都有 设备 / 检查 / 预期 / 实际 / 结果', j.rows.every((r) => r.device && r.item && r.expect && r.actual != null && typeof r.pass === 'boolean'));
ck('汇总与逐行一致', j.summary.checks === j.rows.length && j.summary.pass === j.rows.filter((r) => r.pass).length);
ck('华为 S5700 的端口与面板核心项全部通过（参照物）', j.rows.filter((r) => r.device === 'S5700').every((r) => r.pass), j.rows.filter((r) => r.device === 'S5700' && !r.pass).map((r) => r.item).join('；'));
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'devpanel_verify.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_DEVPANEL 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_DEVPANEL 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
