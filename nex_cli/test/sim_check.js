/* 与模拟器实机对照（需要 xunjiJH 仓库已构建的 dist 和 jsdom）：
 * 在模拟器里真敲一批错命令，看模拟器回显的报错行，和「补全模块判出的错误类型 → errors.format 生成的该厂商原文」逐条比对。
 * 再敲一批缩写命令：补全模块 expand 出的全称在模拟器里也必须被认（不报 Error / %）。
 * 用法：node test/sim_check.js [xunjiJH 路径]（缺省 ../../xunjiJH）。找不到仓库或 jsdom 时打印「跳过」并以 0 退出。 */
const fs = require('fs'), path = require('path');
const REPO = path.resolve(process.argv[2] || path.join(__dirname, '../../xunjiJH'));
const DIST = path.join(REPO, 'dist', '网络设备模拟器.html');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require(path.join(REPO, 'test', 'node_modules', 'jsdom'))); } catch (e) { console.log('跳过：没有 jsdom'); process.exit(0); }
if (!fs.existsSync(DIST)) { console.log('跳过：没有 ' + DIST); process.exit(0); }
require('./repo_lib/cmdlib.js'); require('./repo_lib/cmdlib_vrp.js'); require('./repo_lib/cmdlib_cisco.js');
const ER = require('../cli/errors.js'); require('../cli/cmdlib_h3c.js');
const C = require('../cli/complete.js'); const A = require('../cli/adapter_xunji.js');
A.loadGapTable(JSON.parse(fs.readFileSync(path.join(__dirname, 'repo_lib', 'cmd_gap.json'), 'utf8')));
const dom = new JSDOM(fs.readFileSync(DIST, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
const w = dom.window; w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
setTimeout(() => {
  const NE = w.NE, R = { 报错对照: [0, 0], 缩写真敲: [0, 0], 不一致: [] };
  const run = (dev, line) => { const r = NE.execute(dev, line) || {}; return (r.lines || []).map(String); };
  const errLine = (lines) => lines.find((l) => /^(Error:|% |ERROR:)/.test(l.trim()));
  function enter(dev, list) { if (NE.resetCli) NE.resetCli(dev); if (dev.cisco) dev.cisco.mode = 'user'; if (dev.cli) { dev.cli.view = 'user-view'; dev.cli.stack = []; } list.forEach((l) => run(dev, l)); }
  const devs = {};
  NE.UI.loadLab('vlan-basic'); NE.UI.closeModal();
  devs.huawei = NE.Net.devices.find((d) => d.type === 'switch');
  const h3 = NE.Net.addDevice('S5130', 600, 300); devs.h3c = (h3 && h3.device) || h3 || NE.Net.devices.find((d) => d.vendor === 'H3C');
  const ENTER = { huawei: { user: [], system: ['system-view'], interface: ['system-view', 'interface GigabitEthernet0/0/1'] }, h3c: { user: [], system: ['system-view'], interface: ['system-view', 'interface GigabitEthernet1/0/1'] }, cisco: { priv: ['enable'], config: ['enable', 'configure terminal'], if: ['enable', 'configure terminal', 'interface GigabitEthernet1/0/1'] } };
  const BAD = [ // [厂商, 视图, 错命令]
    ['huawei', 'user', 'dis ip intt'], ['huawei', 'user', 'xyzzy'], ['huawei', 'user', 'display ip interface'], ['huawei', 'system', 'vlan'], ['huawei', 'system', 'sysnam'], ['huawei', 'interface', 'port link-type acces'],
    ['h3c', 'user', 'xyzzy'], ['h3c', 'system', 'vlan'], ['h3c', 'interface', 'port link-type'],
    ['cisco', 'priv', 'show ip intt'], ['cisco', 'priv', 'show ip interface'], ['cisco', 'config', 'hostnam'], ['cisco', 'config', 'xyzzy']
  ];
  const GOOD = [
    ['huawei', 'user', 'dis ip int b'], ['huawei', 'user', 'dis cur'], ['huawei', 'system', 'vl 20'], ['huawei', 'interface', 'port link-type acc'], ['huawei', 'interface', 'undo shut'],
    ['h3c', 'user', 'dis ip int b'], ['h3c', 'system', 'vl 30'], ['h3c', 'interface', 'port link-type acc'], ['h3c', 'interface', 'port acc vlan 30'],
    ['cisco', 'priv', 'sh ip int br'], ['cisco', 'priv', 'sh run'], ['cisco', 'config', 'int g1/0/1'], ['cisco', 'if', 'sw mo acc'], ['cisco', 'if', 'no shut'], ['cisco', 'if', 'do sh ip int br']
  ];
  NE.UI.loadLab('c-vlan'); NE.UI.closeModal();
  devs.cisco = NE.Net.devices.find((d) => d.vendor === 'Cisco' && d.type === 'switch');
  // 模拟器和真机行为不同、补全模块按真机判的已知情况（不算失败，交接里列出）
  const KNOWN = {
    'huawei|display ip interface': '真机 display ip interface 是完整命令（列所有接口）；模拟器没实现，报 Unrecognized',
    'huawei|vlan': '真机 vlan 后面缺参数报 Incomplete；模拟器报 Wrong parameter',
    'huawei|sysnam': '真机关键字可缩写，sysnam = sysname，缺参数报 Incomplete；模拟器不认这个缩写，报 Unrecognized',
    'huawei|port link-type acces': '真机 acces 是 access 的唯一缩写，命令正确；模拟器不认这个缩写，报 Wrong parameter',
    'h3c|vlan': '真机缺参数报 Incomplete；模拟器报 Wrong parameter',
    'h3c|port link-type': '真机缺参数报 Incomplete；模拟器报 Wrong parameter'
  };
  R.原文 = [0, 0]; R.已知差异 = [];
  for (const [v, view, cmd] of BAD) {
    const dev = devs[v]; if (!dev) { R.不一致.push(`${v} 没有设备`); continue; }
    enter(dev, ENTER[v][view]);
    const out = run(dev, cmd); const real = errLine(out);
    const ex = C.expand(cmd, { vendor: v, view });
    const mine = ex.ok ? null : ER.format(ex.error.kind, v, { line: cmd, pos: ex.error.pos }).filter((l) => !/^\s*\^$/.test(l))[0];
    const rc = real ? ER.classify(real) : null;
    // ① 原文表核对：模拟器回显的报错行，对照表能认出是哪家哪类，且按该类生成的原文逐字相同
    R.原文[1]++;
    const regen = rc ? ER.format(rc.kind, v, { line: cmd, vars: rc.vars }).filter((l) => !/^\s*\^$/.test(l))[0] : null;
    if (!real && !mine) R.原文[0]++; // 模拟器与真机都认为命令正确（2026-12-24 判错向真机看齐后）
    else if (rc && rc.vendor === v && regen && regen.trim() === real.trim()) R.原文[0]++; else R.不一致.push(`原文表认不出模拟器回显：${v} "${real}"`);
    // ② 判类：模块判出的原文与模拟器回显相同；不同的必须在已知差异表里
    R.报错对照[1]++;
    if ((real && mine && real.trim() === mine.trim()) || (!real && !mine)) R.报错对照[0]++;
    else if (KNOWN[v + '|' + cmd]) R.已知差异.push(`${v}/${view} "${cmd}"：模拟器「${real}」，模块「${mine || '命令正确'}」——${KNOWN[v + '|' + cmd]}`);
    else R.不一致.push(`${v}/${view} "${cmd}" 模拟器=${real || '(无报错)'} 模块=${mine || '(认为正确)'}`);
  }
  for (const [v, view, cmd] of GOOD) {
    const dev = devs[v]; if (!dev) continue;
    enter(dev, ENTER[v][view]);
    const ex = C.expand(cmd, { vendor: v, view });
    R.缩写真敲[1]++;
    if (!ex.ok) { R.不一致.push(`${v}/${view} "${cmd}" 模块没认出：${ex.error.kind}`); continue; }
    const out = run(dev, ex.full); const bad = errLine(out);
    if (!bad) R.缩写真敲[0]++; else R.不一致.push(`${v}/${view} "${cmd}" → "${ex.full}" 模拟器报 ${bad}`);
  }
  console.log(JSON.stringify({ 原文表认出模拟器回显: R.原文.join('/'), 判类与模拟器相同: R.报错对照.join('/'), 已知差异: R.已知差异, 缩写展开后模拟器认: R.缩写真敲.join('/'), 不一致: R.不一致 }, null, 1));
  const ok = !R.不一致.length && R.原文[0] === R.原文[1] && R.缩写真敲[0] === R.缩写真敲[1];
  console.log(ok ? '模拟器对照：一致' : '模拟器对照：有差异');
  process.exit(ok ? 0 : 1);
}, 1500);
