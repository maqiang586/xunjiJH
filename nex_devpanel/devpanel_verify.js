/* NEX_DEVPANEL · 设备面板与端口核对（小哈 2026-12-29，第一批）· Copyright (c) 2026 MQ
 * 对 NE.TEMPLATES 里的每种设备（另加实验里的 Linux 服务器），逐项核对：
 *   端口：模板说明 desc 里写的数量 / 光电类型 ↔ 引擎里的端口；名字唯一；画布真机面板上画出来的端口（名字、数量、顺序）；
 *         每个画出来的端口能不能接线（对端用同型号的同类端口）；命令行接口列表里的物理口 ↔ 引擎端口；图标模式「已连 / 总数」。
 *   设备库：左侧设备库里有没有这种设备，标签 / 型号文字对不对。
 *   面板（双击菜单里的「查看 / 编辑设备」= NEX_EDIT.openDevice）：型号 / 类型 / 端口计数、端口表行数、
 *         命令行配地址或 VLAN 后面板是否跟着变、对端列、命令行配的描述 / shutdown 面板能不能看到、
 *         面板里改描述 / 关端口 / 改名后命令行与配置是否跟着变、「打开命令行」按钮、备注。
 * 用法：node devpanel_verify.js <网络设备模拟器.html> [--out out] [--name devpanel_report] [--repeat N]
 * 只读：每项在内存页面里做，不改页面文件。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'devpanel_report');
const repeat = Math.max(1, +opt('repeat', 1) | 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const vc = new VirtualConsole(); vc.on('jsdomError', () => {});
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } });
    setTimeout(() => { const w = dom.window; const toasts = []; const t = w.document.getElementById('toast'); if (t) new w.MutationObserver(() => { if (t.textContent) toasts.push(t.textContent); }).observe(t, { childList: true, characterData: true, subtree: true }); res({ w, toasts, dom }); }, 1600);
  });
}
const X = (w, d, c) => (w.NE.execute(d, c).lines || []).map(String);
const vendorOf = (d) => d.type === 'pc' ? 'pc' : d.type === 'server' ? (d.os === 'linux' ? 'linux' : 'server') : d.vendor === 'Cisco' ? 'cisco' : d.vendor === 'H3C' ? 'h3c' : 'huawei';
const BRIEF = { huawei: 'display interface brief', h3c: 'display interface brief', cisco: 'show ip interface brief', pc: 'ipconfig', server: 'ipconfig', linux: 'ip addr' };
const CONF = { huawei: 'display current-configuration', h3c: 'display current-configuration', cisco: 'show running-config', pc: 'ipconfig', server: 'ipconfig', linux: 'ip addr' };
function toTop(w, d) { const v = vendorOf(d); if (v === 'cisco') { X(w, d, 'end'); X(w, d, 'enable'); } else if (v === 'huawei' || v === 'h3c') X(w, d, 'return'); }
function cfgIf(w, d, port, cmds) { // 进入接口视图执行命令，再回顶层
  const v = vendorOf(d); toTop(w, d); const out = [];
  if (v === 'cisco') { X(w, d, 'configure terminal'); out.push(...X(w, d, 'interface ' + port)); cmds.forEach((c) => out.push(...X(w, d, c))); X(w, d, 'end'); }
  else { X(w, d, 'system-view'); out.push(...X(w, d, 'interface ' + port)); cmds.forEach((c) => out.push(...X(w, d, c))); X(w, d, 'return'); }
  return out;
}
function cfgSys(w, d, cmds) { const v = vendorOf(d); toTop(w, d); const out = []; X(w, d, v === 'cisco' ? 'configure terminal' : 'system-view'); cmds.forEach((c) => out.push(...X(w, d, c))); X(w, d, v === 'cisco' ? 'end' : 'return'); return out; }
// desc 「24×GE 电口 + 4×GE 光口」→ 总数与按类数量（只数能判断类型的段）
function parseDesc(desc) {
  const segs = String(desc || '').split(/[+＋，,；;]/); let total = 0; const kinds = { RJ45: 0, SFP: 0, COMBO: 0 }; let known = true;
  segs.forEach((s) => { const m = s.match(/(\d+)\s*[×x*]/); if (!m) return; const n = +m[1]; total += n; if (/combo|CU-SFP/i.test(s)) kinds.COMBO += n; else if (/光|SFP/i.test(s)) kinds.SFP += n; else if (/电/.test(s)) kinds.RJ45 += n; else known = false; });
  return { total, kinds, partial: !known };
}
const abbr = (n) => n.replace('GigabitEthernet', 'GE').replace('Ethernet', 'E');

async function checkType(key) {
  const rows = []; const add = (r) => rows.push(Object.assign({ device: key, note: '' }, r));
  const p = await load(); const w = p.w, d = w.document, NE = w.NE, UI = NE.UI;
  try { UI.closeModal(); } catch (e) {}
  UI.clearAll();
  let dev;
  if (key === 'Linux') { UI.loadLab('linux-srv'); try { UI.closeModal(); } catch (e) {} dev = NE.Net.devices.find((x) => x.type === 'server' && x.os === 'linux'); if (!dev) { add({ item: '实验里的 Linux 服务器', expect: '存在', actual: '没找到', pass: false }); p.dom.window.close(); return rows; } }
  else dev = NE.Net.addDevice(key, 200, 160);
  if (NE.resetCli) NE.resetCli(dev);
  if (key === 'Linux') NE.Net.cables.filter((c) => c.aDeviceId === dev.id || c.bDeviceId === dev.id).map((c) => c.id).forEach((id) => NE.Net.removeCable(id));
  const T = key === 'Linux' ? { desc: '1×以太网口', model: dev.model, type: 'server' } : NE.TEMPLATES[key];
  const phys = dev.ports.filter((x) => !x.virtual);
  const v = vendorOf(dev);
  // ---- 端口：模板说明 ----
  const pd = parseDesc(T.desc);
  add({ item: 'P1 端口数 = 设备说明', expect: `说明「${T.desc}」合计 ${pd.total}`, actual: `引擎物理口 ${phys.length}`, pass: pd.total === phys.length });
  const kc = { RJ45: 0, SFP: 0, COMBO: 0 }; phys.forEach((x) => { kc[x.kind] = (kc[x.kind] || 0) + 1; });
  const kindBad = ['RJ45', 'SFP', 'COMBO'].filter((k) => pd.kinds[k] && (pd.partial ? (kc[k] || 0) < pd.kinds[k] : pd.kinds[k] !== kc[k]));
  add({ item: 'P2 光 / 电 / Combo 类型 = 设备说明', expect: `说明里能判断的：电 ${pd.kinds.RJ45}、光 ${pd.kinds.SFP}、Combo ${pd.kinds.COMBO}${pd.partial ? '（有段没写类型，不比）' : ''}`, actual: `引擎：电 ${kc.RJ45 || 0}、光 ${kc.SFP || 0}、Combo ${kc.COMBO || 0}`, pass: !kindBad.length, note: kindBad.length ? '不一致的类：' + kindBad.join('、') : '' });
  const named = (String(T.desc).match(/(?:GigabitEthernet|Ethernet|GE)\d+(?:\/\d+)+/g) || []);
  if (named.length) add({ item: 'P2b 说明里点名的端口名存在', expect: `说明写了 ${named.join('、')}（含范围起止）`, actual: named.map((n) => n + (phys.some((x) => x.name === n) ? ' 有' : ' 没有')).join('；') + `；引擎实际：${phys[0].name} … ${phys[phys.length - 1].name}`, pass: named.every((n) => phys.some((x) => x.name === n)) });
  const names = phys.map((x) => x.name); const dupN = names.filter((n, i) => names.indexOf(n) !== i);
  add({ item: 'P3 端口名不重复', expect: '无重名', actual: dupN.length ? '重名：' + [...new Set(dupN)].join('、') : `${names.length} 个都不同`, pass: !dupN.length });
  // ---- 端口：画布真机面板 ----
  UI.view = 'panel'; UI.render(); await sleep(20);
  const card = d.querySelector(`.card[data-id="${dev.id}"]`);
  const shown = card ? [...card.querySelectorAll('.ports .port')].map((e) => ({ lab: (e.querySelector('.lab') || {}).textContent || '', title: e.title.split('\n')[0] })) : [];
  const shownNames = shown.map((s) => s.title);
  const notShown = names.filter((n) => !shownNames.includes(n)), extra = shownNames.filter((n) => !names.includes(n));
  const labBad = shown.filter((s) => s.lab !== abbr(s.title));
  const orderOk = shownNames.join('|') === names.filter((n) => shownNames.includes(n)).join('|');
  add({ item: 'P4 真机面板画出的端口 = 引擎端口', expect: `${names.length} 个，名字、顺序一致，标签为缩写（GE / E）`, actual: !card ? '画布上找不到这台设备的卡片' : `画出 ${shown.length} 个${notShown.length ? '；没画：' + notShown.slice(0, 6).join('、') : ''}${extra.length ? '；多画：' + extra.slice(0, 6).join('、') : ''}${labBad.length ? '；标签不符：' + labBad.slice(0, 3).map((s) => s.title + '→' + s.lab).join('、') : ''}${orderOk ? '' : '；顺序不同'}`, pass: !!card && !notShown.length && !extra.length && !labBad.length && orderOk });
  const shownLabs = shown.map((s) => s.lab); const dupL = shownLabs.filter((n, i) => shownLabs.indexOf(n) !== i);
  add({ item: 'P5 面板上的端口标签不重复', expect: '缩写后不撞名', actual: dupL.length ? '撞名：' + [...new Set(dupL)].slice(0, 6).join('、') : '不撞', pass: !dupL.length });
  // ---- 每个画出来的端口能不能接线 ----
  const peerKey = key === 'Linux' ? 'Server' : key; const peer = NE.Net.addDevice(peerKey, 600, 160);
  const unlinkable = [];
  for (const nm of shownNames) {
    const pa = dev.ports.find((x) => x.name === nm); if (!pa) continue;
    const pb = peer.ports.find((x) => !x.virtual && !x.cableId && (x.kind === pa.kind || x.kind === 'COMBO' || pa.kind === 'COMBO')) || peer.ports.find((x) => !x.virtual && !x.cableId);
    const r = NE.Net.addCable(dev, pa, peer, pb);
    if (!r.ok) unlinkable.push(nm + '（' + r.message + '）'); else NE.Net.removeCable(r.cable.id);
  }
  add({ item: 'P6 面板上每个端口都能接线', expect: '接同型号的同类端口都成功', actual: unlinkable.length ? `${shownNames.length - unlinkable.length}/${shownNames.length} 能接；不能：${unlinkable.slice(0, 4).join('；')}` : `${shownNames.length}/${shownNames.length} 能接`, pass: !unlinkable.length });
  // 没画出来但能接的（理论上不该有）
  const hiddenLinkable = dev.ports.filter((x) => x.virtual).map((x) => x.name);
  add({ item: 'P7 没画出来的口（逻辑口）不出现在接线里', expect: '逻辑口（LoopBack 等）不在面板上、也不让接线', actual: hiddenLinkable.length ? '逻辑口：' + hiddenLinkable.join('、') + '（面板不画）' : '没有逻辑口', pass: true, note: '记录项' });
  // ---- 命令行接口列表 ----
  toTop(w, dev); const briefCmd = dev.model.startsWith('ASA') ? 'show interface' : BRIEF[v];
  const briefOut = X(w, dev, briefCmd).join('\n');
  const norm = (s) => s.toLowerCase();
  const inCli = names.filter((n) => { const ab = [n, abbr(n), n.replace('GigabitEthernet', 'GE'), n.replace('GigabitEthernet', 'Gi'), n.replace('Ethernet', 'Eth'), n.replace('Ethernet0/0/0', 'eth0')]; return ab.some((a) => norm(briefOut).includes(norm(a))); });
  const cliNames = (briefOut.match(/\b(?:GigabitEthernet|Ten-GigabitEthernet|TenGigabitEthernet|Ethernet|GE|XGE|10GE|Gi|Te)\s?\d+(?:\/\d+){1,3}\b/g) || []);
  const cliPhysExtra = [...new Set(cliNames)].filter((c) => !names.some((n) => [n, abbr(n), n.replace('GigabitEthernet', 'GE'), n.replace('GigabitEthernet', 'Gi')].some((a) => norm(a) === norm(c.replace(/\s/g, '')))));
  const cliApplies = !['pc', 'server', 'linux'].includes(v);
  add({ item: 'P8 命令行接口列表 = 引擎端口', expect: `「${briefCmd}」列出全部 ${names.length} 个物理口，不多不少`, actual: cliApplies ? `列出 ${inCli.length}/${names.length}${inCli.length < names.length ? '；缺：' + names.filter((n) => !inCli.includes(n)).slice(0, 5).join('、') : ''}${cliPhysExtra.length ? '；多出：' + cliPhysExtra.slice(0, 5).join('、') : ''}` : `终端设备：${briefOut.split('\n').filter((l) => l.trim()).slice(0, 2).join(' / ').slice(0, 100)}`, pass: cliApplies ? inCli.length === names.length && !cliPhysExtra.length : briefOut.trim().length > 0, note: cliApplies ? '' : '终端设备只看有接口信息输出' });
  // ---- 图标模式计数 ----
  const pa0 = phys[0], pb0 = peer.ports.find((x) => !x.virtual && !x.cableId && (x.kind === pa0.kind || x.kind === 'COMBO' || pa0.kind === 'COMBO'));
  const cab = NE.Net.addCable(dev, pa0, peer, pb0);
  UI.view = 'icon'; UI.open = {}; UI.render(); await sleep(20);
  const ic = d.querySelector(`.card[data-id="${dev.id}"] .md`);
  add({ item: 'P9 图标卡片「已连 / 总数」', expect: `接 1 根线后显示 1/${phys.length}`, actual: ic ? ic.textContent.trim() : '没有图标卡片', pass: !!ic && ic.textContent.trim().endsWith(`1/${phys.length}`) });
  // ---- 设备库 ----
  const pal = d.querySelector(`#palette .pal[data-k="${key}"]`);
  add({ item: 'L1 左侧设备库里有这种设备', expect: key === 'Linux' ? '（Linux 服务器从「服务器」进，或实验 linux-srv）' : '有这一项', actual: key === 'Linux' ? '设备库「服务器 Windows / Linux」一项（记录）' : pal ? '有：' + pal.textContent.replace(/\s+/g, ' ').trim() : '没有', pass: key === 'Linux' ? true : !!pal, note: key === 'Linux' ? '记录项' : pal && !pal.textContent.replace(/\s/g, '').includes(T.model.replace(/\s/g, '')) ? '设备库写的是系列名，不是完整型号（' + T.model + '），记录' : '' });
  // ---- 面板（查看 / 编辑设备） ----
  const ED = w.NEX_EDIT;
  if (!ED || !ED.openDevice) { add({ item: 'D0 面板存在', expect: 'NEX_EDIT.openDevice', actual: '没有', pass: false }); p.dom.window.close(); return rows; }
  const open = async () => { try { UI.closeModal(); } catch (e) {} ED.openDevice(dev); await sleep(30); return d.querySelector('#mask.on .nex-dev'); };
  const rowOf = (m, nm) => [...m.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('.pn').textContent === nm);
  let m = await open();
  add({ item: 'D1 面板能打开', expect: '弹出「查看 / 编辑设备」', actual: m ? '已打开' : '没打开', pass: !!m });
  if (!m) { p.dom.window.close(); return rows; }
  const typeTxt = ({ switch: '交换机', router: '路由器', firewall: '防火墙', pc: 'PC', server: '服务器' })[dev.type];
  const ro = [...m.querySelectorAll('.nd-ro')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
  add({ item: 'D2 型号 / 类型 / 厂商', expect: `型号 ${dev.model}；类型 ${typeTxt} · ${dev.vendor || '华为'}`, actual: ro.slice(0, 2).join('；'), pass: ro.some((x) => x.includes(dev.model)) && ro.some((x) => x.includes(typeTxt) && x.includes(dev.vendor || '华为')) });
  const trs = m.querySelectorAll('tbody tr');
  add({ item: 'D3 端口表行数与计数', expect: `${phys.length} 行；「${phys.length} 个，已连线 1 个」`, actual: `${trs.length} 行；${(ro.find((x) => /端口/.test(x)) || '').replace('端口 ', '')}`, pass: trs.length === phys.length && ro.some((x) => x.includes(`${phys.length} 个，已连线 1 个`)) });
  const pr = rowOf(m, pa0.name);
  add({ item: 'D4 对端列', expect: `${pa0.name} 显示对端 ${peer.hostname}`, actual: pr ? pr.children[2].textContent : '没有这一行', pass: !!pr && pr.children[2].textContent.includes(peer.hostname) });
  // 命令行配地址 / VLAN → 面板
  const tp = phys[phys.length > 1 ? 1 : 0]; let want = '', cliOut = [];
  if (dev.type === 'router' || dev.type === 'firewall') {
    want = '10.9.9.1/24';
    if (v === 'cisco') cliOut = cfgIf(w, dev, tp.name, dev.model.startsWith('ASA') ? ['nameif inside', 'ip address 10.9.9.1 255.255.255.0', 'no shutdown'] : ['ip address 10.9.9.1 255.255.255.0', 'no shutdown']);
    else cliOut = cfgIf(w, dev, tp.name, ['ip address 10.9.9.1 24']);
  } else if (dev.type === 'switch') {
    want = 'VLAN 10';
    if (v === 'cisco') { cfgSys(w, dev, ['vlan 10']); cliOut = cfgIf(w, dev, tp.name, ['switchport mode access', 'switchport access vlan 10']); }
    else if (v === 'h3c') { cfgSys(w, dev, ['vlan 10']); cliOut = cfgIf(w, dev, tp.name, ['port access vlan 10']); }
    else { cfgSys(w, dev, ['vlan batch 10']); cliOut = cfgIf(w, dev, tp.name, ['port link-type access', 'port default vlan 10']); }
  } else { want = '10.9.9.5/24'; cliOut = X(w, dev, v === 'linux' ? 'ip addr add 10.9.9.5/24 dev eth0' : 'ip 10.9.9.5 24'); }
  const cliErr = cliOut.find((l) => /^\s*(Error|%)/.test(l));
  m = await open(); const r2 = rowOf(m, tp.name);
  add({ item: 'D5 命令行配置后面板跟着变', expect: `${tp.name} 地址 / VLAN 列显示「${want}」`, actual: (r2 ? `显示「${r2.children[1].textContent}」` : '没有这一行') + (cliErr ? '；配置时报错：' + cliErr.trim() : ''), pass: !!r2 && r2.children[1].textContent === want, note: dev.type === 'pc' || dev.type === 'server' ? '终端的地址存在设备上，看面板是否读到' : '' });
  // 命令行描述 / shutdown → 面板（终端不适用）
  if (cliApplies) {
    const tq = phys[phys.length > 2 ? 2 : 0];
    cfgIf(w, dev, tq.name, ['description from-cli', 'shutdown']);
    m = await open(); const r3 = rowOf(m, tq.name);
    const dv3 = r3 && r3.querySelector('.pd').value, on3 = r3 && r3.querySelector('.ps').checked;
    add({ item: 'D6 命令行 description → 面板描述', expect: '描述框显示 from-cli', actual: r3 ? `「${dv3}」` : '没有这一行', pass: dv3 === 'from-cli' });
    add({ item: 'D7 命令行 shutdown → 面板状态', expect: '「开」不勾', actual: r3 ? (on3 ? '仍勾着' : '不勾') : '没有这一行', pass: r3 && !on3 });
    cfgIf(w, dev, tq.name, [v === 'cisco' ? 'no shutdown' : 'undo shutdown']);
    // 初始状态一致：新建设备的口，面板「开」与命令行状态一致（思科路由器口出厂是 shutdown）
    const fresh = NE.Net.addDevice(key, 900, 160); const fp = fresh.ports.filter((x) => !x.virtual)[0];
    toTop(w, fresh); const fb = X(w, fresh, fresh.model.startsWith('ASA') ? 'show interface' : BRIEF[v]).join('\n'); const line = fb.split('\n').find((l) => l.includes(fp.name) || l.includes(abbr(fp.name)) || l.includes(fp.name.replace('GigabitEthernet', 'Gi'))) || '';
    const cliDown = /administratively|\*down|ADM/i.test(line);
    add({ item: 'D8 新设备端口开关状态：面板 = 命令行', expect: '面板「开」勾选与否和命令行管理状态一致', actual: `面板 ${fp.shutdown ? '不勾' : '勾'}；命令行「${line.trim().replace(/\s+/g, ' ').slice(0, 80)}」`, pass: !!line && (!!fp.shutdown === cliDown) });
    NE.Net.removeDevice ? NE.Net.removeDevice(fresh.id) : null;
  }
  // 面板改描述 / 关端口 / 改名 → 命令行
  m = await open(); const tz = phys[phys.length > 3 ? 3 : 0]; const r4 = rowOf(m, tz.name);
  if (r4) { r4.querySelector('.pd').value = 'from-panel'; if (cliApplies) r4.querySelector('.ps').checked = false; }
  const newName = 'DEV' + key.replace(/[^A-Za-z0-9]/g, '').slice(0, 6) + 'X';
  d.getElementById('ndName').value = newName; d.getElementById('ndNote').value = '机柜A-3';
  d.getElementById('ndSave').click(); await sleep(30);
  const conf = X(w, dev, CONF[v]).join('\n');
  add({ item: 'D9 面板改名 → 设备名 / 提示符 / 配置', expect: `hostname ${newName}；${cliApplies ? '提示符与配置里的 sysname / hostname 跟着变' : '终端只看设备名'}`, actual: `hostname ${dev.hostname}${cliApplies ? `；提示符 ${NE.promptOf ? NE.promptOf(dev) : '?'}；配置里${new RegExp('(sysname|hostname) ' + newName).test(conf) ? '有' : '没有'}新名字` : ''}`, pass: dev.hostname === newName && (!cliApplies || ((NE.promptOf ? NE.promptOf(dev) : '').includes(newName) && new RegExp('(sysname|hostname) ' + newName).test(conf))) });
  if (cliApplies) {
    const blk = (() => { const i = conf.indexOf('interface ' + tz.name); if (i < 0) return ''; const j = conf.indexOf('\n#', i); const k = conf.indexOf('\n!', i); const e = Math.min(j < 0 ? 1e9 : j, k < 0 ? 1e9 : k); return conf.slice(i, e); })();
    add({ item: 'D10 面板改描述 → 配置里的 description', expect: `interface ${tz.name} 下有 description from-panel`, actual: blk ? (blk.includes('description from-panel') ? '有' : '没有；该接口段：' + blk.replace(/\s+/g, ' ').slice(0, 100)) : '配置里找不到该接口段', pass: blk.includes('description from-panel') });
    add({ item: 'D11 面板关端口 → 配置里的 shutdown', expect: `interface ${tz.name} 下有 shutdown`, actual: blk ? (/\n\s*shutdown/.test(blk) ? '有' : '没有') : '配置里找不到该接口段', pass: /\n\s*shutdown/.test(blk) });
  }
  add({ item: 'D12 面板备注保存', expect: '备注 = 机柜A-3', actual: `备注「${dev.note || ''}」`, pass: dev.note === '机柜A-3' });
  m = await open(); const cliBtn = d.getElementById('ndCli');
  const btnTxt = cliBtn ? cliBtn.textContent : ''; cliBtn && cliBtn.click(); await sleep(40);
  const tabOpen = (UI.tabs || []).some((t) => t.deviceId === dev.id || t.id === dev.id || t.dev === dev || t.device === dev) || (UI.activeTab && (UI.activeTab === dev.id));
  const pcDesk = !!d.querySelector('[class*="pcw"]');
  add({ item: 'D13「打开命令行 / 打开 PC 桌面」按钮', expect: dev.type === 'pc' ? '打开 PC 桌面' : '打开这台设备的命令行', actual: `按钮「${btnTxt}」；点击后${tabOpen ? '命令行标签已打开' : pcDesk ? '电脑桌面已打开' : '没看到命令行标签或桌面'}`, pass: !!cliBtn && (tabOpen || pcDesk) });
  p.dom.window.close();
  return rows;
}

async function runOnce() {
  const p = await load(); const keys = Object.keys(p.w.NE.TEMPLATES); const ver = p.w.NE.UI.version; p.dom.window.close();
  const rows = []; for (const k of keys.concat(['Linux'])) rows.push(...await checkType(k));
  return { rows, keys, ver };
}

if (require.main !== module) { module.exports = { parseDesc, abbr }; } else (async () => {
  const runs = []; for (let i = 0; i < repeat; i++) runs.push(await runOnce());
  const { rows, keys } = runs[0];
  const stable = runs.every((r) => r.rows.map((x) => x.pass).join() === rows.map((x) => x.pass).join());
  const devs = [...new Set(rows.map((r) => r.device))];
  const S = { types: devs.length, templates: keys.length, checks: rows.length, pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, ports: 0 };
  const perDev = devs.map((dv) => { const R = rows.filter((r) => r.device === dv); return { device: dv, checks: R.length, pass: R.filter((r) => r.pass).length, fail: R.filter((r) => !r.pass).map((r) => r.item.split(' ')[0]) }; });
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 设备面板与端口核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, `- 设备类型 ${S.types}（模板 ${S.templates} + 实验里的 Linux 服务器）；检查 ${S.checks} 项，通过 ${S.pass}，失败 ${S.fail}`, `- 重复 ${repeat} 次结果${stable ? '一致' : '不一致'}`, '',
    '| 设备 | 项数 | 通过 | 失败项 |', '|---|---|---|---|'].concat(perDev.map((x) => `| ${x.device} | ${x.checks} | ${x.pass} | ${x.fail.join('、') || '—'} |`))
    .concat(['', '## 逐项', '', '| 设备 | 检查 | 预期 | 实际 | 结果 | 说明 |', '|---|---|---|---|---|---|']).concat(rows.map((r) => `| ${r.device} | ${cell(r.item)} | ${cell(r.expect)} | ${cell(r.actual)} | ${r.pass ? '通过' : '失败'} | ${cell(r.note)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, repeat, stable, summary: S, perDev, rows }, null, 1));
  console.log(`设备面板核对：设备 ${S.types}，检查 ${S.checks}，通过 ${S.pass}，失败 ${S.fail}；重复 ${repeat} 次${stable ? '一致' : '不一致'}`);
  rows.filter((r) => !r.pass).forEach((r) => console.log(`  ✘ ${r.device} ${r.item} —— ${String(r.actual).slice(0, 220)}`));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
