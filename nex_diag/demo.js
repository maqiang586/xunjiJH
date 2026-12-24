/* 独立运行样例（不依赖 UI）：node demo.js
 * 在示例拓扑上演示三个模块：正常 + 各类故障。 */
const f = require('./test/fixtures');
const T = require('./diag/troubleshoot');
const K = require('./diag/cfgcheck');
const A = require('./diag/packetanim');

function show(title, r) { console.log(`\n# ${title}\n` + (r.ok ? (r.summary || '') : `错误：${r.error.code} ${r.error.message}`)); }

console.log('======== 排错模式 ========');
show('正常：PC1 → Server', T.diagnose(f.office(), { src: 'PC1', dst: 'Server' }));
const faults = [
  ['接口 down（SW1 上联 shutdown）', (t) => { f.prt(t, 'sw1', 'GE0/0/24').shutdown = true; }],
  ['VLAN 不一致（PC2 接入口划到 VLAN 30）', (t) => { f.prt(t, 'sw1', 'GE0/0/2').vlan = 30; }],
  ['网关缺失（PC1 没配网关）', (t) => { f.prt(t, 'pc1', 'Eth0/0/1').gateway = null; }],
  ['路由缺失（SW2 没缺省路由）', (t) => { f.dev(t, 'sw2').routes = []; }],
  ['ACL 拦截（R1 入方向 deny 10.0.10.0/24）', (t) => {
    const r1 = f.dev(t, 'r1');
    r1.acl.push({ id: 3000, rules: [{ ruleId: 5, action: 'deny', src: '10.0.10.0', srcWildcard: '0.0.0.255' }] });
    r1.aclBindings.push({ portId: f.prt(t, 'r1', 'GE0/0/0').id, direction: 'inbound', aclId: 3000 });
  }]
];
for (const [name, mut] of faults) {
  const t = f.office(); mut(t);
  const r = T.diagnose(t, { src: name.includes('PC2') ? 'PC2' : 'PC1', dst: 'Server' });
  show(name, r);
  if (r.findings[0]) console.log(`  位置：${r.findings[0].at.hostname} ${r.findings[0].at.portName || ''}\n  建议：${r.findings[0].fix}`);
}
show('异常输入：null 拓扑', T.diagnose(null, {}));

console.log('\n======== 配置体检 ========');
const t = f.hardened();
f.dev(t, 'sw1').aaa.users.push({ name: 'admin', password: 'admin@123' });
f.prt(t, 'r1', 'GE0/0/0').desc = '';
f.dev(t, 'sw2').savedConfig = null;
f.prt(t, 'pc3', 'Eth0/0/1').ip = '10.0.10.10';
f.prt(t, 'sw1', 'GE0/0/3').vlan = 99;
const c = K.check(t);
console.log(`评分 ${c.score}；${JSON.stringify(c.counts)}；${JSON.stringify(c.byCategory)}`);
c.issues.forEach((i) => console.log(`  [${i.severity}] ${i.category} · ${i.hostname} ${i.target || ''}：${i.message}`));

console.log('\n======== 数据包动画 ========');
const pr = (a) => a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type + '@' + ((e.to || e.at || {}).hostname || '')).join('  ')));
var a = A.build(f.office(), { type: 'unicast', src: 'PC1', dst: '192.168.1.10' });
console.log('# 正常转发', JSON.stringify(a.summary)); pr(a);
const t2 = f.office(); f.dev(t2, 'sw2').routes = [];
a = A.build(t2, { type: 'unicast', src: 'PC1', dst: '192.168.1.10' });
console.log('# 某跳丢弃', JSON.stringify({ result: a.summary.result, dropCode: a.summary.dropCode, at: a.summary.dropAt.hostname })); pr(a);
a = A.build(f.office(), { type: 'broadcast', src: 'PC1' });
console.log('# 广播扩散', JSON.stringify({ vlan: a.vlan, reached: a.summary.reached.map((r) => r.hostname), copies: a.summary.copies })); pr(a);

console.log('\n======== 第二批：防火墙 / NAT / 体检新规则 ========');
show('防火墙放行：PCA → SrvB（trust→untrust）', T.diagnose(f.fwTopo(), { src: 'PCA', dst: 'SrvB' }));
let r = T.diagnose(f.fwTopo(), { src: 'PCA', dst: '172.16.0.10' });
show('防火墙拒绝：PCA ping Web（trust→dmz 只放 http）', r);
console.log('  fw=' + JSON.stringify(r.findings[0].fw) + '  位置：' + r.findings[0].at.hostname + ' ' + r.findings[0].at.portName);
r = T.diagnose(f.natTopo(), { src: 'PC', dst: '8.8.8.8' });
show('NAT Easy IP：PC → 8.8.8.8', r);
r.nat.concat(r.back.nat).forEach((n) => console.log(`  ${n.type} @${n.hostname}：${n.before.src}→${n.before.dst} 变为 ${n.after.src}→${n.after.dst}`));
r = T.diagnose(f.natTopo(), { src: 'Inet', dst: '202.100.1.5' });
show('NAT Server：Inet → 202.100.1.5', r);
r.nat.forEach((n) => console.log(`  ${n.type} @${n.hostname}：${n.before.dst} → ${n.after.dst}`));
const t3 = f.natTopo(); f.prt(t3, 'r1', 'GE0/0/1').nat = null;
r = T.diagnose(t3, { src: 'PC', dst: '8.8.8.8' });
show('NAT 缺失：出口没配 nat outbound', r);
console.log('  nat=' + JSON.stringify({ reason: r.findings[0].nat.reason, iface: r.findings[0].nat.iface }));
const t4 = f.hardened();
const r1 = f.dev(t4, 'r1'); r1.telnetServer = true; r1.vty.protocol = 'all';
f.dev(t4, 'sw1').stp.disabled = true; f.prt(t4, 'sw1', 'GE0/0/24').stpEdged = true;
f.dev(t4, 'sw2').dhcp = { enabled: false, pools: [{ name: 'v10', network: '10.0.10.0', mask: 24, gateway: '10.0.20.1' }] };
const c2 = K.check(t4);
console.log(`\n# 体检新规则：评分 ${c2.score}；${JSON.stringify(c2.byCategory)}`);
c2.issues.forEach((i) => console.log(`  [${i.severity}] ${i.category} · ${i.hostname} ${i.target || ''}：${i.message}`));
a = A.build(f.natTopo(), { type: 'unicast', src: 'PC', dst: '8.8.8.8' });
console.log('# 动画（NAT）', JSON.stringify(a.summary.nat)); pr(a);

console.log('\n======== 第三批：VRRP / 动态路由 / IPv6 / LACP / STP ========');
const pth = (r) => r.path.map((p) => `${p.hostname}(${p.via})`).join(' → ');
r = T.diagnose(f.vrrpTopo(), { src: 'PC', dst: 'Srv' }); show('VRRP：网关为虚拟地址 10.0.1.254', r); console.log('  路径 ' + pth(r));
const tv = f.vrrpTopo(); f.prt(tv, 'r1', 'GE0/0/0').shutdown = true;
r = T.diagnose(tv, { src: 'PC', dst: 'Srv', return: false }); show('VRRP：R1 LAN 口 down，R2 接管（只看去程）', r); console.log('  路径 ' + pth(r));
const to = f.office(); f.dev(to, 'sw2').routes = [{ dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2', proto: 'OSPF', pre: 10 }];
r = T.diagnose(to, { src: 'PC1', dst: 'Server' }); show('OSPF 路由', r); console.log('  路径 ' + pth(r));
r = T.diagnose(f.v6Topo(), { src: 'PA', dst: '2001:db8:2::10' }); show('IPv6：PA → PB', r); console.log('  路径 ' + pth(r));
const tl = f.lacpTopo(); ['GE0/0/23', 'GE0/0/24'].forEach((n) => { f.prt(tl, 'sw1', n).trunkMode = 'manual'; });
r = T.diagnose(tl, { src: 'PC1', dst: 'PC2' }); show('LACP：一端 manual 一端 lacp', r); console.log('  lacp=' + JSON.stringify(r.findings[0].lacp));
const sv = T.stpView(f.stpTopo(), { vlan: 1 }).vlans[0];
console.log(`\n# STP 三角环（VLAN 1）：根桥 ${sv.roots[0].hostname}，阻塞 ${sv.blocked.map((b) => b.hostname + ' ' + b.ports.join(',')).join('；')}，风暴 ${sv.storm}`);
sv.ports.forEach((p) => console.log(`  ${p.hostname} ${p.portName} ${p.role} ${p.state}`));
a = A.build(f.stpTopo(), { type: 'broadcast', src: 'PC1' }); console.log('# 动画（STP 广播）'); pr(a);

console.log('\n======== 第四批：三类故障 / 管理面体检 / 风暴防护示意 ========');
const tb = f.bfdTopo(); f.cableOf(tb, 'r1', 'GE0/0/1').fault = 'cut';
r = T.diagnose(tb, { src: 'PA', dst: 'PB' }); show('BFD：主链路断，撤销主路由走备份', r); r.alerts.forEach((x) => console.log('  [提醒] ' + x.code + ' ' + x.message));
f.dev(tb, 'r1').routes.pop(); r = T.diagnose(tb, { src: 'PA', dst: 'PB' }); show('BFD：没有备份路由', r);
const ta = f.lacpTopo(); f.prt(ta, 'sw1', 'GE0/0/23').shutdown = true; f.cableOf(ta, 'sw1', 'GE0/0/24').fault = 'optic-down';
r = T.diagnose(ta, { src: 'PC1', dst: 'PC2' }); show('聚合口：两个成员都 down', r);
const tr2 = f.relayTopo(); f.dev(tr2, 'r1').routes = [];
console.log('\n# DHCP 中继：服务器没有回程路由'); console.log(T.diagnoseDhcp(tr2, { src: 'PC1' }).summary);
const th = f.hardened(); th.devices.find((d) => d.id === 'r1').xcfg.g.push({ k: 'snmp', t: 'snmp-agent community write private' }); th.devices.find((d) => d.id === 'sw1').xcfg.g = [];
const k4 = K.check(th); console.log(`\n# 体检（第四批规则）：评分 ${k4.score}`); k4.issues.forEach((i) => console.log(`  [${i.severity}] ${i.category} ${i.hostname}：${i.message}`));
a = A.build(f.stpTopo(), { type: 'storm', src: 'PC1' }); console.log(`\n# 风暴防护示意：${a.summary.result}`);
a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type + (e.mark ? ':' + e.mark : '') + (e.guard ? ':' + e.guard : '') + '@' + ((e.at || e.to || {}).hostname || '-')).join('  ')));

console.log('\n======== 第五批：QoS / VRF / IPSec / 无线 / 地址池 / 接口错误 / VPN·QoS 帧 ========');
const tq5 = f.office(); f.prt(tq5, 'r1', 'GE0/0/1').qos = { outbound: { cir: 2000 } };
r = T.diagnose(tq5, { src: 'PC1', dst: '192.168.1.10', rateKbps: 5000, return: false }); show('QoS：出方向 CIR 2000，流量 5000 kbps', r);
const tv5 = f.office(); tv5.devices.find((d) => d.id === 'sw2').vlanifs[0].vrf = 'A';
r = T.diagnose(tv5, { src: 'PC1', dst: '192.168.1.10' }); show('VRF：网关绑到 VPN 实例 A', r);
const ti5 = f.ipsecTopo(); r = T.diagnose(ti5, { src: 'PA', dst: 'PB' }); show('IPSec：正常', r);
ti5.devices.find((d) => d.id === 'rb').ipsec.ikePeers[0].psk = 'wrong'; r = T.diagnose(ti5, { src: 'PA', dst: 'PB' }); show('IPSec：预共享密钥不一致', r);
const tw5 = f.wlanTopo(); tw5.devices.find((d) => d.id === 'ac').wlan.aps = []; tw5.devices.find((d) => d.id === 'sw2').dhcp.leases = Array.from({ length: 220 }, (_, i) => ({ poolName: 'ap', ip: '10.0.100.' + (i + 2) }));
tw5.devices.find((d) => d.id === 'r1').ports[0].counters = { inPackets: 10000, inErrors: 180, crc: 40 };
const k5x = K.check(tw5, { rules4: false }); console.log(`\n# 体检（第五批规则）：评分 ${k5x.score}`); k5x.issues.filter((i) => /WLAN|POOL|IF_ERR|IF_FLAP/.test(i.code)).forEach((i) => console.log(`  [${i.severity}] ${i.category} ${i.hostname}：${i.message}`));
a = A.build(f.ipsecTopo(), { type: 'unicast', src: 'PA', dst: 'PB' }); console.log('\n# 动画：VPN 封装/解封装');
a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type + (e.layer ? '(' + e.layer + ')' : '') + '@' + ((e.at || e.to || {}).hostname || '-')).join('  ')));
a = A.build(tq5, { type: 'unicast', src: 'PC1', dst: '192.168.1.10', rateKbps: 5000, dscp: 46 }); console.log('\n# 动画：QoS 队列丢弃');
a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type + (e.queue ? '[' + e.queue + (e.lossPct ? ' ' + e.lossPct + '%' : '') + ']' : '') + '@' + ((e.at || e.to || {}).hostname || '-')).join('  ')));

console.log('\n======== 第六批：BGP / MPLS / 802.1X / 端口安全 / 风暴控制 / 光模块 / MPLS·BGP 帧 ========');
const tg6 = f.bgpBreak(f.bgpTopo()); tg6.devices.find((d) => d.id === 'r2').xcfg.bgp.peers['12.0.0.1'].as = 300;
r = T.diagnose(tg6, { src: 'PA', dst: 'PB' }); show('BGP：对端 peer 里写错本端 AS', r);
const tm6 = f.mplsTopo(); r = T.diagnose(tm6, { src: 'PA', dst: 'PB' }); show('MPLS：正常（lsp-trigger all）', r); console.log('  LSP：' + r.mpls.lsps.map((l) => l.hops.join('→') + ' ' + l.ops.map((o) => o.op + '@' + o.hostname + '(' + o.label + ')').join(' ')).join('；'));
tm6.devices.find((d) => d.id === 'p').ports[1].mpls.ldp = false; r = T.diagnose(tm6, { src: 'PA', dst: 'PB', mpls: 'required' }); show('MPLS：P 接口没开 mpls ldp（mpls=required）', r);
const td6 = f.dot1xTopo(); td6.devices.find((d) => d.id === 'srv').radius.clients[0].key = 'wrong';
r = T.diagnose(td6, { src: 'PC1', dst: '192.168.1.10' }); show('802.1X：RADIUS 共享密钥不一致', r);
const tc6 = f.office(); tc6.devices.find((d) => d.id === 'sw1').ports[0].portSec = { enabled: true, maxMac: 1 }; tc6.devices.find((d) => d.id === 'sw1').ports[4].transceiver = { type: '10G-LR', rxPower: -16.5 };
const k6 = K.check(tc6, { rules4: false, rules5: false }); console.log(`\n# 体检（第六批规则）：评分 ${k6.score}`); k6.issues.filter((i) => /PORT_SEC|STORM|OPTIC/.test(i.code)).forEach((i) => console.log(`  [${i.severity}] ${i.category} ${i.hostname}：${i.message}`));
a = A.build(f.mplsTopo(), { type: 'unicast', src: 'PA', dst: 'PB' }); console.log('\n# 动画：MPLS 标签压入 / 弹出');
a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type + (e.op ? ':' + e.op + '(' + e.label + ')' : '') + '@' + ((e.at || e.to || {}).hostname || '-')).join('  ')));
a = A.build(tg6, { type: 'bgp', src: 'R1' }); console.log(`\n# 动画：BGP 状态机（${a.summary.reasonText}）`);
a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type === 'bgp-msg' ? `${e.from.hostname}→${e.to.hostname} ${e.msg}` : e.type + ':' + e.state).join('  ')));

console.log('\n======== 第七批：IS-IS / VXLAN / 堆叠 / 保存·版本·电源风扇 / VXLAN·堆叠心跳帧 ========');
const ti7 = f.isisBreak(f.isisTopo()); ti7.devices.find((d) => d.id === 'r3').isis.level = 'level-1';
r = T.diagnose(ti7, { src: 'PA', dst: 'PB' }); show('IS-IS：R3 只跑 Level-1，R2 只跑 Level-2', r);
r = T.diagnose(f.vxlanTopo(), { src: 'PA', dst: 'PB' }); show('VXLAN：正常', r); console.log('  隧道：' + r.vxlans.map((v) => `${v.vtep}→${v.peerVtep} VNI ${v.vni}`).join('；'));
const tv7 = f.vxlanTopo(); tv7.devices.find((d) => d.id === 'leaf1').vxlan.vnis[0].peers = [];
r = T.diagnose(tv7, { src: 'PA', dst: 'PB' }); show('VXLAN：LEAF1 头端复制列表缺对端', r);
const ts7 = f.stackTopo(); ts7.cables.forEach((c) => { if (c.aDeviceId === 's1' && c.bDeviceId === 's2') c.fault = true; });
r = T.diagnose(ts7, { src: 'PC1', dst: 'PC2' }); show('堆叠：两根堆叠线都断、没配 MAD', r);
const th7 = f.hardened(); Object.assign(th7.devices.find((d) => d.id === 'r1'), { unsavedSince: '2026-12-22T09:00:00+08:00', version: 'V200R010C00SPC600', hardware: { power: [{ slot: 1, state: 'normal' }, { slot: 2, state: 'abnormal' }], fans: [{ id: 1, state: 'normal' }, { id: 2, state: 'fault' }] } });
const k7 = K.check(th7, { now: '2026-12-24T14:00:00+08:00' }); console.log(`\n# 体检（第七批规则）：评分 ${k7.score}`); k7.issues.forEach((i) => console.log(`  [${i.severity}] ${i.category} ${i.hostname}：${i.message}`));
a = A.build(f.vxlanTopo(), { type: 'unicast', src: 'PA', dst: 'PB' }); console.log('\n# 动画：VXLAN 封装');
a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.type + (e.proto ? '(' + e.proto + ' VNI ' + e.vni + ')' : '') + '@' + ((e.at || e.to || {}).hostname || '-')).join('  ')));
a = A.build(ts7, { type: 'stack', src: 'S1' }); console.log('\n# 动画：堆叠心跳（分裂）');
a.frames.forEach((fr) => console.log(`  t=${fr.t}ms  ` + fr.events.map((e) => e.label || `${e.type} ${e.from ? e.from.hostname : ''}→${e.to ? e.to.hostname : ''}`).join('  |  ')));
