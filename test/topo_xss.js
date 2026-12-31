/* 拓扑 JSON 导入持久 XSS 回归。运行前先在仓库根目录 python3 build.py。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push(String(e.message || e)));
const html = fs.readFileSync(path.join(__dirname, '../dist/网络设备模拟器.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/',
  beforeParse(w) { w.matchMedia = () => ({ matches: false, media: '', addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }); }
});

setTimeout(() => {
  try {
    const w = dom.window, NE = w.NE, topo = w.NEX_TOPO, UI = NE.UI;
    assert(NE && topo && topo.isReady(), '应用与拓扑图库完成初始化');
    UI.clearAll();
    const source = NE.Net.addDevice('AR6121', 100, 100);
    UI.persist();
    const snapshot = JSON.parse(w.localStorage.getItem(UI.LS_KEY));
    const pack = (data, name = 'XSS-regression') => JSON.stringify({
      format: 'nex-topo', version: 2, exported: '2026-12-30',
      topologies: [{ name, note: '', time: '2026-12-30 11:00', data }]
    });
    const baseline = topo.list().length;

    assert.strictEqual(topo.importText(pack(snapshot), 'valid.nettopo.json', true), 'list', '有效拓扑可正常导入');
    const item = topo.list().find((t) => t.name === 'XSS-regression');
    assert(item, '导入条目进入图库');
    assert.strictEqual(topo.list().length, baseline + 1, '有效拓扑只增加一项');

    const modelAttack = JSON.parse(JSON.stringify(snapshot));
    modelAttack.devices[0].model = '<img src=x onerror="window.__xss=1">';
    assert.strictEqual(topo.importText(pack(modelAttack, 'model-attack'), 'attack.json', true), null, '非模板型号被拒绝');

    const portAttack = JSON.parse(JSON.stringify(snapshot));
    portAttack.devices[0].ports[0].name = 'GigabitEthernet0/0/1<img src=x onerror="window.__xss=2">';
    assert.strictEqual(topo.importText(pack(portAttack, 'port-attack'), 'attack.json', true), null, '不符合接口名语法的端口被拒绝');

    const unknownField = JSON.parse(JSON.stringify(snapshot));
    unknownField.devices[0].unexpectedHtml = '<svg onload="window.__xss=3">';
    assert.strictEqual(topo.importText(pack(unknownField, 'unknown-field'), 'attack.json', true), null, '设备未知字段被拒绝');
    assert.strictEqual(topo.list().length, baseline + 1, '被拒绝的攻击文件未进入图库');
    assert.strictEqual(w.__xss, undefined, '导入校验未执行载荷');

    assert.strictEqual(topo.load(item.id), true, '有效拓扑可打开');
    const loaded = NE.Net.devices[0];
    const harmlessMarkup = '<img src=x onerror="window.__xss=4">';
    loaded.hostname = harmlessMarkup;
    UI.view = 'panel';
    UI.render();
    assert.strictEqual(w.document.querySelector('#cards img'), null, '设备来源文本按文本渲染，不创建 HTML 元素');
    assert(UI.view === 'panel' && w.document.querySelector('#cards .nm').textContent === harmlessMarkup, '主机名仍可作为纯文本显示');

    const originalModel = loaded.model, originalPort = loaded.ports[0].name;
    loaded.model = harmlessMarkup;
    loaded.ports[0].name = harmlessMarkup;
    UI.render();
    assert.strictEqual(w.document.querySelector('#cards img'), null, '型号与端口名均不会插入 HTML');
    assert(w.document.querySelector('#cards .md').textContent.includes(harmlessMarkup), '型号原文仅显示为文本');
    assert(w.document.querySelector('#cards .port .lab').textContent === harmlessMarkup, '端口原文通过 textContent 显示');
    assert.strictEqual(w.__xss, undefined, '渲染器未执行恶意文本');

    const stored = topo.get(item.id);
    const validData = stored.data;
    const corrupt = JSON.parse(validData);
    corrupt.devices[0].model = harmlessMarkup;
    stored.data = JSON.stringify(corrupt);
    assert.strictEqual(topo.load(item.id), false, '图库数据在打开前再次校验');
    assert.strictEqual(NE.Net.devices.length, 1, '拒绝载入时保留当前画布');
    stored.data = validData;
    loaded.model = originalModel;
    loaded.ports[0].name = originalPort;

    console.log('拓扑导入 XSS 回归：17 项断言通过');
    if (errors.length) throw new Error('jsdom 页面错误: ' + errors.slice(0, 3).join(' | '));
    dom.window.close();
    process.exit(0);
  } catch (e) {
    console.error(e.stack || e);
    dom.window.close();
    process.exit(1);
  }
}, 1500);
