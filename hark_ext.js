/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 引擎扩展（NEX）—— 只放逻辑，不放数据、不碰界面
 * ------------------------------------------------------------
 * 读：CMDLIB（命令库：命令写法 + 中文备注 + 报错说明）
 *     LABLIB（方案库：每个实验的成品配置）
 * 提供：
 *   NEX.noteFor(命令, 视图)        查一条命令的中文备注
 *   NEX.afterExec(dev, 命令, 回显, 执行前视图)  执行后补中文说明和备注（引擎 execute 里调用）
 *   NEX.annotateConfig(dev)       当前配置逐行配上备注 → [{t, n}]
 *   NEX.applyAnswer(实验id)        一键载入成品配置
 *   NEX.notesOn                   备注开关
 * 另外在这里注册新增设备型号（CloudEngine S16700 核心交换机）。
 */
(function (root) {
  var NE = root.NE || {};
  var LIB = root.CMDLIB || { cmds: [], vrp: [], hints: { huawei: [], special: {} } };

  /* ---------------- 新增设备：华为最新园区核心交换机 ---------------- */
  var NEW_TEMPLATES = {
    S16700: {
      key: 'S16700',
      model: 'CloudEngine S16700-4',
      type: 'switch',
      label: '核心交换机',
      vendor: 'Huawei',
      // 框式核心：模拟 1 号槽 16×10GE 光口业务板 + 2 号槽 8×GE 电口业务板
      desc: '框式核心：16×10GE 光口 + 8×GE 电口（模拟两块业务板）',
      ports: [].concat(
        Array.from({ length: 16 }, function (_, i) { return { name: '10GE1/0/' + i, kind: 'SFP', speed: '10G' }; }),
        Array.from({ length: 8 }, function (_, i) { return { name: 'GigabitEthernet2/0/' + i, kind: 'RJ45', speed: '1G' }; })
      )
    }
  };
  if (NE.TEMPLATES) Object.keys(NEW_TEMPLATES).forEach(function (k) { NE.TEMPLATES[k] = NEW_TEMPLATES[k]; });
  root.NEX_PALETTE = [{ key: 'S16700', ic: 'ic-sw3', name: '核心交换机', sub: 'CloudEngine S16700' }];

  /* ---------------- 命令 → 备注 匹配 ---------------- */
  var VIEW_OF_MODE = { user: 'user-view', system: 'system-view', 'if': 'interface-view', pg: 'portgroup-view', vlan: 'vlan-view',
    vlanif: 'vlanif-view', vty: 'vty-view', aaa: 'aaa-view' };
  var VIEW_ALIAS = { zone: 'zone-view', policy: 'policy-rule-view', ipsec: 'ipsec-policy-view', vty: 'vty-view', aaa: 'aaa-view' };

  function compileSyntax(p) {
    // 把 cmdlib.js 的 <vid> <if:...> 等类型参数和 VRP 帮助里的 <中文> 统一成一种
    return String(p).split(' / ').map(function (variant) {
      return variant.trim().split(/\s+/).map(function (t) {
        if (/^\[.*\]$/.test(t)) return { opt: true, dot: t.indexOf('.') >= 0 };
        if (/^<.*>/.test(t)) return { param: true, rest: /\*>$/.test(t), dot: /<[^>]*>\.<[^>]*>/.test(t) };
        if (t.indexOf('|') >= 0) return { alt: t.toLowerCase().split('|') };
        return { lit: t.toLowerCase() };
      });
    });
  }
  var ENTRIES = [];
  (LIB.cmds || []).forEach(function (c) {
    if (c.b !== 'huawei') return;
    ENTRIES.push({ views: (c.m || []).map(function (m) { return m === '*' ? '*' : (VIEW_OF_MODE[m] || m); }), forms: compileSyntax(c.p), n: c.n });
  });
  (LIB.vrp || []).forEach(function (c) {
    ENTRIES.push({ views: [VIEW_ALIAS[c.v] || c.v], forms: compileSyntax(c.p), n: c.n, cfg: c.v === 'cfg' });
  });

  function tokenize(line) {
    var toks = String(line).trim().split(/\s+/).filter(Boolean);
    var out = [];
    toks.forEach(function (t) {
      var m = t.match(/^(vlanif)(\d+)$/i);
      if (m) { out.push(m[1], m[2]); return; }
      out.push(t);
    });
    return out;
  }
  function matchForm(form, toks) {
    var j = 0, score = 0;
    for (var i = 0; i < form.length; i++) {
      var f = form[i], t = toks[j];
      if (f.opt) { if (t != null && (!f.dot || t.indexOf('.') >= 0)) j++; continue; }
      if (t == null) return -1;
      var low = t.toLowerCase();
      if (f.lit != null) {
        if (f.lit.indexOf(low) !== 0) return -1;
        score += low === f.lit ? 3 : 2; j++;
      } else if (f.alt) {
        if (!f.alt.some(function (a) { return a.indexOf(low) === 0; })) return -1;
        score += 2; j++;
      } else if (f.param) {
        if (f.dot && t.indexOf('.') < 0) return -1;
        if (!f.dot && /^[a-z].*\d+\/\d+\/\d+\.\d+$/i.test(t)) return -1;
        if (f.rest || i === form.length - 1 && form.every(function (x, k) { return k <= i || x.opt; })) {
          if (i === form.length - 1) { j = toks.length; score += 1; continue; }
        }
        score += 1; j++;
      }
    }
    return j === toks.length ? score : -1;
  }
  function noteFor(line, view, cfg) {
    var toks = tokenize(line);
    if (!toks.length) return '';
    var best = null, bestScore = -1;
    for (var k = 0; k < ENTRIES.length; k++) {
      var e = ENTRIES[k];
      if (!e.n) continue;
      for (var f = 0; f < e.forms.length; f++) {
        var s = matchForm(e.forms[f], toks);
        if (s < 0) continue;
        if (view && (e.views.indexOf(view) >= 0)) s += 1.5;
        if (cfg && e.cfg) s += 1.5;
        if (s > bestScore) { bestScore = s; best = e; }
      }
    }
    if (best) return best.n;
    if (/^undo$/i.test(toks[0]) && toks.length > 1) {
      var n = noteFor(toks.slice(1).join(' '), view, cfg);
      return n ? '取消：' + n : '';
    }
    return '';
  }

  /* ---------------- 英文回显 → 中文说明 ---------------- */
  var HINTS = (LIB.hints && LIB.hints.huawei || []).map(function (h) { return { re: new RegExp(h[0]), text: h[1], special: h[2] }; });
  var SPECIAL = (LIB.hints && LIB.hints.special) || {};
  function hintFor(lineText, raw) {
    for (var i = 0; i < HINTS.length; i++) {
      var h = HINTS[i];
      if (!h.re.test(lineText)) continue;
      var sp = h.special && SPECIAL[h.special];
      if (sp && new RegExp(sp.cmd, 'i').test(raw)) return sp.text;
      return h.text;
    }
    return null;
  }

  var NEX = {
    notesOn: true,
    noteFor: noteFor,
    afterExec: function (dev, raw, lines, prevView) {
      raw = String(raw == null ? '' : raw);
      var out = [], hadError = false;
      for (var i = 0; i < lines.length; i++) {
        var l = lines[i];
        out.push(l);
        if (typeof l !== 'string') continue;
        if (/^\s*Error/.test(l)) hadError = true;
        var h = hintFor(l.trim(), raw);
        if (h) {
          var next = lines[i + 1];
          if (!(typeof next === 'string' && /^\s*\/\/ /.test(next))) out.push('// ' + h);
        }
      }
      var t = raw.trim();
      if (hadError && dev && dev.vendor !== 'Cisco') {
        var x = t.split(/\s+/)[0].toLowerCase(), CIS = { show: 'display', sh: 'display', 'configure': 'system-view', conf: 'system-view', enable: 'system-view（华为没有 enable，直接 system-view）', en: 'system-view', no: 'undo', exit: 'quit', end: 'return', write: 'save', wr: 'save', hostname: 'sysname', 'switchport': 'port link-type / port default vlan' };
        if (CIS[x]) out.push('// 这是华为设备：思科的 ' + x + ' 在华为写 ' + CIS[x] + '。');
      }
      if (NEX.notesOn && t && !hadError && !/\?$/.test(t) && !/^(y|n|yes|no)$/i.test(t) && !(dev && dev.cli && dev.cli.pending && !lines.length)) {
        var n = noteFor(t, prevView);
        if (n) out.push('# 备注：' + n);
      }
      return out;
    },
    annotateConfig: function (dev) {
      if (root.NEX_CISCO && root.NEX_CISCO.isCisco(dev)) return root.NEX_CISCO.annotate(dev);
      var lines = NE.runningConfig ? NE.runningConfig(dev) : [];
      if (typeof lines === 'string') lines = lines.split('\n');
      var ctx = null;
      function ctxOf(top) {
        var t = top.toLowerCase();
        if (/^interface\s+vlanif/.test(t)) return 'vlanif-view';
        if (/^interface\s/.test(t)) return /\.\d+$/.test(t) ? 'subif-view' : 'interface-view';
        if (/^vlan\s+\d+$/.test(t)) return 'vlan-view';
        if (/^aaa$/.test(t)) return 'aaa-view';
        if (/^user-interface\s+vty/.test(t)) return 'vty-view';
        if (/^ospf\b/.test(t)) return 'ospf-view';
        if (/^area\b/.test(t)) return 'ospf-area-view';
        if (/^rip\b/.test(t)) return 'rip-view';
        if (/^acl\b/.test(t)) return 'acl-view';
        if (/^ip pool\b/.test(t)) return 'pool-view';
        if (/^firewall zone\b/.test(t)) return 'zone-view';
        if (/^security-policy|^rule name|^nat-policy/.test(t)) return 'policy-rule-view';
        if (/^ipsec|^ike peer/.test(t)) return 'ipsec-policy-view';
        return null;
      }
      return lines.map(function (l) {
        var s = String(l);
        if (/^\s*#/.test(s) || !s.trim()) { ctx = null; return { t: s, n: '' }; }
        var indented = /^\s/.test(s);
        var view = indented ? ctx : null;
        var n = noteFor(s.trim(), view, !indented);
        if (!indented) ctx = ctxOf(s.trim()); else { var sub = ctxOf(s.trim()); if (sub === 'ospf-area-view' || sub === 'policy-rule-view') ctx = sub; }
        return { t: s, n: n };
      });
    },
    hasAnswer: function (labId) { return !!(root.LABLIB && root.LABLIB.answers[labId]); },
    applyAnswer: function (labId) {
      var ans = root.LABLIB && root.LABLIB.answers[labId];
      if (!ans) return { ok: false, msg: '这个实验没有成品配置' };
      var report = [];
      var saved = NEX.notesOn; NEX.notesOn = false;
      Object.keys(ans).forEach(function (host) {
        var dev = (NE.Net && NE.Net.devices || []).find(function (d) { return d.hostname === host; });
        if (!dev) { report.push(host + '：画布上没找到这台设备'); return; }
        if (NE.resetCli) NE.resetCli(dev);
        if (root.NEX_CISCO && root.NEX_CISCO.isCisco(dev)) { root.NEX_CISCO.init(dev); dev.cisco.mode = 'user'; dev.cisco.pending = null; }
        ans[host].forEach(function (cmd) {
          var r = NE.execute(dev, cmd);
          var errs = (r.lines || []).filter(function (x) { return /^Error/.test(String(x)); });
          dev.logs && dev.logs.push({ t: (NE.promptOf ? NE.promptOf(dev) : '') + ' ' + cmd, c: 'cmd' });
          (r.lines || []).forEach(function (x) { dev.logs && dev.logs.push({ t: String(x), c: /^Error/.test(String(x)) ? 'err' : (/^\/\/ /.test(String(x)) ? 'hl' : '') }); });
          if (errs.length) report.push(host + ' 「' + cmd + '」' + errs[0]);
        });
        if (NE.resetCli) NE.resetCli(dev);
      });
      NEX.notesOn = saved;
      ['recomputeOspf', 'recomputeRip', 'recomputeStp'].forEach(function (f) { try { NE[f] && NE[f](); } catch (e) {} });
      return { ok: report.length === 0, msg: report.join('\n'), hosts: Object.keys(ans) };
    }
  };
  try { var v = root.localStorage && root.localStorage.getItem('nex-notes'); if (v === 'off') NEX.notesOn = false; } catch (e) {}
  root.NEX = NEX;
  if (typeof module !== 'undefined') module.exports = NEX;
})(typeof window !== 'undefined' ? window : globalThis);
