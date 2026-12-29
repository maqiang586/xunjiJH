/* NEX_ERRMSG 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { quality, inventory, toRe } = require('../err_verify.js'); const CASES = require('../fixtures/cases.js');
const q = (lines) => quality({}, lines, '');
ck('质量规则：空输出 → 无提示（静默）', q([]).includes('无提示（静默）'));
ck('质量规则：只有英文 Error → 未翻译 + 无下一步', (() => { const f = q(['Error: The VLAN does not exist.']); return f.some((x) => /未翻译/.test(x)) && f.some((x) => /无下一步/.test(x)); })());
ck('质量规则：英文 Error + 中文可操作提示 → 无标记', q(['Error: Unrecognized command found at \'^\' position.', '// 提示：命令不认识，检查拼写或先 quit 回上一级']).length === 0, q(['Error: x', '// 提示：检查拼写']));
ck('质量规则：含 undefined / TypeError → 原始 / 内部样式', q(['（未捕获异常：Cannot read properties of undefined）']).some((x) => /原始/.test(x)));
ck('质量规则：同一句出现两次 → 重复；ping 的 4 行超时不算重复', q(['设备名不能为空，请改', '设备名不能为空，请改']).includes('重复') && !q(['Request timed out.', 'Request timed out.', '失败原因：没有路由，请检查']).includes('重复'));
const inv = inventory("toast('画布是空的', 'bad'); x='Error: The VLAN does not exist.'; y='% Invalid input detected at'; m={message:'文件里没找到能识别的配置。'}; z='失败原因：'");
ck('静态盘点：toast bad / Error / % / message / 失败原因 五类都能抓到', ['界面提示', '命令行 Error', '命令行 %', '导入 / 操作结果', 'ping 失败原因'].every((k) => inv.some((x) => x.kind.startsWith(k))), inv.map((x) => x.kind));
ck('toRe：模板串里的 ${…} 当通配', toRe('Error: ACL ${id} does not exist.').test('Error: ACL 3999 does not exist.'));
ck('用例表：编号唯一，每条都有 区域 / 场景 / 预期正则 和 触发方式', new Set(CASES.map((c) => c.id)).size === CASES.length && CASES.every((c) => c.area && c.why && c.expect instanceof RegExp && (c.ui || (c.dev && c.cmd))));
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'er-'));
let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'err_verify.js'), T, '--out', d, '--name', 'a'], { encoding: 'utf8', env: process.env, timeout: 900000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
const j = JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8'));
ck('全量运行退出码 0，生成 md / json', rc === 0 && fs.existsSync(path.join(d, 'a.md')), out.slice(-200));
ck('每条用例都有 触发 / 预期 / 实际 / 显示位置 / 结果 / 清楚 / 准确 / 有下一步', j.rows.length === CASES.length && j.rows.every((r) => r.trigger && r.expect && r.where && typeof r.pass === 'boolean' && 'clear' in r && 'accurate' in r && 'actionable' in r));
ck('失败行都带「与预期不符」标记', j.rows.every((r) => r.pass || r.flags.includes('与预期不符')));
ck('盘点数 > 0 且已核对数 ≤ 盘点数', j.summary.inventory > 0 && j.summary.inventoryChecked <= j.summary.inventory);
ck('汇总与逐行一致', j.summary.pass === j.rows.filter((r) => r.pass).length && j.summary.cases === j.rows.length);
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'err_verify.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_ERRMSG 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_ERRMSG 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
