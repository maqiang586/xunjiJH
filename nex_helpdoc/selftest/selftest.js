/* NEX_HELPDOC 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> <仓库根> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const REPO = path.resolve(process.argv[3]); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { isCommand } = require('../help_verify.js'); const CL = require('../fixtures/claims.js');
ck('isCommand：完整命令算，单词提及 / 中文占位 / 快捷键 / 文件名不算', isCommand('display ip interface brief') && isCommand('system-view') && !isCommand('ping') && !isCommand('local-user admin password irreversible-cipher 密码') && !isCommand('Tab') && !isCommand('vrpcfg.zip') && !isCommand('<SW1>'));
ck('说法表：编号唯一，每条都有 说法 / 方法 / check 函数，且挂在章节或主题上', new Set(CL.map((c) => c.id)).size === CL.length && CL.every((c) => c.claim && c.method && typeof c.check === 'function' && (c.section || c.topic)));
const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hv-'));
const run = (repo, nm) => { let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'help_verify.js'), T, '--repo', repo, '--out', d, '--name', nm], { encoding: 'utf8', env: process.env, timeout: 900000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); } return { rc, out, j: fs.existsSync(path.join(d, nm + '.json')) ? JSON.parse(fs.readFileSync(path.join(d, nm + '.json'), 'utf8')) : null }; };
const a = run(REPO, 'a'); const j = a.j;
ck('全量运行退出码 0，生成 md / json', a.rc === 0 && !!j, a.out.slice(-200));
ck('四部分都有结果：入口 / 使用帮助 / 仓库文档 / 功能覆盖', ['入口', '使用帮助', '仓库文档', '功能覆盖'].every((k) => j.byPart[k] && j.byPart[k].total > 0), Object.keys(j.byPart));
ck('入口至少 10 项且宽屏总入口可用（EN-08 通过）', j.rows.filter((r) => r.part === '入口').length >= 10 && j.rows.find((r) => r.id === 'EN-08').pass);
ck('「使用帮助」章节都被拆出来（≥ 5 个），每个章节都在覆盖表里', j.sections.length >= 5 && j.sections.every((s) => typeof s.checked === 'boolean'));
ck('说法表里每条都有一行结果', CL.every((c) => j.rows.some((r) => r.id === c.id)));
ck('每行都有 主题 / 说法 / 方法 / 实际 / 结果', j.rows.every((r) => r.topic && r.claim && r.method && r.actual != null && typeof r.pass === 'boolean'));
ck('汇总与逐行一致', j.summary.total === j.rows.length && j.summary.pass === j.rows.filter((r) => r.pass).length);
// 反例：假仓库里放坏链接、坏锚点、目录写了不存在的文件 → 对应行必须失败
const fake = path.join(d, 'repo'); fs.mkdirSync(fake); fs.writeFileSync(path.join(fake, 'README.md'), '# T\n\n见 [不存在](nope.md) 与 [坏锚点](HANDOFF.md#没有这个标题) 与 [好的](HANDOFF.md#有)\n\n## 目录\n\n- `ghost/` 幽灵目录\n- `HANDOFF.md` 交接\n'); fs.writeFileSync(path.join(fake, 'HANDOFF.md'), '# 有\n');
const b = run(fake, 'b'); const docs = b.j ? b.j.rows.filter((r) => r.part === '仓库文档') : [];
ck('反例：坏链接、坏锚点、目录里不存在的文件都判失败，好链接通过', docs.some((r) => /nope\.md/.test(r.claim) && !r.pass) && docs.some((r) => /没有这个标题/.test(r.claim) && !r.pass && /锚点不存在/.test(r.actual)) && docs.some((r) => /HANDOFF\.md#有/.test(r.claim) && r.pass) && docs.some((r) => /ghost/.test(r.claim) && !r.pass), docs.map((r) => r.claim + '=' + r.pass).join(' | '));
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'help_verify.js'), path.join(d, 'nope.html'), '--repo', REPO, '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_HELPDOC 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_HELPDOC 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
