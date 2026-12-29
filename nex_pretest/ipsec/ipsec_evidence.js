/* NEX_PRETEST · IPsec PSK / 提议 现状取证（小哈 2026-12-29，集成前对照测试第一批）· Copyright (c) 2026 MQ
 * 只为 PROPOSAL-ipsec.md 提供依据：在内存页面上按实验「IPsec VPN」的命令搭两端，逐个制造「两端不一致」，记录引擎现在的反应。
 * 不改引擎、不改 UI、不改任何文件（报告写到 --out）。本批不把它当通过 / 失败门槛：结果列写「与真实设备一致 / 不一致」。
 * 用法：node ipsec/ipsec_evidence.js <网络设备模拟器.html> [--out out] [--name ipsec_evidence] */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'dist/网络设备模拟器.html');
const outDir = path.resolve(opt('out', path.join(__dirname, '..', 'out')));
const name = opt('name', 'ipsec_evidence');

function load() {
  return new Promise((res) => {
    const beforeParse = (win) => { if (!win.matchMedia) win.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); };
    const dom = new JSDOM(fs.readFileSync(target, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(), url: 'http://localhost/', beforeParse });
    setTimeout(() => res(dom.window), 1500);
  });
}
const okPing = (t) => /bytes from|Reply from|!!!!/.test(t) && !/(Request time(d)? out[\s\S]*){4}/.test(t);

/** 搭一套站点到站点 IPsec；mut(side) 返回该端要替换 / 追加的命令，用来制造不一致 */
function build(w, mut) {
  const NE = w.NE; const X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  if (NE.UI.closeModal) NE.UI.closeModal(); NE.UI.clearAll();
  const r1 = NE.Net.addDevice('AR6121', 0, 0), r2 = NE.Net.addDevice('AR6121', 400, 0), pc1 = NE.Net.addDevice('PC', -200, 0), pc2 = NE.Net.addDevice('PC', 600, 0);
  r1.hostname = 'R1'; r2.hostname = 'R2'; pc1.hostname = 'PC1'; pc2.hostname = 'PC2';
  const P = (d, n) => d.ports.find((p) => p.name === n);
  NE.Net.addCable(r1, P(r1, 'GigabitEthernet0/0/0'), r2, P(r2, 'GigabitEthernet0/0/0'));
  NE.Net.addCable(r1, P(r1, 'GigabitEthernet0/0/2'), pc1, pc1.ports[0]);
  NE.Net.addCable(r2, P(r2, 'GigabitEthernet0/0/2'), pc2, pc2.ports[0]);
  Object.assign(pc1.ports[0], { ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' });
  Object.assign(pc2.ports[0], { ip: '192.168.2.10', mask: '255.255.255.0', gateway: '192.168.2.1' });
  const side = (me, lan, peerLan, pub, peerPub) => ({
    base: ['system-view', 'interface GigabitEthernet0/0/2', `ip address ${lan}.1 24`, 'quit', 'interface GigabitEthernet0/0/0', `ip address ${pub} 24`, 'quit', `ip route-static ${peerLan}.0 24 ${peerPub}`,
      'acl number 3000', `rule permit ip source ${lan}.0 0.0.0.255 destination ${peerLan}.0 0.0.0.255`, 'quit'],
    proposal: ['ipsec proposal prop1', 'esp encryption-algorithm aes-128', 'esp authentication-algorithm sha2-256', 'quit'],
    peer: ['ike peer peer1 v2', 'pre-shared-key cipher Huawei@123', `remote-address ${peerPub}`, 'quit'],
    policy: ['ipsec policy p1 10 isakmp', 'security acl 3000', 'ike-peer peer1', 'proposal prop1', 'quit', 'interface GigabitEthernet0/0/0', 'ipsec policy p1', 'quit', 'return']
  });
  const s1 = side(r1, '192.168.1', '192.168.2', '200.1.1.1', '200.1.1.2'), s2 = side(r2, '192.168.2', '192.168.1', '200.1.1.2', '200.1.1.1');
  const m1 = (mut && mut('R1', s1)) || s1, m2 = (mut && mut('R2', s2)) || s2;
  const run = (d, s) => [].concat(s.base, s.proposal, s.peer, s.policy).forEach((c) => X(d, c));
  run(r1, m1); run(r2, m2);
  return { NE, X, r1, r2, pc1 };
}
const rep = (s, part, from, to) => Object.assign({}, s, { [part]: s[part].map((c) => (c === from ? to : c)) });

const CASES = [
  { id: 'IPS-00', title: '两端一致（基准）', mut: null, real: '隧道建立，PC1 ping PC2 通' },
  { id: 'IPS-01', title: '两端预共享密钥不同', mut: (n, s) => n === 'R2' ? rep(s, 'peer', 'pre-shared-key cipher Huawei@123', 'pre-shared-key cipher Wrong@456') : null, real: 'IKE 第一阶段认证失败，隧道建不起来，感兴趣流不通（实验 tips 原文：「两端 pre-shared-key 必须完全一致，否则 IKE 第一阶段就失败」）' },
  { id: 'IPS-02', title: '两端 ESP 加密算法不同（aes-128 / aes-256）', mut: (n, s) => n === 'R2' ? rep(s, 'proposal', 'esp encryption-algorithm aes-128', 'esp encryption-algorithm aes-256') : null, real: 'IPsec SA（第二阶段）提议不匹配，协商失败，不通' },
  { id: 'IPS-03', title: '两端 ESP 认证算法不同（sha2-256 / md5）', mut: (n, s) => n === 'R2' ? rep(s, 'proposal', 'esp authentication-algorithm sha2-256', 'esp authentication-algorithm md5') : null, real: '第二阶段提议不匹配，协商失败，不通' },
  { id: 'IPS-04', title: '两端 IKE 版本不同（v2 / v1）', mut: (n, s) => n === 'R2' ? rep(s, 'peer', 'ike peer peer1 v2', 'ike peer peer1 v1') : null, real: 'IKE 版本不一致，协商失败，不通' },
  { id: 'IPS-05', title: 'R2 的 remote-address 写错（不指向 R1 公网口）', mut: (n, s) => n === 'R2' ? rep(s, 'peer', 'remote-address 200.1.1.1', 'remote-address 200.1.1.9') : null, real: 'R2 认不出 R1 的协商请求（对端地址不符），隧道建不起来，不通' },
  { id: 'IPS-06', title: 'R2 没有配预共享密钥', mut: (n, s) => n === 'R2' ? Object.assign({}, s, { peer: s.peer.filter((c) => !/^pre-shared-key/.test(c)) }) : null, real: 'IKE 认证失败，不通' }
];

(async () => {
  const rows = [];
  for (const c of CASES) {
    const w = await load(); const T = build(w, c.mut);
    const out = T.X(T.pc1, 'ping 192.168.2.10'); const ok = okPing(out);
    const why = (out.split('\n').find((l) => /失败原因|IPsec|IKE/.test(l)) || '').trim();
    const sa = T.X(T.r1, 'display ipsec sa');
    const sameAsReal = c.id === 'IPS-00' ? ok : !ok;
    let dg = null; try { const D = w.NEX_DIAG; const r = D.troubleshoot.diagnose({ devices: T.NE.Net.devices, cables: T.NE.Net.cables }, { src: 'PC1', dst: 'PC2' }, { aclDefault: 'deny' }); dg = r.reachable ? '可达' : '不可达（' + ((JSON.stringify(r.findings || []).match(/PSK_MISMATCH|PROPOSAL_MISMATCH|PROPOSAL_MISSING|VERSION_MISMATCH|REMOTE_MISMATCH|NO_REVERSE_POLICY|NO_PSK|UNDERLAY_DOWN/) || JSON.stringify(r.findings || []).match(/[A-Z_]{6,}/) || ['?'])[0]) + '）'; } catch (e) { dg = '无 NEX_DIAG / 异常'; }
    rows.push({ id: c.id, title: c.title, real: c.real, diag: dg, actual: (ok ? 'PC1 ping PC2 通' : 'PC1 ping PC2 不通') + (why ? '；' + why : '') + (/ESP|spi|SPI/.test(sa) ? '；R1 display ipsec sa 有 SA' : '；R1 无 SA'), consistent: sameAsReal });
    w.close();
  }
  const md = ['# IPsec PSK / 提议 现状取证', '', `- 运行时间：${new Date().toISOString()}`, `- 被测页面：${target}`, '- 基线：82c68a8 engine/core/06_ipsec.js ipsecEgress()（约 84–107 行）', '- 说明：本表是提议依据，不是通过 / 失败门槛；「与真实设备一致」列记录现状。', '',
    '| 编号 | 不一致项 | 真实设备上的表现（推断 / 依据） | 本引擎实际 | 诊断包 NEX_DIAG 判定 | 引擎与真实设备一致 |', '|---|---|---|---|---|---|']
    .concat(rows.map((r) => `| ${r.id} | ${r.title} | ${r.real} | ${r.actual} | ${r.diag} | ${r.consistent ? '一致' : '不一致'} |`)).join('\n') + '\n';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + '.md'), md);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify({ target, rows }, null, 1));
  const bad = rows.filter((r) => !r.consistent);
  console.log(`IPsec 取证：${rows.length} 种情形，与真实设备一致 ${rows.length - bad.length}，不一致 ${bad.length}（${bad.map((r) => r.id).join('、') || '无'}）；报告 ${path.join(outDir, name)}.md`);
  process.exit(0);
})().catch((e) => { console.error('运行失败：', e && e.stack || e); process.exit(2); });
