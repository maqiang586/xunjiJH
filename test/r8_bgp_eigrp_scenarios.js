/* PR14 R8 BGP/EIGRP：逐命令合成场景验证。运行：node test/r8_bgp_eigrp_scenarios.js [模拟器HTML] */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const html = path.resolve(process.argv[2] || path.join(__dirname, '../dist/网络设备模拟器.html'));
const dom = new JSDOM(fs.readFileSync(html, 'utf8'), {
  runScripts: 'dangerously', pretendToBeVisual: true,
  virtualConsole: new VirtualConsole(), url: 'https://x.test/'
});
const ip = (...octets) => octets.join('.');
const MASK24 = ip(255, 255, 255, 0);
const WILDCARD24 = ip(0, 0, 0, 255);
const NET = ip(192, 0, 2, 0);
const A_IP = ip(192, 0, 2, 1);
const B_IP = ip(192, 0, 2, 2);
const A_RID = ip(203, 0, 113, 1);
const B_RID = ip(203, 0, 113, 2);
const RESULTS = [];

function insist(value, phase) {
  if (!value) { const e = new Error(phase); e.phase = phase; throw e; }
}
function execute(dev, command) {
  let r;
  try { r = dom.window.NE.execute(dev, command); }
  catch (_) { const e = new Error('command-execution'); e.phase = 'accepted'; throw e; }
  const lines = r && Array.isArray(r.lines) ? r.lines : [];
  const failed = r && (r.fail || r.err || r.error ||
    (Array.isArray(r.failed) ? r.failed.length > 0 : r.failed === true));
  const rejected = lines.some((line) => /^(?:Error[: ]|%\s*(?:Invalid|Incomplete|Ambiguous|Unknown|Unrecognized|Bad|Unable|Not allowed)|%\s*Error)/i.test(String(line).trim()));
  if (failed || rejected) { const e = new Error('command-rejected'); e.phase = 'accepted'; throw e; }
  return r;
}
function sequence(dev, commands) { commands.forEach((command) => execute(dev, command)); }
function create(model, x) { return dom.window.NE.Net.addDevice(model, x, 0); }
function cable(a, b) {
  const r = dom.window.NE.Net.addCable(a, a.ports[0], b, b.ports[0]);
  insist(!!(r && r.ok), 'linked');
}
function vrpLink(a, b) {
  cable(a, b);
  const pa = a.ports[0].name, pb = b.ports[0].name;
  sequence(a, ['system-view', 'sysname LAB-A', 'interface ' + pa, 'ip address ' + A_IP + ' 24', 'undo shutdown', 'quit']);
  sequence(b, ['system-view', 'sysname LAB-B', 'interface ' + pb, 'ip address ' + B_IP + ' 24', 'undo shutdown', 'quit']);
}
function iosLink(a, b) {
  cable(a, b);
  const pa = a.ports[0].name, pb = b.ports[0].name;
  sequence(a, ['enable', 'configure terminal', 'hostname LAB-A', 'interface ' + pa, 'ip address ' + A_IP + ' ' + MASK24, 'no shutdown', 'exit']);
  sequence(b, ['enable', 'configure terminal', 'hostname LAB-B', 'interface ' + pb, 'ip address ' + B_IP + ' ' + MASK24, 'no shutdown', 'exit']);
}
function vrpBgpPair(a, b, asA, asB, targetA) {
  sequence(a, ['bgp ' + asA, 'router-id ' + A_RID, 'peer ' + B_IP + ' as-number ' + asB]);
  sequence(b, ['bgp ' + asB, 'router-id ' + B_RID, 'peer ' + A_IP + ' as-number ' + asA]);
  if (targetA) targetA(a, b);
  sequence(a, ['return']); sequence(b, ['return']);
}
function iosBgpPair(a, b, asA, asB, targetA) {
  sequence(a, ['router bgp ' + asA, 'neighbor ' + B_IP + ' remote-as ' + asB]);
  sequence(b, ['router bgp ' + asB, 'neighbor ' + A_IP + ' remote-as ' + asA]);
  if (targetA) targetA(a, b);
  sequence(a, ['end']); sequence(b, ['end']);
}
function checkScenario(id, run) {
  const NE = dom.window.NE;
  NE.UI.clearAll();
  const status = { id, accepted: false, effect: false, exported: false, configCheck: false, syntaxReplay: false };
  try {
    const proof = run();
    status.accepted = true;
    status.effect = !!proof.effect;
    const text = NE.Import.buildText({ time: 'T' });
    status.exported = proof.exportNeedles.every((line) => text.includes(line));
    status.configCheck = !!NE.CfgCheck.checkText(text).ok;
    status.syntaxReplay = NE.CfgCheck.syntax(text).length === 0;
    status.ok = status.accepted && status.effect && status.exported && status.configCheck && status.syntaxReplay;
  } catch (e) {
    status.phase = e && e.phase ? e.phase : 'scenario';
    status.ok = false;
  }
  RESULTS.push(status);
}

setTimeout(() => {
  const NE = dom.window.NE;
  checkScenario('CG-0210', () => {
    const a = create('AR6121', 0), b = create('AR6121', 300); vrpLink(a, b);
    vrpBgpPair(a, b, 64512, 64513);
    return { effect: a.xcfg.bgp.rid === A_RID && a.xcfg.bgp.peers[B_IP].state === 'Established', exportNeedles: ['router-id ' + A_RID] };
  });
  checkScenario('CG-0211', () => {
    const a = create('AR6121', 0), b = create('AR6121', 300); vrpLink(a, b);
    vrpBgpPair(a, b, 64512, 64513);
    return { effect: a.xcfg.bgp.peers[B_IP].as === 64513 && a.xcfg.bgp.peers[B_IP].state === 'Established', exportNeedles: ['peer ' + B_IP + ' as-number 64513'] };
  });
  checkScenario('CG-0212', () => {
    const a = create('AR6121', 0), b = create('AR6121', 300); vrpLink(a, b);
    vrpBgpPair(a, b, 64512, 64513, (left) => sequence(left, ['ipv4-family unicast', 'network ' + NET + ' 24']));
    const route = a.xcfg.bgp.table[NET + '/24'];
    return { effect: !!(route && route.local && route.how === 'network'), exportNeedles: ['network ' + NET + ' ' + MASK24] };
  });
  checkScenario('CG-0213', () => {
    const a = create('AR6121', 0), b = create('AR6121', 300); vrpLink(a, b);
    sequence(a, ['bgp 64512', 'ipv4-family unicast', 'import-route direct', 'return']);
    const direct = Object.values(a.xcfg.bgp.table).some((route) => route.local && route.how === 'direct');
    sequence(b, ['return']);
    return { effect: direct, exportNeedles: ['import-route direct'] };
  });
  checkScenario('CG-0672', () => {
    const d = create('ISR4331', 0);
    sequence(d, ['enable', 'configure terminal', 'hostname LAB-A', 'router bgp 64520', 'end']);
    return { effect: d.xcfg.bgp.as === 64520, exportNeedles: ['router bgp 64520'] };
  });
  checkScenario('CG-0673', () => {
    const a = create('ISR4331', 0), b = create('ISR4331', 300); iosLink(a, b);
    iosBgpPair(a, b, 64520, 64521);
    return { effect: a.xcfg.bgp.peers[B_IP].as === 64521 && a.xcfg.bgp.peers[B_IP].state === 'Established', exportNeedles: ['neighbor ' + B_IP + ' remote-as 64521'] };
  });
  checkScenario('CG-0674', () => {
    const a = create('ISR4331', 0), b = create('ISR4331', 300); iosLink(a, b);
    iosBgpPair(a, b, 64520, 64521, (left) => sequence(left, ['network ' + NET + ' mask ' + MASK24]));
    const route = a.xcfg.bgp.table[NET + '/24'];
    return { effect: !!(route && route.local && route.how === 'network'), exportNeedles: ['network ' + NET + ' mask ' + MASK24] };
  });
  checkScenario('CG-0669', () => {
    const d = create('ISR4331', 0);
    sequence(d, ['enable', 'configure terminal', 'hostname LAB-A', 'router eigrp 64530', 'end']);
    return { effect: d.cisco.x.eigrp.as === 64530, exportNeedles: ['router eigrp 64530'] };
  });
  checkScenario('CG-0670', () => {
    const a = create('ISR4331', 0), b = create('ISR4331', 300); iosLink(a, b);
    sequence(a, ['router eigrp 64530', 'network ' + NET + ' ' + WILDCARD24, 'end']);
    sequence(b, ['router eigrp 64530', 'network ' + NET + ' ' + WILDCARD24, 'end']);
    return { effect: a.cisco.x.eigrpNb.length > 0 && b.cisco.x.eigrpNb.length > 0, exportNeedles: ['network ' + NET + ' ' + WILDCARD24] };
  });
  checkScenario('CG-0671', () => {
    const d = create('ISR4331', 0);
    sequence(d, ['enable', 'configure terminal', 'hostname LAB-A', 'router eigrp 64530', 'auto-summary', 'no auto-summary', 'end']);
    return { effect: d.cisco.x.eigrp.auto === false, exportNeedles: ['no auto-summary'] };
  });
  console.log(JSON.stringify(RESULTS));
  dom.window.close();
  process.exit(RESULTS.every((result) => result.ok) ? 0 : 1);
}, 1500);
