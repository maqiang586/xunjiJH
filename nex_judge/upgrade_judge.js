/* NEX_UPG · 固件升级流程 纯判定模块（小哈 2026-12-28，七批队列第 7 批 R20）· Copyright (c) 2026 MQ
 * 只判定：镜像文件名 / 版本解析、flash 文件操作（dir / copy / delete / rename）能否做、下次启动文件设置是否合法、重启后跑哪个版本、补丁状态机。
 * 不改 flash、不改 dev.software、不碰 NEX_VER（版本显示归 R10 nex_ver.js），主体归 H。不做真实镜像校验与升级耗时；不读墙钟、无随机。
 * 命令写法与版式 basis：'doc' 文档常见写法（本批未取原文逐字核对）｜'inferred' 推断。 */
(function (root) {
  'use strict';
  function vendorOf(v) { v = String(v || '').toLowerCase(); return /h3c|comware/.test(v) ? 'h3c' : /cisco|ios/.test(v) ? 'cisco' : 'huawei'; }
  var EXT = { huawei: '.cc', h3c: '.ipe', cisco: '.bin' };
  var CMD = {
    huawei: { setBoot: 'startup system-software <file>', show: 'display startup', patchLoad: 'patch load <file> all', patchActive: 'patch active all', patchRun: 'patch run all', basis: 'doc' },
    h3c: { setBoot: 'boot-loader file flash:/<file> main', show: 'display boot-loader', patchLoad: 'install activate patch flash:/<file> slot 1', basis: 'doc' },
    cisco: { setBoot: 'boot system flash:<file>', show: 'show boot', basis: 'doc' }
  };

  /** 解析镜像文件名 → { ok, vendor, platform, version, key:[数字序列，可比大小] }
   *  华为：S5700-V200R010C00SPC600.cc（V/R/C/SPC）；H3C：S5130EI-CMW710-R3208P10.ipe（CMW 版本 + R 号 + P 补丁）；思科：c2960-lanbasek9-mz.150-2.SE11.bin（15.0(2)SE11） */
  function parseImage(name) {
    var f = String(name || '').replace(/^.*[\/:]/, ''), m;
    if ((m = f.match(/^([A-Za-z0-9]+)-V(\d{3})R(\d{3})C(\d{2})(?:SPC(\d{3}))?\.cc$/i))) return { ok: true, vendor: 'huawei', platform: m[1].toUpperCase(), version: 'V' + m[2] + 'R' + m[3] + 'C' + m[4] + (m[5] ? 'SPC' + m[5] : ''), key: [+m[2], +m[3], +m[4], +(m[5] || 0)], file: f };
    if ((m = f.match(/^([A-Za-z0-9]+)-CMW(\d)(\d{2})-R(\d{4})(?:P(\d{2}))?\.ipe$/i))) return { ok: true, vendor: 'h3c', platform: m[1].toUpperCase(), version: m[2] + '.' + m[3] + ' R' + m[4] + (m[5] ? 'P' + m[5] : ''), key: [+m[2], +m[3], +m[4], +(m[5] || 0)], file: f };
    if ((m = f.match(/^(c\d{3,4}[a-z]*)-[a-z0-9]+-mz\.(\d{2,3})-(\d+)\.([A-Z]+)(\d+)\.bin$/i))) { var maj = m[2].length === 3 ? m[2].slice(0, 2) + '.' + m[2].slice(2) : m[2][0] + '.' + m[2].slice(1); return { ok: true, vendor: 'cisco', platform: m[1].toLowerCase(), version: maj + '(' + m[3] + ')' + m[4] + m[5], key: [+m[2], +m[3], +m[5]], train: m[4], file: f }; }
    return { ok: false, error: 'E_NAME', file: f };
  }
  function cmpKey(a, b) { for (var i = 0; i < Math.max(a.length, b.length); i++) { var x = a[i] || 0, y = b[i] || 0; if (x !== y) return x < y ? -1 : 1; } return 0; }
  function platformOf(model) { var m = String(model || '').match(/^([A-Za-z]+\d+[A-Za-z]*)/); return m ? m[1].toUpperCase() : ''; }

  /* ---------- flash 文件操作 ----------
   * flash = { total, files:{ name: size } }，boot = { current, next, backup? }（文件名）
   * fileOp(flash, boot, { op:'copy'|'delete'|'rename', src, dst, size? }) → { ok, code, newFlash, warnings } —— 不改入参 */
  function used(fl) { var s = 0; Object.keys(fl.files || {}).forEach(function (k) { s += fl.files[k]; }); return s; }
  function free(fl) { return (fl.total || 0) - used(fl); }
  function validName(n) { return typeof n === 'string' && /^[A-Za-z0-9_.\-]{1,64}$/.test(n); }
  function fileOp(flash, boot, req) {
    var fl = { total: flash.total, files: Object.assign({}, flash.files || {}) }, W = [], b = boot || {};
    function err(c, m) { return { ok: false, code: c, msg: m, newFlash: flash }; }
    if (!req || ['copy', 'delete', 'rename'].indexOf(req.op) < 0) return err('E_OP', '只判 copy / delete / rename');
    if (req.op === 'delete') {
      if (!(req.src in fl.files)) return err('E_NOT_FOUND', '文件不存在：' + req.src);
      if (req.src === b.current) return err('E_IN_USE', '正在运行的系统文件不能删除：' + req.src);
      if (req.src === b.next) W.push({ code: 'W_NEXT_BOOT', msg: '删除的是下次启动文件，重启前须重新指定，否则可能无法启动' });
      delete fl.files[req.src]; return { ok: true, code: 'OK', newFlash: fl, warnings: W };
    }
    if (!validName(req.dst)) return err('E_NAME', '目标文件名非法：' + req.dst);
    if (req.op === 'rename') {
      if (!(req.src in fl.files)) return err('E_NOT_FOUND', '文件不存在：' + req.src);
      if (req.dst in fl.files) return err('E_EXISTS', '目标已存在：' + req.dst);
      if (req.src === b.current || req.src === b.next) return err('E_IN_USE', '启动文件不能改名：' + req.src);
      fl.files[req.dst] = fl.files[req.src]; delete fl.files[req.src]; return { ok: true, code: 'OK', newFlash: fl, warnings: W };
    }
    // copy：来源是 flash 内文件，或外部（TFTP/FTP 下载，给 size）
    var size = req.src in fl.files ? fl.files[req.src] : req.size;
    if (size == null) return err('E_NOT_FOUND', '源文件不存在：' + req.src);
    if (!(size >= 0)) return err('E_SIZE', '文件大小非法');
    if (req.dst === b.current) return err('E_IN_USE', '不能覆盖正在运行的系统文件');
    var old = fl.files[req.dst] || 0;
    if (req.dst in fl.files) W.push({ code: 'W_OVERWRITE', msg: '覆盖已有文件 ' + req.dst });
    if (size - old > free(fl)) return err('E_NO_SPACE', 'flash 空间不足：需要 ' + size + '，可用 ' + (free(fl) + old));
    fl.files[req.dst] = size; return { ok: true, code: 'OK', newFlash: fl, warnings: W };
  }

  /* ---------- 下次启动设置与升级判定 ----------
   * setNextBoot(vendor, dev, file) → { ok, code, newBoot, warnings, cmd }；dev = { model, flash, boot:{current,next}, software:{version} } */
  function setNextBoot(vendor, dev, file) {
    var v = vendorOf(vendor), f = String(file || '').replace(/^flash:\/?/, ''), W = [], b = dev.boot || {}, img = parseImage(f);
    function err(c, m) { return { ok: false, code: c, msg: m }; }
    if (!(f in ((dev.flash || {}).files || {}))) return err('E_NOT_FOUND', 'flash 中没有 ' + f);
    if (f.slice(-EXT[v].length).toLowerCase() !== EXT[v]) return err('E_EXT', v + ' 系统文件应为 ' + EXT[v] + '，收到 ' + f);
    if (!img.ok) return err('E_NAME', '无法识别的镜像文件名：' + f);
    if (img.vendor !== v) return err('E_VENDOR', '镜像属于 ' + img.vendor + '，设备是 ' + v);
    var pf = platformOf(dev.model);
    if (pf && img.platform.toUpperCase().indexOf(pf.replace(/[A-Z]+$/, '')) !== 0 && pf.indexOf(img.platform.toUpperCase().replace(/[A-Z]+$/, '')) !== 0) return err('E_PLATFORM', '镜像平台 ' + img.platform + ' 与设备型号 ' + dev.model + ' 不匹配');
    var cur = b.current ? parseImage(b.current) : null;
    if (cur && cur.ok) { var c = cmpKey(img.key, cur.key); if (c === 0) W.push({ code: 'W_SAME', msg: '与当前版本相同，重启后版本不变' }); else if (c < 0) W.push({ code: 'W_DOWNGRADE', msg: '降级：' + cur.version + ' → ' + img.version }); }
    return { ok: true, code: 'OK', newBoot: { current: b.current, next: f }, nextVersion: img.version, warnings: W, cmd: CMD[v].setBoot.replace('<file>', v === 'huawei' ? f : f) };
  }
  /** afterReboot(dev) → { version, file, changed, code }：重启后按 next 启动；next 不存在则回退 current（并给出 E_NEXT_MISSING 提示），两者都没有 → E_NO_IMAGE */
  function afterReboot(dev) {
    var b = dev.boot || {}, files = (dev.flash || {}).files || {};
    var pick = b.next && b.next in files ? b.next : (b.current && b.current in files ? b.current : null);
    if (!pick) return { ok: false, code: 'E_NO_IMAGE', msg: '下次启动文件与当前文件都不在 flash，设备无法启动（演示：进入 BootROM）' };
    var img = parseImage(pick), from = b.current ? parseImage(b.current) : null;
    return { ok: true, code: b.next && pick !== b.next ? 'E_NEXT_MISSING' : 'OK', file: pick, version: img.ok ? img.version : null, changed: !!(from && img.ok && from.ok && cmpKey(from.key, img.key) !== 0), newBoot: { current: pick, next: pick } };
  }
  /** 显示下次启动的版式（inferred） */
  function startupLines(vendor, dev) {
    var v = vendorOf(vendor), b = dev.boot || {}, L;
    if (v === 'cisco') L = ['BOOT path-list      : flash:' + (b.next || ''), 'Config file         : flash:/config.text'];
    else if (v === 'h3c') L = ['Software images on slot 1:', 'Current software images:', '  flash:/' + (b.current || ''), 'Main startup software images:', '  flash:/' + (b.next || '')];
    else L = ['MainBoard:', '  Configured startup system software:        flash:/' + (b.current || ''), '  Startup system software:                   flash:/' + (b.current || ''), '  Next startup system software:              flash:/' + (b.next || '')];
    return { basis: 'inferred', cmd: CMD[v].show, lines: L };
  }

  /* ---------- 补丁状态机（华为 patch load / active / run 风格） ----------
   * 状态 none → idle(已加载) → active(已激活，重启失效) → running(已运行，重启保持)；delete 回 none */
  var PT = { load: { none: 'idle' }, active: { idle: 'active' }, run: { active: 'running', idle: 'running' }, deactive: { active: 'idle' }, delete: { idle: 'none', active: 'none', running: 'none' } };
  function patchStep(state, action, file, flash) {
    var s = state || 'none', t = PT[action];
    if (!t) return { ok: false, code: 'E_ACTION', state: s, msg: '未知补丁操作：' + action };
    if (action === 'load') { if (!file || !(file in ((flash || {}).files || {}))) return { ok: false, code: 'E_NOT_FOUND', state: s, msg: '补丁文件不在 flash：' + file }; if (!/\.pat$/i.test(file)) return { ok: false, code: 'E_EXT', state: s, msg: '补丁文件应为 .pat' }; }
    if (!t[s]) return { ok: false, code: 'E_STATE', state: s, msg: '当前补丁状态 ' + s + ' 不能执行 ' + action };
    return { ok: true, code: 'OK', state: t[s] };
  }
  function patchAfterReboot(s) { return s === 'running' ? 'running' : s === 'none' ? 'none' : 'idle'; }

  var M = { version: '1.0.0', EXT: EXT, CMD: CMD, vendorOf: vendorOf, parseImage: parseImage, cmpKey: cmpKey, free: free, fileOp: fileOp, setNextBoot: setNextBoot, afterReboot: afterReboot, startupLines: startupLines, patchStep: patchStep, patchAfterReboot: patchAfterReboot };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.NEX_UPG = M;
})(typeof window !== 'undefined' ? window : this);
