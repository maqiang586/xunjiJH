/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：命令补全（NEX_CLI.complete）—— 按词补全、缩写展开、? 帮助，华为 / H3C / 思科三家
 * ------------------------------------------------------------
 * 现状：模拟器的 Tab 和候选条是按「整行前缀」去匹配一张示例清单（14_input.js 的 CANDIDATES、cmdlib_cisco 的 ciscoExamples），
 *       不能逐词补全，也不认缩写（dis ip int b 按 Tab 没反应）。
 * 本模块：把命令库编成按词的语法树，像真机一样逐词处理：
 *   complete(line, ctx)  Tab：补全当前这个词（唯一就补全并加空格；多个就补到公共前缀，再按就列出来；opts.cycle 轮换，像 VRP 连按 Tab）
 *   help(line, ctx)      ?  ：行尾是空格 → 列出下一个词能填什么（关键字 + 参数范围 + <cr>）；紧跟在词后 → 列出以它开头的关键字
 *   expand(line, ctx)    缩写展开成全称（dis ip int b → display ip interface brief，g0/0/1 → GigabitEthernet0/0/1），
 *                        出错时返回 { kind: unrecognized|ambiguous|incomplete|wrong|toomany, pos, word }，可交给 NEX_CLI.errors.format 生成三家原文
 *   candidates(ctx)      当前视图的整条命令清单（给候选条 / 速查用）
 *   ctxOf(dev)           从模拟器设备对象取 { vendor, view, dev }
 * ctx = { vendor: 'huawei'|'h3c'|'cisco', view: 视图名（引擎的 'system-view' / 思科 'config' 都认）, dev?: 设备（用来补本机接口名、VLAN） }
 * 命令来源（都可选，有就用）：
 *   CMDLIB.vrp（华为，xunjiJH 的 cmdlib_vrp.js）、CMDLIB.cisco（思科，cmdlib_cisco.js）、CMDLIB.cmds（cmdlib.js 交换机通用）、
 *   NEX_CLI.cmdlibH3C（本包 cmdlib_h3c.js），以及本文件里的 BASE（三家最常用的一小套，命令库都没加载时也能用）。
 * 规则（和真机一致）：关键字可缩写，唯一即可；完全相同的优先；undo / no 否定命令也必须匹配完整语法；
 *   华为、H3C 的 display / ping / tracert / save 在任何视图都能用；思科配置模式下 do + 特权命令。
 */
(function (root) {
  'use strict';
  var NS = root.NEX_CLI || (root.NEX_CLI = {});

  /* ---------------- 视图名规范化 ---------------- */
  var HW_VIEW_ALIAS = { 'if': 'interface', pg: 'portgroup', 'port-group': 'portgroup', 'ui-vty': 'vty', 'user-interface': 'vty', 'cwuser': 'luser', 'local-user': 'luser', 'acl-basic': 'acl', 'acl-adv': 'acl', 'ip-pool': 'pool', 'dhcp-pool': 'pool', 'vlan-interface': 'vlanif' };
  function viewKey(vendor, view) {
    var v = String(view == null ? '' : view).toLowerCase().trim();
    if (vendor === 'cisco') return v || 'user';
    v = v.replace(/-view$/, '').replace(/^x-/, '');
    if (!v) v = 'user';
    return HW_VIEW_ALIAS[v] || v;
  }
  function vendorKey(v) { v = String(v || '').toLowerCase(); return v === 'cisco' || v === 'ios' ? 'cisco' : v === 'h3c' || v === 'comware' ? 'h3c' : 'huawei'; }

  /* ---------------- 参数类型 ---------------- */
  var ZH_TYPE = [
    [/^(ip|地址|目的|网段|下一跳|源|内网ip|公网ip|网关|服务器|对端|对端地址|远端|ipaddr|a\.b\.c\.d)$/i, 'ip'],
    [/^(掩码|mask|masklen|掩码长度|前缀长度)$/i, 'masklen'], [/^(反掩码|wc|wildcard|通配符)$/i, 'wc'],
    [/^(接口名|接口|if|端口名)$/i, 'if'], [/^(vid|vlan|vlan号)$/i, 'vid'], [/^(列表|ids|vl|vlist|vlan列表)$/i, 'rest'],
    [/^(编号|id|序号|进程号|起|止|区域号|n|值|num|int|number|优先级|端口|端口号|as号|as)$/i, 'num'],
    [/^(rest|text|描述|备注|内容|文字|规则)$/i, 'rest']
  ];
  function paramType(raw) {
    var s = String(raw).trim(), star = /\*$/.test(s); s = s.replace(/\*$/, '');
    var m = /^([^:]+)(?::(\d+)-(\d+))?$/.exec(s); var name = m ? m[1] : s;
    if (star) return { type: 'rest', label: name };
    var t = 'word';
    for (var i = 0; i < ZH_TYPE.length; i++) if (ZH_TYPE[i][0].test(name)) { t = ZH_TYPE[i][1]; break; }
    if (name === 'mask') t = 'mask';
    var p = { type: t, label: name };
    if (m && m[2] != null) { p.type = 'num'; p.min = +m[2]; p.max = +m[3]; }
    if (t === 'vid') { p.min = 1; p.max = 4094; }
    return p;
  }
  function isIp(s) { var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s); return !!m && m.slice(1).every(function (x) { return +x <= 255; }); }
  function isMask(s) { if (!isIp(s)) return false; var n = s.split('.').reduce(function (a, x) { return a * 256 + +x; }, 0); var inv = (~n) >>> 0; return ((inv + 1) & inv) === 0; }
  /* 接口名：缩写 → 全称，三家各自的写法 */
  var IF_TYPES = {
    huawei: [['XGigabitEthernet', /^(xg|xge|xgi|xgigabitethernet)$/i], ['GigabitEthernet', /^(g|ge|gi|gig|giga|gigabitethernet|gigabit)$/i], ['Ethernet', /^(e|et|eth|ethernet)$/i], ['10GE', /^10ge$/i], ['LoopBack', /^(lo|loop|loopback)$/i], ['Vlanif', /^(vlanif|vlan-if|vif)$/i], ['Eth-Trunk', /^(eth-trunk|et-trunk|ethtrunk)$/i], ['NULL', /^null$/i], ['Tunnel', /^(tu|tun|tunnel)$/i]],
    h3c: [['Ten-GigabitEthernet', /^(xge|ten-gigabitethernet|ten)$/i], ['GigabitEthernet', /^(g|ge|gi|gigabitethernet)$/i], ['Ethernet', /^(e|eth|ethernet)$/i], ['LoopBack', /^(lo|loop|loopback)$/i], ['Vlan-interface', /^(vlan-interface|vlan-int|vlanif|vi)$/i], ['Bridge-Aggregation', /^(bagg|bridge-aggregation)$/i], ['Route-Aggregation', /^(ragg|route-aggregation)$/i], ['NULL', /^null$/i], ['Tunnel', /^(tun|tunnel)$/i]],
    cisco: [['GigabitEthernet', /^(g|gi|gig|gigabitethernet)$/i], ['FastEthernet', /^(f|fa|fastethernet)$/i], ['TenGigabitEthernet', /^(te|ten|tengigabitethernet)$/i], ['Ethernet', /^(e|eth|ethernet)$/i], ['Loopback', /^(lo|loop|loopback)$/i], ['Vlan', /^(vl|vlan)$/i], ['Port-channel', /^(po|port-channel)$/i], ['Serial', /^(s|se|serial)$/i], ['Tunnel', /^(tu|tunnel)$/i], ['Null', /^null$/i]]
  };
  function normIf(tok, vendor, next) {
    var m = /^([a-z][a-z0-9-]*?)\s*(\d+(?:[/.:]\d+)*)?$/i.exec(String(tok));
    if (!m) return null;
    var list = IF_TYPES[vendor] || IF_TYPES.huawei;
    var typeTok = m[1], num = m[2];
    if (/^10ge$/i.test(String(tok).replace(/\d[\d/.:]*$/, '')) && vendor === 'huawei') { typeTok = '10GE'; num = String(tok).slice(4); }
    var hit = null;
    for (var i = 0; i < list.length; i++) if (list[i][1].test(typeTok) || list[i][0].toLowerCase() === typeTok.toLowerCase()) { hit = list[i][0]; break; }
    if (!hit) { // 唯一前缀
      var c = list.filter(function (x) { return x[0].toLowerCase().indexOf(typeTok.toLowerCase()) === 0; });
      if (c.length === 1) hit = c[0][0];
    }
    if (!hit) return null;
    if (!num && next != null && /^\d+(?:[/.:]\d+)*$/.test(next)) return { name: hit + next, used: 2 };
    if (!num) return null;
    return { name: hit + num, used: 1 };
  }
  function checkParam(p, toks, i, ctx) {
    var t = toks[i];
    switch (p.type) {
      case 'rest': return { ok: true, used: toks.length - i, value: toks.slice(i).join(' ') };
      case 'ip': return isIp(t) ? { ok: true, used: 1, value: t } : { ok: false };
      case 'mask': return isMask(t) ? { ok: true, used: 1, value: t } : { ok: false };
      case 'masklen': return (isMask(t) || (/^\d{1,2}$/.test(t) && +t <= 32)) ? { ok: true, used: 1, value: t } : { ok: false };
      case 'wc': return isIp(t) ? { ok: true, used: 1, value: t } : { ok: false };
      case 'vid': case 'num': {
        if (!/^\d+$/.test(t)) return { ok: false };
        var n = +t; if (p.min != null && (n < p.min || n > p.max)) return { ok: false, range: true };
        return { ok: true, used: 1, value: t };
      }
      case 'if': {
        var r = normIf(t, ctx.vendor, toks[i + 1]);
        if (!r) return { ok: false };
        if (ctx.dev && Array.isArray(ctx.dev.ports) && ctx.strictIf !== false) {
          var names = ifNames(ctx.dev, ctx.vendor).map(function (x) { return x.toLowerCase(); });
          if (names.length && names.indexOf(r.name.toLowerCase()) < 0 && !/^(loopback|vlanif|vlan-interface|vlan|eth-trunk|bridge-aggregation|port-channel|tunnel|null)/i.test(r.name)) return { ok: false, noIf: true };
        }
        return { ok: true, used: r.used, value: r.name };
      }
      default: return t ? { ok: true, used: 1, value: t } : { ok: false };
    }
  }
  function ifNames(dev, vendor) {
    var out = (dev.ports || []).filter(function (p) { return p && p.name && !p.virtual; }).map(function (p) { return p.name; });
    (dev.vlanifs || []).forEach(function (v) { if (v && v.vlanId != null) out.push((vendor === 'cisco' ? 'Vlan' : vendor === 'h3c' ? 'Vlan-interface' : 'Vlanif') + v.vlanId); });
    return out;
  }
  function paramHelp(p) {
    var lab = p.type === 'ip' ? 'A.B.C.D' : p.type === 'mask' ? 'A.B.C.D（掩码）' : p.type === 'masklen' ? 'INTEGER<0-32> | A.B.C.D' : p.type === 'wc' ? 'A.B.C.D（反掩码）'
      : p.type === 'vid' ? 'INTEGER<1-4094>' : p.type === 'num' ? (p.min != null ? 'INTEGER<' + p.min + '-' + p.max + '>' : 'INTEGER') : p.type === 'if' ? 'interface-type interface-number' : p.type === 'rest' ? 'TEXT' : 'STRING';
    return { word: lab, desc: p.label, param: p.type };
  }

  /* ---------------- 写法解析：关键字 / <参数> / {a|b} / [可选] / a|b / A / B ---------------- */
  function tokenizePattern(p) {
    var out = [], i = 0, s = String(p);
    while (i < s.length) {
      var ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '[' || ch === ']' || ch === '{' || ch === '}' || ch === '|') { out.push(ch); i++; continue; }
      if (ch === '<') { var j = s.indexOf('>', i); if (j < 0) j = s.length; out.push(s.slice(i, j + 1)); i = j + 1; continue; }
      var k = i; while (k < s.length && !/[\s[\]{}|<]/.test(s[k])) k++;
      out.push(s.slice(i, k)); i = k;
    }
    return out;
  }
  var MAX_EXP = 64;
  // 返回若干条「词序列」，每个词：{ kw: '...' } 或 { param: {...} }
  function expandPattern(p) {
    var toks = tokenizePattern(p), pos = 0;
    function seq(stop) {
      var cur = [[]];
      while (pos < toks.length && stop.indexOf(toks[pos]) < 0) {
        var t = toks[pos];
        var add;
        if (t === '[') { pos++; var inner = group([']']); pos++; add = inner.concat([[]]); }
        else if (t === '{') { pos++; add = group(['}']); pos++; }
        else if (t[0] === '<') { pos++; add = [[{ param: paramType(t.slice(1, -1)) }]]; }
        else { pos++; add = [[{ kw: t }]]; }
        var nx = [];
        cur.forEach(function (a) { add.forEach(function (b) { if (nx.length < MAX_EXP) nx.push(a.concat(b)); }); });
        cur = nx;
      }
      return cur;
    }
    function group(stop) {
      var all = [];
      for (;;) {
        var s = seq(stop.concat(['|']));
        all = all.concat(s);
        if (toks[pos] === '|') { pos++; continue; }
        break;
      }
      return all.slice(0, MAX_EXP);
    }
    // 顶层：a|b 这种裸写的几选一（VRP 库里 port link-type access|trunk）也按 group 处理
    var res = group([]);
    // 「vlan <编号>」「vlanif <id>」这类：关键字后面的数字参数按 VLAN 号（1-4094）校验
    res.forEach(function (sq) { sq.forEach(function (w, i) { if (w.param && i > 0 && sq[i - 1].kw && /^(vlan|vlanif|vlan-interface|pvid)$/i.test(sq[i - 1].kw) && (w.param.type === 'num' || w.param.type === 'word') && w.param.min == null) { w.param = { type: 'vid', label: w.param.label, min: 1, max: 4094 }; } }); });
    return res.filter(function (x) { return x.length; });
  }

  /* ---------------- 语法树 ---------------- */
  function Node() { this.kw = {}; this.params = []; this.end = null; this.desc = null; }
  function addSeq(rootNode, seqWords, desc, src) {
    var n = rootNode;
    seqWords.forEach(function (w, idx) {
      if (w.kw) {
        var k = w.kw.toLowerCase();
        if (!n.kw[k]) { n.kw[k] = new Node(); n.kw[k].word = w.kw; }
        n = n.kw[k];
        if (!n.desc && idx === seqWords.length - 1) n.desc = desc;
        if (!n.firstDesc) n.firstDesc = desc;
      } else {
        var p = w.param, ex = null;
        for (var i = 0; i < n.params.length; i++) { var q = n.params[i].p; if (q.type === p.type && q.min === p.min && q.max === p.max) { ex = n.params[i]; break; } }
        if (!ex) { ex = { p: p, node: new Node() }; n.params.push(ex); }
        n = ex.node;
      }
    });
    if (!n.end) n.end = { desc: desc, src: src };
  }
  var BASE = {
    huawei: [
      ['*', 'quit', '退回上一级视图'], ['*', 'return', '回到用户视图'], ['*', 'display this', '查看当前视图配置'],
      ['user', 'system-view', '进入系统视图'], ['user', 'display version', '查看版本'], ['user', 'display current-configuration', '查看当前配置'],
      ['user', 'display ip interface brief', '查看三层接口简表'], ['user', 'display ip interface [<if>]', '查看接口 IP 信息'], ['user', 'display interface brief', '查看接口简表'], ['user', 'display interface <if>', '查看接口'],
      ['user', 'display vlan [<vid>]', '查看 VLAN'], ['user', 'display ip routing-table', '查看路由表'], ['user', 'display mac-address', '查看 MAC 表'], ['user', 'display arp', '查看 ARP'],
      ['user', 'save', '保存配置'], ['user', 'ping <ip>', '连通性测试'], ['user', 'tracert <ip>', '路由跟踪'], ['user', 'telnet <ip>', '远程登录'],
      ['system', 'sysname <word>', '设备名'], ['system', 'vlan <vid>', '创建 VLAN'], ['system', 'vlan batch <rest>', '批量创建 VLAN'], ['system', 'interface <if>', '进入接口'],
      ['system', 'interface vlanif <vid>', '进入 Vlanif'], ['system', 'ip route-static <ip> <masklen> <ip>', '静态路由'], ['system', 'ospf [<num:1-65535>] [router-id <ip>]', 'OSPF'],
      ['system', 'acl [number] <num:2000-3999>', 'ACL'], ['system', 'aaa', 'AAA 视图'], ['system', 'user-interface vty <num:0-4> [<num:0-4>]', 'VTY'], ['system', 'stp mode {stp|rstp|mstp}', 'STP 模式'],
      ['interface', 'port link-type {access|trunk|hybrid}', '端口类型'], ['interface', 'port default vlan <vid>', 'Access VLAN'], ['interface', 'port trunk allow-pass vlan {all|<rest>}', 'Trunk 放行'],
      ['interface', 'ip address <ip> <masklen>', 'IP 地址'], ['interface', 'shutdown', '关闭'], ['interface', 'description <rest>', '描述'],
      ['vlanif', 'ip address <ip> <masklen>', '网关地址'], ['vlan', 'description <rest>', '描述'], ['ospf', 'area <word>', '区域'], ['ospf-area', 'network <ip> <wc>', '宣告']
    ],
    cisco: [
      ['user', 'enable', '进入特权模式'], ['user', 'ping <ip>', 'ping'], ['user', 'show version', '版本'], ['priv', 'configure terminal', '全局配置'], ['priv', 'disable', '退回用户模式'],
      ['priv', 'show running-config', '当前配置'], ['priv', 'show ip interface brief', '接口简表'], ['priv', 'show vlan brief', 'VLAN'], ['priv', 'show ip route', '路由表'], ['priv', 'show interfaces [<if>]', '接口'],
      ['priv', 'show mac address-table', 'MAC 表'], ['priv', 'copy running-config startup-config', '保存'], ['priv', 'write memory', '保存'], ['priv', 'ping <ip>', 'ping'], ['priv', 'traceroute <ip>', '路由跟踪'],
      ['config', 'hostname <word>', '设备名'], ['config', 'interface <if>', '进入接口'], ['config', 'vlan <vid>', 'VLAN'], ['config', 'ip route <ip> <mask> <ip>', '静态路由'], ['config', 'router ospf <num:1-65535>', 'OSPF'],
      ['config', 'line vty <num:0-15> <num:0-15>', 'VTY'], ['config', 'enable secret <word>', '特权密码'], ['config', 'username <word> secret <word>', '本地用户'],
      ['if', 'switchport mode {access|trunk}', '端口模式'], ['if', 'switchport access vlan <vid>', 'Access VLAN'], ['if', 'switchport trunk allowed vlan <rest>', 'Trunk 放行'],
      ['if', 'ip address <ip> <mask>', 'IP 地址'], ['if', 'shutdown', '关闭'], ['if', 'description <rest>', '描述'],
      ['router', 'network <ip> <wc> area <num:0-4294967295>', 'OSPF 宣告'], ['line', 'password <word>', '线路密码'], ['line', 'login [local]', '登录认证'], ['line', 'transport input {ssh|telnet|all|none}', '登录协议'],
      ['config,if,subif,range,vlan,line,router,dhcp,nacl', 'exit', '退回上一级'], ['config,if,subif,range,vlan,line,router,dhcp,nacl', 'end', '回到特权模式']
    ]
  };

  var GRAMMAR = { huawei: {}, h3c: {}, cisco: {} };
  var LOADED = { base: false, sources: [] };
  function rootFor(vendor, view) { var g = GRAMMAR[vendor]; return g[view] || (g[view] = new Node()); }
  function add(vendor, view, pattern, desc, src) {
    vendor = vendorKey(vendor);
    String(pattern).split(/\s+\/\s+/).forEach(function (one) { // VRP 库「A / B」两种写法
      expandPattern(one).forEach(function (sq) { if (sq.length && sq[0].kw) addSeq(rootFor(vendor, viewKey(vendor, view)), sq, desc || '', src || 'custom'); });
    });
  }
  // 思科库的参数写法：<ip> <mask> <wc> <n> <w> <if> <vl> <rest>
  var CISCO_P = { ip: 'ip', mask: 'mask', wc: 'wc', n: 'num', w: 'word', 'if': 'if', vl: 'rest', rest: 'rest' };
  function ciscoPattern(p) { return String(p).replace(/<(\w+)>/g, function (m, k) { return CISCO_P[k] ? '<' + (k === 'n' ? 'num' : k === 'w' ? 'word' : k === 'vl' ? 'rest' : k) + '>' : m; }); }
  function loadBase() {
    if (LOADED.base) return;
    LOADED.base = true;
    BASE.huawei.forEach(function (x) { add('huawei', x[0], x[1], x[2], 'base'); });
    BASE.cisco.forEach(function (x) { x[0].split(',').forEach(function (v) { add('cisco', v, x[1], x[2], 'base'); }); });
  }
  /** 装入命令库：CMDLIB（含 .vrp / .cisco / .cmds）和 / 或 H3C 库数组 */
  function loadLibrary(lib, h3c) {
    loadBase();
    var n = 0;
    if (lib && typeof lib === 'object') {
      // VRP 库里 '*' 视图混着 PC / 服务器命令（ip 地址、dhcp、ipconfig、http、dns、systemctl），网络设备上不该补出来
      var PC_ONLY = /^(http|dns|ip|dhcp|ipconfig|systemctl)$/i;
      (Array.isArray(lib.vrp) ? lib.vrp : []).forEach(function (x) {
        if (!x || !x.p || x.v === 'cfg') return;
        if (x.v === '*' && PC_ONLY.test(String(x.p).split(/\s+/)[0])) return;
        add('huawei', x.v, x.p, x.n, 'vrp'); n++;
      });
      (Array.isArray(lib.cisco) ? lib.cisco : []).forEach(function (x) { if (x && x.p) { (x.m || []).forEach(function (m) { add('cisco', m, ciscoPattern(x.p), x.n, 'cisco'); }); n++; } });
      (Array.isArray(lib.cmds) ? lib.cmds : []).forEach(function (x) {
        if (!x || !x.p) return;
        var b = x.b === 'cisco' ? 'cisco' : 'huawei';
        (x.m || []).forEach(function (m) { add(b, m === '*' ? '*' : m, x.p, x.n, 'cmds'); }); n++;
      });
      LOADED.sources.push('CMDLIB');
    }
    var hl = Array.isArray(h3c) ? h3c : NS.cmdlibH3C;
    if (Array.isArray(hl) && LOADED.sources.indexOf('h3c') < 0) { hl.forEach(function (x) { if (x && x.p) { add('h3c', x.v, x.p, x.n, 'h3c'); n++; } }); LOADED.sources.push('h3c'); }
    return n;
  }
  /** 按一条「具体命令」加写法：带数字的词按参数处理（地址→ip、接口名→if、纯数字→num、其它→word），纯字母的词当关键字。
   *  用来把模拟器真敲过的命令表（xunjiJH test/cmd_gap.json，743 条）并进补全，让补全覆盖到模拟器支持的全部命令。 */
  function addConcrete(vendor, view, cmd, desc) {
    vendor = vendorKey(vendor);
    var toks = String(cmd).trim().split(/\s+/).filter(Boolean); if (!toks.length) return false;
    var sq = [];
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (i === 0) { sq.push({ kw: t }); continue; }
      var prevIp = sq.length && sq[sq.length - 1].param && sq[sq.length - 1].param.type === 'ip';
      var prevKw = sq.length && sq[sq.length - 1].kw ? sq[sq.length - 1].kw.toLowerCase() : '';
      if (isIp(t)) sq.push({ param: prevIp && isMask(t) ? { type: 'masklen', label: 'mask' } : { type: 'ip', label: 'ip' } });
      else if (/^\d+$/.test(t) && prevIp && +t <= 32) sq.push({ param: { type: 'masklen', label: 'mask' } });
      else if (/^\d+$/.test(t) && /^(vlan|vlanif|vlan-interface|pvid)$/.test(prevKw)) sq.push({ param: { type: 'vid', label: 'vid', min: 1, max: 4094 } });
      else if (/^\d+$/.test(t)) sq.push({ param: { type: 'num', label: 'n' } });
      else if (/\d/.test(t) && normIf(t, vendor)) sq.push({ param: { type: 'if', label: 'if' } });
      else if (/^[a-z][a-z0-9-]*$/i.test(t)) sq.push({ kw: t });
      else sq.push({ param: { type: 'word', label: 'w' } });
    }
    addSeq(rootFor(vendor, viewKey(vendor, view)), sq, desc || '', 'table');
    return true;
  }
  function ensure() {
    loadBase();
    if (!LOADED.auto) { LOADED.auto = true; if (root.CMDLIB) loadLibrary(root.CMDLIB); else loadLibrary(null); }
  }
  function reset() { GRAMMAR = { huawei: {}, h3c: {}, cisco: {} }; LOADED = { base: false, sources: [] }; }

  /* ---------------- 匹配 ---------------- */
  var ANYVIEW_HW = /^(display|ping|tracert|save)$/;
  function roots(ctx) {
    var g = GRAMMAR[ctx.vendor], v = viewKey(ctx.vendor, ctx.view), out = [];
    if (g[v]) out.push(g[v]);
    if (ctx.vendor !== 'cisco') {
      if (g['*']) out.push(g['*']);
      if (v !== 'user' && g.user) { var f = new Node(); Object.keys(g.user.kw).forEach(function (k) { if (ANYVIEW_HW.test(k)) f.kw[k] = g.user.kw[k]; }); out.push(f); }
    } else if (v !== 'user' && v !== 'priv' && g.priv) {
      var d = new Node(); d.kw['do'] = merge([g.priv]); d.kw['do'].word = 'do'; d.kw['do'].desc = '在配置模式下执行特权命令'; out.push(d);
    }
    if (ctx.vendor === 'cisco' && v === 'priv' && g.user) out.push(g.user); // 特权模式包含用户模式命令
    return out;
  }
  function merge(nodes) {
    if (nodes.length === 1) return nodes[0];
    var m = new Node();
    nodes.forEach(function (n) {
      Object.keys(n.kw).forEach(function (k) { m.kw[k] = m.kw[k] ? merge([m.kw[k], n.kw[k]]) : n.kw[k]; if (!m.kw[k].word) m.kw[k].word = n.kw[k].word; });
      m.params = m.params.concat(n.params);
      if (!m.end && n.end) m.end = n.end;
      if (!m.desc && n.desc) m.desc = n.desc;
      if (!m.word && n.word) m.word = n.word;
      if (!m.firstDesc && n.firstDesc) m.firstDesc = n.firstDesc;
    });
    return m;
  }
  function splitLine(line) {
    var toks = [], pos = [], re = /\S+/g, m, s = String(line == null ? '' : line);
    while ((m = re.exec(s))) { toks.push(m[0]); pos.push(m.index); }
    return { toks: toks, pos: pos, trailing: /\s$/.test(s) || !s.length };
  }
  function normCtx(ctx) {
    ctx = ctx || {};
    return { vendor: vendorKey(ctx.vendor), view: ctx.view, dev: ctx.dev || null, strictIf: ctx.strictIf };
  }
  /** 沿语法树走 toks[0..upto)，返回 { node, words:[展开后的词], error? }。
   *  带回溯：关键字和参数都可能对上时逐个试，选能把词全部吃完的那条路；都不行就报走得最远的那个错。 */
  function walk(ctx, toks, upto) {
    var root0 = merge(roots(ctx));
    if (upto == null) upto = toks.length;
    var start = 0, words0 = [], negate = false;
    if (upto > 0) {
      var neg = ctx.vendor === 'cisco' ? 'no' : 'undo';
      var t0 = toks[0].toLowerCase();
      if (neg.indexOf(t0) === 0 && t0.length >= 2 && !root0.kw[t0] && !(Object.keys(root0.kw).some(function (k) { return k !== neg && k.indexOf(t0) === 0; }))) { words0 = [neg]; start = 1; negate = true; }
    }
    var best = null, steps = 0;
    function better(e) { if (!best || e.at > best.error.at || (e.at === best.error.at && rank(e.kind) > rank(best.error.kind))) return true; return false; }
    function rank(k) { return { unrecognized: 1, toomany: 2, wrong: 3, ambiguous: 4 }[k] || 0; }
    function go(node, i, words, depth) {
      if (++steps > 4000) return null;
      if (i >= upto) return { node: node, words: words, depth: depth };
      var t = toks[i], tl = t.toLowerCase();
      var keys = Object.keys(node.kw);
      var exact = node.kw[tl] ? tl : null;
      var hits = exact ? [exact] : keys.filter(function (k) { return k.indexOf(tl) === 0; });
      var tried = false, rangeErr = false, noIf = false, res;
      if (hits.length === 1) { tried = true; res = go(node.kw[hits[0]], i + 1, words.concat([node.kw[hits[0]].word || hits[0]]), depth + 1); if (res && (upto < toks.length || res.node.end || res.partialOk)) return res; if (res && !res.node.end) { var keep = res; } }
      if (hits.length <= 1) {
        for (var k = 0; k < node.params.length; k++) {
          var p = node.params[k].p;
          if (p.type === 'rest') {
            for (var used = upto - i; used >= 1; used--) {
              tried = true;
              var r2 = go(node.params[k].node, i + used, words.concat([toks.slice(i, i + used).join(' ')]), depth + 1);
              if (r2 && (r2.node.end || upto < toks.length)) return r2;
              if (r2 && !keep) keep = r2;
            }
            continue;
          }
          var r = checkParam(p, toks, i, ctx);
          if (!r.ok) { if (r.range) rangeErr = true; if (r.noIf) noIf = true; continue; }
          tried = true;
          var r3 = go(node.params[k].node, i + r.used, words.concat([r.value]), depth + 1);
          if (r3 && (r3.node.end || upto < toks.length)) return r3;
          if (r3 && !keep) keep = r3;
        }
      }
      if (keep) return keep;
      if (hits.length > 1) { var ea = { kind: 'ambiguous', at: i, word: t, options: hits.map(function (h) { return node.kw[h].word || h; }) }; if (better(ea)) best = { node: node, words: words, error: ea }; return null; }
      if (!tried) {
        // 和真机一致：认不出的关键字报 unrecognized（华为 / H3C 在任何位置都这样）；这个位置要的是参数、值又不对，报 wrong；后面不该再有东西，报 toomany
        var looksValue = /^[\d.:/-]/.test(t) || /\d/.test(t) && !/^[a-z-]+$/i.test(t);
        var kind = depth === 0 && !negate ? 'unrecognized'
          : (!keys.length && !node.params.length) ? 'toomany'
          : (node.params.length && (looksValue || !keys.length)) ? 'wrong' : 'unrecognized';
        var e = { kind: kind, at: i, word: t, range: rangeErr, noIf: noIf };
        if (better(e)) best = { node: node, words: words, error: e };
      }
      return null;
    }
    var out = go(root0, start, words0, 0);
    if (out) { out.negate = negate; return out; }
    if (best) { best.negate = negate; return best; }
    return { node: root0, words: words0, error: { kind: 'unrecognized', at: start, word: toks[start] || '' }, negate: negate };
  }

  // 少数真机否定形式本身允许省略正向命令的参数（如 Cisco 接口视图的 no ip address）。
  // 不能把任意 undo/no 前缀都当成完整命令，否则 `undo vlan` 会绕过 VLAN ID 校验。
  function bareNegationEnd(ctx, w) {
    return !!(w && w.negate && ctx.vendor === 'cisco' && viewKey(ctx.vendor, ctx.view) === 'if' &&
      w.words.slice(1).join(' ').toLowerCase() === 'ip address');
  }

  /* ---------------- 对外 ---------------- */
  function expand(line, ctx) {
    ensure(); ctx = normCtx(ctx);
    var sp = splitLine(line);
    if (!sp.toks.length) return { ok: false, error: { kind: 'incomplete', pos: 0, word: '' } };
    var w = walk(ctx, sp.toks);
    if (w.error) return { ok: false, words: w.words, error: { kind: w.error.kind, pos: sp.pos[w.error.at], word: w.error.word, options: w.error.options || null, range: !!w.error.range, noIf: !!w.error.noIf } };
    if (!w.node.end && !bareNegationEnd(ctx, w)) return { ok: false, words: w.words, error: { kind: 'incomplete', pos: String(line).replace(/\s+$/, '').length, word: '' } };
    return { ok: true, full: w.words.join(' '), words: w.words, desc: w.node.end ? w.node.end.desc : null, negate: !!w.negate };
  }
  function optionsAt(ctx, node, partial) {
    var p = String(partial || '').toLowerCase(), out = [];
    Object.keys(node.kw).sort().forEach(function (k) { if (k.indexOf(p) === 0) out.push({ word: node.kw[k].word || k, desc: node.kw[k].desc || node.kw[k].firstDesc || '' }); });
    return out;
  }
  function help(line, ctx) {
    ensure(); ctx = normCtx(ctx);
    var sp = splitLine(line);
    if (sp.trailing) {
      var w = walk(ctx, sp.toks);
      if (w.error) return { ok: false, items: [], error: { kind: w.error.kind, pos: sp.pos[w.error.at], word: w.error.word } };
      var items = optionsAt(ctx, w.node, '');
      w.node.params.forEach(function (x) {
        items.push(paramHelp(x.p));
        if (x.p.type === 'if' && ctx.dev) ifNames(ctx.dev, ctx.vendor).forEach(function (n) { items.push({ word: n, desc: '本机接口', value: true }); });
        if (x.p.type === 'vid' && ctx.dev && Array.isArray(ctx.dev.vlans)) ctx.dev.vlans.forEach(function (v) { items.push({ word: String(v), desc: '已建 VLAN', value: true }); });
      });
      var cr = !!w.node.end || bareNegationEnd(ctx, w);
      if (cr) items.push({ word: '<cr>', desc: '' });
      return { ok: true, items: items, cr: cr };
    }
    var prev = walk(ctx, sp.toks, sp.toks.length - 1);
    if (prev.error) return { ok: false, items: [], error: { kind: prev.error.kind, pos: sp.pos[prev.error.at], word: prev.error.word } };
    var last = sp.toks[sp.toks.length - 1];
    var its = optionsAt(ctx, prev.node, last);
    if (!its.length) return { ok: false, items: [], error: { kind: sp.toks.length === 1 ? 'unrecognized' : 'wrong', pos: sp.pos[sp.toks.length - 1], word: last } };
    return { ok: true, items: its };
  }
  function complete(line, ctx, opts) {
    ensure(); ctx = normCtx(ctx); opts = opts || {};
    var s = String(line == null ? '' : line), sp = splitLine(s);
    if (sp.trailing) { // 空着按 Tab：列出下一步（真机多数不补，这里给候选）
      var h = help(s, ctx);
      return { line: s, status: h.ok ? (h.items.length ? 'list' : 'none') : 'error', candidates: h.items || [], error: h.error || null };
    }
    var prev = walk(ctx, sp.toks, sp.toks.length - 1);
    if (prev.error) return { line: s, status: 'error', candidates: [], error: { kind: prev.error.kind, pos: sp.pos[prev.error.at], word: prev.error.word } };
    var last = sp.toks[sp.toks.length - 1], head = s.slice(0, sp.pos[sp.toks.length - 1]);
    var its = optionsAt(ctx, prev.node, last);
    // 接口名：g0/0/1 → GigabitEthernet0/0/1
    if (!its.length && prev.node.params.some(function (x) { return x.p.type === 'if'; })) {
      var r = normIf(last, ctx.vendor);
      if (r) return { line: head + r.name + ' ', status: 'unique', candidates: [{ word: r.name, desc: '接口' }] };
      if (ctx.dev) {
        var names = ifNames(ctx.dev, ctx.vendor).filter(function (n) { return n.toLowerCase().indexOf(last.toLowerCase()) === 0; });
        if (names.length === 1) return { line: head + names[0] + ' ', status: 'unique', candidates: [{ word: names[0], desc: '本机接口' }] };
        if (names.length > 1) return { line: s, status: 'list', candidates: names.map(function (n) { return { word: n, desc: '本机接口' }; }) };
      }
    }
    if (!its.length) return { line: s, status: 'none', candidates: [], error: { kind: sp.toks.length === 1 ? 'unrecognized' : 'wrong', pos: sp.pos[sp.toks.length - 1], word: last } };
    var exact = its.filter(function (x) { return x.word.toLowerCase() === last.toLowerCase(); });
    if (its.length === 1 || (exact.length === 1 && its.length === 1)) return { line: head + its[0].word + ' ', status: 'unique', candidates: its };
    if (opts.cycle != null && Number.isFinite(+opts.cycle)) { var pick = its[((+opts.cycle % its.length) + its.length) % its.length]; return { line: head + pick.word + ' ', status: 'cycle', candidates: its, index: ((+opts.cycle % its.length) + its.length) % its.length }; }
    var cp = its.reduce(function (a, x) { var w = x.word, k = 0; while (k < a.length && k < w.length && a[k].toLowerCase() === w[k].toLowerCase()) k++; return a.slice(0, k); }, its[0].word);
    if (cp.length > last.length) return { line: head + cp, status: 'common', candidates: its };
    return { line: s, status: 'list', candidates: its };
  }
  /** 当前视图的整条命令（展开成写法），给候选条 / 速查 */
  function candidates(ctx) {
    ensure(); ctx = normCtx(ctx);
    var out = [], seen = {};
    function rec(node, prefix) {
      if (out.length > 600) return;
      if (node.end && prefix.length) { var c = prefix.join(' '); if (!seen[c]) { seen[c] = 1; out.push({ cmd: c, desc: node.end.desc || '' }); } }
      Object.keys(node.kw).sort().forEach(function (k) { rec(node.kw[k], prefix.concat([node.kw[k].word || k])); });
      node.params.forEach(function (x) { rec(x.node, prefix.concat(['<' + x.p.label + '>'])); });
    }
    rec(merge(roots(ctx)), []);
    return out;
  }
  function ctxOf(dev) {
    if (!dev) return { vendor: 'huawei', view: 'user' };
    var vendor = vendorKey(dev.vendor);
    var view = vendor === 'cisco' ? (dev.cisco && dev.cisco.mode) || 'user' : (dev.cli && (dev.cli.view === 'x-cwuser' ? 'luser' : dev.cli.view)) || 'user-view';
    return { vendor: vendor, view: view, dev: dev };
  }
  /** 出错时直接给出三家原文（需要 NEX_CLI.errors） */
  function errorLines(res, ctx, opts) {
    if (!res || !res.error || !NS.errors) return [];
    opts = opts || {};
    return NS.errors.format(res.error.kind, normCtx(ctx).vendor, { line: opts.line, pos: res.error.pos, prompt: opts.prompt, hint: opts.hint, vars: res.error.kind === 'ambiguous' ? { word: opts.line != null ? String(opts.line).trim() : res.error.word } : null });
  }
  function stats() {
    var s = {};
    Object.keys(GRAMMAR).forEach(function (v) { s[v] = {}; Object.keys(GRAMMAR[v]).forEach(function (w) { s[v][w] = candidates({ vendor: v, view: w === '*' ? 'user' : w }).length; }); });
    return { sources: LOADED.sources.slice(), views: s };
  }
  var API = { version: '1.0.0', addConcrete: addConcrete, complete: complete, help: help, expand: expand, candidates: candidates, ctxOf: ctxOf, loadLibrary: loadLibrary, add: add, reset: reset, errorLines: errorLines,
    normIf: function (t, v) { var r = normIf(t, vendorKey(v)); return r ? r.name : null; }, viewKey: viewKey, stats: stats, _expandPattern: expandPattern };
  NS.complete = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
