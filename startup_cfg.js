/* R9 补：下次启动配置文件（startup saved-configuration）· Copyright (c) 2026 MQ
 * 华为 / H3C：save 存过的文件都记在 dev.cfgFiles（文件名 → 配置行），dev.nextStartup 是下次启动文件，
 * 恒有 dev.savedConfig = cfgFiles[nextStartup]（重启、display saved-configuration、重启前比对都沿用它）。
 * 依据：华为 S/AR 命令参考 startup saved-configuration（文件须存在，扩展名 .zip/.cfg，用户视图）及示例回显
 *   "This operation will take several minutes, please wait....." / "Info: Succeeded in setting the file for booting system"；
 *   display startup 的 Startup / Next startup saved-configuration file 两行（未指定为 NULL）。
 *   H3C Comware 7 配置文件管理命令参考：startup saved-configuration cfgfile [ backup | main ]，仅 .cfg，示例回显 "Please wait ....... Done."；
 *   save 带文件名只建文件、不改下次启动文件；display startup 三行 Current / Next main / Next backup。
 * 文件不存在时的报错原文没找到手册依据，写成 HANDOFF「待真机核对」。 */
(function (root) {
  var NE = root.NE; if (!NE || !NE.execute) return;
  var prev = NE.execute;
  function norm(f) { return String(f || '').replace(/^flash:\/?/i, ''); }
  function isCw(d) { return d.vendor === 'H3C'; }
  function inUser(d) { return d.cli && d.cli.view === 'user-view'; }
  function lines(a) { return { lines: a }; }
  NE.execute = function (dev, raw) {
    if (!dev || dev.vendor === 'Cisco' || dev.type === 'pc' || dev.type === 'server' || dev.cisco || (dev.fs && dev.fs.editing)) return prev.apply(this, arguments);
    var line = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!(dev.cli && dev.cli.pending) && inUser(dev)) {
      var m = line.match(/^st(?:a(?:r(?:t(?:up?)?)?)?)? s(?:a(?:v(?:e(?:d(?:-(?:c\w*)?)?)?)?)?)? (\S+)(?: (main|backup))?$/i);
      var u = /^undo st\S* s\S*$/i.test(line);
      if (m || u) {
        var cw = isCw(dev);
        dev.cfgFiles = dev.cfgFiles || {};
        if (dev.savedConfig && dev.savedFile && !dev.cfgFiles[norm(dev.savedFile)]) dev.cfgFiles[norm(dev.savedFile)] = dev.savedConfig.slice();
        if (u) { dev.nextStartup = null; dev.nextBackup = null; dev.savedConfig = null; return lines(cw ? [] : ['Info: Succeeded in clearing the configuration for booting system.']); }
        var f = norm(m[1]);
        if (cw ? !/\.cfg$/i.test(f) : !/\.(cfg|zip|dat)$/i.test(f)) return lines([cw ? 'The file must be a .cfg file.' : 'Error: The file name is invalid. The extension must be .zip or .cfg.']);
        if (!dev.cfgFiles[f]) return lines([cw ? 'The file does not exist.' : 'Error: The file does not exist.']);
        if (cw && /^backup$/i.test(m[2] || '')) { dev.nextBackup = f; return lines(['Please wait ....... Done.']); }
        dev.nextStartup = f; dev.savedFile = f; dev.savedConfig = dev.cfgFiles[f].slice();
        return lines(cw ? ['Please wait ....... Done.'] : ['This operation will take several minutes, please wait.....', 'Info: Succeeded in setting the file for booting system']);
      }
    }
    var ls = dev.lastSaved, had = !!dev.savedConfig;
    var r = prev.apply(this, arguments);
    if (dev.lastSaved !== ls && dev.savedConfig) {
      var F = norm(dev.savedFile) || (isCw(dev) ? 'startup.cfg' : 'vrpcfg.zip');
      dev.cfgFiles = dev.cfgFiles || {}; dev.cfgFiles[F] = dev.savedConfig.slice();
      if (!dev.nextStartup || F === dev.nextStartup || (!isCw(dev) && !dev.cfgFiles[dev.nextStartup])) { dev.nextStartup = F; dev.savedFile = F; }
      else { dev.savedConfig = dev.cfgFiles[dev.nextStartup].slice(); dev.savedFile = dev.nextStartup; }
    } else if (had && !dev.savedConfig) { dev.nextStartup = null; dev.nextBackup = null; }
    // H3C：主用文件没有了、备用在 → 下次按备用启动（命令参考 main 参数说明）
    if (isCw(dev) && !dev.savedConfig && dev.nextBackup && dev.cfgFiles && dev.cfgFiles[dev.nextBackup]) dev.savedConfig = dev.cfgFiles[dev.nextBackup].slice();
    return r;
  };
})(typeof window !== 'undefined' ? window : this);
