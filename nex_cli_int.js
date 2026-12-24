/* 模块八：命令补全接入（H）。小哈 NEX_CLI（A 批）原样收录于 nex_cli/cli/，本文件只做接线，不改包。
 * - 启动时并入 743 条命令表（nex_cli/gap_rows.js）
 * - Tab：网络设备走 NEX_CLI.adapter.tab（唯一补全 / 公共前缀 / 列出 / 连按轮换），PC、服务器与无结果时走原逻辑 */
(function () {
  'use strict';
  var CLI = window.NEX_CLI; if (!CLI || !CLI.adapter) return;
  var loaded = 0;
  try { loaded = CLI.adapter.loadGapTable(window.NEX_CLI_GAP || []); } catch (e) { loaded = -1; }
  var last = { dev: null, base: null, shown: null, n: 0 };
  function isNet(d) { return d && d.type !== 'pc' && d.type !== 'server' && d.cli; }
  function tab(d, inp) {
    if (!isNet(d)) return false;
    var v = inp.value, n = 0;
    // 连按 Tab：上一次补全后输入框没被改过，就按次数轮换
    if (last.dev === d.id && last.shown === v && last.base != null) { n = ++last.n; v = last.base; } else { last = { dev: d.id, base: null, shown: null, n: 0 }; }
    var r;
    try { r = CLI.adapter.tab(d, v, n); } catch (e) { return false; }
    if (!r || r.status === 'none' || r.status === 'error') return false;
    if (r.status === 'list') {
      last = { dev: d.id, base: v, shown: v, n: 0 };
      return { list: r.list };
    }
    inp.value = r.value;
    last = { dev: d.id, base: r.status === 'cycle' || r.status === 'common' ? v : null, shown: r.value, n: n };
    return true;
  }
  window.NEX_CLI_INT = { tab: tab, loaded: function () { return loaded; } };
})();

/* 判错向真机看齐（主人 2026-12-24 定）：华为 / H3C 的命令报 Unrecognized / Wrong parameter 时，
 * 用 NEX_CLI.complete 按真机规则再判一次：
 *  - 整行能唯一展开成全称（关键字缩写，如 port link-type acces）→ 按全称执行，结果不报错就用它；
 *  - 真机判为「命令没写完」（如 vlan、port link-type、sysnam）→ 改报该厂商的 Incomplete 原文。
 * 其它情况（真机也报错的）保持引擎原判法。思科不变。 */
(function () {
  'use strict';
  var NE = window.NE, CLI = window.NEX_CLI; if (!NE || !CLI || !CLI.complete || !NE.execute) return;
  var prev = NE.execute, C = CLI.complete;
  var BADRE = /^(Error: |% )(Unrecognized command|Wrong parameter)/;
  function isErr(r) { return r && (r.lines || []).some(function (l) { return typeof l === 'string' && BADRE.test(l.trim()); }); }
  function anyErr(r) { return r && (r.failed || (r.lines || []).some(function (l) { return typeof l === 'string' && /^(Error:|% )/.test(l.trim()); })); }
  NE.execute = function (dev, rawLine) {
    var r = prev.apply(this, arguments);
    try {
      if (!dev || !dev.cli || dev.cli.pending || dev.__vrp || (dev.fs && dev.fs.editing)) return r;
      if (!(dev.vendor === 'Huawei' || dev.vendor === 'H3C') || dev.type === 'pc' || dev.type === 'server') return r;
      if (!isErr(r)) return r;
      var line = String(rawLine == null ? '' : rawLine).replace(/\s+/g, ' ').trim();
      if (!line || /^undo\s*$/i.test(line)) return r;
      var ctx = C.ctxOf(dev); ctx.strictIf = false;
      var ex = C.expand(line, ctx);
      if (ex.ok) {
        if (ex.full && ex.full.toLowerCase() !== line.toLowerCase()) {
          var r2 = prev.call(this, dev, ex.full);
          if (!anyErr(r2)) return r2;
        }
        return r;
      }
      if (ex.error && ex.error.kind === 'incomplete') {
        var lines = C.errorLines({ error: ex.error }, ctx, { line: line });
        if (lines && lines.length) return { lines: lines, failed: true };
      }
    } catch (e) { /* 判错层出错时保持原结果 */ }
    return r;
  };
})();
