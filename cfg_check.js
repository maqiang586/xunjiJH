/* 配置可搬真机：导出自检（R8）· Copyright (c) 2026 MQ
 * NE.CfgCheck.checkText(导出全文) → { ok, devices: [{ name, model, vendor, issues: [{ line, rule, msg }] }] }
 * 规则只查「真机 display current-configuration / show running-config 不会这样写」的地方：
 *   结构（首尾行）、同一视图里重复行、缺省值被重复写出、视图顺序、ASA nameif 缺 security-level。
 * 语法逐行校验靠「导出→导入→再导出」：导入时每行都按厂商命令表重放，失败行在 NE.CfgCheck.syntax() 里列出。
 */
(function (root) {
  var NE = root.NE;
  if (!NE) return;
  var H3C_MODELS = /^(S5130|S7506E)/;

  function splitBlocks(text) {
    var out = [], cur = null, lines = String(text || '').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], m = l.match(/^设备：(.+?)（(.+)）$/);
      if (m && /^=+$/.test(lines[i - 1] || '') && /^=+$/.test(lines[i + 1] || '')) {
        cur = { name: m[1], model: m[2], lines: [] }; out.push(cur); i++; continue;
      }
      if (cur && !/^=+$/.test(l)) cur.lines.push(l);
    }
    out.forEach(function (b) { while (b.lines.length && b.lines[b.lines.length - 1].trim() === '') b.lines.pop(); });
    return out;
  }
  function vendorOf(b) {
    var first = (b.lines.find(function (l) { return l.trim(); }) || '');
    if (/^Building configuration/.test(first)) return 'ios';
    if (/^: Saved/.test(first) || b.lines.some(function (l) { return /^ASA Version/.test(l); })) return 'asa';
    if (/^(PC|Server)/i.test(b.model)) return 'host';
    return H3C_MODELS.test(b.model) ? 'comware' : 'vrp';
  }
  // 段：顶格行 + 其后缩进行
  function sections(lines) {
    var out = [], cur = null;
    lines.forEach(function (l, i) {
      if (!l.trim() || l === '#' || l === '!' || /^:/.test(l)) { cur = null; return; }
      if (/^\s/.test(l)) { if (cur) cur.body.push({ t: l, i: i }); return; }
      cur = { head: l, i: i, body: [] }; out.push(cur);
    });
    return out;
  }
  var DEF = {
    vrp: [/^ ?undo shutdown$/, /^ port default vlan 1$/, /^stp mode mstp$/, /^ mode manual$/],
    comware: [/^ ?undo shutdown$/, /^ port access vlan 1$/, /^stp mode mstp$/],
    ios: [/^ no shutdown$/, /^ switchport mode dynamic auto$/, /^ switchport access vlan 1$/, /^ duplex auto$/, /^ speed auto$/],
    asa: [/^ no shutdown$/]
  };
  // 顶格关键字的大致位置（数字小的在前）；不认识的行不参与排序
  function rankVrp(h, vendor) {
    if (/^sysname /.test(h)) return 0;
    if (/^vlan (batch )?\d/.test(h)) return 1;
    if (/^(acl |nat address-group|time-range|ip pool |dhcp server ip-pool )/.test(h)) return 2;
    if (/^interface /.test(h)) {
      if (vendor === 'comware') return 3;
      if (/^interface Vlanif/.test(h)) return 3;
      if (/^interface Eth-Trunk/.test(h)) return 3.1;
      if (/^interface (LoopBack|NULL|Tunnel)/.test(h)) return 3.3;
      return 3.2;
    }
    if (/^(ospf |rip |bgp |ip route-static )/.test(h)) return 5;
    return null;
  }
  function rankIos(h) {
    if (/^hostname /.test(h)) return 0;
    if (/^interface /.test(h)) return 1;
    if (/^router /.test(h)) return 2;
    if (/^ip route /.test(h)) return 3;
    if (/^line (con|vty) /.test(h)) return 4;
    return null;
  }
  function rankAsa(h) {
    if (/^hostname /.test(h)) return 0;
    if (/^interface /.test(h)) return 1;
    if (/^route /.test(h)) return 2;
    return null;
  }

  function checkBlock(b) {
    var v = vendorOf(b), iss = [], L = b.lines;
    function add(i, rule, msg) { iss.push({ line: i + 1, text: L[i], rule: rule, msg: msg }); }
    if (v === 'host') return { name: b.name, model: b.model, vendor: v, issues: [] };
    var last = L.length - 1;
    if (v === 'vrp' || v === 'comware') {
      if (L[0] !== '#') add(0, '结构', '开头应为 #');
      if (L[last] !== 'return') add(last, '结构', '最后一行应为 return');
      if (!L.some(function (l) { return /^sysname /.test(l); })) add(0, '结构', '缺 sysname');
    } else if (v === 'ios') {
      if (!/^Building configuration/.test(L[0])) add(0, '结构', '开头应为 Building configuration...');
      if (L[last] !== 'end') add(last, '结构', '最后一行应为 end');
    } else if (v === 'asa') {
      if (L[0] !== ': Saved') add(0, '结构', '开头应为 : Saved');
      if (L[last] !== ': end') add(last, '结构', '最后一行应为 : end');
    }
    var secs = sections(L), seenTop = {};
    secs.forEach(function (s) {
      var seen = {};
      s.body.forEach(function (x) { if (seen[x.t]) add(x.i, '重复', '同一视图里重复写了同一行'); seen[x.t] = 1; });
      if (seenTop[s.head] && !/^(interface|router|vlan|acl|ip access-list|ospf|rip|bgp)\b/.test(s.head) && !s.body.length) add(s.i, '重复', '顶格重复写了同一行');
      if (s.body.length && seenTop['§' + s.head] && !(v === 'asa' && /^object /.test(s.head))) add(s.i, '重复', '同一视图出现两次（真机会合并成一段）');
      seenTop[s.head] = 1; if (s.body.length) seenTop['§' + s.head] = 1;
      if (v === 'asa' && /^interface /.test(s.head)) {
        var hasName = s.body.some(function (x) { return /^ nameif \S/.test(x.t); });
        if (hasName && !s.body.some(function (x) { return /^ security-level \d+$/.test(x.t); })) add(s.i, '缺省', '起了 nameif 却没有 security-level（真机 show run 一定写出）');
      }
    });
    (DEF[v] || []).forEach(function (re) {
      L.forEach(function (l, i) {
        if (!re.test(l)) return;
        // ASA / IOS 路由口缺省是 shutdown，写出 no shutdown 才是缺省值重复；华为 undo shutdown 同理
        add(i, '缺省值', '这是缺省值，真机配置里不会写出');
      });
    });
    var rank = v === 'ios' ? rankIos : v === 'asa' ? rankAsa : function (h) { return rankVrp(h, v); };
    var hi = -1, hiLine = null;
    secs.forEach(function (s) {
      var r = rank(s.head);
      if (r == null) return;
      if (r < hi) add(s.i, '顺序', '应排在「' + hiLine + '」之前');
      if (r > hi) { hi = r; hiLine = s.head; }
    });
    return { name: b.name, model: b.model, vendor: v, issues: iss };
  }

  function checkText(text) {
    var devs = splitBlocks(text).map(checkBlock);
    return { ok: devs.every(function (d) { return !d.issues.length; }), devices: devs };
  }
  // 语法：把导出文本导入一遍，收集每台设备重放失败的行（导入后场景会被替换，调用方自己决定何时用）
  function syntax(text) {
    var r = NE.Import.applyConfigText(text, {}), bad = [];
    (r.results || []).forEach(function (x) { (x.failed || []).forEach(function (f) { bad.push({ device: x.name || x.host || '', cmd: f.cmd }); }); });
    return bad;
  }
  function report(res) {
    var out = [];
    res.devices.forEach(function (d) { d.issues.forEach(function (x) { out.push(d.name + ' 第' + x.line + '行 [' + x.rule + '] ' + x.msg + '：' + x.text); }); });
    return out.length ? out : ['自检通过：结构、重复、缺省值、视图顺序都符合真机写法。'];
  }
  NE.CfgCheck = { checkText: checkText, checkBlock: checkBlock, splitBlocks: splitBlocks, syntax: syntax, report: report,
    current: function () { return checkText(NE.Import.buildText({ time: 'T' })); } };
})(typeof window !== 'undefined' ? window : this);
