/* R8 配置可搬真机：公开实验集 + H3C + 思科/ASA 场景导出过自检与语法回放 */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const crypto = require('crypto'); const { spawnSync } = require('child_process');
const path = require('path');
const coverage = JSON.parse(fs.readFileSync(__dirname + '/r8_coverage.json', 'utf8'));
const html = path.resolve(process.argv[2] || path.join(__dirname, '../dist/网络设备模拟器.html'));
const dom = new JSDOM(fs.readFileSync(html, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'https://x.test/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, C = NE.CfgCheck, R = {}, bad = [];
  function one(name) {
    const t = NE.Import.buildText({ time: 'T' }), res = C.checkText(t);
    res.devices.forEach((d) => d.issues.forEach((x) => bad.push(name + ' ' + d.name + ' L' + x.line + ' [' + x.rule + '] ' + x.text)));
    NE.UI.clearAll(); const sx = C.syntax(t); sx.forEach((x) => bad.push(name + ' 语法 ' + x.device + ' ' + x.cmd));
    return res.ok && !sx.length;
  }
  let n = 0;
  for (const lab of NE.LABS) { NE.UI.loadLab(lab.id); NE.UI.closeModal(); if (w.NEX && w.NEX.hasAnswer(lab.id)) w.NEX.applyAnswer(lab.id); if (one(lab.id)) n++; }
  R['实验库导出过自检（' + n + '/' + NE.LABS.length + '）'] = n === NE.LABS.length;
  // 思科 / ASA 场景
  NE.UI.clearAll();
  const r = NE.Net.addDevice('ISR4331', 0, 0), s = NE.Net.addDevice('C9300', 0, 200), a = NE.Net.addDevice('ASA5506', 300, 0);
  NE.Net.addCable(r, r.ports[0], s, s.ports[0]); NE.Net.addCable(r, r.ports[1], a, a.ports[1]);
  const X = (d, l) => l.forEach((c) => NE.execute(d, c));
  X(r, ['enable', 'configure terminal', 'hostname R1', 'interface GigabitEthernet0/0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit', 'interface GigabitEthernet0/0/1', 'ip address 10.0.0.1 255.255.255.252', 'no shutdown', 'exit', 'router ospf 1', 'network 10.0.0.0 0.0.0.3 area 0', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.0.2', 'access-list 10 permit 192.168.1.0 0.0.0.255', 'end']);
  X(s, ['enable', 'configure terminal', 'hostname SW1', 'vlan 10', 'name Sales', 'exit', 'interface GigabitEthernet1/0/2', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface GigabitEthernet1/0/1', 'switchport mode trunk', 'end']);
  X(a, ['enable', '', 'configure terminal', 'hostname FW1', 'interface GigabitEthernet1/2', 'nameif inside', 'ip address 10.0.0.2 255.255.255.252', 'no shutdown', 'exit', 'route inside 192.168.1.0 255.255.255.0 10.0.0.1', 'end']);
  R['思科 IOS / ASA 场景导出过自检'] = one('cisco');
  // H3C 场景
  NE.UI.clearAll();
  const h = NE.Net.addDevice('S5130', 0, 0), h2 = NE.Net.addDevice('S7506E', 300, 0); NE.Net.addCable(h, h.ports[0], h2, h2.ports[0]);
  X(h, ['system-view', 'sysname H1', 'vlan 10', 'quit', 'interface Vlan-interface10', 'ip address 10.1.1.1 24', 'quit', 'interface GigabitEthernet1/0/2', 'port access vlan 10', 'quit', 'interface GigabitEthernet1/0/1', 'port link-type trunk', 'port trunk permit vlan 10', 'quit', 'ospf 1', 'area 0', 'network 10.1.1.0 0.0.0.255', 'quit', 'quit', 'acl basic 2000', 'rule permit source 10.1.1.0 0.0.0.255', 'quit', 'return']);
  R['H3C 场景导出过自检'] = one('h3c');
  // 反例：自检要能抓到问题
  const neg = C.checkText('==================================================================\n设备：X（AR6121）\n==================================================================\n#\nsysname X\n#\ninterface GigabitEthernet0/0/0\n undo shutdown\n ip address 1.1.1.1 255.255.255.0\n ip address 1.1.1.1 255.255.255.0\n#\nacl number 3000\n rule 5 permit ip\n#\nstp mode mstp\n#\n');
  const rules = new Set(neg.devices[0].issues.map((x) => x.rule));
  R['反例能抓到：缺 return / 重复 / 缺省值 / 顺序'] = ['结构', '重复', '缺省值', '顺序'].every((k) => rules.has(k));
  const negC = C.checkText('==================================================================\n设备：F（ASA5506-X）\n==================================================================\n: Saved\nASA Version 9.16(4)\n!\nroute inside 0.0.0.0 0.0.0.0 1.1.1.1 1\ninterface GigabitEthernet1/1\n nameif outside\n no shutdown\n!\n: end');
  const rc = new Set(negC.devices[0].issues.map((x) => x.rule));
  R['反例能抓到：ASA 缺 security-level / no shutdown / route 在接口前'] = ['缺省', '缺省值', '顺序'].every((k) => rc.has(k));
  const fields = ['sample_id', 'source_row', 'vendor', 'device', 'view', 'command_kind', 'category', 'cmd_gap_status', 'precondition'];
  const canonical = JSON.stringify(coverage.command_samples.map((x) => Object.fromEntries(fields.map((k) => [k, x[k]]))));
  const digest = crypto.createHash('sha256').update(Buffer.from(canonical, 'utf8')).digest('hex');
  R['743 条脱敏样本元数据内嵌且摘要有效'] = coverage.command_samples.length === coverage.inventory_summary.sample_count && digest === coverage.inventory_digest.value && coverage.command_samples.every((x) => x.command === '[redacted]' && ['query', 'configuration'].includes(x.command_kind) && (x.precondition == null || x.precondition === '' || x.precondition === '[details redacted]'));
  R['R8 样本元数据不含 IPv4 字面量'] = !/(?:\d{1,3}\.){3}\d{1,3}/.test(JSON.stringify(coverage));
  R['R8 设备响应均为脱敏标记'] = coverage.command_samples.every((x) => x.sample_response === '[response redacted]');
  const cats = new Map(coverage.category_coverage.map((x) => [x.category, x]));
  const scenarioRef = 'r8-bgp-eigrp-scenarios';
  const scenarioIds = ['CG-0210', 'CG-0211', 'CG-0212', 'CG-0213', 'CG-0669', 'CG-0670', 'CG-0671', 'CG-0672', 'CG-0673', 'CG-0674'];
  const scenarioRows = scenarioIds.map((id) => coverage.command_samples.find((x) => x.sample_id === id));
  const scenarioRun = spawnSync(process.execPath, [path.join(__dirname, 'r8_bgp_eigrp_scenarios.js'), html], { encoding: 'utf8' });
  R['BGP/EIGRP十条动态场景逐项验证'] = scenarioRun.status === 0;
  if (scenarioRun.status !== 0) bad.push('BGP/EIGRP动态场景回归未通过');
  R['BGP/EIGRP场景引用完整且未夸大原样/真机证据'] = scenarioRows.length === 10 && scenarioRows.every((x) => x && x.r8_category_status === 'category_scenario_only' && x.r8_scenario_refs.includes(scenarioRef) && x.exact_command_replay === 'not_assessed' && x.hardware_verified === false) && ['BGP', 'EIGRP'].every((x) => cats.get(x) && cats.get(x).r8_status === 'category_scenario_only' && cats.get(x).scenario_refs.includes(scenarioRef)) && coverage.command_samples.every((x) => x.exact_command_replay === 'not_assessed' && x.hardware_verified === false) && coverage.hardware_evidence.status === 'none';
  bad.slice(0, 40).forEach((b) => console.log('  ✗ ' + b));
  console.log(JSON.stringify(R, null, 1)); const k = Object.values(R).filter(Boolean).length;
  console.log(`R8 导出自检：${k}/${Object.keys(R).length}`); process.exit(k === Object.keys(R).length ? 0 : 1);
}, 1500);
