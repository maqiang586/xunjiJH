/* NEX_ROLLBACK · 配置归档与回滚 纯校验模块（小哈 2026-12-28，七批队列第 7 批 R23）· Copyright (c) 2026 MQ
 * 只校验与计算：归档参数是否合法、归档轮转（保留几份、删哪份、文件名）、回滚前差异（删哪些行 / 加哪些行，按视图分段）、回滚后是否与目标一致。
 * 不写 flash、不改运行配置（主体归 H）。时间戳由调用方传入（虚拟秒），不读墙钟。命令与命名 basis：'doc' / 'inferred'。 */
(function (root) {
  'use strict';
  function vendorOf(v) { v = String(v || '').toLowerCase(); return /h3c|comware/.test(v) ? 'h3c' : /cisco|ios/.test(v) ? 'cisco' : 'huawei'; }
  /* 归档参数：思科 archive / path / maximum 1–14；H3C archive configuration location / max 1–10；华为（S/AR）无同名命令，按「保存多份配置文件 + startup 指定」演示，上限取 10（inferred） */
  var SPEC = {
    cisco: { maxRange: [1, 14], defaultMax: 10, replace: 'configure replace flash:<file>', archive: 'archive config', basis: 'doc' },
    h3c: { maxRange: [1, 10], defaultMax: 5, replace: 'configuration replace file flash:/<file>', archive: 'archive configuration', basis: 'doc' },
    huawei: { maxRange: [1, 10], defaultMax: 5, replace: '（演示）startup saved-configuration <file> 后重启', archive: 'save <file>', basis: 'inferred' }
  };
  /** checkArchive(vendor, { path, prefix, max }) → { ok, errors, cfg } */
  function checkArchive(vendor, a) {
    var v = vendorOf(vendor), s = SPEC[v], E = []; a = a || {};
    var path = a.path || (v === 'cisco' ? 'flash:archive' : 'flash:/archive'), prefix = a.prefix == null ? (v === 'cisco' ? 'archive' : 'cfg') : a.prefix;
    var max = a.max == null ? s.defaultMax : a.max;
    if (!/^flash:\/?[A-Za-z0-9_\-\/]*$/.test(path)) E.push({ code: 'E_PATH', msg: '归档路径须在 flash: 下：' + path });
    if (!/^[A-Za-z0-9_\-]{1,30}$/.test(prefix)) E.push({ code: 'E_PREFIX', msg: '文件名前缀只能是字母数字 _ -，1–30 个字符' });
    if (typeof max !== 'number' || max % 1 || max < s.maxRange[0] || max > s.maxRange[1]) E.push({ code: 'E_MAX', msg: v + ' 归档上限 ' + s.maxRange[0] + '–' + s.maxRange[1] + '，收到 ' + max });
    return { ok: E.length === 0, errors: E, cfg: { vendor: v, path: path, prefix: prefix, max: max } };
  }
  /** archive(state, cfg, text, now) → { state, file, removed }：序号单调递增（不复用），超过 max 删最老的一份。state = { seq, items:[{n, file, at, text}] }，不改入参 */
  function archive(state, cfg, text, now) {
    var st = { seq: (state && state.seq) || 0, items: ((state && state.items) || []).slice() }, v = cfg.vendor;
    st.seq++;
    var file = v === 'cisco' ? cfg.path.replace(/\/$/, '') + '/' + cfg.prefix + '-' + st.seq : cfg.path.replace(/\/$/, '') + '/' + cfg.prefix + '_' + st.seq + '.cfg';
    st.items.push({ n: st.seq, file: file, at: now, text: String(text || '') });
    var removed = [];
    while (st.items.length > cfg.max) removed.push(st.items.shift().file);
    return { state: st, file: file, removed: removed };
  }
  function listLines(vendor, st) {
    var v = vendorOf(vendor);
    if (v === 'cisco') return { basis: 'inferred', cmd: 'show archive', lines: ['Archive # Name'].concat(st.items.map(function (x, i) { return '   ' + (i + 1) + '      ' + x.file + (i === st.items.length - 1 ? ' <- Most Recent' : ''); })) };
    return { basis: 'inferred', cmd: v === 'h3c' ? 'display archive configuration' : 'dir flash:/archive', lines: [' No. Time            FileName'].concat(st.items.map(function (x) { return ' ' + x.n + '   ' + x.at + '    ' + x.file; })) };
  }

  /* ---------- 配置文本规范化与分段 ----------
   * 华为/H3C 用 # 分段，思科用 !；忽略空行、注释（华为/H3C 以 # 开头、思科以 ! 开头）、时间戳 / 版本头行；行尾空白去掉 */
  var NOISE = /^(\s*(#|!).*|\s*|.*Current configuration.*|.*Building configuration.*|.*Last configuration change.*|.*NVRAM config last updated.*|\s*version \d.*|\s*end\s*|\s*return\s*)$/i;
  function sections(text) {
    var out = [], cur = null;
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var l = raw.replace(/\s+$/, '');
      if (NOISE.test(l)) { cur = null; return; }
      if (!/^\s/.test(l)) { cur = { head: l.trim(), body: [] }; out.push(cur); }
      else if (cur) cur.body.push(l.trim());
      else { cur = { head: l.trim(), body: [] }; out.push(cur); }
    });
    return out;
  }
  function flat(text) { var L = []; sections(text).forEach(function (s) { L.push(s.head); s.body.forEach(function (b) { L.push(s.head + ' >> ' + b); }); }); return L; }
  /** diff(running, target) → { remove:[行], add:[行], sections:{ removed:[头], added:[头], changed:[头] }, same } —— 回滚要撤销 remove、补上 add */
  function diff(running, target) {
    var a = sections(running), b = sections(target), ma = {}, mb = {};
    a.forEach(function (s) { ma[s.head] = s; }); b.forEach(function (s) { mb[s.head] = s; });
    var rem = [], add = [], sr = [], sa = [], sc = [];
    a.forEach(function (s) {
      var t = mb[s.head];
      if (!t) { sr.push(s.head); rem.push(s.head); s.body.forEach(function (x) { rem.push(s.head + ' >> ' + x); }); return; }
      var tb = {}; t.body.forEach(function (x) { tb[x] = 1; });
      var ab = {}; s.body.forEach(function (x) { ab[x] = 1; });
      var ch = false;
      s.body.forEach(function (x) { if (!tb[x]) { rem.push(s.head + ' >> ' + x); ch = true; } });
      t.body.forEach(function (x) { if (!ab[x]) { add.push(s.head + ' >> ' + x); ch = true; } });
      if (ch) sc.push(s.head);
    });
    b.forEach(function (s) { if (!ma[s.head]) { sa.push(s.head); add.push(s.head); s.body.forEach(function (x) { add.push(s.head + ' >> ' + x); }); } });
    return { remove: rem, add: add, sections: { removed: sr, added: sa, changed: sc }, same: !rem.length && !add.length };
  }
  /** verify(runningAfter, target) → { ok, mismatches }：回滚后运行配置与目标在规范化后逐行一致（顺序按段头排序比较，段内行顺序也不计） */
  function verify(after, target) {
    var x = flat(after).sort(), y = flat(target).sort(), mm = [], i = 0, j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { i++; j++; }
      else if (j >= y.length || (i < x.length && x[i] < y[j])) { mm.push({ extra: x[i++] }); }
      else mm.push({ missing: y[j++] });
    }
    return { ok: mm.length === 0, mismatches: mm };
  }
  /** checkReplace(vendor, archiveState, file) → 能否回滚到该归档：文件是否在保留列表；返回目标文本与命令 */
  function checkReplace(vendor, st, file) {
    var v = vendorOf(vendor), it = (st && st.items || []).filter(function (x) { return x.file === file || x.file.split('/').pop() === file; })[0];
    if (!it) return { ok: false, code: 'E_NOT_FOUND', msg: '归档中没有 ' + file + '（可能已被轮转删除）' };
    if (!sections(it.text).length) return { ok: false, code: 'E_EMPTY', msg: '归档文件为空，拒绝回滚' };
    return { ok: true, code: 'OK', target: it.text, cmd: SPEC[v].replace.replace('<file>', it.file.replace(/^flash:\/?/, '')), basis: SPEC[v].basis };
  }

  var M = { version: '1.0.0', SPEC: SPEC, vendorOf: vendorOf, checkArchive: checkArchive, archive: archive, listLines: listLines, sections: sections, diff: diff, verify: verify, checkReplace: checkReplace };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_ROLLBACK = M;
})(typeof window !== 'undefined' ? window : this);
