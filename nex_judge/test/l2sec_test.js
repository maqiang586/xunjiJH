/* NEX_L2SEC 验收（第 3 批 R21 二层安全判定）：纯 Node；正常 / 边界 / 异常 */
const L = require('../l2sec_judge.js');
const R = []; const ok = (n, c, x) => R.push([n, !!c, x || '']);
const M1 = '0001-0001-0001', M2 = '0001-0001-0002', M3 = '0001-0001-0003';

/* ---------- 配置校验 ---------- */
const hw = L.checkConfig({ vendor: 'huawei', portSecurity: { enable: true } });
ok('正常：华为缺省 max=1、违规动作 restrict；思科缺省 max=1、shutdown；H3C 缺省 blockmac、不限数', hw.cfg.portSecurity.max === 1 && hw.cfg.portSecurity.violation === 'restrict' && L.checkConfig({ vendor: 'cisco', portSecurity: { enable: true } }).cfg.portSecurity.violation === 'shutdown' && L.checkConfig({ vendor: 'h3c', portSecurity: { enable: true } }).cfg.portSecurity.max === Infinity && L.checkConfig({ vendor: 'h3c', portSecurity: { enable: true } }).cfg.portSecurity.violation === 'blockmac');
ok('边界：华为 max 1 与 4096 合法，0 与 4097 越界', L.checkConfig({ portSecurity: { max: 1 } }).ok && L.checkConfig({ portSecurity: { max: 4096 } }).ok && L.checkConfig({ portSecurity: { max: 0 } }).errors[0].code === 'E_MAX' && L.checkConfig({ portSecurity: { max: 4097 } }).errors[0].code === 'E_MAX');
ok('异常：厂商不支持的违规动作（华为 blockmac、H3C restrict）', L.checkConfig({ vendor: 'huawei', portSecurity: { violation: 'blockmac' } }).errors[0].code === 'E_VIOLATION' && L.checkConfig({ vendor: 'h3c', portSecurity: { violation: 'restrict' } }).errors[0].code === 'E_VIOLATION');
ok('异常：静态 MAC 格式错、组播 MAC、静态数超过 max', L.checkConfig({ portSecurity: { staticMacs: ['zz'] } }).errors[0].code === 'E_MAC' && L.checkConfig({ portSecurity: { staticMacs: ['0100-5e00-0001'] } }).errors[0].code === 'E_MAC' && L.checkConfig({ portSecurity: { max: 1, staticMacs: [M1, M2] } }).errors[0].code === 'E_STATIC_OVER');
ok('正常：三种 MAC 写法都认（xxxx-xxxx-xxxx / xx:xx:… / xxxx.xxxx.xxxx）', L.normMac('00:01:00:01:00:01') === M1 && L.normMac('0001.0001.0001') === M1 && L.checkConfig({ portSecurity: { max: 3, staticMacs: [M1, '00:01:00:01:00:02', '0001.0001.0003'] } }).ok);
ok('异常：DHCP Snooping VLAN 越界；IPSG 模式错', L.checkConfig({ dhcpSnooping: { vlans: [4095] } }).errors[0].code === 'E_VLAN' && L.checkConfig({ ipsg: { mode: 'mac' } }).errors[0].code === 'E_IPSG_MODE');
ok('边界：开 DAI 不开 Snooping → 只告警不报错', (() => { const r = L.checkConfig({ dai: { enable: true } }); return r.ok && r.warnings[0].code === 'W_NO_BINDING_SRC'; })());

/* ---------- 端口安全 ---------- */
function run(cfg, macs) { let st = {}; return macs.map((m, i) => { const r = L.portSecurity(cfg, st, { srcMac: m, vlan: 10 }, i); st = r.newState || st; return r; }); }
{
  const r = run({ vendor: 'huawei', portSecurity: { enable: true, max: 2 } }, [M1, M2, M1, M3, M3]);
  ok('正常：华为 max=2：前两个学习转发、已学的再来转发、第三个 restrict（丢+告警，计数 1、2）', r[0].learn && r[1].learn && r[2].action === 'forward' && !r[2].learn && r[3].action === 'drop-log' && r[3].counters.violations === 1 && r[4].counters.violations === 2);
  const p = run({ vendor: 'huawei', portSecurity: { enable: true, violation: 'protect' } }, [M1, M2]);
  ok('正常：protect：超限静默丢弃，无告警', p[1].action === 'drop' && !p[1].log);
  const s = run({ vendor: 'cisco', portSecurity: { enable: true } }, [M1, M2, M1]);
  ok('正常：思科缺省 shutdown：第二个 MAC → err-disable，之后连原合法 MAC 也丢（端口已关）', s[1].action === 'err-disable' && s[1].errDisable === 'until-recover' && s[2].action === 'drop-port-down');
  const h = run({ vendor: 'h3c', portSecurity: { enable: true, max: 1, violation: 'disableport-temporarily' } }, [M1, M2]);
  ok('正常：H3C disableport-temporarily → err-disable（临时）', h[1].action === 'err-disable' && h[1].errDisable === 'temporary');
  const hb = run({ vendor: 'h3c', portSecurity: { enable: true, max: 1 } }, [M1, M2]);
  ok('正常：H3C 缺省 blockmac → 丢弃', hb[1].action === 'drop');
  const st = run({ vendor: 'huawei', portSecurity: { enable: true, max: 1, staticMacs: [M2] } }, [M1, M2]);
  ok('边界：静态安全 MAC 占满 max=1 时，动态 MAC 违规、静态 MAC 转发', st[0].action === 'drop-log' && st[1].action === 'forward');
  ok('正常：未开端口安全一律转发、不学习', run({ portSecurity: { enable: false } }, [M1, M2, M3]).every((x) => x.action === 'forward' && !x.learn));
  ok('正常：粘滞 MAC 学习时带 sticky 标记', run({ portSecurity: { enable: true, sticky: true } }, [M1])[0].newState.macs[0].sticky === true);
  ok('边界：同 MAC 换 VLAN 算新地址（max=1 时违规）', (() => { let s0 = {}; const c = { portSecurity: { enable: true } }; s0 = L.portSecurity(c, s0, { srcMac: M1, vlan: 10 }, 0).newState; return L.portSecurity(c, s0, { srcMac: M1, vlan: 20 }, 1).action === 'drop-log'; })());
  ok('异常：源 MAC 非法 → error；配置非法 → error 带错误码', L.portSecurity({ portSecurity: { enable: true } }, {}, { srcMac: 'xx' }, 0).action === 'error' && L.portSecurity({ portSecurity: { enable: true, max: -1 } }, {}, { srcMac: M1 }, 0).errors[0].code === 'E_MAX');
  ok('边界：判定不改入参 state（纯函数）', (() => { const s0 = { macs: [] }; const j = JSON.stringify(s0); L.portSecurity({ portSecurity: { enable: true } }, s0, { srcMac: M1 }, 0); return JSON.stringify(s0) === j; })());
  ok('正常：违规文案三家，标注 inferred；思科写成 xxxx.xxxx.xxxx', /0001\.0001\.0002/.test(L.violationText('cisco', s[1].log, 'Gi0/1').text) && L.violationText('huawei', r[3].log, 'GE0/0/1').basis === 'inferred');
}
/* ---------- DHCP Snooping ---------- */
{
  const cfg = L.checkConfig({ dhcpSnooping: { enable: true, vlans: [10] } }).cfg;
  ok('正常：非信任口收到 OFFER → 丢（伪 DHCP 服务器）', L.dhcpSnooping(cfg, [], { type: 'OFFER', vlan: 10, ingressTrusted: false }, 0).reason === 'UNTRUSTED_SERVER');
  ok('正常：非信任口收到 ACK / NAK 同样丢；DISCOVER / REQUEST 放行', ['ACK', 'NAK'].every((t) => L.dhcpSnooping(cfg, [], { type: t, vlan: 10, ingressTrusted: false, clientMac: M1, yiaddr: '10.0.0.5' }, 0).action === 'drop') && ['DISCOVER', 'REQUEST'].every((t) => L.dhcpSnooping(cfg, [], { type: t, vlan: 10 }, 0).action === 'forward'));
  const a = L.dhcpSnooping(cfg, [], { type: 'ACK', vlan: 10, ingressTrusted: true, clientMac: M1, yiaddr: '10.0.0.5', lease: 86400, port: 'GE0/0/2' }, 100);
  ok('正常：信任口 ACK → 转发并建立绑定（到期 = now + 租期）', a.action === 'forward' && a.bindings.length === 1 && a.bindings[0].expires === 86500 && a.bindings[0].ip === '10.0.0.5');
  const a2 = L.dhcpSnooping(cfg, a.bindings, { type: 'ACK', vlan: 10, ingressTrusted: true, clientMac: M1, yiaddr: '10.0.0.6', lease: 3600 }, 200);
  ok('边界：同一客户端续租换地址 → 绑定替换不重复', a2.bindings.length === 1 && a2.bindings[0].ip === '10.0.0.6');
  ok('正常：RELEASE 删除绑定', L.dhcpSnooping(cfg, a.bindings, { type: 'RELEASE', vlan: 10, clientMac: M1 }, 300).bindings.length === 0);
  ok('边界：未在 Snooping VLAN 内 → 不检查直接转发', L.dhcpSnooping(cfg, [], { type: 'OFFER', vlan: 20, ingressTrusted: false }, 0).reason === 'SNOOPING_OFF');
  ok('边界：租期到期的绑定不再算数', L.liveBindings(a.bindings, 86500).length === 0 && L.liveBindings(a.bindings, 86499).length === 1);
  ok('异常：未知报文类型 → error；信任口 ACK 缺地址 → 丢 BAD_ACK', L.dhcpSnooping(cfg, [], { type: 'HELLO' }, 0).action === 'error' && L.dhcpSnooping(cfg, [], { type: 'ACK', vlan: 10, ingressTrusted: true, clientMac: M1, yiaddr: '10.0.0' }, 0).reason === 'BAD_ACK');
}
/* ---------- DAI ---------- */
{
  const cfg = L.checkConfig({ dhcpSnooping: { enable: true }, dai: { enable: true } }).cfg;
  const B = [{ mac: M1, ip: '10.0.0.5', vlan: 10, port: 'GE0/0/2', expires: 1000 }];
  ok('正常：绑定内 IP+MAC+VLAN+端口一致 → 放行', L.dai(cfg, B, { senderMac: M1, senderIp: '10.0.0.5', vlan: 10, port: 'GE0/0/2' }, 0).action === 'forward');
  ok('正常：ARP 欺骗（冒用 10.0.0.5 的 MAC 不对）→ 丢 MAC_MISMATCH', L.dai(cfg, B, { senderMac: M2, senderIp: '10.0.0.5', vlan: 10 }, 0).reason === 'MAC_MISMATCH');
  ok('正常：无绑定 → 丢 NO_BINDING；换端口 → PORT_OR_VLAN_MISMATCH', L.dai(cfg, B, { senderMac: M2, senderIp: '10.0.0.9', vlan: 10 }, 0).reason === 'NO_BINDING' && L.dai(cfg, B, { senderMac: M1, senderIp: '10.0.0.5', vlan: 10, port: 'GE0/0/3' }, 0).reason === 'PORT_OR_VLAN_MISMATCH');
  ok('正常：信任口不检查；DAI 关闭不检查', L.dai(cfg, [], { senderMac: M2, senderIp: '10.0.0.9', ingressTrusted: true }, 0).action === 'forward' && L.dai({ dai: { enable: false } }, [], { senderMac: M2, senderIp: '10.0.0.9' }, 0).action === 'forward');
  ok('边界：绑定到期后同一 ARP 被丢', L.dai(cfg, B, { senderMac: M1, senderIp: '10.0.0.5', vlan: 10 }, 1000).reason === 'NO_BINDING');
  ok('异常：畸形 ARP（IP / MAC 非法）→ 丢 MALFORMED', L.dai(cfg, B, { senderMac: M1, senderIp: '10.0.0.256' }, 0).reason === 'MALFORMED' && L.dai(cfg, B, { senderMac: 'x', senderIp: '10.0.0.5' }, 0).reason === 'MALFORMED');
}
/* ---------- IPSG ---------- */
{
  const B = [{ mac: M1, ip: '10.0.0.5', vlan: 10, port: 'GE0/0/2', expires: Infinity }];
  const c1 = L.checkConfig({ ipsg: { enable: true } }).cfg, c2 = L.checkConfig({ ipsg: { enable: true, mode: 'ip' } }).cfg;
  ok('正常：ip-mac 模式：绑定内放行，冒用 IP（MAC 不同）丢 MISMATCH', L.ipsg(c1, B, { srcIp: '10.0.0.5', srcMac: M1, vlan: 10, port: 'GE0/0/2' }, 0).action === 'forward' && L.ipsg(c1, B, { srcIp: '10.0.0.5', srcMac: M2, vlan: 10 }, 0).reason === 'MISMATCH');
  ok('正常：ip 模式只比 IP（MAC 不同也放行）', L.ipsg(c2, B, { srcIp: '10.0.0.5', srcMac: M2, vlan: 10 }, 0).action === 'forward');
  ok('正常：私设 IP 无绑定 → 丢 NO_BINDING；DHCP 报文本身放行', L.ipsg(c1, B, { srcIp: '10.0.0.77', srcMac: M3 }, 0).reason === 'NO_BINDING' && L.ipsg(c1, [], { dhcp: true }, 0).action === 'forward');
  ok('边界：IPSG 关闭不检查；异常：源 IP 非法丢', L.ipsg({}, [], { srcIp: '1.1.1.1' }, 0).reason === 'IPSG_OFF' && L.ipsg(c1, B, { srcIp: 'x' }, 0).reason === 'MALFORMED');
}
/* ---------- 端到端：DHCP 建绑定 → DAI / IPSG 生效 → 伪服务器被拦 ---------- */
{
  const cfg = L.checkConfig({ vendor: 'cisco', dhcpSnooping: { enable: true, vlans: [10] }, dai: { enable: true }, ipsg: { enable: true } }).cfg;
  let b = [];
  b = L.dhcpSnooping(cfg, b, { type: 'OFFER', vlan: 10, ingressTrusted: false, clientMac: M2, yiaddr: '10.0.0.66' }, 0).bindings; // 伪服务器 OFFER 被丢，不建绑定
  b = L.dhcpSnooping(cfg, b, { type: 'ACK', vlan: 10, ingressTrusted: true, clientMac: M1, yiaddr: '10.0.0.5', lease: 3600, port: 'Gi0/2' }, 0).bindings;
  ok('端到端：伪服务器不留绑定；合法 ACK 后 ARP 与 IP 流量放行、冒用者被 DAI 与 IPSG 同时拦下', b.length === 1 && L.dai(cfg, b, { senderMac: M1, senderIp: '10.0.0.5', vlan: 10, port: 'Gi0/2' }, 10).action === 'forward' && L.ipsg(cfg, b, { srcIp: '10.0.0.5', srcMac: M1, vlan: 10, port: 'Gi0/2' }, 10).action === 'forward' && L.dai(cfg, b, { senderMac: M3, senderIp: '10.0.0.5', vlan: 10, port: 'Gi0/3' }, 10).action === 'drop' && L.ipsg(cfg, b, { srcIp: '10.0.0.5', srcMac: M3, vlan: 10, port: 'Gi0/3' }, 10).action === 'drop');
  ok('端到端：租期满（3600 s）后同一主机 ARP / IP 都被丢', L.dai(cfg, b, { senderMac: M1, senderIp: '10.0.0.5', vlan: 10 }, 3600).action === 'drop' && L.ipsg(cfg, b, { srcIp: '10.0.0.5', srcMac: M1, vlan: 10 }, 3600).action === 'drop');
}
ok('对照表：9 项功能三家命令齐全，每行标 basis', L.COMMANDS.length === 9 && L.COMMANDS.every((c) => c.huawei && c.h3c && c.cisco && /doc|inferred/.test(c.basis)));
let n = 0; R.forEach(([k, c, x]) => { console.log((c ? '✔ ' : '✘ ') + k + (c || !x ? '' : '  ← ' + x)); if (c) n++; });
console.log(`NEX_L2SEC 二层安全判定：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
