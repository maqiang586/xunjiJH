/* 绘线端点索引：等价性回归 + 大拓扑查找基准（纯 Node，无浏览器 DOM） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '../engine/ui/09_render.js'), 'utf8');
const marker = 'function buildWireEndpointIndex(devices)';
const start = source.indexOf(marker);
assert.notStrictEqual(start, -1, 'renderWires index helper must exist');
const open = source.indexOf('{', start);
let depth = 0, end = -1;
for (let i = open; i < source.length; i++) {
  if (source[i] === '{') depth++;
  else if (source[i] === '}' && --depth === 0) { end = i + 1; break; }
}
assert.ok(end > start, 'index helper must be complete');
const sandbox = { Map };
vm.createContext(sandbox);
vm.runInContext(source.slice(start, end) + '\nglobalThis.buildIndex = buildWireEndpointIndex;', sandbox);
const buildIndex = sandbox.buildIndex;

const first = { id: 'dup', ports: [{ id: 'same' }, { id: 'same' }, { id: 'p3' }] };
const second = { id: 'dup', ports: [{ id: 'other' }] };
const duplicateIndex = buildIndex([first, second]);
assert.strictEqual(duplicateIndex.devicesById.get('dup'), first, 'device lookup keeps first-match semantics');
assert.strictEqual(duplicateIndex.portsByDevice.get(first).get('same'), 0, 'port lookup keeps first-match semantics');
assert.strictEqual(duplicateIndex.portsByDevice.get(second).get('other'), 0, 'duplicate device IDs retain per-object port maps');
assert.strictEqual(duplicateIndex.portsByDevice.get(first).get('missing'), undefined);

const devices = Array.from({ length: 1000 }, (_, di) => ({
  id: 'd' + di,
  ports: Array.from({ length: 48 }, (_, pi) => ({ id: `d${di}p${pi}` }))
}));
const cables = Array.from({ length: 2000 }, (_, i) => ({
  aDeviceId: 'd' + (i % devices.length), aPortId: `d${i % devices.length}p${i % 48}`,
  bDeviceId: 'd' + ((i + 1) % devices.length), bPortId: `d${(i + 1) % devices.length}p${(i + 1) % 48}`
}));
const t0 = process.hrtime.bigint();
const index = buildIndex(devices);
for (const c of cables) {
  const a = index.devicesById.get(c.aDeviceId), b = index.devicesById.get(c.bDeviceId);
  const ia = index.portsByDevice.get(a).get(c.aPortId), ib = index.portsByDevice.get(b).get(c.bPortId);
  assert.strictEqual(ia, a.ports.findIndex((p) => p.id === c.aPortId));
  assert.strictEqual(ib, b.ports.findIndex((p) => p.id === c.bPortId));
}
const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(`ok indexed cable endpoints: ${devices.length} devices, ${cables.length} cables; ${ms.toFixed(2)}ms (synthetic)`);
