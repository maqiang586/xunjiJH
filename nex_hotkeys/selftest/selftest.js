/* NEX_HOTKEYS 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { canon, KEYRE } = require('../hotkeys_verify.js'); const IMPL = require('../fixtures/implemented.js');
ck('canon：Ctrl + Z / ⌘+Z / Esc / ↑ / 回车 / Del 统一写法', canon('Ctrl + Z') === 'ctrl+z' && canon('⌘+Z') === 'ctrl+z' && canon('Esc') === 'esc' && canon('↑') === 'up' && canon('回车') === 'enter' && canon('Del') === 'delete');
const found = (s) => [...s.matchAll(KEYRE)].map((m) => canon(m[1]));
ck('KEYRE：能从中文句子里抓出 Ctrl+`、Tab、↑ ↓、Alt+Shift+L', (() => { const f = found('按 Tab 补全；↑ ↓ 翻历史；Ctrl+` 收起；Alt+Shift+L 左对齐'); return ['tab', 'up', 'down', 'ctrl+`', 'alt+shift+l'].every((k) => f.includes(k)); })(), found('按 Tab 补全；↑ ↓ 翻历史；Ctrl+` 收起；Alt+Shift+L 左对齐').join(','));
ck('KEYRE：英文单词里的 tab / enter 不误抓（table、entered）', found('table entered Escaped').length === 0, found('table entered Escaped').join(','));
ck('实现清单：按键唯一，每条有动作、上下文、测试函数', new Set(IMPL.map((i) => i.key)).size === IMPL.length && IMPL.every((i) => i.action && i.contexts && i.contexts.length && typeof i.test === 'function'));
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hk-'));
let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'hotkeys_verify.js'), T, '--out', d, '--name', 'a'], { encoding: 'utf8', env: process.env, timeout: 1200000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
const j = JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8'));
ck('全量运行退出码 0，生成 md / json', rc === 0 && fs.existsSync(path.join(d, 'a.md')), out.slice(-200));
ck('每个实现的快捷键都在它声明的每个上下文里跑过', IMPL.every((i) => i.contexts.every((c) => j.rows.some((r) => r.key === i.key && r.context === c))));
ck('声明了「不该生效」的上下文也都跑过', IMPL.every((i) => (i.notIn || []).every((c) => j.rows.some((r) => r.key === i.key && r.context === '不该生效：' + c))));
ck('四部分都有：动态 / 文档 / 冲突 / 宣称未实现？', ['动态', '文档', '冲突', '宣称未实现？'].every((k) => j.byPart[k] && j.byPart[k].total > 0), Object.keys(j.byPart));
ck('参照物：命令行 Enter / ↑ / ↓ / Tab 与画布 Ctrl+Z 动态核对通过', ['enter', 'up', 'down', 'tab', 'ctrl+z'].every((k) => j.rows.filter((r) => r.part === '动态' && r.key === k && !/^不该/.test(r.context)).every((r) => r.pass === true)));
ck('汇总与逐行一致（未核对不计入通过 / 失败）', j.summary.checks === j.rows.length && j.summary.pass === j.rows.filter((r) => r.pass === true).length && j.summary.fail === j.rows.filter((r) => r.pass === false).length);
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'hotkeys_verify.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_HOTKEYS 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_HOTKEYS 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
