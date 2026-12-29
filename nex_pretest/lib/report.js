/* NEX_PRETEST · 对照报告公共函数（小哈 2026-12-29，集成前对照测试第一批）· Copyright (c) 2026 MQ
 * 一条对照用例 row = { id, part, title, baseline, pre, input, expect, actual, pass, diff, cause, known }
 *   pass：true / false；known：失败但已知（已登记归因，不算新回归）。
 * 只新增，不改引擎 / UI。Node 与 Python 两边的报告格式一致（ui/ui_compare.py 里有同构实现）。 */
'use strict';
const fs = require('fs'), path = require('path');
function cell(s) { return String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, '<br>'); }
function status(r) { return r.pass ? '通过' : r.known ? '失败（已知差异）' : '失败'; }
/** 汇总：{ total, pass, fail, knownFail, newFail } */
function summarize(rows) {
  const s = { total: rows.length, pass: 0, fail: 0, knownFail: 0, newFail: 0 };
  rows.forEach((r) => { if (r.pass) s.pass++; else { s.fail++; if (r.known) s.knownFail++; else s.newFail++; } });
  return s;
}
function toMarkdown(title, meta, rows) {
  const s = summarize(rows);
  const out = [`# ${title}`, '', `- 运行时间：${meta.time}`, `- 被测页面：${meta.target}`, `- 基线：${meta.baseline}`,
    `- 结果：共 ${s.total} 项，通过 ${s.pass}，失败 ${s.fail}（其中已知差异 ${s.knownFail}，新失败 ${s.newFail}）`, meta.repeat ? `- 重复运行：${meta.repeat} 次，结果${meta.stable ? '每次一致' : '不一致（见 JSON 的 runs）'}` : '', '',
    '| 编号 | 项目 | 基线 | 输入 / 前置 | 预期 | 实际 | 结果 | 与基线差异及归因 |', '|---|---|---|---|---|---|---|---|'];
  rows.forEach((r) => out.push(`| ${cell(r.id)} | ${cell(r.title)} | ${cell(r.baseline)} | ${cell((r.pre ? '前置：' + r.pre + '\n' : '') + '输入：' + r.input)} | ${cell(r.expect)} | ${cell(r.actual)} | ${status(r)} | ${cell([r.diff, r.cause].filter(Boolean).join('；归因：'))} |`));
  return out.filter((x) => x !== '').join('\n').replace(/\n\| 编号/, '\n\n| 编号') + '\n';
}
function write(outDir, name, title, meta, rows, extra) {
  fs.mkdirSync(outDir, { recursive: true });
  const md = toMarkdown(title, meta, rows);
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify(Object.assign({ meta, summary: summarize(rows), rows }, extra || {}), null, 1));
  return { md, summary: summarize(rows) };
}
module.exports = { summarize, toMarkdown, write, status };
