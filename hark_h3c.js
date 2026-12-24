/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * H3C 支持：S7506E 型号 + Comware 配置翻译（导入 / 命令行都能用 H3C 写法）+ 按配置自动搭周边拓扑
 * 思路：Comware 和 VRP 大部分命令一样，差异的几处（Vlan-interface、Bridge-Aggregation、port link-mode、
 * port access vlan、link-aggregation group、Ten-GigabitEthernet…）先翻译成 VRP 再交给共用引擎。
 */
(function (root) {
  var NE = root.NE;
  if (!NE || !NE.TEMPLATES) return;

  function range(n, f) { var a = []; for (var i = 0; i < n; i++) a.push(f(i)); return a; }
  NE.TEMPLATES.S7506E = {
    key: 'S7506E', model: 'S7506E', type: 'switch', label: 'H3C 核心交换机', vendor: 'H3C', defaultHost: 'H3C',
    desc: 'H3C S7506E 框式核心：2 号板 48×GE 电口，3 号板 24×GE + 4×10GE',
    ports: range(48, function (i) { return { name: 'GigabitEthernet2/0/' + (i + 1), kind: 'RJ45', speed: '1G' }; })
      .concat(range(24, function (i) { return { name: 'GigabitEthernet3/0/' + (i + 1), kind: 'COMBO', speed: '1G' }; }))
      .concat(range(4, function (i) { return { name: 'Ten-GigabitEthernet3/0/' + (25 + i), kind: 'SFP', speed: '10G' }; }))
  };
  NE.TEMPLATES.S5130 = {
    key: 'S5130', model: 'S5130-52S-EI', type: 'switch', label: 'H3C 接入/汇聚交换机', vendor: 'H3C', defaultHost: 'H3C',
    desc: 'H3C S5130-52S：48×GE 电口 + 4×10GE 光口',
    ports: range(48, function (i) { return { name: 'GigabitEthernet1/0/' + (i + 1), kind: 'RJ45', speed: '1G' }; })
      .concat(range(4, function (i) { return { name: 'Ten-GigabitEthernet1/0/' + (49 + i), kind: 'SFP', speed: '10G' }; }))
  };
  root.NEX_PALETTE = (root.NEX_PALETTE || []).concat([{ key: 'S7506E', ic: 'ic-sw3', name: 'H3C 核心', sub: 'S7506E' }, { key: 'S5130', ic: 'ic-sw3', name: 'H3C 交换机', sub: 'S5130' }]);

  /* ======================= 翻译 ======================= */
  var IPRE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
  function isIp(s) { return IPRE.test(String(s || '')); }
  function maskLen(m) { if (/^\d+$/.test(m)) return +m; return String(m).split('.').reduce(function (a, o) { var n = +o, c = 0; while (n) { c += n & 1; n >>= 1; } return a + c; }, 0); }
  function lenMask(l) { var m = l === 0 ? 0 : (~0 << (32 - l)) >>> 0; return [m >>> 24, (m >>> 16) & 255, (m >>> 8) & 255, m & 255].join('.'); }
  function ip2n(ip) { return ip.split('.').reduce(function (a, o) { return (a * 256 + (+o)) >>> 0; }, 0); }
  function n2ip(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
  function inNet(ip, net, len) { var m = len === 0 ? 0 : (~0 << (32 - len)) >>> 0; return ((ip2n(ip) & m) >>> 0) === ((ip2n(net) & m) >>> 0); }

  function looksH3C(text) {
    return /Vlan-interface\d|Bridge-Aggregation\d|port link-mode (route|bridge)|Ten-GigabitEthernet\d|^\s*irf mode|^\s*mdc Admin|Release 7\d{3}|port link-aggregation group/im.test(String(text || ''));
  }

  function ifName(s) {
    return String(s)
      .replace(/^vlan-interface\s*(\d+)/i, 'Vlanif$1')
      .replace(/^vlan-int\s*(\d+)/i, 'Vlanif$1')
      .replace(/^bridge-aggregation\s*(\d+)/i, 'Eth-Trunk$1')
      .replace(/^bagg\s*(\d+)/i, 'Eth-Trunk$1')
      .replace(/^xge\s*(\d)/i, 'Ten-GigabitEthernet$1');
  }

  // 全局里 H3C 特有、模拟器不模拟的段（整段略过）
  var SKIP_BLOCK = [
    [/^mdc\b/i, 'MDC 多租户，模拟器不涉及'], [/^line\b/i, '登录线路（aux/vty）权限，模拟器不涉及'], [/^role name\b/i, '预定义角色'],
    [/^user-group\b/i, '用户组'], [/^local-user\b/i, '本地账号（含密码哈希，不导入）'], [/^domain\b/i, 'AAA 域']
  ];
  var SKIP_LINE = [
    [/^version\b/i, '版本号'], [/^forward-path-detection\b/i, '转发路径检测'], [/^irf\b/i, 'IRF 堆叠'],
    [/^system-working-mode\b/i, '系统工作模式'], [/^xbar\b/i, '交换网板负载分担'], [/^password-recovery\b/i, '密码恢复开关'],
    [/^scheduler\b/i, '日志设置'], [/^snmp-agent\b/i, 'SNMP（团体字是密文，不导入）'], [/^ntp-service\b/i, 'NTP 时间同步'],
    [/^ssh server enable/i, 'SSH 服务（模拟器里远程登录用 telnet 练）'], [/^bpdu-drop\b/i, 'BPDU 丢弃（H3C 特有）'],
    [/^link-aggregation load-sharing\b/i, '聚合负载分担方式'], [/^domain default\b/i, '默认 AAA 域'], [/^return$/i, '']
  ];

  /**
   * H3C 配置 → { lines: VRP 行, skipped: [{line, why}], sysname, info }
   * info 记下接口、路由等结构，搭周边拓扑用。
   */
  function translate(text) {
    var raw = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var src = [];
    raw.forEach(function (l) {
      l = l.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/^\s*-+\s*More\s*-+\s*/i, '');
      var t = l.trim();
      if (!t) return;
      if (/^[\[<][^\]>]+[\]>]/.test(t)) return; // 提示符行：[xxx]dis cur
      if (/^[a-z]{2,8}$/.test(t) && !/^(return|quit)$/.test(t)) return; // 分页时混进来的字符
      src.push(t);
    });
    var out = [], aggOut = [], skipped = [], sysname = null, aggFlushed = false;
    var info = { routed: [], vlanifs: [], access: [], aggs: {}, trunks: [], routes: [] };
    var i = 0;
    function skipBlock(why, head) {
      skipped.push({ line: head, why: why });
      i++;
      while (i < src.length && src[i] !== '#' && !/^(interface|vlan|line|role|user-group|local-user|domain|mdc)\b/i.test(src[i]) && !/^(ip route-static|sysname|stp|snmp|ssh|ntp)/i.test(src[i])) i++;
    }
    while (i < src.length) {
      var t = src[i];
      if (t === '#') { out.push('#'); i++; continue; }
      var sb = SKIP_BLOCK.filter(function (x) { return x[0].test(t); })[0];
      if (sb && !/^domain default/i.test(t)) { skipBlock(sb[1], t); continue; }
      var sl = SKIP_LINE.filter(function (x) { return x[0].test(t); })[0];
      if (sl) { if (sl[1]) skipped.push({ line: t, why: sl[1] }); i++; continue; }
      var m;
      if ((m = t.match(/^sysname\s+(.+)$/i))) { sysname = m[1].trim(); out.push('sysname ' + sysname); i++; continue; }
      if (/^stp global enable$/i.test(t)) { skipped.push({ line: t, why: '全局 STP 开关（模拟器里 STP 默认开启）' }); i++; continue; }
      if (!aggFlushed && aggOut.length && !/^interface\s/i.test(t) && /^(ip route-static|line|scheduler|snmp|ssh|ntp)/i.test(t)) { out = out.concat(aggOut); aggFlushed = true; }
      if ((m = t.match(/^ip route-static\s+(\S+)\s+(\S+)\s+(\S+)(?:\s+description\s+(.+))?/i))) {
        info.routes.push({ net: m[1], len: maskLen(m[2]), nh: m[3], desc: m[4] || '' });
        out.push(t); i++; continue;
      }
      if ((m = t.match(/^interface\s+(.+)$/i))) {
        var name = ifName(m[1].trim());
        // 先把整段读出来，再按成员口 / 路由口 / 二层口分别翻
        var body = []; i++;
        while (i < src.length && src[i] !== '#' && !/^interface\s/i.test(src[i])) body.push(src[i++]);
        if (/^(NULL|M-GigabitEthernet|LoopBack)/i.test(name)) { if (body.length) skipped.push({ line: 'interface ' + name, why: '管理口 / NULL 口，模拟器不涉及' }); continue; }
        var it = { name: name, desc: '', route: false, ip: null, len: null, vlan: null, agg: null, trunk: false, permit: null, edged: false, bpdu: false };
        body.forEach(function (b) {
          var x;
          if ((x = b.match(/^description\s+(.+)$/i))) it.desc = x[1];
          else if (/^port link-mode route/i.test(b)) it.route = true;
          else if ((x = b.match(/^ip address\s+(\S+)\s+(\S+)/i))) { it.ip = x[1]; it.len = maskLen(x[2]); }
          else if ((x = b.match(/^port access vlan\s+(\d+)/i))) it.vlan = +x[1];
          else if ((x = b.match(/^port link-aggregation group\s+(\d+)/i))) it.agg = +x[1];
          else if (/^port link-type trunk/i.test(b)) it.trunk = true;
          else if ((x = b.match(/^port trunk permit vlan\s+(.+)$/i))) it.permit = x[1];
          else if (/^stp edged-port/i.test(b)) it.edged = true;
          else if (/^bpdu-drop/i.test(b)) it.bpdu = true;
        });
        var outAll = out, isAgg0 = /^Eth-Trunk/i.test(name);
        if (isAgg0) out = aggOut;
        out.push('interface ' + name);
        if (it.desc) out.push('description ' + it.desc);
        var isAggIf = /^Eth-Trunk/i.test(name), isVif = /^Vlanif/i.test(name);
        if (it.agg != null) {
          // 成员口：模拟器里二层属性落在成员口上，先划 VLAN 再加入聚合
          if (it.trunk) { out.push('port link-type trunk'); if (it.permit) out.push('port trunk allow-pass vlan ' + it.permit); }
          else if (it.vlan != null) { out.push('port link-type access'); out.push('port default vlan ' + it.vlan); }
          out.push('eth-trunk ' + it.agg);
          (info.aggs[it.agg] = info.aggs[it.agg] || { id: it.agg, members: [], desc: '', vlan: null }).members.push(name);
        } else {
          if (it.route && !isVif && !isAggIf) out.push('undo portswitch');
          if (it.ip) out.push('ip address ' + it.ip + ' ' + lenMask(it.len));
          if (!isAggIf) {
            if (it.trunk) { out.push('port link-type trunk'); if (it.permit) out.push('port trunk allow-pass vlan ' + it.permit); }
            else if (it.vlan != null) { out.push('port link-type access'); out.push('port default vlan ' + it.vlan); }
            if (it.edged) out.push('stp edged-port enable');
          }
        }
        if (it.bpdu) skipped.push({ line: name + '：bpdu-drop any', why: 'BPDU 丢弃（H3C 特有）' });
        out.push('#');
        out = outAll;
        if (isAggIf) { var g = info.aggs[+name.replace(/\D/g, '')] = info.aggs[+name.replace(/\D/g, '')] || { id: +name.replace(/\D/g, ''), members: [], desc: '', vlan: null }; g.desc = it.desc; g.vlan = it.vlan; }
        else if (isVif) { if (it.ip) info.vlanifs.push({ vlan: +name.replace(/\D/g, ''), ip: it.ip, len: it.len, desc: it.desc }); }
        else if (it.route && it.ip) info.routed.push({ port: name, ip: it.ip, len: it.len, desc: it.desc });
        else if (it.agg == null && it.trunk) info.trunks.push({ port: name, permit: it.permit });
        else if (it.agg == null && it.vlan != null) info.access.push({ port: name, vlan: it.vlan, edge: it.edged || it.bpdu });
        continue;
      }
      if ((m = t.match(/^vlan\s+(\d+)$/i))) { out.push(t); i++; continue; }
      if (/^(undo port trunk permit vlan 1)$/i.test(t)) { i++; continue; }
      skipped.push({ line: t, why: '模拟器暂不支持' });
      i++;
    }
    if (!aggFlushed && aggOut.length) out = out.concat(aggOut);
    return { lines: out, skipped: skipped, sysname: sysname, info: info };
  }

  /** 交互命令行里敲的 H3C 写法 → VRP 命令（可能一变多） */
  function translateCmd(line) {
    var t = String(line || '').trim(), m;
    if (!t) return [line];
    if ((m = t.match(/^(interface|int|inter)\s+(.+)$/i))) return [m[1] + ' ' + ifName(m[2].trim())];
    if (/^port link-mode route$/i.test(t)) return ['undo portswitch'];
    if (/^port link-mode bridge$/i.test(t)) return ['portswitch'];
    if ((m = t.match(/^port access vlan\s+(\d+)$/i))) return ['port link-type access', 'port default vlan ' + m[1]];
    if ((m = t.match(/^port trunk permit vlan\s+(.+)$/i))) return ['port trunk allow-pass vlan ' + m[1]];
    if ((m = t.match(/^undo port trunk permit vlan\s+(.+)$/i))) return ['undo port trunk allow-pass vlan ' + m[1]];
    if ((m = t.match(/^port link-aggregation group\s+(\d+)$/i))) return ['eth-trunk ' + m[1]];
    if (/^stp edged-port$/i.test(t)) return ['stp edged-port enable'];
    if ((m = t.match(/^(display|dis)\s+(.*)$/i))) return [m[1] + ' ' + m[2].replace(/vlan-interface\s*(\d+)/i, 'Vlanif$1').replace(/bridge-aggregation\s*(\d+)/i, 'Eth-Trunk$1').replace(/link-aggregation (summary|verbose)/i, 'eth-trunk')];
    return [line];
  }

  /** display 输出换回 H3C 写法，看起来和真机一致 */
  function toH3CView(l) {
    if (typeof l !== 'string' || /^#\s*备注/.test(l)) return l;
    return l.replace(/\bVlanif(\d+)/g, 'Vlan-interface$1').replace(/\bEth-Trunk(\d+)/g, 'Bridge-Aggregation$1')
      .replace(/^ port default vlan (\d+)$/, ' port access vlan $1').replace(/^ eth-trunk (\d+)$/, ' port link-aggregation group $1')
      .replace(/^ undo portswitch$/, ' port link-mode route').replace(/^ stp edged-port enable$/, ' stp edged-port')
      .replace(/^ port trunk allow-pass vlan /, ' port trunk permit vlan ');
    // vlan batch 交给 comware.js 的 toCW 拆成逐个 vlan 段（Comware 真机写法）
  }
  var origExec = NE.execute;
  NE.execute = function (dev, line) {
    if (!dev || dev.vendor !== 'H3C') return origExec.apply(this, arguments);
    var t = String(line || '').trim();
    if (/^(bpdu-drop|link-aggregation load-sharing|forward-path-detection|xbar|irf |system-working-mode|password-recovery)/i.test(t)) {
      return { lines: ['// 说明：这条是 H3C 特有功能，模拟器只记下、不模拟效果。'] };
    }
    var cmds = translateCmd(line), lines = [], last = null;
    for (var k = 0; k < cmds.length; k++) { last = origExec.call(this, dev, cmds[k]); lines = lines.concat(last.lines || []); }
    if (/^(display|dis)\b/i.test(t)) lines = lines.map(toH3CView);
    var r = Object.assign({}, last); r.lines = lines; return r;
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  root.NEX_H3C = { translate: translate, looksH3C: looksH3C, translateCmd: translateCmd, ifName: ifName, vrpExec: origExec,
    util: { isIp: isIp, maskLen: maskLen, lenMask: lenMask, ip2n: ip2n, n2ip: n2ip, inNet: inNet, esc: esc } };
})(window);
