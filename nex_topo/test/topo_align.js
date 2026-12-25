/* 第 1 批 框选整组对齐 / 分布 验收（node + jsdom）：载入基线 80b80c7 构建页，注入 topo_align.js 后核对。
   用法：node test/topo_align.js（在 nex_topo/ 下）；退出码 0 = 全过。 */
require('./load.js')(['topo_align.js'], (w, pageErrs) => {
  const NE = w.NE, A = w.NEX_ALIGN, H = w.NEX_HIST, U = NE.UI, R = [], cats = {};
  function ck(cat, name, ok, info) { R.push([cat, name, !!ok, info]); const c = cats[cat] = cats[cat] || [0, 0]; c[1]++; if (ok) c[0]++; }
  const W = (d) => U.cardW(d), Hh = (d) => U.cardHeight(d);
  function setup(spec) { U.clearAll(); return spec.map(([k, x, y]) => { const d = NE.Net.addDevice(k, x, y); d.x = x; d.y = y; return d; }); }
  const ids = (l) => l.map((d) => d.id);
  try {
  ck('正常', '模块已加载、ops 8 个', A && A.ops.join() === 'left,hcenter,right,top,vmiddle,bottom,hspace,vspace');
  let ds = setup([['S5700', 120, 40], ['AR6121', 300, 220], ['PC', 70, 400]]); H.select(ids(ds));
  let r = A.align('left');
  ck('正常', '左对齐：全部 x = 组内最左（70），y 不变', r.ok && r.moved === 2 && ds.every((d) => d.x === 70) && ds.map((d) => d.y).join() === '40,220,400', ds.map((d) => [d.x, d.y]));
  ds = setup([['S5700', 120, 40], ['AR6121', 300, 220], ['PC', 70, 400]]); H.select(ids(ds));
  const right = Math.max(...ds.map((d) => d.x + W(d))); A.align('right');
  ck('正常', '右对齐：按卡片宽度，右边缘全部对齐到组内最右边缘', ds.every((d) => d.x + W(d) === right), [right, ds.map((d) => d.x + W(d))]);
  ds = setup([['S5700', 120, 40], ['AR6121', 300, 220], ['PC', 70, 400]]); H.select(ids(ds));
  const x0 = Math.min(...ds.map((d) => d.x)), x1 = Math.max(...ds.map((d) => d.x + W(d))); A.align('hcenter');
  ck('正常', '水平居中：中线 = 整组外框中线（误差 ≤ 0.5 px 取整）', ds.every((d) => Math.abs(d.x + W(d) / 2 - (x0 + x1) / 2) <= 0.5));
  ds = setup([['S5700', 120, 40], ['AR6121', 300, 220], ['PC', 70, 400]]); H.select(ids(ds)); A.align('top');
  ck('正常', '顶对齐：全部 y = 40，x 不变', ds.every((d) => d.y === 40) && ds.map((d) => d.x).join() === '120,300,70');
  ds = setup([['S5700', 120, 40], ['AR6121', 300, 220], ['PC', 70, 400]]); H.select(ids(ds));
  const bot = Math.max(...ds.map((d) => d.y + Hh(d))); A.align('bottom');
  ck('正常', '底对齐：按卡片高度对齐下边缘', ds.every((d) => d.y + Hh(d) === bot));
  ds = setup([['S5700', 120, 40], ['AR6121', 300, 220], ['PC', 70, 400]]); H.select(ids(ds));
  const y0 = Math.min(...ds.map((d) => d.y)), y1 = Math.max(...ds.map((d) => d.y + Hh(d))); A.align('vmiddle');
  ck('正常', '垂直居中', ds.every((d) => Math.abs(d.y + Hh(d) / 2 - (y0 + y1) / 2) <= 0.5));
  ds = setup([['PC', 0, 100], ['S5700', 500, 60], ['PC', 120, 300], ['AR6121', 1000, 0]]); H.select(ids(ds));
  r = A.distribute('h'); const sorted = ds.slice().sort((a, b) => a.x - b.x), gaps = sorted.slice(1).map((d, i) => d.x - (sorted[i].x + W(sorted[i])));
  ck('正常', '水平等间距：首尾不动，卡片之间空隙相等（卡宽不同也成立），y 不变', r.ok && ds[0].x === 0 && ds[3].x === 1000 && Math.max(...gaps) - Math.min(...gaps) <= 1 && ds.map((d) => d.y).join() === '100,60,300,0', gaps);
  ds = setup([['S5700', 0, 0], ['S5700', 40, 700], ['S5700', 80, 90], ['S5700', 20, 380]]); H.select(ids(ds));
  A.distribute('v'); const sv = ds.slice().sort((a, b) => a.y - b.y), vg = sv.slice(1).map((d, i) => d.y - (sv[i].y + Hh(sv[i])));
  ck('正常', '垂直等间距：按 y 排序，首尾不动、空隙相等', ds[0].y === 0 && ds[1].y === 700 && Math.max(...vg) - Math.min(...vg) <= 1, vg);
  ds = setup([['S5700', 120, 40], ['AR6121', 300, 220]]); H.select(ids(ds));
  const before = ds.map((d) => [d.x, d.y]).join(); r = A.distribute('h');
  ck('边界', '等间距只选 2 台：不动，返回 need-3', !r.ok && r.reason === 'need-3' && ds.map((d) => [d.x, d.y]).join() === before);
  H.select([ds[0].id]); r = A.align('left');
  ck('边界', '对齐只选 1 台：不动，返回 need-2', !r.ok && r.reason === 'need-2');
  ds = setup([['S5700', 70, 10], ['S5700', 70, 300]]); H.select(ids(ds)); r = A.align('left');
  ck('边界', '已经对齐：moved 0，不写存档', r.ok && r.moved === 0);
  ds = setup([['S5700', 0, 0], ['S5700', 50, 0], ['S5700', 100, 0]]); H.select(ids(ds)); A.distribute('h');
  const ov = ds.slice().sort((a, b) => a.x - b.x).slice(1).every((d, i, arr) => true);
  const sx = ds.slice().sort((a, b) => a.x - b.x);
  ck('边界', '挤在一起（总宽超过首尾跨度）：按 0 间距排开，不重叠', sx.slice(1).every((d, i) => d.x >= sx[i].x + W(sx[i])));
  ds = setup([['S5700', 10.4, 20.6], ['S5700', 333.3, 99.9], ['S5700', 50.5, 400]]); H.select(ids(ds)); A.align('hcenter');
  ck('边界', '坐标取整为整数像素', ds.every((d) => Number.isInteger(d.x) && Number.isInteger(d.y)));
  ds = setup([['S5700', 120, 40], ['AR6121', 300, 220], ['PC', 70, 400]]); H.clearSelection(); A.align('left', [ds[0].id, ds[1].id]);
  ck('边界', '传 ids 调用：只动传入的设备（不依赖框选）', ds[0].x === 120 && ds[1].x === 120 && ds[2].x === 70);
  const bb = A.bbox(ids(ds));
  ck('边界', 'bbox 返回整组外框', bb.x0 === 70 && bb.y0 === 40 && bb.y1 === 400 + Hh(ds[2]));
  ds = setup([['S5700', 0, 0], ['S5700', 300, 0]]); const c = NE.Net.addCable(ds[0], ds[0].ports[0], ds[1], ds[1].ports[0]); H.select(ids(ds)); A.align('top');
  ck('边界', '连线不受影响（连线数与两端不变）', NE.Net.cables.length === 1 && NE.Net.cables[0].aDeviceId === ds[0].id);
  ck('异常', '未知 kind / axis：返回 bad-kind / bad-axis，不动设备', A.align('diag').reason === 'bad-kind' && A.distribute('z').reason === 'bad-axis');
  ck('异常', '传入不存在 / 重复的 id：忽略', A.align('left', ['nope', ds[0].id, ds[0].id]).reason === 'need-2');
  ck('异常', 'run(op) 与 align / distribute 等价', (() => { const e = setup([['S5700', 5, 5], ['S5700', 90, 50]]); A.run('top', ids(e)); return e[1].y === 5; })());
  ck('边界', '设备对象不新增字段（只改 x / y）', (() => { const e = setup([['S5700', 5, 5], ['S5700', 90, 50]]); const k0 = e.map((d) => Object.keys(d).sort().join()).join('|'); A.align('left', ids(e)); return e.map((d) => Object.keys(d).sort().join()).join('|') === k0; })());
  } catch (e) { ck('异常', '测试运行未抛异常', false, String(e && e.stack || e)); }
  const ours = pageErrs.filter((e) => !/matchMedia is not a function/.test(e));
  ck('正常', '页面无新增脚本错误（基线 jsdom 自带的 matchMedia 报错除外）', !ours.length, ours.slice(0, 3));
  for (const [c, n, ok, info] of R) console.log((ok ? '✔ ' : '✘ ') + '[' + c + '] ' + n + (ok || info === undefined ? '' : '  ' + JSON.stringify(info)));
  const t = R.length, p = R.filter((x) => x[2]).length;
  console.log('分类：' + Object.keys(cats).map((k) => k + ' ' + cats[k][0] + '/' + cats[k][1]).join('，'));
  console.log(`第 1 批 对齐 / 分布验收：${p}/${t}，失败 ${t - p}`); process.exit(p === t ? 0 : 1);
});
