/* NEX_SAVEOPEN · 拓扑保存 / 重新打开核对（小哈 2026-12-29，第二批）· Copyright (c) 2026 MQ
 * 走用户实际用的入口：编辑工具条「保存 / 另存为」（NEX_EDIT.save / saveAs，名字框用 prompt 输入）、图库打开（NEX_TOPO.load）、
 * 覆盖保存（NEX_TOPO.overwrite）、当前拓扑自动写回（UI.persist 钩子）、刷新页面后从浏览器存储恢复（新开页面并带上原 localStorage）。
 * 比对：设备（数量 / 顺序 / 名称 / 型号 / 坐标 / 运行配置 / PC 地址）、连线（端点 / 连线质量 / 模拟故障）、文字备注、分区框、画布视图、
 *       命令行状态（所在视图提示符、历史命令、终端记录）、图库条目（名称 / 备注 / 时间 / 设备数）。
 * 用法：node saveopen_verify.js <网络设备模拟器.html> [--out out] [--name saveopen_report] [--repeat N]
 * 只读：不改页面、仓库与保存 / 打开行为。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'saveopen_report');
const repeat = Math.max(1, parseInt(opt('repeat', '1'), 10) || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load(storage) {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) {
      if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      if (storage) Object.keys(storage).forEach((k) => w.localStorage.setItem(k, storage[k]));
      w.__promptAnswers = []; w.prompt = () => (w.__promptAnswers.length ? w.__promptAnswers.shift() : null);
    } });
    setTimeout(() => {
      const w = dom.window; const toasts = []; const tel = w.document.getElementById('toast');
      if (tel) new w.MutationObserver(() => { if (tel.textContent) toasts.push(tel.textContent); }).observe(tel, { childList: true, characterData: true, subtree: true });
      const ready = new Promise((r) => (w.NEX_TOPO && w.NEX_TOPO.whenReady ? w.NEX_TOPO.whenReady(r) : r()));
      ready.then(() => res({ w, toasts, errs, dom }));
    }, 1500);
  });
}
const dumpStorage = (w) => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };

function fingerprint(w) {
  const NE = w.NE, N = NE.Net;
  const rc = (d) => { try { return (w.NEX_CISCO && w.NEX_CISCO.isCisco && w.NEX_CISCO.isCisco(d)) ? w.NEX_CISCO.runningConfig(d).join('\n') : NE.runningConfig(d).join('\n'); } catch (e) { return 'ERR ' + e.message; } };
  const host = (id) => { const d = N.devices.find((x) => x.id === id); return d ? d.hostname : '?'; };
  const pname = (did, pid) => { const d = N.devices.find((x) => x.id === did); const p = d && d.ports.find((x) => x.id === pid); return p ? p.name : '?'; };
  const prompt = (d) => { try { return NE.promptOf ? NE.promptOf(d) : ''; } catch (e) { return ''; } };
  return {
    devices: N.devices.map((d) => ({ hostname: d.hostname, key: d.key, model: d.model, x: Math.round(d.x), y: Math.round(d.y), config: rc(d).replace(/^.*(Last configuration|time).*$/gmi, '').replace(/\n{2,}/g, '\n').trim(), pc: d.type === 'pc' || d.type === 'server' ? (d.ports || []).map((p) => (p.ip || '') + '/' + (p.mask || '') + ' gw ' + (p.gateway || '')).join(';') : '', prompt: prompt(d), history: ((d.cli && d.cli.history) || d.history || []).length, logs: (d.logs || []).length })),
    cables: N.cables.map((c) => [host(c.aDeviceId) + ':' + pname(c.aDeviceId, c.aPortId), host(c.bDeviceId) + ':' + pname(c.bDeviceId, c.bPortId)].sort().join(' ↔ ') + (c.netq && (+c.netq.delay || +c.netq.jitter || +c.netq.loss) ? ` [netq ${+c.netq.delay || 0}/${+c.netq.jitter || 0}/${+c.netq.loss || 0}]` : '') + (c.fault ? ` [fault ${typeof c.fault === 'object' ? c.fault.type : c.fault}]` : '')),
    labels: (N.labels || []).map((l) => `${Math.round(l.x)},${Math.round(l.y)} ${l.text}`),
    zones: (N.zones || []).map((z) => `${Math.round(z.x)},${Math.round(z.y)} ${Math.round(z.w)}x${Math.round(z.h)} ${z.color} ${z.name}`),
    pan: `${Math.round(NE.UI.panX)},${Math.round(NE.UI.panY)} x${(+NE.UI.scale).toFixed(2)}`
  };
}
function diffList(a, b) {
  const lost = a.filter((k) => !b.includes(k)), extra = b.filter((k) => !a.includes(k)), dup = b.filter((k, i) => b.indexOf(k) !== i);
  const same = a.filter((k) => b.includes(k)); const reordered = same.length > 1 && same.join('\n') !== b.filter((k) => a.includes(k)).join('\n');
  return { lost, extra, dup, reordered, equal: !lost.length && !extra.length && !dup.length && !reordered && a.length === b.length };
}
function compare(A, B, fields) {
  const out = []; fields = fields || ['key', 'model', 'x', 'y', 'config', 'pc'];
  const L = diffList(A.devices.map((d) => d.hostname), B.devices.map((d) => d.hostname));
  if (L.lost.length) out.push('丢失设备 ' + L.lost.join('、')); if (L.extra.length) out.push('多出 / 改名设备 ' + L.extra.join('、')); if (L.dup.length) out.push('重复设备 ' + L.dup.join('、')); if (L.reordered) out.push('设备顺序变化');
  A.devices.forEach((d) => { const e = B.devices.find((x) => x.hostname === d.hostname); if (!e) return; fields.forEach((f) => { if (String(d[f]) !== String(e[f])) out.push(`${d.hostname}.${f === 'config' ? '运行配置' : f} 变化` + (f === 'config' ? '' : `：${d[f]} → ${e[f]}`)); }); });
  const C = diffList(A.cables, B.cables); if (!C.equal) out.push(`连线：丢 ${C.lost.join('；') || 0} 多 ${C.extra.join('；') || 0}${C.reordered ? ' 顺序变' : ''}`);
  const Lb = diffList(A.labels, B.labels); if (!Lb.equal) out.push('文字备注变化');
  const Z = diffList(A.zones, B.zones); if (!Z.equal) out.push('分区框变化');
  return out;
}
const okPing = (t) => /Reply from|bytes from/.test(t) && !/Received = 0|100(\.0+)?% packet loss/.test(t);
const ping = (w, h, ip) => { const d = w.NE.Net.devices.find((x) => x.hostname === h); return d ? (w.NE.execute(d, 'ping ' + ip).lines || []).join('\n') : ''; };
function buildMulti(w) {
  const NE = w.NE; NE.UI.loadLab('ospf'); try { NE.UI.closeModal(); } catch (e) {} w.NEX.applyAnswer('ospf');
  try { w.NEX_CLOCK && w.NEX_CLOCK.advance(60); } catch (e) {} ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach((f) => { try { NE[f](); } catch (e) {} });
  NE.Net.devices.forEach((d) => { if (d.type === 'router') try { NE.execute(d, 'display ospf peer'); } catch (e) {} });
  NE.Net.labels = (NE.Net.labels || []).concat([{ id: 'l1', x: 40, y: 30, text: '保存测试备注', color: '#e6edf3' }]);
  NE.Net.zones = (NE.Net.zones || []).concat([{ id: 'z1', x: 10, y: 10, w: 300, h: 200, color: '#2f81f7', name: '分区 A' }]);
  NE.Net.cables[0].netq = { delay: 12, jitter: 3, loss: 1 }; NE.Net.cables[NE.Net.cables.length - 1].fault = { type: 'crc' };
  // 命令行状态：R1 停在接口视图，敲过几条命令
  const r1 = NE.Net.devices.find((d) => d.hostname === 'R1'); ['system-view', 'interface GigabitEthernet0/0/1', 'display this'].forEach((c) => NE.execute(r1, c));
  NE.UI.panX = 37; NE.UI.panY = -21; NE.UI.scale = 0.9; NE.UI.persist(); NE.UI.render && NE.UI.render();
}

async function run() {
  const rows = []; const add = (r) => rows.push(Object.assign({ evidence: '', note: '' }, r));
  // S1 空拓扑
  {
    const p = await load(); const w = p.w, T = w.NEX_TOPO; w.NE.UI.clearAll(); p.toasts.length = 0; const n0 = T.list().length;
    w.__promptAnswers.push('空的'); const r = w.NEX_EDIT.save(); await sleep(100);
    add({ id: 'S1-1', case: '空拓扑：点「保存」', input: '清空画布 → 编辑工具条「保存」', expect: '不保存，提示「画布是空的，先搭点东西再保存」', actual: `返回 ${r}；图库 ${n0} → ${T.list().length}；提示：${p.toasts.slice(-1)}`, pass: r === null && T.list().length === n0 && p.toasts.some((m) => /画布是空的，先搭点东西再保存/.test(m)) });
    const t = T.create('新建空拓扑'); await sleep(50);
    T.load(t.id); await sleep(80); p.toasts.length = 0; w.NE.UI.loadLab('static'); try { w.NE.UI.closeModal(); } catch (e) {} await sleep(30); p.toasts.length = 0;
    T.load(t.id); await sleep(120);
    add({ id: 'S1-2', case: '空拓扑：「新建」的空拓扑再从图库打开', input: 'NEX_TOPO.create（= 图库「新建」）→ 切到别的实验 → 从图库打开它', expect: '画布变空、设为当前拓扑，不报错（新建时提示「改动会自动存进图库」）', actual: `图库条目设备 ${t.devices} 台；打开后画布设备 ${w.NE.Net.devices.length}；当前拓扑 ${w.NE.UI.current === t.id ? '是它' : '不是它'}；提示：${p.toasts.slice(-1).join('') || '无'}`, pass: w.NE.Net.devices.length === 0 && w.NE.UI.current === t.id && !p.toasts.some((m) => /读不出来/.test(m)), note: '空存档 restore() 返回 false，load 把它当成损坏' });
    p.dom.window.close();
  }
  // S2 单台设备
  {
    const p = await load(); const w = p.w, NE = w.NE, T = w.NEX_TOPO; NE.UI.clearAll();
    const d = NE.Net.addDevice('AR6121', 120, 80); ['system-view', 'sysname EDGE', 'interface GigabitEthernet0/0/1', 'ip address 10.9.9.1 24', 'quit', 'quit'].forEach((c) => NE.execute(d, c)); NE.UI.persist();
    const A = fingerprint(w); w.__promptAnswers.push('单台设备'); const t = w.NEX_EDIT.save(); await sleep(100);
    NE.UI.clearAll(); T.load(t.id); await sleep(150); const B = fingerprint(w); const df = compare(A, B);
    add({ id: 'S2-1', case: '单台设备：保存 → 清空 → 打开', input: 'AR6121 改名 EDGE、配 GE0/0/1 10.9.9.1/24，「保存」名「单台设备」', expect: '名称、型号、坐标、运行配置原样', actual: df.length ? df.join('；') : `一致（主机名 ${B.devices[0] && B.devices[0].hostname}，坐标 ${B.devices[0] && B.devices[0].x},${B.devices[0] && B.devices[0].y}）`, pass: !df.length });
    add({ id: 'S2-2', case: '单台设备：图库条目', input: '图库列表', expect: '名称「单台设备」、设备 1、连线 0', actual: `${t.name}，设备 ${t.devices}，连线 ${t.cables}`, pass: t.name === '单台设备' && t.devices === 1 && t.cables === 0 });
    p.dom.window.close();
  }
  // S3 多设备连线拓扑 + 命令行状态
  let storageAfterSave = null, savedId = null;
  {
    const p = await load(); const w = p.w, NE = w.NE, T = w.NEX_TOPO; buildMulti(w);
    const A = fingerprint(w); const pingA = okPing(ping(w, 'PC1', '192.168.2.10'));
    w.__promptAnswers.push('多设备拓扑'); const t = w.NEX_EDIT.save(); await sleep(100); savedId = t.id;
    const r1A = A.devices.find((d) => d.hostname === 'R1');
    NE.UI.loadLab('vlan-basic'); try { NE.UI.closeModal(); } catch (e) {}
    p.toasts.length = 0; T.load(t.id); await sleep(150); const B = fingerprint(w);
    const df = compare(A, B);
    add({ id: 'S3-1', case: '多设备：设备与运行配置', input: `ospf 实验 + 成品配置，${A.devices.length} 台；保存 → 打开别的实验 → 从图库打开`, expect: '设备数量、顺序、名称、型号、坐标、运行配置原样', actual: df.filter((x) => !/连线|备注|分区/.test(x)).join('；') || `一致（${B.devices.length} 台）`, pass: !df.some((x) => !/连线|备注|分区/.test(x)) });
    add({ id: 'S3-2', case: '多设备：连线、连线质量、模拟故障', input: `${A.cables.length} 条连线，含 netq 12/3/1 与 crc 故障`, expect: '原样', actual: df.filter((x) => /连线/.test(x)).join('；') || `一致（${B.cables.length} 条）`, pass: !df.some((x) => /连线/.test(x)) });
    add({ id: 'S3-3', case: '多设备：文字备注与分区框', input: '1 条备注、1 个分区框', expect: '原样', actual: df.filter((x) => /备注|分区/.test(x)).join('；') || '一致', pass: !df.some((x) => /备注|分区/.test(x)) });
    add({ id: 'S3-4', case: '多设备：打开提示', input: '图库打开', expect: '提示「已打开：多设备拓扑」', actual: p.toasts.slice(-1).join(''), pass: p.toasts.some((m) => m === '已打开：多设备拓扑') });
    const r1B = B.devices.find((d) => d.hostname === 'R1');
    add({ id: 'S3-5', case: '命令行状态：所在视图', input: 'R1 保存前停在 [R1-GigabitEthernet0/0/1]', expect: '记录', actual: `保存前提示符 ${r1A.prompt}；打开后 ${r1B && r1B.prompt}`, pass: true, note: r1B && r1B.prompt === r1A.prompt ? '保留' : '重置（打开后回到用户视图，保存的是配置不是会话）' });
    add({ id: 'S3-6', case: '命令行状态：终端记录 / 历史命令', input: 'R1 保存前终端记录条数', expect: '记录', actual: `终端记录 ${r1A.logs} → ${r1B && r1B.logs}；历史命令 ${r1A.history} → ${r1B && r1B.history}`, pass: true, note: r1B && r1B.logs === r1A.logs ? '终端记录随拓扑保存' : '终端记录未保留' });
    add({ id: 'S3-7', case: '画布视图', input: '保存前 pan 37,-21 x0.90', expect: '记录', actual: `打开后 ${B.pan}`, pass: true, note: B.pan === A.pan ? '保留' : '打开后会重新适应画布（load 里 fitView）' });
    const pingB = okPing(ping(w, 'PC1', '192.168.2.10'));
    add({ id: 'S3-8', case: '打开后功能', input: 'PC1 ping 192.168.2.10', expect: `与保存前一致（保存前${pingA ? '通' : '不通'}）`, actual: pingB ? '通' : '不通', pass: pingA === pingB });
    // S4 重名
    w.__promptAnswers.push('多设备拓扑'); NE.UI.loadLab('static'); try { NE.UI.closeModal(); } catch (e) {} const t2 = w.NEX_EDIT.save(); await sleep(80);
    add({ id: 'S4-1', case: '用已有名字再保存一份', input: '另一张画布用「多设备拓扑」保存', expect: '不覆盖旧的，新份自动改名「多设备拓扑（2）」', actual: `新份名「${t2 && t2.name}」；同名条目 ${T.list().filter((x) => x.name.startsWith('多设备拓扑')).map((x) => x.name).join('、')}`, pass: !!t2 && t2.name === '多设备拓扑（2）' && T.get(savedId).devices === A.devices.length });
    // S5 覆盖保存
    T.load(savedId); await sleep(120); const before5 = T.get(savedId).time; const n5 = T.list().length;
    const nd = NE.Net.addDevice('PC', 700, 400); nd.hostname = 'PC9'; NE.UI.persist();
    await sleep(1100);
    p.toasts.length = 0; const r5 = w.NEX_EDIT.save(); await sleep(80);
    const t5 = T.get(savedId);
    add({ id: 'S5-1', case: '覆盖保存（当前拓扑点「保存」）', input: '打开「多设备拓扑」→ 加 PC9 → 「保存」', expect: '覆盖原条目：条目数不变、设备数 +1、提示「已保存：多设备拓扑」', actual: `条目 ${n5} → ${T.list().length}；设备 ${A.devices.length} → ${t5.devices}；时间 ${before5} → ${t5.time}；提示：${p.toasts.slice(-1)}`, pass: T.list().length === n5 && t5.devices === A.devices.length + 1 && p.toasts.some((m) => m === '已保存：多设备拓扑') });
    // S6 修改后不点保存，重新打开（自动写回）
    const nd2 = NE.Net.addDevice('PC', 760, 420); nd2.hostname = 'PC10'; NE.UI.persist(); await sleep(1500);
    NE.UI.loadLab('trunk'); try { NE.UI.closeModal(); } catch (e) {} T.load(savedId); await sleep(150);
    const has10 = NE.Net.devices.some((d) => d.hostname === 'PC10');
    add({ id: 'S6-1', case: '改动后不点保存，切走再打开', input: '加 PC10 → 等 1.5 s → 打开别的实验 → 再从图库打开', expect: '记录：当前拓扑改动是否自动写回', actual: has10 ? 'PC10 还在（自动写回生效）' : 'PC10 丢失', pass: true, note: '图库说明「改动会自动存进图库」；实际见左列' });
    const nd3 = NE.Net.addDevice('PC', 800, 440); nd3.hostname = 'PC11'; NE.UI.persist();
    NE.UI.loadLab('trunk'); try { NE.UI.closeModal(); } catch (e) {} T.load(savedId); await sleep(150);
    add({ id: 'S6-2', case: '改动后立刻切走（自动写回的定时器还没到）', input: '加 PC11 → 立即打开别的实验 → 再打开', expect: '记录：立刻切走是否丢改动', actual: NE.Net.devices.some((d) => d.hostname === 'PC11') ? 'PC11 还在' : 'PC11 丢失（切走时清掉了待写回的定时器）', pass: true, note: '载入实验走 clearAll → onClearAll 清定时器，这是设计（实验不写回图库）还是遗漏，请 H 判断' });
    // S7 刷新页面
    T.load(savedId); await sleep(120); storageAfterSave = dumpStorage(w);
    const A7 = fingerprint(w); const lib7 = T.list().map((x) => x.name);
    p.dom.window.close();
    const q = await load(storageAfterSave); const w2 = q.w; await sleep(200);
    const B7 = fingerprint(w2); const d7 = compare(A7, B7, ['key', 'model', 'x', 'y', 'config', 'pc']);
    add({ id: 'S7-1', case: '刷新页面：画布自动恢复', input: '打开「多设备拓扑」后关闭页面，带原浏览器存储重新打开', expect: '画布原样恢复（设备、连线、备注、分区框、配置）', actual: d7.length ? d7.join('；') : `一致（${B7.devices.length} 台）`, pass: !d7.length });
    const lib7b = w2.NEX_TOPO.list().map((x) => x.name);
    add({ id: 'S7-2', case: '刷新页面：图库条目', input: '刷新前后图库列表', expect: '条目、名称、顺序一致', actual: lib7b.join('、') === lib7.join('、') ? `一致（${lib7b.length} 份）` : `前：${lib7.join('、')}；后：${lib7b.join('、')}`, pass: lib7b.join('|') === lib7.join('|') });
    add({ id: 'S7-3', case: '刷新页面：仍认得「当前拓扑」', input: 'UI.current', expect: '仍是「多设备拓扑」，改动继续自动写回', actual: `current = ${w2.NE.UI.current ? (w2.NEX_TOPO.get(w2.NE.UI.current) || {}).name : '空'}`, pass: !!w2.NE.UI.current && (w2.NEX_TOPO.get(w2.NE.UI.current) || {}).name === '多设备拓扑' });
    // S8 改名 / 备注 / 删除 跨刷新
    const T2 = w2.NEX_TOPO; const tid = T2.list().find((x) => x.name === '多设备拓扑（2）').id; T2.rename(tid, '改名后'); T2.setNote(tid, '新备注'); const delId = T2.list().find((x) => x.name === '单台设备' || x.name === '新建空拓扑'); if (delId) T2.remove(delId.id);
    await sleep(100); const st8 = dumpStorage(w2); q.dom.window.close();
    const r = await load(st8); const T3 = r.w.NEX_TOPO; const t8 = T3.get(tid);
    add({ id: 'S8-1', case: '改名、备注、删除在刷新后保留', input: '「多设备拓扑（2）」改名「改名后」、备注「新备注」，删一份，刷新', expect: '改名与备注保留，删掉的不回来', actual: `名称 ${t8 && t8.name}；备注 ${t8 && t8.note}；删掉的${delId && T3.get(delId.id) ? '回来了' : '没回来'}`, pass: !!t8 && t8.name === '改名后' && t8.note === '新备注' && !(delId && T3.get(delId.id)) });
    r.dom.window.close();
  }
  // S9 损坏 / 不完整 / 旧版存储
  const LIBKEY = 'nex-topolib-v2';
  const mk = async (mutate, label) => {
    const p = await load(); const w = p.w; w.NE.UI.loadLab('static'); try { w.NE.UI.closeModal(); } catch (e) {} w.NE.UI.persist();
    const data = JSON.parse(w.localStorage.getItem(w.NE.UI.LS_KEY)); const st = dumpStorage(w); p.dom.window.close();
    const entry = { id: 'tbad1', name: label, note: '', time: '2026-12-01 10:00', devices: data.devices.length, cables: data.cables.length, order: Date.now() };
    const s2 = mutate(st, data, entry); return s2;
  };
  const cases9 = [
    { id: 'S9-1', case: '图库条目 data 不是 JSON（存储被截断）', mut: (st, data, e) => { e.data = '{"devices":[{"id":'; st[LIBKEY] = JSON.stringify([e]); return st; }, expect: '打开时提示「这份拓扑读不出来」，不抛异常', check: (x) => !x.threw && /读不出来/.test(x.toast) },
    { id: 'S9-2', case: '图库条目缺 ports', mut: (st, data, e) => { delete data.devices[0].ports; e.data = JSON.stringify(data); st[LIBKEY] = JSON.stringify([e]); return st; }, expect: '打开时恢复或提示读不出，不抛异常', check: (x) => !x.threw },
    { id: 'S9-3', case: '连线指向不存在的设备（不完整）', mut: (st, data, e) => { data.devices.splice(1, 1); e.data = JSON.stringify(data); st[LIBKEY] = JSON.stringify([e]); return st; }, expect: '打开不抛异常，悬空连线被忽略或提示', check: (x) => !x.threw },
    { id: 'S9-4', case: '图库存储整体损坏', mut: (st) => { st[LIBKEY] = '[{oops'; return st; }, expect: '页面正常启动，图库为空，不抛异常', check: (x) => !x.bootErr && x.libCount === 0, noOpen: true },
    { id: 'S9-5', case: '旧版图库（nex-topos-v1）', mut: (st, data, e) => { e.data = JSON.stringify(data); delete st[LIBKEY]; st['nex-topos-v1'] = JSON.stringify([e]); return st; }, expect: '启动时迁移进新图库并能打开，旧键删除', check: (x) => x.libCount === 1 && !x.oldKeyLeft && /已打开/.test(x.toast) },
    { id: 'S9-6', case: '画布自动存档损坏（hw-netsim-lite-v1）', mut: (st) => { st['hw-netsim-lite-v1'] = '{"devices":[{"bad":1}'; delete st['nex-topo-current']; return st; }, expect: '页面正常启动（不恢复也不报错）', check: (x) => !x.bootErr, noOpen: true },
    { id: 'S9-7', case: '图库条目缺 name / time 字段（旧格式）', mut: (st, data, e) => { delete e.name; delete e.time; e.data = JSON.stringify(data); st[LIBKEY] = JSON.stringify([e]); return st; }, expect: '能列出并打开（名字为空或给默认名，不出现 undefined）', check: (x) => !x.threw && x.libCount === 1 && /已打开/.test(x.toast) && !/undefined/.test(x.toast) }
  ];
  for (const c of cases9) {
    const st = await mk(c.mut, '坏条目');
    let p, bootErr = '';
    try { p = await load(st); } catch (e) { bootErr = e.message; }
    const x = { threw: '', toast: '', libCount: p ? p.w.NEX_TOPO.list().length : -1, oldKeyLeft: p ? !!p.w.localStorage.getItem('nex-topos-v1') : null, bootErr: bootErr || (p ? p.errs.filter((e) => /Uncaught|Error/.test(e)).slice(0, 1).join('') : '') };
    if (p && !c.noOpen && x.libCount > 0) { p.toasts.length = 0; try { p.w.NEX_TOPO.load(p.w.NEX_TOPO.list()[0].id); } catch (e) { x.threw = e.message; } await sleep(120); x.toast = p.toasts.slice(-1).join(''); x.devs = p.w.NE.Net.devices.length; }
    let pass = false; try { pass = !!c.check(x); } catch (e) {}
    add({ id: c.id, case: c.case, input: '改写浏览器存储后启动页面' + (c.noOpen ? '' : '，从图库打开'), expect: c.expect, actual: [x.bootErr ? '启动报错：' + x.bootErr.slice(0, 120) : '启动正常', `图库 ${x.libCount} 份`, x.threw ? '打开时抛异常：' + x.threw : '', x.toast ? '提示：' + x.toast : (c.noOpen ? '' : '无提示'), x.devs != null ? `画布设备 ${x.devs}` : '', c.id === 'S9-5' ? (x.oldKeyLeft ? '旧键还在' : '旧键已删') : ''].filter(Boolean).join('；'), pass });
    if (p) p.dom.window.close();
  }
  return rows;
}

if (require.main !== module) { module.exports = { diffList, compare }; } else (async () => {
  const runs = []; for (let k = 0; k < repeat; k++) runs.push(await run());
  const rows = runs[0]; const sig = (rs) => rs.map((r) => r.id + (r.pass ? 1 : 0)).join('|'); const stable = runs.every((r) => sig(r) === sig(rows));
  const S = { total: rows.length, pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, recorded: rows.filter((r) => r.expect === '记录').length };
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 拓扑保存 / 重新打开核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, '- 入口：编辑工具条「保存 / 另存为」、图库打开、覆盖保存、自动写回、刷新页面恢复；损坏 / 不完整 / 旧版存储',
    `- 结果：共 ${S.total} 项，通过 ${S.pass}，失败 ${S.fail}（其中「记录」类 ${S.recorded} 项只登记实际行为，记通过）；重复 ${repeat} 次${stable ? '一致' : '不一致'}`, '',
    '| 编号 | 用例 | 输入 / 操作 | 预期 | 实际 | 结果 | 说明 |', '|---|---|---|---|---|---|---|'].concat(rows.map((r) => `| ${r.id} | ${cell(r.case)} | ${cell(r.input)} | ${cell(r.expect)} | ${cell(r.actual)} | ${r.pass ? '通过' : '失败'} | ${cell(r.note)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, summary: S, stable, rows }, null, 1));
  console.log(`保存打开核对：共 ${S.total} 项，通过 ${S.pass}，失败 ${S.fail}；重复 ${repeat} 次${stable ? '一致' : '不一致'}`);
  rows.forEach((r) => { if (!r.pass || r.note) console.log(`  ${r.pass ? '·' : '✘'} ${r.id} ${r.case} —— ${r.actual.slice(0, 200)}${r.note ? '（' + r.note + '）' : ''}`); });
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
