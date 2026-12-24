/* 极简测试框架（无依赖）：case(类别, 名称, fn)；类别：正常 / 边界 / 异常 */
const assert = require('assert');
function suite(moduleName) {
  const cases = [];
  const api = {
    moduleName, cases, assert,
    normal: (name, fn) => cases.push({ cat: '正常', name, fn }),
    edge: (name, fn) => cases.push({ cat: '边界', name, fn }),
    error: (name, fn) => cases.push({ cat: '异常', name, fn }),
    run() {
      const res = { module: moduleName, total: 0, pass: 0, fail: 0, byCat: {}, failures: [] };
      for (const c of cases) {
        res.total++;
        res.byCat[c.cat] = res.byCat[c.cat] || { total: 0, pass: 0 };
        res.byCat[c.cat].total++;
        try { c.fn(); res.pass++; res.byCat[c.cat].pass++; console.log(`  ok    [${c.cat}] ${c.name}`); }
        catch (e) { res.fail++; res.failures.push({ name: c.name, msg: e.message }); console.log(`  FAIL  [${c.cat}] ${c.name}\n        ${e.message.split('\n').join('\n        ')}`); }
      }
      console.log(`${moduleName}: ${res.pass}/${res.total} 通过，${res.fail} 失败`);
      return res;
    }
  };
  return api;
}
module.exports = { suite };
