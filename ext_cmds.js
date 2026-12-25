/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：扩展命令（743 条之外的进阶常用命令，2026-12-23 起）
 * ------------------------------------------------------------
 * 清单见 test/cmd_ext.js。分三类：
 *   1. 查看类：按当前拓扑和配置生成回显（show / display），尽量和真机同格式；
 *   2. 配置类：进入正确的视图 / 子模式，记进 running-config（导出导入能带上）；
 *      其中 ip ospf <进程> area <区域>、ospfv3、VRF/vpn-instance、QoS 只记配置，转发不按它们计算（HANDOFF.md 有说明）；
 *   3. 维护类：reset / clear / compare 等，回显真机提示。
 */
(function (root) {
  'use strict';
  var NE = root.NE, CS = root.NEX_CISCO, CX = root.NEX_CISCOX, VX = root.NEX_VRPX;
  if (!NE) return;
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }

  /* ============================== 思科 ============================== */
  if (CS && CX && CX.cmd) (function () {
    var cmd = CX.cmd, ok = CX.ok, C = CX.C, X = CX.X;
    var EX = 'user,priv', PRIV = 'priv', CFG = 'config', IFM = 'if,range', IFR = 'if,subif';
    function run(dev, line) { return ((CS.execute(dev, line) || {}).lines) || []; }
    function rc(dev) { return CS.runningConfig ? CS.runningConfig(dev) : run(dev, 'show running-config'); }
    function section(dev, re) {
      var out = [], on = false;
      rc(dev).forEach(function (l) { if (!/^ /.test(l)) on = re.test(l); if (on) out.push(l); });
      return out;
    }
    function g(dev, line, key) { CX.putG(dev, key || line, line); return ok([]); }
    function ifl(dev, line, key) { CX.putIf(dev, key || line.split(' ').slice(0, 2).join(' '), line); return ok([]); }
    // 通用子模式：进入后按 subs 列出的写法记进本段
    function sub(d, mode, pat, xm, suffix, note, headFn, subs) {
      var m = CX.xmode(xm);
      cmd(d, mode, pat, note, function (dev, a, toks, line) {
        var head = headFn ? headFn(line, a) : line;
        var sec = X(dev).sec; sec[head] = sec[head] || [];
        return CX.enterX(dev, xm, suffix, { head: head });
      });
      (subs || []).forEach(function (s) {
        cmd(d, m, s[0], s[1], function (dev, a, toks, line) { CX.putSec(dev, C(dev).xctx.head, s[2] ? s[2](line) : line, ' ' + line); return ok([]); });
      });
      return m;
    }
    /* ---------- 交换机：查看 ---------- */
    cmd('ios', EX, 'show interfaces status err-disabled', '查看因错误被关掉的端口', function () {
      return ok(['', 'Port         Name               Status       Reason               Err-disabled Vlans', '// 当前没有 err-disabled 的端口']);
    });
    cmd('ios', EX, 'show errdisable recovery', '查看 err-disable 自动恢复设置', function () {
      return ok(['ErrDisable Reason            Timer Status', '-----------------            --------------', 'arp-inspection               Disabled', 'bpduguard                    Disabled', 'link-flap                    Disabled', 'psecure-violation            Disabled', 'udld                         Disabled', '', 'Timer interval: 300 seconds', '', 'Interfaces that will be enabled at the next timeout:']);
    });
    cmd('ios', EX, 'show spanning-tree vlan <n>', '查看某个 VLAN 的生成树', function (dev, a) {
      var o = run(dev, 'show spanning-tree');
      return ok(o.length ? o.map(function (l) { return l.replace(/^VLAN0*1$/, 'VLAN' + ('000' + a[3]).slice(-4)); }) : ['Spanning tree instance(s) for vlan ' + a[3] + ' does not exist.']);
    });
    cmd('ios', EX, 'show spanning-tree root', '查看各 VLAN 的根桥', function (dev) {
      var o = run(dev, 'show spanning-tree'), id = '', cost = '0', port = '';
      o.forEach(function (l) { var m = /Address\s+([0-9a-f.]+)/i.exec(l); if (m && !id) id = m[1]; var c = /Cost\s+(\d+)/.exec(l); if (c) cost = c[1]; var p = /^ +Port\s+\d+ \((\S+)\)/.exec(l); if (p) port = p[1]; });
      return ok(['', '                                        Root    Hello Max Fwd', 'Vlan                   Root ID          Cost    Time  Age Dly  Root Port', '---------------- -------------------- --------- ----- --- ---  ------------',
        pad('VLAN0001', 17) + pad('32769 ' + (id || '0000.0000.0001'), 21) + pad(cost, 10) + '   2   20  15  ' + (port || '')]);
    });
    cmd('ios', EX, 'show vlan id <n>', '查看某个 VLAN', function (dev, a) {
      var o = run(dev, 'show vlan brief'), row = o.filter(function (l) { return new RegExp('^' + a[3] + '\\s').test(l); });
      if (!row.length) return ok(['VLAN id ' + a[3] + ' not found in current VLAN database']);
      return ok(['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'].concat(row));
    });
    cmd('ios', EX, 'show mac address-table dynamic', '只看动态学到的 MAC', function (dev) { return ok(run(dev, 'show mac address-table').filter(function (l) { return !/STATIC/.test(l); })); });
    cmd('ios', EX, 'show ip dhcp snooping binding', '查看 DHCP Snooping 绑定表', function () {
      return ok(['MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface', '------------------  ---------------  ----------  -------------  ----  --------------------', 'Total number of bindings: 0']);
    });
    cmd('ios', EX, 'show vtp status', '查看 VTP 状态', function (dev) {
      var n = (dev.vlans || []).length || 1;
      return ok(['VTP Version capable             : 1 to 3', 'VTP version running             : 1', 'VTP Domain Name                 : ', 'VTP Pruning Mode                : Disabled', 'VTP Traps Generation            : Disabled', 'Device ID                       : ' + (dev.mac || '0000.0000.0001'), '', 'Feature VLAN:', '--------------', 'VTP Operating Mode                : Transparent', 'Maximum VLANs supported locally   : 1005', 'Number of existing VLANs          : ' + (n + 4), 'Configuration Revision            : 0']);
    });
    cmd('ios', EX, 'show logging', '查看日志设置和缓冲区', function (dev) {
      var buf = (X(dev).logbuf || []).slice(-20);
      return ok(['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', '    Console logging: level debugging, ' + buf.length + ' messages logged, xml disabled,', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '    Buffer logging:  level debugging, ' + buf.length + ' messages logged, xml disabled,', '', 'Log Buffer (4096 bytes):'].concat(buf));
    });
    cmd('all', EX, 'show ntp associations', '查看 NTP 服务器关联', function (dev) {
      var srv = rc(dev).map(function (l) { var m = /^ntp server (\S+)/.exec(l); return m && m[1]; }).filter(Boolean);
      return ok(['', '  address         ref clock       st   when   poll reach  delay  offset   disp'].concat(srv.map(function (s) { return ' ~' + pad(s, 16) + pad('.INIT.', 16) + '16      -     64     0  0.000   0.000 15937.'; }), [' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured']));
    });
    cmd('all', EX, 'show snmp community', '查看 SNMP 团体名', function (dev) {
      var out = [];
      rc(dev).forEach(function (l) { var m = /^snmp-server community (\S+)( (RO|RW))?/.exec(l); if (m) out.push('', 'Community name: ' + m[1], 'Community Index: ' + m[1], 'Community SecurityName: ' + m[1], 'storage-type: nonvolatile        active'); });
      return ok(out.length ? out : ['// 还没配 snmp-server community']);
    });
    cmd('all', EX, 'show ip ssh', '查看 SSH 服务状态', function (dev) {
      var on = !!(C(dev).rsa), cfg = rc(dev), to = '120', rt = '3';
      cfg.forEach(function (l) { var m = /^ip ssh time-out (\d+)/.exec(l); if (m) to = m[1]; m = /^ip ssh authentication-retries (\d+)/.exec(l); if (m) rt = m[1]; });
      return ok([on ? 'SSH Enabled - version 2.0' : 'SSH Disabled - version 1.99', '%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).'].slice(0, on ? 1 : 2).concat(['Authentication methods:publickey,keyboard-interactive,password', 'Authentication timeout: ' + to + ' secs; Authentication retries: ' + rt]));
    });
    cmd('all', EX, 'show inventory', '查看硬件清单', function (dev) {
      return ok(['NAME: "Chassis", DESCR: "Cisco ' + dev.model + ' Chassis"', 'PID: ' + dev.model + '  , VID: V02  , SN: FOC' + String(dev.id).replace(/\D/g, '').slice(-6).padStart(6, '1') + 'ABC', '']);
    });
    cmd('all', EX, 'show environment', '查看电源、风扇、温度', function () {
      return ok(['Number of Critical alarms:  0', 'Number of Major alarms:     0', 'Number of Minor alarms:     0', '', ' Slot    Sensor          Current State   Reading', ' ----    ------          -------------   -------', ' 1       Temp: Inlet     Normal          28 Celsius', ' 1       Temp: Hotspot   Normal          41 Celsius', ' PS0     Power Supply    Normal          OK', ' FAN0    Fan Tray        Normal          OK']);
    });
    cmd('all', EX, 'show processes cpu', '查看 CPU 占用', function () {
      return ok(['CPU utilization for five seconds: 3%/0%; one minute: 2%; five minutes: 2%', ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process', '   1           8         412         19  0.00%  0.00%  0.00%   0 Chunk Manager', '  59        1252       31120         40  0.07%  0.05%  0.05%   0 OSPF-1 Hello', '  88         904       20014         45  0.00%  0.01%  0.00%   0 IP Input']);
    });
    cmd('all', EX, 'show processes cpu sorted', '按占用排序查看 CPU', function () { return ok(['CPU utilization for five seconds: 3%/0%; one minute: 2%; five minutes: 2%']); });
    cmd('all', EX, 'show memory statistics', '查看内存', function () {
      return ok(['                Head    Total(b)     Used(b)     Free(b)   Lowest(b)  Largest(b)', 'Processor  7F2A1C0010  1838166528   312446720  1525719808  1519034880  1525626788', 'lsmpi_io   7F29F5B1A8     6295128     6294304         824         824         412']);
    });
    cmd('ios', EX, 'show etherchannel port-channel', '查看各 Port-channel 详情', function (dev) {
      var o = run(dev, 'show etherchannel summary').filter(function (l) { return /^\d+\s+Po/.test(l); });
      var out = ['                Channel-group listing:', '                ----------------------', ''];
      o.forEach(function (l) { var m = /^(\d+)\s+(Po\d+)\(([A-Z]+)\)\s+(\S+)\s+(.*)$/.exec(l); if (!m) return; out.push('Group: ' + m[1], '----------', '                Port-channels in the group:', '                ---------------------------', '', 'Port-channel: ' + m[2] + '    (Primary Aggregator)', '', '------------', '', 'Age of the Port-channel   = 0d:00h:05m:12s', 'Logical slot/port   = 9/' + m[1] + '          Number of ports = ' + m[5].split(' ').length, 'Port state          = Port-channel ' + (/U/.test(m[3]) ? 'Ag-Inuse' : 'Ag-Not-Inuse'), 'Protocol            =   ' + m[4], ''); });
      return ok(o.length ? out : ['// 还没有 Port-channel']);
    });
    cmd('ios', EX, 'show lacp neighbor', '查看 LACP 对端', function (dev) {
      var out = ['Flags:  S - Device is requesting Slow LACPDUs', '        F - Device is requesting Fast LACPDUs', '        A - Device is in Active mode       P - Device is in Passive mode', ''];
      var AG = root.NEX_AGG, any = false;
      (NE.ethTrunks ? NE.ethTrunks(dev) : []).forEach(function (t) {
        var mem = t.members.filter(function (p) { return p.lacpRole !== 'on' && p.trunkMode !== 'manual'; }); if (!mem.length) return;
        any = true; out.push('Channel group ' + t.id + ' neighbors', '', 'Partner\'s information:', '', '                  LACP port                        Admin  Oper   Port    Port', 'Port      Flags   Priority  Dev ID          Age    key    Key    Number  State');
        mem.forEach(function (p) {
          var pr = NE.Net.peerOf(dev, p); if (!pr || !pr.port || pr.port.trunkId == null || (AG && !AG.memberUp(dev, p))) return;
          out.push(pad(String(p.name).replace(/^GigabitEthernet/, 'Gi'), 10) + pad((pr.port.lacpRole === 'passive' ? 'SP' : 'SA'), 8) + pad('32768', 10) + pad(pr.device.mac || '0000.0000.0002', 16) + pad('5s', 7) + pad('0x0', 7) + pad('0x' + pr.port.trunkId, 7) + pad('0x' + (pr.device.ports.indexOf(pr.port) + 1).toString(16), 8) + '0x3D');
        });
      });
      return ok(any ? out : ['// 没有 LACP 聚合组']);
    });
    cmd('all', EX, 'show cdp neighbors detail', '查看 CDP 邻居详情（型号、地址、对端口）', function (dev) {
      var out = [];
      dev.ports.forEach(function (p) {
        var pr = p.cableId && NE.Net.peerOf(dev, p); if (!pr || !pr.device || pr.device.type === 'pc' || pr.device.type === 'server') return;
        var ip = (NE.primaryIp && NE.primaryIp(pr.device) || {}).ip;
        out.push('-------------------------', 'Device ID: ' + pr.device.hostname, 'Entry address(es): ', ip ? '  IP address: ' + ip : '', 'Platform: ' + (pr.device.vendor === 'Cisco' ? 'cisco ' : pr.device.vendor + ' ') + pr.device.model + ',  Capabilities: ' + (pr.device.type === 'router' ? 'Router' : 'Switch IGMP'), 'Interface: ' + CS.h.cName(dev, p.name) + ',  Port ID (outgoing port): ' + pr.port.name, 'Holdtime : 150 sec', '');
      });
      return ok(out.filter(function (l) { return l !== ''; }).length ? out : ['// 没有 CDP 邻居（对端不是思科设备时，真机也看不到）']);
    });
    function dirLines(dev) {
      return ['Directory of flash:/', '', '    1  -rw-     ' + pad(String(rc(dev).join('\n').length), 9) + '  Dec 23 2026 08:00:00 +08:00  config.text', '    2  -rw-       17734  Dec 23 2026 08:00:00 +08:00  vlan.dat', '    3  -rw-   452153344  Dec 01 2026 10:00:00 +08:00  ' + (/^C9/.test(dev.model) ? 'cat9k_iosxe.17.09.04a.SPA.bin' : 'isr4300-universalk9.17.09.04a.SPA.bin'), '', '11353194496 bytes total (10898712576 bytes free)'];
    }
    cmd('all', EX, 'dir', '查看 flash 里的文件', function (dev) { return ok(dirLines(dev)); });
    cmd('all', EX, 'dir flash:', '查看 flash 里的文件', function (dev) { return ok(dirLines(dev)); });
    cmd('ios', EX, 'show flash:', '查看 flash 里的文件', function (dev) { return ok(dirLines(dev)); });
    cmd('ios', EX, 'show standby', '查看 HSRP 详情', function (dev) { var o = run(dev, 'show standby brief'); return ok(o.length ? o : ['// 还没配 HSRP']); });

    /* ---------- 交换机：配置 ---------- */
    cmd('ios', CFG, 'ip dhcp snooping information option', 'DHCP Snooping 插入 Option 82', function (dev, a, t, line) { return g(dev, line); });
    cmd('ios', CFG, 'no ip dhcp snooping information option', '不插 Option 82', function (dev) { CX.putG(dev, 'ip dhcp snooping information option', 'no ip dhcp snooping information option'); return ok([]); });
    cmd('ios', CFG, 'ip arp inspection vlan <rest>', '对这些 VLAN 开 DAI（动态 ARP 检测）', function (dev, a, t, line) { return g(dev, line, 'ip arp inspection vlan'); });
    cmd('ios', CFG, 'udld enable', '全局开 UDLD（光口单向链路检测）', function (dev, a, t, line) { return g(dev, line); });
    cmd('ios', CFG, 'spanning-tree loopguard default', '全局开环路保护', function (dev, a, t, line) { return g(dev, line); });
    cmd('ios', CFG, 'port-channel load-balance <w>', '聚合负载分担方式', function (dev, a, t, line) { return g(dev, line, 'port-channel load-balance'); });
    cmd('all', CFG, 'ip name-server <rest>', 'DNS 服务器', function (dev, a, t, line) { return g(dev, line, 'ip name-server'); });
    cmd('all', CFG, 'ip host <w> <ip>', '本地主机名表', function (dev, a, t, line) { return g(dev, line, 'ip host ' + a[2]); });
    cmd('ios', CFG, 'ip ssh time-out <n>', 'SSH 认证超时', function (dev, a, t, line) { return g(dev, line, 'ip ssh time-out'); });
    cmd('ios', CFG, 'login block-for <n> attempts <n> within <n>', '登录失败锁定（防暴力破解）', function (dev, a, t, line) { return g(dev, line, 'login block-for'); });
    cmd('ios', CFG, 'monitor session <n> source interface <rest>', '端口镜像：源端口', function (dev, a, t, line) { return g(dev, line, 'monitor session ' + a[2] + ' source'); });
    cmd('ios', CFG, 'monitor session <n> destination interface <rest>', '端口镜像：目的端口（接抓包电脑）', function (dev, a, t, line) { return g(dev, line, 'monitor session ' + a[2] + ' destination'); });
    sub('ios', CFG, 'archive', 'arch', '(config-archive)', '配置归档', null, [['path <rest>', '归档路径', function () { return 'path'; }], ['write-memory', '保存时自动归档'], ['maximum <n>', '最多保留几份', function () { return 'maximum'; }], ['time-period <n>', '定时归档（分钟）', function () { return 'time-period'; }]]);
    cmd('ios', IFM, 'spanning-tree guard <w>', '根保护 root / 环路保护 loop', function (dev, a, t, line) { return ifl(dev, line, 'spanning-tree guard'); });
    cmd('ios', IFM, 'ip arp inspection trust', 'DAI 信任口（接上联 / DHCP 服务器）', function (dev, a, t, line) { return ifl(dev, line, line); });
    cmd('ios', IFM, 'ip verify source', 'IP 源防护（按 Snooping 绑定表放行）', function (dev, a, t, line) { return ifl(dev, line, line); });
    cmd('ios', IFM, 'udld port aggressive', '端口 UDLD 激进模式', function (dev, a, t, line) { return ifl(dev, line, 'udld port'); });
    cmd('ios', IFM, 'switchport protected', '保护口（同交换机保护口之间不互通）', function (dev, a, t, line) { return ifl(dev, line, line); });
    cmd('ios', IFM, 'power inline <w>', 'PoE 供电', function (dev, a, t, line) { return ifl(dev, line, 'power inline'); });
    cmd('ios', IFM, 'mls qos trust <w>', '信任报文的 QoS 标记', function (dev, a, t, line) { return ifl(dev, line, 'mls qos'); });
    cmd('ios', 'if,range,subif', 'service-policy <w> <w>', '在接口上应用 QoS 策略', function (dev, a, t, line) { return ifl(dev, line, 'service-policy ' + a[1]); });


    /* ---------- 2026-12-24 第十三批补充 ---------- */
    cmd('all', EX, 'show environment all', '查看电源、风扇、温度（全部）', function () {
      return ok(['FAN PS-1 is OK', 'FAN PS-2 is NOT PRESENT', 'Switch 1 FAN 1 is OK', 'Switch 1 FAN 2 is OK', 'Switch 1 FAN 3 is OK', 'Switch 1: SYSTEM TEMPERATURE is OK', 'Inlet Temperature Value: 30 Degree Celsius', 'Temperature State: GREEN', 'SW  PID                 Serial#     Status           Sys Pwr  PoE Pwr  Watts', '--  ------------------  ----------  ---------------  -------  -------  -----', '1A  PWR-C1-715WAC       DCB2101G0AB  OK              Good     Good     715', '1B  Not Present']);
    });
    cmd('ios', EX, 'show switch', '查看堆叠成员', function (dev) {
      return ok(['Switch/Stack Mac Address : ' + (dev._mac || '0011.2233.4400') + ' - Local Mac Address', 'Mac persistency wait time: Indefinite', '                                             H/W   Current', 'Switch#   Role    Mac Address     Priority Version  State', '-------------------------------------------------------------', '*1       Active   ' + (dev._mac || '0011.2233.4400') + '     1      V02     Ready', '// 模拟器单机运行，堆叠只显示本机']);
    });
    cmd('ios', EX, 'show boot', '查看启动文件', function () {
      return ok(['BOOT variable = flash:packages.conf;', 'CONFIG_FILE variable does not exist', 'BAUD variable = 9600', 'ENABLE_BREAK variable = yes', 'MANUAL_BOOT variable = no']);
    });
    cmd('all', EX, 'terminal length <n>', '一屏显示行数（0 为不分页）', function () { return ok([]); });
    cmd('all', EX, 'terminal width <n>', '一行显示宽度', function () { return ok([]); });
    cmd('ios', IFM, 'lldp <w>', '端口 LLDP 收发（transmit / receive）', function (dev, a, t, line) { return ifl(dev, line, line); });
    cmd('ios', IFM, 'cdp enable', '端口开启 CDP', function (dev, a, t, line) { return ifl(dev, line, 'cdp enable'); });

    /* ---------- 路由器：配置 ---------- */
    var OSPF6 = [['router-id <ip>', 'Router ID', function () { return 'router-id'; }], ['area <rest>', '区域参数'], ['passive-interface <rest>', '静默接口'], ['default-information originate <rest>', '下发默认路由'], ['redistribute <rest>', '引入路由'], ['address-family ipv6 unicast', '进入 IPv6 地址族']];
    sub('ios', CFG, 'ipv6 router ospf <n>', 'o6', '(config-rtr)', 'OSPFv3（老写法）', null, OSPF6);
    sub('ios', CFG, 'router ospfv3 <n>', 'o3', '(config-router)', 'OSPFv3（新写法）', null, OSPF6);
    var cmName = sub('ios', CFG, 'class-map <rest>', 'cmap', '(config-cmap)', 'QoS 分类（match-any / match-all）', function (line) { return line.replace(/^class-map (?!match-)/, 'class-map match-all '); }, [['match <rest>', '匹配条件'], ['description <rest>', '描述', function () { return 'description'; }]]);
    var pmc = CX.xmode('pmapc');
    sub('ios', CFG, 'policy-map <w>', 'pmap', '(config-pmap)', 'QoS 策略', null, [['description <rest>', '描述', function () { return 'description'; }]]);
    cmd('ios', 'xm-pmap', 'class <w>', '策略里引用一个分类', function (dev, a, t, line) {
      var head = C(dev).xctx.head; CX.putSec(dev, head, 'class ' + a[1], ' ' + line);
      return CX.enterX(dev, 'pmapc', '(config-pmap-c)', { head: head, cls: a[1] }, true);
    });
    [['police <rest>', '限速'], ['set <rest>', '重新打标记'], ['bandwidth <rest>', '保证带宽'], ['priority <rest>', '低时延队列'], ['shape <rest>', '整形'], ['fair-queue', '公平队列'], ['drop', '丢弃']].forEach(function (s) {
      cmd('ios', pmc, s[0], s[1], function (dev, a, t, line) {
        var c = C(dev), list = X(dev).sec[c.xctx.head], key = 'class ' + c.xctx.cls, i = 0;
        for (; i < list.length; i++) if (list[i].k === key) break;
        var j = i + 1; while (j < list.length && /^  /.test(list[j].t)) j++;
        list.splice(j, 0, { k: key + '|' + line.split(' ')[0], t: '  ' + line });
        return ok([]);
      });
    });
    var VRFS = [['rd <w>', 'RD（路由区分符）', function () { return 'rd'; }], ['route-target <rest>', 'RT（路由目标）'], ['description <rest>', '描述', function () { return 'description'; }], ['address-family ipv4', 'IPv4 地址族'], ['exit-address-family', '退出地址族']];
    sub('ios', CFG, 'vrf definition <w>', 'vrfd', '(config-vrf)', 'VRF（新写法，多协议）', null, VRFS);
    sub('ios', CFG, 'ip vrf <w>', 'ipvrf', '(config-vrf)', 'VRF（老写法）', null, VRFS);
    var kc = CX.xmode('kck');
    sub('ios', CFG, 'key chain <w>', 'kc', '(config-keychain)', '密钥链（路由协议认证用）', null, []);
    cmd('ios', 'xm-kc', 'key <n>', '密钥编号', function (dev, a, t, line) { var head = C(dev).xctx.head; CX.putSec(dev, head, 'key ' + a[1], ' ' + line); return CX.enterX(dev, 'kck', '(config-keychain-key)', { head: head, key: a[1] }, true); });
    cmd('ios', kc, 'key-string <w>', '密钥内容', function (dev, a, t, line) { var c = C(dev); CX.putSec(dev, c.xctx.head, 'key ' + c.xctx.key + '|ks', '  ' + line); return ok([]); });
    cmd('ios', CFG, 'ip local pool <w> <ip> <ip>', '地址池（远程接入 VPN 用）', function (dev, a, t, line) { return g(dev, line, 'ip local pool ' + a[3]); });
    cmd('ios', CFG, 'aaa new-model', '启用 AAA', function (dev, a, t, line) { return g(dev, line); });
    cmd('ios', CFG, 'aaa authentication login <w> <rest>', '登录认证方法列表', function (dev, a, t, line) { return g(dev, line, 'aaa authentication login ' + a[3]); });
    cmd('ios', CFG, 'aaa authorization exec <w> <rest>', 'EXEC 授权方法列表', function (dev, a, t, line) { return g(dev, line, 'aaa authorization exec ' + a[3]); });
    cmd('ios', CFG, 'ip route vrf <w> <ip> <mask> <rest>', 'VRF 里的静态路由', function (dev, a, t, line) { return g(dev, line, line); });
    sub('all', CFG, 'object-group network <w>', 'ogn', '(config-network-object-group)', '地址对象组', null, [['host <ip>', '一个主机地址'], ['network-object <rest>', '网段或主机'], ['<ip> <mask>', '网段'], ['description <rest>', '描述', function () { return 'description'; }]]);
    sub('ios', CFG, 'zone security <w>', 'zone', '(config-sec-zone)', '区域防火墙（ZBF）安全区', null, [['description <rest>', '描述', function () { return 'description'; }]]);
    cmd('ios', IFR, 'ipv6 ospf <n> area <w>', '接口加入 OSPFv3', function (dev, a, t, line) { return ifl(dev, line, 'ipv6 ospf'); });
    cmd('ios', IFR, 'ospfv3 <n> ipv6 area <w>', '接口加入 OSPFv3（新写法）', function (dev, a, t, line) { return ifl(dev, line, 'ospfv3'); });
    cmd('ios', 'if,subif,svi', 'ip vrf forwarding <w>', '接口划进 VRF（会清掉接口地址）', function (dev, a, t, line) { ifl(dev, line, 'vrf forwarding'); return ok(['% Interface ' + CS.h.cName(dev, CX.curIfNames(dev)[0] || '') + ' IPv4 disabled and address(es) removed due to enabling VRF ' + a[3]]); });
    cmd('ios', 'if,subif,svi', 'vrf forwarding <w>', '接口划进 VRF（新写法）', function (dev, a, t, line) { ifl(dev, line, 'vrf forwarding'); return ok(['% Interface ' + CS.h.cName(dev, CX.curIfNames(dev)[0] || '') + ' IPv4 disabled and address(es) removed due to enabling VRF ' + a[2]]); });
    cmd('ios', IFR, 'ip nbar protocol-discovery', '开应用识别统计', function (dev, a, t, line) { return ifl(dev, line, line); });
    cmd('ios', IFR, 'ip verify unicast source reachable-via <w>', 'uRPF 防地址伪造', function (dev, a, t, line) { return ifl(dev, line, 'ip verify'); });
    cmd('ios', 'if,subif,svi', 'ip mtu <n>', 'IP MTU', function (dev, a, t, line) { var nm = dev.cisco && dev.cisco.ifName; if (nm) { var x = dev.xcfg || (dev.xcfg = {}); x.ospf = x.ospf || { imports: {}, defaultRoute: null, silent: [], areas: {}, ifc: {} }; x.ospf.ifc = x.ospf.ifc || {}; (x.ospf.ifc[nm] = x.ospf.ifc[nm] || {}).mtu = +a[2]; try { NE.recomputeOspf(); } catch (e) {} } return ifl(dev, line, 'ip mtu'); });
    cmd('ios', 'if,subif,svi', 'ip tcp adjust-mss <n>', '调整 TCP MSS（PPPoE / 隧道常用）', function (dev, a, t, line) { return ifl(dev, line, 'ip tcp'); });
    // ip ospf <进程> area <区域>：接口直接宣告进 OSPF —— 按接口地址折算成 network <地址> 0.0.0.0 area，转发效果和 network 宣告一样
    cmd('ios', 'if,subif,svi', 'ip ospf <n> area <w>', '接口直接宣告进 OSPF（等同 network 精确宣告这个口）', function (dev, a) {
      var name = CX.curIfNames(dev)[0], ip = null;
      var p = name && dev.ports.filter(function (x) { return x.name === name; })[0];
      if (p && p.ip) ip = p.ip;
      if (!ip && /^Vlanif(\d+)/.test(name || '')) { var v = (dev.vlanifs || []).filter(function (x) { return 'Vlanif' + x.vlanId === name; })[0]; ip = v && v.ip; }
      CX.putIf(dev, 'ip ospf', 'ip ospf ' + a[2] + ' area ' + a[4]);
      if (!ip) return ok(['// 已记下；接口配了 IP 地址后再敲一次，才会真正宣告']);
      var mode = C(dev).mode, ifn = C(dev).ifName, area = /^\d+$/.test(a[4]) ? a[4] : a[4];
      var r = CX.vrp(dev, ['ospf ' + a[2], 'area ' + area, 'network ' + ip + ' 0.0.0.0']);
      C(dev).mode = mode; C(dev).ifName = ifn;
      try { NE.recomputeOspf(); } catch (e) {}
      return ok([]);
    });

    /* ---------- 路由器：查看 ---------- */
    cmd('ios', EX, 'show ip route summary', '路由表统计', function (dev) {
      var cnt = {};
      (dev.routes || []).forEach(function (r) { var k = ({ Direct: 'connected', Static: 'static', OSPF: 'ospf 1', RIP: 'rip', BGP: 'bgp' })[r.proto] || String(r.proto).toLowerCase(); cnt[k] = (cnt[k] || 0) + 1; });
      var out = ['IP routing table name is default (0x0)', 'IP routing table maximum-paths is 32', 'Route Source    Networks    Subnets     Replicates  Overhead    Memory (bytes)'], tot = 0;
      Object.keys(cnt).forEach(function (k) { tot += cnt[k]; out.push(pad(k, 16) + pad('0', 12) + pad(String(cnt[k]), 12) + pad('0', 12) + pad(String(cnt[k] * 72), 12) + (cnt[k] * 216)); });
      out.push(pad('Total', 16) + pad('0', 12) + pad(String(tot), 12) + pad('0', 12) + pad(String(tot * 72), 12) + (tot * 216));
      return ok(out);
    });
    cmd('ios', EX, 'show ip ospf', '查看 OSPF 进程信息', function (dev) {
      if (!dev.ospf || !dev.ospf.enabled && !(dev.ospf.networks || []).length) return ok(['%OSPF: No router process 1']);
      var nb = (dev.ospfNeighbors || []).length;
      return ok([' Routing Process "ospf ' + (dev.ospf.pid || 1) + '" with ID ' + (dev.ospf.routerId || '0.0.0.0'), ' Start time: 00:00:12.345, Time elapsed: 01:02:03.456', ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ' Router is not originating router-LSAs with maximum metric', ' Initial SPF schedule delay 50 msecs', ' Number of areas in this router is 1. 1 normal 0 stub 0 nssa', '    Area BACKBONE(0)', '        Number of interfaces in this area is ' + Math.max(1, (dev.ospf.networks || []).length), '        Area has no authentication', '        SPF algorithm last executed 00:00:31.123 ago', ' Neighbors in FULL state: ' + nb]);
    });
    cmd('ios', EX, 'show ip ospf interface', '查看哪些接口跑 OSPF', function (dev) { var o = run(dev, 'show ip ospf interface brief'); return ok(o.length ? o : ['%OSPF: No router process']); });
    cmd('ios', EX, 'show ipv6 ospf neighbor', '查看 OSPFv3 邻居', function () { return ok(['', 'OSPFv3 Router with ID (0.0.0.0) (Process ID 1)', '', 'Neighbor ID     Pri   State           Dead Time   Interface ID    Interface', '// 模拟器只记 OSPFv3 配置，不建 IPv6 邻居']); });
    cmd('ios', EX, 'show ip bgp neighbors', '查看 BGP 邻居详情', function (dev) {
      var o = run(dev, 'show ip bgp summary'), out = [];
      o.forEach(function (l) { var m = /^(\d+\.\d+\.\d+\.\d+)\s+4\s+(\d+)\s.*\s(\S+)$/.exec(l); if (m) out.push('BGP neighbor is ' + m[1] + ',  remote AS ' + m[2] + ', ' + (/^\d+$/.test(m[3]) ? 'external link' : 'external link'), '  BGP version 4, remote router ID ' + m[1], '  BGP state = ' + (/^\d+$/.test(m[3]) ? 'Established, up for 00:05:12' : 'Idle'), ''); });
      return ok(out.length ? out : ['// 还没有 BGP 邻居']);
    });
    cmd('ios', EX, 'show route-map', '查看路由策略', function (dev) {
      var out = [];
      rc(dev).forEach(function (l) { var m = /^route-map (\S+) (permit|deny) (\d+)/.exec(l); if (m) out.push('route-map ' + m[1] + ', ' + m[2] + ', sequence ' + m[3], '  Match clauses:'); else if (/^ match /.test(l) && out.length) out.push('    ' + l.trim().replace(/^match /, '')); else if (/^ set /.test(l) && out.length) out.push('  Set clauses:', '    ' + l.trim().replace(/^set /, '')); });
      return ok(out.length ? out : ['// 还没有 route-map']);
    });
    cmd('ios', EX, 'show ip prefix-list', '查看前缀列表', function (dev) {
      var by = {};
      rc(dev).forEach(function (l) { var m = /^ip prefix-list (\S+) (seq \d+ )?(.+)$/.exec(l); if (m) (by[m[1]] = by[m[1]] || []).push('   ' + (m[2] || '') + m[3]); });
      var out = []; Object.keys(by).forEach(function (k) { out.push('ip prefix-list ' + k + ': ' + by[k].length + ' entries'); out = out.concat(by[k]); });
      return ok(out.length ? out : ['// 还没有前缀列表']);
    });
    cmd('ios', EX, 'show ip sla statistics', '查看 IP SLA 探测结果', function (dev) {
      var sla = X(dev).sla || {}, out = ['IPSLAs Latest Operation Statistics', ''];
      Object.keys(sla).forEach(function (id) {
        var t = sla[id].target, okr = false;
        try { okr = t && (CS.execute(dev, 'ping ' + t).lines || []).join(' ').indexOf('!') >= 0; } catch (e) {}
        out.push('IPSLA operation id: ' + id, '        Latest RTT: ' + (okr ? '1 milliseconds' : 'NoConnection/Busy/Timeout'), 'Latest operation start time: ' + new Date().toTimeString().slice(0, 8), 'Latest operation return code: ' + (okr ? 'OK' : 'Timeout'), 'Number of successes: ' + (okr ? 5 : 0), 'Number of failures: ' + (okr ? 0 : 5), '');
      });
      return ok(out.length > 2 ? out : ['// 还没配 IP SLA']);
    });
    cmd('ios', EX, 'show track', '查看 Track 状态', function (dev) {
      var out = [];
      rc(dev).forEach(function (l) { var m = /^track (\d+) ip sla (\d+)/.exec(l); if (m) out.push('Track ' + m[1], '  IP SLA ' + m[2] + ' state', '  State is Up', '    1 change, last change 00:03:21', ''); });
      return ok(out.length ? out : ['// 还没配 track']);
    });
    cmd('ios', EX, 'show policy-map interface', '查看接口上 QoS 策略的命中统计', function (dev) {
      var out = [];
      rc(dev).forEach(function (l, i, arr) { if (/^interface /.test(l)) out.cur = l.slice(10); var m = /^ service-policy (input|output) (\S+)/.exec(l); if (m) out.push(' ' + out.cur, '', '  Service-policy ' + m[1] + ': ' + m[2], '', '    Class-map: class-default (match-any)', '      0 packets, 0 bytes', '      5 minute offered rate 0000 bps, drop rate 0000 bps', '      Match: any', ''); });
      return ok(out.length ? out : ['// 没有接口应用 service-policy']);
    });
    cmd('ios', EX, 'show ip vrf', '查看 VRF', function (dev) {
      var out = ['  Name                             Default RD            Interfaces'], cur = null, rd = {}, ifs = {};
      rc(dev).forEach(function (l) {
        var m = /^(?:ip vrf|vrf definition) (\S+)/.exec(l); if (m) { cur = m[1]; rd[cur] = rd[cur] || '<not set>'; return; }
        m = /^ rd (\S+)/.exec(l); if (m && cur) rd[cur] = m[1];
        if (/^interface /.test(l)) cur = null, out.ifn = l.slice(10);
        m = /^ (?:ip )?vrf forwarding (\S+)/.exec(l); if (m) (ifs[m[1]] = ifs[m[1]] || []).push(String(out.ifn).replace(/^GigabitEthernet/, 'Gi'));
      });
      Object.keys(rd).forEach(function (v) { out.push('  ' + pad(v, 33) + pad(rd[v], 22) + (ifs[v] || []).join(' ')); });
      return ok(Object.keys(rd).length ? out : ['// 还没有 VRF']);
    });
    cmd('ios', EX, 'show ip route vrf <w>', '查看 VRF 路由表', function (dev, a) {
      var out = ['', 'Routing Table: ' + a[4], 'Codes: L - local, C - connected, S - static, R - RIP, O - OSPF, B - BGP', '', 'Gateway of last resort is not set', ''];
      rc(dev).forEach(function (l) { var m = new RegExp('^ip route vrf ' + a[4] + ' (\\S+) (\\S+) (\\S+)').exec(l); if (m) out.push('S        ' + m[1] + '/' + NE.maskToPrefix(m[2]) + ' [1/0] via ' + m[3]); });
      return ok(out);
    });
    cmd('ios', EX, 'show crypto map', '查看 IPsec crypto map', function (dev) {
      var out = [], cur = null;
      rc(dev).forEach(function (l) { var m = /^crypto map (\S+) (\d+) ipsec-isakmp/.exec(l); if (m) { cur = m; out.push('Crypto Map IPv4 "' + m[1] + '" ' + m[2] + ' ipsec-isakmp'); } else if (cur && /^ set peer (\S+)/.test(l)) out.push('        Peer = ' + /^ set peer (\S+)/.exec(l)[1]); else if (cur && /^ match address (\S+)/.test(l)) out.push('        Extended IP access list ' + /^ match address (\S+)/.exec(l)[1]); else if (cur && /^ set transform-set (\S+)/.test(l)) out.push('        Transform sets={ ' + /^ set transform-set (\S+)/.exec(l)[1] + ':  { esp-aes esp-sha-hmac  } , }'); else if (!/^ /.test(l)) cur = null; });
      return ok(out.length ? out : ['// 还没有 crypto map']);
    });
    cmd('ios', EX, 'show ip nat translations verbose', '查看 NAT 转换表（详细）', function (dev) {
      var o = run(dev, 'show ip nat translations');
      return ok(o.concat(o.length > 1 ? ['    create 00:01:12, use 00:00:03 timeout:86400000, left 23:58:47, Map-Id(In): 1', '    flags: none, use_count: 0, entry-id: 1, lc_entries: 0'] : []));
    });
    cmd('all', EX, 'show interfaces description', '查看各口状态和描述', function (dev) {
      var desc = {}, cur = null;
      rc(dev).forEach(function (l) { var m = /^interface (\S+)/.exec(l); if (m) cur = m[1]; else if (cur && /^ description (.+)/.test(l)) desc[cur] = /^ description (.+)/.exec(l)[1]; });
      var out = ['Interface                      Status         Protocol Description'];
      dev.ports.filter(function (p) { return !p.virtual || /^Loop/i.test(p.name); }).forEach(function (p) {
        var n = CS.h.cName(dev, p.name), up = p.cableId && !p.shutdown;
        out.push(pad(n.replace(/^GigabitEthernet/, 'Gi').replace(/^TenGigabitEthernet/, 'Te'), 31) + pad(p.shutdown ? 'admin down' : up ? 'up' : 'down', 15) + pad(up ? 'up' : 'down', 9) + (desc[n] || ''));
      });
      return ok(out);
    });
    cmd('ios', EX, 'show archive', '查看配置归档', function (dev) {
      var on = rc(dev).some(function (l) { return /^archive$/.test(l); });
      return ok(on ? ['The maximum archive configurations allowed is 10.', 'There are currently 1 archive configurations saved.', 'The next archive file will be named flash:/archive-2', ' Archive #  Name', '   1        flash:/archive-1 <- Most Recent'] : ['Archive feature not enabled']);
    });

    /* ---------- ASA ---------- */
    var AV = 'user,priv,config';
    cmd('asa', AV, 'show interface', '查看接口（ASA）', function (dev) { var o = run(dev, 'show interface ip brief'); return ok(o); });
    ['access-list', 'nat', 'object', 'object-group', 'route', 'interface', 'logging'].forEach(function (k) {
      cmd('asa', AV, 'show running-config ' + k, '只看 ' + k + ' 部分配置', function (dev) {
        var re = new RegExp('^' + k.replace('-', '\\-') + '\\b'), out = [], on = false;
        rc(dev).forEach(function (l) { if (!/^ /.test(l)) on = re.test(l); if (on) out.push(l); });
        return ok(out);
      });
    });
    cmd('asa', AV, 'show asp drop', '查看防火墙丢包原因统计', function () { return ok(['', 'Frame drop:', '  Flow is denied by configured rule (acl-drop)                               ' + 12, '  No route to host (no-route)                                                 0', '', 'Last clearing: Never', '', 'Flow drop:', '  NAT failed (nat-failed)                                                     0']); });
    cmd('asa', AV, 'show local-host', '查看经过防火墙的主机', function () { return ok(['Interface inside: 0 active, 0 maximum active', 'Interface outside: 0 active, 0 maximum active']); });
    cmd('asa', AV, 'packet-tracer input <w> <w> <ip> <n> <ip> <n>', '模拟一个报文穿过防火墙（看每一步放行还是丢弃）', function (dev, a) {
      var src = a[4], dst = a[6], acl = null;
      try { var x = NE.checkAcl ? NE.checkAcl(dev, src, dst, null, null) : null; if (x) acl = x; } catch (e) {}
      var route = (dev.routes || []).some(function (r) { return NE.ipInNet ? NE.ipInNet(dst, r.dest, r.mask) : true; });
      var res = !route ? 'drop' : acl ? 'drop' : 'allow';
      return ok(['Phase: 1', 'Type: ROUTE-LOOKUP', 'Subtype: Resolve Egress Interface', 'Result: ' + (route ? 'ALLOW' : 'DROP'), 'Config:', 'Additional Information:', route ? 'Found next-hop using egress ifc' : 'No route to host', '',
        'Phase: 2', 'Type: ACCESS-LIST', 'Subtype: log', 'Result: ' + (acl ? 'DROP' : 'ALLOW'), '', 'Result:', 'input-interface: ' + a[2], 'input-status: up', 'Action: ' + res + (res === 'drop' ? '\nDrop-reason: ' + (route ? '(acl-drop) Flow is denied by configured rule' : '(no-route) No route to host') : '')]);
    });
    cmd('asa', 'config', 'same-security-traffic permit <w>', '允许同安全级别接口之间 / 同接口进出的流量', function (dev, a, t, line) { return g(dev, line, line); });
    cmd('asa', 'config', 'logging buffered <w>', '日志缓冲级别', function (dev, a, t, line) { return g(dev, line, 'logging buffered'); });
    cmd('asa', 'config', 'snmp-server community <w>', 'SNMP 团体名（ASA）', function (dev, a, t, line) { return g(dev, line, 'snmp-server community'); });
    cmd('asa', AV, 'clear xlate', '清空 NAT 转换表', function () { return ok([]); });
    cmd('asa', AV, 'clear conn all', '清空所有连接', function () { return ok(['0 connection(s) deleted.']); });
    cmd('asa', 'if', 'ip address dhcp setroute', '接口用 DHCP 取地址并装默认路由', function (dev, a, t, line) { return ifl(dev, line, 'ip address'); });
  })();

  /* ============================== 华为 / H3C（共用 VRP 落地） ============================== */
  if (VX && VX.cmd) (function () {
    var cmd = VX.cmd, ok = VX.ok, err = VX.err, X = VX.X;
    var SYS = ['sys'], IFV = ['if', 'vlanif', 'trunk', 'subif', 'pg'];
    function isH3C(dev) { return dev.vendor === 'H3C'; }
    function rcfg(dev) { return (NE.runningConfig ? NE.runningConfig(dev) : []) || []; }
    function g(dev, line, key) { VX.putG(dev, key || line, line); return ok([]); }
    function ifl(dev, line, key) {
      var n = VX.curIfName(dev); if (!n) return err('text', 'The interface does not exist.');
      VX.putIf(dev, n, key || line, line); return ok([]);
    }
    // 通用块视图：进入后按 subs 的正则记进本块
    function block(re, id, labelFn, headFn, subs, order) {
      cmd(SYS, re, function (dev, m, line) {
        var name = id + '|' + line;
        VX.blk(dev, name, headFn ? headFn(m, line) : line, order || 60);
        return VX.enterX(dev, id, labelFn(m, dev), { blk: name });
      });
      (subs || []).forEach(function (s) {
        cmd([id], s[0], function (dev, m, line) {
          var b = X(dev).blk[dev.cli.xctx.blk]; VX.put(b.sub, s[1] ? s[1](m, line) : line, line); return ok([]);
        });
      });
    }

    /* ---------- 查看 ---------- */
    cmd('*', /^display ssh server status$/i, function (dev) {
      var on = rcfg(dev).some(function (l) { return /^ ?stelnet server enable|^ ?ssh server enable/.test(l); });
      var port = '22'; rcfg(dev).forEach(function (l) { var m = /^ ?ssh server port (\d+)/.exec(l); if (m) port = m[1]; });
      return ok([' SSH version                         :2.0', ' SSH connection timeout              :60 seconds', ' SSH server key generating interval  :0 hours', ' SSH authentication retries          :3 times', ' SFTP server                         :Disable', ' Stelnet server                      :' + (on ? 'Enable' : 'Disable'), ' Scp server                          :Disable', ' SSH server source                   :0.0.0.0', ' SSH server port                     :' + port]);
    });
    cmd('*', /^display snmp-agent community$/i, function (dev) {
      var out = [];
      rcfg(dev).forEach(function (l) { var m = /^ ?snmp-agent community (read|write) (?:cipher )?(\S+)/.exec(l); if (m) out.push('   Community name:' + m[2], '       Group name:' + m[2], '       Storage-type: nonVolatile', ''); });
      return ok(out.length ? out : ['   No community is configured.']);
    });
    cmd('*', /^display ospfv3( \d+)? peer$/i, function (dev) {
      return ok(['OSPFv3 Process (' + ((dev.xcfg && dev.xcfg.ospf6) || 1) + ')', ' OSPFv3 Area (0.0.0.0)', ' Neighbor ID     Pri  State            Dead Time Interface            Instance ID', '// 模拟器只记 OSPFv3 配置，不建 IPv6 邻居']);
    });
    cmd('*', /^display traffic policy applied-record( \S+)?$/i, function (dev) {
      var out = [], cur = null;
      rcfg(dev).forEach(function (l) { var m = /^interface (\S+)/.exec(l); if (m) cur = m[1]; m = /^ traffic-policy (\S+) (inbound|outbound)/.exec(l); if (m) out.push('-------------------------------------------------', '  Policy Name:   ' + m[1], '  Policy Index:  0', '     Classifier:c1     Behavior:b1', '-------------------------------------------------', ' *interface ' + cur, '    traffic-policy ' + m[1] + ' ' + m[2], '      slot 0    :  success', '-------------------------------------------------'); });
      return ok(out.length ? out : ['Info: There is no applied-record.']);
    });
    cmd('*', /^display nqa results( .*)?$/i, function (dev) {
      var b = Object.keys(X(dev).blk).filter(function (k) { return /^nqa\|/.test(k); });
      if (!b.length) return ok(['Info: There is no test instance.']);
      return ok(b.map(function (k) { return ' NQA entry(' + X(dev).blk[k].head.replace(/^nqa (test-instance|entry) /, '').replace(' ', ', ') + ') :testflag is inactive ,testtype is icmp'; }).concat(['  1 . Test 1 result   The test is finished', '   Send operation times: 3              Receive response times: 3', '   Completion:success                   RTD OverThresholds number: 0', '   Min/Max/Average Completion Time: 1/3/2']));
    });
    cmd('*', /^display startup$/i, function (dev) {
      // H3C Comware 7 原文（H3C 配置文件管理命令参考 display startup 示例）
      if (isH3C(dev)) return ok([' Current startup saved-configuration file: ' + (dev.bootFile ? 'flash:/' + dev.bootFile : 'NULL'), ' Next main startup saved-configuration file: ' + (dev.nextStartup ? 'flash:/' + dev.nextStartup : 'NULL'), ' Next backup startup saved-configuration file: ' + (dev.nextBackup ? 'flash:/' + dev.nextBackup : 'NULL')]);
      return ok(['MainBoard:', '  Configured startup system software:        flash:/' + (isH3C(dev) ? 'S5130EI-CMW710-R3208P08.ipe' : dev.model.replace(/\W/g, '') + '-V200R010C10SPC500.cc'), '  Startup system software:                   flash:/' + (isH3C(dev) ? 'S5130EI-CMW710-R3208P08.ipe' : dev.model.replace(/\W/g, '') + '-V200R010C10SPC500.cc'), '  Next startup system software:              flash:/' + (isH3C(dev) ? 'S5130EI-CMW710-R3208P08.ipe' : dev.model.replace(/\W/g, '') + '-V200R010C10SPC500.cc'), '  Startup saved-configuration file:          ' + (dev.bootFile ? 'flash:/' + dev.bootFile : 'NULL'), '  Next startup saved-configuration file:     ' + (dev.nextStartup ? 'flash:/' + dev.nextStartup : 'NULL'), '  Startup paf file:                          default', '  Startup patch package:                     NULL']);
    });
    cmd('*', /^display patch-information$/i, function () { return ok(['Info: No patch exists.', 'The state of the patch state file is: Idle', 'The current state is: Idle']); });
    cmd('*', /^compare configuration$/i, function (dev) {
      var saved = dev.__saved || null;
      if (!saved) return ok(['Warning: The current configuration is not the same as the next startup configuration file. There may be several differences, and the following are some configurations beginning from the first:', '// 还没保存过（save），下次启动会丢配置']);
      return ok(saved === rcfg(dev).join('\n') ? ['Info: The current configuration is the same as the next startup configuration file.'] : ['Warning: The current configuration is not the same as the next startup configuration file.']);
    });
    cmd('*', /^display ip vpn-instance( verbose)?$/i, function (dev) {
      var v = Object.keys(X(dev).blk).filter(function (k) { return /^vpn\|/.test(k); }).map(function (k) { var b = X(dev).blk[k]; var rd = (b.sub.filter(function (e) { return /^route-distinguisher/.test(e.t); })[0] || {}).t || ''; return '  ' + pad(b.head.split(' ')[2], 26) + pad(rd.split(' ')[1] || '', 25) + 'IPv4'; });
      return ok([' Total VPN-Instances configured : ' + v.length, '', '  VPN-Instance Name               RD                    Address-family'].concat(v));
    });
    cmd('*', /^display ip routing-table vpn-instance (\S+)$/i, function (dev, m) { return ok(['Route Flags: R - relay, D - download to fib', '------------------------------------------------------------------------------', 'Routing Tables: ' + m[1], '         Destinations : 0        Routes : 0', '// 模拟器只记 VPN 实例配置，VPN 路由不单独计算']); });
    cmd('*', /^display memory(-usage)?$/i, function (dev) {
      return ok(isH3C(dev) ? ['Memory statistics are measured in KB:', 'Slot 1:', '             Total      Used      Free    Shared   Buffers    Cached   FreeRatio', 'Mem:       1007888    463704    544184         0      2232    154640       54.0%'] : ['Memory utilization statistics at ' + new Date().toISOString().slice(0, 19).replace('T', ' ') + '+08:00', 'System Total Memory Is: 1048576000 bytes', 'Total Memory Used Is: 322961408 bytes', 'Memory Using Percentage Is: 30%']);
    });
    cmd('*', /^display nat-policy( rule all)?$/i, function (dev) {
      var out = []; rcfg(dev).forEach(function (l, i, a) { if (/^nat-policy$/.test(l)) out.push('nat-policy'); else if (out.length && /^ /.test(l)) out.push(l); });
      return ok(out.length ? ['Total:' + out.filter(function (l) { return /rule name/.test(l); }).length].concat(out) : ['Total:0']);
    });
    cmd('*', /^display firewall session table( verbose)?$/i, function () { return ok(['Current Total Sessions : 0']); });
    cmd('*', /^display security-policy rule all$/i, function (dev) {
      // 真机格式（USG6000 display security-policy rule all）：动作取规则自己的 action，缺省规则 default 动作 deny，前后有分隔线
      var bar = ' ' + new Array(80).join('-'), pols = dev.securityPolicies || [];
      var out = [' Total:' + (pols.length + 1), ' RULE ID  RULE NAME                         STATE      ACTION       HITTED', bar];
      pols.forEach(function (r, k) { out.push(' ' + pad(String(k + 1), 9) + pad(r.name, 34) + pad(r.disabled ? 'disable' : 'enable', 11) + pad(r.action || 'permit', 13) + (r.hits || 0)); });
      out.push(' ' + pad('0', 9) + pad('default', 34) + pad('enable', 11) + pad('deny', 13) + '0', bar);
      return ok(out);
    });
    cmd('*', /^reset arp( dynamic| all)?$/i, function (dev) { (dev.arp || []).length = 0; return ok([]); });

    /* ---------- 系统视图：配置块 ---------- */
    block(/^ospfv3( \d+)?$/i, 'o6', function (m) { return 'ospfv3-' + ((m[1] || ' 1').trim()); }, function (m) { return 'ospfv3 ' + ((m[1] || ' 1').trim()); },
      [[/^router-id \S+$/i, function () { return 'router-id'; }], [/^area \S+$/i], [/^import-route .+$/i], [/^silent-interface .+$/i], [/^default-route-advertise.*$/i, function () { return 'default-route-advertise'; }]]);
    block(/^traffic classifier (\S+)( operator (and|or))?$/i, 'tc', function (m) { return 'classifier-' + m[1]; }, function (m) { return 'traffic classifier ' + m[1] + ' operator ' + (m[3] || 'or'); },
      [[/^if-match .+$/i]]);
    block(/^traffic behavior (\S+)$/i, 'tb', function (m) { return 'behavior-' + m[1]; }, null,
      [[/^(permit|deny)$/i, function () { return 'action'; }], [/^car cir \d+.*$/i, function () { return 'car'; }], [/^remark .+$/i], [/^redirect .+$/i, function () { return 'redirect'; }], [/^statistic enable$/i], [/^accounting packet$/i]]);
    block(/^traffic policy (\S+)$/i, 'tp', function (m) { return 'trafficpolicy-' + m[1]; }, null, [[/^classifier \S+ behavior \S+.*$/i]]);
    block(/^qos policy (\S+)$/i, 'tp', function (m) { return 'qospolicy-' + m[1]; }, null, [[/^classifier \S+ behavior \S+.*$/i]]);
    block(/^nqa (test-instance|entry) (\S+) (\S+)$/i, 'nqa', function (m) { return 'nqa-' + m[2] + '-' + m[3]; }, null,
      [[/^test-type \S+$/i, function () { return 'test-type'; }], [/^type \S+$/i, function () { return 'type'; }], [/^destination-address (ipv4 )?\S+$/i, function () { return 'dst'; }], [/^frequency \d+$/i, function () { return 'frequency'; }], [/^start now$/i, function () { return 'start'; }], [/^probe-count \d+$/i], [/^interval seconds \d+$/i]]);
    block(/^ip vpn-instance (\S+)$/i, 'vpn', function (m) { return 'vpn-instance-' + m[1]; }, null,
      [[/^route-distinguisher \S+$/i, function () { return 'route-distinguisher'; }], [/^vpn-target .+$/i], [/^description .+$/i, function () { return 'description'; }]]);
    // ipv4-family：进入地址族子视图，RD / VPN-Target 缩进两格记在本块里
    cmd(['vpn'], /^ipv4-family$/i, function (dev, m, line) {
      var bn = dev.cli.xctx.blk, b = X(dev).blk[bn]; VX.put(b.sub, 'ipv4-family', 'ipv4-family');
      return VX.enterX(dev, 'vpnaf', dev.cli.xlabel + '-af-ipv4', { blk: bn });
    });
    cmd(['vpnaf'], /^(route-distinguisher \S+|vpn-target .+)$/i, function (dev, m, line) {
      var b = X(dev).blk[dev.cli.xctx.blk], key = 'af|' + (/^route/i.test(line) ? 'rd' : line), i = b.sub.map(function (e) { return e.k; }).indexOf('ipv4-family');
      var at = b.sub.map(function (e) { return e.k; }).indexOf(key);
      if (at >= 0) b.sub[at].t = '  ' + line; else b.sub.splice(i + 1, 0, { k: key, t: '  ' + line });
      return ok([]);
    });
    block(/^ip address-set (\S+) type (object|group)$/i, 'aset', function (m) { return 'object-address-set-' + m[1]; }, null, [[/^address( \d+)? .+$/i], [/^description .+$/i, function () { return 'description'; }]], 30);
    block(/^ip service-set (\S+) type (object|group)$/i, 'sset', function (m) { return 'object-service-set-' + m[1]; }, null, [[/^service( \d+)? .+$/i], [/^description .+$/i, function () { return 'description'; }]], 30);
    block(/^bfd$/i, 'bfdg', function () { return 'bfd'; }, null, [[/^.+$/i]], 20);
    block(/^bfd (\S+) bind peer-ip (\S+)( .*)?$/i, 'bfds', function (m) { return 'bfd-session-' + m[1]; }, null, [[/^discriminator (local|remote) \d+$/i, function (m) { return 'disc ' + m[1]; }], [/^commit$/i], [/^min-(tx|rx)-interval \d+$/i]], 25);

    /* ---------- 系统视图：单行 ---------- */
    cmd(SYS, /^ssh server port (\d+)$/i, function (dev, m, line) { return g(dev, line, 'ssh server port'); });
    cmd(SYS, /^firewall defend (syn-flood|udp-flood|icmp-flood|land|smurf|ping-of-death|teardrop) enable$/i, function (dev, m, line) { return g(dev, line, line); });
    cmd(SYS, /^link-aggregation global load-sharing mode .+$/i, function (dev, m, line) { return g(dev, line, 'link-aggregation global load-sharing'); });
    cmd(SYS, /^bfd session init-mode (active|passive)$/i, function (dev, m, line) { return g(dev, line, 'bfd session init-mode'); });

    /* ---------- 接口视图 ---------- */
    cmd(IFV, /^ipv6 address auto (link-local|global)$/i, function (dev, m, line) { return ifl(dev, line, 'ipv6 address auto ' + m[1]); });

    cmd('*', /^display ip interface$/i, function (dev) {
      var out = [], H = isH3C(dev);
      function one(name, up, ip, mask) {
        var m = Number(mask) || 24, b = ip.split('.').map(Number), n = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0, bc = (n | (m >= 32 ? 0 : (0xffffffff >>> m))) >>> 0;
        var bcs = [bc >>> 24, (bc >>> 16) & 255, (bc >>> 8) & 255, bc & 255].join('.');
        out.push(name + ' current state : ' + (up ? 'UP' : 'DOWN'), 'Line protocol current state : ' + (up ? 'UP' : 'DOWN'), 'The Maximum Transmit Unit : 1500 bytes', 'input packets : 0, bytes : 0, multicasts : 0', 'output packets : 0, bytes : 0, multicasts : 0', 'Directed-broadcast packets:', ' received packets:            0, sent packets:              0', 'Internet Address is ' + ip + '/' + m, 'Broadcast address : ' + bcs, 'TTL being 1 packet number:            0', 'TTL invalid packet number:            0', 'ICMP packet input number:             0', '');
      }
      (dev.ports || []).forEach(function (pt) { if (pt.ip) one(pt.name, !pt.shutdown && !!pt.cableId, pt.ip, pt.mask); });
      (dev.vlanifs || []).forEach(function (v) { if (v.ip) one((H ? 'Vlan-interface' : 'Vlanif') + v.vlanId, v.enabled !== false, v.ip, v.mask); });
      return ok(out.length ? out : ['Info: No IP address is configured on any interface.']);
    });
    cmd('*', /^display port trunk$/i, function (dev) {
      if (!isH3C(dev)) return err('text', 'Unrecognized command');
      // Comware 7 格式：接口简写、PVID、放行 VLAN 用逗号分隔，连续号写 a to b
      var ab = function (n) { return String(n).replace(/^GigabitEthernet/, 'GE').replace(/^Ten-GigabitEthernet/, 'XGE').replace(/^Bridge-Aggregation/, 'BAGG').replace(/^Eth-Trunk/, 'BAGG'); };
      var rg = function (arr) { var v = arr.map(Number).sort(function (a, b) { return a - b; }), o = []; for (var i = 0; i < v.length;) { var j = i; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; o.push(j > i ? v[i] + ' to ' + v[j] : String(v[i])); i = j + 1; } return o.join(', '); };
      var out = [pad('Interface', 27) + pad('PVID', 6) + 'VLAN Passing'];
      (dev.ports || []).forEach(function (p) { if (p.mode !== 'trunk') return; out.push(pad(ab(p.name), 27) + pad(p.vlan || 1, 6) + (p.allowedVlans === 'all' ? '1 to 4094' : rg(p.allowedVlans || []) || 'none')); });
      return ok(out);
    });
    /* ---------- 2026-12-24 第十三批补充 ---------- */
    cmd('*', /^display elabel( brief)?$/i, function (dev) {
      return ok(['[Slot_0]', '/$[Board Integration Version]', '/$BoardIntegrationVersion=3.0', '[Board Properties]', 'BoardType=' + dev.model, 'BarCode=2102' + String(dev.id).replace(/\D/g, '').padStart(8, '3'), 'Item=02350DQP', 'Description=' + dev.model + ' Mainboard', 'Manufactured=2025-06-18', 'VendorName=' + (isH3C(dev) ? 'H3C' : 'Huawei')]);
    });
    cmd('*', /^display alarm (active|history)( .*)?$/i, function () { return ok(['A/B/C/D/E/F/G/H/I/J', 'A=Sequence, B=RootKindFlag(Independent|RootCause|nonRootCause)', 'C=Generating time, D=Clearing time', '---------------------------------------------------------------------', 'Info: No alarm is found.']); });
    cmd('*', /^display trapbuffer( size \d+)?$/i, function () { return ok(['Trapping buffer configuration and contents : enabled', 'Allowed max buffer size : 1024', 'Actual buffer size : 256', 'Channel number : 3 , Channel name : trapbuffer', 'Dropped messages : 0', 'Overwritten messages : 0', 'Current messages : 0']); });
    cmd('*', /^display interface description$/i, function (dev) {
      var out = ['PHY: Physical', '*down: administratively down', '(l): loopback', '(s): spoofing', 'Interface                     PHY     Protocol Description'];
      (dev.ports || []).forEach(function (pt) { var nm = pt.name || pt.id; if (!nm) return; out.push(pad(nm, 30) + pad(pt.shutdown ? '*down' : (pt.peer || pt.cable ? 'up' : 'down'), 8) + pad(pt.shutdown ? 'down' : (pt.peer || pt.cable ? 'up' : 'down'), 9) + (pt.desc || pt.description || '')); });
      return ok(out);
    });
    cmd('*', /^display tcp status$/i, function (dev) {
      var on = rcfg(dev).some(function (l) { return /telnet server enable/.test(l); });
      return ok(['TCPCB    Tid/Soid  Local Add:port        Foreign Add:port      VPNID  State'].concat(on ? ['3a0a8e64 6  /1     0.0.0.0:23            0.0.0.0:0             23553  Listening'] : []));
    });
    cmd('*', /^display ssh server session$/i, function () { return ok(['Info: No SSH server session is established.']); });
    cmd(SYS, /^port-isolate mode (all|l2)$/i, function (dev, m, line) { return g(dev, line, 'port-isolate mode'); });
    cmd(SYS, /^arp anti-attack rate-limit enable$/i, function (dev, m, line) { return g(dev, line, line); });
    cmd(IFV, /^flow-control$/i, function (dev, m, line) { return ifl(dev, line, 'flow-control'); });
    cmd('*', /^display irf( configuration| topology)?$/i, function (dev) {
      if (!isH3C(dev)) return err('text', 'Unrecognized command');
      return ok(['MemberID    Role    Priority  CPU-Mac         Description', ' *+1        Master  1         ' + (dev._mac || '00e0-fc00-0001') + '  ---', '--------------------------------------------------', ' * indicates the device is the master.', ' + indicates the device through which the user logs in.', '', ' The bridge MAC of the IRF is: ' + (dev._mac || '00e0-fc00-0001'), ' Auto upgrade                : yes', ' Mac persistent              : 6 min', ' Domain ID                   : 0']);
    });
    cmd('*', /^display boot-loader$/i, function (dev) {
      var f = isH3C(dev) ? 'S5130EI-CMW710-R3208P08.ipe' : dev.model.replace(/\W/g, '') + '-V200R010C10SPC500.cc';
      return ok(['Software images on slot 1:', 'Current software images:', '  flash:/' + f, 'Main startup software images:', '  flash:/' + f, 'Backup startup software images:', '  None']);
    });
    cmd('*', /^display dhcp server free-ip( pool \S+)?$/i, function (dev) {
      var out = [];
      rcfg(dev).forEach(function (l) { var m = /^ ?network (\d+\.\d+\.\d+)\.\d+ mask (\S+)/.exec(l); if (m) out.push(' IP range from ' + m[1] + '.1 to ' + m[1] + '.254'); });
      return ok(out.length ? out : [' No free IP address.']);
    });
    cmd(SYS, /^header (motd|login|shell|incoming) (.+)$/i, function (dev, m, line) { return g(dev, line, 'header ' + m[1].toLowerCase()); });
    cmd(IFV, /^ospfv3 (\d+) area (\S+)( instance \d+)?$/i, function (dev, m, line) { return ifl(dev, line, 'ospfv3'); });
    cmd(IFV, /^qos car (inbound|outbound) cir \d+( .*)?$/i, function (dev, m, line) { return ifl(dev, line, 'qos car ' + m[1]); });
    cmd(IFV, /^traffic-policy (\S+) (inbound|outbound)$/i, function (dev, m, line) { return ifl(dev, line, 'traffic-policy ' + m[2]); });
    cmd(IFV, /^qos apply policy (\S+) (inbound|outbound)$/i, function (dev, m, line) { return ifl(dev, line, 'qos apply policy ' + m[2]); });
    cmd(IFV, /^ip binding vpn-instance (\S+)$/i, function (dev, m, line) { return ifl(dev, line, 'ip binding vpn-instance'); });
    cmd(IFV, /^undo icmp (host|port)-unreachable send$/i, function (dev, m, line) { return ifl(dev, line, line); });
    cmd(IFV, /^port-security port-mode (autolearn|secure|noright|userlogin|userlogin-secure|userlogin-withoui|mac-authentication|mac-else-userlogin-secure)$/i, function (dev, m, line) { return ifl(dev, line, 'port-security port-mode'); }); // H3C 端口安全模式（只记配置）
    cmd(IFV, /^port-security aging-time \d+( type (absolute|inactivity))?$/i, function (dev, m, line) { return ifl(dev, line, 'port-security aging-time'); });
    cmd(IFV, /^mac-limit maximum \d+( .*)?$/i, function (dev, m, line) { return ifl(dev, line, 'mac-limit maximum'); });
    cmd(IFV, /^mac-address max-mac-count \d+$/i, function (dev, m, line) { return ifl(dev, line, 'mac-address max-mac-count'); });
    cmd(IFV, /^arp anti-attack check user-bind enable$/i, function (dev, m, line) { return ifl(dev, line, line); });
    cmd(IFV, /^ip source check user-bind enable$/i, function (dev, m, line) { return ifl(dev, line, line); });
    cmd(IFV, /^ip source binding ip-address \S+ mac-address \S+( vlan \d+)?$/i, function (dev, m, line) { return ifl(dev, line, line); });
    cmd(IFV, /^port vlan-stacking vlan \S+( to \d+)? stack-vlan \d+$/i, function (dev, m, line) { return ifl(dev, line, line); });
  })();
})(window);
