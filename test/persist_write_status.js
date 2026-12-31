/* 引擎 localStorage 持久化状态回归 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '../engine/ui/17_persist.js'), 'utf8');
function run(storage) {
  const context = {
    E: { Net: { devices: [{ id: 'd' }], cables: [], labels: [], zones: [] } },
    UI: { panX: 0, panY: 0, scale: 1 }, nameSeq: {}, localStorage: storage
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return context;
}
const failing = run({ setItem() { throw new Error('quota'); }, getItem() { return null; } });
assert.strictEqual(vm.runInContext('persist()', failing), false);
let saved = null;
const ok = run({ setItem(key, value) { saved = { key, value }; }, getItem() { return saved && saved.value; } });
assert.strictEqual(vm.runInContext('persist()', ok), true);
assert.strictEqual(saved.key, 'hw-netsim-lite-v1');
assert.strictEqual(JSON.parse(saved.value).devices.length, 1);
console.log('ok canvas persistence returns success/failure accurately');
