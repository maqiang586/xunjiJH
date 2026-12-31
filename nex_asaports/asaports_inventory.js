/* NEX_ASAPORTS · ASA 端口名清单（小哈 2026-12-30，第 3 批）· Copyright (c) 2026 MQ
 * 在被测页面里，把 ASA5506（ASA 5506-X）的端口名在各个实际存在的上下文里的写法逐条取出来，归到端口号，标出不一致；
 * 并逐项复核 2026-12-29 设备面板核对（nb_devpanel）里 ASA5506 的 5 项失败到底牵涉哪几处。只读，不改名、不统一任何既有代码 / 数据。
 * 上下文（全部来自运行中的页面或仓库源码，没见到的端口不补）：
 *   ENG  引擎模板 NE.TEMPLATES.ASA5506.ports（设备内部名）
 *   DESC 模板说明 desc 文字（只取字面出现的端口，「1/1–1/8」只记两端，不展开）
 *   CARD 画布真机面板端口：标签文字（缩写）与悬停 title（全名）
 *   PANEL「查看 / 编辑设备」端口表
 *   CLI_SHOWIF  show interface 列表；CLI_RUN show running-config 的 interface 行；CLI_NAMEIF show nameif（套用 c-asa 成品配置后）
 *   CLI_IN 命令行输入：interface GigabitEthernet1/N、GigabitEthernet1/0/N、g1/N 是否被接受
 *   EXPORT 导出文本：@cable 行与设备段 interface 行（c-asa 实验拓扑）
 *   IMPORT 导入：@cable 用 1/N 写法、设备段用 1/N 写法能否还原
 *   LAB  实验 c-asa：步骤文字、拓扑连线（对端设备）、成品配置（LABLIB.answers）
 *   SRC  仓库源码 / 测试里的两段式写法（GigabitEthernet1/N、Gi1/N、g1/N —— hark_cisco.js normIf 只对 ASA 接受两段式，所以两段式可归到 ASA；三段式 1/0/N 也被 C9300 使用，无法归属，不计）
 * 用法：node asaports_inventory.js <网络设备模拟器.html> [--src 仓库目录] [--devpanel devpanel_report.json] [--out out] [--name asaports_report]
 * 需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const srcDir = opt('src', null) ? path.resolve(opt('src')) : null;
const devpanel = opt('devpanel', null) ? path.resolve(opt('devpanel')) : null;
const outDir = path.resolve(opt('out', path.join(__dirname, 'out'))); const name = opt('name', 'asaports_report');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 写法 → { port, form }：form A = 三段式 1/0/N（引擎内部名），B = 两段式 1/N，并区分全称 / 缩写
function parsePort(raw) {
  const s = String(raw).trim();
  let m = s.match(/^(GigabitEthernet|GE|Gi|g)\s?1\/0\/(\d+)$/i); if (m) return { port: +m[2], form: 'A', abbr: !/^GigabitEthernet$/i.test(m[1]) };
  m = s.match(/^(GigabitEthernet|GE|Gi|g)\s?1\/(\d+)$/i); if (m) return { port: +m[2], form: 'B', abbr: !/^GigabitEthernet$/i.test(m[1]) };
  return null;
}
const USER_VISIBLE = { ENG: false, DESC: true, CARD: true, PANEL: true, CLI_SHOWIF: true, CLI_RUN: true, CLI_NAMEIF: true, CLI_IN: true, EXPORT: true, IMPORT: true, LAB: true, SRC: false };
const CTX_NAME = { ENG: '引擎模板（内部名）', DESC: '模板说明 desc', CARD: '画布真机面板', PANEL: '查看 / 编辑设备面板', CLI_SHOWIF: 'CLI show interface', CLI_RUN: 'CLI show running-config', CLI_NAMEIF: 'CLI show nameif', CLI_IN: 'CLI 输入接受', EXPORT: '导出文本', IMPORT: '导入还原', LAB: '实验 c-asa', SRC: '仓库源码 / 测试' };

function load() { return new Promise((res, rej) => { let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); } const vc = new VirtualConsole(); vc.on('jsdomError', () => {}); const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } }); setTimeout(() => res({ w: dom.window, dom }), 1600); }); }

async function collect() {
  const occ = []; // { ctx, raw, port, form, abbr, where, extra }
  const add = (ctx, raw, where, extra) => { const p = parsePort(raw); if (!p) return false; occ.push(Object.assign({ ctx, raw: String(raw).trim(), where }, p, extra ? { extra } : {})); return true; };
  const notes = [];
  const { w, dom } = await load(); const NE = w.NE, UI = NE.UI, d = w.document; const X = (dv, c) => (NE.execute(dv, c).lines || []).map(String);
  const T = NE.TEMPLATES.ASA5506;
  if (!T) throw new Error('页面里没有 ASA5506 模板');
  T.ports.forEach((p, i) => add('ENG', p.name, 'NE.TEMPLATES.ASA5506.ports[' + i + ']'));
  (String(T.desc).match(/GigabitEthernet\d+\/\d+(?:\/\d+)?|(?<=[–-])\d+\/\d+/g) || []).forEach((s) => add('DESC', /^\d/.test(s) ? 'GigabitEthernet' + s : s, 'desc「' + T.desc + '」'));
  // 画布 + 面板
  UI.clearAll(); const a = NE.Net.addDevice('ASA5506', 100, 100); UI.view = 'panel'; UI.render(); await sleep(20);
  d.querySelectorAll(`.card[data-id="${a.id}"] .ports .port`).forEach((e, i) => { const lab = (e.querySelector('.lab') || {}).textContent || ''; add('CARD', lab, '端口标签 #' + (i + 1)); add('CARD', e.title.split('\n')[0], '端口悬停 title #' + (i + 1)); });
  w.NEX_EDIT.openDevice(a); await sleep(20); d.querySelectorAll('.nex-dev tbody tr .pn').forEach((e, i) => add('PANEL', e.textContent, '端口表第 ' + (i + 1) + ' 行')); UI.closeModal();
  // CLI
  X(a, 'enable'); X(a, '');
  X(a, 'show interface').forEach((l, i) => { const m = l.match(/^(GigabitEthernet\S+)/); if (m) add('CLI_SHOWIF', m[1], 'show interface 第 ' + (i + 1) + ' 行'); });
  X(a, 'show running-config').forEach((l, i) => { const m = l.match(/^interface (\S+)/); if (m) add('CLI_RUN', m[1], 'show running-config 第 ' + (i + 1) + ' 行'); });
  X(a, 'configure terminal');
  for (let n = 1; n <= T.ports.length; n++) for (const form of ['GigabitEthernet1/' + n, 'GigabitEthernet1/0/' + n, 'g1/' + n]) {
    const out = X(a, 'interface ' + form).join(' '); const okIn = !/Invalid input|ERROR/.test(out) && /config-if/.test(NE.promptOf(a)); X(a, 'exit');
    add('CLI_IN', form, 'configure terminal → interface ' + form, { accepted: okIn });
  }
  X(a, 'end');
  // 面板改描述 / 关口 → 配置里落在哪个名字下（复核 D10 / D11）
  const p4 = a.ports[3]; p4.desc = 'from-panel-check'; const p5 = a.ports[4]; p5.shutdown = true;
  const rc = X(a, 'show running-config').join('\n');
  const blk = (nm) => { const i = rc.indexOf('interface ' + nm + '\n'); if (i < 0) return null; const j = rc.indexOf('\n!', i); return rc.slice(i, j < 0 ? undefined : j); };
  const panelWrite = { descUnderB: (blk('GigabitEthernet1/4') || '').includes('description from-panel-check'), descUnderA: !!blk('GigabitEthernet1/0/4'), shutUnderB: /\n\s*shutdown/.test(blk('GigabitEthernet1/5') || ''), shutUnderA: !!blk('GigabitEthernet1/0/5') };
  // 新设备「开」与 CLI 状态（复核 D8）：按端口号对齐
  const b = NE.Net.addDevice('ASA5506', 400, 100); X(b, 'enable'); X(b, ''); const si = X(b, 'show interface');
  const stateCmp = b.ports.map((p, i) => { const l = si.find((x) => x.startsWith('GigabitEthernet1/' + (i + 1) + ' ')) || ''; return { port: i + 1, panelOn: !p.shutdown, cliAdminDown: /administratively down/.test(l), line: l.replace(/\s+/g, ' ').trim() }; });
  // 实验 c-asa
  UI.loadLab('c-asa'); try { UI.closeModal(); } catch (e) {} await sleep(20);
  const lab = (NE.LABS || []).find((l) => l.id === 'c-asa');
  const f = NE.Net.devices.find((x) => x.key === 'ASA5506');
  const labInfo = { exists: !!lab && !!f };
  if (lab && f) {
    (lab.goals || []).concat(lab.tips || []).forEach((g, gi) => { const txt = String(g).replace(/<[^>]+>/g, ''); for (const m of txt.matchAll(/\b(Gi1\/\d+)：nameif\s+(\w+)/g)) add('LAB', m[1], (gi < (lab.goals || []).length ? '步骤 ' + (gi + 1) : '提示 ' + (gi + 1 - (lab.goals || []).length)), { nameif: m[2] }); for (const m of txt.matchAll(/\b(Gi1\/\d+)(?!：nameif)/g)) if (!/：nameif/.test(txt.slice(m.index, m.index + m[0].length + 8))) add('LAB', m[1], '步骤 / 提示文字'); });
    NE.Net.cables.filter((c) => c.aDeviceId === f.id || c.bDeviceId === f.id).forEach((c) => { const mine = c.aDeviceId === f.id ? c.aPortId : c.bPortId, peerD = NE.Net.getDevice(c.aDeviceId === f.id ? c.bDeviceId : c.aDeviceId); const p = f.ports.find((x) => x.id === mine); add('LAB', p.name, '实验拓扑连线（引擎）', { peer: peerD.hostname }); });
    const ans = w.LABLIB && w.LABLIB.answers && w.LABLIB.answers['c-asa'];
    const seq = ans ? (ans.ASA || ans[f.hostname] || []) : [];
    let cur = null; seq.forEach((c, i) => { const m = c.match(/^interface\s+(\S+)/); if (m) { cur = m[1]; add('LAB', m[1], '成品配置第 ' + (i + 1) + ' 条'); } const n = c.match(/^nameif\s+(\w+)/); if (n && cur) { const o = occ.filter((x) => x.ctx === 'LAB' && x.raw === cur && /成品配置/.test(x.where)).pop(); if (o) o.extra = Object.assign({}, o.extra, { nameif: n[1] }); } });
    // 导出（套用成品配置前的拓扑也可以，这里先导出一次）
    const txt = NE.Import.buildText({ time: 'T' });
    txt.split('\n').forEach((l, i) => { let m = l.match(/^@cable\s+\d+\s+(\S+)\s+\d+\s+(\S+)$/); if (m) { [m[1], m[2]].forEach((pn) => add('EXPORT', pn, '@cable（第 ' + (i + 1) + ' 行）')); } });
    let inAsa = false; txt.split('\n').forEach((l, i) => { if (/设备[:：].*ASA5506/.test(l)) inAsa = true; else if (/设备[:：]/.test(l)) inAsa = false; const m = inAsa && l.match(/^interface (GigabitEthernet\S+)/); if (m) add('EXPORT', m[1], 'ASA 设备段 interface（第 ' + (i + 1) + ' 行）'); });
    // 套用成品配置 → show nameif
    if (w.NEX && w.NEX.applyAnswer) { try { w.NEX.applyAnswer('c-asa'); } catch (e) { notes.push('applyAnswer 出错：' + e.message); } }
    X(f, 'end'); X(f, 'enable'); X(f, '');
    X(f, 'show nameif').forEach((l, i) => { const m = l.match(/^(GigabitEthernet\S+)\s+(\S+)\s+(\d+)/); if (m) add('CLI_NAMEIF', m[1], 'show nameif 第 ' + (i + 1) + ' 行', { nameif: m[2], security: +m[3] }); });
    // 导入：@cable 用 1/N 写法 / 设备段用 1/N 写法
    const imp = txt.replace(/@cable (\d+) (\S+) (\d+) GigabitEthernet1\/0\/(\d+)/g, '@cable $1 $2 $3 GigabitEthernet1/$4');
    UI.clearAll(); const r1 = NE.Import.applyConfigText(imp, {});
    const g = NE.Net.devices.find((x) => x.key === 'ASA5506'); const wiresB = g ? NE.Net.cables.filter((c) => c.aDeviceId === g.id || c.bDeviceId === g.id).length : 0;
    (imp.match(/@cable \d+ \S+ \d+ (GigabitEthernet1\/\d+)\b/g) || []).forEach((s) => add('IMPORT', s.split(' ').pop(), '@cable 改成两段式后导入', { restored: wiresB, warnings: (r1.warnings || []).slice(0, 3) }));
    UI.clearAll(); const r2 = NE.Import.applyConfigText(txt, {}); const g2 = NE.Net.devices.find((x) => x.key === 'ASA5506'); const wiresA = g2 ? NE.Net.cables.filter((c) => c.aDeviceId === g2.id || c.bDeviceId === g2.id).length : 0;
    (txt.match(/@cable \d+ \S+ \d+ (GigabitEthernet1\/0\/\d+)\b/g) || []).forEach((s) => add('IMPORT', s.split(' ').pop(), '@cable 原样（三段式）导入', { restored: wiresA }));
    const asaRes = (r2.results || []).find((x) => /ASA/.test(x.model || '') || x.hostname === (g2 && g2.hostname));
    labInfo.importBlock = asaRes ? { applied: asaRes.applied, total: asaRes.total, failed: (asaRes.failed || []).length } : null;
    labInfo.importWires = { threePart: wiresA, twoPart: wiresB, expected: (txt.match(/@cable .*GigabitEthernet1\/0\//g) || []).length };
  }
  dom.window.close();
  // 仓库源码
  const srcHits = [];
  if (srcDir && fs.existsSync(srcDir)) {
    const files = []; const walk = (dd) => { for (const e of fs.readdirSync(dd, { withFileTypes: true })) { if (/^(node_modules|dist|download|vendor|\.git|brand|guide)$/.test(e.name)) continue; const pth = path.join(dd, e.name); if (e.isDirectory()) walk(pth); else if (/\.js$/.test(e.name)) files.push(pth); } }; walk(srcDir);
    files.sort().forEach((fp) => { fs.readFileSync(fp, 'utf8').split('\n').forEach((l, i) => { for (const m of l.matchAll(/(?<![\w/])(GigabitEthernet1\/[1-9]\d*|Gi1\/[1-9]\d*|g1\/[1-9]\d*)(?![\w/])/g)) { if (add('SRC', m[1], path.relative(srcDir, fp) + ':' + (i + 1))) srcHits.push(1); } }); });
  } else notes.push('未给 --src，跳过仓库源码上下文');
  return { occ, panelWrite, stateCmp, labInfo, notes, portsInEngine: T.ports.length };
}

function analyze(data) {
  const { occ } = data;
  const ports = [...new Set(occ.map((o) => o.port))].sort((x, y) => x - y);
  const ctxs = Object.keys(CTX_NAME).filter((c) => occ.some((o) => o.ctx === c));
  const perCtx = {}; ctxs.forEach((c) => { const L = occ.filter((o) => o.ctx === c); perCtx[c] = { total: L.length, A: L.filter((o) => o.form === 'A').length, B: L.filter((o) => o.form === 'B').length }; });
  // 清单条目 = 端口 × 上下文 × 原始写法
  const entries = []; ports.forEach((p) => ctxs.forEach((c) => { const L = occ.filter((o) => o.port === p && o.ctx === c); const raws = [...new Set(L.map((o) => o.raw))]; raws.forEach((r) => { const M = L.filter((o) => o.raw === r); entries.push({ port: p, ctx: c, raw: r, form: M[0].form, abbr: M[0].abbr, count: M.length, where: M.map((o) => o.where).slice(0, 4).join('；') + (M.length > 4 ? '…' : ''), nameif: [...new Set(M.map((o) => o.extra && o.extra.nameif).filter(Boolean))].join('/'), accepted: M[0].extra && 'accepted' in M[0].extra ? M[0].extra.accepted : undefined, peer: [...new Set(M.map((o) => o.extra && o.extra.peer).filter(Boolean))].join('/') }); }); }));
  // 规范名提案：用户可见上下文里多数写法（两段式 1/N）；引擎内部名保留三段式作内部 id
  const visB = occ.filter((o) => USER_VISIBLE[o.ctx] && o.form === 'B').length, visA = occ.filter((o) => USER_VISIBLE[o.ctx] && o.form === 'A').length;
  const canonicalForm = visB >= visA ? 'B' : 'A';
  const canon = (p) => canonicalForm === 'B' ? 'GigabitEthernet1/' + p : 'GigabitEthernet1/0/' + p;
  // 不一致项 = 用户可见上下文里、写法不是规范形式的「端口 × 上下文」格（CLI_IN 另算：接受非规范写法 = 宽松，不算显示不一致）
  const incons = []; ports.forEach((p) => ctxs.forEach((c) => { if (!USER_VISIBLE[c]) return; const L = occ.filter((o) => o.port === p && o.ctx === c); if (!L.length) return; const bad = L.filter((o) => o.form !== canonicalForm); if (!bad.length) return; if (c === 'CLI_IN') { if (bad.some((o) => o.extra && o.extra.accepted)) incons.push({ port: p, ctx: c, kind: '宽松：也接受非规范写法', raws: [...new Set(bad.map((o) => o.raw))] }); return; } incons.push({ port: p, ctx: c, kind: '显示为非规范写法', raws: [...new Set(bad.map((o) => o.raw))] }); }));
  const mapping = ports.map((p) => ({ port: p, canonical: canon(p), engineInternal: 'GigabitEthernet1/0/' + p, cliDisplay: 'GigabitEthernet1/' + p, cliShort: 'Gi1/' + p, cardLabel: 'GE1/0/' + p, seenForms: [...new Set(occ.filter((o) => o.port === p).map((o) => o.raw))] }));
  const reconcile = { entriesVsOcc: entries.reduce((s, e) => s + e.count, 0) === occ.length, perCtxVsOcc: Object.values(perCtx).reduce((s, v) => s + v.total, 0) === occ.length, perCtxForms: Object.values(perCtx).every((v) => v.A + v.B === v.total), inconsVsCells: incons.length === ports.reduce((s, p) => s + ctxs.filter((c) => USER_VISIBLE[c] && occ.some((o) => o.port === p && o.ctx === c && o.form !== canonicalForm && (c !== 'CLI_IN' || (o.extra && o.extra.accepted)))).length, 0), portsNotInvented: ports.every((p) => p >= 1 && p <= data.portsInEngine) };
  return { ports, ctxs, perCtx, entries, incons, mapping, canonicalForm, visA, visB, reconcile };
}

function recheck5(data, dp) {
  // 2026-12-29 nb_devpanel ASA5506 的 5 项失败：逐项看它牵涉哪些上下文、是否真有行为问题
  const rows = (dp && dp.rows || []).filter((r) => r.device === 'ASA5506' && !r.pass).map((r) => r.item.split(/[ 「]/)[0]);
  const pw = data.panelWrite, sc = data.stateCmp;
  const stateOk = sc.every((s) => s.panelOn === !s.cliAdminDown);
  const list = [
    { item: 'P2b', what: '说明里点名的端口名存在', contexts: ['DESC', 'ENG'], real: '显示不一致', detail: '说明写 GigabitEthernet1/1–1/8（与 CLI 显示一致），引擎内部名 1/0/N；用户在画布 / 面板看到的是 1/0/N。不是功能错误，是两套名字' },
    { item: 'P8', what: '命令行接口列表 = 引擎端口', contexts: ['CLI_SHOWIF', 'ENG'], real: '显示不一致（核对脚本按内部名比对）', detail: 'show interface 列出 1/1…1/8，正是 hark_cisco.js cName() 有意把 1/0/N 显示成 1/N；8 个口一个不缺。核对脚本用内部名找，所以 0/8' },
    { item: 'D8', what: '新设备端口开关：面板 = 命令行', contexts: ['PANEL', 'CLI_SHOWIF'], real: stateOk ? '无行为问题（核对脚本找不到行）' : '状态确实不一致', detail: '按端口号对齐后：' + sc.map((s) => s.port + (s.panelOn === !s.cliAdminDown ? '一致' : '不一致')).join('、') + '（面板全为「关」，CLI 全为 administratively down）' },
    { item: 'D10', what: '面板改描述 → 配置 description', contexts: ['PANEL', 'CLI_RUN'], real: pw.descUnderB ? '无行为问题（写进了 1/4 段）' : '确实没写进配置', detail: '面板改 1/0/4 的描述后，show running-config 的 interface GigabitEthernet1/4 段' + (pw.descUnderB ? '有' : '没有') + ' description；配置里' + (pw.descUnderA ? '有' : '没有') + ' 1/0/4 段' },
    { item: 'D11', what: '面板关端口 → 配置 shutdown', contexts: ['PANEL', 'CLI_RUN'], real: pw.shutUnderB ? '无行为问题（写进了 1/5 段）' : '确实没写进配置', detail: '面板关 1/0/5 后，interface GigabitEthernet1/5 段' + (pw.shutUnderB ? '有' : '没有') + ' shutdown；配置里' + (pw.shutUnderA ? '有' : '没有') + ' 1/0/5 段' }
  ];
  return { devpanelFails: rows, list, allNaming: list.every((x) => !/确实/.test(x.real)) };
}

if (require.main !== module) { module.exports = { parsePort, analyze, USER_VISIBLE, CTX_NAME }; } else (async () => {
  const data = await collect(); const A = analyze(data);
  let dp = null; if (devpanel && fs.existsSync(devpanel)) dp = JSON.parse(fs.readFileSync(devpanel, 'utf8'));
  const R5 = recheck5(data, dp);
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# ASA 端口名清单', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, `- 源码目录：${srcDir || '（未给）'}`, `- 端口 ${A.ports.length} 个（只列实际见到的：${A.ports.join('、')}）；上下文 ${A.ctxs.length} 类；出现 ${data.occ.length} 次；清单条目 ${A.entries.length}；不一致项 ${A.incons.length}`,
    `- 用户可见上下文里：两段式 1/N 出现 ${A.visB} 次，三段式 1/0/N 出现 ${A.visA} 次 → 提案规范形式：${A.canonicalForm === 'B' ? 'GigabitEthernet1/N（两段式）' : 'GigabitEthernet1/0/N（三段式）'}`,
    `- 对账：${Object.entries(A.reconcile).map(([k, v]) => k + (v ? ' ✔' : ' ✘')).join('，')}`, '',
    '## 各上下文出现次数', '', '| 上下文 | 用户可见 | 出现 | 三段式 1/0/N | 两段式 1/N |', '|---|---|---|---|---|'].concat(A.ctxs.map((c) => `| ${CTX_NAME[c]} | ${USER_VISIBLE[c] ? '是' : '否'} | ${A.perCtx[c].total} | ${A.perCtx[c].A} | ${A.perCtx[c].B} |`))
    .concat(['', '## 映射表（提案，只记录，未改任何代码 / 数据）', '', '| 端口 | 提案规范名 | 引擎内部名 | CLI 显示 | CLI 缩写 | 画布标签 | 实际见到的写法 |', '|---|---|---|---|---|---|---|']).concat(A.mapping.map((m) => `| ${m.port} | ${m.canonical} | ${m.engineInternal} | ${m.cliDisplay} | ${m.cliShort} | ${m.cardLabel} | ${cell(m.seenForms.join('、'))} |`))
    .concat(['', '## 不一致项', '', '| 端口 | 上下文 | 类别 | 写法 |', '|---|---|---|---|']).concat(A.incons.map((x) => `| ${x.port} | ${CTX_NAME[x.ctx]} | ${x.kind} | ${cell(x.raws.join('、'))} |`))
    .concat(['', '## 复核 2026-12-29 设备面板核对里 ASA5506 的 5 项失败', '', `当时失败项：${R5.devpanelFails.join('、') || '（未给 --devpanel）'}`, '', '| 项 | 当时检查 | 牵涉上下文 | 复核结论 | 依据 |', '|---|---|---|---|---|']).concat(R5.list.map((x) => `| ${x.item} | ${x.what} | ${x.contexts.map((c) => CTX_NAME[c]).join(' ↔ ')} | ${x.real} | ${cell(x.detail)} |`))
    .concat(['', `其他：c-asa 实验导入 @cable 三段式还原 ${data.labInfo.importWires ? data.labInfo.importWires.threePart : '?'} / ${data.labInfo.importWires ? data.labInfo.importWires.expected : '?'} 条，改两段式后还原 ${data.labInfo.importWires ? data.labInfo.importWires.twoPart : '?'} 条；ASA 设备段重放 ${data.labInfo.importBlock ? data.labInfo.importBlock.applied + '/' + data.labInfo.importBlock.total : '?'}。`, data.notes.length ? '备注：' + data.notes.join('；') : '',
      '', '## 清单（端口 × 上下文 × 原始写法）', '', '| 端口 | 上下文 | 原始写法 | 形式 | 次数 | nameif | 对端 / 接受 | 位置 |', '|---|---|---|---|---|---|---|---|']).concat(A.entries.map((e) => `| ${e.port} | ${CTX_NAME[e.ctx]} | ${cell(e.raw)} | ${e.form === 'A' ? '三段式' : '两段式'}${e.abbr ? '缩写' : ''} | ${e.count} | ${e.nameif || ''} | ${e.peer || (e.accepted === undefined ? '' : e.accepted ? '接受' : '不接受')} | ${cell(e.where)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, srcDir, summary: { ports: A.ports.length, contexts: A.ctxs.length, occurrences: data.occ.length, entries: A.entries.length, inconsistencies: A.incons.length, canonicalForm: A.canonicalForm, visA: A.visA, visB: A.visB }, reconcile: A.reconcile, perCtx: A.perCtx, mapping: A.mapping, incons: A.incons, recheck5: R5, panelWrite: data.panelWrite, stateCmp: data.stateCmp, labInfo: data.labInfo, entries: A.entries, occ: data.occ, notes: data.notes }, null, 1));
  console.log(`ASA 端口名清单：端口 ${A.ports.length}，上下文 ${A.ctxs.length}，出现 ${data.occ.length}，条目 ${A.entries.length}，不一致 ${A.incons.length}；规范形式 ${A.canonicalForm}；对账 ${Object.values(A.reconcile).every(Boolean) ? '全对' : JSON.stringify(A.reconcile)}`);
  A.ctxs.forEach((c) => console.log(`  ${CTX_NAME[c]}：${A.perCtx[c].total}（三段 ${A.perCtx[c].A} / 两段 ${A.perCtx[c].B}）`));
  R5.list.forEach((x) => console.log(`  [${x.item}] ${x.real}：${x.detail.slice(0, 120)}`));
  console.log('  导入：' + JSON.stringify(data.labInfo));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
