/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：固件版本与 License（R10，NEX_VER）—— 小哈 2026-12-25
 * ------------------------------------------------------------
 * 只新增，不改引擎 / UI / shell.html：在 NE.execute 外面再接一层，只接下面这些命令，其余原样交给原来的命令层。
 *   华为：display version（按型号：S5700 / S3700 / CloudEngine S16700 / AR6121E / USG6000V）、display license、display license esn
 *   H3C ：display version（Comware 7 版式；基线原来对 H3C 输出的是华为 VRP 版式）、display license
 *   思科：show version 保留原命令层的输出，只在里面补上 License 段（ISR / C9300 / C9600 的 Technology Package License Information，
 *         ASA 的 Licensed features for this platform）；show license summary|usage|feature、show license（同 summary）、show activation-key（ASA）
 * 运行时间：按模拟时钟增长。华为 / H3C 从模块第一次见到这台设备算起，reboot 确认后归零；思科沿用原命令层的 bootAt。
 * 未授权功能的受限提示：功能的 License 未激活或已过期时，相关配置命令给真机式提示（见 GATES，HANDOFF 写明了每条的依据和可信度）。
 *   缺省状态不挡任何 33 个实验用到的功能（ISR 的 securityk9 缺省已激活）；要演示「没授权 / 过期」时用 setLicense() 改。
 * 模拟值：版本号、序列号 / ESN、内存 / Flash 大小、License 文件名与到期日都是模拟值，回显末尾带一行「// 注：…为模拟值」。
 * 状态（License、开机时间）存在模块内，按设备 id，不写进设备对象，不进存档 / 导出。
 *
 * 对外：NEX_VER = {
 *   info(dev)                         型号对应的版本信息（模拟值）
 *   licenses(dev)                     该设备的 License 项数组 [{ id, name, desc, active, expire(null=永久), trial }]
 *   setLicense(dev, id, { active?, expire? })   改某项（expire：Date / 时间戳 / null）；返回改后的项或 null
 *   licensed(dev, id)                 该项当前是否可用（已激活且未过期）
 *   uptimeSec(dev)                    当前运行秒数
 *   reboot(dev)                       运行时间归零（华为 reboot 确认后自动调用）
 *   simNote                           模拟值说明行
 * }
 */
(function (root) {
  'use strict';
  var NE = root.NE;
  if (!NE || !NE.execute || root.NEX_VER) return;
  var NOTE = '// 注：版本号、序列号 / ESN、内存 / Flash、License 文件与到期日均为模拟值（按该型号常见发行版本编写），不是真机读数';
  var clock = function () { return Date.now(); };
  function vendor(dev) { return dev.vendor === 'Cisco' ? 'cisco' : dev.vendor === 'H3C' ? 'h3c' : 'huawei'; }
  function isNet(dev) { return dev && dev.type !== 'pc' && dev.type !== 'server'; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  var DAY = 86400000;
  /* ---------------- 型号表（模拟值：取该系列常见发行版本） ---------------- */
  var MODELS = {
    'S5700-28C-EI': { os: 'vrp', ver: '5.170', rel: 'V200R019C10SPC500', line: 'S5700', kind: 'Routing Switch', ram: 256, flash: 64, pcb: 'VER.B', boot: '020b.0001' },
    'S3700-28TP-EI': { os: 'vrp', ver: '5.170', rel: 'V200R019C10SPC500', line: 'S3700', kind: 'Routing Switch', ram: 256, flash: 64, pcb: 'VER.A', boot: '020a.0001' },
    'CloudEngine S16700-4': { os: 'vrp8', ver: '8.211', rel: 'V600R022C10SPC500', line: 'S16700', kind: 'Switch', ram: 8192, flash: 4096, pcb: 'VER.A' },
    'AR6121E': { os: 'vrpar', ver: '5.170', rel: 'V300R021C10SPC100', line: 'AR6100', kind: 'Router', ram: 2048, flash: 2048, pcb: 'AR01SRU2D VER.A' },
    'USG6000V': { os: 'vsp', rel: 'V500R005C20SPC300', line: 'USG6000V1', kind: 'Firewall', ram: 8192, flash: 2048 },
    'S5130-52S-EI': { os: 'cmw', ver: '7.1.070', rel: '6126P20', img: 's5130ei', ram: 1024, flash: 512, sub: '48GE+4SFP Plus' },
    'S7506E': { os: 'cmw', ver: '7.1.045', rel: '7577P01', img: 's7500e', ram: 4096, flash: 1024, sub: 'LSQM1SRP2X2 (Main Processing Unit)' }
  };
  function info(dev) { return MODELS[dev.model] || (vendor(dev) === 'h3c' ? MODELS['S5130-52S-EI'] : MODELS['S5700-28C-EI']); }
  /* ---------------- License 缺省表 ----------------
   * active：缺省是否可用；trialDays：试用期天数（从第一次见到设备算起，到期后不可用）；expire 为 null 表示永久。 */
  var LIC = {
    huawei_sw: [{ id: 'base', name: 'Basic software', desc: 'Basic function', active: true }],
    huawei_ce: [{ id: 'base', name: 'Basic software', desc: 'Basic function', active: true }, { id: 'n1', name: 'N1-CE-Basic', desc: 'CloudCampus N1 basic software package', active: false }],
    huawei_ar: [{ id: 'base', name: 'AR6100-Basic', desc: 'Basic function', active: true }, { id: 'sec', name: 'LAR0SECP00', desc: 'AR6100 Value-Added Security Package (IPS/URL/AV)', active: false }, { id: 'voice', name: 'LAR0VOIC00', desc: 'AR6100 Voice Package', active: false }],
    huawei_fw: [{ id: 'base', name: 'USG6000V1-Basic', desc: 'Basic function (firewall / NAT / IPSec)', active: true }, { id: 'ips', name: 'LIC-IPS', desc: 'IPS signature database update', active: false }, { id: 'av', name: 'LIC-AV', desc: 'Antivirus signature database update', active: false }, { id: 'url', name: 'LIC-URL', desc: 'URL remote query', active: false }, { id: 'sslvpn', name: 'LIC-SSLVPN-100', desc: 'SSL VPN 100 users', active: true, trialDays: 60 }],
    h3c: [{ id: 'base', name: 'Basic', desc: 'Basic features', active: true }],
    cisco_isr: [{ id: 'ipbasek9', name: 'ipbasek9', active: true }, { id: 'securityk9', name: 'securityk9', active: true }, { id: 'appxk9', name: 'appxk9', active: false }, { id: 'uck9', name: 'uck9', active: false }],
    cisco_cat: [{ id: 'network-advantage', name: 'network-advantage', active: true }, { id: 'dna-advantage', name: 'dna-advantage', active: true, trialDays: 90 }],
    cisco_asa: [{ id: 'base', name: 'Base', active: true }, { id: 'anyconnect', name: 'AnyConnect Premium Peers', active: true, value: '2' }, { id: 'security-plus', name: 'Security Plus', active: false }]
  };
  function family(dev) {
    var v = vendor(dev), m = String(dev.model || '');
    if (v === 'h3c') return 'h3c';
    if (v === 'cisco') return /ASA/i.test(m) ? 'cisco_asa' : /ISR/i.test(m) ? 'cisco_isr' : 'cisco_cat';
    if (dev.type === 'firewall' || /USG/i.test(m)) return 'huawei_fw';
    if (dev.type === 'router' || /^AR/i.test(m)) return 'huawei_ar';
    return /CloudEngine/i.test(m) ? 'huawei_ce' : 'huawei_sw';
  }
  var ST = {};
  function S(dev) {
    var s = ST[dev.id];
    if (!s) {
      var now = clock();
      s = ST[dev.id] = { boot: now, lic: (LIC[family(dev)] || []).map(function (l) { return { id: l.id, name: l.name, desc: l.desc || '', active: !!l.active, value: l.value, trial: !!l.trialDays, expire: l.trialDays ? now + l.trialDays * DAY : null }; }) };
    }
    return s;
  }
  function find(dev, id) { return S(dev).lic.filter(function (l) { return l.id === id; })[0] || null; }
  function licensed(dev, id) { var l = find(dev, id); return !!(l && l.active && (l.expire == null || l.expire > clock())); }
  function state(l) { return !l.active ? 'inactive' : (l.expire != null && l.expire <= clock()) ? 'expired' : l.trial ? 'trial' : 'active'; }
  function uptimeSec(dev) { return Math.max(0, Math.floor((clock() - S(dev).boot) / 1000)); }
  function hwUp(sec) { var m = Math.floor(sec / 60), h = Math.floor(m / 60), d = Math.floor(h / 24), w = Math.floor(d / 7); return w + ' week' + (w === 1 ? '' : 's') + ', ' + (d % 7) + ' day' + (d % 7 === 1 ? '' : 's') + ', ' + (h % 24) + ' hour' + (h % 24 === 1 ? '' : 's') + ', ' + (m % 60) + ' minute' + (m % 60 === 1 ? '' : 's'); }
  // 华为原文：0 / 1 用单数，大于 1 用复数（如 0 week, 0 day, 0 hour, 36 minutes / 6 weeks, 3 days, 22 hours, 46 minutes）
  function hwUpShort(sec) { var m = Math.floor(sec / 60), h = Math.floor(m / 60), d = Math.floor(h / 24), w = Math.floor(d / 7), u = function (n, s) { return n + ' ' + s + (n > 1 ? 's' : ''); }; return u(w, 'week') + ', ' + u(d % 7, 'day') + ', ' + u(h % 24, 'hour') + ', ' + u(m % 60, 'minute'); }
  function cmwUp(sec) { var m = Math.floor(sec / 60), h = Math.floor(m / 60), d = Math.floor(h / 24), w = Math.floor(d / 7); return w + ' weeks, ' + (d % 7) + ' days, ' + (h % 24) + ' hours, ' + (m % 60) + ' minutes'; }
  function esn(dev) { return '2102' + String(hash(dev.id + 'esn') % 1e8).padStart(8, '0') + String.fromCharCode(65 + hash(dev.id) % 26) + String(hash(dev.id + 'x') % 1e6).padStart(6, '0'); }
  /* ---------------- 华为 display version ---------------- */
  function hwVersion(dev) {
    var m = info(dev), up = uptimeSec(dev), up2 = Math.max(0, up - 50);
    if (m.os === 'vsp') return ['Huawei Versatile Security Platform Software', 'Software Version: ' + m.line + ' ' + m.rel + ' (VRP (R) Software, Version 5.30)', 'Copyright (C) 2014-2020 Huawei Technologies Co., Ltd', m.line + ' uptime is ' + hwUpShort(up), 'Patch Version: ' + m.rel.replace(/SPC\d+$/, '') + 'SPH001', NOTE];
    if (m.os === 'vrp8') return ['Huawei Versatile Routing Platform Software', 'VRP (R) software, Version ' + m.ver + ' (' + m.line + ' ' + m.rel + ')', 'Copyright (C) 2012-2023 Huawei Technologies Co., Ltd.', 'HUAWEI ' + dev.model + ' uptime is ' + Math.floor(up / 86400) + ' days, ' + Math.floor(up % 86400 / 3600) + ' hours, ' + Math.floor(up % 3600 / 60) + ' minutes', 'Patch Version: ' + m.rel.replace(/SPC\d+$/, '') + 'SPH200', '', 'MPU(Master) 9 : uptime is ' + Math.floor(up2 / 86400) + ' days, ' + Math.floor(up2 % 86400 / 3600) + ' hours, ' + Math.floor(up2 % 3600 / 60) + ' minutes',
      '        StartupTime ' + ymd(S(dev).boot) + '   ' + new Date(S(dev).boot).toTimeString().slice(0, 8), 'Memory     Size    : ' + m.ram + ' M bytes', 'Flash      Size    : ' + m.flash + ' M bytes', 'MPU version information:', '1. PCB      Version : ' + m.pcb, NOTE];
    if (m.os === 'vrpar') return ['Huawei Versatile Routing Platform Software', 'VRP (R) software, Version ' + m.ver + ' (' + m.line + ' ' + m.rel + ')', 'Copyright (C) 2011-2021 HUAWEI TECH CO., LTD', 'Huawei ' + dev.model + ' Router uptime is ' + hwUpShort(up), 'BKP 0 version information:', '1. PCB      Version  : AR01BAK2D VER.A', '2. If Supporting PoE : No', '3. Board    Type     : ' + dev.model, '4. MPU Slot  Quantity : 1', '5. LPU Slot  Quantity : 0', '',
      'MPU 0(Master) : uptime is ' + hwUpShort(up2), 'SDRAM Memory Size    : ' + m.ram + '    M bytes', 'Flash 0 Memory Size  : ' + m.flash + '    M bytes', 'MPU version information : ', '1. PCB      Version  : ' + m.pcb, '2. MAB      Version  : 0', '3. Board    Type     : ' + dev.model, '4. CPLD0    Version  : 0', '5. BootROM  Version  : 0', NOTE];
    return ['Huawei Versatile Routing Platform Software', 'VRP (R) software, Version ' + m.ver + ' (' + m.line + ' ' + m.rel + ')', 'Copyright (C) 2000-2021 HUAWEI TECH Co., Ltd.', 'HUAWEI ' + dev.model + ' ' + m.kind + ' uptime is ' + hwUpShort(up), '',
      'EMFE 0(Master) : uptime is ' + hwUpShort(up2), 'DDR             Memory Size : ' + pad(m.ram, 5) + ' M bytes', 'FLASH Total     Memory Size : ' + pad(m.flash, 5) + ' M bytes', 'FLASH Available Memory Size : ' + pad(Math.floor(m.flash * 0.48), 5) + ' M bytes',
      'Pcb           Version   : ' + m.pcb, 'BootROM       Version   : ' + m.boot, 'BootLoad      Version   : ' + m.boot, 'CPLD          Version   : 0102', 'Software      Version   : VRP (R) Software, Version ' + m.ver + ' (' + m.rel + ')', 'FLASH         Version   : 0000.0000', NOTE];
  }
  function hwLicense(dev) {
    var s = S(dev), m = info(dev), fam = family(dev), any = s.lic.some(function (l) { return l.id !== 'base' && l.active; });
    var head = ['Active License     : ' + (any ? 'flash:/LIC' + ymd(s.boot).replace(/-/g, '') + '_' + String(dev.model).replace(/\W/g, '') + '.dat' : 'NULL'), 'License state      : ' + (any ? 'Normal' : 'Default'), 'Revoke ticket      : No ticket', 'RD of Master board : ' + esn(dev), 'Product name       : ' + dev.model, 'Product version    : ' + (m.rel || '').replace(/C\d+SPC\d+$/, ''), '',
      '--------------------------------------------------------------------------------', 'Item name        Item type  Value   Expired date   Description', '--------------------------------------------------------------------------------'];
    s.lic.forEach(function (l) { var st = state(l); head.push(pad(l.name, 16) + ' ' + pad('Function', 11) + pad(st === 'active' || st === 'trial' ? 'YES' : 'NO', 8) + pad(l.expire == null ? 'PERMANENT' : ymd(l.expire) + (st === 'expired' ? '(E)' : ''), 15) + l.desc); });
    head.push('', 'Master board license state: ' + (any ? 'Normal' : 'Default') + '.', NOTE);
    return head;
  }
  /* ---------------- H3C ---------------- */
  function h3Version(dev) {
    var m = info(dev), up = uptimeSec(dev), up2 = Math.max(0, up - 40);
    return ['H3C Comware Software, Version ' + m.ver + ', Release ' + m.rel, 'Copyright (c) 2004-2021 New H3C Technologies Co., Ltd. All rights reserved.', 'H3C ' + dev.model + ' uptime is ' + cmwUp(up), 'Last reboot reason : ' + (S(dev).rebooted ? 'User reboot' : 'Cold reboot'), '',
      'Boot image: flash:/' + m.img + '-cmw710-boot-r' + m.rel.toLowerCase() + '.bin', 'Boot image version: ' + m.ver + ', Release ' + m.rel, '  Compiled Mar 10 2021 14:00:00', 'System image: flash:/' + m.img + '-cmw710-system-r' + m.rel.toLowerCase() + '.bin', 'System image version: ' + m.ver + ', Release ' + m.rel, '  Compiled Mar 10 2021 14:00:00', '',
      'Slot 1:', 'Uptime is ' + cmwUp(up2).replace(/, /g, ','), dev.model + ' with 1 Processor', 'BOARD TYPE:         ' + dev.model, 'DRAM:               ' + m.ram + 'M bytes', 'FLASH:              ' + m.flash + 'M bytes', 'PCB 1 Version:      VER.A', 'Bootrom Version:    151', 'CPLD 1 Version:     002', 'Release Version:    H3C ' + dev.model + '-' + m.rel, 'Patch Version  :    None', 'Reboot Cause  :     ' + (S(dev).rebooted ? 'UserReboot' : 'ColdReboot'), '[SubSlot 0] ' + m.sub, NOTE];
  }
  function h3License(dev) {
    var s = S(dev), out = ['Slot 1:', 'Feature             Licensed    State       Expired date'];
    s.lic.forEach(function (l) { var st = state(l); out.push(pad(l.name, 20) + pad(l.active ? 'Yes' : 'No', 12) + pad(st === 'expired' ? 'Expired' : st === 'inactive' ? 'Inactive' : st === 'trial' ? 'Trial' : 'In use', 12) + (l.expire == null ? 'Never' : ymd(l.expire))); });
    out.push(NOTE); return out;
  }
  /* ---------------- 思科 ---------------- */
  function csLicBlock(dev) {
    var fam = family(dev), s = S(dev);
    if (fam === 'cisco_isr') {
      var row = function (id, cur) { var l = find(dev, id), on = licensed(dev, id); return pad(id, 14) + pad('Smart License', 15) + pad(on ? cur : 'None', 25) + (on ? cur : 'None'); };
      return ['', 'Technology Package License Information:', '', '-----------------------------------------------------------------', 'Technology    Type           Technology-package       Technology-package', '                             Current                  Next Reboot', '-----------------------------------------------------------------',
        row('appxk9', 'appxk9'), row('uck9', 'uck9'), row('securityk9', 'securityk9'), row('ipbase', 'ipbasek9').replace(/^ipbase {8}Smart License  None/, 'ipbase        Smart License  ipbasek9'), '', 'The current crypto throughput level is ' + (licensed(dev, 'securityk9') ? '250000' : '0') + ' kbps', '', 'Smart Licensing Status: Smart Licensing Using Policy', ''];
    }
    if (fam === 'cisco_cat') {
      var na = licensed(dev, 'network-advantage'), dna = licensed(dev, 'dna-advantage');
      return ['', 'Technology Package License Information:', '', '------------------------------------------------------------------------------', 'Technology-package                                     Technology-package', 'Current                        Type                       Next reboot', '------------------------------------------------------------------------------',
        pad(na ? 'network-advantage' : 'network-essentials', 31) + pad('Smart License', 27) + (na ? 'network-advantage' : 'network-essentials'), pad(dna ? 'dna-advantage' : 'None', 31) + pad('Subscription Smart License', 27) + (dna ? 'dna-advantage' : 'None'), '', 'Smart Licensing Status: Smart Licensing Using Policy', ''];
    }
    var ac = find(dev, 'anyconnect'), sp = licensed(dev, 'security-plus');
    return ['Licensed features for this platform:', 'Maximum Physical Interfaces       : Unlimited      perpetual', 'Maximum VLANs                     : ' + pad(sp ? 30 : 5, 15) + 'perpetual', 'Inside Hosts                      : Unlimited      perpetual', 'Failover                          : ' + pad(sp ? 'Active/Standby' : 'Disabled', 15) + 'perpetual', 'Encryption-DES                    : Enabled        perpetual', 'Encryption-3DES-AES               : Enabled        perpetual',
      'Carrier                           : Disabled       perpetual', 'AnyConnect Premium Peers          : ' + pad(licensed(dev, 'anyconnect') ? (ac.value || 2) : 0, 15) + 'perpetual', 'AnyConnect Essentials             : Disabled       perpetual', 'Other VPN Peers                   : 10             perpetual', 'Total VPN Peers                   : 12             perpetual', '', 'This platform has a' + (sp ? ' Security Plus' : ' Base') + ' license.', '', 'Serial Number: JAD' + String(hash(dev.id) % 1e8).padStart(8, '0')];
  }
  function csAugmentVersion(dev, res) {
    var lines = (res.lines || []).slice(), fam = family(dev), blk = csLicBlock(dev);
    if (fam === 'cisco_asa') {
      var i = lines.findIndex(function (l) { return /^License mode:/.test(l); });
      if (i >= 0) lines.splice(i, 1, ...blk); else { var j = lines.findIndex(function (l) { return /^Configuration register/.test(l); }); lines.splice(j >= 0 ? j : lines.length, 0, ...blk, ''); }
    } else {
      var k = lines.findIndex(function (l) { return /^cisco /.test(l); });
      lines.splice(k >= 0 ? k : lines.length, 0, ...blk.slice(1));
    }
    lines = lines.filter(function (l) { return !/^# 备注：/.test(l); }).concat([NOTE]);
    return { lines: lines };
  }
  function csLicense(dev, sub) {
    var fam = family(dev), s = S(dev), out;
    if (fam === 'cisco_asa') return null;
    if (sub === 'feature') {
      out = ['Feature name             Enforcement  Evaluation  Subscription   Enabled  RightToUse'];
      s.lic.forEach(function (l) { out.push(pad(l.name, 25) + pad(l.id === 'ipbasek9' ? 'no' : 'yes', 13) + pad(l.trial ? 'yes' : 'no', 12) + pad(/dna/.test(l.id) ? 'yes' : 'no', 15) + pad(licensed(dev, l.id) ? 'yes' : 'no', 9) + (l.id === 'ipbasek9' ? 'no' : 'yes')); });
      return out.concat([NOTE]);
    }
    var used = s.lic.filter(function (l) { return licensed(dev, l.id); });
    if (sub === 'usage') {
      out = ['License Authorization: ', '  Status: Not Applicable', ''];
      used.forEach(function (l) { out.push(l.name + ' (' + dev.model.replace(/\/K9$/, '') + ' ' + l.name + '):', '  Description: ' + l.name, '  Count: 1', '  Version: 1.0', '  Status: IN USE', '  Export status: ' + (l.id === 'securityk9' ? 'RESTRICTED - ALLOWED' : 'NOT RESTRICTED'), '  Feature Name: ' + l.name, '  Feature Description: ' + l.name, '  Enforcement type: ' + (l.id === 'securityk9' ? 'EXPORT RESTRICTED' : 'NOT ENFORCED'), '  License type: ' + (l.trial ? 'Subscription' : 'Perpetual'), ''); });
      return out.concat([NOTE]);
    }
    out = ['Account Information:', '  Smart Account: <none>', '  Virtual Account: <none>', '', 'License Usage:', '  License                 Entitlement Tag               Count Status', '  -----------------------------------------------------------------------------'];
    used.forEach(function (l) { out.push('  ' + pad(l.name, 24) + pad('(' + (dev.model.replace(/\/K9$/, '') + ' ' + l.name).slice(0, 26) + ')', 30) + pad(1, 6) + 'IN USE'); });
    return out.concat(['', NOTE]);
  }
  /* ---------------- 受限提示（未授权 / 过期） ---------------- */
  var GATES = [
    // 华为 USG：IPS / AV / URL 远程查询要对应 License（提示为常见格式，见 HANDOFF 可信度）
    { fam: 'huawei_fw', re: /^profile type (ips|av|url-filter) name \S+/i, lic: function (m) { return m[1].toLowerCase() === 'url-filter' ? 'url' : m[1].toLowerCase(); },
      msg: function (m, st) { return ['Error: The ' + m[1].toUpperCase() + ' function is unavailable because the license ' + (st === 'expired' ? 'has expired' : 'is not activated') + '.']; } },
    // 华为 AR：增值安全包（IPS / URL / AV）
    { fam: 'huawei_ar', re: /^profile type (ips|av|url-filter) name \S+/i, lic: function () { return 'sec'; },
      msg: function (m, st) { return ['Error: The value-added security service is unavailable because the license ' + (st === 'expired' ? 'has expired' : 'is not activated') + '.']; } },
    // 思科 ISR：securityk9 没开时 crypto 命令按真机直接不认（思科配置指南 Unlicensed Feature 示例原文）
    { fam: 'cisco_isr', re: /^crypto\s+(isakmp|ipsec|map|ikev2|dynamic-map)\b/i, lic: function () { return 'securityk9'; }, caret: true,
      msg: function (m, st, dev) { var pl = 0; try { pl = NE.promptOf ? String(NE.promptOf(dev)).length : 0; } catch (e) {} return [new Array(pl + 1).join(' ') + '^', '% Invalid input detected at \'^\' marker.', '']; } }
  ];
  function gate(dev, line) {
    var fam = family(dev), t = line.trim();
    for (var i = 0; i < GATES.length; i++) {
      var g = GATES[i], m; if (g.fam !== fam || !(m = g.re.exec(t))) continue;
      var id = g.lic(m); if (licensed(dev, id)) return null;
      var l = find(dev, id), lines = g.msg(m, l ? state(l) : 'inactive', dev);
      return { lines: lines.concat(['// 提示：这项功能要 License（' + (l ? l.name : id) + '）。模拟器里可用 NEX_VER.setLicense 打开；真机上要先导入并激活 License 文件。']), failed: true };
    }
    return null;
  }
  /* ---------------- 命令分发 ---------------- */
  var DISP = /^dis(?:p(?:l(?:a(?:y)?)?)?)?$/i;
  function handle(dev, line) {
    var t = line.trim(), w = t.split(/\s+/), v = vendor(dev);
    if (v !== 'cisco') {
      var g = gate(dev, t); if (g) return g;
      if (!DISP.test(w[0] || '')) return null;
      if (/^ver(s(i(o(n)?)?)?)?$/i.test(w[1] || '') && w.length === 2) return { lines: v === 'h3c' ? h3Version(dev) : hwVersion(dev) };
      if (/^lic(e(n(s(e)?)?)?)?$/i.test(w[1] || '')) {
        if (w.length === 2) return { lines: v === 'h3c' ? h3License(dev) : hwLicense(dev) };
        if (v === 'huawei' && w.length === 3 && /^esn$/i.test(w[2])) return { lines: ['MainBoard:', '  ESN: ' + esn(dev), NOTE] };
      }
      return null;
    }
    var mode = dev.cisco && dev.cisco.mode;
    if (mode && mode !== 'user' && mode !== 'priv') { var g2 = gate(dev, t); if (g2) return g2; if (/^do$/i.test(w[0])) { w = w.slice(1); } else return null; }
    if (!/^sh(?:o(?:w)?)?$/i.test(w[0] || '')) return null;
    if (/^ver/i.test(w[1] || '') && w.length === 2) { var r = inner(dev, 'show version'); if (!r || r.failed || !(r.lines || []).some(function (l) { return /Version/.test(l); })) return null; return csAugmentVersion(dev, r); }
    if (/^lic/i.test(w[1] || '')) { var sub = (w[2] || 'summary').toLowerCase(); sub = /^sum/.test(sub) ? 'summary' : /^usa/.test(sub) ? 'usage' : /^fea/.test(sub) ? 'feature' : null; if (!sub || w.length > 3) return null; var o = csLicense(dev, sub); return o ? { lines: o } : null; }
    if (/^activation-key$/i.test(w[1] || '') && family(dev) === 'cisco_asa') return { lines: ['Serial Number:  JAD' + String(hash(dev.id) % 1e8).padStart(8, '0'), 'Running Permanent Activation Key: 0x' + (hash(dev.id + 'k') >>> 0).toString(16).padStart(8, '0') + ' 0x' + (hash(dev.id + 'l') >>> 0).toString(16).padStart(8, '0') + ' 0x0' + (hash(dev.id + 'm') >>> 0).toString(16).slice(0, 7), '', 'Licensed features for this platform:'].concat(csLicBlock(dev).slice(1, 13), [NOTE]) };
    return null;
  }
  var inner = NE.execute;
  NE.execute = function (dev, rawLine) {
    if (!dev || !isNet(dev)) return inner.apply(this, arguments);
    var line = String(rawLine == null ? '' : rawLine), h = null;
    S(dev);
    try { h = handle(dev, line); } catch (e) { h = null; }
    if (h) return h;
    var res = inner.apply(this, arguments);
    // 华为 reboot 确认后：运行时间归零
    try { if (res && (res.lines || []).some(function (l) { return /The system is rebooting/.test(l); })) { S(dev).boot = clock(); S(dev).rebooted = true; } } catch (e) {}
    return res;
  };
  root.NEX_VER = {
    info: info, licenses: function (dev) { return S(dev).lic.map(function (l) { return { id: l.id, name: l.name, desc: l.desc, active: l.active, expire: l.expire, trial: l.trial, state: state(l) }; }); },
    setLicense: function (dev, id, o) { var l = find(dev, id); if (!l) return null; o = o || {}; if (o.active != null) l.active = !!o.active; if (o.expire !== undefined) { l.expire = o.expire == null ? null : +new Date(o.expire); l.trial = o.expire != null; } return { id: l.id, active: l.active, expire: l.expire, state: state(l) }; },
    licensed: licensed, uptimeSec: uptimeSec, reboot: function (dev) { S(dev).boot = clock(); S(dev).rebooted = true; }, simNote: NOTE,
    _setClock: function (fn) { clock = fn || function () { return Date.now(); }; }, _reset: function () { ST = {}; }
  };
})(typeof window !== 'undefined' ? window : this);
