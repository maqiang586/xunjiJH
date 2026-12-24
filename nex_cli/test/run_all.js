/* A 批全部用例：node test/run_all.js（退出码 0 = 全过）
 * 单元：complete / errors / adapter；对照：engine_check（743 条命令表）、sim_check（模拟器实机，需 xunjiJH 仓库）；浏览器全局加载冒烟 */
const { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs'), vm = require('vm');
const suites = [require('./complete.test'), require('./errors.test'), require('./adapter.test')];
const res = suites.map((s) => { console.log(`\n== ${s.moduleName} ==`); return s.run(); });
function child(f, args) {
  try { const out = execFileSync(process.execPath, [path.join(__dirname, f)].concat(args || []), { encoding: 'utf8', timeout: 100000 }); return { ok: true, out }; }
  catch (e) { return { ok: false, out: (e.stdout || '') + (e.stderr || '') }; }
}
console.log('\n== 与 743 条命令表对照 =='); const ec = child('engine_check.js'); console.log(ec.out.trim().split('\n').slice(-12).join('\n'));
console.log('\n== 与模拟器实机对照 =='); const sc = child('sim_check.js'); console.log(sc.out.trim().split('\n').slice(-4).join('\n'));
console.log('\n== 浏览器全局加载冒烟 ==');
let smoke = false;
try {
  const ctx = { console }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
  ['repo_lib/cmdlib.js', 'repo_lib/cmdlib_vrp.js', 'repo_lib/cmdlib_cisco.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx));
  ['errors.js', 'cmdlib_h3c.js', 'complete.js', 'adapter_xunji.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../cli', f), 'utf8'), ctx));
  const out = vm.runInContext(`JSON.stringify([NEX_CLI.complete.expand('dis ip int b',{vendor:'huawei',view:'user-view'}).full, NEX_CLI.complete.expand('port acc vlan 5',{vendor:'h3c',view:'interface-view'}).full,
    NEX_CLI.complete.expand('sh run',{vendor:'cisco',view:'priv'}).full, NEX_CLI.errors.convert("Error: Unrecognized command found at '^' position.",'cisco'), typeof NEX_CLI.adapter.tab])`, ctx);
  console.log('  ' + out);
  smoke = out === `["display ip interface brief","port access vlan 5","show running-config","% Invalid input detected at '^' marker.","function"]`;
} catch (e) { console.log('  ' + e.message); }
console.log(smoke ? '  ok    浏览器全局方式可用' : '  FAIL  浏览器全局方式');
console.log('\n== 统计 ==');
console.log('模块 | 用例（正常/边界/异常） | 通过 | 失败');
res.forEach((r) => console.log(`${r.module} | ${r.total}(${(r.byCat['正常'] || {}).total || 0}/${(r.byCat['边界'] || {}).total || 0}/${(r.byCat['异常'] || {}).total || 0}) | ${r.pass} | ${r.fail}`));
const T = res.reduce((a, r) => a + r.total, 0), P = res.reduce((a, r) => a + r.pass, 0), F = res.reduce((a, r) => a + r.fail, 0);
console.log(`A 批合计 ${P}/${T}，失败 ${F}；命令表对照 ${ec.ok ? '达标' : '未达标'}；模拟器对照 ${sc.ok ? '一致' : '有差异'}；浏览器冒烟 ${smoke ? '通过' : '失败'}`);
process.exitCode = F || !ec.ok || !sc.ok || !smoke ? 1 : 0;
