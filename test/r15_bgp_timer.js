/* R15 BGP 定时器最小一片：peer timer 范围与导出、保持时间到期邻居 Down（虚拟时钟） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, CK = w.NEX_CLOCK, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  const XS = (d, l) => l.map((c) => X(d, c)).join('\n');
  const est = (d) => /Established/.test(X(d, 'display bgp peer'));
  const setup = (timerA, timerB) => {
    NE.UI.clearAll();
    const a = NE.Net.addDevice('AR6121', 0, 0), b = NE.Net.addDevice('AR6121', 300, 0);
    NE.Net.addCable(a, a.ports[0], b, b.ports[0]);
    const cfg = (d, me, peer, ip) => XS(d, ['system-view', 'interface ' + d.ports[0].name, 'ip address ' + ip + ' 30', 'quit', 'interface LoopBack0', 'ip address ' + me + ' 32', 'quit',
      'ip route-static ' + peer + ' 32 ' + (ip === '10.0.0.1' ? '10.0.0.2' : '10.0.0.1'), 'bgp 100', 'peer ' + peer + ' as-number 100', 'peer ' + peer + ' connect-interface LoopBack0']);
    cfg(a, '1.1.1.1', '2.2.2.2', '10.0.0.1'); cfg(b, '2.2.2.2', '1.1.1.1', '10.0.0.2');
    if (timerA) X(a, 'peer 2.2.2.2 timer ' + timerA); if (timerB) X(b, 'peer 1.1.1.1 timer ' + timerB);
    XS(a, ['return']); XS(b, ['return']);
    return [a, b];
  };
  let [a, b] = setup();
  R['IBGP（Loopback 建邻居）Established'] = est(a);
  XS(a, ['system-view', 'undo ip route-static 2.2.2.2 32 10.0.0.2', 'return']);
  R['路由丢失：缺省保持 180 秒内仍 Established'] = est(a);
  CK.advance(170);
  R['170 秒仍 Established'] = est(a);
  CK.advance(11);
  R['181 秒后邻居 Down（不再 Established）'] = !est(a);
  [a, b] = setup('keepalive 10 hold 30', 'keepalive 20 hold 60');
  R['两端 hold 30 / 60：Established'] = est(a);
  XS(a, ['system-view', 'undo ip route-static 2.2.2.2 32 10.0.0.2', 'return']); est(a);
  CK.advance(25);
  R['协商取小 30 秒：25 秒仍 Established'] = est(a);
  CK.advance(6);
  R['31 秒后 Down'] = !est(a);
  R['导出含 peer 2.2.2.2 timer keepalive 10 hold 30'] = /peer 2\.2\.2\.2 timer keepalive 10 hold 30/.test(NE.runningConfig(a).join('\n'));
  [a, b] = setup();
  R['hold 2 → 报错（0 或 3–65535）'] = /Error/.test(XS(a, ['system-view', 'bgp 100', 'peer 2.2.2.2 timer keepalive 1 hold 2', 'return']));
  R['keepalive 21846 → 报错（0–21845）'] = /Error/.test(XS(a, ['system-view', 'bgp 100', 'peer 2.2.2.2 timer keepalive 21846 hold 65535', 'return']));
  [a, b] = setup('keepalive 0 hold 0');
  XS(a, ['system-view', 'undo ip route-static 2.2.2.2 32 10.0.0.2', 'return']); est(a); CK.advance(1000);
  R['hold 0（不检测）：路由丢失 1000 秒后仍 Established'] = est(a);
  let n = 0; const k = Object.keys(R); k.forEach((x) => { console.log((R[x] ? '✔ ' : '✘ ') + x); if (R[x]) n++; });
  console.log(`R15 BGP 定时器：${n}/${k.length}`); process.exit(n === k.length ? 0 : 1);
}, 1500);
