/* NEX_LABSTEPS · 实验步骤说明核对（小哈 2026-12-29，第二批）· Copyright (c) 2026 MQ
 * 核对对象：NE.LABS 里每个实验给用户看的说明 —— desc（简介）、goals（步骤）、tips（提示），以及实验简介弹窗里实际显示的内容。
 * 不重复核对「成品答案对不对」（上一轮 labverify 已做），这里只看「说明让用户做的事」在产品里做不做得到、说得对不对：
 *   S1 每条步骤 / 提示里的 <code> 命令：在该实验用到的设备型号上、常用视图里认不认（语法层）；占位写法（x.x.x.x、网段、反掩码…）跳过。
 *   S2 步骤里点名的设备（R1、SW1、PC1…）在实验拓扑里有没有。
 *   S3 步骤里写的「A-B 用 某网段」这类互联关系：A、B 之间有没有连线。
 *   S4 步骤里让 ping / tracert 的目标地址：实验初始配置或成品答案里有没有这个地址（没有 = 说明与实验自己的设置矛盾）。
 *   S5 顺序：用 display 查看某协议的步骤，之前（或同一步）有没有配置该协议的步骤。
 *   S6 简介里写的设备数量（「3 台路由器」）= 拓扑里的数量。
 *   S7 步骤里引用的界面文字（「…」按钮 / 菜单）在界面上存在。
 *   S8 说明是否完整：有简介、至少 2 条步骤、有提示；实验简介弹窗里步骤、提示条数与数据一致，有「开始」按钮。
 * 用法：node labsteps_verify.js <网络设备模拟器.html> [--out out] [--name labsteps_report] [--only id1,id2]
 * 只读。需要 jsdom（NODE_PATH）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, 'out')));
const name = opt('name', 'labsteps_report');
const only = (opt('only', '') || '').split(',').filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const codesOf = (h) => [...String(h || '').matchAll(/<code>([\s\S]*?)<\/code>/g)].map((m) => strip(m[1]).trim());
const SYNTAX = /(Unrecognized command|Incomplete command|Wrong parameter|Too many parameters|Ambiguous command|Invalid input|不是内部或外部命令|not recognized|command not found|未知命令)/;
const PLACE = /[\u4e00-\u9fa5]|x\.x|\bX\b|…|\.\.\.|<[^>]*>|\{|\||^\[|^</;
const HW = [[], ['system-view'], ['system-view', 'interface GigabitEthernet0/0/1'], ['system-view', 'interface GigabitEthernet0/0/0'], ['system-view', 'interface Ethernet0/0/1'], ['system-view', 'vlan 10'], ['system-view', 'interface Vlanif10'], ['system-view', 'ospf 1'], ['system-view', 'ospf 1', 'area 0'], ['system-view', 'rip 1'], ['system-view', 'acl number 3000'], ['system-view', 'acl number 2000'], ['system-view', 'aaa'], ['system-view', 'user-interface vty 0 4'], ['system-view', 'dhcp enable', 'ip pool pool1'], ['system-view', 'interface GigabitEthernet0/0/1.10'], ['system-view', 'stp region-configuration'], ['system-view', 'interface Eth-Trunk1'], ['system-view', 'ipsec proposal p1'], ['system-view', 'ike peer peer1 v2'], ['system-view', 'ipsec policy p1 10 isakmp'], ['system-view', 'firewall zone trust'], ['system-view', 'security-policy'], ['system-view', 'security-policy', 'rule name r1'], ['system-view', 'nat-policy'], ['system-view', 'nat-policy', 'rule name n1'], ['system-view', 'interface GigabitEthernet1/0/1'], ['system-view', 'port-group 1'], ['system-view', 'interface LoopBack0'], ['system-view', 'interface GigabitEthernet0/0/2']];
const CS = [[], ['enable'], ['enable', 'configure terminal'], ['enable', 'configure terminal', 'interface GigabitEthernet0/0/0'], ['enable', 'configure terminal', 'interface GigabitEthernet1/0/1'], ['enable', 'configure terminal', 'router ospf 1'], ['enable', 'configure terminal', 'vlan 10'], ['enable', 'configure terminal', 'interface Vlan10'], ['enable', 'configure terminal', 'line vty 0 4'], ['enable', 'configure terminal', 'ip dhcp pool p1'], ['enable', 'configure terminal', 'ip access-list extended A']];
const RICH = ['ipv6', 'acl number 3000', 'rule 5 permit ip', 'quit', 'acl number 2000', 'rule 5 permit', 'quit', 'vlan batch 10 20 30', 'interface GigabitEthernet0/0/2', 'ip address 192.168.1.1 24', 'quit'];

function load() {
  return new Promise((res, rej) => {
    let html; try { html = fs.readFileSync(target, 'utf8'); } catch (e) { return rej(e); }
    const vc = new VirtualConsole(); vc.on('jsdomError', () => {});
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/', beforeParse(w) { if (!w.matchMedia) w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } });
    setTimeout(() => res({ w: dom.window, dom }), 1600);
  });
}
const X = (w, d, c) => (w.NE.execute(d, c).lines || []).map(String);
function recognized(w, keys, cmd) {
  const NE = w.NE;
  for (const rich of [false, true]) for (const key of keys) {
    const t = NE.TEMPLATES[key === 'LINUX' ? 'Server' : key]; const cisco = t && t.vendor === 'Cisco'; const term = !t || t.type === 'pc' || t.type === 'server';
    const ctxs = term ? [[]] : cisco ? CS : HW;
    if (rich && (term || cisco)) continue;
    for (const ctx of ctxs) {
      let d; try { d = NE.Net.addDevice(key === 'LINUX' ? 'Server' : key, 0, 0); if (d && key === 'LINUX') { d.os = 'linux'; if (NE.normalizeDevice) NE.normalizeDevice(d); } } catch (e) { d = null; } if (!d) continue;
      if (NE.resetCli) NE.resetCli(d);
      let ok = true; const seq = rich ? ['system-view'].concat(RICH, ['return'], ctx) : ctx;
      for (const c of seq) { if (X(w, d, c).some((l) => SYNTAX.test(l))) { ok = false; break; } }
      const lines = ok ? X(w, d, cmd) : [];
      NE.Net.removeDevice ? NE.Net.removeDevice(d.id) : (NE.Net.devices = NE.Net.devices.filter((x) => x !== d));
      if (ok && lines.some((l) => /Incomplete command/.test(l)) && !lines.some((l) => SYNTAX.test(l.replace(/Incomplete command/, '')))) return { ok: true, where: key + (ctx.length ? ' ' + ctx.join(' → ') : '') + '（命令名对；说明里只写了命令名，缺参数）' };
      if (ok && !lines.some((l) => SYNTAX.test(l))) return { ok: true, where: key + (ctx.length ? ' ' + ctx.join(' → ') : '') + (rich ? '（需前置配置）' : '') };
    }
  }
  return { ok: false, where: '实验里用到的设备型号都不认（' + keys.join('、') + '）' };
}
const CN = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const TYPEW = { 路由器: 'router', 交换机: 'switch', PC: 'pc', 防火墙: 'firewall', 服务器: 'server' };
const PROTO = [['ospf', /ospf/i], ['rip', /\brip\b/i], ['vlan', /vlan/i], ['dhcp', /dhcp|ip pool/i], ['nat', /\bnat\b/i], ['acl', /\bacl\b|traffic-filter/i], ['vrrp', /vrrp/i], ['stp', /\bstp\b/i], ['ipsec', /ipsec|ike/i], ['ipv6', /ipv6/i], ['eth-trunk', /eth-trunk/i]];

async function main() {
  const p = await load(); const w = p.w, NE = w.NE, UI = NE.UI, d = w.document;
  const labs = (Array.isArray(NE.LABS) ? NE.LABS : Object.values(NE.LABS)).filter((l) => !only.length || only.includes(l.id));
  const uiText = d.body.textContent.replace(/\s+/g, '');
  const rows = []; const add = (r) => rows.push(Object.assign({ note: '' }, r)); const cmdRows = [];
  for (const lab of labs) {
    const goals = lab.goals || [], tips = lab.tips || [];
    // S8 完整度
    add({ lab: lab.id, step: '—', check: 'S8 说明完整', said: `简介 ${lab.desc ? '有' : '无'}；步骤 ${goals.length} 条；提示 ${tips.length} 条`, expect: '有简介、≥ 2 条步骤、≥ 1 条提示', actual: [!lab.desc && '缺简介', goals.length < 2 && '步骤不足 2 条', !tips.length && '没有提示'].filter(Boolean).join('；') || '齐全', pass: !!lab.desc && goals.length >= 2 && tips.length >= 1 });
    // 载入实验，取拓扑
    try { UI.closeModal(); } catch (e) {}
    UI.loadLab(lab.id); await sleep(20);
    const brief = d.querySelector('#mask.on'); const bt = brief ? brief.textContent.replace(/\s+/g, '') : '';
    const shownGoals = goals.filter((g) => bt.includes(strip(g).replace(/\s+/g, '').slice(0, 14))).length, shownTips = tips.filter((g) => bt.includes(strip(g).replace(/\s+/g, '').slice(0, 14))).length;
    const startBtn = brief && [...brief.querySelectorAll('button')].find((b) => /开始/.test(b.textContent));
    add({ lab: lab.id, step: '—', check: 'S8b 实验简介弹窗', said: '弹窗显示步骤与提示', expect: `显示 ${goals.length} 条步骤、${tips.length} 条提示，有「开始」按钮`, actual: brief ? `步骤 ${shownGoals}/${goals.length}，提示 ${shownTips}/${tips.length}，${startBtn ? '有「' + startBtn.textContent.trim() + '」' : '没有开始按钮'}` : '没有弹出简介', pass: !!brief && shownGoals === goals.length && shownTips === tips.length && !!startBtn });
    try { UI.closeModal(); } catch (e) {}
    const devs = NE.Net.devices.slice(); const hosts = new Set(devs.map((x) => x.hostname)); const keys = [...new Set(devs.map((x) => (x.type === 'server' && x.os === 'linux') ? 'LINUX' : x.key).filter(Boolean))];
    const ipsSetup = new Set(); devs.forEach((x) => { (x.ports || []).forEach((pt) => pt.ip && ipsSetup.add(pt.ip)); (x.vlanifs || []).forEach((vf) => vf && vf.ip && ipsSetup.add(vf.ip)); if (x.pc && x.pc.ip) ipsSetup.add(x.pc.ip); if (x.ip) ipsSetup.add(x.ip); });
    let ans = ''; try { ans = JSON.stringify((w.LABLIB && w.LABLIB.answers[lab.id]) || ''); } catch (e) {}
    const runCfg = devs.map((x) => { try { const r = NE.runningConfig(x); return Array.isArray(r) ? r.join('\n') : String(r || ''); } catch (e) { return ''; } }).join('\n').toLowerCase();
    const allText = runCfg + JSON.stringify(devs.map((x) => ({ h: x.hostname, p: (x.ports || []).map((pt) => pt.ip), pc: x.pc, ip: x.ip, cfg: x.savedConfig || '' }))) + ans;
    const linked = (a, b) => { const A = devs.find((x) => x.hostname === a), B = devs.find((x) => x.hostname === b); return !!A && !!B && NE.Net.cables.some((c) => (c.aDeviceId === A.id && c.bDeviceId === B.id) || (c.aDeviceId === B.id && c.bDeviceId === A.id)); };
    // S6 简介数量
    for (const m of String(lab.desc || '').matchAll(/([一两二三四五六\d]+)\s*台\s*(路由器|交换机|PC|防火墙|服务器)/g)) {
      if (/禁止|只想|其中|某|让|给/.test(String(lab.desc).slice(Math.max(0, m.index - 4), m.index))) continue;   // 叙述里的「一台 PC」不是拓扑清单
      const n = CN[m[1]] || +m[1]; const got = devs.filter((x) => x.type === TYPEW[m[2]]).length;
      add({ lab: lab.id, step: '简介', check: 'S6 简介里的设备数量', said: m[0], expect: `${n} 台${m[2]}`, actual: `拓扑里 ${got} 台`, pass: n === got });
    }
    const steps = goals.map((g, i) => ({ k: '步骤 ' + (i + 1), h: g })).concat(tips.map((g, i) => ({ k: '提示 ' + (i + 1), h: g })));
    const seen = new Set();
    steps.forEach((st, idx) => {
      const txt = strip(st.h);
      // S1 命令
      const cs = codesOf(st.h).filter((c) => /^[a-z]/.test(c) && /\s/.test(c) || /^(system-view|quit|return|save|ipconfig|ifconfig)$/.test(c));
      cs.forEach((c) => {
        if (PLACE.test(c)) { cmdRows.push({ lab: lab.id, step: st.k, cmd: c, ok: null, where: '占位写法，跳过' }); return; }
        const key = keys.join(',') + '|' + c; let r;
        if (seen.has(key)) return; seen.add(key);
        r = recognized(w, keys.concat(keys.includes('PC') ? [] : ['PC'], keys.includes('LINUX') && !keys.includes('Server') ? ['Server'] : []), c); cmdRows.push({ lab: lab.id, step: st.k, cmd: c, ok: r.ok, where: r.where });
      });
      // S2 设备名
      const names = [...new Set((txt.match(/\b(?:R|SW|LSW|PC|FW|SRV|AR|S|Server|Client|ISP|CORE|AGG|ACC)\d{1,2}\b/g) || []))];
      if (names.length) { const miss = names.filter((n) => !hosts.has(n)); add({ lab: lab.id, step: st.k, check: 'S2 点名的设备存在', said: names.join('、'), expect: '拓扑里都有', actual: miss.length ? '没有：' + miss.join('、') + `（拓扑：${[...hosts].join('、')}）` : '都有', pass: !miss.length }); }
      // S3 互联
      for (const m of txt.matchAll(/\b([A-Z]{1,4}\d{1,2})\s*[-–—↔]\s*([A-Z]{1,4}\d{1,2})\b/g)) {
        if (!hosts.has(m[1]) || !hosts.has(m[2])) continue;
        add({ lab: lab.id, step: st.k, check: 'S3 写到的互联有连线', said: m[0], expect: `${m[1]} 与 ${m[2]} 之间有线`, actual: linked(m[1], m[2]) ? '有' : '没有', pass: linked(m[1], m[2]) });
      }
      // S4 ping / tracert 目标
      for (const m of txt.matchAll(/(?:ping|tracert|traceroute)\s+(?:ipv6\s+)?([0-9a-fA-F:.]{7,})/g)) {
        const ip = m[1].replace(/[.。，,]$/, '').toLowerCase(); const has = ipsSetup.has(ip) || allText.includes('"' + ip + '"') || allText.includes(' ' + ip + ' ') || allText.includes(ip + '/') || allText.includes(ip + ' ') || ans.toLowerCase().includes(ip) || runCfg.includes(ip);
        add({ lab: lab.id, step: st.k, check: 'S4 ping / tracert 目标在实验里存在', said: m[0], expect: `${ip} 是实验里某台设备（初始或成品配置）的地址`, actual: has ? (ipsSetup.has(ip) || runCfg.includes(ip) ? '初始拓扑里就有' : '成品配置里有') : '初始与成品配置里都找不到', pass: has });
      }
      // S5 顺序
      for (const c of codesOf(st.h).filter((c) => /^(display|show)\s/.test(c))) {
        const pr = PROTO.find(([, re]) => re.test(c)); if (!pr) continue;
        const before = steps.slice(0, idx + 1).filter((s) => s.k.startsWith('步骤') || s === st).some((s) => codesOf(s.h).some((cc) => !/^(display|show)\s/.test(cc) && pr[1].test(cc)) || (s !== st && pr[1].test(strip(s.h)) && !/^(display|show)/.test(strip(s.h))));
        if (!st.k.startsWith('步骤')) continue;
        const pre = pr[1].test(runCfg);
        add({ lab: lab.id, step: st.k, check: 'S5 查看之前先配置', said: c, expect: `之前或本步有配置 ${pr[0]} 的步骤（或实验初始已配好）`, actual: before ? '有' : pre ? '前面没有配置步骤，但实验初始配置里已有' : '前面没有配置该协议的步骤，初始配置里也没有', pass: before || pre, note: !before && pre ? '初始已配好，查看在前合理' : '' });
      }
      // S7 界面文字
      for (const m of txt.matchAll(/「([^」]{1,12})」/g)) {
        const label = m[1]; if (/[0-9.\/]{5,}|^[A-Za-z0-9 -]+$/.test(label) && !/[\u4e00-\u9fa5]/.test(label)) continue;
        const ctxW = txt.slice(Math.max(0, m.index - 6), m.index); if (!/点|按|打开|选|菜单|按钮|面板|在/.test(ctxW + txt.slice(m.index + m[0].length, m.index + m[0].length + 4))) continue;
        const has = uiText.includes(label.replace(/\s+/g, ''));
        add({ lab: lab.id, step: st.k, check: 'S7 引用的界面文字存在', said: m[0], expect: '界面上有这个按钮 / 菜单', actual: has ? '有' : '页面上找不到', pass: has });
      }
    });
  }
  // S1 汇总到每个实验
  cmdRows.forEach((r) => { if (r.ok === false) { const k3 = r.cmd.split(/\s+/).slice(0, 3).join(' '); const dep = cmdRows.find((o) => o !== r && o.lab === r.lab && o.ok && o.cmd.startsWith(k3 + ' ')); if (dep) { r.ok = null; r.where = '未判定：依赖同实验前一条「' + dep.cmd + '」'; } } });
  const byLab = {}; cmdRows.forEach((r) => (byLab[r.lab] = byLab[r.lab] || []).push(r));
  Object.keys(byLab).forEach((id) => { const L = byLab[id].filter((r) => r.ok !== null); const bad = L.filter((r) => !r.ok); if (!L.length) return; add({ lab: id, step: '全部', check: 'S1 说明里的命令能用', said: `${L.length} 条命令（另有占位 / 未判定 ${byLab[id].length - L.length} 条）`, expect: '实验用到的设备型号上认得', actual: bad.length ? `${L.length - bad.length}/${L.length} 认得；不认：${bad.map((r) => r.step + '「' + r.cmd + '」').join('；')}` : `${L.length}/${L.length} 认得`, pass: !bad.length }); });
  p.dom.window.close();
  return { rows, cmdRows, labs: labs.map((l) => ({ id: l.id, name: l.name, group: l.group, goals: (l.goals || []).length, tips: (l.tips || []).length })) };
}

if (require.main !== module) { module.exports = { strip, codesOf, PLACE }; } else (async () => {
  const { rows, cmdRows, labs } = await main();
  const checkedLabs = new Set(rows.map((r) => r.lab));
  const S = { labs: labs.length, labsChecked: checkedLabs.size, steps: labs.reduce((a, l) => a + l.goals, 0), tips: labs.reduce((a, l) => a + l.tips, 0), checks: rows.length, pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, commands: cmdRows.length, commandsChecked: cmdRows.filter((r) => r.ok !== null).length, commandsOk: cmdRows.filter((r) => r.ok).length };
  const byCheck = {}; rows.forEach((r) => { const k = r.check.split(' ')[0]; byCheck[k] = byCheck[k] || { total: 0, pass: 0, name: r.check }; byCheck[k].total++; if (r.pass) byCheck[k].pass++; });
  const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const md = ['# 实验步骤说明核对', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, `- 实验 ${S.labs}（核对 ${S.labsChecked}）；步骤 ${S.steps} 条、提示 ${S.tips} 条；检查 ${S.checks} 项，通过 ${S.pass}，失败 ${S.fail}`, `- 说明里的命令 ${S.commands} 条：执行核对 ${S.commandsChecked}（认得 ${S.commandsOk}），占位跳过 ${S.commands - S.commandsChecked}`, '',
    '| 检查 | 项数 | 通过 |', '|---|---|---|'].concat(Object.entries(byCheck).map(([k, v]) => `| ${cell(v.name)} | ${v.total} | ${v.pass} |`))
    .concat(['', '## 失败项', '', '| 实验 | 位置 | 检查 | 说明里写的 | 预期 | 实际 | 说明 |', '|---|---|---|---|---|---|---|']).concat(rows.filter((r) => !r.pass).map((r) => `| ${r.lab} | ${r.step} | ${cell(r.check)} | ${cell(r.said)} | ${cell(r.expect)} | ${cell(r.actual)} | ${cell(r.note)} |`))
    .concat(['', '## 逐项', '', '| 实验 | 位置 | 检查 | 说明里写的 | 实际 | 结果 |', '|---|---|---|---|---|---|']).concat(rows.map((r) => `| ${r.lab} | ${r.step} | ${cell(r.check)} | ${cell(r.said)} | ${cell(r.actual)} | ${r.pass ? '通过' : '失败'} |`))
    .concat(['', '## 说明里的命令（逐条）', '', '| 实验 | 位置 | 命令 | 认得 | 在哪认得 |', '|---|---|---|---|---|']).concat(cmdRows.map((r) => `| ${r.lab} | ${r.step} | ${cell(r.cmd)} | ${r.ok === null ? '跳过' : r.ok ? '是' : '否'} | ${cell(r.where)} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, summary: S, byCheck, labs, rows, cmdRows }, null, 1));
  console.log(`实验说明核对：实验 ${S.labs}，检查 ${S.checks}，通过 ${S.pass}，失败 ${S.fail}；命令 ${S.commands}（核对 ${S.commandsChecked}，认得 ${S.commandsOk}）`);
  rows.filter((r) => !r.pass).forEach((r) => console.log(`  ✘ ${r.lab} ${r.step} ${r.check}：${r.said} —— ${String(r.actual).slice(0, 200)}`));
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
