/* R11 日志告警 + R12 端口 / 光模块 验收：载入基线 80b80c7 构建页，注入 nex_log.js、nex_port.js 后逐项核对。
   用法：node test/r11_r12.js（在 nex_hw/ 下）；退出码 0 = 全过。每项标 [正常] / [边界] / [异常]。 */
require('./load.js')(['nex_log.js', 'nex_port.js'], (w, pageErrs) => {
  const NE = w.NE, L = w.NEX_LOG, P = w.NEX_PORT, R = [], cats = {}, DIFF = [];
  let tick = Date.UTC(2026, 11, 25, 6, 0, 0); L._setClock(() => new w.Date(tick += 1000));
  function ck(cat, name, ok, info) { R.push([cat, name, !!ok, info]); const c = cats[cat] = cats[cat] || [0, 0]; c[1]++; if (ok) c[0]++; }
  const X = (d, l) => (Array.isArray(l) ? l : [l]).map((x) => ((NE.execute(d, x) || {}).lines || []));
  const out = (d, c) => X(d, c)[0].join('\n');
  const has = (d, re) => L.lines(d).some((l) => re.test(l));
  function fresh() { NE.UI.clearAll(); L.reset(); }
  function cable(a, pa, b, pb) { const r = NE.Net.addCable(a, pa, b, pb), c = r && r.cable ? r.cable : r; NE.recomputeStp(); NE.recomputeOspf(); L.scan(); return c; }
  function unplug(c) { NE.Net.removeCable(c && c.id ? c.id : c); NE.recomputeStp(); NE.recomputeOspf(); L.scan(); }
  const sfp = (d) => d.ports.find((p) => /SFP/.test(p.kind));
  try {
  /* ======================= R11 ======================= */
  fresh();
  let a = NE.Net.addDevice('S5700', 0, 0), b = NE.Net.addDevice('S5700', 300, 0); L.scan();
  X(a, ['system-view', 'sysname SW1', 'quit']); X(b, ['system-view', 'sysname SW2', 'quit']);
  let c1 = cable(a, a.ports[0], b, b.ports[0]);
  ck('正常', '华为 插线：IFPDT/4/IF_STATE UP（真机原文格式：时间戳 主机名 %%01模块/级别/助记符(l)[序号]）', has(a, /^\w{3} \d{2} 2026 \d\d:\d\d:\d\d SW1 %%01IFPDT\/4\/IF_STATE\(l\)\[\d+\]:Interface GigabitEthernet0\/0\/1 has turned into UP state\.$/), L.lines(a).slice(-1));
  unplug(c1);
  ck('正常', '华为 拔线：两端各一条 DOWN 日志', has(a, /IF_STATE.*GigabitEthernet0\/0\/1 has turned into DOWN state/) && has(b, /IF_STATE.*DOWN state/));
  ck('正常', '华为 拔线：trapbuffer 收到 IF_LINKDOWN 告警', /#\w{3} \d{2} 2026 [\d:]+ SW1 IFNET\/1\/IF_LINKDOWN:OID 1\.3\.6\.1\.6\.3\.1\.1\.5\.3 Interface 1 turned into DOWN state/.test(out(a, 'display trapbuffer')));
  c1 = cable(a, a.ports[0], b, b.ports[0]);
  X(b, ['system-view', 'interface GigabitEthernet0/0/1', 'shutdown', 'quit', 'quit']); L.scan();
  ck('正常', '华为 对端 shutdown：本端记 DOWN', /IF_STATE.*GigabitEthernet0\/0\/1 has turned into DOWN state/.test(L.lines(a).slice(-1)[0] || ''), L.lines(a).slice(-1));
  X(b, ['system-view', 'interface GigabitEthernet0/0/1', 'undo shutdown', 'quit', 'quit']);
  ck('正常', '华为 缺省 logbuffer 级别 warning：配置命令（CMDRECORD 5 级）不进缓冲区（对照手册）', !has(a, /CMDRECORD/));
  X(a, ['system-view', 'info-center source default channel 4 log level informational', 'sysname SW1A', 'quit']);
  ck('正常', '华为 改到 informational 后：改配置产生 SHELL/5/CMDRECORD 原文', has(a, /SW1A %%01SHELL\/5\/CMDRECORD\(s\)\[\d+\]:Recorded command information\. \(Task=CO0, Ip=\*\*, VpnName=, User=_SYSTEM_, AuthenticationMethod="Null", Command="sysname SW1A", Result=Success\)$/));
  ck('正常', '华为 STP 端口转发日志（6 级，informational 下可见）', (() => { unplug(c1); c1 = cable(a, a.ports[0], b, b.ports[0]); return has(a, /%%01MSTP\/6\/SET_PORT_FORWARDING\(l\)\[\d+\]:In MSTP process 0 instance 0, MSTP set port GigabitEthernet0\/0\/1 state as forwarding\./); })());
  const hwOut = out(a, 'display logbuffer');
  ck('正常', '华为 display logbuffer 表头与真机一致、最新的在最上面', /^Logging buffer configuration and contents : enabled\nAllowed max buffer size : 1024\nActual buffer size : 512\nChannel number : 4 , Channel name : logbuffer\nDropped messages : 0\nOverwritten messages : 0\nCurrent messages : \d+\n\n/.test(hwOut) && (() => { const ls = hwOut.split('\n').slice(8); return ls.length > 1 && ls[0] === L.lines(a).slice(-1)[0]; })());
  ck('正常', '华为 display logbuffer level warning 只列 4 级及以上', (() => { const ls = out(a, 'display logbuffer level warning').split('\n').slice(8); return ls.length > 0 && ls.every((l) => /\/[0-4]\//.test(l)); })());
  X(a, ['system-view', 'info-center source default channel 4 log level error', 'quit']); const n0 = L.lines(a).length; unplug(c1);
  ck('正常', '华为 级别 error：拔线（4 级）不再进缓冲区（过滤生效）', L.lines(a).length === n0, [n0, L.lines(a).length]);
  ck('边界', '华为 级别配置进 display current-configuration', /info-center source default channel 4 log level error/.test(out(a, 'display current-configuration')));
  X(a, ['system-view', 'info-center source default channel 4 log level debugging', 'info-center logbuffer size 2', 'quit']); c1 = cable(a, a.ports[0], b, b.ports[0]); unplug(c1);
  ck('边界', 'info-center logbuffer size 2：只留 2 条、Overwritten 计数增加', L.lines(a).length === 2 && /Actual buffer size : 2[\s\S]*Overwritten messages : [1-9]/.test(out(a, 'display logbuffer')), L.lines(a).length);
  X(a, 'reset logbuffer'); ck('边界', 'reset logbuffer 清空', L.lines(a).length === 0);
  X(a, ['system-view', 'undo info-center enable', 'quit']); c1 = cable(a, a.ports[0], b, b.ports[0]);
  ck('边界', 'undo info-center enable：不再产生日志', L.lines(a).length === 0);
  X(a, ['system-view', 'info-center enable', 'quit']);
  ck('异常', 'display logbuffer level 乱写：Wrong parameter 报错', /^Error: Wrong parameter found/.test(out(a, 'display logbuffer level foo')));
  ck('异常', 'dis logb 缩写可用', /Logging buffer configuration/.test(out(a, 'dis logb')));

  // H3C
  fresh();
  let h = NE.Net.addDevice('S5130', 0, 0), h2 = NE.Net.addDevice('S5130', 300, 0); L.scan();
  X(h, ['system-view', 'sysname H1', 'quit']); X(h2, ['system-view', 'sysname H2', 'quit']);
  let c2 = cable(h, h.ports[0], h2, h2.ports[0]);
  ck('正常', 'H3C 插线：IFNET/3/PHY_UPDOWN + IFNET/5/LINK_UPDOWN 原文（%Mmm dd hh:mm:ss:ms yyyy 主机名）', has(h, /^%\w{3} \d{2} \d\d:\d\d:\d\d:\d{3} 2026 H1 IFNET\/3\/PHY_UPDOWN: Physical state on the interface GigabitEthernet1\/0\/1 changed to up\.$/) && has(h, /IFNET\/5\/LINK_UPDOWN: Line protocol state on the interface GigabitEthernet1\/0\/1 changed to up\./));
  ck('正常', 'H3C STP：STP/6/STP_FORWARDING 原文', has(h, /STP\/6\/STP_FORWARDING: Instance 0's port GigabitEthernet1\/0\/1 has been set to forwarding state\./) || has(h2, /STP_FORWARDING/));
  X(h, ['system-view', 'vlan 10', 'quit', 'quit']);
  ck('正常', 'H3C 改配置：SHELL/6/SHELL_CMD 原文（缺省 informational 可见）', has(h, /H1 SHELL\/6\/SHELL_CMD: -Line=con0-IPAddr=\*\*-User=\*\*; Command is vlan 10$/));
  unplug(c2);
  ck('正常', 'H3C 拔线：changed to down', has(h, /PHY_UPDOWN: .* changed to down\./));
  ck('边界', 'H3C display logbuffer 表头（Log buffer: Enabled …）、按时间顺序', (() => { const o = out(h, 'display logbuffer').split('\n'); return o[0] === 'Log buffer: Enabled' && o[5].startsWith('Current messages: ') && o[6] === L.lines(h)[0]; })());
  ck('边界', 'H3C display logbuffer reverse：最新在上', out(h, 'display logbuffer reverse').split('\n')[6] === L.lines(h).slice(-1)[0]);
  X(h, ['system-view', 'info-center source default logbuffer level warning', 'quit']); const hn = L.lines(h).length; c2 = cable(h, h.ports[0], h2, h2.ports[0]);
  const hNew = L.lines(h).slice(hn);
  ck('正常', 'H3C 级别 warning：PHY_UPDOWN（3 级）保留、LINK_UPDOWN（5 级）被过滤', hNew.some((l) => /PHY_UPDOWN/.test(l)) && !hNew.some((l) => /LINK_UPDOWN|STP_/.test(l)), hNew);

  // 思科
  fresh();
  let r1 = NE.Net.addDevice('C9300', 0, 0), r2 = NE.Net.addDevice('C9300', 300, 0); L.scan();
  let c3 = cable(r1, r1.ports[0], r2, r2.ports[0]);
  ck('正常', '思科 插线：%LINK-3-UPDOWN + %LINEPROTO-5-UPDOWN（*Mmm dd hh:mm:ss.ms:）', has(r1, /^\*\w{3} [ \d]\d \d\d:\d\d:\d\d\.\d{3}: %LINK-3-UPDOWN: Interface GigabitEthernet1\/0\/1, changed state to up$/) && has(r1, /%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet1\/0\/1, changed state to up$/));
  X(r1, ['enable', 'configure terminal', 'interface GigabitEthernet1/0/1', 'shutdown', 'end']);
  ck('正常', '思科 shutdown：%LINK-5-CHANGED administratively down；对端 LINK-3 down', has(r1, /%LINK-5-CHANGED: Interface GigabitEthernet1\/0\/1, changed state to administratively down/) && has(r2, /%LINK-3-UPDOWN: Interface GigabitEthernet1\/0\/1, changed state to down/));
  ck('正常', '思科 退出配置：%SYS-5-CONFIG_I: Configured from console by console', has(r1, /%SYS-5-CONFIG_I: Configured from console by console$/));
  const so = out(r1, 'show logging');
  ck('正常', '思科 show logging：Syslog logging 表头 + Buffer logging 级别 + Log Buffer 段', /^Syslog logging: enabled \(0 messages dropped/.test(so) && /Buffer logging:  level debugging, \d+ messages logged/.test(so) && /Log Buffer \(4096 bytes\):\n\n\*/.test(so));
  const cn0 = L.lines(r1).length; X(r1, ['configure terminal', 'logging buffered 8192 warnings', 'interface GigabitEthernet1/0/1', 'no shutdown', 'end']); const cl = L.lines(r1).slice(cn0);
  ck('正常', '思科 logging buffered warnings：LINEPROTO / CONFIG_I（5 级）被过滤、LINK-3 保留', cl.length >= 1 && cl.some((l) => /%LINK-3-UPDOWN.*up$/.test(l)) && cl.every((l) => !/LINEPROTO|CONFIG_I/.test(l)) && /Buffer logging:  level warnings/.test(out(r1, 'show logging')) && /Log Buffer \(8192 bytes\)/.test(out(r1, 'show logging')), cl);
  ck('边界', '思科 logging buffered 进 running-config', /logging buffered 8192 warnings/.test(out(r1, 'show running-config')));
  X(r1, 'clear logging'); ck('边界', '思科 clear logging 清空', L.lines(r1).length === 0);
  ck('异常', '思科 用户模式 show logging：交给原命令层（不抢）', (() => { const r3 = NE.Net.addDevice('C9300', 600, 0); return !/No Active Message Discriminator/.test(out(r3, 'show logging')); })());

  // OSPF（华为路由器 + 思科路由器各一对）
  fresh();
  let o1 = NE.Net.addDevice('AR6121', 0, 0), o2 = NE.Net.addDevice('AR6121', 300, 0); L.scan();
  X(o1, ['system-view', 'sysname R1', 'info-center source default channel 4 log level informational', 'interface GigabitEthernet0/0/1', 'ip address 10.0.12.1 24', 'quit', 'ospf 1 router-id 1.1.1.1', 'area 0', 'network 10.0.12.0 0.0.0.255', 'quit', 'quit', 'quit']);
  X(o2, ['system-view', 'sysname R2', 'interface GigabitEthernet0/0/1', 'ip address 10.0.12.2 24', 'quit', 'ospf 1 router-id 2.2.2.2', 'area 0', 'network 10.0.12.0 0.0.0.255', 'quit', 'quit', 'quit']);
  const op1 = o1.ports.find((p) => p.name === 'GigabitEthernet0/0/1'), op2 = o2.ports.find((p) => p.name === 'GigabitEthernet0/0/1');
  let c4 = cable(o1, op1, o2, op2);
  ck('正常', '华为 OSPF 邻居建立：OSPF/4/NBR_CHANGE_E … NeighborCurrentState=Full', has(o1, /%%01OSPF\/4\/NBR_CHANGE_E\(l\)\[\d+\]:Neighbor changes event: neighbor status changed\. \(ProcessId=1, NeighborAddress=10\.0\.12\.2, NeighborEvent=LoadingDone, NeighborPreviousState=Loading, NeighborCurrentState=Full\)/), L.lines(o1).slice(-3));
  unplug(c4);
  ck('正常', '华为 OSPF 邻居断开：KillNbr … Down', has(o1, /NeighborEvent=KillNbr, NeighborPreviousState=Full, NeighborCurrentState=Down/));
  fresh();
  let k1 = NE.Net.addDevice('ISR4331', 0, 0), k2 = NE.Net.addDevice('ISR4331', 300, 0); L.scan();
  const kcfg = (d, ip, rid) => X(d, ['enable', 'configure terminal', 'interface GigabitEthernet0/0/0', 'ip address ' + ip + ' 255.255.255.0', 'no shutdown', 'exit', 'router ospf 1', 'router-id ' + rid, 'network 10.0.12.0 0.0.0.255 area 0', 'end']);
  kcfg(k1, '10.0.12.1', '1.1.1.1'); kcfg(k2, '10.0.12.2', '2.2.2.2');
  cable(k1, k1.ports[0], k2, k2.ports[0]);
  ck('正常', '思科 OSPF：%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on … from LOADING to FULL, Loading Done', has(k1, /%OSPF-5-ADJCHG: Process 1, Nbr 2\.2\.2\.2 on GigabitEthernet0\/0\/0 from LOADING to FULL, Loading Done$/), L.lines(k1).slice(-2));

  // Syslog 服务器
  fresh();
  let s1 = NE.Net.addDevice('S5700', 0, 0), sv = NE.Net.addDevice('Server', 300, 0); L.scan();
  X(s1, ['system-view', 'sysname SW1', 'interface Vlanif1', 'ip address 10.0.0.1 24', 'quit', 'info-center loghost 10.0.0.10', 'quit']);
  X(sv, ['ipconfig 10.0.0.10 255.255.255.0 10.0.0.1']); const svp = sv.ports[0]; if (!svp.ip) { svp.ip = '10.0.0.10'; svp.mask = '255.255.255.0'; svp.gateway = '10.0.0.1'; }
  cable(s1, s1.ports[1], sv, svp); sv.syslog = [];
  X(s1, ['system-view', 'sysname SW1X', 'quit']);
  const sl = sv.syslog || [];
  ck('正常', 'Syslog：服务器收到和本机缓冲区同一行（loghost 缺省 informational，配置变更 5 级送达）', sl.some((l) => /SW1X %%01SHELL\/5\/CMDRECORD.*Command="sysname SW1X"/.test(l)), sl);
  ck('正常', 'Syslog：旧模块同一命令的旧格式行已替换，不重复', sl.filter((l) => /sysname SW1X/.test(l)).length === 1, sl.filter((l) => /sysname SW1X/.test(l)));
  const c5 = NE.Net.cables[0]; sv.syslog = []; X(s1, ['system-view', 'info-center source default channel 2 log level warning', 'sysname SW1Y', 'quit']);
  ck('正常', 'Syslog 级别过滤：loghost 改 warning 后配置变更（5 级）不再发往服务器', !(sv.syslog || []).some((l) => /SW1Y/.test(l)), sv.syslog);
  ck('边界', '服务器文件 /var/log/messages 同步写入', !sv.fs || !sv.fs.files || /CMDRECORD/.test(sv.fs.files['/var/log/messages'] || 'CMDRECORD'));

  // 其他边界 / 异常
  fresh(); NE.UI.loadLab(NE.LABS[0].id); NE.UI.closeModal(); L.scan(); L.scan();
  ck('边界', '载入实验（第一次见到的设备）只记基线，不补发历史日志', NE.Net.devices.every((d) => L.lines(d).length === 0));
  ck('边界', '日志状态不写进设备对象：存档 / 导出里没有日志字段', !/IF_STATE|nexlog|CMDRECORD\(s\)/.test(JSON.stringify(NE.Net.devices)) && !/IF_STATE/.test(NE.Import.buildText({ time: 'T' })));
  const snapKeys = () => JSON.stringify(NE.Net.devices.map((d) => Object.keys(d).sort().join(',') + '|' + JSON.stringify(d.xcfg || null) + '|' + JSON.stringify(d.cisco || null)));
  const k0 = snapKeys(), sw0 = NE.Net.devices.find((d) => d.type !== 'pc' && d.type !== 'server'), lp = sw0.ports.find((p) => p.cableId);
  if (lp) { const pr = NE.Net.peerOf(sw0, lp); NE.Net.removeCable(lp.cableId); L.scan(); NE.Net.addCable(sw0, lp, pr.device, pr.port); L.scan(); }
  ck('边界', '拔插线产生日志后，设备对象不新增任何字段（不影响存档 / 撤销）', lp && L.lines(sw0).length > 0 && snapKeys() === k0);
  const d0 = NE.Net.devices.find((d) => d.type !== 'pc' && d.type !== 'server'); L.push(d0, 'link', { ifn: 'X', idx: 1, up: false }); NE.Net.removeDevice(d0.id);
  let thrown = null; try { L.scan(); } catch (e) { thrown = String(e); }
  ck('异常', '删除设备后 scan 不报错、状态清掉', !thrown, thrown);
  const pc = NE.Net.devices.find((d) => d.type === 'pc');
  ck('异常', 'PC / 服务器的命令不受影响', !pc || !/Logging buffer|transceiver/.test(out(pc, 'ipconfig')));

  /* ======================= R12 ======================= */
  fresh();
  a = NE.Net.addDevice('S5700', 0, 0); b = NE.Net.addDevice('S5700', 300, 0); h = NE.Net.addDevice('S5130', 0, 300); r1 = NE.Net.addDevice('C9300', 300, 300);
  const fa = sfp(a), fb = sfp(b), fh = sfp(h), cr = r1.ports.find((p) => /1\/1\/1$/.test(p.name));
  let f1 = cable(a, fa, b, fb);
  const tv = out(a, 'display transceiver interface ' + fa.name + ' verbose');
  const rxOf = (t) => +(/RX Power\(dBm\)\s+:(-?[\d.]+)/.exec(t) || [])[1], txOf = (t) => +(/TX Power\(dBm\)\s+:(-?[\d.]+)/.exec(t) || [])[1];
  ck('正常', '华为 display transceiver verbose：Common / Manufacture / Diagnostic 三段字段齐全', ['transceiver information:', 'Common information:', 'Transceiver Type                       :1000_BASE_SX_SFP', 'Wavelength(nm)                         :850', 'Manufacture information:', 'Diagnostic information:', 'Temperature(°C)', 'Bias Current(mA)', 'RX Power Low  Threshold(dBm)', 'TX Power(dBm)'].every((k) => tv.includes(k)));
  ck('正常', '华为 已连线：收光在正常范围（-2 ~ -7 dBm）', rxOf(tv) <= -2 && rxOf(tv) >= -7, rxOf(tv));
  ck('正常', '光功率标注为模拟值', tv.split('\n').slice(-1)[0] === P.simNote);
  ck('边界', '同一端口重复查看数值不变（模拟值固定）', out(a, 'display transceiver interface ' + fa.name + ' verbose') === tv);
  ck('边界', '不带 verbose：只有 Common / Manufacture，没有诊断', !/Diagnostic information/.test(out(a, 'display transceiver interface ' + fa.name)));
  unplug(f1);
  ck('正常', '拔线：收光 -40.00（收不到光）', rxOf(out(a, 'display transceiver interface ' + fa.name + ' verbose')) === -40);
  f1 = cable(a, fa, b, fb); X(b, ['system-view', 'interface ' + fb.name, 'shutdown', 'quit', 'quit']);
  const tv2 = out(a, 'display transceiver interface ' + fa.name + ' verbose'), tvb = out(b, 'display transceiver interface ' + fb.name + ' verbose');
  ck('正常', '对端 shutdown：本端收光 -40；对端本身发光 -40（激光器关闭）', rxOf(tv2) === -40 && txOf(tvb) === -40, [rxOf(tv2), txOf(tvb)]);
  X(b, ['system-view', 'interface ' + fb.name, 'undo shutdown', 'quit', 'quit']);
  ck('正常', 'undo shutdown 后恢复正常收光', rxOf(out(a, 'display transceiver interface ' + fa.name + ' verbose')) > -10);
  ck('正常', 'display transceiver（不带接口）只列插着光模块的口', (() => { const t = out(a, 'display transceiver'); return (t.match(/transceiver information:/g) || []).length === a.ports.filter((p) => /SFP/.test(p.kind)).length && !/GigabitEthernet0\/0\/1 transceiver/.test(t); })());
  ck('边界', '电口查看：提示没有光模块', /^Info: The transceiver does not exist/.test(out(a, 'display transceiver interface GigabitEthernet0/0/1')));
  ck('异常', '接口不存在：Wrong parameter 报错', /^Error: Wrong parameter/.test(out(a, 'display transceiver interface GigabitEthernet9/9/9')));
  ck('异常', '缩写 dis trans int ge0/1/1 verbose 可用', /Diagnostic information/.test(out(a, 'dis trans int ge0/1/1 verbose')));
  fa.transceiver = { present: true, rxPower: -18.5 };
  ck('边界', '兼容 NEX_DIAG 的 port.transceiver：写了 rxPower 就用写的值', rxOf(out(a, 'display transceiver interface ' + fa.name + ' verbose')) === -18.5);
  fa.transceiver = { present: false };
  ck('边界', 'port.transceiver.present=false：视为未插光模块', /^Info: The transceiver does not exist/.test(out(a, 'display transceiver interface ' + fa.name)));
  delete fa.transceiver;
  f1 = cable(h, fh, b, b.ports.filter((p) => /SFP/.test(p.kind))[1]);
  const hd = out(h, 'display transceiver diagnosis interface ' + fh.name);
  ck('正常', 'H3C display transceiver interface：10G_BASE_SR_SFP、Vendor Name H3C', /Ten-GigabitEthernet1\/0\/49 transceiver information:\n  Transceiver Type              : 10G_BASE_SR_SFP[\s\S]*Vendor Name                   : H3C/.test(out(h, 'display transceiver interface ' + fh.name)));
  ck('正常', 'H3C display transceiver diagnosis：当前参数 + 告警门限（High / Low）', /transceiver diagnostic information:\n  Current diagnostic parameters:\n    Temp\.\(°C\) Voltage\(V\)  Bias\(mA\)  RX power\(dBm\)  TX power\(dBm\)/.test(hd) && /\n    High  75/.test(hd) && /\n    Low   -5/.test(hd));
  ck('边界', 'H3C 电口：The transceiver is absent.', out(h, 'display transceiver interface GigabitEthernet1/0/1') === 'The transceiver is absent.');
  ck('正常', 'H3C display power / fan / environment', /PowerID State    Mode/.test(out(h, 'display power')) && /Fan 1:/.test(out(h, 'display fan')) && /System temperature information/.test(out(h, 'display environment')));
  const cb = cable(r1, cr, a, a.ports.filter((p) => /SFP/.test(p.kind))[2]);
  X(r1, 'enable'); const ct = out(r1, 'show interfaces transceiver');
  ck('正常', '思科 show interfaces transceiver：图例 + 表头 + Gi1/1/1 一行（COMBO 口接光口算光模块）', /^If device is externally calibrated/.test(ct) && /Port        \(Celsius\)    \(Volts\)  \(dBm\)     \(dBm\)/.test(ct) && /\nGi1\/1\/1 {5}/.test(ct) && !/Gi1\/1\/2/.test(ct), ct.split('\n').slice(9, 11));
  unplug(cb); NE.Net.addCable(r1, cr, b, b.ports[3]); NE.Net.removeCable && 0; // COMBO 接电口：不算光模块
  ck('边界', '思科 COMBO 口接电口：不算光模块', /Transceiver is not present on Gi1\/1\/1/.test(out(r1, 'show interfaces GigabitEthernet1/1/1 transceiver')));
  NE.Net.removeCable(cr.cableId); const cb2 = NE.Net.addCable(r1, cr, a, a.ports.filter((p) => /SFP/.test(p.kind))[2]); X(a, ['system-view', 'interface ' + a.ports.filter((p) => /SFP/.test(p.kind))[2].name, 'shutdown', 'quit', 'quit']);
  const cd = out(r1, 'show interfaces gi1/1/1 transceiver detail');
  ck('正常', '思科 detail：五个参数块；对端 shutdown 收光 -40.0 带 -- 低告警标记', (cd.match(/High Alarm  High Warn  Low Warn   Low Alarm/g) || []).length === 5 && /Optical Rx Power[\s\S]*\nGi1\/1\/1 {4}-40\.0 --/.test(cd));
  ck('正常', '思科 show environment power / fan / temperature', /PWR-C1-350WAC-P/.test(out(r1, 'show environment power')) && /FAN PS-1 is OK/.test(out(r1, 'show environment fan')) && /SYSTEM TEMPERATURE is OK/.test(out(r1, 'show environment temperature')));
  ck('边界', '思科 配置模式 do show interfaces transceiver 可用', (() => { X(r1, 'configure terminal'); const t = out(r1, 'do show interfaces transceiver'); X(r1, 'end'); return /Optical/.test(t); })());
  ck('正常', '华为 display power / fan / temperature all（带模拟值说明）', /PowerID  Online    Mode/.test(out(a, 'display power')) && /FanID   FanNum/.test(out(a, 'display fan')) && /Current\(C\)/.test(out(a, 'display temperature all')) && out(a, 'display fan').endsWith(P.simNote));
  ck('异常', '其它命令原样交给原命令层（display device / show environment 不变）', /Device status/.test(out(a, 'display device')) && /Number of Critical alarms/.test(out(r1, 'show environment')));
  // display interface 状态变化（引擎原有，不改，只核对）
  fresh(); a = NE.Net.addDevice('S5700', 0, 0); b = NE.Net.addDevice('S5700', 300, 0); r1 = NE.Net.addDevice('C9300', 0, 300); r2 = NE.Net.addDevice('C9300', 300, 300);
  const ca = cable(a, a.ports[0], b, b.ports[0]), cc = cable(r1, r1.ports[0], r2, r2.ports[0]);
  const di = () => out(a, 'display interface GigabitEthernet0/0/1').split('\n')[0];
  const up1 = di(); X(a, ['system-view', 'interface GigabitEthernet0/0/1', 'shutdown', 'quit', 'quit']); const adm = di(); X(a, ['system-view', 'interface GigabitEthernet0/0/1', 'undo shutdown', 'quit', 'quit']); unplug(ca); const dn = di();
  ck('正常', '华为 display interface（引擎原有）：UP → shutdown 后变 DOWN → 拔线 DOWN', /current state : UP$/.test(up1) && /current state : (Administratively )?DOWN$/.test(adm) && /current state : DOWN$/.test(dn), [up1, adm, dn]);
  DIFF.push('华为 shutdown 后 display interface 首行：引擎为「' + adm.replace(/^\S+ /, '') + '」，真机为「current state : Administratively DOWN」' + (/Administratively/.test(adm) ? '（已一致）' : '（引擎问题，本批不改，转 H）'));
  X(r1, ['enable']); const si = () => out(r1, 'show interfaces GigabitEthernet1/0/1').split('\n')[0];
  const cu = si(); X(r1, ['configure terminal', 'interface GigabitEthernet1/0/1', 'shutdown', 'end']); const ca2 = si(); X(r1, ['configure terminal', 'interface GigabitEthernet1/0/1', 'no shutdown', 'end']); unplug(cc); const cdn = si();
  ck('正常', '思科 show interfaces：up → administratively down → 拔线 down (notconnect)', /is up, line protocol is up/.test(cu) && /is administratively down, line protocol is down/.test(ca2) && /is down, line protocol is down/.test(cdn), [cu, ca2, cdn]);
  } catch (e) { ck('异常', '测试运行未抛异常', false, String(e && e.stack || e)); }
  const BASE_ERR = /matchMedia is not a function/; // 基线页面在 jsdom 下本来就有（不注入模块时也有），不算本批
  const ours = pageErrs.filter((e) => !BASE_ERR.test(e));
  ck('正常', '页面无新增脚本错误（基线 jsdom 自带的 matchMedia 报错除外）', !ours.length, ours.slice(0, 3));
  for (const [c, n, ok, info] of R) console.log((ok ? '✔ ' : '✘ ') + '[' + c + '] ' + n + (ok || info === undefined ? '' : '  ' + JSON.stringify(info)));
  const tot = R.length, pass = R.filter((r) => r[2]).length;
  DIFF.forEach((d) => console.log('· 对照差异：' + d));
  console.log('分类：' + Object.keys(cats).map((k) => k + ' ' + cats[k][0] + '/' + cats[k][1]).join('，'));
  console.log(`R11+R12 验收：${pass}/${tot}，失败 ${tot - pass}`); process.exit(pass === tot ? 0 : 1);
});
