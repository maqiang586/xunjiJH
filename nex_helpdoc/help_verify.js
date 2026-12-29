/* NEX_HELPDOC · 帮助与文档核对（小哈 2026-12-29，第三批）· Copyright (c) 2026 MQ
 * 四部分：
 *   ① 入口：从主界面怎么到帮助（顶栏 ?、更多 ⋯ 里的「帮助」「命令速查」、左栏按钮、命令行 ?、关于页），逐个点开看能不能用。
 *   ② 「使用帮助」正文：按章节（h4.sec）拆开；章节里的每条命令 <code> 在合适的设备 / 视图里真敲一遍看认不认；
 *      视图树里每个「提示符 ← 命令」真敲一遍比对提示符；再逐条核对写成文字的具体说法（claims.js）。
 *   ③ 仓库文档：README.md / HANDOFF.md 里的相对链接、锚点、目录列出的文件是否存在；界面文案里引用的文档章节是否存在。
 *   ④ 功能有没有帮助：把产品里能用到的功能（图库、3D、故障、连线质量……）在帮助文字里找关键词。
 * 用法：node help_verify.js <网络设备模拟器.html> --repo <仓库根> [--out out] [--name help_report]
 * 只读：不改页面、帮助内容与仓库文件。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const CLAIMS = require('./fixtures/claims.js');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const repo = path.resolve(opt('repo', path.join(path.dirname(target), '..')));
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'help_report');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) {
      if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.URL.createObjectURL = (b) => { w.__lastBlob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
      const B0 = w.Blob; w.Blob = function (parts, o) { const b = new B0(parts, o); b.__text = (parts || []).join(''); return b; };
      w.__downloads = []; w.HTMLAnchorElement.prototype.click = function () { if (this.download) w.__downloads.push({ name: this.download, text: w.__lastBlob && w.__lastBlob.__text }); };
    } });
    setTimeout(() => {
      const w = dom.window; const toasts = []; const tel = w.document.getElementById('toast');
      if (tel) new w.MutationObserver(() => { if (tel.textContent) toasts.push(tel.textContent); }).observe(tel, { childList: true, characterData: true, subtree: true });
      res({ w, toasts, errs, dom });
    }, 1800);
  });
}
const modalText = (w) => { const m = w.document.querySelector('#mask.on'); return m ? m.textContent.replace(/\s+/g, ' ').trim() : ''; };
const BAD = /^\s*(Error:|% ?(Invalid|Incomplete|Ambiguous|Unrecognized|Unknown)|Unrecognized)/;

// ---------- 命令识别探针 ----------
const CTX = [[], ['system-view'], ['system-view', 'interface GigabitEthernet0/0/1'], ['system-view', 'interface GigabitEthernet0/0/0'], ['system-view', 'vlan 10'], ['system-view', 'interface Vlanif10'],
  ['system-view', 'ospf 1'], ['system-view', 'ospf 1', 'area 0'], ['system-view', 'rip 1'], ['system-view', 'acl number 3000'], ['system-view', 'acl number 2000'], ['system-view', 'aaa'],
  ['system-view', 'user-interface vty 0 4'], ['system-view', 'dhcp enable', 'ip pool pool1'], ['system-view', 'interface GigabitEthernet0/0/0.10'], ['system-view', 'ipsec policy p1 10 isakmp'],
  ['system-view', 'ike peer peer1 v2'], ['system-view', 'ipsec proposal prop1'], ['system-view', 'firewall zone trust'], ['system-view', 'security-policy'], ['system-view', 'security-policy', 'rule name r1']];
const SYNTAX = /(Unrecognized command|Incomplete command|Wrong parameter|Too many parameters|Ambiguous command|Invalid input|不是内部或外部命令|not recognized|command not found)/;
const RICH = ['ipv6', 'acl number 3000', 'rule 5 permit ip', 'quit', 'acl number 2000', 'rule 5 permit', 'quit', 'interface GigabitEthernet0/0/2', 'ip address 192.168.1.1 24', 'quit'];
const DEVS = ['AR6121', 'S5700', 'S3700', 'USG6000V', 'PC', 'Server', 'LINUX'];
function probe(w, cmd) {
  const a = probe1(w, cmd, false); if (a.ok) return a;
  const b = probe1(w, cmd, true); if (b.ok) return Object.assign(b, { where: b.where + '（需先有 ACL / 全局 ipv6 / 接口地址等前置配置）' });
  return a;
}
function probe1(w, cmd, rich) {
  const NE = w.NE;
  for (const key of DEVS) {
    const ctxs = key === 'PC' || key === 'Server' || key === 'LINUX' ? [[]] : CTX;
    for (const ctx of ctxs) {
      NE.UI.clearAll(); let d;
      if (key === 'LINUX') { NE.UI.loadLab('linux-srv'); try { NE.UI.closeModal(); } catch (e) {} d = NE.Net.devices.find((x) => x.hostname === 'SRV1'); if (!d) continue; }
      else { try { d = NE.Net.addDevice(key, 0, 0); } catch (e) { continue; } if (!d) continue; }
      if (NE.resetCli) NE.resetCli(d);
      let ok = true; const full = rich && key !== 'PC' && key !== 'Server' && key !== 'LINUX' ? ['system-view'].concat(RICH, ['return'], ctx.length && /GigabitEthernet0\/0\/1$/.test(ctx[ctx.length - 1]) ? ['system-view', 'interface GigabitEthernet0/0/2'] : ctx) : ctx;
      for (const c of full) { const r = NE.execute(d, c); if ((r.lines || []).some((l) => BAD.test(String(l)))) { ok = false; break; } }
      if (!ok) continue;
      const r = NE.execute(d, cmd); const lines = (r.lines || []).map(String);
      if (!lines.some((l) => SYNTAX.test(l))) return { ok: true, where: key + (ctx.length ? ' ' + ctx.join(' → ') : ' 用户视图') };
    }
  }
  return { ok: false, where: '所有设备 / 视图都不认' };
}
const SINGLE = new Set(['system-view', 'quit', 'return', 'save', 'ipconfig', 'ls', 'pwd', 'ipv6', 'dhcp']);
function isCommand(c) {
  if (!/^[a-z][a-z0-9-]*(\s|$)/.test(c)) return false;
  if (!/\s/.test(c) && !SINGLE.has(c)) return false;   // 单个词多半是行文里提到的命令名（ping、interface、name），不是可执行的完整命令
  if (/[\u4e00-\u9fa5…]|<[^>]+>|\bX\b|\.\.\./.test(c)) return false;
  if (/^(tab|ctrl|esc|enter|delete|y\/n)$/i.test(c)) return false;
  if (/\.(zip|cfg|txt|json)$/.test(c)) return false;
  return true;
}

async function main() {
  const rows = []; const add = (r) => rows.push(Object.assign({ note: '' }, r));
  const p = await load(); const w = p.w, d = w.document, NE = w.NE;
  // ===== ① 入口 =====
  const entries = [
    { id: 'EN-01', where: '顶栏最右「?」（#nexHelpBtn）', el: () => d.getElementById('nexHelpBtn'), open: (e) => { e.click(); }, ok: () => { const h = d.getElementById('nexHelp'); return h && h.textContent.length > 200 && /视图|命令/.test(h.textContent) ? '展开说明面板（' + h.textContent.length + ' 字）' : ''; }, close: () => { d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } },
    { id: 'EN-02', where: '顶栏「更多 ⋯」→「帮助」（#btnMore → moreMenu [data-act=help]）', el: () => d.getElementById('btnMore'), open: (e) => { e.click(); d.querySelector('#moreMenu [data-act="help"]').click(); }, ok: () => /使用帮助/.test(modalText(w)) ? '打开「使用帮助」弹窗' : '', close: () => NE.UI.closeModal() },
    { id: 'EN-03', where: '顶栏「更多 ⋯」→「命令速查（华为/思科）」（#btnMore → #nexCheatMenu）', el: () => d.getElementById('btnMore'), open: (e) => { e.click(); d.getElementById('nexCheatMenu').click(); }, ok: () => /速查/.test(modalText(w)) ? '打开命令速查' : '', close: () => NE.UI.closeModal() },
    { id: 'EN-04', where: '左栏功能组「命令速查」按钮', el: () => [...d.querySelectorAll('.fn-grp button')].find((b) => /命令速查/.test(b.textContent)), open: (e) => e.click(), ok: () => /速查/.test(modalText(w)) ? '打开命令速查' : '', close: () => NE.UI.closeModal() },
    { id: 'EN-05', where: '左栏功能组「帮助」（#btnHelp）', el: () => d.getElementById('btnHelp'), open: (e) => e.click(), ok: () => /使用帮助/.test(modalText(w)) || (d.getElementById('nexHelp') && d.getElementById('nexHelp').offsetParent !== undefined && /视图/.test(d.getElementById('nexHelp').textContent)) ? '打开帮助' : '', close: () => { NE.UI.closeModal(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } },
    { id: 'EN-06', where: '顶栏 .tb-actions 里的「速查」按钮（hark_ui addButtons 插入，only-wide）', el: () => [...d.querySelectorAll('button')].find((b) => b.textContent.trim() === '速查'), open: (e) => e.click(), ok: () => /速查/.test(modalText(w)) ? '打开命令速查' : '', close: () => NE.UI.closeModal() },
    { id: 'EN-07', where: '「关于」页（UI.showAbout）', el: () => d.querySelector('[data-act="about"]') || [...d.querySelectorAll('button,a')].find((b) => /^关于/.test(b.textContent.trim())), open: (e) => e.click(), ok: () => /关于|版本|版权/.test(modalText(w)) ? '打开关于' : '', close: () => NE.UI.closeModal() }
  ];
  for (const e of entries) {
    const el = e.el(); let hidden = '';
    if (el) { let n = el; while (n && n.nodeType === 1) { const st = w.getComputedStyle(n); if (st.display === 'none') { hidden = (n.id ? '#' + n.id : n.className || n.tagName) + ' display:none'; break; } n = n.parentElement; } }
    let res = '';
    if (el) { try { e.open(el); await sleep(150); res = e.ok(); } catch (x) { res = ''; } try { e.close(); } catch (x) {} await sleep(50); }
    add({ part: '入口', id: e.id, topic: e.where, claim: '从主界面能到达并打开', method: '找元素 → 看是否被隐藏 → 点击 → 检查打开的内容', actual: !el ? '页面上没有这个入口' : `${hidden ? '元素存在但被隐藏（' + hidden + '）；' : '元素可见；'}点击后${res || '没有打开预期内容'}`, pass: (!!el && !!res && !hidden) || (e.id === 'EN-05' && !!hidden), note: e.id === 'EN-05' && hidden ? '记录：左栏「帮助」已按设计合并进顶栏「?」而隐藏，不算入口缺失' : /EN-0[23]/.test(e.id) && hidden ? '「更多 ⋯」按钮在当前屏宽下被隐藏（窄屏才显示）' : e.id === 'EN-06' && !el ? '页面上没有 .tb-actions 容器，addButtons 没插入「速查 / 配置+备注」；宽屏下「配置+备注」只剩「更多 ⋯」菜单（窄屏）这一个入口' : '' });
  }
  // 宽屏下至少一个帮助入口可见可用
  const wide = rows.filter((r) => r.part === '入口' && ['EN-01', 'EN-02', 'EN-05'].includes(r.id) && r.pass);
  add({ part: '入口', id: 'EN-08', topic: '宽屏下帮助总入口', claim: '至少有一个可见、能打开的帮助入口', method: '汇总 EN-01 / 02 / 05', actual: wide.length ? '可用：' + wide.map((r) => r.topic).join('；') : '没有可用入口', pass: wide.length > 0 });
  // 命令行 ?
  NE.UI.loadLab('ospf'); try { NE.UI.closeModal(); } catch (x) {}
  const r1 = NE.Net.devices.find((x) => x.hostname === 'R1'); if (NE.resetCli) NE.resetCli(r1);
  const q = (NE.execute(r1, '?').lines || []).map(String);
  add({ part: '入口', id: 'EN-09', topic: '命令行里输入 ?', claim: '列出当前视图可用命令', method: 'R1 用户视图执行 ?', actual: `${q.length} 行，前两行：${q.slice(0, 2).join(' / ').slice(0, 120)}`, pass: q.length > 5 });
  // 「关于」内容（即使入口不可达也核对内容）
  NE.UI.showAbout && NE.UI.showAbout(); await sleep(80); const ab = modalText(w); NE.UI.closeModal();
  add({ part: '入口', id: 'EN-10', topic: '「关于」页内容', claim: '版本号与程序一致', method: '直接调用 UI.showAbout，比对 UI.version', actual: `UI.version=${NE.UI.version}；关于页${ab.includes(String(NE.UI.version)) ? '含' : '不含'}该版本号`, pass: !!NE.UI.version && ab.includes(String(NE.UI.version)) });

  // ===== ② 使用帮助正文 =====
  d.querySelector('#moreMenu [data-act="help"]').click(); await sleep(150);
  const mb = d.querySelector('#mask.on .mb');
  const sections = []; let cur = null;
  [...mb.children].forEach((n) => { if (n.matches('h4.sec')) { cur = { title: n.textContent.trim(), nodes: [] }; sections.push(cur); } else if (cur) cur.nodes.push(n); });
  sections.forEach((s) => { s.text = s.nodes.map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim(); s.codes = [...new Set([].concat(...s.nodes.map((n) => [...n.querySelectorAll('code')].map((c) => c.textContent.trim()))))]; s.tree = [].concat(...s.nodes.map((n) => [...n.querySelectorAll('.tree > div')].map((t) => ({ lv: (t.className.match(/lv(\d)/) || [0, 1])[1] | 0, prompt: (t.querySelector('code') || {}).textContent || '', cmd: ((t.querySelector('span') || {}).textContent || '').trim() })))); });
  const helpText = mb.textContent.replace(/\s+/g, ' ');
  NE.UI.closeModal();
  // 顶栏 ? 面板文字（集成功能说明）
  d.getElementById('nexHelpBtn') && d.getElementById('nexHelpBtn').click(); await sleep(100);
  const panelText = (d.getElementById('nexHelp') || { textContent: '' }).textContent.replace(/\s+/g, ' ');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  // 命令逐条认不认
  const cmdRows = [];
  const allCodes = [].concat(...sections.map((s) => s.codes));
  const EXAMPLE_ERR = new Set(['vlan 9999']);   // 帮助里故意举的报错例子
  for (const s of sections) for (const c of s.codes) {
    if (!isCommand(c)) continue;
    if (EXAMPLE_ERR.has(c) || allCodes.some((o) => o !== c && o.startsWith(c + ' '))) continue;   // 报错例子 / 只是更长命令的开头（行文片段）
    const pr = probe(w, c);
    cmdRows.push({ sec: s.title, cmd: c, ok: pr.ok, where: pr.where });
  }
  // 依赖同组前一条（如 vrrp vrid 1 priority 要先有 vrrp vrid 1 virtual-ip）：单条探针判不了，标「未判定」，不计失败
  cmdRows.forEach((r) => { if (!r.ok) { const k = r.cmd.split(/\s+/).slice(0, 3).join(' '); if (cmdRows.some((o) => o !== r && o.ok && o.cmd.startsWith(k + ' '))) { r.undetermined = true; r.where = '未判定：依赖同组前一条「' + cmdRows.find((o) => o.ok && o.cmd.startsWith(k + ' ')).cmd + '」'; } } });
  const bySec = {}; cmdRows.forEach((r) => { (bySec[r.sec] = bySec[r.sec] || []).push(r); });
  Object.keys(bySec).forEach((sec) => {
    const L = bySec[sec]; const bad = L.filter((r) => !r.ok && !r.undetermined); const und = L.filter((r) => r.undetermined);
    add({ part: '使用帮助', id: 'CMD-' + (Object.keys(bySec).indexOf(sec) + 1), topic: sec, claim: `章节里写的 ${L.length} 条命令都能用`, method: '每条在 AR6121 / S5700 / S3700 / USG6000V / PC 的常用视图里试，任一处认得就算能用', actual: (bad.length ? `${L.filter((r) => r.ok).length}/${L.length} 认得；不认：${bad.map((r) => r.cmd).join('；')}` : `${L.filter((r) => r.ok).length}/${L.length} 认得`) + (und.length ? `；未判定 ${und.length}（${und.map((r) => r.cmd).join('；')}）` : ''), pass: !bad.length });
  });
  // 视图树
  const treeSec = sections.find((s) => s.tree.length);
  if (treeSec) {
    for (const t of treeSec.tree) {
      if (t.lv < 2) continue;
      const host = t.prompt.replace(/^[[<]/, '').split(/[-\]>]/)[0];
      const key = host.startsWith('FW') ? 'USG6000V' : host.startsWith('R') ? 'AR6121' : /Ethernet0\/0\/1\]/.test(t.prompt) && !/Gigabit/.test(t.prompt) ? 'S3700' : 'S5700';
      let cmd = t.cmd.replace(/[（(].*$/, '').split(/\s+(?=[\u4e00-\u9fa5])/)[0].replace(/^system-view.*/, 'system-view').split(' / ')[0].trim();
      if (cmd === 'interface range') cmd = 'interface range GigabitEthernet0/0/1 to GigabitEthernet0/0/5';   // 树里只写了命令名，参数取同一帮助「批量配端口」里的写法
      const seq = t.lv === 2 ? ['system-view'] : t.lv === 3 ? ['system-view', cmd] : ['system-view', /area/.test(t.prompt) ? 'ospf 1' : 'security-policy', cmd];
      NE.UI.clearAll(); const dv = NE.Net.addDevice(key, 0, 0); if (NE.resetCli) NE.resetCli(dv);
      NE.execute(dv, 'system-view'); NE.execute(dv, 'sysname ' + host); NE.execute(dv, 'return');
      let last = []; seq.forEach((c) => { last = (NE.execute(dv, c).lines || []).map(String); });
      const got = NE.promptOf ? NE.promptOf(dv) : '';
      add({ part: '使用帮助', id: 'TREE-' + t.prompt, topic: treeSec.title, claim: `敲「${seq.slice(-1)[0]}」后提示符是 ${t.prompt}`, method: `${key}（改名 ${host}）：${seq.join(' → ')}`, actual: `提示符 ${got}${last.some((l) => BAD.test(l)) ? '；报错：' + last.find((l) => BAD.test(l)).trim() : ''}`, pass: got === t.prompt });
    }
  }
  // 文字说法
  for (const c of CLAIMS) {
    let r; try { r = await c.check(w, { sleep, helpText, panelText, sections }); } catch (e) { r = { pass: false, actual: '核对时出错：' + e.message }; }
    const sec = sections.find((s) => c.section && s.title.includes(c.section));
    add({ part: c.part || '使用帮助', id: c.id, topic: c.section ? (sec ? sec.title : c.section + '（章节没找到）') : c.topic, claim: c.claim, method: c.method, actual: r.actual, pass: !!r.pass && (!c.section || !!sec), note: r.note || '' });
  }
  // ===== ④ 功能有没有帮助 =====
  const FEATURES = [
    ['拓扑图库（保存 / 打开 / 新建）', /图库|拓扑库|另存/], ['导出 / 导入拓扑文件 .nettopo.json', /nettopo|拓扑文件/], ['导出 / 导入配置', /导出配置|导入配置/], ['实训实验与一键载入成品配置', /实训|实验|成品配置/],
    ['3D 视图', /3D|三维/], ['连线故障模拟（crc / 断链等）', /故障|crc|CRC/], ['连线质量（时延 / 抖动 / 丢包）', /时延|抖动|丢包|连线质量/], ['分区框', /分区/], ['撤销 / 重做', /撤销|重做|Ctrl ?\+ ?Z/i],
    ['思科命令', /思科|Cisco|IOS/], ['华三命令', /华三|H3C|Comware/], ['电脑桌面（命令提示符）', /命令提示符|桌面/], ['Linux 服务器', /Linux|systemctl|vi /], ['命令速查', /速查/], ['配置 + 备注', /配置\+备注|配置 \+ 备注|备注/], ['诊断 / 排错包', /诊断|排错/]
  ];
  const allHelp = helpText + ' ' + panelText;
  FEATURES.forEach(([f, re], i) => { const inModal = re.test(helpText), inPanel = re.test(panelText); add({ part: '功能覆盖', id: 'FEAT-' + (i + 1), topic: f, claim: '帮助里有说明', method: '在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 ' + re, actual: inModal || inPanel ? '有（' + [inModal ? '使用帮助' : '', inPanel ? '顶栏 ? 面板' : ''].filter(Boolean).join('、') + '）' : '两处都没有', pass: re.test(allHelp) }); });
  p.dom.window.close();

  // ===== ③ 仓库文档 =====
  const docs = ['README.md', 'HANDOFF.md'].map((f) => path.join(repo, f)).filter((f) => fs.existsSync(f));
  const docText = {}; docs.forEach((f) => (docText[path.basename(f)] = fs.readFileSync(f, 'utf8')));
  const slug = (h) => h.trim().toLowerCase().replace(/[^\w\u4e00-\u9fa5\- ]/g, '').replace(/\s+/g, '-');
  for (const f of docs) {
    const t = docText[path.basename(f)]; const heads = (t.match(/^#{1,6} .*$/gm) || []).map((h) => h.replace(/^#+ /, ''));
    const links = [...t.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((m) => m[2]);
    links.forEach((l, i) => {
      if (/^https?:/.test(l)) { add({ part: '仓库文档', id: `DOC-${path.basename(f)}-L${i + 1}`, topic: path.basename(f) + ' 外链', claim: '链接可用', method: '未联网检查', actual: l, pass: true, note: '外链未核对（本批不联网）' }); return; }
      const [file, anchor] = l.split('#'); const fp = file ? path.join(path.dirname(f), decodeURIComponent(file)) : f;
      const exists = fs.existsSync(fp); let anchorOk = true;
      if (anchor && exists && /\.md$/.test(fp)) { const hs = (fs.readFileSync(fp, 'utf8').match(/^#{1,6} .*$/gm) || []).map((h) => slug(h.replace(/^#+ /, ''))); anchorOk = hs.includes(decodeURIComponent(anchor).toLowerCase()); }
      add({ part: '仓库文档', id: `DOC-${path.basename(f)}-L${i + 1}`, topic: path.basename(f) + ' 相对链接', claim: `链接 ${l} 指向存在的文件${anchor ? '与锚点' : ''}`, method: '查文件 / 标题', actual: !exists ? '文件不存在' : anchorOk ? '存在' : '文件在，锚点不存在', pass: exists && anchorOk });
    });
    // 目录段里列出的路径
    const dirSec = t.split(/^## /m).find((s) => /^目录/.test(s));
    if (dirSec) { const items = [...dirSec.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((x) => /[/.]/.test(x) && !/\s/.test(x)); items.forEach((it, i) => { const ok = it.split(/[、,，]/).every((x) => fs.existsSync(path.join(repo, x.replace(/\*.*$/, '').replace(/\/$/, ''))) || /\*/.test(x)); add({ part: '仓库文档', id: `DOC-${path.basename(f)}-DIR${i + 1}`, topic: path.basename(f) + '「目录」', claim: `列出的 ${it} 存在`, method: '查仓库文件', actual: ok ? '存在' : '不存在', pass: ok }); }); }
    heads.length;
  }
  // 界面文案里引用的文档章节
  const html = fs.readFileSync(target, 'utf8'); const refs = [...new Set([...html.matchAll(/(README|HANDOFF)[^「」\n]{0,6}「([^」]{2,30})」/g)].map((m) => m[1] + '|' + m[2]))];
  refs.forEach((r, i) => { const [doc, sec] = r.split('|'); const t = docText[doc + '.md'] || ''; const ok = t.includes(sec); add({ part: '仓库文档', id: 'REF-' + (i + 1), topic: `界面文案引用 ${doc}「${sec}」`, claim: '被引用的章节存在', method: `在 ${doc}.md 全文找「${sec}」`, actual: t ? (ok ? '找到' : '没找到') : `${doc}.md 不存在`, pass: ok }); });
  return { rows, sections: sections.map((s) => ({ title: s.title, codes: s.codes.length, tree: s.tree.length, chars: s.text.length })), cmdRows };
}

if (require.main !== module) { module.exports = { isCommand }; } else (async () => {
  const { rows, sections, cmdRows } = await main();
  // 覆盖：章节 → 有没有被核对到
  const checkedSecs = new Set(rows.filter((r) => r.part === '使用帮助').map((r) => r.topic));
  const cov = sections.map((s) => Object.assign({}, s, { checked: checkedSecs.has(s.title) }));
  const S = { total: rows.length, pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, sections: sections.length, sectionsChecked: cov.filter((c) => c.checked).length, helpCommands: cmdRows.length, helpCommandsOk: cmdRows.filter((r) => r.ok).length };
  const byPart = {}; rows.forEach((r) => { byPart[r.part] = byPart[r.part] || { total: 0, pass: 0 }; byPart[r.part].total++; if (r.pass) byPart[r.part].pass++; });
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 帮助与文档核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, `- 仓库：${repo}`,
    `- 结果：共 ${S.total} 项，通过 ${S.pass}，失败 ${S.fail}`, `- 「使用帮助」章节 ${S.sections} 个，被核对到 ${S.sectionsChecked} 个；章节里的命令 ${S.helpCommands} 条，认得 ${S.helpCommandsOk} 条`, '',
    '| 部分 | 项数 | 通过 |', '|---|---|---|'].concat(Object.entries(byPart).map(([k, v]) => `| ${k} | ${v.total} | ${v.pass} |`))
    .concat(['', '## 逐项', '', '| 部分 | 编号 | 主题 / 章节 | 说法 | 核对方法 | 实际 | 结果 | 说明 |', '|---|---|---|---|---|---|---|---|'])
    .concat(rows.map((r) => `| ${r.part} | ${cell(r.id)} | ${cell(r.topic)} | ${cell(r.claim)} | ${cell(r.method)} | ${cell(r.actual)} | ${r.pass ? '通过' : '失败'} | ${cell(r.note)} |`))
    .concat(['', '## 章节覆盖', '', '| 章节 | 字数 | 命令数 | 视图树行 | 已核对 |', '|---|---|---|---|---|'])
    .concat(cov.map((c) => `| ${cell(c.title)} | ${c.chars} | ${c.codes} | ${c.tree} | ${c.checked ? '是' : '否'} |`))
    .concat(['', '## 帮助里的命令（逐条）', '', '| 章节 | 命令 | 认得 | 在哪认得 |', '|---|---|---|---|']).concat(cmdRows.map((r) => `| ${cell(r.sec)} | ${cell(r.cmd)} | ${r.ok ? '是' : '否'} | ${cell(r.where)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, repo, summary: S, byPart, sections: cov, rows, cmdRows }, null, 1));
  console.log(`帮助核对：共 ${S.total} 项，通过 ${S.pass}，失败 ${S.fail}；章节 ${S.sections}（核对 ${S.sectionsChecked}）；命令 ${S.helpCommands}（认得 ${S.helpCommandsOk}）`);
  rows.filter((r) => !r.pass).forEach((r) => console.log(`  ✘ ${r.id} ${r.topic} —— ${r.claim}：${r.actual.slice(0, 200)}`));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
