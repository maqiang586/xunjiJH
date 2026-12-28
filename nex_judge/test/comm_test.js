/* NEX_COMM 验收（第 6 批 R18 通信状态 / 报错 / 可达）：Node 纯判定 + 在基线构建页里只读跑引擎 ping 取可达性；正常 / 边界 / 异常 */
const C = require('../comm_judge.js');
const R = []; const ok = (n, c, x) => R.push([n, !!c, x || '']);
const SRV = '10.0.0.100';
const env = (patch) => Object.assign({ reach: true, servers: { [SRV]: { tftp: { enabled: true, files: { 'vrp.cc': 120000, 'cfg.zip': 900 }, writable: true }, ftp: { enabled: true, users: { admin: 'Admin@123' }, files: { 'a.txt': 10 } }, ntp: { enabled: true, stratum: 2 }, dns: { enabled: true, zone: { 'srv.lab': '10.0.0.100' } } } } }, patch || {});

/* ---------- 命令解析 ---------- */
ok('正常：华为 tftp get / put 解析，缺省目的名取源文件名', (() => { const a = C.parse('huawei', 'tftp 10.0.0.100 get vrp.cc'), b = C.parse('huawei', 'tftp 10.0.0.100 put vrpcfg.zip bak.zip'); return a.ok && a.op === 'get' && a.dst === 'vrp.cc' && b.dst === 'bak.zip'; })());
ok('正常：思科 copy tftp://… flash: / copy running-config tftp://…', (() => { const a = C.parse('cisco', 'copy tftp://10.0.0.100/ios.bin flash:'), b = C.parse('cisco', 'copy running-config tftp://10.0.0.100/r1.cfg'); return a.ok && a.op === 'get' && a.src === 'ios.bin' && b.ok && b.op === 'put' && b.fromRunning; })());
ok('正常：NTP 服务器命令（华为 ntp-service unicast-server / 思科 ntp server）', C.parse('huawei', 'ntp-service unicast-server 10.0.0.100').service === 'ntp' && C.parse('cisco', 'ntp server 10.0.0.100').ok);
ok('异常：地址非法 / 缺文件 / 操作错 / 参数多 / 文件名含 ..', ['tftp 10.0.0 get a', 'tftp 10.0.0.1 get', 'tftp 10.0.0.1 del a', 'tftp 10.0.0.1 get a b c', 'tftp 10.0.0.1 get ../etc/x'].map((l) => C.parse('huawei', l).error).join() === 'E_SERVER,E_INCOMPLETE,E_OP,E_TOO_MANY,E_FILE');
ok('异常：思科 copy 两端都是 tftp / 参数不全；空命令；非本模块命令', C.parse('cisco', 'copy tftp://1.1.1.1/a tftp://1.1.1.2/b').error === 'E_OP' && C.parse('cisco', 'copy running-config').error === 'E_INCOMPLETE' && C.parse('huawei', '').error === 'E_EMPTY' && C.parse('huawei', 'display version').error === 'E_UNKNOWN');

/* ---------- TFTP ---------- */
ok('正常：get 成功，字节数 = 服务器文件大小，华为回显含 received', (() => { const r = C.tftp('huawei', 'tftp 10.0.0.100 get vrp.cc', env()); return r.ok && r.bytes === 120000 && r.lines.some((l) => /120000 byte\(s\) received/.test(l)); })());
ok('正常：思科 running-config 备份到服务器 → [OK - n bytes]', (() => { const r = C.tftp('cisco', 'copy running-config tftp://10.0.0.100/r1.cfg', env(), { runningConfigBytes: 1532 }); return r.ok && r.lines.includes('[OK - 1532 bytes]'); })());
const order = (e, l) => { const r = C.tftp('huawei', l || 'tftp 10.0.0.100 get vrp.cc', e); return r.stage + '/' + r.code; };
ok('异常：不可达（无路由）→ REACH/NO_ROUTE；不可达（其他）→ TIMEOUT', order(env({ reach: { reachable: false, code: 'NO_ROUTE' } })) === 'REACH/NO_ROUTE' && order(env({ reach: false })) === 'REACH/TIMEOUT');
ok('异常：ACL 拒绝 udp/69 → ACL/ACL_DENY（先于服务检查）', order(env({ aclDeny: { 'tftp@10.0.0.100': true } })) === 'ACL/ACL_DENY');
ok('异常：服务器没开 TFTP → SERVICE/SERVICE_DOWN', order(env({ servers: { [SRV]: {} } })) === 'SERVICE/SERVICE_DOWN');
ok('异常：文件不存在 / 本地空间不足 / 上传源不存在 / 服务器只读', order(env(), 'tftp 10.0.0.100 get nope.cc') === 'TRANSFER/FILE_NOT_FOUND' && C.tftp('huawei', 'tftp 10.0.0.100 get vrp.cc', env(), { freeBytes: 100 }).code === 'NO_SPACE' && C.tftp('huawei', 'tftp 10.0.0.100 put x.cfg', env(), { files: {} }).code === 'LOCAL_NOT_FOUND' && C.tftp('huawei', 'tftp 10.0.0.100 put x.cfg', (() => { const e = env(); e.servers[SRV].tftp.writable = false; return e; })(), { files: { 'x.cfg': 5 } }).code === 'ACCESS_DENIED');
ok('边界：本地剩余空间恰好等于文件大小 → 成功', C.tftp('huawei', 'tftp 10.0.0.100 get cfg.zip', env(), { freeBytes: 900 }).ok);
ok('格式：三家同一错误各自风格（思科带 URL 与括号原因），全部标 inferred', (() => { const e = env({ reach: false }); const h = C.tftp('huawei', 'tftp 10.0.0.100 get vrp.cc', e), w = C.tftp('h3c', 'tftp 10.0.0.100 get vrp.cc', e), c = C.tftp('cisco', 'copy tftp://10.0.0.100/vrp.cc flash:', e); return /^Error:/.test(h.lines[0]) && /Timeout/.test(w.lines[0]) && c.lines[0] === '%Error opening tftp://10.0.0.100/vrp.cc (Timed out)' && [h, w, c].every((x) => x.basis === 'inferred'); })());
ok('格式：语法错 → 华为 Wrong parameter / 思科 Invalid input', /Wrong parameter/.test(C.tftp('huawei', 'tftp x get a', env()).lines[0]) && /Invalid input/.test(C.tftp('cisco', 'copy a', env()).lines[0]));
ok('边界：可达性可传函数（按服务器地址判）', C.tftp('huawei', 'tftp 10.0.0.100 get vrp.cc', env({ reach: (ip) => ip === SRV })).ok && !C.tftp('huawei', 'tftp 10.0.0.101 get vrp.cc', env({ reach: (ip) => ip === SRV })).ok);

/* ---------- FTP ---------- */
ok('正常：FTP 登录成功 + get 成功', (() => { const r = C.ftpSession('huawei', SRV, env(), { user: 'admin', pass: 'Admin@123', ops: [{ op: 'get', file: 'a.txt' }] }); return r.ok && r.steps.includes('230 User logged in.') && r.steps.includes('226 Transfer complete.'); })());
ok('异常：口令错 → 530 AUTH_FAILED；文件不存在 → 550 PARTIAL；服务没开 → SERVICE_DOWN', C.ftpSession('huawei', SRV, env(), { user: 'admin', pass: 'x' }).code === 'AUTH_FAILED' && C.ftpSession('huawei', SRV, env(), { user: 'admin', pass: 'Admin@123', ops: [{ op: 'get', file: 'zz' }] }).code === 'PARTIAL' && C.ftpSession('huawei', SRV, env({ servers: { [SRV]: {} } }), {}).code === 'SERVICE_DOWN');

/* ---------- SNMP ---------- */
const agent = { snmp: { enabled: true, communities: { public: 'read' }, v3users: { ops: {} }, sysName: 'R1' } };
ok('正常：v2c 团体字对 → 读到 sysName', C.snmpGet(env(), '10.0.0.1', { version: 'v2c', community: 'public' }, agent).value.sysName === 'R1');
ok('异常：团体字错 → TIMEOUT（v1/v2c 代理静默丢）；v3 用户不存在 → UNKNOWN_USER；版本错 → E_VERSION', C.snmpGet(env(), '10.0.0.1', { version: 'v2c', community: 'x' }, agent).code === 'TIMEOUT' && C.snmpGet(env(), '10.0.0.1', { version: 'v3', user: 'nobody' }, agent).code === 'UNKNOWN_USER' && C.snmpGet(env(), '10.0.0.1', { version: 'v4' }, agent).code === 'E_VERSION');
ok('异常：不可达 / ACL 拒 / 代理没开 SNMP → 都是 TIMEOUT，原因不同', ['不可达', 'ACL', '没开'].every((k, i) => { const r = C.snmpGet(i === 0 ? env({ reach: false }) : i === 1 ? env({ aclDeny: { 'snmp@10.0.0.1': true } }) : env(), '10.0.0.1', { version: 'v2c', community: 'public' }, i === 2 ? {} : agent); return r.code === 'TIMEOUT' && r.detail.indexOf(k) >= 0; }));

/* ---------- NTP ---------- */
ok('正常：服务器层级 2 → 本端同步、层级 3、参考 = 服务器；华为 / 思科版式', (() => { const h = C.ntpStatus('huawei', env(), SRV), c = C.ntpStatus('cisco', env(), SRV); return h.synced && h.stratum === 3 && h.reference === SRV && h.lines[0].indexOf('synchronized') >= 0 && c.lines[0] === 'Clock is synchronized, stratum 3, reference is 10.0.0.100' && h.basis === 'inferred'; })());
ok('异常：不可达 / 服务器未同步 / 层级 15 / 未配服务器 → 不同步、层级 16', (() => { const e2 = env(); e2.servers[SRV].ntp = { enabled: true, stratum: 15 }; const e3 = env(); e3.servers[SRV].ntp = { enabled: true, stratum: 3, synced: false }; return [C.ntpStatus('huawei', env({ reach: false }), SRV), C.ntpStatus('huawei', e2, SRV), C.ntpStatus('huawei', e3, SRV), C.ntpStatus('cisco', env(), null)].every((s) => !s.synced && s.stratum === 16) && C.ntpStatus('cisco', env(), null).code === 'NO_SERVER'; })());
ok('边界：服务器层级 14 → 本端 15（仍同步）', (() => { const e = env(); e.servers[SRV].ntp = { enabled: true, stratum: 14 }; const s = C.ntpStatus('huawei', e, SRV); return s.synced && s.stratum === 15; })());

/* ---------- DNS ---------- */
ok('正常：解析成功（大小写、末尾点不影响）', C.dnsResolve(env(), SRV, 'SRV.lab.').ip === '10.0.0.100');
ok('异常：NXDOMAIN；服务没开 → TIMEOUT；名字非法 → E_NAME', C.dnsResolve(env(), SRV, 'x.lab').code === 'NXDOMAIN' && C.dnsResolve(env({ servers: { [SRV]: {} } }), SRV, 'srv.lab').code === 'TIMEOUT' && C.dnsResolve(env(), SRV, 'a..b').code === 'E_NAME');

/* ---------- 只读取引擎可达性 ---------- */
const { JSDOM, VirtualConsole } = require(__dirname + '/../../test/node_modules/jsdom'); const fs = require('fs');
const vc = new VirtualConsole(), errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
const dom = new JSDOM(fs.readFileSync(__dirname + '/../../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  NE.UI.clearAll();
  const r1 = NE.Net.addDevice('AR6121', 0, 0), sv = NE.Net.addDevice('AR6121', 400, 0), cab = NE.Net.addCable(r1, r1.ports[0], sv, sv.ports[0]).cable;
  ['system-view', 'interface ' + r1.ports[0].name, 'ip address 10.0.0.1 24', 'return'].forEach((c) => X(r1, c));
  ['system-view', 'interface ' + sv.ports[0].name, 'ip address 10.0.0.100 24', 'return'].forEach((c) => X(sv, c));
  const e = env({ reach: C.reachFromEngine(NE, r1) });
  ok('引擎：r1 到服务器 ping 通 → tftp get 成功', C.tftp('huawei', 'tftp 10.0.0.100 get vrp.cc', e).ok);
  ok('引擎：到拓扑外地址无路由 → REACH/NO_ROUTE', (() => { const r = C.tftp('huawei', 'tftp 10.9.9.9 get vrp.cc', e); return r.stage === 'REACH' && r.code === 'NO_ROUTE'; })());
  NE.Net.setCableFault(cab.id, 'cut');
  ok('引擎：连线故障（H 的 cable.fault）后 tftp 失败、NTP 失步', !C.tftp('huawei', 'tftp 10.0.0.100 get vrp.cc', e).ok && !C.ntpStatus('huawei', e, SRV).synced);
  NE.Net.setCableFault(cab.id, null);
  ok('引擎：恢复后 NTP 重新同步（层级 3）', C.ntpStatus('huawei', e, SRV).stratum === 3);
  ok('引擎：只读 —— 判定前后连线与设备端口配置不变', (() => { const a = JSON.stringify([NE.Net.cables, r1.ports[0].ip, sv.ports[0].ip]); C.tftp('huawei', 'tftp 10.0.0.100 get vrp.cc', e); return a === JSON.stringify([NE.Net.cables, r1.ports[0].ip, sv.ports[0].ip]); })());
  const real = errs.filter((x) => !/matchMedia/.test(x)); ok('页面无新增脚本错误', real.length === 0, real.join('|'));
  let n = 0; R.forEach(([k, c, x]) => { console.log((c ? '✔ ' : '✘ ') + k + (c || !x ? '' : '  ← ' + x)); if (c) n++; });
  console.log(`NEX_COMM 通信状态报错可达：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
}, 1500);
