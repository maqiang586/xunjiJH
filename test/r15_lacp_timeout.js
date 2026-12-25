/* R15 LACP 第三片：超时（短 3 秒 / 长 90 秒），虚拟时钟 */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, CK = w.NEX_CLOCK, AG = w.NEX_AGG, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  const XS = (d, l) => l.map((c) => X(d, c)).join('\n');
  const hw = (d, extra) => XS(d, ['system-view', 'interface Eth-Trunk1', 'mode lacp'].concat(extra || []).concat(['quit', 'interface ' + d.ports[0].name, 'eth-trunk 1', 'return']));
  const sel = (d) => /Selected/.test(X(d, 'display eth-trunk 1'));
  const pair = (ta, tb) => { NE.UI.clearAll(); w.NEX_LACPT.reset(); const a = NE.Net.addDevice(ta, 0, 0), b = NE.Net.addDevice(tb, 300, 0); NE.Net.addCable(a, a.ports[0], b, b.ports[0]); return [a, b]; };
  const leave = (d) => XS(d, ['system-view', 'interface ' + d.ports[0].name, 'undo eth-trunk', 'return']);
  // 长超时（缺省）
  let [a, b] = pair('S5700', 'S5700'); hw(a); hw(b);
  R['两端 LACP 成组 Selected'] = sel(a);
  leave(b);
  R['对端退出聚合：缺省长超时，刚退出时本端仍 Selected'] = sel(a);
  CK.advance(60);
  R['60 秒仍 Selected（未到 90 秒）'] = sel(a) && AG.memberUp(a, a.ports[0]);
  CK.advance(31);
  R['91 秒后 Unselect、停转发'] = !sel(a) && !AG.memberUp(a, a.ports[0]);
  // 短超时
  [a, b] = pair('S5700', 'S5700'); hw(a, ['lacp timeout fast']); hw(b);
  R['lacp timeout fast 写进 Eth-Trunk 配置'] = /lacp timeout fast/.test(NE.runningConfig(a).join('\n'));
  sel(a); leave(b); sel(a);
  CK.advance(2);
  R['短超时：2 秒仍 Selected'] = sel(a);
  CK.advance(2);
  R['短超时：4 秒后 Unselect'] = !sel(a);
  // 物理断开立即删
  [a, b] = pair('S5700', 'S5700'); hw(a); hw(b); sel(a);
  XS(b, ['system-view', 'interface ' + b.ports[0].name, 'shutdown', 'return']);
  R['对端 shutdown（物理断）：立即 Unselect，不等超时'] = !sel(a);
  // H3C lacp period short
  [a, b] = pair('S5130', 'S5130');
  const h3 = (d, ex) => XS(d, ['system-view', 'interface Bridge-Aggregation 1', 'link-aggregation mode dynamic', 'quit', 'interface ' + d.ports[0].name, 'port link-aggregation group 1'].concat(ex || []).concat(['return']));
  h3(a, ['lacp period short']); h3(b);
  R['H3C 成组'] = AG.memberUp(a, a.ports[0]);
  R['H3C lacp period short → 本端超时 3 秒'] = w.NEX_LACPT.timeoutMs(a, a.ports[0]) === 3000 && w.NEX_LACPT.timeoutMs(b, b.ports[0]) === 90000;
  XS(b, ['system-view', 'interface ' + b.ports[0].name, 'undo port link-aggregation group', 'return']); AG.memberUp(a, a.ports[0]);
  CK.advance(2); const h2 = AG.memberUp(a, a.ports[0]); CK.advance(2);
  R['H3C 对端退出：2 秒仍转发、4 秒后删除'] = h2 && !AG.memberUp(a, a.ports[0]);
  let n = 0; const k = Object.keys(R); k.forEach((x) => { console.log((R[x] ? '✔ ' : '✘ ') + x); if (R[x]) n++; });
  console.log(`R15 LACP 超时：${n}/${k.length}`); process.exit(n === k.length ? 0 : 1);
}, 1500);
