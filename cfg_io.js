/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：配置导入导出（MQ 自有实现，替换原引擎同名模块）
 *
 * 文件格式（与旧版导出文件兼容）：
 *   @topology v1                       ← 拓扑段，可选
 *   @device <序号> <型号key> <x> <y> <主机名>
 *   @os <序号> linux                   ← 可选，只给 Linux 服务器
 *   @cable <序号A> <端口A> <序号B> <端口B>
 *   @netq <序号A> <端口A> <序号B> <端口B> <单程时延ms> <抖动ms> <丢包%>   ← 连线质量（模拟值，可选；旧版导入会忽略这一行）
 *   @note <x> <y> "<JSON 字符串>"
 *   @zone <x> <y> <宽> <高> <颜色> "<名称>"   ← 分区框（可选）
 *   @end
 *   ==========
 *   设备：<主机名>（<型号>）           ← 每台设备一段 running-config
 *   ==========
 *   ...
 *
 * 对外接口：NE.Import = { parse, parseTopology, plan, buildText, applyConfigText, modelToKey }
 */
(function (root) {
  'use strict';
  var NE = root.NE;
  if (!NE) return;

  // 型号里可能自带括号，如「C9606R (C9600X-SUP-2)」：主机名取到第一个括号，型号取到最后一个括号
  var HEAD = /^\s*设备\s*[:：]\s*([^（(]+?)\s*[（(]\s*(.*?)\s*[)）]\s*$/;
  var RULE = /^\s*={6,}\s*$/;
  var STAMP = /^\s*(配置导出时间|导出时间|生成时间)\s*[:：]/;
  var SECTION_END = /^(#+|!)$/;
  var SUBVIEW = /^(vlan\s+\d+|interface\s+\S+|port-group\s+\S+|acl\s+(number\s+)?\d+|nat\s+address-group\s+\d+)$/i;
  // 其它会进入子视图的命令（只用来判断后面缩进的行属于它）
  var NESTED = /^(ipv4-family\s+unicast|ospf(\s+\d+)?(\s+router-id\s+\S+)?|area\s+\S+|rip(\s+\d+)?|bgp\s+\d+|ip\s+pool\s+\S+|aaa|user-interface\s+.+|firewall\s+zone\s+.+|security-policy|nat-policy|rule\s+name\s+\S+|ipsec\s+(proposal|policy)\s+.+|ike\s+(peer|proposal)\s+.+|stp\s+region-configuration|dhcp\s+server\s+ip-pool\s+\S+|local-user\s+\S+\s+class\s+\S+|line\s+(vty|class|console).*)$/i;
  var DEFINES = /^(acl\s+(number\s+)?\d+|nat\s+address-group\s+\d+)$/i;

  function trim(s) { return String(s == null ? '' : s).trim(); }
  // 华为 / H3C 报 Error:，思科报 % Invalid / % Incomplete …… 两种都算没生效
  var FAIL = /^(Error[: ]|% ?(Invalid|Incomplete|Ambiguous|Unknown|Unrecognized|Bad|Unable|Not allowed)|%\s*Error|Please create RSA)/i;
  function failed(lines) { return (lines || []).some(function (l) { return FAIL.test(trim(l)); }); }
  function isCiscoDev(dev) { return !!(dev && dev.vendor === 'Cisco' && root.NEX_CISCO); }
  function isHostDev(dev) { return !!(dev && (dev.type === 'pc' || dev.type === 'server')); }

  /* ---------------- 型号 ---------------- */
  function modelToKey(model) {
    var m = trim(model);
    if (!m) return null;
    var T = NE.TEMPLATES || {}, keys = Object.keys(T), i;
    for (i = 0; i < keys.length; i++) if (T[keys[i]].model === m || keys[i] === m) return keys[i];
    var u = m.toUpperCase();
    var rules = [
      [/S37\d\d|S27\d\d/, 'S3700'], [/S57\d\d|S67\d\d|S127\d\d/, 'S5700'],
      [/^AR\d|ROUTER|^NE\d/, 'AR6121'], [/^PC$|HOST|WINDOWS/, 'PC'],
      [/S75\d\dE?|S105\d\d|S125\d\d/, 'S7506E'], [/S51\d\d|S55\d\d|S56\d\d/, 'S5130'],
      [/C9300/, 'C9300'], [/C96\d\d/, 'C9600X'], [/ISR4/, 'ISR4331'], [/ASA55/, 'ASA5506']
    ];
    for (i = 0; i < rules.length; i++) if (rules[i][0].test(u) && T[rules[i][1]]) return rules[i][1];
    return null;
  }

  /* ---------------- 拓扑段 ---------------- */
  function parseTopology(lines) {
    var topo = { devices: [], cables: [], notes: [], zones: [] }, os = {}, on = false;
    (lines || []).forEach(function (raw) {
      var t = trim(raw), m;
      if (/^@topology\b/i.test(t)) { on = true; return; }
      if (!on) return;
      if (/^@end\b/i.test(t)) { on = false; return; }
      if ((m = t.match(/^@device\s+(\d+)\s+(\S+)\s+(-?\d+)\s+(-?\d+)\s+(.+)$/))) topo.devices.push({ idx: +m[1], key: m[2], x: +m[3], y: +m[4], hostname: trim(m[5]) });
      else if ((m = t.match(/^@os\s+(\d+)\s+(\S+)$/))) os[+m[1]] = m[2].toLowerCase();
      else if ((m = t.match(/^@cable\s+(\d+)\s+(\S+)\s+(\d+)\s+(\S+)$/))) topo.cables.push({ a: +m[1], aPort: m[2], b: +m[3], bPort: m[4] });
      else if ((m = t.match(/^@netq\s+(\d+)\s+(\S+)\s+(\d+)\s+(\S+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$/))) (topo.netq = topo.netq || []).push({ a: +m[1], aPort: m[2], b: +m[3], bPort: m[4], delay: +m[5], jitter: +m[6], loss: +m[7] });
      else if ((m = t.match(/^@note\s+(-?\d+)\s+(-?\d+)\s+(.+)$/))) {
        var txt = m[3]; try { txt = JSON.parse(txt); } catch (e) { /* 不是 JSON 就当原文 */ }
        topo.notes.push({ x: +m[1], y: +m[2], text: String(txt == null ? '' : txt) });
      }
      else if ((m = t.match(/^@zone\s+(-?\d+)\s+(-?\d+)\s+(\d+)\s+(\d+)\s+(#[0-9a-fA-F]{3,8})\s+(.+)$/))) {
        var zn = m[6]; try { zn = JSON.parse(zn); } catch (e) { /* 原文 */ }
        topo.zones.push({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], color: m[5], name: String(zn == null ? '' : zn) });
      }
    });
    topo.devices.forEach(function (d) { if (os[d.idx]) d.os = os[d.idx]; });
    return topo.devices.length || topo.cables.length || topo.notes.length || topo.zones.length ? topo : null;
  }

  /* ---------------- 分段 ---------------- */
  function parse(text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var topo = parseTopology(lines), blocks = [], loose = [], cur = null, headered = false, inTopo = false;
    lines.forEach(function (raw) {
      var t = trim(raw), m;
      if (/^@topology\b/i.test(t)) { inTopo = true; return; }
      if (inTopo) { if (/^@end\b/i.test(t)) inTopo = false; return; }
      if (/^@(device|cable|note|os)\b/i.test(t) || RULE.test(t) || STAMP.test(t)) return;
      if ((m = t.match(HEAD))) { headered = true; cur = { hostname: m[1], model: m[2], lines: [] }; blocks.push(cur); return; }
      (cur ? cur.lines : loose).push(raw);
    });
    if (!headered) {
      var keep = loose.filter(function (l) { return trim(l); });
      if (keep.length) blocks.push({ hostname: null, model: null, lines: keep });
    }
    return { blocks: blocks.filter(function (b) { return b.lines.some(function (l) { return trim(l); }); }), headered: headered, topo: topo };
  }

  /* ---------------- 重放计划 ---------------- */
  // 旧文件里 S3700 的电口写作 GigabitEthernet0/0/5-24，现在叫 Ethernet0/0/5-24
  function fixS3700(dev, line, renamed) {
    if (dev.key !== 'S3700' || !/^(interface|port-group|undo\s+interface)\b/i.test(line)) return line;
    return line.replace(/GigabitEthernet0\/0\/(\d+)\b/g, function (all, n) {
      if (+n >= 5 && +n <= 24) return 'Ethernet0/0/' + n;
      return renamed && renamed[all] ? renamed[all] : all;
    });
  }

  function planHost(src) {
    var cmds = [], unknown = [], extra = [], v4 = {}, v6 = {};
    function out4() { if (v4.ip && v4.mask) cmds.push('ip ' + v4.ip + ' ' + v4.mask + (v4.gw ? ' ' + v4.gw : '')); v4 = {}; }
    function out6() { if (v6.ip && v6.len != null) cmds.push('ipv6 ' + v6.ip + ' ' + v6.len + (v6.gw ? ' ' + v6.gw : '')); v6 = {}; }
    src.forEach(function (t) {
      var m;
      if (SECTION_END.test(t) || /^sysname\b/i.test(t) || /^#/.test(t)) return;
      if (/^(http|dns|ftp)\s+server\s+(enable|disable)$/i.test(t) || /^dns\s+add\s+\S+\s+\S+$/i.test(t) || /^dns\s+\S+$/i.test(t) || /^os\s+(linux|windows)$/i.test(t)) { extra.push(t); return; }
      if ((m = t.match(/^ipv6\s+address\s+(\S+)\s+(\d+)$/i))) { out6(); v6 = { ip: m[1], len: m[2] }; }
      else if ((m = t.match(/^ipv6\s+gateway\s+(\S+)$/i))) v6.gw = m[1];
      else if ((m = t.match(/^ipv6\s+(\S+)\s+(\d+)(?:\s+(\S+))?$/i))) { out6(); v6 = { ip: m[1], len: m[2], gw: m[3] }; }
      else if ((m = t.match(/^ip\s+address\s+(\S+)\s+(\S+)$/i))) { out4(); v4 = { ip: m[1], mask: m[2] }; }
      else if ((m = t.match(/^ip\s+gateway\s+(\S+)$/i))) v4.gw = m[1];
      else if ((m = t.match(/^ip\s+(\S+)\s+(\S+)(?:\s+(\S+))?$/i))) { out4(); v4 = { ip: m[1], mask: m[2], gw: m[3] }; }
      else unknown.push(t);
    });
    out4(); out6();
    // 地址和服务命令用通用写法先配好，最后再切系统（Linux 下这些便利命令不可用，切系统不影响已配的地址和服务）
    var osl = extra.filter(function (t) { return /^os\s/i.test(t); });
    return { cmds: cmds.concat(extra.filter(function (t) { return !/^os\s/i.test(t); }), osl), unknown: unknown };
  }

  /** 思科：show running-config → enable / configure terminal 逐条重放，缩进变浅就 exit */
  var CISCO_SKIP = /^(!.*|Building configuration.*|Current configuration.*|version\s.*|end|: .*|:|ASA Version.*|Cryptochecksum.*|names|Last configuration change.*)$/i;
  // 「软退出」：只有设备真的在子模式里才 exit（命令没进去子模式时，硬 exit 会把全局配置模式也退掉）
  var SOFT_EXIT = '\u0000exit';
  function planCisco(lines) {
    // 一行后面跟着缩进更深的行，才算进入了子模式；缩进变浅时 exit 回去
    var out = ['enable', 'configure terminal'], st = [], rows = [];
    (lines || []).forEach(function (raw) {
      var r = String(raw).replace(/\s+$/, ''), t = trim(r);
      if (!t || CISCO_SKIP.test(t)) return;
      rows.push({ t: t, d: (r.match(/^ */) || [''])[0].length });
    });
    // 思科路由器 / ASA 的接口出厂是关的，running-config 里没写 shutdown 就表示开着 —— 重放时要补 no shutdown
    var inIf = false, shut = false;
    function closeIf() { if (inIf && !shut) out.push('no shutdown'); inIf = false; shut = false; }
    rows.forEach(function (row, i) {
      if (row.d === 0) closeIf();
      while (st.length && st[st.length - 1] >= row.d) { out.push(SOFT_EXIT); st.pop(); }
      if (row.d === 0 && /^interface\s+(?!range)\S+/i.test(row.t) && !/^interface\s+management/i.test(row.t)) inIf = true;
      if (row.d > 0 && /^shutdown$/i.test(row.t)) shut = true;
      out.push(row.t);
      var nx = rows[i + 1];
      if (nx && nx.d > row.d) st.push(row.d);
    });
    closeIf();
    out.push('end');
    return { cmds: out, unknown: [] };
  }

  /**
   * running-config 只是一份结果快照，要补上 system-view / quit / return 才能逐条重放。
   * ACL、NAT 地址池会被接口引用，整段提到最前面先建。
   */
  function plan(dev, lines, legacy) {
    var renamed = legacy && legacy.get && legacy.get(dev.id);
    var rn = {}; if (renamed) renamed.forEach(function (v, k) { rn[k] = v; });
    var src = (lines || []).map(trim).filter(Boolean).map(function (l) { return fixS3700(dev, l, rn); });
    if (isHostDev(dev)) {
      var hp = planHost(src);
      // Linux 服务器上 ip / http 这类便利命令不可用：先临时切回 Windows 配好，最后再切回 Linux
      var wantLinux = dev.os === 'linux' || hp.cmds.some(function (c) { return /^os\s+linux$/i.test(c); });
      if (dev.type === 'server' && wantLinux) hp.cmds = ['os windows'].concat(hp.cmds.filter(function (c) { return !/^os\s/i.test(c); }), ['os linux']);
      return hp;
    }
    if (isCiscoDev(dev)) return planCisco(lines);

    // 每行带上缩进深度（缩进表示视图层级：「ospf 1」下一格是 area，area 下两格是 network）
    var rowsAll = (lines || []).map(function (raw) {
      var r = String(raw).replace(/\s+$/, ''), t = trim(r);
      return t ? { t: fixS3700(dev, t, rn), d: (r.match(/^ */) || [''])[0].length } : null;
    }).filter(Boolean);
    // 定义段（ACL、NAT 地址池）前置：会被接口引用，要先建
    var first = [], rest = [];
    for (var i = 0; i < rowsAll.length;) {
      if (DEFINES.test(rowsAll[i].t) && rowsAll[i].d === 0) {
        while (i < rowsAll.length && !SECTION_END.test(rowsAll[i].t)) first.push(rowsAll[i++]);
        if (i < rowsAll.length) i++;
        rest.push({ t: '#', d: 0 });
      } else rest.push(rowsAll[i++]);
    }
    var rows = first.concat(rest);
    var cmds = [], level = 0, stack = []; // level 0 用户视图，1 系统视图；stack 记录已进入的子视图缩进
    function up() { if (level) { cmds.push('return'); level = 0; stack = []; } }
    // 没有缩进的配置（手写、或翻译过来的）只能按老办法：进子视图的命令开新视图，其余命令留在当前视图
    var indented = rows.some(function (r) { return r.d > 0; });
    rows.forEach(function (row, k) {
      var t = row.t;
      // 段落分隔：只认顶格的 #（BGP 这类段里缩进的 # 只是排版）
      if ((SECTION_END.test(t) && row.d === 0) || /^return$/i.test(t)) { up(); return; }
      if (SECTION_END.test(t)) return;
      if (!indented) {
        if (level === 0) { cmds.push('system-view'); level = 1; }
        if ((SUBVIEW.test(t) && !/^port-group\s+group-member\b/i.test(t)) || (NESTED.test(t) && !/^area\s/i.test(t))) { while (stack.length) { cmds.push('quit'); stack.pop(); } cmds.push(t); stack.push(0); return; }
        if (/^area\s/i.test(t) && stack.length) { while (stack.length > 1) { cmds.push('quit'); stack.pop(); } cmds.push(t); stack.push(1); return; }
        cmds.push(t); return;
      }
      if (level === 0) { cmds.push('system-view'); level = 1; }
      while (stack.length && stack[stack.length - 1] >= row.d) { cmds.push('quit'); stack.pop(); }
      cmds.push(t);
      // 后面紧跟着更深缩进的行，说明这一行进入了子视图
      var nx = rows[k + 1];
      if (nx && nx.d > row.d && !SECTION_END.test(nx.t)) stack.push(row.d);
    });
    up();
    return { cmds: cmds, unknown: [] };
  }

  /* ---------------- 导出 ---------------- */
  function buildText(opts) {
    var o = opts || {}, N = NE.Net || {}, devs = N.devices || [], idx = {};
    devs.forEach(function (d, i) { idx[d.id] = i; });
    var out = [
      '# ============================================================',
      '# 网络设备模拟器 拓扑与配置导出',
      '# 时间：' + (o.time || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 19).replace('T', ' ') + '（北京时间）'),
      '# 读回：在模拟器里点「导入配置」，先按 @topology 段还原设备位置和连线，再逐台重放配置。',
      '# ============================================================', '',
      '@topology v1'
    ];
    devs.forEach(function (d, i) {
      out.push('@device ' + i + ' ' + d.key + ' ' + Math.round(d.x) + ' ' + Math.round(d.y) + ' ' + d.hostname);
      if (d.type === 'server' && d.os === 'linux') out.push('@os ' + i + ' linux');
    });
    (N.cables || []).forEach(function (c) {
      var a = idx[c.aDeviceId], b = idx[c.bDeviceId];
      if (a == null || b == null) return;
      var pa = devs[a].ports.filter(function (p) { return p.id === c.aPortId; })[0];
      var pb = devs[b].ports.filter(function (p) { return p.id === c.bPortId; })[0];
      if (pa && pb) out.push('@cable ' + a + ' ' + pa.name + ' ' + b + ' ' + pb.name);
      var q = c.netq;
      if (pa && pb && q && (+q.delay || +q.jitter || +q.loss)) out.push('@netq ' + a + ' ' + pa.name + ' ' + b + ' ' + pb.name + ' ' + (+q.delay || 0) + ' ' + (+q.jitter || 0) + ' ' + (+q.loss || 0));
    });
    (N.labels || []).forEach(function (n) {
      if (trim(n.text)) out.push('@note ' + Math.round(n.x) + ' ' + Math.round(n.y) + ' ' + JSON.stringify(String(n.text)));
    });
    (N.zones || []).forEach(function (z) {
      out.push('@zone ' + Math.round(z.x) + ' ' + Math.round(z.y) + ' ' + Math.round(z.w) + ' ' + Math.round(z.h) + ' ' + (z.color || '#2f81f7') + ' ' + JSON.stringify(String(z.name || '')));
    });
    out.push('@end', '');
    var bar = new Array(67).join('=');
    devs.forEach(function (d) {
      out.push(bar, '设备：' + d.hostname + '（' + d.model + '）', bar);
      var cfg = isCiscoDev(d) ? root.NEX_CISCO.runningConfig(d).slice() : NE.runningConfig(d);
      // H3C 导出用 Comware 写法（Vlan-interface、port access vlan、port trunk permit vlan、acl advanced …），拿去真机能直接用
      if (!isCiscoDev(d) && d.vendor === 'H3C' && root.NEX_COMWARE && root.NEX_COMWARE.toCW) cfg = root.NEX_COMWARE.toCW(d, cfg);
      // 思科的 RSA 密钥真机存在 NVRAM，不在 running-config 里；导出文件要带上，否则读回后 SSH 配不上
      if (isCiscoDev(d) && d.cisco && d.cisco.rsa) {
        // 真机生成密钥要先有主机名和域名，所以放在 ip domain name 之后（没有就放在 ip ssh 之前）
        var hi = cfg.findIndex(function (l) { return /^ip domain[- ]name\s/.test(l); });
        if (hi < 0) hi = cfg.findIndex(function (l) { return /^ip ssh\s/.test(l); }) - 1;
        if (hi < -1) hi = cfg.findIndex(function (l) { return /^hostname\s/.test(l); });
        cfg.splice(hi + 1, 0, 'crypto key generate rsa modulus 2048');
      }
      out.push.apply(out, cfg);
      out.push('');
    });
    return out.join('\n');
  }

  /* ---------------- 应用 ---------------- */
  function exec(dev, c) {
    try { return NE.execute(dev, c); } catch (e) { return { lines: ['Error: ' + e.message] }; }
  }
  function backToUser(dev) {
    if (typeof NE.resetCli === 'function') NE.resetCli(dev);
    else if (dev.cli) { dev.cli.view = 'user-view'; dev.cli.stack = []; dev.cli.pending = null; }
  }
  function portOf(dev, name) { return dev.ports.filter(function (p) { return p.name === name; })[0] || null; }

  /** 旧版 S3700 连线：GigabitEthernet0/0/n 可能指电口 Ethernet0/0/n */
  function legacyCablePort(dev, name, peer) {
    if (dev.key !== 'S3700') return { name: name };
    var m = String(name).match(/^GigabitEthernet0\/0\/(\d+)$/i);
    if (!m) return { name: name };
    var n = +m[1];
    if (n >= 5 && n <= 24) return { name: 'Ethernet0/0/' + n, warn: dev.hostname + ' ' + name + ' 是旧写法，已换成 Ethernet0/0/' + n };
    if (n <= 4 && peer && peer.kind === 'RJ45') return { name: 'Ethernet0/0/' + n, warn: dev.hostname + ' ' + name + '：对端是电口，按旧文件的电口 Ethernet0/0/' + n + ' 接' };
    return { name: name };
  }

  function applyConfigText(text, opts) {
    var o = opts || {}, N = NE.Net, parsed = parse(text);
    if (!parsed.blocks.length && !parsed.topo) {
      return { ok: false, message: '文件里没找到能识别的配置。请选「导出配置」生成的文件，或设备的 display current-configuration 文本。', results: [] };
    }
    var target = o.target || null;
    if (!parsed.headered && !target && N.devices.length === 1) target = N.devices[0];
    if (!parsed.headered && !target && parsed.blocks.length) {
      return { ok: false, message: '这份配置没有「设备：名字（型号）」表头，不知道该配到哪台设备。先双击打开那台设备再导入，或在设备命令行上方点「导入配置」。', results: [] };
    }

    var results = [], warnings = [], legacy = new Map(), born = {}, created = 0, wires = 0, notes = 0;
    var baseY = N.devices.length ? Math.max.apply(null, N.devices.map(function (d) { return d.y; })) + 190 : 60, slot = 0;
    function spot() { var p = { x: 60 + (slot % 4) * 300, y: baseY + Math.floor(slot / 4) * 220 }; slot++; return p; }

    // 1) 拓扑：设备就位、连线、注释
    if (parsed.topo) {
      var byIdx = {};
      parsed.topo.devices.forEach(function (td) {
        var d = N.devices.filter(function (x) { return x.hostname === td.hostname; })[0];
        if (d) { d.x = td.x; d.y = td.y; }
        else {
          var key = (NE.TEMPLATES && NE.TEMPLATES[td.key]) ? td.key : modelToKey(td.key);
          if (!key) { warnings.push('设备「' + td.hostname + '」型号 ' + td.key + ' 认不出，已跳过'); return; }
          d = N.addDevice(key, td.x, td.y, { os: td.os });
          d.hostname = td.hostname; born[d.hostname] = 1; created++;
        }
        byIdx[td.idx] = d;
      });
      // 新格式文件里 S3700 的电口就叫 Ethernet0/0/x；只要出现过，就说明不是旧文件，不套旧写法规则
      var newStyle = {};
      parsed.topo.cables.forEach(function (c) { if (/^Ethernet0\/0\//i.test(c.aPort)) newStyle[c.a] = 1; if (/^Ethernet0\/0\//i.test(c.bPort)) newStyle[c.b] = 1; });
      parsed.blocks.forEach(function (b) { if (b.lines.some(function (l) { return /^\s*interface\s+Ethernet0\/0\//i.test(l); })) parsed.topo.devices.forEach(function (td) { if (td.hostname === b.hostname) newStyle[td.idx] = 1; }); });
      var claimedPorts = Object.create(null);
      parsed.topo.cables.forEach(function (c) {
        var A = byIdx[c.a], B = byIdx[c.b];
        if (!A || !B) { warnings.push('连线 ' + c.aPort + ' ↔ ' + c.bPort + '：设备缺失'); return; }
        var fa = newStyle[c.a] ? { name: c.aPort } : legacyCablePort(A, c.aPort, portOf(B, c.bPort));
        var fb = newStyle[c.b] ? { name: c.bPort } : legacyCablePort(B, c.bPort, portOf(A, fa.name));
        [fa, fb].forEach(function (f) { if (f.warn) warnings.push(f.warn); });
        var pa = portOf(A, fa.name), pb = portOf(B, fb.name);
        if (!pa || !pb) { warnings.push(A.hostname + ' ' + c.aPort + ' ↔ ' + B.hostname + ' ' + c.bPort + '：端口不存在'); return; }
        var keyA = A.id + '|' + pa.id, keyB = B.id + '|' + pb.id;
        if (claimedPorts[keyA] || claimedPorts[keyB]) { warnings.push('导入拓扑中端口被多条连线引用，跳过冲突连线：' + A.hostname + ' ' + pa.name + ' ↔ ' + B.hostname + ' ' + pb.name); return; }
        claimedPorts[keyA] = claimedPorts[keyB] = 1;
        if (A.id === B.id) { warnings.push(A.hostname + ' ' + pa.name + ' ↔ ' + pb.name + '：不能连接到同一台设备'); return; }
        var ma = pa.kind === 'COMBO' ? null : pa.kind, mb = pb.kind === 'COMBO' ? null : pb.kind;
        if (ma && mb && ma !== mb) { warnings.push(A.hostname + ' ' + pa.name + ' ↔ ' + B.hostname + ' ' + pb.name + '：光口与电口不能互连'); return; }
        var same = N.cables.some(function (x) {
          return (x.aPortId === pa.id && x.bPortId === pb.id) || (x.aPortId === pb.id && x.bPortId === pa.id);
        });
        if (same) { wires++; return; }
        var oldIds = [];
        if (pa.cableId) oldIds.push(pa.cableId);
        if (pb.cableId && oldIds.indexOf(pb.cableId) < 0) oldIds.push(pb.cableId);
        var oldCables = oldIds.map(function (id) {
          var old = N.getCable(id);
          if (!old) return null;
          var oa = N.getDevice(old.aDeviceId), ob = N.getDevice(old.bDeviceId);
          return { id: id, a: oa, pa: oa && N.getPort(oa, old.aPortId), b: ob, pb: ob && N.getPort(ob, old.bPortId),
            fault: old.fault, down: old.down, netq: old.netq };
        });
        oldCables.forEach(function (old) {
          if (!old) return;
          warnings.push('导入拓扑替换原有连线：' + (old.a && old.a.hostname || '?') + ' ' + (old.pa && old.pa.name || '?') + ' ↔ ' + (old.b && old.b.hostname || '?') + ' ' + (old.pb && old.pb.name || '?'));
          N.removeCable(old.id);
        });
        // 端口上若残留了不存在的线缆引用，清掉悬空占用后再恢复文件中的连接。
        if (pa.cableId || pb.cableId) {
          var stale = [pa.cableId, pb.cableId].filter(function (id, i, a) { return id && a.indexOf(id) === i && !N.getCable(id); });
          if (stale.length) N.devices.forEach(function (d) { d.ports.forEach(function (p) { if (stale.indexOf(p.cableId) >= 0) p.cableId = null; }); });
        }
        var r = N.addCable(A, pa, B, pb);
        if (r && r.ok) {
          wires++;
          [[A, c.aPort, fa.name], [B, c.bPort, fb.name]].forEach(function (x) {
            if (x[1] !== x[2]) { if (!legacy.has(x[0].id)) legacy.set(x[0].id, new Map()); legacy.get(x[0].id).set(x[1], x[2]); }
          });
        } else {
          // 新连线若因异常失败，恢复刚才腾出的旧连接，避免导入错误扩大数据损失。
          oldCables.forEach(function (old) {
            if (!old || !old.a || !old.pa || !old.b || !old.pb || old.pa.cableId || old.pb.cableId) return;
            var back = N.addCable(old.a, old.pa, old.b, old.pb);
            if (back && back.ok) { if (old.fault != null) back.cable.fault = old.fault; if (old.down != null) back.cable.down = old.down; if (old.netq) back.cable.netq = old.netq; }
          });
          warnings.push(A.hostname + ' ' + pa.name + ' ↔ ' + B.hostname + ' ' + pb.name + '：' + ((r && r.message) || '连不上'));
        }
      });
      // 连线质量（@netq，模拟值）：按两端设备序号 + 端口名找到连线再写回 cable.netq
      (parsed.topo.netq || []).forEach(function (q) {
        var A = byIdx[q.a], B = byIdx[q.b]; if (!A || !B) return;
        var pa = portOf(A, q.aPort), pb = portOf(B, q.bPort); if (!pa || !pb || !pa.cableId || pa.cableId !== pb.cableId) { warnings.push('连线质量 ' + q.aPort + ' ↔ ' + q.bPort + '：连线不存在，已跳过'); return; }
        var v = { delay: Math.max(0, Math.min(10000, q.delay)), jitter: Math.max(0, Math.min(10000, q.jitter)), loss: Math.max(0, Math.min(100, q.loss)) };
        if (root.NEX_NETQ && root.NEX_NETQ.setLink) root.NEX_NETQ.setLink(pa.cableId, v);
        else { var cb = N.cables.filter(function (x) { return x.id === pa.cableId; })[0]; if (cb) cb.netq = v; }
      });
      (parsed.topo.zones || []).forEach(function (z) {
        N.zones = N.zones || [];
        var dupz = N.zones.some(function (o) { return Math.abs(o.x - z.x) < 2 && Math.abs(o.y - z.y) < 2 && o.name === z.name; });
        if (!dupz) N.zones.push({ id: 'zone' + Math.random().toString(36).slice(2, 8), x: z.x, y: z.y, w: Math.max(80, z.w), h: Math.max(60, z.h), name: z.name, color: z.color });
      });
      parsed.topo.notes.forEach(function (n) {
        var dup = (N.labels || []).some(function (l) { return Math.abs(l.x - n.x) < 2 && Math.abs(l.y - n.y) < 2 && String(l.text) === n.text; });
        if (!dup) { N.addLabel(n.x, n.y, n.text); notes++; }
      });
    }

    // 2) 配置：逐台重放
    parsed.blocks.forEach(function (b) {
      var dev = b.hostname ? N.devices.filter(function (d) { return d.hostname === b.hostname; })[0] : target;
      var isNew = !!(dev && born[dev.hostname]);
      if (!dev) {
        var key = modelToKey(b.model);
        if (!key) {
          results.push({ hostname: b.hostname || '(未命名)', model: b.model || '', isNew: false, total: 0, applied: 0, failed: [], unknown: [],
            skip: b.hostname ? '型号' + (b.model ? '「' + b.model + '」' : '') + '认不出，画布上也没有叫「' + b.hostname + '」的设备，已跳过。' : '没有表头，也不知道配给哪台设备，已跳过。' });
          return;
        }
        var p = spot();
        dev = N.addDevice(key, p.x, p.y);
        if (b.hostname) dev.hostname = b.hostname;
        isNew = true; created++;
      }
      var pl = plan(dev, b.lines, legacy), bad = [], ok = 0;
      pl.cmds.forEach(function (c) {
        if (c === SOFT_EXIT) { if (dev.cisco && !/^(config|priv|user)$/.test(dev.cisco.mode)) exec(dev, 'exit'); return; }
        var r = exec(dev, c);
        // 思科 enable 会问密码：重放时直接回车（新设备没有密码；有密码的在后面配置里重新设）
        for (var k = 0; k < 3 && dev.cisco && dev.cisco.pending; k++) exec(dev, '');
        if (failed(r.lines) || r.failed) bad.push({ cmd: c, lines: r.lines }); else ok++;
      });
      backToUser(dev);
      results.push({ hostname: dev.hostname, model: dev.model, isNew: isNew, total: pl.cmds.filter(function (c) { return c !== SOFT_EXIT; }).length, applied: ok, failed: bad, unknown: pl.unknown, skip: '' });
    });

    var nBad = results.reduce(function (n, r) { return n + r.failed.length; }, 0);
    var nSkip = results.filter(function (r) { return r.skip; }).length;
    var msg = '共处理 ' + results.length + ' 段配置' + (created ? '，新建 ' + created + ' 台设备' : '') + (wires ? '，还原 ' + wires + ' 条连线' : '') +
      (notes ? '，恢复 ' + notes + ' 条注释' : '') + (nBad ? '，' + nBad + ' 条命令未生效' : '，全部命令生效') + (nSkip ? '，' + nSkip + ' 段已跳过' : '') +
      (warnings.length ? '，' + warnings.length + ' 条连线有异常' : '') + '。';
    return { ok: true, headered: parsed.headered, hasTopology: !!parsed.topo, results: results, created: created, wires: wires, notes: notes,
      warnings: warnings, bad: nBad, skipped: nSkip, message: msg };
  }

  NE.Import = { parse: parse, parseTopology: parseTopology, plan: plan, buildText: buildText, applyConfigText: applyConfigText, modelToKey: modelToKey };
})(window);
