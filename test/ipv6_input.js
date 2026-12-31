/* 输入校验：直接覆盖 engine/core IPv6 解析器中的 IPv4-mapped 后缀 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const context = { BigInt, Number, String, Array, Math, Set };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../engine/core/10_ipv6.js'), 'utf8'), context);

const octets = ['203', '0', '113', '4'];
const suffix = octets.join('.');
const mapped = (value) => vm.runInContext(`ipv6ToBigInt(${JSON.stringify(':' + ':' + 'ffff' + ':' + value)})`, context);
const valid = mapped(suffix);
assert.notStrictEqual(valid, null);
assert.strictEqual(mapped(suffix), valid);
const [a, b, c, d] = octets;
const invalidSuffixes = [`${a}x.${b}.${c}.${d}`, `${a}.${b}x.${c}.${d}`, `+${suffix}`, `${a}..${c}.${d}`, `256.${b}.${c}.${d}`];
for (const value of invalidSuffixes) {
  assert.strictEqual(mapped(value), null, value);
}
assert.notStrictEqual(mapped(['001', b, c, d].join('.')), null);
console.log('ok IPv4-mapped IPv6 strict decimal octets');
