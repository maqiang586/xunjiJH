/* R15 LACP 第一片：H3C 成员口 lacp mode passive / lacp period short 识别、落配置、导出往返 */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, R = {};
  const X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  NE.UI.clearAll();
  const h = NE.Net.addDevice('S5130', 0, 0), s = NE.Net.addDevice('S5700', 300, 0);
  const pre = ['system-view', 'interface Bridge-Aggregation 1', 'link-aggregation mode dynamic', 'quit', 'interface GigabitEthernet1/0/1', 'port link-aggregation group 1'].map((c) => X(h, c)).join('\n');
  const a = X(h, 'lacp mode passive'), b = X(h, 'lacp period short');
  R['H3C lacp mode passive 被接受'] = !/Unrecognized|Error/.test(a);
  R['H3C lacp period short 被接受'] = !/Unrecognized|Error/.test(b);
  X(h, 'lacp mode passive');
  const cfg = NE.runningConfig(h).join('\n');
  R['导出含 lacp mode passive（只一行）'] = (cfg.match(/^ lacp mode passive$/mg) || []).length === 1;
  R['导出含 lacp period short'] = /^ lacp period short$/m.test(cfg);
  const blk = /interface GigabitEthernet1\/0\/1\n([\s\S]*?)\n#/.exec(cfg);
  R['两条落在 GigabitEthernet1/0/1 下'] = !!blk && /lacp mode passive/.test(blk[1]) && /lacp period short/.test(blk[1]);
  const h2 = NE.Net.addDevice('S5130', 0, 200);
  X(h2, 'system-view'); const res = cfg.split('\n').filter((l) => l && !/^#|^return/.test(l.trim())).map((l) => X(h2, l.trim()));
  const cfg2 = NE.runningConfig(h2).join('\n');
  R['导入后再导出：两条仍在'] = /^ lacp mode passive$/m.test(cfg2) && /^ lacp period short$/m.test(cfg2);
  R['华为不认 lacp mode passive（S 系列无此命令）'] = /Error/.test(['system-view', 'interface GigabitEthernet0/0/1', 'lacp mode passive'].map((c) => X(s, c)).join('\n'));
  let n = 0; const k = Object.keys(R); k.forEach((x) => { console.log((R[x] ? '✔ ' : '✘ ') + x); if (R[x]) n++; });
  console.log(`R15 LACP H3C 成员口命令：${n}/${k.length}`); process.exit(n === k.length ? 0 : 1);
}, 1500);
