/* NEX_COMM · 拓扑内对外通信（TFTP / FTP / SNMP / NTP / DNS）状态、报错、可达 纯判定模块（小哈 2026-12-28，七批队列第 6 批 R18）· Copyright (c) 2026 MQ
 * 输入：客户端命令 + 服务器描述（拓扑内哪台扮演什么服务、文件、团体字、层级）+ 可达性（调用方给，或用 reachFromEngine 只读跑引擎 ping）。
 * 输出：命令语法校验、结果码、停在哪一步、三家风格的报错 / 回显行。不建服务器、不传文件、不改引擎（主体归 H）。
 * 不读墙钟、无随机；回显与报错原文均标 basis：'inferred'（按常见文档示例拟写，未取真机原文逐字核对）。 */
(function (root) {
  'use strict';
  function vendorOf(v) { v = String(v || '').toLowerCase(); return /h3c|comware/.test(v) ? 'h3c' : /cisco|ios/.test(v) ? 'cisco' : 'huawei'; }
  function validIp(s) { var p = String(s || '').split('.'); return p.length === 4 && p.every(function (x) { return /^\d{1,3}$/.test(x) && +x <= 255; }); }
  function validFile(f) { return typeof f === 'string' && /^[A-Za-z0-9_.\-\/:]{1,128}$/.test(f) && !/\.\.|\/\//.test(f.replace(/^[a-z]+:\/\//, '')); }

  /* ---------- 命令解析 ----------
   * parse(vendor, line) → { ok, service, op, server, src, dst, user?, community?, name?, error? }
   *   华为 / H3C：tftp <ip> get|put <src> [dst]；ftp <ip>（后续 get/put 由 ftpSession 判）；snmp 由 PC 工具发起（见 snmpGet）；ntp-service unicast-server <ip>
   *   思科：copy tftp://<ip>/<file> flash:[dst] ｜ copy running-config tftp://<ip>/<file> ｜ copy flash:<f> tftp://<ip>/<f> ｜ ntp server <ip> */
  function parse(vendor, line) {
    var v = vendorOf(vendor), t = String(line || '').trim().split(/\s+/), E = function (c, m) { return { ok: false, error: c, msg: m }; };
    if (!t[0]) return E('E_EMPTY', '空命令');
    if (v !== 'cisco' && t[0] === 'tftp') {
      if (!validIp(t[1])) return E('E_SERVER', '服务器地址非法：' + (t[1] || '(缺)'));
      if (t[2] !== 'get' && t[2] !== 'put') return E('E_OP', 'tftp 只能 get / put');
      if (!t[3]) return E('E_INCOMPLETE', '缺少源文件名');
      if (!validFile(t[3]) || (t[4] && !validFile(t[4]))) return E('E_FILE', '文件名非法');
      if (t.length > 5) return E('E_TOO_MANY', '参数过多');
      return { ok: true, service: 'tftp', op: t[2], server: t[1], src: t[3], dst: t[4] || t[3].split('/').pop() };
    }
    if (v !== 'cisco' && t[0] === 'ftp') { if (!validIp(t[1])) return E('E_SERVER', '服务器地址非法：' + (t[1] || '(缺)')); return { ok: true, service: 'ftp', op: 'connect', server: t[1] }; }
    if ((v !== 'cisco' && t[0] === 'ntp-service' && t[1] === 'unicast-server') || (v === 'cisco' && t[0] === 'ntp' && t[1] === 'server')) {
      if (!validIp(t[2])) return E('E_SERVER', 'NTP 服务器地址非法'); return { ok: true, service: 'ntp', op: 'server', server: t[2] };
    }
    if (v === 'cisco' && t[0] === 'copy') {
      if (t.length !== 3) return E('E_INCOMPLETE', 'copy 需要源与目的');
      var url = /^tftp:\/\/([^\/]+)\/(.+)$/, a = t[1].match(url), b = t[2].match(url);
      if (a && b) return E('E_OP', '源和目的不能都是 tftp');
      if (a) { if (!validIp(a[1])) return E('E_SERVER', '服务器地址非法'); if (!validFile(a[2])) return E('E_FILE', '文件名非法'); var d = t[2].replace(/^flash:/, ''); return { ok: true, service: 'tftp', op: 'get', server: a[1], src: a[2], dst: d || a[2], toRunning: t[2] === 'running-config' }; }
      if (b) { if (!validIp(b[1])) return E('E_SERVER', '服务器地址非法'); if (!validFile(b[2])) return E('E_FILE', '文件名非法'); return { ok: true, service: 'tftp', op: 'put', server: b[1], src: t[1].replace(/^flash:/, ''), dst: b[2], fromRunning: t[1] === 'running-config' }; }
      return E('E_OP', '只判 tftp 方向的 copy');
    }
    return E('E_UNKNOWN', '不是本模块判定的通信命令：' + t[0]);
  }

  /* ---------- 环境 ----------
   * env = { reach: bool | function(serverIp) → bool | { reachable, code }, servers: { ip: { tftp:{enabled, files:{name:size}, writable}, ftp:{enabled, users:{u:p}, files},
   *          snmp:{} 由设备侧给, ntp:{enabled, stratum, synced}, dns:{enabled, zone:{name: ip}} } }, aclDeny: { 'service@ip': true } }
   * 可达性的「原因码」沿用 NEX_DIAG 的故障码（NO_ROUTE / ACL_DENY / IF_DOWN / LINK_FAULT …），本模块只转述 */
  function reachOf(env, ip) {
    var r = env && env.reach; if (typeof r === 'function') r = r(ip);
    if (r === undefined || r === null) r = false;
    return typeof r === 'object' ? { reachable: !!r.reachable, code: r.code || (r.reachable ? null : 'UNREACHABLE') } : { reachable: !!r, code: r ? null : 'UNREACHABLE' };
  }
  var PORTS = { tftp: 'udp/69', ftp: 'tcp/21', snmp: 'udp/161', ntp: 'udp/123', dns: 'udp/53' };

  /** 通用判定顺序：可达 → ACL 是否放行该服务端口 → 服务器是否开了该服务 → 业务细节（文件 / 认证 / 层级） */
  function base(env, service, ip) {
    var r = reachOf(env, ip);
    if (!r.reachable) return { ok: false, stage: 'REACH', code: r.code === 'NO_ROUTE' ? 'NO_ROUTE' : 'TIMEOUT', detail: '服务器 ' + ip + ' 不可达' + (r.code ? '（' + r.code + '）' : '') };
    if (env.aclDeny && env.aclDeny[service + '@' + ip]) return { ok: false, stage: 'ACL', code: 'ACL_DENY', detail: 'ACL 拒绝 ' + PORTS[service] + ' 到 ' + ip };
    var s = env.servers && env.servers[ip] && env.servers[ip][service];
    if (!s || !s.enabled) return { ok: false, stage: 'SERVICE', code: 'SERVICE_DOWN', detail: ip + ' 没有开 ' + service.toUpperCase() + ' 服务（' + PORTS[service] + ' 无应答）' };
    return { ok: true, svc: s };
  }

  /** tftp(cmd, env, local) → { ok, code, stage, bytes?, lines, basis }；local = { files:{name:size}, freeBytes, runningConfigBytes } */
  function tftp(vendor, cmd, env, local) {
    var v = vendorOf(vendor), c = typeof cmd === 'string' ? parse(v, cmd) : cmd;
    if (!c.ok) return out(v, 'tftp', c, { ok: false, stage: 'SYNTAX', code: c.error, detail: c.msg });
    var b = base(env, 'tftp', c.server); if (!b.ok) return out(v, 'tftp', c, b);
    local = local || {}; var res;
    if (c.op === 'get') {
      var size = (b.svc.files || {})[c.src];
      if (size == null) res = { ok: false, stage: 'TRANSFER', code: 'FILE_NOT_FOUND', detail: '服务器上没有 ' + c.src };
      else if (local.freeBytes != null && size > local.freeBytes) res = { ok: false, stage: 'TRANSFER', code: 'NO_SPACE', detail: '本地空间不足（需要 ' + size + '，剩 ' + local.freeBytes + '）' };
      else res = { ok: true, stage: 'DONE', code: 'OK', bytes: size };
    } else {
      var sz = c.fromRunning ? (local.runningConfigBytes || 0) : (local.files || {})[c.src];
      if (sz == null) res = { ok: false, stage: 'TRANSFER', code: 'LOCAL_NOT_FOUND', detail: '本地没有 ' + c.src };
      else if (b.svc.writable === false) res = { ok: false, stage: 'TRANSFER', code: 'ACCESS_DENIED', detail: '服务器拒绝写入' };
      else res = { ok: true, stage: 'DONE', code: 'OK', bytes: sz };
    }
    return out(v, 'tftp', c, res);
  }
  /** ftpSession(vendor, server, env, { user, pass, ops:[{op:'get'|'put', file}] }) → 逐步结果 */
  function ftpSession(vendor, server, env, s) {
    var v = vendorOf(vendor), steps = [], b = base(env, 'ftp', server);
    if (!b.ok) return { ok: false, code: b.code, stage: b.stage, steps: steps, lines: errLines(v, 'ftp', { server: server }, b), basis: 'inferred' };
    steps.push('220 FTP service ready');
    var users = b.svc.users || {};
    if (!s || !s.user || users[s.user] == null || users[s.user] !== s.pass) return { ok: false, code: 'AUTH_FAILED', stage: 'LOGIN', steps: steps.concat(['530 Login incorrect.']), lines: ['530 Login incorrect.'], basis: 'inferred' };
    steps.push('230 User logged in.');
    var fails = 0;
    (s.ops || []).forEach(function (o) {
      if (o.op === 'get' && (b.svc.files || {})[o.file] == null) { steps.push('550 ' + o.file + ': No such file or directory.'); fails++; }
      else steps.push('226 Transfer complete.');
    });
    return { ok: fails === 0, code: fails ? 'PARTIAL' : 'OK', stage: 'DONE', steps: steps, lines: steps, basis: 'inferred' };
  }
  /** snmpGet(env, agentIp, { version:'v1'|'v2c'|'v3', community, user }, agent) → agent = { snmp:{ enabled, communities:{name:'read'|'write'}, v3users:{} , sysName } }
   *  团体字错误时 SNMP v1/v2c 代理不回应（客户端看到的是超时），这里按「超时」判，原因注明 */
  function snmpGet(env, agentIp, req, agent) {
    var r = reachOf(env, agentIp); req = req || {};
    if (!r.reachable) return { ok: false, code: 'TIMEOUT', detail: '代理 ' + agentIp + ' 不可达' };
    if (env.aclDeny && env.aclDeny['snmp@' + agentIp]) return { ok: false, code: 'TIMEOUT', detail: 'ACL 拒绝 udp/161（客户端表现为超时）' };
    var s = agent && agent.snmp;
    if (!s || !s.enabled) return { ok: false, code: 'TIMEOUT', detail: '代理没开 SNMP（udp/161 无应答）' };
    if (['v1', 'v2c', 'v3'].indexOf(req.version) < 0) return { ok: false, code: 'E_VERSION', detail: 'SNMP 版本只能是 v1 / v2c / v3' };
    if (req.version === 'v3') { if (!(s.v3users || {})[req.user]) return { ok: false, code: 'UNKNOWN_USER', detail: 'usmStatsUnknownUserNames（v3 用户不存在）' }; }
    else if (!(s.communities || {})[req.community]) return { ok: false, code: 'TIMEOUT', detail: '团体字不匹配：v1/v2c 代理静默丢弃，客户端超时' };
    return { ok: true, code: 'OK', value: { sysName: s.sysName || '' } };
  }
  /** ntpStatus(vendor, env, serverIp, now?) → { synced, stratum, reference, code, lines } —— 服务器层级 16 或自身未同步 → 本端不同步；可达且服务正常 → 层级 = 服务器 + 1 */
  function ntpStatus(vendor, env, serverIp) {
    var v = vendorOf(vendor), b = serverIp ? base(env, 'ntp', serverIp) : { ok: false, code: 'NO_SERVER', stage: 'CONFIG', detail: '未配置 NTP 服务器' }, st;
    if (!b.ok) st = { synced: false, stratum: 16, reference: null, code: b.code, detail: b.detail };
    else if (b.svc.stratum == null || b.svc.stratum >= 15 || b.svc.synced === false) st = { synced: false, stratum: 16, reference: null, code: 'SERVER_UNSYNCED', detail: '服务器自身未同步或层级过高（' + b.svc.stratum + '）' };
    else st = { synced: true, stratum: b.svc.stratum + 1, reference: serverIp, code: 'OK' };
    if (v === 'cisco') st.lines = [st.synced ? 'Clock is synchronized, stratum ' + st.stratum + ', reference is ' + st.reference : 'Clock is unsynchronized, stratum 16, no reference clock'];
    else st.lines = [' clock status: ' + (st.synced ? 'synchronized' : 'unsynchronized'), ' clock stratum: ' + st.stratum, ' reference clock ID: ' + (st.synced ? st.reference : 'none')];
    st.basis = 'inferred'; st.cmd = v === 'cisco' ? 'show ntp status' : 'display ntp-service status';
    return st;
  }
  /** dnsResolve(env, serverIp, name) → { ok, code:'OK'|'NXDOMAIN'|'TIMEOUT'|..., ip } */
  function dnsResolve(env, serverIp, name) {
    if (!/^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.?$/.test(String(name || ''))) return { ok: false, code: 'E_NAME' };
    var b = base(env, 'dns', serverIp); if (!b.ok) return { ok: false, code: b.code === 'SERVICE_DOWN' ? 'TIMEOUT' : b.code, detail: b.detail };
    var ip = (b.svc.zone || {})[String(name).replace(/\.$/, '').toLowerCase()];
    return ip ? { ok: true, code: 'OK', ip: ip } : { ok: false, code: 'NXDOMAIN' };
  }

  /* ---------- 回显 / 报错（inferred） ---------- */
  var MSG = {
    huawei: { TIMEOUT: 'Error: Failed to connect to the remote host.', NO_ROUTE: 'Error: Failed to connect to the remote host.', ACL_DENY: 'Error: Failed to connect to the remote host.', SERVICE_DOWN: 'Error: Failed to connect to the remote host.', FILE_NOT_FOUND: 'Error: File not found.', NO_SPACE: 'Error: No enough space.', LOCAL_NOT_FOUND: 'Error: The file does not exist.', ACCESS_DENIED: 'Error: Access violation.' },
    h3c: { TIMEOUT: 'Timeout was reached.', NO_ROUTE: 'Failed to connect to the remote host.', ACL_DENY: 'Timeout was reached.', SERVICE_DOWN: 'Timeout was reached.', FILE_NOT_FOUND: 'File not found.', NO_SPACE: 'No enough space.', LOCAL_NOT_FOUND: 'The file does not exist.', ACCESS_DENIED: 'Access violation.' },
    cisco: { TIMEOUT: '%Error opening tftp://{s}/{f} (Timed out)', NO_ROUTE: '%Error opening tftp://{s}/{f} (No route to host)', ACL_DENY: '%Error opening tftp://{s}/{f} (Timed out)', SERVICE_DOWN: '%Error opening tftp://{s}/{f} (Timed out)', FILE_NOT_FOUND: '%Error opening tftp://{s}/{f} (No such file or directory)', NO_SPACE: '%Error copying (Not enough space on device)', LOCAL_NOT_FOUND: '%Error opening flash:{f} (No such file or directory)', ACCESS_DENIED: '%Error opening tftp://{s}/{f} (Permission denied)' }
  };
  function errLines(v, svc, c, r) {
    var m = (MSG[v] || MSG.huawei)[r.code] || ('Error: ' + r.code);
    return [m.replace('{s}', c.server || '').replace('{f}', c.op === 'put' ? (c.dst || '') : (c.src || ''))];
  }
  function out(v, svc, c, r) {
    var L;
    if (r.stage === 'SYNTAX') L = [v === 'cisco' ? '% Invalid input detected' : 'Error: Wrong parameter found.'];
    else if (!r.ok) L = errLines(v, svc, c, r);
    else if (v === 'cisco') L = [(c.op === 'get' ? 'Accessing tftp://' + c.server + '/' + c.src + '...' : '!!'), '[OK - ' + r.bytes + ' bytes]'];
    else L = ['Info: Transfer file in binary mode.', (c.op === 'get' ? 'Downloading the file from the remote TFTP server. Please wait...' : 'Uploading the file to the remote TFTP server. Please wait...'), 'TFTP: ' + (c.op === 'get' ? 'Downloading' : 'Uploading') + ' the file successfully.', '    ' + r.bytes + ' byte(s) ' + (c.op === 'get' ? 'received' : 'sent') + '.'];
    return { ok: r.ok, code: r.code, stage: r.stage, bytes: r.bytes, detail: r.detail, cmd: c, lines: L, basis: 'inferred' };
  }

  /** 只读跑引擎 ping 判可达（src 设备对 dstIp，看是否有回复）；返回给 env.reach 用的函数 */
  function reachFromEngine(NE, srcDev) {
    return function (ip) {
      var o = ((NE.execute(srcDev, 'ping ' + ip) || {}).lines || []).join('\n');
      var okR = /Reply from|bytes from|!!!/.test(o), noRoute = /没有到达|no route|No route/i.test(o);
      return { reachable: okR, code: okR ? null : noRoute ? 'NO_ROUTE' : 'UNREACHABLE' };
    };
  }

  var M = { version: '1.0.0', PORTS: PORTS, vendorOf: vendorOf, parse: parse, tftp: tftp, ftpSession: ftpSession, snmpGet: snmpGet, ntpStatus: ntpStatus, dnsResolve: dnsResolve, reachFromEngine: reachFromEngine, MSG: MSG };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_COMM = M;
})(typeof window !== 'undefined' ? window : this);
