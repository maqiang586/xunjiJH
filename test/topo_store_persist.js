/* 拓扑图库持久化：浏览器本地回归，无外部服务或网络 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const source = fs.readFileSync(path.join(__dirname, '../topo_store.js'), 'utf8');

function makeDom(indexedDB, storageSeed) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="nexSideFn"><div></div><div></div></div></body></html>', {
    url: 'https://netsim.test/', runScripts: 'outside-only'
  });
  const w = dom.window;
  if (indexedDB) w.indexedDB = indexedDB;
  Object.keys(storageSeed || {}).forEach((key) => w.localStorage.setItem(key, storageSeed[key]));
  const UI = {
    LS_KEY: 'hw-netsim-lite-v1', current: null, tabs: [], LOGO_TAG: '',
    toasts: [], toast(message) { this.toasts.push(message); },
    persist() { return true; }, clearAll() {}, restore() { return true; }, render() {},
    fitView() {}, openModal() {}, closeModal() {}
  };
  w.NE = { UI, Net: { devices: [{ id: 'dev1' }], cables: [], labels: [], zones: [] }, TEMPLATES: {}, LABS: [] };
  w.eval(source);
  return { dom, window: w, UI, topo: w.NEX_TOPO };
}

function makeIndexedDB(failWrites) {
  const rows = new Map();
  const api = {
    open() {
      const request = {};
      setTimeout(() => { request.result = db; if (request.onsuccess) request.onsuccess({ target: request }); }, 0);
      return request;
    }
  };
  const db = {
    transaction(_storeName, mode) {
      const tx = { error: null, oncomplete: null, onabort: null };
      const ops = [];
      tx.objectStore = () => ({
        getAll() {
          const request = {};
          setTimeout(() => { request.result = Array.from(rows.values()); if (request.onsuccess) request.onsuccess({ target: request }); }, 0);
          return request;
        },
        put(value) { ops.push({ type: 'put', value }); },
        delete(id) { ops.push({ type: 'delete', id }); }
      });
      if (mode === 'readwrite') setTimeout(() => {
        if (failWrites > 0) {
          failWrites--;
          tx.error = new Error('simulated transaction abort');
          if (tx.onabort) tx.onabort({ target: tx });
          return;
        }
        ops.forEach((op) => op.type === 'put' ? rows.set(op.value.id, JSON.parse(JSON.stringify(op.value))) : rows.delete(op.id));
        if (tx.oncomplete) tx.oncomplete({ target: tx });
      }, 0);
      return tx;
    }
  };
  return { api, rows };
}

(async () => {
  // 写失败时不把已有旧快照误存为本次图库数据。
  const failed = makeDom();
  failed.window.localStorage.setItem(failed.UI.LS_KEY, '{"devices":[{"id":"stale"}]}');
  failed.UI.persist = () => false;
  assert.strictEqual(failed.topo.saveCurrent('should-not-save'), null);
  assert.strictEqual(failed.topo.list().length, 0);
  failed.dom.window.close();

  // IDB 中同 ID 的旧记录不能覆盖事务失败后写入的较新回退副本。
  const recoveryIdb = makeIndexedDB(0);
  recoveryIdb.rows.set('same-id', { id: 'same-id', name: 'Old', data: '{"devices":[]}', order: 1 });
  const newest = { id: 'same-id', name: 'Newest', data: '{"devices":[{"id":"new"}]}', order: 2 };
  const recovery = makeDom(recoveryIdb.api, { 'nex-topolib-v2': JSON.stringify([newest]) });
  await new Promise((resolve) => recovery.topo.whenReady(resolve));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.strictEqual(recoveryIdb.rows.get('same-id').name, 'Newest', 'fallback wins over stale IDB row with same ID');
  assert.strictEqual(recovery.window.localStorage.getItem('nex-topolib-v2'), null, 'fallback is removed only after recovery commit');
  recovery.dom.window.close();

  // 畸形图库缓存安全降级为空列表，原始值保留供恢复排查。
  const corrupt = makeDom(null, { 'nex-topolib-v2': '{"not":"an array"}' });
  assert.strictEqual(corrupt.topo.list().length, 0);
  assert.strictEqual(corrupt.window.localStorage.getItem('nex-topolib-v2'), '{"not":"an array"}');
  corrupt.dom.window.close();

  // 模拟器自导出字段（IPv6、PC DHCP/gateway、异步 OSPF 事件队列）可导入；非法 IPv6 前缀拒绝。
  const roundtrip = makeDom();
  roundtrip.window.NE.TEMPLATES.PC = { type: 'pc', vendor: 'PC', model: 'PC' };
  const ipv6Base = [0x2001, 0x0db8, 0x7a31, 0x5eed, 0, 0, 0];
  const syntheticIPv6 = (host) => [...ipv6Base, host].map((part) => part.toString(16)).join(':');
  const port = { id: 'p-1', name: 'Ethernet0/0/0', kind: 'RJ45', mode: 'access', ipv6: { addr: syntheticIPv6(16), prefix: 64, gw: syntheticIPv6(1) }, dhcp: false, gateway: null, ip: null, mask: null, cableId: null };
  const device = { id: 'd-1', key: 'PC', model: 'PC', type: 'pc', vendor: 'PC', hostname: 'PC1', x: 10, y: 20, ports: [port], __evq: ['OSPF neighbor event'], __ipConflictWith: 'GigabitEthernet0/0/1', __ok: true };
  const snapshot = { devices: [device], cables: [], labels: [], zones: [], seq: {}, pan: { x: 0, y: 0, s: 1 } };
  const exported = JSON.stringify({ format: 'nex-topo', version: 2, topologies: [{ name: 'Roundtrip', data: snapshot }] });
  assert.strictEqual(roundtrip.topo.importText(exported, 'roundtrip.nettopo.json', true), 'list');
  assert.strictEqual(roundtrip.topo.list()[0].name, 'Roundtrip');
  const invalid = JSON.parse(exported);
  invalid.topologies[0].data.devices[0].ports[0].ipv6.prefix = 129;
  assert.strictEqual(roundtrip.topo.importText(JSON.stringify(invalid), 'invalid.nettopo.json', true), null);
  roundtrip.dom.window.close();

  // IndexedDB abort 不删迁移源；下一次成功事务提交后才清理旧源和回退副本。
  const idb = makeIndexedDB(1);
  const env = makeDom(idb.api);
  const oldRecord = { id: 'legacy1', name: 'Legacy', data: '{"devices":[]}', order: 1 };
  env.window.localStorage.setItem('nex-topos-v1', JSON.stringify([oldRecord]));
  await new Promise((resolve) => env.topo.whenReady(resolve));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.notStrictEqual(env.window.localStorage.getItem('nex-topos-v1'), null, 'legacy source remains after abort');
  assert.strictEqual(JSON.parse(env.window.localStorage.getItem('nex-topolib-v2'))[0].id, 'legacy1', 'localStorage fallback copy survives abort');
  env.topo.rename('legacy1', 'Committed');
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.strictEqual(idb.rows.get('legacy1').name, 'Committed');
  assert.strictEqual(env.window.localStorage.getItem('nex-topos-v1'), null, 'legacy source is removed only after commit');
  assert.strictEqual(env.window.localStorage.getItem('nex-topolib-v2'), null, 'fallback source is removed only after commit');
  env.dom.window.close();
  console.log('ok topology storage: failed snapshot rejected; IDB abort retained migration source and retry committed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
