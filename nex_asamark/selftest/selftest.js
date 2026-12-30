/* NEX_ASAMARK 自测（小哈 2026-12-30）。用法：node selftest/selftest.js [网络设备模拟器.html]（给了页面才跑实测部分） */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = process.argv[2] ? path.resolve(process.argv[2]) : null; const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const A = require('../asamark.js'); const CASES = require('../fixtures/cases.js');
// 1. 样例逐个
CASES.forEach((c) => {
  const r = A.inspect(c.text), codes = r.issues.map((x) => x.code), e = c.expect;
  const bad = [];
  if (r.family !== e.family) bad.push('家族 ' + r.family + '≠' + e.family);
  if (r.version.status !== e.version) bad.push('版本状态 ' + r.version.status + '≠' + e.version);
  if ('value' in e && (r.version.value || null) !== e.value) bad.push('版本值 ' + r.version.value + '≠' + e.value);
  (e.codes || []).forEach((k) => { if (!codes.includes(k)) bad.push('缺问题 ' + k); });
  (e.not || []).forEach((k) => { if (codes.includes(k)) bad.push('多出问题 ' + k); });
  if (e.unrec != null && r.unrecognized.length !== e.unrec) bad.push('未识别 ' + r.unrecognized.length + '≠' + e.unrec);
  if (e.checksum && !r.markers.some((m) => m.type === 'asa.checksum' && m.value === e.checksum)) bad.push('校验和规范化不对');
  ck(`${c.id} ${c.desc}`, !bad.length, bad.join('；') + ' ｜ 实际问题：' + codes.join(','));
});
// 2. 通用性质
const r1 = A.inspect(CASES[0].text);
ck('每个标记都有 原始行 / 类型 / 规范化值 / 行号 / 顺序，顺序连续', r1.markers.every((m, i) => m.raw && m.type && m.value != null && m.line > 0 && m.order === i + 1));
ck('ASA 齐全样例识别出 6 种标记，按出现顺序', r1.markers.map((m) => m.type).join(',') === 'asa.saved,asa.serial,asa.hardware,asa.version,asa.checksum,asa.end', r1.markers.map((m) => m.type).join(','));
ck('版本拆分：9.16(4) → major 9 / minor 16 / maint 4', r1.version.parts && r1.version.parts.major === 9 && r1.version.parts.minor === 16 && r1.version.parts.maint === 4);
ck('ASA Version 9.8(4)32 这类带后缀的版本号：规范化保留后缀', A.inspect(': Saved\nASA Version 9.8(4)32\n: end').version.value === '9.8(4)32');
ck('不推断：没有版本行时 value 为 null', [1, 2, 7, 11].every((i) => A.inspect(CASES[i].text).version.value === null || CASES[i].expect.version === 'ok'));
ck('空输入 / null 不抛异常，返回 unknown', A.inspect('').family === 'unknown' && A.inspect(null).family === 'unknown');
ck('输入不被修改（只读）', (() => { const t = CASES[0].text; A.inspect(t); return t === CASES[0].text; })());
const f = A.inspectFile('==================================================================\n设备：FW1（ASA5506-X）\n==================================================================\n' + CASES[0].text + '\n==================================================================\n设备：R1（ISR4331/K9）\n==================================================================\n' + CASES[14].text);
ck('多设备导出文本按表头拆成 2 台，各自判家族', f.devices.length === 2 && f.devices[0].result.family === 'asa' && f.devices[1].result.family === 'ios' && f.devices[0].name === 'FW1');
ck('sameChecksum：write memory 回显（带空格）与 running-config（不带）规范化后相同', A.sameChecksum(CASES[11].text, CASES[0].text).same);
ck('KNOWN 每种标记都写了既有上下文来源', A.KNOWN.every((k) => k.src && k.src.length > 4));
// 3. 实测（有页面时）
if (T) {
  const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); const h0 = sha(T); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'am-'));
  let rc = 0, out = ''; try { out = cp.execFileSync('node', [path.join(ROOT, 'live_inventory.js'), T, '--out', d, '--name', 'a'], { encoding: 'utf8', env: process.env, timeout: 300000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
  const j = rc === 0 ? JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8')) : null;
  ck('实测：运行退出码 0', rc === 0, out.slice(-300));
  if (j) {
    const asa0 = j.live[0];
    ck('实测：模拟器 ASA show running-config 判为 asa、版本 ok 9.16(4)、无 error', asa0.family === 'asa' && asa0.version.status === 'ok' && asa0.version.value === '9.16(4)' && asa0.status !== 'error', JSON.stringify(asa0.version) + ' ' + asa0.status);
    ck('实测：write memory 与之后 running-config 的校验和一致', j.checksum.same, JSON.stringify(j.checksum));
    const ios = j.live.find((x) => /ISR4331/.test(x.label));
    ck('实测：ISR4331 running-config 判为 ios、版本 ok', ios && ios.family === 'ios' && ios.version.status === 'ok', ios && JSON.stringify(ios.version));
    const hw = j.live.find((x) => /华为/.test(x.label));
    ck('实测：华为配置不误判成 ASA / IOS（unknown）', hw && hw.family === 'unknown', hw && hw.family);
    ck('实测：对照表覆盖全部样例', j.compare.length === CASES.length);
  }
  let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'live_inventory.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
  ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
  ck('只读：被测页面 sha256 不变', sha(T) === h0);
}
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_ASAMARK 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + (T || '（未给，只跑离线样例）'), `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_ASAMARK 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
