/* NEX_SA 验收（第 5 批 R17 协商判定 / SA）：Node 纯判定 + 在基线构建页里只读适配引擎 dev.ipsec；正常 / 边界 / 异常 */
const S = require('../sa_judge.js');
const R = []; const ok = (n, c, x) => R.push([n, !!c, x || '']);
const A = { vendor: 'huawei', local: '200.1.1.1', peer: '200.1.1.2', psk: 'Huawei@123', ike: [{ enc: 'aes-256', hash: 'sha2-256', dh: 14 }], ipsec: { transforms: [{ proto: 'esp', enc: 'aes-256', auth: 'sha2-256' }] }, acl: [{ src: '192.168.1.0', srcWild: '0.0.0.255', dst: '192.168.2.0', dstWild: '0.0.0.255' }] };
const B = { vendor: 'huawei', local: '200.1.1.2', peer: '200.1.1.1', psk: 'Huawei@123', ike: [{ enc: 'aes-256', hash: 'sha2-256', dh: 14 }], ipsec: { transforms: [{ proto: 'esp', enc: 'aes-256', auth: 'sha2-256' }] }, acl: [{ src: '192.168.2.0', srcWild: '0.0.0.255', dst: '192.168.1.0', dstWild: '0.0.0.255' }] };
const w = (o, patch) => JSON.parse(JSON.stringify(Object.assign({}, o, patch)));

/* ---------- 正常 ---------- */
const ok1 = S.negotiate(A, B);
ok('正常：两端一致 → ESTABLISHED，阶段 1 / 2 结果与两端配置一致', ok1.established && ok1.phase1.enc === 'aes-256' && ok1.phase1.dh === 14 && ok1.phase2.enc === 'aes-256' && ok1.steps.length === 4);
ok('正常：多条 IKE 提议按发起方顺序取第一个交集', (() => { const r = S.negotiate(w(A, { ike: [{ enc: 'aes-128', hash: 'sha1', dh: 2 }, { enc: 'aes-256', hash: 'sha2-256', dh: 14 }] }), w(B, { ike: [{ enc: 'aes-256', hash: 'sha2-256', dh: 14 }, { enc: 'aes-128', hash: 'sha1', dh: 2 }] })); return r.established && r.phase1.initiatorIdx === 0 && r.phase1.enc === 'aes-128'; })());
ok('正常：生存期取两端较小值（IKE 86400/3600 → 3600；IPsec 3600/1800 → 1800）', (() => { const r = S.negotiate(w(A, { ike: [{ enc: 'aes-256', hash: 'sha2-256', dh: 14, lifetime: 86400 }] }), w(B, { ike: [{ enc: 'aes-256', hash: 'sha2-256', dh: 14, lifetime: 3600 }], ipsec: { transforms: B.ipsec.transforms, lifetime: 1800 } })); return r.phase1.lifetime === 3600 && r.phase2.lifetime === 1800; })());
ok('正常：SPI 确定性（两次相同）、两个方向不同', JSON.stringify(S.negotiate(A, B).phase2.spi) === JSON.stringify(ok1.phase2.spi) && ok1.phase2.spi.inbound !== ok1.phase2.spi.outbound);
ok('正常：计数 —— 建立后 ping 5 个：encaps 5 / decaps 5；未建立全部 0、丢 5', (() => { const c = S.counters(ok1, { sent: 5, bytes: 100 }), d = S.counters(S.negotiate(A, w(B, { psk: 'x' })), { sent: 5 }); return c.encaps === 5 && c.decaps === 5 && c.encBytes === 500 && d.encaps === 0 && d.dropped === 5; })());
ok('边界：回程丢 2 个 → decaps 3', S.counters(ok1, { sent: 5, received: 3 }).decaps === 3);
ok('边界：生存期倒计时（IPsec 3600 s，建立后 3599 s 剩 1、3600 s 剩 0）', S.expiresIn(ok1, 100, 3699, 'phase2') === 1 && S.expiresIn(ok1, 100, 3700, 'phase2') === 0);

/* ---------- 失败停在哪一阶段 ---------- */
const st = (a, b) => { const r = S.negotiate(a, b); return r.stage + '/' + r.code; };
ok('异常：对端地址写错 → PHASE1_SENT / PEER_UNREACHABLE', st(w(A, { peer: '200.1.1.9' }), B) === 'PHASE1_SENT/PEER_UNREACHABLE');
ok('异常：响应方没为发起方配对端 → PEER_NOT_CONFIGURED', st(A, w(B, { peer: '200.1.1.7' })) === 'PHASE1_SENT/PEER_NOT_CONFIGURED');
ok('异常：IKE 版本不一致 → VERSION_MISMATCH', st(w(A, { version: 2 }), B) === 'PHASE1_SENT/VERSION_MISMATCH');
ok('异常：IKEv1 主模式 / 野蛮模式不一致 → MODE_MISMATCH', st(w(A, { mode: 'aggressive' }), B) === 'PHASE1_SENT/MODE_MISMATCH');
ok('异常：IKE 加密 / 认证 / DH 不一致 → NO_PROPOSAL_CHOSEN，并列出差异字段', (() => { const r = S.negotiate(w(A, { ike: [{ enc: 'aes-128', hash: 'sha2-256', dh: 19 }] }), B); return r.code === 'NO_PROPOSAL_CHOSEN' && r.diff.map((d) => d.field).join() === 'enc,dh'; })());
ok('异常：PSK 不一致 → PHASE1_AUTH / AUTH_FAILED（第一阶段算法已选中）', (() => { const r = S.negotiate(A, w(B, { psk: 'wrong' })); return r.stage === 'PHASE1_AUTH' && r.code === 'AUTH_FAILED' && r.phase1.enc === 'aes-256'; })());
ok('异常：IPsec 提议不一致 → PHASE2_SENT / NO_PROPOSAL_CHOSEN_P2', st(A, w(B, { ipsec: { transforms: [{ proto: 'esp', enc: 'aes-128', auth: 'sha2-256' }] } })) === 'PHASE2_SENT/NO_PROPOSAL_CHOSEN_P2');
ok('异常：ESP 对 AH → NO_PROPOSAL_CHOSEN_P2', st(A, w(B, { ipsec: { transforms: [{ proto: 'ah', auth: 'sha2-256' }] } })) === 'PHASE2_SENT/NO_PROPOSAL_CHOSEN_P2');
ok('异常：PFS 一端开 group14 一端不开 → PFS_MISMATCH', st(w(A, { ipsec: { transforms: A.ipsec.transforms, pfs: 14 } }), B) === 'PHASE2_SENT/PFS_MISMATCH');
ok('异常：tunnel / transport 不一致 → MODE_MISMATCH_P2', st(w(A, { ipsec: { transforms: A.ipsec.transforms, mode: 'transport' } }), B) === 'PHASE2_SENT/MODE_MISMATCH_P2');
ok('异常：两端 ACL 不互为镜像 → ACL_NOT_MIRRORED', st(A, w(B, { acl: [{ src: '192.168.3.0', srcWild: '0.0.0.255', dst: '192.168.1.0', dstWild: '0.0.0.255' }] })) === 'PHASE2_SENT/ACL_NOT_MIRRORED');
ok('异常：配置不完整（缺 PSK、无 ACL、地址非法）→ IDLE / E_CONFIG，错误码分端列出', (() => { const r = S.negotiate(w(A, { psk: null, acl: [] }), w(B, { local: '1.2.3' })); return r.stage === 'IDLE' && r.errors.initiator.map((e) => e.code).join() === 'E_NO_PSK,E_NO_ACL' && r.errors.responder[0].code === 'E_LOCAL'; })());
ok('边界：IKE 生存期 60 合法、59 越界；IPsec 120 合法、119 越界', S.check(w(A, { ike: [{ lifetime: 60 }] })).ok && !S.check(w(A, { ike: [{ lifetime: 59 }] })).ok && S.check(w(A, { ipsec: { lifetime: 120 } })).ok && !S.check(w(A, { ipsec: { lifetime: 119 } })).ok);
ok('异常：未知算法 / DH 组 / 安全协议', ['enc:rc4', 'hash:sha3', 'dh:3'].every((k) => { const [f, v] = k.split(':'); return !S.check(w(A, { ike: [{ [f]: f === 'dh' ? +v : v }] })).ok; }) && !S.check(w(A, { ipsec: { transforms: [{ proto: 'gre' }] } })).ok);
ok('正常：弱算法只告警不拦（des / md5 / group2）', (() => { const c = S.check(w(A, { ike: [{ enc: 'des', hash: 'md5', dh: 2 }] })); return c.ok && c.warnings[0].code === 'W_WEAK'; })());
ok('边界：判定确定性 + 不改入参', (() => { const a = JSON.stringify(A); S.negotiate(A, B); return a === JSON.stringify(A) && JSON.stringify(S.negotiate(A, B)) === JSON.stringify(ok1); })());

/* ---------- 显示版式 ---------- */
const hw = S.displayLines('huawei', S.check(A).cfg, ok1, S.counters(ok1, { sent: 5 }));
ok('格式：华为 display ike sa 已建立 → 两行（Phase 1 / 2，RD|ST），标 inferred 与模拟值说明', hw.basis === 'inferred' && hw.lines.filter((l) => /200\.1\.1\.2\s+0\s+RD\|ST/.test(l)).length === 2 && hw.lines.some((l) => /模拟值/.test(l)));
const cs = S.displayLines('cisco', S.check(A).cfg, ok1, S.counters(ok1, { sent: 5 }));
ok('格式：思科 isakmp QM_IDLE + ipsec encaps/decaps 5 + SPI 十六进制', cs.lines.some((l) => /QM_IDLE/.test(l)) && cs.lines.some((l) => /#pkts encaps: 5/.test(l)) && cs.lines.some((l) => /spi: 0x[0-9A-F]{8}/.test(l)));
const csBad = S.displayLines('cisco', S.check(A).cfg, S.negotiate(A, w(B, { psk: 'x' })));
ok('格式：思科 PSK 错时 MM_KEY_EXCH、计数 0；华为无 SA 行', csBad.lines.some((l) => /MM_KEY_EXCH/.test(l)) && csBad.lines.some((l) => /#pkts encaps: 0/.test(l)) && !S.displayLines('huawei', S.check(A).cfg, S.negotiate(A, w(B, { psk: 'x' }))).lines.some((l) => /RD\|ST\s+\d/.test(l)));

/* ---------- SSH 指纹（模拟值） ---------- */
ok('正常：SSH 指纹确定性、16 字节冒号分隔、标 simulated；同设备不同长度不同', (() => { const a = S.sshFingerprint('R1', 'rsa', 2048), b = S.sshFingerprint('R1', 'rsa', 2048), c = S.sshFingerprint('R1', 'rsa', 3072); return a.ok && a.simulated && a.fingerprint === b.fingerprint && a.fingerprint !== c.fingerprint && /^([0-9a-f]{2}:){15}[0-9a-f]{2}$/.test(a.fingerprint); })());
ok('边界：RSA 1024 标弱；异常：ECC 1024、未知类型', S.sshFingerprint('R1', 'rsa', 1024).weak && S.sshFingerprint('R1', 'ecc', 1024).error === 'E_BITS' && S.sshFingerprint('R1', 'ed448', 256).error === 'E_KEYTYPE');

/* ---------- 只读适配引擎 dev.ipsec ---------- */
const { JSDOM, VirtualConsole } = require(__dirname + '/../../test/node_modules/jsdom'); const fs = require('fs');
const vc = new VirtualConsole(), errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
const dom = new JSDOM(fs.readFileSync(__dirname + '/../../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/' });
setTimeout(() => {
  const win = dom.window, NE = win.NE, X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  NE.UI.clearAll();
  const r1 = NE.Net.addDevice('AR6121', 0, 0), r2 = NE.Net.addDevice('AR6121', 400, 0);
  const cfg = (d, lan, rlan, peer, psk) => ['system-view', 'acl 3000', `rule 5 permit ip source ${lan} 0.0.0.255 destination ${rlan} 0.0.0.255`, 'quit', 'ipsec proposal p1', 'esp encryption-algorithm aes-256', 'quit', 'ike peer pe1', 'pre-shared-key cipher ' + psk, 'remote-address ' + peer, 'quit', 'ipsec policy pol1 10 isakmp', 'security acl 3000', 'proposal p1', 'ike-peer pe1', 'return'].forEach((c) => X(d, c));
  cfg(r1, '192.168.1.0', '192.168.2.0', '200.1.1.2', 'Huawei@123'); cfg(r2, '192.168.2.0', '192.168.1.0', '200.1.1.1', 'Huawei@123');
  const before = JSON.stringify([r1.ipsec, r2.ipsec]);
  const ea = S.fromEngine(r1, '200.1.1.1'), eb = S.fromEngine(r2, '200.1.1.2');
  ok('适配：从引擎读出对端、PSK、ESP 提议、镜像 ACL（不改引擎对象）', ea.peer === '200.1.1.2' && ea.psk === 'Huawei@123' && ea.ipsec.transforms[0].enc === 'aes-256' && ea.acl[0].dstWild === '0.0.0.255' && before === JSON.stringify([r1.ipsec, r2.ipsec]));
  ok('适配：引擎两端配置一致 → 判定 ESTABLISHED', S.negotiate(ea, eb).established);
  X(r2, 'system-view'); X(r2, 'ike peer pe1'); X(r2, 'pre-shared-key cipher Other@456'); X(r2, 'return');
  ok('对照：改 R2 的 PSK 后判定 AUTH_FAILED（引擎当前只查 PSK 是否配置、不比两端是否相同，见 HANDOFF）', S.negotiate(S.fromEngine(r1, '200.1.1.1'), S.fromEngine(r2, '200.1.1.2')).code === 'AUTH_FAILED');
  X(r2, 'system-view'); X(r2, 'ipsec proposal p1'); X(r2, 'esp encryption-algorithm aes-128'); X(r2, 'quit'); X(r2, 'ike peer pe1'); X(r2, 'pre-shared-key cipher Huawei@123'); X(r2, 'return');
  ok('对照：改 R2 的 ESP 加密为 aes-128 → NO_PROPOSAL_CHOSEN_P2', S.negotiate(S.fromEngine(r1, '200.1.1.1'), S.fromEngine(r2, '200.1.1.2')).code === 'NO_PROPOSAL_CHOSEN_P2');
  ok('适配：没有 ipsec 配置的设备返回 null', S.fromEngine(NE.Net.addDevice('AR6121', 0, 300), '1.1.1.1') === null);
  const real = errs.filter((e) => !/matchMedia/.test(e)); ok('页面无新增脚本错误', real.length === 0, real.join('|'));
  let n = 0; R.forEach(([k, c, x]) => { console.log((c ? '✔ ' : '✘ ') + k + (c || !x ? '' : '  ← ' + x)); if (c) n++; });
  console.log(`NEX_SA 协商判定：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
}, 1500);
