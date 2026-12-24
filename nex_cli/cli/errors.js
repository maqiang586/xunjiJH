/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：三家报错原文对照（华为 VRP / H3C Comware / 思科 IOS）—— NEX_CLI.errors
 * ------------------------------------------------------------
 * 纯数据 + 小函数，不碰界面和设备状态：
 *   list()                       全部条目（每条：kind、cat、三家原文模板、中文说明、修复建议、可信度）
 *   get(kind)                    取一条
 *   format(kind, vendor, opts)   按某家写法生成回显行（语法类带 ^ 指示行）：opts = { line, pos(出错词在 line 里的字符位置), prompt, vars, hint }
 *   classify(text)               认一行回显是哪家、哪类报错 → { kind, vendor, vars } 或 null
 *   convert(text, toVendor)      把一行报错换成另一家的写法（变量照搬），认不出就原样返回
 *   hint(text)                   给一行英文报错配中文说明（认不出返回 null）
 *   table(format)                对照表：'rows'（数组）或 'markdown'
 * 模板里的变量写成 {vid}、{acl}、{net}、{if}、{addr}、{mask}、{host}、{word}，classify 会把它们抓回来。
 * 可信度 src：'sim' = 模拟器（xunjiJH）已在用的原文，逐字一致；'real' = 真机常见原文；'typical' = 各版本写法有出入，需真机核对。
 */
(function (root) {
  'use strict';
  var E = [];
  function e(kind, cat, hw, h3c, cisco, zh, fix, src) { E.push({ kind: kind, cat: cat, huawei: hw, h3c: h3c, cisco: cisco, zh: zh, fix: fix, src: src || { huawei: 'real', h3c: 'real', cisco: 'real' } }); }
  var S = { huawei: 'sim', h3c: 'sim', cisco: 'sim' };

  /* ---------------- 语法类（带 ^ 指示行） ---------------- */
  e('unrecognized', 'syntax', "Error: Unrecognized command found at '^' position.", "% Unrecognized command found at '^' position.", "% Invalid input detected at '^' marker.",
    '命令不认识：拼错了，或者这条命令不在当前视图/模式下用。', '输入 ? 看当前视图能用哪些命令；确认是否需要先进入 system-view（思科 configure terminal）或接口视图。', S);
  e('incomplete', 'syntax', "Error: Incomplete command found at '^' position.", "% Incomplete command found at '^' position.", '% Incomplete command.',
    '命令没写完，后面还缺参数。', '在命令后加空格和 ? 看还要什么参数。', S);
  e('ambiguous', 'syntax', "Error: Ambiguous command found at '^' position.", "% Ambiguous command found at '^' position.", '% Ambiguous command:  "{word}"',
    '缩写太短，对上了好几个命令。', '多打几个字母，或输入缩写加 ? 看它能对上哪些命令。', { huawei: 'real', h3c: 'real', cisco: 'sim' });
  e('wrong', 'syntax', "Error: Wrong parameter found at '^' position.", "% Wrong parameter found at '^' position.", "% Invalid input detected at '^' marker.",
    '参数不对：编号超范围、地址/掩码写错、接口名不存在。', '在这个参数位置输入 ? 看取值范围；接口名先 display interface brief（思科 show ip interface brief）确认。', S);
  e('toomany', 'syntax', "Error: Too many parameters found at '^' position.", "% Too many parameters found at '^' position.", "% Invalid input detected at '^' marker.",
    '参数写多了，^ 指的位置及后面是多余的。', '删掉多余部分；不确定写法时在上一个参数后输入 ? 看。', { huawei: 'sim', h3c: 'real', cisco: 'sim' });

  /* ---------------- 配置类 ---------------- */
  e('vlan_not_exist', 'config', 'Error: The VLAN does not exist.', 'VLAN {vid} does not exist.', '% Access VLAN does not exist. Creating vlan {vid}',
    '接口要加入的 VLAN 还没创建。思科会自动创建并给出提示，华为、H3C 直接拒绝。', '先在系统视图 vlan {vid}（或 vlan batch）创建，再把接口加进去。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('vlan_default_delete', 'config', 'Error: The default VLAN cannot be deleted.', 'VLAN 1 is the default VLAN and cannot be deleted.', '%Default VLAN 1 may not be deleted.',
    'VLAN 1 是默认 VLAN，不能删除。', '不用删 VLAN 1；不想用就把接口划到其它 VLAN，trunk 上 undo port trunk allow-pass vlan 1（思科 switchport trunk allowed vlan remove 1）。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('acl_not_exist', 'config', 'Error: ACL {acl} does not exist.', 'ACL {acl} does not exist.', null,
    '引用的 ACL 还没创建。思科 IOS 允许引用不存在的 ACL，不报错（效果等于不过滤）。', '先 acl number {acl}（H3C acl advanced/basic {acl}，思科 access-list {acl} …）创建规则再引用。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('ip_overlap', 'config', 'Error: The specified IP address conflicts with another address.', 'The IP address you entered overlaps with another interface.', '% {net} overlaps with {if}',
    '这个地址和本机另一个接口在同一网段（或完全相同）。', '每个三层接口用不同网段；确实要同网段就先删掉另一个接口上的地址。', { huawei: 'typical', h3c: 'typical', cisco: 'real' });
  e('ip_invalid', 'config', 'Error: The specified IP address is invalid.', "% Wrong parameter found at '^' position.", 'Not a valid host address - {addr}',
    '地址不能用：网络地址、广播地址、0.0.0.0、组播或环回地址不能配在接口上。', '换一个主机地址，例如网段里的 .1～.254。', { huawei: 'typical', h3c: 'typical', cisco: 'real' });
  e('mask_invalid', 'config', "Error: Wrong parameter found at '^' position.", "% Wrong parameter found at '^' position.", 'Bad mask {mask} for address {addr}',
    '掩码写错（不是连续的 1，或长度超过 32）。', '用 255.255.255.0 这类连续掩码，或写掩码长度 24。', { huawei: 'sim', h3c: 'real', cisco: 'real' });
  e('iface_not_exist', 'config', "Error: Wrong parameter found at '^' position.", "% Wrong parameter found at '^' position.", "% Invalid input detected at '^' marker.",
    '没有这个接口：类型或编号写错。', '先 display interface brief（思科 show ip interface brief）看本机实际接口名，华为交换机常见 GE0/0/x，思科 Gi0/x。', S);
  e('l2_port_no_ip', 'config', "Error: Wrong parameter found at '^' position.", "% Wrong parameter found at '^' position.", "% Invalid input detected at '^' marker.",
    '二层交换口不能直接配 IP。', '在 Vlanif（思科 interface vlan）上配网关地址；华为路由口要先 undo portswitch，思科三层交换机用 no switchport。', S);
  e('ospf_not_enabled', 'config', 'Error: OSPF is not enabled.', 'The OSPF process does not exist.', '% OSPF: Router process {word} is not running',
    '还没启用 OSPF 进程。', '先 ospf 1（思科 router ospf 1）再配置。', { huawei: 'sim', h3c: 'typical', cisco: 'typical' });
  e('rip_not_enabled', 'config', 'Error: RIP is not enabled.', 'The RIP process does not exist.', null,
    '还没启用 RIP 进程。', '先 rip 1（思科 router rip）再配置。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('pool_not_exist', 'config', 'Error: The IP pool does not exist.', 'The DHCP address pool does not exist.', '%DHCP pool {word} does not exist',
    '地址池还没创建。', '先 ip pool 名字（H3C dhcp server ip-pool，思科 ip dhcp pool）创建。', { huawei: 'sim', h3c: 'typical', cisco: 'typical' });
  e('ipv6_not_enabled', 'config', 'Error: IPv6 is not enabled.', 'IPv6 is not enabled.', '% IPv6 routing not enabled',
    '还没全局开启 IPv6。', '系统视图 ipv6（思科 ipv6 unicast-routing）。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('subif_on_l2', 'config', 'Error: The sub-interface is not supported on a layer 2 switch.', "% Unrecognized command found at '^' position.", "% Invalid input detected at '^' marker.",
    '二层交换机不支持子接口。', '子接口（单臂路由）配在路由器或三层口上。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });

  /* ---------------- 登录 / 连接类 ---------------- */
  e('auth_fail', 'login', 'Error: Authentication fail.', '% Login failed!', '% Login invalid',
    '用户名或密码不对。', '核对本地用户的用户名、密码；VTY 认证方式要和用户配置对得上。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('telnet_not_allowed', 'login', 'Error: The user is not allowed to use telnet service.', '% The user is not allowed to access the device by Telnet.', '% Password required, but none set',
    '这个用户没有 telnet 权限（思科：VTY 没设密码）。', '华为 local-user X service-type telnet；H3C local-user X 下 service-type telnet；思科 line vty 0 4 下 password/login。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('connect_fail', 'login', 'Error: Can not connect to the remote host.', 'Failed to connect to the remote host!', '% Connection refused by remote host',
    '连不上对方：地址不通，或对方没开 telnet/SSH 服务。', '先 ping 对方；对方开 telnet server enable（思科 line vty 下 transport input telnet）。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('connect_timeout', 'login', 'Error: Failed to connect to the remote host.', 'Connection to the remote host timed out!', '% Connection timed out; remote host not responding',
    '连接超时，对方没响应。', '检查路由和沿途 ACL/防火墙是否放行 TCP 23/22。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('connection_lost', 'login', 'Error: Connection lost.', 'Connection lost.', '[Connection to {host} closed by foreign host]',
    '连接断开。', '重新登录；频繁断开检查 idle-timeout 和链路。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });

  /* ---------------- 文件 / 保存类 ---------------- */
  e('no_saved_config', 'file', 'Error: The saved configuration file does not exist.', 'The file does not exist.', 'startup-config is not present',
    '还没保存过配置，没有启动配置可看。', '先 save（思科 write memory / copy running-config startup-config）。', { huawei: 'sim', h3c: 'typical', cisco: 'real' });
  e('save_prompt', 'prompt', 'Warning: The current configuration will be written to the device. Continue? [Y/N]:', 'The current configuration will be written to the device. Are you sure? [Y/N]:', 'Building configuration...',
    '保存配置时的确认提示（不是报错）。', '华为、H3C 输入 Y 确认；思科直接保存，最后显示 [OK]。', { huawei: 'real', h3c: 'real', cisco: 'real' });

  /* ---------------- 输出类（不是报错，常被当成报错） ---------------- */
  e('ping_timeout', 'output', '    Request time out', '  Request time out', '.',
    'ping 超时：这个包没有回应。思科每个点代表一个超时。', '看对端是否可达、回程路由是否有、沿途 ACL/防火墙是否放行 ICMP。', { huawei: 'sim', h3c: 'real', cisco: 'real' });

  var VENDORS = ['huawei', 'h3c', 'cisco'];
  var VARS = { vid: '(\\d+)', acl: '(\\d+|\\S+)', net: '(\\d+\\.\\d+\\.\\d+\\.\\d+)', 'if': '(\\S+)', addr: '(\\d+\\.\\d+\\.\\d+\\.\\d+)', mask: '(\\S+)', host: '(\\S+)', word: '(.+?)' };
  function esc(s) { return s.replace(/[.*+?^$()|[\]\\]/g, '\\$&'); }
  function compile(tpl) {
    var names = [];
    var src = esc(tpl).replace(/\{(\w+)\}/g, function (m, k) { names.push(k); return VARS[k] || '(.+?)'; });
    return { re: new RegExp('^\\s*' + src + '\\s*$'), names: names };
  }
  // 编译所有模板；同一原文在多条里出现（例如 wrong / iface_not_exist）时，classify 取第一条（语法类在前）
  var MATCH = [];
  E.forEach(function (x) { VENDORS.forEach(function (v) { if (x[v] && x.cat !== 'output') MATCH.push({ kind: x.kind, vendor: v, c: compile(x[v]), entry: x }); }); });
  // 华为老版本 "Error:Incomplete"（冒号后无空格）也认
  MATCH.push({ kind: 'incomplete', vendor: 'huawei', c: compile("Error:Incomplete command found at '^' position."), entry: E[1] });
  MATCH.push({ kind: 'unrecognized', vendor: 'h3c', c: compile("% Unrecognized command found at '^' position"), entry: E[0] });

  function get(kind) { for (var i = 0; i < E.length; i++) if (E[i].kind === kind) return E[i]; return null; }
  function fill(tpl, vars) { return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; }); }
  function vendorOf(v) { v = String(v || '').toLowerCase(); return v === 'h3c' || v === 'comware' ? 'h3c' : v === 'cisco' || v === 'ios' ? 'cisco' : 'huawei'; }

  /** 按某家写法生成回显（语法类加 ^ 指示行；思科 incomplete / ambiguous 不带 ^，和真机一样） */
  function format(kind, vendor, opts) {
    opts = opts || {};
    var x = get(kind); if (!x) return [];
    var v = vendorOf(vendor);
    var tpl = x[v];
    if (tpl == null) return opts.hint ? ['// 提示：' + x.zh] : [];
    var vars = Object.assign({}, opts.vars || {});
    if (kind === 'ambiguous' && vars.word == null && opts.line != null) vars.word = String(opts.line).trim();
    var out = [];
    var caret = x.cat === 'syntax' && !(v === 'cisco' && (kind === 'incomplete' || kind === 'ambiguous'));
    if (caret && Number.isFinite(+opts.pos) && opts.pos !== null) {
      var col = (opts.prompt ? String(opts.prompt).length : 0) + Math.max(0, +opts.pos);
      out.push(new Array(col + 1).join(' ') + '^');
    }
    out.push(fill(tpl, vars));
    if (opts.hint) out.push('// 提示：' + x.zh);
    return out;
  }
  function classify(text) {
    var t = String(text == null ? '' : text);
    for (var i = 0; i < MATCH.length; i++) {
      var m = MATCH[i].c.re.exec(t);
      if (m) { var vars = {}; MATCH[i].c.names.forEach(function (n, k) { vars[n] = m[k + 1]; }); return { kind: MATCH[i].kind, vendor: MATCH[i].vendor, cat: MATCH[i].entry.cat, vars: vars }; }
    }
    return null;
  }
  function convert(text, toVendor) {
    var c = classify(text); if (!c) return String(text);
    var x = get(c.kind), v = vendorOf(toVendor);
    if (x[v] == null) return null; // 目标厂商不报这个错（例如思科引用不存在的 ACL）
    return fill(x[v], c.vars);
  }
  function hint(text) { var c = classify(text); if (!c) return null; var x = get(c.kind); return { kind: c.kind, vendor: c.vendor, zh: x.zh, fix: fill(x.fix, c.vars) }; }
  function table(fmt) {
    var rows = E.map(function (x) { return { kind: x.kind, cat: x.cat, huawei: x.huawei, h3c: x.h3c, cisco: x.cisco, zh: x.zh, fix: x.fix, src: x.src }; });
    if (fmt !== 'markdown') return rows;
    var cell = function (s) { return s == null ? '（不报错）' : String(s).replace(/\|/g, '\\|'); };
    return ['| 类型 | 华为 VRP | H3C Comware | 思科 IOS | 说明 |', '|---|---|---|---|---|'].concat(rows.map(function (r) { return '| ' + r.kind + ' | ' + cell(r.huawei) + ' | ' + cell(r.h3c) + ' | ' + cell(r.cisco) + ' | ' + r.zh + ' |'; })).join('\n');
  }
  var API = { version: '1.0.0', VENDORS: VENDORS, list: function () { return E.slice(); }, get: get, format: format, classify: classify, convert: convert, hint: hint, table: table, vendorOf: vendorOf };
  var NS = root.NEX_CLI || (root.NEX_CLI = {});
  NS.errors = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
