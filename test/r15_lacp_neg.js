/* R15 LACP 第二片：Eth-Trunk 成员 Selected 按对端协商（显示与转发面同一判定 NEX_AGG.memberUp） */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  const XS = (d, l) => l.map((c) => X(d, c)).join('\n');
  const hw = (d, mode, n) => XS(d, ['system-view', 'interface Eth-Trunk1', mode, 'quit', 'interface ' + d.ports[n].name, 'eth-trunk 1', 'return']);
  const h3 = (d, passive) => XS(d, ['system-view', 'interface Bridge-Aggregation 1', 'link-aggregation mode dynamic', 'quit', 'interface ' + d.ports[0].name, 'port link-aggregation group 1'].concat(passive ? ['lacp mode passive'] : []).concat(['return']));
  const sel = (d) => /Selected/.test(X(d, 'display eth-trunk 1'));
  const pair = (ta, tb) => { NE.UI.clearAll(); const a = NE.Net.addDevice(ta, 0, 0), b = NE.Net.addDevice(tb, 300, 0); NE.Net.addCable(a, a.ports[0], b, b.ports[0]); return [a, b]; };
  let [a, b] = pair('S5700', 'S5700'); hw(a, 'mode lacp', 0); hw(b, 'mode lacp', 0);
  R['华为两端 LACP：Selected，可转发'] = sel(a) && w.NEX_AGG.memberUp(a, a.ports[0]);
  [a, b] = pair('S5700', 'S5700'); hw(a, 'mode lacp', 0); hw(b, 'mode manual load-balance', 0);
  R['华为一端 LACP、一端手工：LACP 端 Unselect'] = !sel(a) && /Unselect/.test(X(a, 'display eth-trunk 1'));
  R['模式不一致：两端成员都不转发'] = !w.NEX_AGG.memberUp(a, a.ports[0]) && !w.NEX_AGG.memberUp(b, b.ports[0]);
  [a, b] = pair('S5700', 'S5700'); hw(a, 'mode lacp', 0);
  R['对端没加入聚合：LACP 端 Unselect'] = !sel(a);
  [a, b] = pair('S5700', 'S5700'); hw(a, 'mode manual load-balance', 0); hw(b, 'mode manual load-balance', 0);
  R['两端手工：成员 Up 可转发'] = w.NEX_AGG.memberUp(a, a.ports[0]) && /Up/.test(X(a, 'display eth-trunk 1'));
  [a, b] = pair('S5130', 'S5130'); h3(a, true); h3(b, true);
  R['H3C 两端 lacp mode passive：不成组、不转发'] = !w.NEX_AGG.memberUp(a, a.ports[0]) && !w.NEX_AGG.memberUp(b, b.ports[0]);
  [a, b] = pair('S5130', 'S5130'); h3(a, true); h3(b, false);
  R['H3C 一端 passive、一端 active：成组'] = w.NEX_AGG.memberUp(a, a.ports[0]) && w.NEX_AGG.memberUp(b, b.ports[0]);
  [a, b] = pair('S5130', 'S5700'); h3(a, true); hw(b, 'mode lacp', 0);
  R['H3C passive 对华为 LACP（主动）：华为侧 Selected'] = sel(b);
  let n = 0; const k = Object.keys(R); k.forEach((x) => { console.log((R[x] ? '✔ ' : '✘ ') + x); if (R[x]) n++; });
  console.log(`R15 LACP 对端协商：${n}/${k.length}`); process.exit(n === k.length ? 0 : 1);
}, 1500);
