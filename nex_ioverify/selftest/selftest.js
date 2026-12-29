/* NEX_IOVERIFY 自测（小哈 2026-12-29）。用法：node selftest/selftest.js <网络设备模拟器.html> */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const { diffList, diffDevices, okPing } = require('../io_verify.js'); const FX = require('../fixtures/cases.js');
// 1 比较函数
let d = diffList(['a', 'b', 'c'], ['a', 'b', 'c']); ck('diffList：相同列表判一致', d.equal);
d = diffList(['a', 'b', 'c'], ['a', 'c']); ck('diffList：能抓到丢失', !d.equal && d.lost.join() === 'b');
d = diffList(['a', 'b'], ['a', 'b', 'b']); ck('diffList：能抓到重复', !d.equal && d.dup.join() === 'b');
d = diffList(['a', 'b', 'c'], ['c', 'a', 'b']); ck('diffList：能抓到顺序变化', !d.equal && d.reordered);
d = diffList(['a', 'b'], ['a', 'x']); ck('diffList：能抓到改名（丢 b 多 x）', d.lost.join() === 'b' && d.extra.join() === 'x');
const dev = (h, cfg, x) => ({ hostname: h, key: 'K', model: 'M', vendor: 'V', x: x || 0, y: 0, config: cfg, pc: '' });
ck('diffDevices：完全相同无差异', diffDevices([dev('R1', 'a\nb')], [dev('R1', 'a\nb')]).length === 0);
ck('diffDevices：抓到配置少一行、坐标变化、设备改名', (() => { const o = diffDevices([dev('R1', 'a\nb'), dev('R2', 'c')], [dev('R1', 'a', 5), dev('R2x', 'c')]); return o.some((x) => /配置不同：少 1 行/.test(x)) && o.some((x) => /R1\.x：0 → 5/.test(x)) && o.some((x) => /丢失设备：R2/.test(x)) && o.some((x) => /多出.*R2x/.test(x)); })());
ck('okPing：通 / 不通判定', okPing('Reply from 1.1.1.1: bytes=32\nReceived = 4') && !okPing('Request timed out.\nReceived = 0') && !okPing('100.00% packet loss'));
// 2 夹具
const ids = FX.errors.map((e) => e.id);
ck('错误用例编号唯一、都有 用例 / 输入 / 预期 / 判定函数', ids.length === new Set(ids).size && FX.errors.every((e) => e.case && e.inputDesc && e.expect && typeof e.check === 'function'));
ck('错误用例覆盖：空 / 未选文件 / 乱码 / 截断 / 旧版 / 版本号 / 损坏 / 配置文本错误', ['E-A1', 'E-A2', 'E-A3', 'E-A4', 'E-A8', 'E-A9', 'E-A10', 'E-A12', 'E-B1', 'E-B3', 'E-B4', 'E-B5', 'E-B7'].every((x) => ids.includes(x)));
// 3 实际运行
const h0 = sha(T); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'io-'));
let out = '', rc = 0; try { out = cp.execFileSync('node', [path.join(ROOT, 'io_verify.js'), T, '--out', dir, '--name', 'a'], { encoding: 'utf8', env: process.env, timeout: 900000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
const j = JSON.parse(fs.readFileSync(path.join(dir, 'a.json'), 'utf8'));
ck('全量运行退出码 0，生成 md / json', rc === 0 && fs.existsSync(path.join(dir, 'a.md')), out.slice(-200));
ck('每个场景 A 路径 10 项、B 路径 9 项、多份 2 项、错误用例全部有结果', j.rows.filter((r) => /^A-(HW|CS)-/.test(r.id)).length === 20 && j.rows.filter((r) => /^B-(HW|CS)-/.test(r.id)).length === 18 && j.rows.filter((r) => /^A-M-/.test(r.id)).length === 2 && ids.every((x) => j.rows.some((r) => r.id === x)));
ck('每行都有 用例 / 输入 / 预期 / 实际 / 结果', j.rows.every((r) => r.case && r.input && r.expect && r.actual && typeof r.pass === 'boolean'));
ck('汇总与逐行一致', j.summary.total === j.rows.length && j.summary.pass === j.rows.filter((r) => r.pass).length);
ck('正向往返（A / B 两路径的设备、连线、备注、分区框、功能）全部通过', j.rows.filter((r) => /^(A|B)-(HW|CS)-[1-9]$|^A-(HW|CS)-10$|^A-M-/.test(r.id)).every((r) => r.pass), j.rows.filter((r) => /^(A|B)-(HW|CS)-/.test(r.id) && !r.pass).map((r) => r.id));
// 4 反例：把一个夹具的判定改反，必须报失败（判定真的生效）
const tmp = path.join(dir, 'm'); fs.mkdirSync(path.join(tmp, 'fixtures'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'io_verify.js'), path.join(tmp, 'io_verify.js'));
fs.writeFileSync(path.join(tmp, 'fixtures', 'cases.js'), "const F=require(" + JSON.stringify(path.join(ROOT, 'fixtures', 'cases.js')) + ");module.exports={scenarios:[],multi:F.multi.slice(0,0).concat(F.multi),errors:F.errors.filter(e=>e.id==='E-A6').map(e=>Object.assign({},e,{check:r=>r.libDelta===1}))};");
try { cp.execFileSync('node', [path.join(tmp, 'io_verify.js'), T, '--out', dir, '--name', 'm'], { encoding: 'utf8', env: process.env }); } catch (e) {}
const jm = JSON.parse(fs.readFileSync(path.join(dir, 'm.json'), 'utf8'));
ck('反例：把 E-A6 的判定改成相反（要求进图库），必须判失败', jm.rows.some((r) => r.id === 'E-A6' && !r.pass));
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'io_verify.js'), path.join(dir, 'nope.html'), '--out', dir], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2 并给出原因', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面 sha256 不变', sha(T) === h0);
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_IOVERIFY 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_IOVERIFY 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
