/* NEX_ASAMARK · 配置里的保存 / 版本标记清单（小哈 2026-12-30，第 1 批）· Copyright (c) 2026 MQ
 * 只读：输入一段配置文本（单台，或模拟器导出的多设备文本），输出每个保存 / 版本标记的原始行、类型、规范化值、行号与出现顺序，
 * 以及缺失、重复、冲突、顺序、格式异常、成对标记不配对等问题。没有标记时明确给 missing / unknown，不推断版本。
 *
 * 标记类型只取「本仓库既有上下文里出现过的写法」（来源见 KNOWN[].src）：
 *   ASA：hark_cisco.js 生成的 show running-config 头尾与 write memory 回显；cfg_check.js（R8 自检）判 ASA 与首尾行；cfg_io.js 导入时跳过的行。
 *   IOS：hark_cisco.js 的 Building configuration / Current configuration / version / boot-start-marker / boot config / boot-end-marker / end；
 *        nex_upgrade/upgrade_judge.js 的 boot system；nex_upgrade/rollback_check.js 当作噪声的 Last configuration change / NVRAM config last updated。
 * 主人点名、但既有上下文没出现过的（PIX / FWSM 版本行、asdm image 行、ASA 的 : Written 行）：只原样登记为 unrecognized，不解析、不给规范化值。
 * Node（require）与浏览器（全局 NEX_ASAMARK）都能用；不依赖 UI，不改输入。 */
(function (root, factory) {
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M; else root.NEX_ASAMARK = M;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // family：asa / ios；order：同一家族里期望的先后（小的在前）；single：一份配置只应出现一次
  var KNOWN = [
    { type: 'asa.saved', family: 'asa', order: 10, single: true, re: /^: Saved\s*$/, norm: function () { return 'Saved'; }, src: 'hark_cisco.js runningConfig(ASA) 第 1 行；cfg_check.js 要求首行为 : Saved' },
    { type: 'asa.serial', family: 'asa', order: 20, single: true, re: /^: Serial Number:\s*(.+?)\s*$/, norm: function (m) { return m[1]; }, src: 'hark_cisco.js runningConfig(ASA)' },
    { type: 'asa.hardware', family: 'asa', order: 30, single: true, re: /^: Hardware:\s*(.+?)\s*$/, norm: function (m) { return m[1].replace(/\s+/g, ' '); }, src: 'hark_cisco.js runningConfig(ASA)' },
    { type: 'asa.version', family: 'asa', order: 40, single: true, re: /^ASA Version\s+(\d+)\.(\d+)\((\d+)\)(\S*)\s*(<context>|<system>)?\s*$/, norm: function (m) { return m[1] + '.' + m[2] + '(' + m[3] + ')' + (m[4] || ''); }, parts: function (m) { return { major: +m[1], minor: +m[2], maint: +m[3], suffix: m[4] || '', mode: m[5] || '' }; }, src: 'hark_cisco.js runningConfig(ASA) ASA Version 9.16(4)；cfg_check.js 用它判 ASA；cfg_io.js 导入时跳过' },
    { type: 'asa.checksum', family: 'asa', order: 90, single: true, re: /^Cryptochecksum:\s*((?:[0-9a-fA-F]{8}\s*){4})$/, norm: function (m) { return m[1].replace(/\s+/g, '').toLowerCase(); }, src: 'hark_cisco.js runningConfig(ASA) 末尾、write memory 回显（分 4 组带空格）；cfg_io.js 导入时跳过' },
    { type: 'asa.end', family: 'asa', order: 99, single: true, re: /^: end\s*$/, norm: function () { return 'end'; }, src: 'hark_cisco.js runningConfig(ASA) 最后一行；cfg_check.js 要求末行为 : end' },
    { type: 'ios.building', family: 'ios', order: 10, single: true, re: /^Building configuration\.\.\.\s*$/, norm: function () { return 'Building configuration'; }, src: 'hark_cisco.js runningConfig(IOS)；cfg_check.js 要求 IOS 首行' },
    { type: 'ios.current', family: 'ios', order: 20, single: true, re: /^Current configuration\s*:\s*(\d+)\s+bytes\s*$/, norm: function (m) { return m[1] + ' bytes'; }, src: 'hark_cisco.js runningConfig(IOS)' },
    { type: 'ios.lastchange', family: 'ios', order: 25, single: true, re: /^!\s*Last configuration change at\s+(.+?)\s*$/, norm: function (m) { return m[1]; }, src: 'nex_upgrade/rollback_check.js、cfg_io.js 当作噪声行（只见过行首写法，时间格式未定义，原样保留）' },
    { type: 'ios.nvram', family: 'ios', order: 26, single: true, re: /^!\s*NVRAM config last updated at\s+(.+?)\s*$/, norm: function (m) { return m[1]; }, src: 'nex_upgrade/rollback_check.js 当作噪声行（时间格式未定义，原样保留）' },
    { type: 'ios.version', family: 'ios', order: 30, single: true, re: /^version\s+(\d+(?:\.\d+)+)\s*$/, norm: function (m) { return m[1]; }, src: 'hark_cisco.js runningConfig(IOS) version 17.9；rollback_check.js 当噪声' },
    { type: 'boot.start', family: 'ios', order: 40, single: true, re: /^boot-start-marker\s*$/, norm: function () { return 'start'; }, src: 'hark_cisco.js runningConfig(IOS)' },
    { type: 'boot.config', family: 'ios', order: 41, single: false, re: /^boot config\s+(\S+)\s*$/, norm: function (m) { return m[1]; }, src: 'hark_cisco.js runningConfig(IOS)（cfgBoot）' },
    { type: 'boot.system', family: 'ios', order: 41, single: false, re: /^boot system\s+(\S+)\s*$/, norm: function (m) { return m[1]; }, src: 'nex_upgrade/upgrade_judge.js CMD.cisco.setBoot = boot system flash:<file>' },
    { type: 'boot.end', family: 'ios', order: 42, single: true, re: /^boot-end-marker\s*$/, norm: function () { return 'end'; }, src: 'hark_cisco.js runningConfig(IOS)' },
    { type: 'ios.end', family: 'ios', order: 99, single: true, re: /^end\s*$/, norm: function () { return 'end'; }, src: 'hark_cisco.js runningConfig(IOS) 最后一行；cfg_check.js 要求 IOS 末行' }
  ];
  // 主人点名但既有上下文里没有的：只登记
  var UNRECOGNIZED = [
    { type: 'unrecognized.pix', re: /^PIX Version\b/i, why: '既有上下文未出现 PIX 版本行，不解析' },
    { type: 'unrecognized.fwsm', re: /^FWSM Version\b/i, why: '既有上下文未出现 FWSM 版本行，不解析' },
    { type: 'unrecognized.asdm', re: /^asdm\s+image\b/i, why: '既有上下文只有 http server enable（ASDM 管理），没有 asdm image 行，不解析' },
    { type: 'unrecognized.written', re: /^:\s*Written by\b/i, why: '既有上下文未出现 : Written 行，不解析' }
  ];
  // 近似写法（像标记但不合格式）：格式异常
  var NEAR = [
    { type: 'asa.saved', re: /^:?\s*saved\s*$/i }, { type: 'asa.version', re: /^asa\s+version\b/i }, { type: 'asa.checksum', re: /^cryptochecksum\b/i },
    { type: 'asa.end', re: /^:\s*end\b/i }, { type: 'asa.serial', re: /^:\s*serial number\b/i }, { type: 'asa.hardware', re: /^:\s*hardware\b/i },
    { type: 'ios.version', re: /^version\b/i }, { type: 'ios.current', re: /^current configuration\b/i }, { type: 'ios.building', re: /^building configuration\b/i },
    { type: 'boot.start', re: /^boot-start-marker\b/i }, { type: 'boot.end', re: /^boot-end-marker\b/i }, { type: 'boot.config', re: /^boot config\b/i }, { type: 'boot.system', re: /^boot system\b/i }
  ];
  var BYTYPE = {}; KNOWN.forEach(function (k) { BYTYPE[k.type] = k; });
  var REQUIRED = { asa: ['asa.saved', 'asa.version', 'asa.checksum', 'asa.end'], ios: ['ios.building', 'ios.version', 'ios.end'] };
  var HEAD = /^\s*设备\s*[:：]\s*([^（(]+?)\s*[（(]\s*(.*?)\s*[)）]\s*$/; // 与 cfg_io.js 导出表头同一写法

  function scan(text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    var markers = [], unrec = [], malformed = [];
    lines.forEach(function (raw, i) {
      var t = raw.replace(/\s+$/, ''); if (!t.trim()) return;
      var indented = /^\s/.test(t);
      for (var k = 0; k < KNOWN.length; k++) {
        var m = KNOWN[k].re.exec(t);
        if (m) {
          if (indented && KNOWN[k].type !== 'boot.config' && KNOWN[k].type !== 'boot.system') break; // 缩进行不是顶格标记（如 router rip 下的 version 2）
          var r = { type: KNOWN[k].type, family: KNOWN[k].family, raw: raw, line: i + 1, value: KNOWN[k].norm(m) };
          if (KNOWN[k].parts) r.parts = KNOWN[k].parts(m);
          markers.push(r); return;
        }
      }
      if (indented) return;
      for (var u = 0; u < UNRECOGNIZED.length; u++) if (UNRECOGNIZED[u].re.test(t)) { unrec.push({ type: UNRECOGNIZED[u].type, raw: raw, line: i + 1, value: null, status: 'unknown', why: UNRECOGNIZED[u].why }); return; }
      for (var n = 0; n < NEAR.length; n++) if (NEAR[n].re.test(t)) { malformed.push({ type: NEAR[n].type, raw: raw, line: i + 1, value: null }); return; }
    });
    markers.forEach(function (m, i) { m.order = i + 1; });
    return { lines: lines, markers: markers, unrecognized: unrec, malformed: malformed };
  }

  /** inspect(text) → { family, status, version, markers, unrecognized, issues, summary } —— 单台设备 */
  function inspect(text) {
    var s = scan(text), M = s.markers, issues = [];
    var fams = {}; M.forEach(function (m) { fams[m.family] = (fams[m.family] || 0) + 1; });
    var famList = Object.keys(fams);
    // 只靠 boot.* / ios.end 这类通用行不足以断定是 IOS
    var strongIos = M.some(function (m) { return /^ios\.(current|version)$/.test(m.type); }); // Building configuration... 在 ASA 的 write memory 回显里也有（hark_cisco.js），不单独算 IOS
    var family = famList.length === 0 ? 'unknown' : fams.asa && (fams.ios && strongIos) ? 'conflict' : fams.asa ? 'asa' : strongIos ? 'ios' : 'unknown';
    var add = function (code, sev, msg, lines) { issues.push({ code: code, severity: sev, msg: msg, lines: lines || [] }); };
    if (family === 'conflict') add('FAMILY_CONFLICT', 'error', '同一份配置里既有 ASA 标记又有 IOS 标记', M.filter(function (m) { return m.family === 'ios' && /^ios\.(current|version)$/.test(m.type); }).map(function (m) { return m.line; }));
    if (family === 'unknown') add('NO_MARKERS', 'info', M.length ? '只有通用行（boot / end），判断不出家族；版本 unknown' : '没有任何保存 / 版本标记；家族与版本 unknown，不推断');
    // 缺失
    var famsToCheck = family === 'conflict' ? ['asa', 'ios'] : family === 'unknown' ? [] : [family];
    famsToCheck.forEach(function (f) { REQUIRED[f].forEach(function (t) { if (!M.some(function (m) { return m.type === t; })) add('MISSING', 'warn', '缺少 ' + t + (t === 'asa.version' || t === 'ios.version' ? '（版本记为 missing，不推断）' : ''), []); }); });
    // 重复 / 冲突
    var byType = {}; M.forEach(function (m) { (byType[m.type] = byType[m.type] || []).push(m); });
    Object.keys(byType).forEach(function (t) {
      var L = byType[t]; if (L.length < 2) return;
      var vals = L.map(function (m) { return m.value; }); var distinct = vals.filter(function (v, i) { return vals.indexOf(v) === i; });
      if (BYTYPE[t].single) {
        if (distinct.length > 1) add('CONFLICT', 'error', t + ' 出现 ' + L.length + ' 次且值不同：' + distinct.join(' / '), L.map(function (m) { return m.line; }));
        else add('DUPLICATE', 'warn', t + ' 重复 ' + L.length + ' 次（值相同：' + distinct[0] + '）', L.map(function (m) { return m.line; }));
      } else if (distinct.length < vals.length) add('DUPLICATE', 'warn', t + ' 有相同的行重复', L.map(function (m) { return m.line; }));
    });
    // 顺序（同一家族内按期望先后）
    if (family === 'asa' || family === 'ios') {
      var fm = M.filter(function (m) { return m.family === family; }), hi = -1, hiT = null;
      fm.forEach(function (m) { var o = BYTYPE[m.type].order; if (o < hi) add('ORDER', 'warn', m.type + '（第 ' + m.line + ' 行）应在 ' + hiT + ' 之前', [m.line]); if (o > hi) { hi = o; hiT = m.type; } });
      // 位置：首尾
      var nonEmpty = s.lines.map(function (l, i) { return { t: l, i: i + 1 }; }).filter(function (x) { return x.t.trim(); });
      var first = nonEmpty[0], last = nonEmpty[nonEmpty.length - 1];
      var firstT = family === 'asa' ? 'asa.saved' : 'ios.building', lastT = family === 'asa' ? 'asa.end' : 'ios.end';
      var fM = byType[firstT] && byType[firstT][0], lM = byType[lastT] && byType[lastT][byType[lastT].length - 1];
      if (fM && first && fM.line !== first.i) add('POSITION', 'warn', firstT + ' 应在第一行（现在第 ' + fM.line + ' 行）', [fM.line]);
      if (lM && last && lM.line !== last.i) add('POSITION', 'warn', lastT + ' 应在最后一行（现在第 ' + lM.line + ' 行，之后还有内容）', [lM.line]);
    }
    // boot 成对
    var bs = byType['boot.start'] || [], be = byType['boot.end'] || [];
    if (bs.length !== be.length) add('UNPAIRED', 'warn', 'boot-start-marker ' + bs.length + ' 个、boot-end-marker ' + be.length + ' 个，不成对', bs.concat(be).map(function (m) { return m.line; }));
    else if (bs.length && be.length && be[0].line < bs[0].line) add('UNPAIRED', 'warn', 'boot-end-marker 在 boot-start-marker 之前', [bs[0].line, be[0].line]);
    if (bs.length && be.length) ['boot.config', 'boot.system'].forEach(function (t) { (byType[t] || []).forEach(function (m) { if (m.line < bs[0].line || m.line > be[be.length - 1].line) add('OUTSIDE_BOOT_BLOCK', 'info', t + '（第 ' + m.line + ' 行）不在 boot-start / boot-end 之间', [m.line]); }); });
    // 格式异常 / 未识别
    s.malformed.forEach(function (x) { add('MALFORMED', 'warn', '像 ' + x.type + ' 但格式不对：「' + x.raw.trim() + '」', [x.line]); });
    s.unrecognized.forEach(function (x) { add('UNRECOGNIZED', 'info', x.why + '：「' + x.raw.trim() + '」', [x.line]); });
    // 模拟值提示（不判对错）
    (byType['asa.serial'] || []).forEach(function (m) { if (/模拟/.test(m.value)) add('SIMULATED', 'info', '序列号标注为模拟值：' + m.value, [m.line]); });
    // 版本：只读标记，不推断
    var vT = family === 'asa' ? 'asa.version' : family === 'ios' ? 'ios.version' : null;
    var vs = vT ? (byType[vT] || []) : [];
    var version = !vT ? { status: 'unknown', value: null } : !vs.length ? { status: s.malformed.some(function (x) { return x.type === vT; }) ? 'malformed' : 'missing', value: null } :
      vs.map(function (m) { return m.value; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).length > 1 ? { status: 'conflict', value: null, values: vs.map(function (m) { return m.value; }) } : { status: 'ok', value: vs[0].value, parts: vs[0].parts };
    var saved = family === 'asa' ? (byType['asa.saved'] ? 'present' : 'missing') : family === 'ios' ? 'n/a' : 'unknown';
    var checksum = family === 'asa' ? (byType['asa.checksum'] ? 'present' : 'missing') : family === 'ios' ? 'n/a' : 'unknown';
    var errors = issues.filter(function (x) { return x.severity === 'error'; }).length, warns = issues.filter(function (x) { return x.severity === 'warn'; }).length;
    return { family: family, status: errors ? 'error' : warns ? 'warn' : family === 'unknown' ? 'unknown' : 'ok', version: version, saved: saved, checksum: checksum,
      markers: M, unrecognized: s.unrecognized, malformed: s.malformed, issues: issues,
      summary: { markers: M.length, unrecognized: s.unrecognized.length, malformed: s.malformed.length, errors: errors, warns: warns, infos: issues.length - errors - warns } };
  }

  /** inspectFile(text) → { devices:[{ name, model, result }] } —— 模拟器导出的多设备文本（表头同 cfg_io.js）；没有表头就当一台 */
  function inspectFile(text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n'), blocks = [], cur = null;
    lines.forEach(function (l) {
      var m = l.match(HEAD); if (m) { cur = { name: m[1], model: m[2], lines: [] }; blocks.push(cur); return; }
      if (/^\s*={10,}\s*$/.test(l)) return;
      if (/^@/.test(l)) return; // 拓扑行
      if (!cur) { cur = { name: null, model: null, lines: [] }; blocks.push(cur); }
      cur.lines.push(l);
    });
    blocks = blocks.filter(function (b) { return b.lines.some(function (l) { return l.trim(); }); });
    return { devices: blocks.map(function (b) { return { name: b.name, model: b.model, result: inspect(b.lines.join('\n')) }; }) };
  }
  /** 两段输出里的 Cryptochecksum 是否一致（write memory 回显带空格分组，show running-config 不带） */
  function sameChecksum(a, b) {
    var f = function (t) { var m = scan(t).markers.filter(function (x) { return x.type === 'asa.checksum'; }); return m.length ? m[0].value : null; };
    var x = f(a), y = f(b); return { a: x, b: y, same: !!x && x === y };
  }
  function table(res) { // 给报告用的扁平行
    return res.markers.map(function (m) { return { order: m.order, line: m.line, type: m.type, value: m.value, raw: m.raw.trim() }; })
      .concat(res.unrecognized.map(function (m) { return { order: '—', line: m.line, type: m.type, value: 'unknown', raw: m.raw.trim() }; }))
      .concat(res.malformed.map(function (m) { return { order: '—', line: m.line, type: m.type + '（格式异常）', value: 'malformed', raw: m.raw.trim() }; }))
      .sort(function (p, q) { return p.line - q.line; });
  }
  return { version: '1.0.0', KNOWN: KNOWN.map(function (k) { return { type: k.type, family: k.family, order: k.order, single: k.single, src: k.src }; }), UNRECOGNIZED: UNRECOGNIZED.map(function (u) { return { type: u.type, why: u.why }; }), REQUIRED: REQUIRED, scan: scan, inspect: inspect, inspectFile: inspectFile, sameChecksum: sameChecksum, table: table };
});
