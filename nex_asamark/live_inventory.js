/* NEX_ASAMARK · 实测清单：在被测页面里取模拟器真实输出，逐段列出保存 / 版本标记；并用既有 R8 自检（NE.CfgCheck）跑同一批样例，分清「已有覆盖」与「本批新增」。
 * 用法：node live_inventory.js <网络设备模拟器.html> [--out out] [--name asamark_report]   需要 jsdom（NODE_PATH）。只读。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const A = require('./asamark.js'); const CASES = require('./fixtures/cases.js');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out'))); const name = opt('name', 'asamark_report');
function load() { return new Promise((res, rej) => { let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); } const vc = new VirtualConsole(); vc.on('jsdomError', () => {}); const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } }); setTimeout(() => res({ w: dom.window, dom }), 1600); }); }
(async () => {
  const { w, dom } = await load(); const NE = w.NE; const X = (d, c) => (NE.execute(d, c).lines || []).map(String).join('\n');
  NE.UI.clearAll();
  const asa = NE.Net.addDevice('ASA5506', 0, 0), isr = NE.Net.addDevice('ISR4331', 300, 0), c93 = NE.Net.addDevice('C9300', 600, 0), hw = NE.Net.addDevice('AR6121', 900, 0);
  X(asa, 'enable'); X(asa, ''); X(isr, 'enable'); X(c93, 'enable');
  const live = [];
  const take = (label, text) => { const r = A.inspect(text); live.push({ label, family: r.family, status: r.status, version: r.version, saved: r.saved, checksum: r.checksum, rows: A.table(r), issues: r.issues }); return text; };
  const asaRun = take('ASA5506 show running-config（新设备）', X(asa, 'show running-config'));
  X(asa, 'configure terminal'); X(asa, 'hostname FW1'); X(asa, 'end');
  const asaWr = take('ASA5506 write memory 回显', X(asa, 'write memory'));
  const asaRun2 = take('ASA5506 show running-config（改名并保存后）', X(asa, 'show running-config'));
  take('ISR4331 show running-config', X(isr, 'show running-config'));
  take('C9300 show running-config', X(c93, 'show running-config'));
  take('AR6121（华为）display current-configuration（不在 ASA / IOS 范围，看是否误判）', X(hw, 'display current-configuration'));
  const ck = A.sameChecksum(asaWr, asaRun2);
  let fileRes = null; try { const txt = NE.Import.buildText({ time: 'T' }); fileRes = A.inspectFile(txt).devices.map((d) => ({ name: d.name, model: d.model, family: d.result.family, status: d.result.status, version: d.result.version, markers: d.result.markers.length, issues: d.result.issues.map((x) => x.code) })); } catch (e) { fileRes = { error: e.message }; }
  // 既有 R8 自检对同一批样例的反应
  const head = (t) => '==================================================================\n设备：F（ASA5506-X）\n==================================================================\n' + t;
  const cmp = CASES.map((c) => { let old = null; try { const r = NE.CfgCheck.checkText(c.family === 'ios' ? head(c.text).replace('ASA5506-X', 'ISR4331/K9') : head(c.text)); const d = r.devices[0] || { issues: [], vendor: '?' }; old = { vendor: d.vendor, markerIssues: d.issues.filter((x) => x.rule === '结构').map((x) => x.msg) }; } catch (e) { old = { error: e.message }; } const r = A.inspect(c.text); return { id: c.id, desc: c.desc, oldVendor: old.vendor, oldIssues: old.markerIssues || [old.error], newCodes: [...new Set(r.issues.map((x) => x.code))], newVersion: r.version.status + (r.version.value ? ' ' + r.version.value : '') }; });
  dom.window.close();
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 配置保存 / 版本标记清单（实测）', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, `- write memory 回显与之后 show running-config 的 Cryptochecksum：${ck.a} / ${ck.b}，${ck.same ? '一致' : '不一致'}`, ''];
  live.forEach((L) => { md.push(`## ${L.label}`, '', `家族 ${L.family}；状态 ${L.status}；版本 ${L.version.status}${L.version.value ? ' ' + L.version.value : ''}；保存行 ${L.saved}；校验和 ${L.checksum}`, '', '| 顺序 | 行号 | 类型 | 规范化值 | 原始行 |', '|---|---|---|---|---|'); L.rows.forEach((r) => md.push(`| ${r.order} | ${r.line} | ${r.type} | ${cell(r.value)} | ${cell(r.raw)} |`)); if (!L.rows.length) md.push('| — | — | 无标记 | unknown | — |'); md.push('', '问题：' + (L.issues.map((x) => `${x.code}（${x.msg}）`).join('；') || '无'), ''); });
  md.push('## 导出文件（多设备）', '', '```', JSON.stringify(fileRes, null, 1), '```', '', '## 已有覆盖（R8 自检 NE.CfgCheck「结构」规则）与本批新增对照', '', '| 样例 | 说明 | R8 判的家族 | R8 结构类提示 | 本批问题代码 | 本批版本 |', '|---|---|---|---|---|---|');
  cmp.forEach((c) => md.push(`| ${c.id} | ${cell(c.desc)} | ${c.oldVendor} | ${cell(c.oldIssues.join('；') || '无')} | ${c.newCodes.join('、') || '无'} | ${cell(c.newVersion)} |`));
  fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, name + '.md'), md.join('\n') + '\n'); fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, checksum: ck, live, file: fileRes, compare: cmp }, null, 1));
  console.log(`实测清单：${live.length} 段输出；校验和${ck.same ? '一致' : '不一致'}；对照样例 ${cmp.length} 个`);
  live.forEach((L) => console.log(`  ${L.label}：${L.family} / ${L.status} / 版本 ${L.version.status} ${L.version.value || ''} / 标记 ${L.rows.length} / ${L.issues.map((x) => x.code).join(',')}`));
  console.log('  导出文件：' + JSON.stringify(fileRes).slice(0, 400));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
