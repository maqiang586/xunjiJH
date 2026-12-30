/* NEX_ASAPORTS 自测（小哈 2026-12-30）。用法：node selftest/selftest.js <网络设备模拟器.html> [仓库目录] [devpanel_report.json] */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'); const T = path.resolve(process.argv[2]); const SRC = process.argv[3] ? path.resolve(process.argv[3]) : null; const DP = process.argv[4] ? path.resolve(process.argv[4]) : null; const R = [];
const ck = (n, ok, info) => { R.push([n, !!ok, ok ? '' : String(info || '').slice(0, 300)]); console.log((ok ? '✔ ' : '✘ ') + n + (ok ? '' : '  ' + String(info || '').slice(0, 300))); };
const { parsePort, analyze } = require('../asaports_inventory.js');
ck('parsePort：GigabitEthernet1/0/3 → 端口 3、三段式、全称', JSON.stringify(parsePort('GigabitEthernet1/0/3')) === JSON.stringify({ port: 3, form: 'A', abbr: false }));
ck('parsePort：Gi1/2、g1/2、GE1/0/2 → 端口 2，形式与缩写正确', parsePort('Gi1/2').form === 'B' && parsePort('Gi1/2').abbr && parsePort('g1/2').port === 2 && parsePort('GE1/0/2').form === 'A');
ck('parsePort：不相关的名字（GigabitEthernet0/0/1、Ethernet0/0/0、1/1/1）不归到 ASA', parsePort('GigabitEthernet0/0/1') === null && parsePort('Ethernet0/0/0') === null && parsePort('GigabitEthernet1/1/1') === null);
const syn = analyze({ portsInEngine: 2, occ: [{ ctx: 'ENG', raw: 'GigabitEthernet1/0/1', port: 1, form: 'A' }, { ctx: 'CARD', raw: 'GE1/0/1', port: 1, form: 'A', abbr: true }, { ctx: 'CLI_RUN', raw: 'GigabitEthernet1/1', port: 1, form: 'B' }, { ctx: 'CLI_RUN', raw: 'GigabitEthernet1/2', port: 2, form: 'B' }, { ctx: 'CLI_IN', raw: 'GigabitEthernet1/0/2', port: 2, form: 'A', extra: { accepted: true } }] });
ck('analyze（合成数据）：规范形式取用户可见多数（两段式），不一致 2 项（画布 + 宽松输入），对账全对', syn.canonicalForm === 'B' && syn.incons.length === 2 && Object.values(syn.reconcile).every(Boolean), JSON.stringify({ c: syn.canonicalForm, i: syn.incons, r: syn.reconcile }));
ck('analyze（合成数据）：引擎内部名不计入不一致', !syn.incons.some((x) => x.ctx === 'ENG'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); const h0 = sha(T); const hs = SRC && fs.existsSync(path.join(SRC, 'hark_cisco.js')) ? sha(path.join(SRC, 'hark_cisco.js')) : null;
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ap-'));
const a = ['asaports_inventory.js', T, '--out', d, '--name', 'a'].concat(SRC ? ['--src', SRC] : [], DP ? ['--devpanel', DP] : []);
let rc = 0, out = ''; try { out = cp.execFileSync('node', a.map((x, i) => i === 0 ? path.join(ROOT, x) : x), { encoding: 'utf8', env: process.env, timeout: 300000 }); } catch (e) { rc = e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
const j = rc === 0 ? JSON.parse(fs.readFileSync(path.join(d, 'a.json'), 'utf8')) : null;
ck('全量运行退出码 0，生成 md / json', rc === 0 && fs.existsSync(path.join(d, 'a.md')), out.slice(-300));
if (j) {
  ck('只列实际见到的端口：1–8，不超出引擎端口数', j.summary.ports === 8 && j.mapping.every((m) => m.port >= 1 && m.port <= 8));
  ck('对账全对：条目次数和 = 出现次数 = 各上下文之和，三段 + 两段 = 总数，不一致项 = 违规格数', Object.values(j.reconcile).every(Boolean), JSON.stringify(j.reconcile));
  ck('上下文覆盖：引擎、说明、画布、面板、三种 CLI 输出、CLI 输入、导出、导入、实验都有', ['ENG', 'DESC', 'CARD', 'PANEL', 'CLI_SHOWIF', 'CLI_RUN', 'CLI_NAMEIF', 'CLI_IN', 'EXPORT', 'IMPORT', 'LAB'].every((c) => j.perCtx[c] && j.perCtx[c].total > 0), Object.keys(j.perCtx));
  ck('画布与面板全是三段式，CLI 显示全是两段式（实测两套名字）', j.perCtx.CARD.A === j.perCtx.CARD.total && j.perCtx.PANEL.A === 8 && j.perCtx.CLI_SHOWIF.B === 8 && j.perCtx.CLI_RUN.B === 8);
  ck('nameif 三处一致：实验步骤、成品配置、show nameif 都是 1 outside / 2 inside / 3 dmz', ['1:outside', '2:inside', '3:dmz'].every((s) => { const [p, n] = s.split(':'); return ['LAB', 'CLI_NAMEIF'].every((c) => j.entries.some((e) => e.ctx === c && e.port === +p && e.nameif === n)); }));
  ck('复核 5 项：P2b、P8、D8、D10、D11 都有结论与依据', j.recheck5.list.length === 5 && j.recheck5.list.every((x) => x.real && x.detail));
  if (DP) ck('复核 5 项与 2026-12-29 报告里 ASA5506 的失败项一一对应', JSON.stringify(j.recheck5.devpanelFails.slice().sort()) === JSON.stringify(['D10', 'D11', 'D8', 'P2b', 'P8']), j.recheck5.devpanelFails.join(','));
  ck('映射表每个端口都给了提案规范名、内部名、CLI 显示、画布标签', j.mapping.every((m) => m.canonical && m.engineInternal && m.cliDisplay && m.cardLabel));
}
let rc2 = 0, o2 = ''; try { cp.execFileSync('node', [path.join(ROOT, 'asaports_inventory.js'), path.join(d, 'nope.html'), '--out', d], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { rc2 = e.status; o2 = String(e.stderr || ''); }
ck('反例：页面文件不存在 → 退出码 2', rc2 === 2 && /运行失败/.test(o2));
ck('只读：被测页面与仓库 hark_cisco.js 的 sha256 不变', sha(T) === h0 && (!hs || sha(path.join(SRC, 'hark_cisco.js')) === hs));
const n = R.filter((x) => x[1]).length;
fs.writeFileSync(path.join(ROOT, 'selftest', 'selftest_result.md'), ['# NEX_ASAPORTS 自测结果', '', '- 时间：' + new Date().toISOString(), '- 页面：' + T, '- 源码：' + (SRC || '（未给）'), '- devpanel 报告：' + (DP || '（未给）'), `- 结果：${n}/${R.length} 通过`, '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|'].concat(R.map((x, i) => `| ${i + 1} | ${x[0]} | ${x[1] ? '通过' : '失败'} | ${String(x[2]).replace(/\|/g, '/')} |`)).join('\n') + '\n');
console.log(`NEX_ASAPORTS 自测：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
