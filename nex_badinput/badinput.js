/* NEX_BADINPUT · 异常 / 畸形输入预检（小哈 2026-12-30，第 2 批）· Copyright (c) 2026 MQ
 * classify(input) 在任何解析器之前，对一段配置 / 导出文本（字符串或 Buffer）做确定性的体检：
 *   不改输入、不抛异常、不做网络与 DOM；给出异常代码、严重程度、原始证据（行号、字节 / 字符位置、转义后的片段）和可对账的计数。
 * 异常代码（括号里是严重程度）：
 *   EMPTY（error）空输入 / null；WHITESPACE_ONLY（error）只有空白；BOM（warn）开头有 BOM；ONLY_BOM（error）只有 BOM；
 *   MIXED_EOL（warn）CRLF / LF / CR 混用；CR_ONLY（warn）只用 CR 换行；NUL（error）含 NUL；CONTROL（warn）含其他控制字符（含 ANSI 转义）；
 *   REPLACEMENT（warn）含 U+FFFD（解码失败留下的替换字符）；BINARY_LIKE（error）不可打印字符占比 ≥ 10%；
 *   LONG_LINE（warn）单行超过 limits.longLine 字符；MANY_LINES（info）行数超过 limits.manyLines；
 *   TRUNCATED_LINE（warn）最后一行没有换行且像被截断（以标识符中间结束：末行不以 换行 结尾、且末字符是字母数字、且整段像配置）；
 *   TRUNCATED_BLOCK（warn）ASA 段有 : Saved 没有 : end / IOS 段有 Building configuration 没有 end / 导出表头之后没有内容；
 *   DUP_HEADER（warn）同名设备表头出现多次（同型号）；HEADER_CONFLICT（error）同名设备表头型号不同；BROKEN_HEADER（warn）像表头但格式不全；
 *   UNBALANCED_QUOTE（warn）一行里双引号个数为奇数；MIXED_INDENT（warn）缩进同时用了 Tab 与空格；ORPHAN_INDENT（warn）第一条顶格行之前就有缩进行；
 *   TRAILING_GARBAGE（warn）结束标记（: end / end / return）之后还有非空行；TRAILING_NOTE（info）结束标记后只是模拟器的「# 备注」教学行。
 * 计数对账：lines.total = lines.blank + lines.content；eol.crlf + eol.lf + eol.cr = 换行数；每个异常的 count = evidence 条数（证据最多保留 limits.evidence 条，另给 omitted）。
 * Node（require）与浏览器（全局 NEX_BADINPUT）都能用。 */
(function (root, factory) {
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M; else root.NEX_BADINPUT = M;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var DEF = { longLine: 4096, manyLines: 20000, evidence: 20, snippet: 80, binaryRatio: 0.10 };
  var SEV = { EMPTY: 'error', WHITESPACE_ONLY: 'error', ONLY_BOM: 'error', BOM: 'warn', MIXED_EOL: 'warn', CR_ONLY: 'warn', NUL: 'error', CONTROL: 'warn', REPLACEMENT: 'warn', BINARY_LIKE: 'error', LONG_LINE: 'warn', MANY_LINES: 'info', TRUNCATED_LINE: 'warn', TRUNCATED_BLOCK: 'warn', DUP_HEADER: 'warn', HEADER_CONFLICT: 'error', BROKEN_HEADER: 'warn', UNBALANCED_QUOTE: 'warn', MIXED_INDENT: 'warn', ORPHAN_INDENT: 'warn', TRAILING_GARBAGE: 'warn', TRAILING_NOTE: 'info' };
  var HEAD = /^\s*设备\s*[:：]\s*([^（(]+?)\s*[（(]\s*(.*?)\s*[)）]\s*$/; // 与 cfg_io.js 相同
  var HEADISH = /^\s*设备\s*[:：]/;
  var NOTE = /^#\s*备注[:：]/;
  function esc(s, n) { // 转义不可见字符，截断到 n 字符
    var out = ''; for (var i = 0; i < s.length && out.length < n; i++) { var c = s.charCodeAt(i); out += c === 9 ? '\\t' : c === 13 ? '\\r' : c === 0 ? '\\0' : c === 0xfeff ? '\\uFEFF' : (c < 32 || c === 127) ? '\\x' + (c < 16 ? '0' : '') + c.toString(16) : s[i]; }
    return out + (s.length > n ? '…(+' + (s.length - n) + ')' : '');
  }
  function toText(input) {
    if (input == null) return { text: null, bytes: 0, from: String(input) };
    if (typeof input === 'string') return { text: input, bytes: null, from: 'string' };
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) return { text: input.toString('utf8'), bytes: input.length, from: 'buffer' };
    if (input instanceof Uint8Array) { var s = ''; try { s = new TextDecoder('utf-8').decode(input); } catch (e) { s = String.fromCharCode.apply(null, Array.from(input)); } return { text: s, bytes: input.length, from: 'bytes' }; }
    return { text: String(input), bytes: null, from: typeof input };
  }
  function classify(input, opts) {
    var L = Object.assign({}, DEF, opts || {}); var t0 = toText(input), text = t0.text;
    var found = {}, order = [];
    function hit(code, ev) { if (!found[code]) { found[code] = { code: code, severity: SEV[code], count: 0, evidence: [], omitted: 0 }; order.push(code); } var f = found[code]; f.count++; if (f.evidence.length < L.evidence) f.evidence.push(ev); else f.omitted++; }
    var res = { from: t0.from, bytes: t0.bytes, chars: text == null ? 0 : text.length, lines: { total: 0, blank: 0, content: 0 }, eol: { crlf: 0, lf: 0, cr: 0 }, chars_bad: { nul: 0, control: 0, replacement: 0, nonprint: 0 } };
    if (text == null || text === '') { hit('EMPTY', { line: 0, raw: text == null ? String(text) : '' }); return finish(); }
    var hasBom = text.charCodeAt(0) === 0xfeff;
    if (hasBom) { hit('BOM', { line: 1, pos: 0, raw: '\\uFEFF' }); if (text.length === 1) { hit('ONLY_BOM', { line: 1, raw: '\\uFEFF' }); } }
    // 换行统计与切行（不改原文：只记录）
    for (var i = 0; i < text.length; i++) { var ch = text.charCodeAt(i); if (ch === 13) { if (text.charCodeAt(i + 1) === 10) { res.eol.crlf++; i++; } else res.eol.cr++; } else if (ch === 10) res.eol.lf++; }
    var kinds = (res.eol.crlf ? 1 : 0) + (res.eol.lf ? 1 : 0) + (res.eol.cr ? 1 : 0);
    if (kinds > 1) hit('MIXED_EOL', { line: 0, raw: 'CRLF ' + res.eol.crlf + ' / LF ' + res.eol.lf + ' / CR ' + res.eol.cr });
    else if (res.eol.cr && !res.eol.lf && !res.eol.crlf) hit('CR_ONLY', { line: 0, raw: 'CR ' + res.eol.cr });
    var body = hasBom ? text.slice(1) : text;
    var lines = body.split(/\r\n|\n|\r/);
    res.lines.total = lines.length;
    // 逐字符
    var nonprint = 0;
    for (var k = 0; k < body.length; k++) { var c = body.charCodeAt(k); if (c === 0) res.chars_bad.nul++; else if ((c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 127) res.chars_bad.control++; else if (c === 0xfffd) res.chars_bad.replacement++; if ((c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 127 || c === 0xfffd || (c >= 0x80 && c < 0xa0)) nonprint++; }
    res.chars_bad.nonprint = nonprint;
    if (body.trim() === '' && !hasBom) hit('WHITESPACE_ONLY', { line: 0, raw: esc(body, L.snippet) });
    else if (body.trim() === '' && hasBom && text.length > 1) hit('WHITESPACE_ONLY', { line: 0, raw: esc(body, L.snippet) });
    var binary = body.length >= 16 && nonprint / body.length >= L.binaryRatio;
    if (binary) hit('BINARY_LIKE', { line: 0, raw: '不可打印 ' + nonprint + '/' + body.length + '（' + Math.round(nonprint * 1000 / body.length) / 10 + '%）' });
    var firstTop = -1, tabIndent = 0, spaceIndent = 0, endAt = -1, endKind = null;
    var heads = {}, saw = { asaStart: false, asaEnd: false, iosStart: false, iosEnd: false };
    lines.forEach(function (ln, idx) {
      var no = idx + 1;
      if (!ln.trim()) { res.lines.blank++; } else res.lines.content++;
      if (ln.indexOf('\u0000') >= 0) hit('NUL', { line: no, pos: ln.indexOf('\u0000'), raw: esc(ln, L.snippet) });
      if (/[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(ln)) hit('CONTROL', { line: no, raw: esc(ln, L.snippet) });
      if (ln.indexOf('\ufffd') >= 0) hit('REPLACEMENT', { line: no, raw: esc(ln, L.snippet) });
      if (ln.length > L.longLine) hit('LONG_LINE', { line: no, raw: esc(ln, 40), length: ln.length });
      if (binary) return; // 二进制样内容不再做结构判断，避免满屏误报
      if (ln.trim()) {
        var lead = (ln.match(/^[ \t]*/) || [''])[0];
        if (lead) { if (lead.indexOf('\t') >= 0) tabIndent++; if (lead.indexOf(' ') >= 0) spaceIndent++; if (lead.indexOf('\t') >= 0 && lead.indexOf(' ') >= 0) hit('MIXED_INDENT', { line: no, raw: esc(ln, L.snippet) }); if (firstTop < 0 && !HEADISH.test(ln)) hit('ORPHAN_INDENT', { line: no, raw: esc(ln, L.snippet) }); }
        else if (firstTop < 0 && !/^=+$/.test(ln.trim())) firstTop = idx;
        if ((ln.match(/"/g) || []).length % 2 === 1) hit('UNBALANCED_QUOTE', { line: no, raw: esc(ln, L.snippet) });
        var m = ln.match(HEAD);
        if (m) { var nm = m[1].trim(), md = m[2].trim(); if (heads[nm]) { if (heads[nm].model !== md) hit('HEADER_CONFLICT', { line: no, raw: esc(ln, L.snippet), first: heads[nm].line, models: [heads[nm].model, md] }); else hit('DUP_HEADER', { line: no, raw: esc(ln, L.snippet), first: heads[nm].line }); } else heads[nm] = { model: md, line: no }; endAt = -1; endKind = null; saw = { asaStart: false, asaEnd: false, iosStart: false, iosEnd: false }; }
        else if (HEADISH.test(ln)) hit('BROKEN_HEADER', { line: no, raw: esc(ln, L.snippet) });
        var s = ln.trim();
        if (/^: Saved$/.test(s)) saw.asaStart = true;
        if (/^Building configuration\.\.\.$/.test(s)) saw.iosStart = true;
        if (/^: end$/.test(s) || (/^end$/.test(s) && !lead) || (/^return$/.test(s) && !lead)) { endAt = idx; endKind = s; if (s === ': end') saw.asaEnd = true; if (s === 'end') saw.iosEnd = true; }
        else if (endAt >= 0 && !m && !/^=+$/.test(s) && !/^@/.test(s)) { if (NOTE.test(s)) hit('TRAILING_NOTE', { line: no, after: endKind, raw: esc(ln, L.snippet) }); else hit('TRAILING_GARBAGE', { line: no, after: endKind, raw: esc(ln, L.snippet) }); }
      }
      // 段尾判断：下一个表头前 / 文件末尾
      var next = lines[idx + 1];
      if (next === undefined || HEAD.test(next || '')) { if (saw.asaStart && !saw.asaEnd) hit('TRUNCATED_BLOCK', { line: no, raw: 'ASA 段有 : Saved 没有 : end' }); if (saw.iosStart && !saw.iosEnd && !saw.asaStart) hit('TRUNCATED_BLOCK', { line: no, raw: 'IOS 段有 Building configuration 没有 end' }); }
    });
    // 表头之后没有内容
    Object.keys(heads).forEach(function (nm) { var h = heads[nm]; var rest = lines.slice(h.line).filter(function (l) { return l.trim() && !/^=+$/.test(l.trim()); }); if (!rest.length || HEAD.test(rest[0])) hit('TRUNCATED_BLOCK', { line: h.line, raw: '表头「' + nm + '」之后没有内容' }); });
    if (tabIndent && spaceIndent && !found.MIXED_INDENT) hit('MIXED_INDENT', { line: 0, raw: 'Tab 缩进 ' + tabIndent + ' 行、空格缩进 ' + spaceIndent + ' 行' });
    // 截断的最后一行：没有换行结尾、末字符是字母数字、整段至少 3 行配置
    var lastNl = /[\r\n]$/.test(text);
    var last = lines[lines.length - 1] || '';
    if (!binary && !lastNl && lines.length >= 3 && /[A-Za-z0-9\/]$/.test(last) && !/^(end|return|: end)$/.test(last.trim()) && !/^=+$/.test(last.trim())) hit('TRUNCATED_LINE', { line: lines.length, raw: esc(last, L.snippet) });
    if (res.lines.total > L.manyLines) hit('MANY_LINES', { line: 0, raw: res.lines.total + ' 行' });
    return finish();
    function finish() {
      var list = order.map(function (c) { return found[c]; });
      var sev = list.some(function (x) { return x.severity === 'error'; }) ? 'error' : list.some(function (x) { return x.severity === 'warn'; }) ? 'warn' : list.length ? 'info' : 'ok';
      res.anomalies = list; res.codes = order.slice(); res.status = sev;
      res.reconcile = { lines: res.lines.total === res.lines.blank + res.lines.content, eol: (res.eol.crlf + res.eol.lf + res.eol.cr) === Math.max(0, res.lines.total - 1) || res.lines.total === 0, evidence: list.every(function (x) { return x.count === x.evidence.length + x.omitted; }) };
      return res;
    }
  }
  /** normalize(text)：给调用方参考的规范化（去 BOM、统一 LF、去 NUL / 控制字符），返回 { text, changes:[...] }；原文不变。本批只提供、不接入任何既有解析器 */
  function normalize(input) {
    var t = toText(input).text; if (t == null) return { text: '', changes: ['null→空串'] };
    var ch = [], s = t;
    if (s.charCodeAt(0) === 0xfeff) { s = s.slice(1); ch.push('去掉 BOM'); }
    if (/\r/.test(s)) { s = s.replace(/\r\n?/g, '\n'); ch.push('换行统一为 LF'); }
    var n0 = s.length; s = s.replace(/\u0000/g, ''); if (s.length !== n0) ch.push('去掉 NUL ' + (n0 - s.length) + ' 个');
    var n1 = s.length; s = s.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ''); if (s.length !== n1) ch.push('去掉控制字符 ' + (n1 - s.length) + ' 个');
    return { text: s, changes: ch };
  }
  return { version: '1.0.0', SEV: SEV, DEFAULTS: DEF, classify: classify, normalize: normalize, esc: esc };
});
