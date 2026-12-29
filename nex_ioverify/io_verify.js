/* NEX_IOVERIFY · 导出 / 导入往返核对（小哈 2026-12-29，第二批）· Copyright (c) 2026 MQ
 * 两条导出路径：
 *   A 拓扑文件 .nettopo.json（topo_store：NEX_TOPO.pack / importText；格式标记 format "nex-topo"、version 2）
 *   B 配置文本「导出配置」（cfg_io：NE.Import.buildText / UI.importConfigText；格式标记 @topology v1 … @end + 每台 running-config）
 * 用法：node io_verify.js <网络设备模拟器.html> [--out out] [--name io_report] [--repeat N]
 * 只读：只在内存页面里操作，不改 html 和仓库文件；不改导出导入行为。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const FX = require('./fixtures/cases.js');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'io_report');
const repeat = Math.max(1, parseInt(opt('repeat', '1'), 10) || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const beforeParse = (w) => {
      if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
    };
    const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse });
    setTimeout(() => {
      const w = dom.window; const toasts = [];
      // 提示条：界面所有提示都写进 #toast（UI.toast 与模块内部 toast 同一个元素），用观察器记录
      const tel = w.document.getElementById('toast');
      if (tel) new w.MutationObserver(() => { const t = tel.textContent; if (t) toasts.push(t); }).observe(tel, { childList: true, characterData: true, subtree: true });
      // 拦下载：记下文件名与内容（等同用户拿到的导出文件）
      const downloads = []; const A0 = w.HTMLAnchorElement.prototype.click;
      w.HTMLAnchorElement.prototype.click = function () { if (this.download) downloads.push({ name: this.download, blob: this.__blob }); else return A0.call(this); };
      const B0 = w.Blob; w.Blob = function (parts, o) { const b = new B0(parts, o); b.__text = (parts || []).join(''); return b; };
      w.URL.createObjectURL = (b) => { const u = 'blob:' + downloads.length + Math.random(); w.__lastBlob = b; return u; };
      const A1 = w.HTMLAnchorElement.prototype.click;
      w.HTMLAnchorElement.prototype.click = function () { if (this.download) { downloads.push({ name: this.download, text: w.__lastBlob && w.__lastBlob.__text }); return; } return A1.call(this); };
      res({ w, errs, toasts, downloads, dom });
    }, 1500);
  });
}

// ---------- 指纹：比较往返前后 ----------
function fingerprint(w) {
  const NE = w.NE, N = NE.Net;
  const rc = (d) => { try { return (w.NEX_CISCO && w.NEX_CISCO.isCisco && w.NEX_CISCO.isCisco(d)) ? w.NEX_CISCO.runningConfig(d).join('\n') : NE.runningConfig(d).join('\n'); } catch (e) { return 'ERR ' + e.message; } };
  const host = (id) => { const d = N.devices.find((x) => x.id === id); return d ? d.hostname : '?'; };
  const pname = (did, pid) => { const d = N.devices.find((x) => x.id === did); const p = d && d.ports.find((x) => x.id === pid); return p ? p.name : '?'; };
  const pcip = (d) => d.type === 'pc' || d.type === 'server' ? (d.ports || []).map((p) => (p.ip || '') + '/' + (p.mask || '') + ' gw ' + (p.gateway || '')).join(';') : '';
  return {
    devices: N.devices.map((d) => ({ hostname: d.hostname, key: d.key, model: d.model, vendor: d.vendor, x: Math.round(d.x), y: Math.round(d.y), config: rc(d).replace(/^#?\s*(Last configuration|time|!.*Last).*$/gmi, '').replace(/\n{2,}/g, '\n').trim(), pc: pcip(d) })),
    cables: N.cables.map((c) => [host(c.aDeviceId) + ':' + pname(c.aDeviceId, c.aPortId), host(c.bDeviceId) + ':' + pname(c.bDeviceId, c.bPortId)].sort().join(' ↔ ') + (c.netq && (+c.netq.delay || +c.netq.jitter || +c.netq.loss) ? ` [netq ${+c.netq.delay || 0}/${+c.netq.jitter || 0}/${+c.netq.loss || 0}]` : '') + (c.fault ? ` [fault ${typeof c.fault === 'object' ? c.fault.type || JSON.stringify(c.fault) : c.fault}]` : '')),
    labels: (N.labels || []).map((l) => `${Math.round(l.x)},${Math.round(l.y)} ${l.text}`),
    zones: (N.zones || []).map((z) => `${Math.round(z.x)},${Math.round(z.y)} ${Math.round(z.w)}x${Math.round(z.h)} ${z.color} ${z.name}`),
    pan: `${Math.round(w.NE.UI.panX)},${Math.round(w.NE.UI.panY)} x${(+w.NE.UI.scale).toFixed(2)}`
  };
}
// 列表比较：丢失 / 多出（重复）/ 改名 / 顺序变化 / 内容变化
function diffList(a, b, keyOf) {
  keyOf = keyOf || ((x) => (typeof x === 'string' ? x : JSON.stringify(x)));
  const ka = a.map(keyOf), kb = b.map(keyOf);
  const lost = ka.filter((k) => !kb.includes(k)), extra = kb.filter((k) => !ka.includes(k));
  const dup = kb.filter((k, i) => kb.indexOf(k) !== i);
  const same = ka.filter((k) => kb.includes(k));
  const reordered = same.length > 1 && same.join('\n') !== kb.filter((k) => ka.includes(k)).join('\n');
  return { lost, extra, dup, reordered, equal: !lost.length && !extra.length && !dup.length && !reordered && ka.length === kb.length };
}
function diffDevices(A, B) {
  const out = [];
  const ha = A.map((d) => d.hostname), hb = B.map((d) => d.hostname);
  const L = diffList(ha, hb);
  if (L.lost.length) out.push('丢失设备：' + L.lost.join('、'));
  if (L.extra.length) out.push('多出 / 改名后的设备：' + L.extra.join('、'));
  if (L.dup.length) out.push('重复设备：' + L.dup.join('、'));
  if (L.reordered) out.push('设备顺序变化：' + hb.join(' → '));
  A.forEach((d) => {
    const e = B.find((x) => x.hostname === d.hostname); if (!e) return;
    ['key', 'model', 'vendor', 'x', 'y', 'pc'].forEach((f) => { if (String(d[f]) !== String(e[f])) out.push(`${d.hostname}.${f}：${d[f]} → ${e[f]}`); });
    if (d.config !== e.config) {
      const la = d.config.split('\n'), lb = e.config.split('\n');
      const lost = la.filter((l) => !lb.includes(l)), add = lb.filter((l) => !la.includes(l));
      out.push(`${d.hostname} 配置不同：少 ${lost.length} 行${lost.length ? '（' + lost.slice(0, 3).map((x) => x.trim()).join(' | ') + '）' : ''}，多 ${add.length} 行${add.length ? '（' + add.slice(0, 3).map((x) => x.trim()).join(' | ') + '）' : ''}${!lost.length && !add.length ? '（仅行序不同）' : ''}`);
    }
  });
  return out;
}
function ping(w, host, ip) { const d = w.NE.Net.devices.find((x) => x.hostname === host); if (!d) return '(无此设备)'; return (w.NE.execute(d, 'ping ' + ip).lines || []).join('\n'); }
const okPing = (t) => /Reply from|bytes from|!!!!/.test(t) && !/Received = 0|100(\.0+)?% packet loss/.test(t);
const modalText = (w) => { const m = w.document.querySelector('#mask.on .modal, #mask.on'); return m ? m.textContent.replace(/\s+/g, ' ').trim().slice(0, 300) : ''; };

// 搭一份覆盖面较广的拓扑：实验 + 成品配置 + 备注 + 分区框 + 连线质量 + 一条模拟故障
function buildScenario(w, sc) {
  const NE = w.NE; NE.UI.loadLab(sc.lab); if (w.NEX && w.NEX.applyAnswer) w.NEX.applyAnswer(sc.lab);
  try { w.NEX_CLOCK && w.NEX_CLOCK.advance(60); } catch (e) {}
  ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach((f) => { try { NE[f](); } catch (e) {} });
  NE.Net.devices.forEach((d) => { if (d.type === 'router') try { NE.execute(d, 'display ospf peer'); } catch (e) {} });
  if (sc.extras) {
    NE.Net.labels = (NE.Net.labels || []).concat([{ id: 'lbl1', x: 40, y: 30, text: '备注：往返测试 "引号" 与 中文', color: '#e6edf3' }]);
    NE.Net.zones = (NE.Net.zones || []).concat([{ id: 'zone1', x: 10, y: 10, w: 300, h: 200, color: '#2f81f7', name: '分区 A' }]);
    const c = NE.Net.cables[0]; if (c) c.netq = { delay: 12, jitter: 3, loss: 1 };
    const c2 = NE.Net.cables[NE.Net.cables.length - 1]; if (c2 && c2 !== c) c2.fault = { type: 'crc' };
  }
  NE.UI.panX = 37; NE.UI.panY = -21; NE.UI.scale = 0.9;
  NE.UI.persist(); NE.UI.render && NE.UI.render();
}

async function run() {
  const rows = []; const add = (r) => rows.push(Object.assign({ evidence: '', note: '' }, r));
  // ===================== A 拓扑文件 =====================
  for (const sc of FX.scenarios) {
    const p = await load(); const w = p.w, NE = w.NE, T = w.NEX_TOPO;
    await new Promise((r) => T.whenReady(r));
    buildScenario(w, sc);
    const before = fingerprint(w); const pingBefore = okPing(ping(w, sc.ping[0], sc.ping[1]));
    // 存进图库并导出（用界面同一函数：图库管理「导出」= exportOne → pack）
    const saved = T.saveCurrent(sc.name, '往返测试备注');
    await sleep(50);
    const t0 = T.get(saved && saved.id || NE.UI.current);
    const text = T.pack([t0]); let obj = null; try { obj = JSON.parse(text); } catch (e) {}
    add({ route: 'A', id: `A-${sc.id}-1`, case: `${sc.lab} 导出 .nettopo.json 的格式标记`, input: `图库保存「${sc.name}」后 NEX_TOPO.pack（= 图库管理「导出」）`, expect: 'format = nex-topo，version = 2，有 exported 时间，topologies[0] 含 name / note / time / data', actual: obj ? `format=${obj.format} version=${obj.version} exported=${obj.exported ? '有' : '无'} 字段=${Object.keys(obj.topologies[0] || {}).join(',')}` : '不是 JSON', pass: !!obj && obj.format === 'nex-topo' && obj.version === 2 && !!obj.exported && ['name', 'note', 'time', 'data'].every((k) => k in obj.topologies[0]), evidence: text.slice(0, 120).replace(/\s+/g, ' ') });
    const dataKeys = obj ? Object.keys(obj.topologies[0].data || {}) : [];
    add({ route: 'A', id: `A-${sc.id}-2`, case: '导出内容包含哪些部分', input: 'topologies[0].data 的键', expect: '含 devices / cables / labels / zones / seq / pan', actual: dataKeys.join(', '), pass: ['devices', 'cables', 'labels', 'zones', 'seq', 'pan'].every((k) => dataKeys.includes(k)) });
    // 清空后导入（新页面 = 另一台电脑 / 清过数据的浏览器）
    const p2 = await load(); const w2 = p2.w, T2 = w2.NEX_TOPO; await new Promise((r) => T2.whenReady(r));
    const nBefore = T2.list().length; const r1 = T2.importText(text, fileOf(sc.name)); await sleep(150);
    const after = fingerprint(w2); const imp = T2.list().filter((x) => x.name.startsWith(sc.name));
    add({ route: 'A', id: `A-${sc.id}-3`, case: '在空白浏览器里导入：进图库并打开', input: `importText(导出文本, "${fileOf(sc.name)}")`, expect: '返回 list；图库多 1 份；提示「已导入 1 个拓扑到图库并打开」', actual: `返回 ${r1}；图库 ${nBefore} → ${T2.list().length}；提示：${p2.toasts.slice(-2).join(' / ')}`, pass: r1 === 'list' && T2.list().length === nBefore + 1 && p2.toasts.some((m) => /已导入 1 个拓扑到图库并打开/.test(m)) });
    add({ route: 'A', id: `A-${sc.id}-4`, case: '名称、备注、时间保留', input: '比对图库条目', expect: `名称「${sc.name}」、备注「往返测试备注」、时间与导出一致`, actual: imp[0] ? `名称「${imp[0].name}」 备注「${imp[0].note}」 时间 ${imp[0].time}（原 ${t0.time}）` : '没找到导入条目', pass: !!imp[0] && imp[0].name === sc.name && imp[0].note === '往返测试备注' && imp[0].time === t0.time });
    const dd = diffDevices(before.devices, after.devices);
    add({ route: 'A', id: `A-${sc.id}-5`, case: '设备：数量、顺序、名称、型号、坐标、运行配置', input: `${before.devices.length} 台设备逐台比对`, expect: '完全一致', actual: dd.length ? dd.join('；').slice(0, 400) : `一致（${after.devices.length} 台）`, pass: !dd.length });
    const dc = diffList(before.cables, after.cables);
    add({ route: 'A', id: `A-${sc.id}-6`, case: '连线：端点、连线质量、模拟故障', input: `${before.cables.length} 条连线`, expect: '完全一致（含 netq 12/3/1 与 crc 模拟故障）', actual: dc.equal ? `一致（${after.cables.length} 条）` : `丢 ${dc.lost.join('；')} 多 ${dc.extra.join('；')}${dc.reordered ? ' 顺序变' : ''}`, pass: dc.equal, evidence: before.cables.filter((c) => /netq|fault/.test(c)).join('；') });
    const dl = diffList(before.labels, after.labels), dz = diffList(before.zones, after.zones);
    add({ route: 'A', id: `A-${sc.id}-7`, case: '文字备注与分区框', input: `备注 ${before.labels.length} 条、分区框 ${before.zones.length} 个`, expect: '完全一致', actual: dl.equal && dz.equal ? '一致' : `备注 丢 ${dl.lost} 多 ${dl.extra}；分区框 丢 ${dz.lost} 多 ${dz.extra}`, pass: dl.equal && dz.equal });
    add({ route: 'A', id: `A-${sc.id}-8`, case: '画布平移缩放', input: '导出前 pan 37,-21 x0.90', expect: '记录（pan 在 data 里；打开时 load 会再适应画布）', actual: `导入后 ${after.pan}`, pass: true, note: after.pan === before.pan ? '保留' : '打开后被 fitView 重新适应（设计如此：topo_store.load 打开后 fitView）' });
    const pingAfter = okPing(ping(w2, sc.ping[0], sc.ping[1]));
    add({ route: 'A', id: `A-${sc.id}-9`, case: '导入后功能可用', input: `${sc.ping[0]} ping ${sc.ping[1]}`, expect: `与导出前一致（导出前：${pingBefore ? '通' : '不通'}）`, actual: pingAfter ? '通' : '不通', pass: pingAfter === pingBefore });
    // 同一文件再导一次：重复与改名
    const r2 = T2.importText(text, fileOf(sc.name)); await sleep(100);
    const names = T2.list().map((x) => x.name).filter((n) => n.startsWith(sc.name));
    add({ route: 'A', id: `A-${sc.id}-10`, case: '同一文件再导入一次', input: '再次 importText 同一文本', expect: '记录：再多一份，重名自动加「（2）」', actual: `返回 ${r2}；同名条目：${names.join('、')}`, pass: r2 === 'list' && names.length === 2 && names.includes(sc.name + '（2）'), note: '重复是设计行为（导入不去重），新份改名' });
    p.dom.window.close(); p2.dom.window.close();
  }
  // 多份拓扑一个文件：顺序
  {
    const p = await load(); const w = p.w, T = w.NEX_TOPO; await new Promise((r) => T.whenReady(r));
    const items = FX.multi.map((m, i) => { w.NE.UI.loadLab(m.lab); w.NE.UI.persist(); return { name: m.name, note: 'n' + i, time: '2026-12-0' + (i + 1) + ' 10:00', data: w.localStorage.getItem(w.NE.UI.LS_KEY) }; });
    const text = T.pack(items);
    const p2 = await load(); const T2 = p2.w.NEX_TOPO; await new Promise((r) => T2.whenReady(r));
    const r = T2.importText(text, 'multi.nettopo.json'); await sleep(100);
    const got = T2.list().map((x) => x.name).filter((n) => FX.multi.some((m) => m.name === n));
    add({ route: 'A', id: 'A-M-1', case: '一个文件多份拓扑：全部导入、顺序', input: `pack ${items.length} 份：${FX.multi.map((m) => m.name).join(' → ')}`, expect: `图库新增 ${items.length} 份，列表顺序与文件顺序一致；多份时不自动打开`, actual: `返回 ${r}；图库顺序：${got.join(' → ')}；提示：${p2.toasts.slice(-1)}`, pass: r === 'list' && got.join('|') === FX.multi.map((m) => m.name).join('|') && p2.toasts.some((m) => /已导入 3 个拓扑到图库$/.test(m)) });
    const t = T2.list().find((x) => x.name === FX.multi[1].name);
    add({ route: 'A', id: 'A-M-2', case: '多份时每份的设备数、备注、时间', input: `第 2 份「${FX.multi[1].name}」`, expect: '设备数、备注 n1、时间 2026-12-02 10:00 与导出一致', actual: t ? `设备 ${t.devices}、备注 ${t.note}、时间 ${t.time}` : '没找到', pass: !!t && t.note === 'n1' && t.time === '2026-12-02 10:00' && t.devices > 0 });
    p.dom.window.close(); p2.dom.window.close();
  }
  // ===================== B 配置文本 =====================
  for (const sc of FX.scenarios) {
    const p = await load(); const w = p.w, NE = w.NE;
    buildScenario(w, sc);
    const before = fingerprint(w); const pingBefore = okPing(ping(w, sc.ping[0], sc.ping[1]));
    const text = NE.Import.buildText({ time: '2026-12-29 16:00:00（北京时间）' });
    const lines = text.split('\n');
    add({ route: 'B', id: `B-${sc.id}-1`, case: `${sc.lab} 导出配置的格式标记`, input: 'NE.Import.buildText（= 工具条「导出配置」）', expect: '含 @topology v1、每台 @device、@cable、@end、每台「设备：名字（型号）」段', actual: `@topology v1:${lines.includes('@topology v1') ? '有' : '无'} @device:${lines.filter((l) => /^@device /.test(l)).length} @cable:${lines.filter((l) => /^@cable /.test(l)).length} @netq:${lines.filter((l) => /^@netq /.test(l)).length} @note:${lines.filter((l) => /^@note /.test(l)).length} @zone:${lines.filter((l) => /^@zone /.test(l)).length} @end:${lines.includes('@end') ? '有' : '无'} 设备段:${lines.filter((l) => /^设备：/.test(l)).length}`, pass: lines.includes('@topology v1') && lines.includes('@end') && lines.filter((l) => /^@device /.test(l)).length === before.devices.length && lines.filter((l) => /^设备：/.test(l)).length === before.devices.length, evidence: lines.filter((l) => /^@/.test(l)).slice(0, 3).join(' | ') });
    add({ route: 'B', id: `B-${sc.id}-2`, case: '导出配置是否带模拟故障与画布视图', input: '查找 fault / pan 相关行', expect: '记录（格式说明里没有这两项）', actual: `fault：${/crc|fault/i.test(lines.filter((l) => /^@/.test(l)).join('\n')) ? '有' : '无'}；pan：无对应行`, pass: true, note: '格式说明 @topology v1 只列 device / os / cable / netq / note / zone' });
    // 新页面导入
    const p2 = await load(); const w2 = p2.w, NE2 = w2.NE;
    NE2.UI.clearAll && NE2.UI.clearAll();
    const res = NE2.UI.importConfigText(text, '导出配置.txt'); await sleep(150);
    ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach((f) => { try { NE2[f](); } catch (e) {} });
    try { w2.NEX_CLOCK && w2.NEX_CLOCK.advance(60); } catch (e) {}
    NE2.Net.devices.forEach((d) => { if (d.type === 'router') try { NE2.execute(d, 'display ospf peer'); } catch (e) {} });
    const after = fingerprint(w2);
    add({ route: 'B', id: `B-${sc.id}-3`, case: '在空白画布导入配置', input: 'UI.importConfigText(导出文本, "导出配置.txt")', expect: 'ok，提示「导入成功」，无未生效命令', actual: `ok=${res && res.ok} bad=${res && res.bad}；提示：${p2.toasts.slice(-1)}；${(res && res.message || '').slice(0, 80)}`, pass: !!res && res.ok && !res.bad && p2.toasts.some((m) => m === '导入成功'), evidence: res && res.bad ? (res.results || []).filter((r) => r.failed && r.failed.length).map((r) => r.hostname + '：' + r.failed.slice(0, 2).map((f) => (f.cmd || f) + (f.err ? ' ' + f.err : '')).join('；')).join(' / ').slice(0, 300) : '' });
    const dd = diffDevices(before.devices, after.devices);
    add({ route: 'B', id: `B-${sc.id}-4`, case: '设备：数量、顺序、名称、型号、坐标、运行配置', input: `${before.devices.length} 台逐台比对`, expect: '完全一致', actual: dd.length ? dd.join('；').slice(0, 500) : `一致（${after.devices.length} 台）`, pass: !dd.length });
    const strip = (a) => a.map((c) => c.replace(/ \[fault[^\]]*\]/, ''));
    const dc = diffList(strip(before.cables), strip(after.cables));
    add({ route: 'B', id: `B-${sc.id}-5`, case: '连线端点与连线质量', input: `${before.cables.length} 条连线（不比模拟故障，见 B-2）`, expect: '完全一致（含 netq 12/3/1）', actual: dc.equal ? `一致（${after.cables.length} 条）` : `丢 ${dc.lost.join('；')} 多 ${dc.extra.join('；')}${dc.reordered ? ' 顺序变' : ''}`, pass: dc.equal });
    const faultKept = after.cables.some((c) => /fault/.test(c));
    add({ route: 'B', id: `B-${sc.id}-6`, case: '模拟故障是否随配置文本往返', input: '导出前有 1 条 crc 模拟故障', expect: '记录', actual: faultKept ? '保留' : '丢失（导入后连线无故障）', pass: true, note: faultKept ? '' : '格式不含故障，属已知范围；如需保留要扩展 @topology 格式（主体决定）' });
    const dl = diffList(before.labels, after.labels), dz = diffList(before.zones, after.zones);
    add({ route: 'B', id: `B-${sc.id}-7`, case: '文字备注与分区框', input: `备注 ${before.labels.length}、分区框 ${before.zones.length}`, expect: '完全一致', actual: dl.equal && dz.equal ? '一致' : `备注 丢 ${dl.lost.join('；')} 多 ${dl.extra.join('；')}；分区框 丢 ${dz.lost.join('；')} 多 ${dz.extra.join('；')}`, pass: dl.equal && dz.equal });
    const pingAfter = okPing(ping(w2, sc.ping[0], sc.ping[1]));
    add({ route: 'B', id: `B-${sc.id}-8`, case: '导入后功能可用', input: `${sc.ping[0]} ping ${sc.ping[1]}`, expect: `与导出前一致（导出前：${pingBefore ? '通' : '不通'}）`, actual: pingAfter ? '通' : '不通', pass: pingAfter === pingBefore });
    // 导入两次：同名设备
    const n0 = NE2.Net.devices.length; const res2 = NE2.UI.importConfigText(text, '导出配置.txt'); await sleep(100);
    add({ route: 'B', id: `B-${sc.id}-9`, case: '画布已有同名设备时再导入同一文件', input: '再次 importConfigText', expect: '记录：按主机名配到已有设备还是新建、是否重复', actual: `设备 ${n0} → ${NE2.Net.devices.length}；ok=${res2 && res2.ok}；${(res2 && res2.message || '').slice(0, 100)}`, pass: true, note: NE2.Net.devices.length === n0 ? '按主机名合并到已有设备，不重复' : '新建了设备（可能重复）' });
    p.dom.window.close(); p2.dom.window.close();
  }
  // ===================== 错误用例 =====================
  for (const ec of FX.errors) {
    const p = await load(); const w = p.w, NE = w.NE, T = w.NEX_TOPO; await new Promise((r) => T.whenReady(r));
    if (ec.prep === 'lab') { NE.UI.loadLab('static'); NE.UI.persist(); }
    if (ec.prep === 'empty') { NE.UI.clearAll && NE.UI.clearAll(); }
    const text = typeof ec.text === 'function' ? ec.text(w) : ec.text; await sleep(30); p.toasts.length = 0;
    const lib0 = T.list().length, dev0 = NE.Net.devices.length; let ret, threw = '';
    try { ret = ec.via === 'config' ? NE.UI.importConfigText(text, ec.file) : T.importText(text, ec.file); } catch (e) { threw = e.message; }
    await sleep(150);
    let loadMsg = '';
    if (ec.thenLoad && T.list().length > lib0) { const nt = T.list()[0]; try { T.load(nt.id); await sleep(80); loadMsg = '打开后设备 ' + NE.Net.devices.length + ' 台'; } catch (e) { loadMsg = '打开时抛异常：' + e.message; } }
    const r = { ret: ret && typeof ret === 'object' ? { ok: ret.ok, bad: ret.bad, message: ret.message, warnings: ret.warnings } : ret, threw, toasts: p.toasts.slice(), modal: modalText(w), libDelta: T.list().length - lib0, devDelta: NE.Net.devices.length - dev0, loadMsg, errs: p.errs.slice() };
    const actual = [threw ? '抛异常：' + threw : '返回 ' + (typeof r.ret === 'object' && r.ret ? `ok=${r.ret.ok}${r.ret.bad ? ' bad=' + r.ret.bad : ''}` : String(r.ret)), r.toasts.length ? '提示：' + r.toasts.slice(-2).join(' / ') : '无提示', r.ret && r.ret.message ? '消息：' + String(r.ret.message).slice(0, 120) : '', r.ret && r.ret.warnings && r.ret.warnings.length ? '警告：' + r.ret.warnings.slice(0, 2).join('；') : '', `图库 +${r.libDelta}、画布设备 ${r.devDelta >= 0 ? '+' : ''}${r.devDelta}`, r.loadMsg].filter(Boolean).join('；');
    let pass = false; try { pass = !!ec.check(r); } catch (e) { pass = false; }
    add({ route: ec.via === 'config' ? 'B' : 'A', id: ec.id, case: ec.case, input: ec.inputDesc, expect: ec.expect, actual, pass, evidence: r.modal ? '弹窗：' + r.modal.slice(0, 160) : '', note: ec.note || '' });
    p.dom.window.close();
  }
  return rows;
}
function fileOf(n) { return String(n).replace(/[\\/:*?"<>|]/g, '_') + '.nettopo.json'; }

if (require.main !== module) { module.exports = { diffList, diffDevices, okPing }; } else (async () => {
  const runs = []; for (let k = 0; k < repeat; k++) runs.push(await run());
  const rows = runs[0];
  const sig = (rs) => rs.map((r) => r.id + (r.pass ? 1 : 0)).join('|'); const stable = runs.every((r) => sig(r) === sig(rows));
  const S = { total: rows.length, pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, A: rows.filter((r) => r.route === 'A').length, B: rows.filter((r) => r.route === 'B').length, errors: rows.filter((r) => /^E/.test(r.id)).length };
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 导出 / 导入往返核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, '- 路径 A：拓扑文件 .nettopo.json（format nex-topo, version 2）；路径 B：导出配置文本（@topology v1 + running-config）',
    `- 结果：共 ${S.total} 项（A ${S.A}，B ${S.B}，其中错误用例 ${S.errors}），通过 ${S.pass}，失败 ${S.fail}；重复 ${repeat} 次${stable ? '一致' : '不一致'}`, '- 「记录」类用例（预期写「记录」）只登记实际行为，一律记通过；结论看「说明」列。', '',
    '| 编号 | 路径 | 用例 | 输入 / 前置 | 预期 | 实际 | 结果 | 证据 | 说明 |', '|---|---|---|---|---|---|---|---|---|']
    .concat(rows.map((r) => `| ${r.id} | ${r.route} | ${cell(r.case)} | ${cell(r.input)} | ${cell(r.expect)} | ${cell(r.actual)} | ${r.pass ? '通过' : '失败'} | ${cell(r.evidence)} | ${cell(r.note)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, summary: S, stable, rows }, null, 1));
  console.log(`导出导入核对：共 ${S.total} 项，通过 ${S.pass}，失败 ${S.fail}；重复 ${repeat} 次${stable ? '一致' : '不一致'}；报告 ${path.join(outDir, name)}.md`);
  rows.filter((r) => !r.pass).forEach((r) => console.log(`  ✘ ${r.id} ${r.case} —— 预期 ${r.expect}；实际 ${r.actual}`));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
