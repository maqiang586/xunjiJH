/* 一键回归：node test/run_all.js
 * 1) 第一批三模块用例（107，不得回退）；2) 第二批新增用例；3) 浏览器全局方式加载冒烟；4) 统计表。失败时退出码 1。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const batch1 = [require('./troubleshoot.test'), require('./cfgcheck.test'), require('./packetanim.test')];
const batch2 = [require('./fw.test'), require('./nat.test'), require('./cfgcheck2.test'), require('./acldefault.test')];
const batch3 = [require('./vrrp.test'), require('./routing.test'), require('./ipv6.test'), require('./lacp.test'), require('./stp.test')];
const batch4 = [require('./faults.test'), require('./cfgcheck4.test'), require('./storm.test')];
const batch5 = [require('./faults5.test'), require('./cfgcheck5.test'), require('./anim5.test')];
const batch6 = [require('./faults6.test'), require('./cfgcheck6.test'), require('./anim6.test')];
const batch7 = [require('./faults7.test'), require('./cfgcheck7.test'), require('./anim7.test')];
const run = (s) => { console.log(`\n== ${s.moduleName} ==`); return s.run(); };
const r1 = batch1.map(run);
const r2 = batch2.map(run);
const r3 = batch3.map(run);
const r4 = batch4.map(run);
const r5 = batch5.map(run);
const r6 = batch6.map(run);
const r7 = batch7.map(run);

console.log('\n== 浏览器全局加载冒烟 ==');
let browserOk = true;
try {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ['common', 'forward', 'troubleshoot', 'cfgcheck', 'packetanim'].forEach((n) =>
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'diag', n + '.js'), 'utf8'), ctx, { filename: n + '.js' }));
  const fx = require('./fixtures');
  ctx.__o = JSON.parse(JSON.stringify(fx.office()));
  ctx.__f = JSON.parse(JSON.stringify(fx.fwTopo()));
  ctx.__n = JSON.parse(JSON.stringify(fx.natTopo()));
  ctx.__6 = JSON.parse(JSON.stringify(fx.v6Topo()));
  ctx.__s = JSON.parse(JSON.stringify(fx.stpTopo()));
  ctx.__r = JSON.parse(JSON.stringify(fx.relayTopo()));
  ctx.__v = JSON.parse(JSON.stringify(fx.ipsecTopo()));
  ctx.__w = JSON.parse(JSON.stringify(fx.wlanTopo()));
  ctx.__g = JSON.parse(JSON.stringify(fx.bgpTopo()));
  ctx.__m = JSON.parse(JSON.stringify(fx.mplsTopo()));
  ctx.__x = JSON.parse(JSON.stringify(fx.vxlanTopo()));
  ctx.__k = JSON.parse(JSON.stringify(fx.stackTopo()));
  const out = vm.runInContext(`JSON.stringify([
    NEX_DIAG.troubleshoot.diagnose(__o,{src:'pc1',dst:'192.168.1.10'}).reachable,
    NEX_DIAG.cfgcheck.check(__o).ok,
    NEX_DIAG.packetanim.build(__o,{type:'broadcast',src:'pc1'}).summary.result,
    NEX_DIAG.troubleshoot.diagnose(__f,{src:'pca',dst:'172.16.0.10'}).findings[0].code,
    NEX_DIAG.troubleshoot.diagnose(__n,{src:'pc',dst:'8.8.8.8'}).nat[0].after.src,
    NEX_DIAG.troubleshoot.diagnose(__6,{src:'pa',dst:'2001:db8:2::10'}).reachable,
    NEX_DIAG.troubleshoot.stpView(__s,{vlan:1}).vlans[0].blocked.length,
    NEX_DIAG.troubleshoot.diagnoseDhcp(__r,{src:'pc1'}).obtained,
    NEX_DIAG.packetanim.build(__s,{type:'storm',src:'pc1'}).summary.result,
    NEX_DIAG.troubleshoot.diagnose(__v,{src:'pa',dst:'pb'}).tunnels.length,
    NEX_DIAG.cfgcheck.check(__w).issues.filter(function(i){return i.code==='WLAN_AP_OFFLINE'}).length,
    NEX_DIAG.packetanim.build(__g,{type:'bgp',src:'r1'}).summary.state,
    NEX_DIAG.troubleshoot.diagnose(__m,{src:'pa',dst:'pb'}).mpls.lsps.length,
    NEX_DIAG.troubleshoot.diagnose(__x,{src:'pa',dst:'pb'}).vxlans.length,
    NEX_DIAG.packetanim.build(__k,{type:'stack'}).summary.result])`, ctx);
  console.log('  ' + out);
  browserOk = out === '[true,true,"flooded","FW_POLICY_DENY","202.100.1.1",true,1,true,"guarded",2,0,"Established",2,2,"ok"]';
} catch (e) { browserOk = false; console.log('  FAIL ' + e.message); }
console.log(browserOk ? '  ok    浏览器全局方式可用' : '  FAIL  浏览器全局方式');

const loc = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n').filter((l) => l.trim()).length;
const c = (r, k) => (r.byCat[k] ? r.byCat[k].total : 0);
const line = (r, files) => `${r.module} | ${files} | ${r.total}(${c(r, '正常')}/${c(r, '边界')}/${c(r, '异常')}) | ${r.pass} | ${r.fail}`;
console.log('\n== 统计 ==');
console.log('套件 | 测试文件非空行 | 用例数(正常/边界/异常) | 通过 | 失败');
const files = { 'troubleshoot 排错模式': 'test/troubleshoot.test.js', 'cfgcheck 配置体检': 'test/cfgcheck.test.js', 'packetanim 数据包动画': 'test/packetanim.test.js',
  'faults7 IS-IS/VXLAN/堆叠': 'test/faults7.test.js', 'cfgcheck7 保存/版本/电源风扇': 'test/cfgcheck7.test.js', 'anim7 VXLAN/堆叠心跳帧': 'test/anim7.test.js',
  'faults6 BGP/MPLS/802.1X': 'test/faults6.test.js', 'cfgcheck6 端口安全/风暴控制/光模块': 'test/cfgcheck6.test.js', 'anim6 MPLS/BGP 帧': 'test/anim6.test.js',
  'faults5 QoS/VRF/IPSec': 'test/faults5.test.js', 'cfgcheck5 无线/地址池/接口错误': 'test/cfgcheck5.test.js', 'anim5 VPN/QoS 帧': 'test/anim5.test.js',
  'faults 三类故障': 'test/faults.test.js', 'cfgcheck4 管理面规则': 'test/cfgcheck4.test.js', 'storm 风暴防护示意': 'test/storm.test.js',
  'vrrp 虚拟网关': 'test/vrrp.test.js', 'routing 动态路由表': 'test/routing.test.js', 'ipv6': 'test/ipv6.test.js', 'lacp 聚合口': 'test/lacp.test.js', 'stp 阻塞计算': 'test/stp.test.js',
  'fw 防火墙安全策略': 'test/fw.test.js', 'nat 地址转换': 'test/nat.test.js', 'cfgcheck2 体检补规则': 'test/cfgcheck2.test.js', 'acl 缺省 deny': 'test/acldefault.test.js' };
console.log('-- 第一批（基线，不得回退）');
r1.forEach((r) => console.log(line(r, loc(files[r.module]))));
console.log('-- 第二批（新增）');
r2.forEach((r) => console.log(line(r, loc(files[r.module]))));
console.log('-- 第三批（新增）');
r3.forEach((r) => console.log(line(r, loc(files[r.module]))));
console.log('-- 第四批（新增）');
r4.forEach((r) => console.log(line(r, loc(files[r.module]))));
console.log('-- 第五批（新增）');
r5.forEach((r) => console.log(line(r, loc(files[r.module]))));
console.log('-- 第六批（新增）');
r6.forEach((r) => console.log(line(r, loc(files[r.module]))));
console.log('-- 第七批（新增）');
r7.forEach((r) => console.log(line(r, loc(files[r.module]))));
console.log('\n实现文件非空行：' + ['common', 'forward', 'troubleshoot', 'cfgcheck', 'packetanim'].map((n) => `${n}.js ${loc('diag/' + n + '.js')}`).join('，'));
const sum = (rs) => rs.reduce((a, r) => ({ t: a.t + r.total, p: a.p + r.pass, f: a.f + r.fail }), { t: 0, p: 0, f: 0 });
const a = sum(r1), b = sum(r2), c3 = sum(r3), c4 = sum(r4), c5 = sum(r5), c6 = sum(r6), c7 = sum(r7);
const all = [a, b, c3, c4, c5, c6, c7], P = all.reduce((k, x) => k + x.p, 0), Tt = all.reduce((k, x) => k + x.t, 0), Fl = all.reduce((k, x) => k + x.f, 0);
console.log(`第一批 ${a.p}/${a.t}；第二批 ${b.p}/${b.t}；第三批 ${c3.p}/${c3.t}；第四批 ${c4.p}/${c4.t}；第五批 ${c5.p}/${c5.t}；第六批 ${c6.p}/${c6.t}；第七批 ${c7.p}/${c7.t}；合计 ${P}/${Tt}，失败 ${Fl}；浏览器冒烟 ${browserOk ? '通过' : '失败'}`);
process.exitCode = Fl || !browserOk ? 1 : 0;
