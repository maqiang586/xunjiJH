/* A 批演示：node demo.js */
require('./test/repo_lib/cmdlib.js'); require('./test/repo_lib/cmdlib_vrp.js'); require('./test/repo_lib/cmdlib_cisco.js');
const ER = require('./cli/errors.js'); require('./cli/cmdlib_h3c.js');
const C = require('./cli/complete.js'); const A = require('./cli/adapter_xunji.js');
A.loadGapTable(require('./test/repo_lib/cmd_gap.json'));
const show = (title, ctx, lines) => { console.log('\n# ' + title); lines.forEach((l) => { const r = C.expand(l, ctx); console.log(`  ${l.padEnd(28)} → ${r.ok ? r.full : C.errorLines(r, ctx, { line: l }).join(' | ')}`); }); };
show('华为（用户视图 / 系统视图）', { vendor: 'huawei', view: 'user' }, ['dis ip int b', 'dis cur', 'dis ip intt', 'd']);
show('华为（系统视图）', { vendor: 'huawei', view: 'system' }, ['int g0/0/1', 'vl 10', 'vlan 4095', 'ip route-s 0.0.0.0 0 10.0.0.2']);
show('H3C（接口视图）', { vendor: 'h3c', view: 'interface' }, ['port link-type acc', 'port acc vlan 10', 'port trunk per vlan all', 'port xx']);
show('思科（特权 / 接口）', { vendor: 'cisco', view: 'priv' }, ['sh ip int br', 'conf t', 'sh ip', 's']);
show('思科（接口）', { vendor: 'cisco', view: 'if' }, ['sw mo acc', 'no shut', 'do sh run']);
console.log('\n# Tab：dis cu → ' + JSON.stringify(C.complete('dis cu', { vendor: 'huawei', view: 'user' }).line) + '；port link-type <Tab> → ' + C.complete('port link-type ', { vendor: 'huawei', view: 'interface' }).candidates.map((x) => x.word).join(' / '));
console.log('\n# ? ：vlan ? →'); console.log(A.help({ vendor: 'Huawei', ports: [], vlanifs: [], cli: { view: 'system-view' } }, 'vlan ').join('\n'));
console.log('\n# 三家报错对照（节选）'); console.log(ER.table('markdown').split('\n').slice(0, 8).join('\n'));
console.log('\n# 报错互转：' + ER.convert('% 10.1.1.0 overlaps with GigabitEthernet0/1', 'huawei') + ' ／ ' + ER.convert("Error: Wrong parameter found at '^' position.", 'h3c'));
