/* 一键回归：node test/run_all.js
 * 1) 三个模块的用例；2) 浏览器全局方式加载（无 require）冒烟；3) 打印统计表。失败时退出码 1。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const suites = [require('./troubleshoot.test'), require('./cfgcheck.test'), require('./packetanim.test')];
const results = suites.map((s) => { console.log(`\n== ${s.moduleName} ==`); return s.run(); });

// 浏览器方式：按 <script> 顺序加载到没有 require/module 的沙箱，验证 UMD 全局导出可用、与 UI 无关
console.log('\n== 浏览器全局加载冒烟 ==');
let browserOk = true;
try {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ['common', 'forward', 'troubleshoot', 'cfgcheck', 'packetanim'].forEach((n) =>
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'diag', n + '.js'), 'utf8'), ctx, { filename: n + '.js' }));
  const topo = require('./fixtures').office();
  ctx.__topo = JSON.parse(JSON.stringify(topo));
  const out = vm.runInContext(`JSON.stringify([
    NEX_DIAG.troubleshoot.diagnose(__topo,{src:'pc1',dst:'192.168.1.10'}).reachable,
    NEX_DIAG.cfgcheck.check(__topo).ok,
    NEX_DIAG.packetanim.build(__topo,{type:'broadcast',src:'pc1'}).summary.result])`, ctx);
  console.log('  ' + out);
  browserOk = out === '[true,true,"flooded"]';
} catch (e) { browserOk = false; console.log('  FAIL ' + e.message); }
console.log(browserOk ? '  ok    浏览器全局方式可用' : '  FAIL  浏览器全局方式');

// 统计表
const loc = (f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).length;
const root = path.join(__dirname, '..');
const map = {
  'troubleshoot 排错模式': ['diag/troubleshoot.js', 'test/troubleshoot.test.js'],
  'cfgcheck 配置体检': ['diag/cfgcheck.js', 'test/cfgcheck.test.js'],
  'packetanim 数据包动画': ['diag/packetanim.js', 'test/packetanim.test.js']
};
console.log('\n== 统计（代码行数 = 非空行） ==');
console.log('模块 | 文件数 | 实现行数 | 测试行数 | 用例数(正常/边界/异常) | 通过 | 失败');
results.forEach((r) => {
  const [impl, test] = map[r.module];
  const c = (k) => (r.byCat[k] ? r.byCat[k].total : 0);
  console.log(`${r.module} | 2 | ${loc(path.join(root, impl))} | ${loc(path.join(root, test))} | ${r.total}(${c('正常')}/${c('边界')}/${c('异常')}) | ${r.pass} | ${r.fail}`);
});
const shared = ['diag/common.js', 'diag/forward.js', 'test/fixtures.js', 'test/harness.js', 'test/run_all.js', 'demo.js'];
console.log(`共用 | ${shared.length} | ${shared.map((f) => loc(path.join(root, f))).reduce((a, b) => a + b, 0)} | - | - | - | -`);
const tot = results.reduce((a, r) => ({ t: a.t + r.total, p: a.p + r.pass, f: a.f + r.fail }), { t: 0, p: 0, f: 0 });
console.log(`合计用例 ${tot.t}，通过 ${tot.p}，失败 ${tot.f}；浏览器冒烟 ${browserOk ? '通过' : '失败'}`);
process.exitCode = tot.f || !browserOk ? 1 : 0;
