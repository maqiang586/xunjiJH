/* 终端日志增长上限：验证引擎使用的精确 helper，不启动整套浏览器 UI。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '../engine/ui/13_terminal.js'), 'utf8');
function extractFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notStrictEqual(start, -1, `${name} must exist`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`${name} is incomplete`);
}
assert.match(source, /const MAX_LOG_LINES = 5000;/);
assert.match(source, /const MAX_RENDER_LOG_LINES = 500;/);
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext('const MAX_LOG_LINES = 5000;\n' + extractFunction('trimLogs') + '\n' + extractFunction('logSignature') + '\nglobalThis.trimLogs = trimLogs; globalThis.logSignature = logSignature;', sandbox);
const dev = { logs: Array.from({ length: 5100 }, (_, i) => ({ t: String(i), c: '' })) };
sandbox.trimLogs(dev);
assert.strictEqual(dev.logs.length, 5000);
assert.strictEqual(dev.logs[0].t, '100');
assert.strictEqual(sandbox.logSignature({ t: 'x', c: 'cmd' }), 'cmd\u0000x');
assert.match(source, /screen\.appendChild\(row\)/, 'incremental renderer must append log rows');
console.log('ok bounded terminal logs: max 5000 retained, max 500 rendered');
