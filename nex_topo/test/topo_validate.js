/* 队列第 3 批 拓扑导入 / 导出校验 验收（node + jsdom）：载入基线 80b80c7 构建页，注入 topo_validate.js 后核对。
   用法：node test/topo_validate.js（在 nex_topo/ 下）；退出码 0 = 全过。 */
require('./load.js')(['topo_validate.js'], (w, pageErrs) => {
  const NE = w.NE, V = w.NEX_TVAL, R = [], cats = {};
  function ck(cat, name, ok, info) { R.push([cat, name, !!ok, info]); const c = cats[cat] = cats[cat] || [0, 0]; c[1]++; if (ok) c[0]++; }
  const codes = (r, lv) => (lv === 'w' ? r.warns : r.errors).map((e) => e.code);
  const has = (r, code, lv) => codes(r, lv).includes(code);
  try {
  NE.UI.loadLab(NE.LABS[0].id); NE.UI.closeModal && NE.UI.closeModal(); NE.UI.persist();
  const snap = JSON.parse(w.localStorage.getItem(NE.UI.LS_KEY));
  const pack = { format: 'nex-topo', version: 2, exported: 'x', topologies: [{ name: 'A', data: snap }, { name: 'B', data: JSON.stringify(snap) }] };
  const clone = () => JSON.parse(JSON.stringify(snap));
  let r = V.checkTopoFile(pack);
  ck('正常', '图库导出文件（2 个拓扑，data 一个对象一个字符串）：通过，统计正确', r.ok && !r.warns.length && r.stats.topologies === 2 && r.stats.devices === snap.devices.length * 2, [r.errors.slice(0, 2), r.warns.slice(0, 2), r.stats]);
  r = V.check(JSON.stringify(snap));
  ck('正常', '单个画布快照（文本）自动识别为 JSON 并通过', r.ok && r.stats.topologies === 1 && r.stats.cables === snap.cables.length);
  r = V.check('\uFEFF' + JSON.stringify(pack));
  ck('边界', '带 BOM 的 JSON 文件也能识别', r.ok);
  const txt = NE.Import.buildText({ time: 't' });
  r = V.check(txt);
  ck('正常', '配置文本（cfg_io 格式，含 @topology）：自动识别、通过', r.ok && r.stats.devices === snap.devices.length && r.stats.cables === snap.cables.length, [r.errors.slice(0, 3), r.stats]);
  r = V.roundTrip();
  ck('正常', '当前画布往返校验（图库 JSON + 配置文本两条路）：设备 / 连线 / 标注 / 分区框都一致', r.ok, r.errors.slice(0, 3));
  let bad = [];
  for (const lab of NE.LABS) { NE.UI.loadLab(lab.id); NE.UI.closeModal && NE.UI.closeModal(); NE.UI.persist(); const x = V.roundTrip(); const y = V.checkTopoFile(JSON.parse(w.localStorage.getItem(NE.UI.LS_KEY))); if (!x.ok || !y.ok) bad.push(lab.id + ':' + (x.errors[0] || y.errors[0]).msg); }
  ck('正常', '内置实验逐个往返校验 + 快照校验：全部通过（共 ' + NE.LABS.length + ' 个）', NE.LABS.length >= 30 && !bad.length, bad.slice(0, 3));
  // ----- 错误 -----
  let d = clone(); d.devices[1].id = d.devices[0].id; r = V.checkTopoFile(d);
  ck('异常', '设备 id 重复 → dev-id 错误', has(r, 'dev-id'));
  d = clone(); delete d.devices[0].id; ck('异常', '设备缺 id → dev-id 错误', has(V.checkTopoFile(d), 'dev-id'));
  d = clone(); d.devices[0].key = 'X9999'; d.devices[0].model = 'X9999-EI'; ck('异常', '型号认不出 → dev-model 错误', has(V.checkTopoFile(d), 'dev-model'));
  d = clone(); d.devices[0].x = 'abc'; ck('异常', '坐标不是数字 → dev-pos 错误', has(V.checkTopoFile(d), 'dev-pos'));
  d = clone(); d.devices[0].ports[1].id = d.devices[0].ports[0].id; ck('异常', '同一台设备端口 id 重复 → port-id 错误', has(V.checkTopoFile(d), 'port-id'));
  d = clone(); d.cables[0].aDeviceId = 'nope'; ck('异常', '连线指向不存在的设备 → cable-end 错误', has(V.checkTopoFile(d), 'cable-end'));
  d = clone(); d.cables[0].bPortId = 'p-none'; ck('异常', '连线指向不存在的端口 → cable-end 错误', has(V.checkTopoFile(d), 'cable-end'));
  d = clone(); d.cables[0].bDeviceId = d.cables[0].aDeviceId; d.cables[0].bPortId = d.cables[0].aPortId; ck('异常', '连线两端同一端口 → cable-self 错误', has(V.checkTopoFile(d), 'cable-self'));
  d = clone(); const c2 = JSON.parse(JSON.stringify(d.cables[0])); c2.id = 'cable-dup2'; const bdev = d.devices.find((x) => x.id === c2.bDeviceId); const fp = bdev.ports.find((p) => !p.cableId); c2.bPortId = fp.id; d.cables.push(c2);
  ck('异常', '一个端口接了两条线 → cable-dup 错误', has(V.checkTopoFile(d), 'cable-dup'));
  ck('异常', 'JSON 解析失败 → json 错误', has(V.check('{"devices": [ }'), 'json'));
  ck('异常', '不是拓扑文件（缺 devices / topologies）→ format 错误', has(V.check('{"hello":1}'), 'format'));
  ck('异常', 'topologies 为空 → format 错误', has(V.checkTopoFile({ format: 'nex-topo', version: 2, topologies: [] }), 'format'));
  ck('异常', 'topologies 里 data 是坏 JSON 字符串 → json 错误', has(V.checkTopoFile({ format: 'nex-topo', version: 2, topologies: [{ name: 'x', data: '{坏' }] }), 'json'));
  // ----- 提醒 -----
  d = clone(); d.devices[1].hostname = d.devices[0].hostname; r = V.checkTopoFile(d);
  ck('边界', '主机名重复 → dev-host 提醒（不算错误）', r.ok && has(r, 'dev-host', 'w'));
  d = clone(); d.devices[0].x = 99999; r = V.checkTopoFile(d);
  ck('边界', '坐标离中心太远 → dev-pos 提醒', r.ok && has(r, 'dev-pos', 'w'));
  d = clone(); const pc = d.devices.flatMap((x) => x.ports).find((p) => p.cableId); pc.cableId = 'cable-ghost'; r = V.checkTopoFile(d);
  ck('边界', '端口记的 cableId 和连线对不上 → cable-ref 提醒（引擎会重算）', r.ok && has(r, 'cable-ref', 'w'));
  r = V.checkTopoFile({ devices: [], cables: [] });
  ck('边界', '没有设备 → empty 提醒', r.ok && has(r, 'empty', 'w'));
  d = clone(); d.zones = [{ x: 0, y: 0, w: -5, h: 10 }]; d.labels = [{ text: 'x' }]; r = V.checkTopoFile(d);
  ck('边界', '分区框尺寸不对 / 标注缺坐标 → zone / note 提醒', has(r, 'zone', 'w') && has(r, 'note', 'w'));
  r = V.checkTopoFile({ format: 'nex-topo', version: 9, topologies: [{ name: 'a', data: snap }] });
  ck('边界', '版本号不认得 → version 提醒，仍检查内容', r.ok && has(r, 'version', 'w'));
  // ----- 配置文本 -----
  const lines = txt.split('\n'), di = lines.findIndex((l) => /^@device /.test(l));
  let t2 = lines.slice(); t2.splice(di + 1, 0, lines[di]); ck('异常', '@device 序号重复 → txt-dev 错误', has(V.checkCfgText(t2.join('\n')), 'txt-dev'));
  t2 = lines.slice(); t2[di] = t2[di].replace(/^(@device\s+\d+\s+)\S+/, '$1ZZ9000'); ck('异常', '@device 型号认不出 → txt-dev 错误', has(V.checkCfgText(t2.join('\n')), 'txt-dev'));
  const ci = lines.findIndex((l) => /^@cable /.test(l));
  t2 = lines.slice(); t2[ci] = t2[ci].replace(/^@cable\s+\d+/, '@cable 999'); ck('异常', '@cable 指向没声明的设备序号 → txt-cable 错误', has(V.checkCfgText(t2.join('\n')), 'txt-cable'));
  t2 = lines.slice(); t2[ci] = t2[ci].replace(/^(@cable\s+\d+\s+)\S+/, '$1GigabitEthernet9/9/99'); ck('异常', '@cable 端口名在该型号上不存在 → txt-port 错误', has(V.checkCfgText(t2.join('\n')), 'txt-port'));
  t2 = lines.slice(); t2.splice(ci + 1, 0, lines[ci]); ck('异常', '@cable 同一端口用两次 → cable-dup 错误', has(V.checkCfgText(t2.join('\n')), 'cable-dup'));
  r = V.check('sysname R1\ninterface GigabitEthernet0/0/0\n ip address 1.1.1.1 24\n');
  ck('边界', '只有设备配置、没有 @topology 段 → info，不算错', r.ok && !r.warns.length && r.infos.some((x) => x.code === 'txt-none'));
  // ----- 往返检出 -----
  NE.UI.loadLab(NE.LABS[0].id); NE.UI.closeModal && NE.UI.closeModal(); NE.UI.persist();
  const bt = NE.Import.buildText; NE.Import.buildText = function () { return bt.apply(this, arguments).split('\n').filter((l, i, a) => !(/^@cable /.test(l) && a.findIndex((x) => /^@cable /.test(x)) === i)).join('\n'); };
  r = V.roundTrip(); NE.Import.buildText = bt;
  ck('异常', '往返校验能检出：导出的配置文本少了一条连线 → rt-cable 错误', has(r, 'rt-cable'));
  ck('正常', 'summary() 一句话摘要（通过 / 有错误两种）', /^拓扑校验通过：/.test(V.summary(V.roundTrip())) && /个错误/.test(V.summary(r)));
  ck('边界', '校验不改画布（设备 / 连线数量与对象不变）', (() => { const a = JSON.stringify(NE.Net.devices.map((x) => [x.id, x.x, x.y])); V.roundTrip(); V.check(txt); return a === JSON.stringify(NE.Net.devices.map((x) => [x.id, x.x, x.y])); })());
  } catch (e) { ck('异常', '测试运行未抛异常', false, String(e && e.stack || e)); }
  const ours = pageErrs.filter((e) => !/matchMedia is not a function/.test(e));
  ck('正常', '页面无新增脚本错误（基线 jsdom 自带的 matchMedia 报错除外）', !ours.length, ours.slice(0, 3));
  for (const [c, n, ok, info] of R) console.log((ok ? '✔ ' : '✘ ') + '[' + c + '] ' + n + (ok || info === undefined ? '' : '  ' + JSON.stringify(info).slice(0, 400)));
  const t = R.length, p = R.filter((x) => x[2]).length;
  console.log('分类：' + Object.keys(cats).map((k) => k + ' ' + cats[k][0] + '/' + cats[k][1]).join('，'));
  console.log(`第 3 批 拓扑导入导出校验验收：${p}/${t}，失败 ${t - p}`); process.exit(p === t ? 0 : 1);
});
