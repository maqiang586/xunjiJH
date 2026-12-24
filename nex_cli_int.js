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
