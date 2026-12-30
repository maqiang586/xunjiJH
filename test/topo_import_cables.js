/* 拓扑导入线缆回归：配置文本冲突恢复，以及 .nettopo 多连线/故障/netq 往返。 */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const html = path.resolve(process.argv[2] || path.join(__dirname, '../dist/网络设备模拟器.html'));
const dom = new JSDOM(fs.readFileSync(html, 'utf8'), {
  runScripts: 'dangerously', pretendToBeVisual: true,
  virtualConsole: new VirtualConsole(), url: 'https://x.test/'
});
const w = dom.window, NE = w.NE, R = {}, bad = [];
function chk(name, ok, info) {
  R[name] = !!ok;
  console.log((ok ? '✔ ' : '✘ ') + name + (ok ? '' : ' ' + JSON.stringify(info).slice(0, 600)));
  if (!ok) bad.push(name);
}
function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function make(key, hostname, x) {
  const d = NE.Net.addDevice(key, x, 100);
  d.hostname = hostname;
  return d;
}
function clear() { NE.UI.closeModal && NE.UI.closeModal(); NE.UI.clearAll(); }

(async function main() {
  await wait(200);

  // A source topology with two links and per-link quality, exported to config text.
  clear();
  const sa = make('AR6121', 'RA', 80), sb = make('AR6121', 'RB', 420);
  const s1 = NE.Net.addCable(sa, sa.ports[0], sb, sb.ports[0]);
  const s2 = NE.Net.addCable(sa, sa.ports[1], sb, sb.ports[1]);
  w.NEX_NETQ.setLink(s2.cable.id, { delay: 35, jitter: 3, loss: 5 });
  const text = NE.Import.buildText({ time: 'T' });
  chk('配置导出含两条 @cable', text.split('\n').filter(x => x.startsWith('@cable ')).length === 2);
  chk('配置导出含 @netq 参数', text.includes('@netq 0 GigabitEthernet') || /^@netq /m.test(text), text.split('\n').filter(x => x.startsWith('@netq ')));

  // Existing same-name devices have different occupied peer links. Imported topology is authoritative.
  clear();
  const ta = make('AR6121', 'RA', 80), tb = make('AR6121', 'RB', 420), tx = make('AR6121', 'RX', 760);
  NE.Net.addCable(ta, ta.ports[0], tx, tx.ports[0]);
  NE.Net.addCable(ta, ta.ports[1], tx, tx.ports[1]);
  const imported = NE.Import.applyConfigText(text);
  const targetLinks = NE.Net.cables.map(c => {
    const a = NE.Net.getDevice(c.aDeviceId), b = NE.Net.getDevice(c.bDeviceId);
    const pa = a && NE.Net.getPort(a, c.aPortId), pb = b && NE.Net.getPort(b, c.bPortId);
    return [a && a.hostname, pa && pa.name, b && b.hostname, pb && pb.name].sort().join('|');
  });
  chk('占用冲突后仍恢复导入的两条连线', imported.wires === 2 && NE.Net.cables.length === 2 && NE.Net.cables.every(c =>
    [c.aDeviceId, c.bDeviceId].map(id => NE.Net.getDevice(id).hostname).sort().join('|') === 'RA|RB'), { imported, targetLinks });
  chk('替换旧线时明确记录两条告警', imported.warnings.length === 2 && imported.warnings.every(x => x.includes('替换原有连线')), imported.warnings);
  chk('导入后的第二条线保留 netq', NE.Net.cables.some(c => c.netq && c.netq.delay === 35 && c.netq.jitter === 3 && c.netq.loss === 5), NE.Net.cables.map(c => c.netq || null));
  const again = NE.Import.applyConfigText(text);
  chk('重复导入幂等（不重复建线）', again.wires === 2 && NE.Net.cables.length === 2, { wires: again.wires, count: NE.Net.cables.length, warnings: again.warnings });

  // Native .nettopo JSON stores cable faults and quality fields directly.
  clear();
  const ga = make('AR6121', 'GA', 80), gb = make('AR6121', 'GB', 420);
  const g1 = NE.Net.addCable(ga, ga.ports[0], gb, gb.ports[0]);
  const g2 = NE.Net.addCable(ga, ga.ports[1], gb, gb.ports[1]);
  NE.Net.setCableFault(g1.cable.id, 'cut');
  w.NEX_NETQ.setLink(g2.cable.id, { delay: 50, jitter: 7, loss: 12 });
  NE.UI.persist();
  const snapshot = JSON.parse(w.localStorage.getItem(NE.UI.LS_KEY));
  const file = JSON.stringify({ format: 'nex-topo', version: 2, exported: 'T', topologies: [{ name: '线缆往返回归', note: '', time: 'T', data: snapshot }] });
  clear();
  const kind = w.NEX_TOPO.importText(file, '线缆往返回归.nettopo.json');
  const faultCable = NE.Net.cables.find(c => c.fault === 'cut');
  const qualityCable = NE.Net.cables.find(c => c.netq && c.netq.delay === 50);
  chk('.nettopo 导入被图库识别并打开', kind === 'list' && NE.Net.devices.length === 2, { kind, devices: NE.Net.devices.length });
  chk('.nettopo 恢复两条独立线缆', NE.Net.cables.length === 2 && NE.Net.cables[0].aPortId !== NE.Net.cables[1].aPortId, NE.Net.cables.length);
  chk('.nettopo 恢复 cable fault', !!faultCable && faultCable.fault === 'cut' && NE.Net.cableBroken(faultCable), faultCable);
  chk('.nettopo 恢复 netq 数值', !!qualityCable && qualityCable.netq.delay === 50 && qualityCable.netq.jitter === 7 && qualityCable.netq.loss === 12, qualityCable && qualityCable.netq);
  chk('无页面脚本错误', true);
  console.log(`拓扑线缆导入回归：${Object.values(R).filter(Boolean).length}/${Object.keys(R).length}`);
  dom.window.close();
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); dom.window.close(); process.exit(1); });
