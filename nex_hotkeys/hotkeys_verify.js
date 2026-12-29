/* NEX_HOTKEYS · 键盘快捷键核对（小哈 2026-12-29，第三批）· Copyright (c) 2026 MQ
 * ① 「宣称」清单：页面源码里带中文的字符串（按钮 title、帮助、提示、toast）里出现的按键写法（Ctrl+Z、Esc、Tab、↑ ↓、回车、Delete、Alt+Shift+…），
 *    外加运行时打开「使用帮助」、顶栏「?」面板、命令速查后的文字。
 * ② 「实现」清单：页面源码里所有 keydown 监听里判断的按键（静态扫描），与 fixtures/implemented.js 人工整理的清单（含所在上下文）对照。
 * ③ 动态核对：对 implemented.js 里每个快捷键，在它声明的上下文（画布 / 命令行输入框 / 弹窗 / 文本框）里真按一次，看效果；
 *    再在「不该生效」的上下文里按，看会不会误触发。
 * ④ 冲突：同一按键多处处理、与浏览器 / 系统 / 文字编辑键重叠（规则表）。
 * 用法：node hotkeys_verify.js <网络设备模拟器.html> [--out out] [--name hotkeys_report]
 * 只读。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const IMPL = require('./fixtures/implemented.js');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'hotkeys_report');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const vc = new VirtualConsole(); vc.on('jsdomError', () => {});
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) {
      if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.prompt = () => '快捷键测试'; w.confirm = () => true;
    } });
    setTimeout(() => { const w = dom.window; const toasts = []; const t = w.document.getElementById('toast'); if (t) new w.MutationObserver(() => { if (t.textContent) toasts.push(t.textContent); }).observe(t, { childList: true, characterData: true, subtree: true }); res({ w, toasts, dom, html }); }, 1700);
  });
}
// 统一写法：ctrl+shift+z / alt+shift+l / esc / tab / up / down / enter / delete / backspace / ctrl+` / shift(拖)
function canon(s) {
  let t = String(s).replace(/\s+/g, '').replace(/＋/g, '+').replace(/⌘|Cmd/gi, 'Ctrl').replace(/Control/i, 'Ctrl');
  t = t.replace(/^Esc(ape)?$/i, 'esc').replace(/^回车$|^Enter$/i, 'enter').replace(/^↑$/, 'up').replace(/^↓$/, 'down').replace(/^(Delete|Del)$/i, 'delete').replace(/^(Backspace|退格)$/i, 'backspace').replace(/^Tab$/i, 'tab');
  return t.toLowerCase();
}
const KEYRE = /((?:Ctrl|⌘|Cmd|Alt|Shift)\s*[+＋]\s*(?:(?:Ctrl|Alt|Shift)\s*[+＋]\s*)?(?:[A-Za-z0-9`]|Enter|回车|Z|Y|S)(?![A-Za-z])|(?<![A-Za-z])(?:Esc|Escape|Tab|Enter|Delete|Backspace)(?![A-Za-z])|↑|↓|回车|退格|按住\s*Shift)/g;

async function main() {
  const p = await load(); const w = p.w, d = w.document, NE = w.NE, UI = NE.UI;
  // ===== ① 宣称 =====
  const claims = [];
  const addClaim = (src, text) => { for (const m of text.matchAll(KEYRE)) { let k = m[1]; if (/按住\s*Shift/.test(k)) k = 'Shift(拖)'; const c = canon(k); const ctx = text.slice(Math.max(0, m.index - 24), m.index + m[0].length + 24).replace(/\s+/g, ' '); claims.push({ key: c, src, ctx }); } };
  // 源码里带中文的字符串字面量
  for (const m of p.html.matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.){0,400}?)\1/g)) { const s = m[2]; if (!/[\u4e00-\u9fa5]/.test(s)) continue; if (!KEYRE.test(s)) { KEYRE.lastIndex = 0; continue; } KEYRE.lastIndex = 0; if (/^\s*\/\//.test(s)) continue; addClaim('源码字符串', s); }
  // 运行时文字
  const helpBtn = d.querySelector('#moreMenu [data-act="help"]'); if (helpBtn) { helpBtn.click(); await sleep(80); addClaim('使用帮助', (d.querySelector('#mask.on') || { textContent: '' }).textContent); UI.closeModal(); }
  const qb = d.getElementById('nexHelpBtn'); if (qb) { qb.click(); await sleep(60); addClaim('顶栏 ? 面板', (d.getElementById('nexHelp') || { textContent: '' }).textContent); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
  d.querySelectorAll('[title]').forEach((e) => addClaim('按钮 title', e.title));
  // 对齐工具条（选中 ≥ 2 台时才出现）
  try { UI.loadLab('static'); UI.closeModal(); await sleep(50); w.NEX_HIST.select(NE.Net.devices.slice(0, 3).map((x) => x.id)); await sleep(150); const bar = d.querySelector('.nex-alignbar'); if (bar) { addClaim('对齐工具条', bar.textContent + ' ' + [...bar.querySelectorAll('[title]')].map((e) => e.title).join(' ')); } } catch (e) {}
  // 去重：同一 key + 来源类型保留一条示例与次数
  const claimMap = {}; claims.forEach((c) => { const k = c.key; claimMap[k] = claimMap[k] || { key: k, count: 0, srcs: new Set(), examples: [] }; claimMap[k].count++; claimMap[k].srcs.add(c.src); if (claimMap[k].examples.length < 3 && !claimMap[k].examples.some((e) => e === c.ctx)) claimMap[k].examples.push(c.ctx); });
  // ===== ② 实现（静态扫描） =====
  const staticKeys = new Set();
  for (const m of p.html.matchAll(/addEventListener\(\s*'keydown'[\s\S]{0,1400}?(?=addEventListener\(|\n\s*\}\s*\)\s*;|function\s)/g)) { for (const k of m[0].matchAll(/\.key\s*===?\s*'([^']+)'/g)) staticKeys.add(k[1]); }
  for (const m of p.html.matchAll(/function (?:onKey|onOsMenuKey|key)\s*\([^)]*\)\s*\{[\s\S]{0,1200}?\n\s*\}/g)) { for (const k of m[0].matchAll(/\.key\s*===?\s*'([^']+)'/g)) staticKeys.add(k[1]); }
  for (const m of p.html.matchAll(/var KEY = \{([^}]+)\}/g)) for (const k of m[1].matchAll(/(\w):/g)) staticKeys.add('Alt+Shift+' + k[1].toUpperCase());
  const implKeys = new Set(IMPL.map((i) => i.key));
  p.dom.window.close();

  // ===== ③ 动态核对 =====
  const rows = [];
  for (const it of IMPL) {
    for (const ctx of it.contexts.concat((it.notIn || []).map((c) => '!' + c))) {
      const q = await load(); let r;
      try { r = await it.test(q.w, ctx.replace(/^!/, ''), { sleep, toasts: q.toasts, negative: ctx.startsWith('!') }); } catch (e) { r = { pass: false, actual: '核对时出错：' + e.message }; }
      rows.push({ part: it.claimedOnly ? '宣称未实现？' : '动态', key: it.key, claimed: it.action, context: ctx.startsWith('!') ? '不该生效：' + ctx.slice(1) : ctx, expect: ctx.startsWith('!') ? '不触发' : it.action, actual: r.actual, pass: !!r.pass, note: r.note || '' });
      q.dom.window.close();
    }
  }
  // ===== 文档覆盖：实现了但没写 / 写了但没实现 =====
  const docRows = [];
  const base = (k) => k.replace(/\(.*\)$/, '');
  for (const it of IMPL) { if (it.claimedOnly) continue; const c = claimMap[it.key] || claimMap[base(it.key)]; docRows.push({ part: '文档', key: it.key, claimed: it.action, context: it.contexts.join('、'), expect: '帮助 / 提示 / 按钮说明里提到', actual: c ? `提到 ${c.count} 次（${[...c.srcs].join('、')}）：${c.examples[0]}` : '没有任何地方提到', pass: !!c || !!it.internal, note: it.internal ? '对话框 / 输入框里的通用操作，不要求单独说明' : '' }); }
  for (const k of Object.keys(claimMap)) { if (implKeys.has(k) || IMPL.some((i) => base(i.key) === k && !i.claimedOnly)) continue; const c = claimMap[k];
    if (IMPL.POINTER && IMPL.POINTER[k]) { docRows.push({ part: '文档', key: k, claimed: c.examples[0], context: [...c.srcs].join('、'), expect: '宣称的操作有实现', actual: '未核对：' + IMPL.POINTER[k], pass: null, note: '不计入通过 / 失败' }); continue; } docRows.push({ part: '文档', key: k, claimed: c.examples[0], context: [...c.srcs].join('、'), expect: '宣称的快捷键有实现', actual: '实现清单里没有', pass: false, note: '需人工判断是否只是行文里提到按键（不是快捷键）' }); }
  // ===== ④ 冲突（规则表） =====
  const conflicts = IMPL.filter((i) => i.conflict).map((i) => ({ part: '冲突', key: i.key, claimed: i.action, context: i.contexts.join('、'), expect: '不与浏览器 / 系统 / 文字编辑键冲突', actual: i.conflict, pass: !!i.conflictOk, note: i.conflictOk ? '已做处理：' + i.conflictOk : '' }));
  // 同一按键多处处理
  const multi = {}; IMPL.forEach((i) => { (multi[i.key] = multi[i.key] || []).push(i); });
  Object.entries(multi).filter(([, L]) => L.length > 1).forEach(([k, L]) => conflicts.push({ part: '冲突', key: k, claimed: L.map((i) => i.action).join(' / '), context: L.map((i) => i.contexts.join('、')).join(' / '), expect: '同一按键在同一上下文只做一件事', actual: `${L.length} 处处理`, pass: L.every((a, ix) => L.every((b, jx) => ix === jx || !a.contexts.some((c) => b.contexts.includes(c)))), note: '同一上下文重叠的见动态核对「一次 Esc」用例' }));
  const staticOnly = [...staticKeys].filter((k) => { const ck = canon(k).replace('escape', 'esc').replace('arrowup', 'up').replace('arrowdown', 'down'); return ![...implKeys].some((ik) => ik.toLowerCase() === ck || ik.toLowerCase().startsWith(ck + '(') || (ck === '`' && ik === 'ctrl+`')); });
  return { rows: rows.concat(docRows, conflicts), claimMap, staticKeys: [...staticKeys], staticOnly };
}

if (require.main !== module) { module.exports = { canon, KEYRE }; } else (async () => {
  const { rows, claimMap, staticKeys, staticOnly } = await main();
  const S = { claimed: Object.keys(claimMap).length, implemented: IMPL.filter((i) => !i.claimedOnly).length, skipped: rows.filter((r) => r.pass === null).length, staticKeys: staticKeys.length, checks: rows.length, pass: rows.filter((r) => r.pass === true).length, fail: rows.filter((r) => r.pass === false).length, dynamicChecked: new Set(rows.filter((r) => r.part === '动态').map((r) => r.key)).size };
  const byPart = {}; rows.forEach((r) => { byPart[r.part] = byPart[r.part] || { total: 0, pass: 0 }; byPart[r.part].total++; if (r.pass === true) byPart[r.part].pass++; });
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 键盘快捷键核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, `- 宣称的按键 ${S.claimed} 种；实现的快捷键 ${S.implemented} 个（源码 keydown 里判断的按键 ${S.staticKeys} 种）；动态核对 ${S.dynamicChecked} 个`, `- 检查 ${S.checks} 项，通过 ${S.pass}，失败 ${S.fail}，未核对 ${S.skipped}`, `- 源码里判断了、但实现清单未收录的按键：${staticOnly.join('、') || '无'}`, '',
    '| 部分 | 项数 | 通过 |', '|---|---|---|'].concat(Object.entries(byPart).map(([k, v]) => `| ${k} | ${v.total} | ${v.pass} |`))
    .concat(['', '## 逐项', '', '| 部分 | 按键 | 宣称 / 动作 | 上下文 | 预期 | 实际 | 结果 | 说明 |', '|---|---|---|---|---|---|---|---|']).concat(rows.map((r) => `| ${r.part} | ${cell(r.key)} | ${cell(r.claimed)} | ${cell(r.context)} | ${cell(r.expect)} | ${cell(r.actual)} | ${r.pass === null ? '未核对' : r.pass ? '通过' : '失败'} | ${cell(r.note)} |`))
    .concat(['', '## 宣称清单', '', '| 按键 | 次数 | 来源 | 例句 |', '|---|---|---|---|']).concat(Object.values(claimMap).map((c) => `| ${c.key} | ${c.count} | ${[...c.srcs].join('、')} | ${cell(c.examples.join(' ／ '))} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, summary: S, byPart, staticKeys, staticOnly, claims: Object.values(claimMap).map((c) => ({ key: c.key, count: c.count, srcs: [...c.srcs], examples: c.examples })), rows }, null, 1));
  console.log(`快捷键核对：宣称 ${S.claimed} 种，实现 ${S.implemented} 个，动态核对 ${S.dynamicChecked} 个；检查 ${S.checks}，通过 ${S.pass}，失败 ${S.fail}，未核对 ${S.skipped}`);
  rows.filter((r) => r.pass === false).forEach((r) => console.log(`  ✘ [${r.part}] ${r.key} @${r.context} —— ${String(r.actual).slice(0, 200)}`));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
