/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：硬件端口与光模块（R12，NEX_PORT）—— 小哈 2026-12-25
 * ------------------------------------------------------------
 * 只新增，不改引擎 / UI：在 NE.execute 外面接一层，只接下面这些命令，其余原样交给原来的命令层。
 *   光模块：华为 display transceiver [interface X] [verbose]；H3C display transceiver interface X、display transceiver diagnosis interface X；
 *           思科 show interfaces transceiver [detail]、show interfaces X transceiver [detail]。
 *   电源 / 风扇 / 温度：华为 display power、display fan、display temperature all；H3C display power、display fan、display environment；
 *           思科 show environment power|fan|temperature（show environment / show environment all 原来已有，不接）。
 * display interface / show interfaces 的物理状态、速率、双工、MTU、计数器已由引擎提供，本模块不改，只在测试里核对拔线 / shutdown 后的状态变化。
 *
 * 哪些口有光模块：端口 kind 为 SFP / SFP+ / QSFP / XFP；COMBO 口在对端是光口时算插着光模块；其余口在 port.transceiver 里写了 present:true 才算。
 * 数值全是模拟值（按端口名固定生成，每次看一样）：收发光功率、温度、电压、偏置电流；回显末尾带一行「// 注：…为模拟值」。
 *   收光：没连线、对端口 shutdown、或线缆 fault='optic-down' → -40.00 dBm（收不到光）；本端 shutdown → 发光 -40.00（激光器关闭）。
 *   兼容 NEX_DIAG 的可选字段 port.transceiver = { present, type, wavelength, rxPower, txPower }：写了就用写的值。
 *
 * 对外：NEX_PORT = {
 *   info(dev, port)      该口的光模块信息 { present, type, wavelength, distance, connector, temp, volt, bias, rx, tx, thr } 或 null（电口 / 未插）
 *   isOptical(port, dev) 是否光口（COMBO 口要传 dev 才能看对端）
 *   simNote              模拟值说明行
 * }
 */
(function (root) {
  'use strict';
  var NE = root.NE;
  if (!NE || !NE.execute || root.NEX_PORT) return;
  var NOTE = '// 注：光功率、温度、电压、偏置电流、功率、风扇转速均为模拟值，仅用于练习排查思路';
  function vendor(dev) { return dev.vendor === 'Cisco' ? 'cisco' : dev.vendor === 'H3C' ? 'h3c' : 'huawei'; }
  function isNet(dev) { return dev && dev.type !== 'pc' && dev.type !== 'server'; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  function f2(n) { return (Math.round(n * 100) / 100).toFixed(2); }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
  function isOptical(p, dev) {
    var t = p && p.transceiver; if (!p || (t && typeof t === 'object' && t.present === false)) return false;
    if (/SFP|QSFP|XFP/i.test(p.kind || '') || !!(t && t.present)) return true;
    // COMBO 口：对端是光口（两头光纤）时算插着光模块
    if (/COMBO/i.test(p.kind || '') && dev) { var pr = peer(dev, p); return !!(pr && pr.port && /SFP|QSFP|XFP/i.test(pr.port.kind || '')); }
    return false;
  }
  function speedOf(p) { var s = String(p.speed || ''), n = String(p.name || ''); if (/100G/i.test(s) || /^100GE/i.test(n)) return 100; if (/40G/i.test(s) || /^40GE/i.test(n)) return 40; if (/25G/i.test(s) || /^25GE/i.test(n)) return 25; if (/10G/i.test(s) || /^(10GE|XGigabit|Ten-Gigabit|TenGig)/i.test(n) || /SFP\+|XFP/i.test(p.kind || '')) return 10; return 1; }
  var MOD = { 1: { hw: '1000_BASE_SX_SFP', h3c: '1000_BASE_SX_SFP', cs: 'GLC-SX-MMD', wl: 850, dist: '550(50um),270(62.5um)' }, 10: { hw: '10GBASE_SR_SFP', h3c: '10G_BASE_SR_SFP', cs: 'SFP-10G-SR', wl: 850, dist: '80(OM2),300(OM3),400(OM4)' },
    25: { hw: '25GBASE_SR_SFP', h3c: '25G_BASE_SR_SFP', cs: 'SFP-25G-SR-S', wl: 850, dist: '70(OM3),100(OM4)' }, 40: { hw: '40GBASE_SR4_QSFP+', h3c: '40G_BASE_SR4_QSFP_PLUS', cs: 'QSFP-40G-SR4', wl: 850, dist: '100(OM3),150(OM4)' }, 100: { hw: '100GBASE_SR4_QSFP28', h3c: '100G_BASE_SR4_QSFP28', cs: 'QSFP-100G-SR4-S', wl: 850, dist: '70(OM3),100(OM4)' } };
  function peer(dev, p) { try { return NE.Net.peerOf(dev, p); } catch (e) { return null; } }
  function info(dev, p) {
    if (!isOptical(p, dev)) return null;
    var t = (p.transceiver && typeof p.transceiver === 'object') ? p.transceiver : {}, sp = speedOf(p), m = MOD[sp] || MOD[1], h = hash(dev.id + '|' + p.name), v = vendor(dev);
    var pr = peer(dev, p), pp = pr && pr.port, fault = pr && pr.cable && /optic|fiber|down/i.test(String(pr.cable.fault || ''));
    var light = !!(p.cableId && pp && !pp.shutdown && !pp.errDown && !fault);
    var rx = t.rxPower != null ? +t.rxPower : light ? -(2 + h * 5) : -40;
    var tx = t.txPower != null ? +t.txPower : p.shutdown ? -40 : -(2 + hash(p.name + 'tx') * 3);
    return { present: true, speed: sp, type: t.type || (v === 'cisco' ? m.cs : v === 'h3c' ? m.h3c : m.hw), wavelength: t.wavelength || m.wl, distance: m.dist, connector: sp >= 40 ? 'MPO' : 'LC',
      temp: 30 + h * 12, volt: 3.25 + hash(p.name + 'v') * 0.1, bias: p.shutdown ? 0 : 5.5 + h * 2.5, rx: rx, tx: tx,
      thr: { tempHi: 75, tempLo: -5, voltHi: 3.63, voltLo: 2.97, biasHi: 11.8, biasLo: 2.0, rxHi: 2.0, rxLo: sp >= 10 ? -11.1 : -17.0, txHi: 1.0, txLo: sp >= 10 ? -7.3 : -9.5 },
      sn: (v === 'cisco' ? 'FNS' : v === 'h3c' ? '210231A' : '2102') + String(Math.floor(h * 1e8)).padStart(8, '0') };
  }
  function findPort(dev, name) {
    var n = String(name || '').toLowerCase().replace(/\s+/g, '');
    var ex = [[/^(ge|gi|gig|gigabitethernet)(?=\d)/, 'gigabitethernet'], [/^(xge|xgigabitethernet)(?=\d)/, 'xgigabitethernet'], [/^(te|ten|tengig|tengigabitethernet|ten-gigabitethernet|xg)(?=\d)/, '__ten'], [/^(fa|fastethernet)(?=\d)/, 'fastethernet'], [/^(eth|ethernet)(?=\d)/, 'ethernet'], [/^(10ge)(?=\d)/, '10ge']];
    var tail = n, head = null;
    for (var i = 0; i < ex.length; i++) if (ex[i][0].test(n)) { head = ex[i][1]; tail = n.replace(ex[i][0], ''); break; }
    return (dev.ports || []).filter(function (p) {
      var pn = p.name.toLowerCase();
      if (head == null) return pn === n;
      if (head === '__ten') return /^(ten-gigabitethernet|tengigabitethernet)/.test(pn) && pn.replace(/^[a-z-]+/, '') === tail;
      return pn === head + tail;
    })[0] || null;
  }
  function shortIf(n) { return String(n).replace(/^GigabitEthernet/, 'Gi').replace(/^TenGigabitEthernet|^Ten-GigabitEthernet/, 'Te').replace(/^FastEthernet/, 'Fa').replace(/^TwentyFiveGigE/, 'Twe').replace(/^FortyGigabitEthernet/, 'Fo'); }
  /* ---------------- 华为 ---------------- */
  var LINE = '-------------------------------------------------------------------';
  function hwRow(k, v) { return '  ' + pad(k, 39) + ':' + v; }
  function hwTrans(dev, p, verbose) {
    var x = info(dev, p), out = [p.name + ' transceiver information:', LINE, 'Common information:', hwRow('Transceiver Type', x.type), hwRow('Connector Type', x.connector), hwRow('Wavelength(nm)', x.wavelength), hwRow('Transfer Distance(m)', x.distance), hwRow('Digital Diagnostic Monitoring', 'YES'), hwRow('Vendor Name', 'HUAWEI'), hwRow('Vendor Part Number', '3406' + String(Math.floor(hash(p.name) * 1e4)).padStart(4, '0')), hwRow('Ordering Name', ''),
      LINE, 'Manufacture information:', hwRow('Manu. Serial Number', x.sn), hwRow('Manufacturing Date', '2025-06-18'), hwRow('Vendor Name', 'HUAWEI'), LINE];
    if (verbose) out.push('Diagnostic information:', hwRow('Temperature(\u00b0C)', f2(x.temp)), hwRow('Temp High Threshold(\u00b0C)', f2(x.thr.tempHi)), hwRow('Temp Low  Threshold(\u00b0C)', f2(x.thr.tempLo)), hwRow('Voltage(V)', f2(x.volt)), hwRow('Volt High Threshold(V)', f2(x.thr.voltHi)), hwRow('Volt Low  Threshold(V)', f2(x.thr.voltLo)),
      hwRow('Bias Current(mA)', f2(x.bias)), hwRow('Bias High Threshold(mA)', f2(x.thr.biasHi)), hwRow('Bias Low  Threshold(mA)', f2(x.thr.biasLo)), hwRow('RX Power(dBm)', f2(x.rx)), hwRow('RX Power High Threshold(dBm)', f2(x.thr.rxHi)), hwRow('RX Power Low  Threshold(dBm)', f2(x.thr.rxLo)),
      hwRow('TX Power(dBm)', f2(x.tx)), hwRow('TX Power High Threshold(dBm)', f2(x.thr.txHi)), hwRow('TX Power Low  Threshold(dBm)', f2(x.thr.txLo)), LINE);
    return out;
  }
  var DASH = '-------------------------------------------------------------------------------';
  function hwPower(dev) { var w = 60 + Math.round(hash(dev.model) * 90); return [DASH, 'Slot    PowerID  Online    Mode    State      Power(W)', DASH, '0       PWR1     Present   AC      Supply     ' + f2(w), '0       PWR2     Absent    -       -          -', NOTE]; }
  function hwFan(dev) { return [DASH, 'Slot  FanID   FanNum  Online    Register     Speed   Mode     Airflow', DASH, '0     FAN1    [1-2]   Present   Registered   ' + pad((35 + Math.round(hash(dev.id) * 20)) + '%', 8) + 'Auto     Side-to-Back', NOTE]; }
  function hwTemp(dev) { var c = 33 + Math.round(hash(dev.id + 't') * 10); return [DASH, 'Slot  Card  Sensor Status  Current(C) Lower(C) Lower    Upper(C) Upper', '                                               Resume            Resume', DASH, '0     NA    NA     NORMAL  ' + pad(c, 11) + pad(0, 9) + pad(4, 9) + pad(68, 9) + '62', NOTE]; }
  /* ---------------- H3C ---------------- */
  function h3Row(k, v) { return '  ' + pad(k, 30) + ': ' + v; }
  function h3Trans(dev, p) { var x = info(dev, p); return [p.name + ' transceiver information:', h3Row('Transceiver Type', x.type), h3Row('Connector Type', x.connector), h3Row('Wavelength(nm)', x.wavelength), h3Row('Transfer Distance(m)', x.distance), h3Row('Digital Diagnostic Monitoring', 'YES'), h3Row('Vendor Name', 'H3C')]; }
  function h3Diag(dev, p) {
    var x = info(dev, p), r = function (a) { return '    ' + pad(a[0], 10) + pad(a[1], 12) + pad(a[2], 10) + pad(a[3], 15) + a[4]; };
    return [p.name + ' transceiver diagnostic information:', '  Current diagnostic parameters:', r(['Temp.(\u00b0C)', 'Voltage(V)', 'Bias(mA)', 'RX power(dBm)', 'TX power(dBm)']), r([Math.round(x.temp), f2(x.volt), f2(x.bias), f2(x.rx), f2(x.tx)]),
      '  Alarm thresholds:', '          ' + r(['Temp.(\u00b0C)', 'Voltage(V)', 'Bias(mA)', 'RX power(dBm)', 'TX power(dBm)']).slice(4), '    High  ' + r([x.thr.tempHi, f2(x.thr.voltHi), f2(x.thr.biasHi), f2(x.thr.rxHi), f2(x.thr.txHi)]).slice(4), '    Low   ' + r([x.thr.tempLo, f2(x.thr.voltLo), f2(x.thr.biasLo), f2(x.thr.rxLo), f2(x.thr.txLo)]).slice(4), NOTE];
  }
  function h3Power(dev) { return [' Slot 1:', ' PowerID State    Mode   Current(A)  Voltage(V)  Power(W)', ' 1       Normal   AC     --          --          --', ' 2       Absent   --     --          --          --', NOTE]; }
  function h3Fan() { return [' Slot 1:', ' Fan 1:', ' State    : Normal', ' Airflow Direction: Port-to-power', ' Prefer Airflow Direction: Port-to-power', NOTE]; }
  function h3Env(dev) { var c = 33 + Math.round(hash(dev.id + 't') * 10); return [' System temperature information (degree centigrade):', ' ----------------------------------------------------------------------', ' Slot  Sensor    Temperature  Lower  Warning  Alarm  Shutdown', ' 1     hotspot 1 ' + pad(c, 13) + pad(0, 7) + pad(85, 9) + pad(95, 7) + 'NA', NOTE]; }
  /* ---------------- 思科 ---------------- */
  var CS_HEAD = ['If device is externally calibrated, only calibrated values are printed.', '++ : high alarm, +  : high warning, -  : low warning, -- : low alarm.', 'NA or N/A: not applicable, Tx: transmit, Rx: receive.', 'mA: milliamperes, dBm: decibels (milliwatts).', ''];
  function csMark(v, hi, lo) { return v > hi ? ' ++' : v < lo ? ' --' : ''; }
  function f1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function csTrans(dev, ports, detail) {
    var xs = ports.map(function (p) { return [p, info(dev, p)]; }).filter(function (a) { return a[1]; });
    if (!detail) return CS_HEAD.concat(['                                 Optical   Optical', '            Temperature  Voltage  Tx Power  Rx Power', 'Port        (Celsius)    (Volts)  (dBm)     (dBm)', '---------   -----------  -------  --------  --------'],
      xs.map(function (a) { var x = a[1]; return pad(shortIf(a[0].name), 12) + pad(f1(x.temp), 13) + pad(f2(x.volt), 9) + pad(f1(x.tx) + csMark(x.tx, x.thr.txHi, x.thr.txLo), 10) + f1(x.rx) + csMark(x.rx, x.thr.rxHi, x.thr.rxLo); }), [NOTE]);
    var out = CS_HEAD.slice();
    var blk = function (title, unit, key, hi, lo, fmt) {
      out.push('', '                                            High Alarm  High Warn  Low Warn   Low Alarm', '           ' + pad(title, 15) + '                  Threshold   Threshold  Threshold  Threshold', 'Port       ' + pad(unit, 30) + '   ' + '(' + unit.replace(/[()]/g, '') + ')' , '---------  -----------------  ----------  ---------  ---------  ---------');
      xs.forEach(function (a) { var x = a[1], v = x[key]; out.push(pad(shortIf(a[0].name), 11) + pad(fmt(v) + csMark(v, x.thr[hi], x.thr[lo]), 19) + pad(fmt(x.thr[hi]), 12) + pad(fmt(x.thr[hi] - (x.thr[hi] - x.thr[lo]) * 0.05), 11) + pad(fmt(x.thr[lo] + (x.thr[hi] - x.thr[lo]) * 0.05), 11) + fmt(x.thr[lo])); });
    };
    blk('Temperature', '(Celsius)', 'temp', 'tempHi', 'tempLo', f1); blk('Voltage', '(Volts)', 'volt', 'voltHi', 'voltLo', f2); blk('Current', '(milliamperes)', 'bias', 'biasHi', 'biasLo', f1);
    blk('Optical Tx Power', '(dBm)', 'tx', 'txHi', 'txLo', f1); blk('Optical Rx Power', '(dBm)', 'rx', 'rxHi', 'rxLo', f1);
    out.push(NOTE); return out;
  }
  function csEnv(dev, what) {
    if (what === 'power') return ['SW  PID                 Serial#     Status           Sys Pwr  PoE Pwr  Watts', '--  ------------------  ----------  ---------------  -------  -------  -----', '1A  PWR-C1-350WAC-P     DCB' + String(Math.floor(hash(dev.id) * 1e7)).padStart(7, '0') + '  OK               Good     Good     350', '1B  Not Present', NOTE];
    if (what === 'fan') return ['Switch   FAN     Speed   State   Airflow direction', '---------------------------------------------------', '  1       1     ' + (5000 + Math.round(hash(dev.id) * 3000)) + '     OK     Front to Back', '  1       2     ' + (5000 + Math.round(hash(dev.id + 'f') * 3000)) + '     OK     Front to Back', '  1       3     ' + (5000 + Math.round(hash(dev.id + 'g') * 3000)) + '     OK     Front to Back', 'FAN PS-1 is OK', 'FAN PS-2 is NOT PRESENT', NOTE];
    var c = 30 + Math.round(hash(dev.id + 't') * 10);
    return ['Switch 1: SYSTEM TEMPERATURE is OK', 'Inlet Temperature Value: ' + c + ' Degree Celsius', 'Temperature State: GREEN', 'Yellow Threshold : 46 Degree Celsius', 'Red Threshold    : 56 Degree Celsius', '', 'Hotspot Temperature Value: ' + (c + 12) + ' Degree Celsius', 'Temperature State: GREEN', 'Yellow Threshold : 105 Degree Celsius', 'Red Threshold    : 125 Degree Celsius', NOTE];
  }
  /* ---------------- 命令分发 ---------------- */
  function ok(l) { return { lines: l }; }
  var DISP = /^dis(?:p(?:l(?:a(?:y)?)?)?)?$/i;
  function hwErr(dev, kind) { var h3 = vendor(dev) === 'h3c'; return { lines: kind === 'noif' ? [h3 ? '% Wrong parameter found at \'^\' position.' : 'Error: Wrong parameter found at \'^\' position.'] : [h3 ? 'The transceiver is absent.' : 'Info: The transceiver does not exist on the interface or the interface does not support this function.'], failed: kind === 'noif' }; }
  function handle(dev, line) {
    var t = line.trim(), w = t.split(/\s+/), v = vendor(dev), m;
    if (v !== 'cisco') {
      if (!DISP.test(w[0] || '')) return null;
      var k = (w[1] || '').toLowerCase();
      if (/^tran/.test(k)) {
        var rest = w.slice(2), diag = false, verbose = false, ifn = null;
        if (v === 'h3c' && /^diag/i.test(rest[0] || '')) { diag = true; rest.shift(); }
        if (/^int/i.test(rest[0] || '')) { ifn = rest.slice(1).join(''); rest = []; var vb = /verbose$/i.exec(ifn); if (vb) { verbose = true; ifn = ifn.replace(/verbose$/i, ''); } }
        if (/^verb/i.test(rest[0] || '')) { verbose = true; rest.shift(); }
        if (rest.length) return null;
        if (ifn != null) {
          var p = findPort(dev, ifn); if (!p) return hwErr(dev, 'noif');
          if (!info(dev, p)) return hwErr(dev, 'absent');
          return ok((v === 'h3c' ? (diag ? h3Diag(dev, p) : h3Trans(dev, p)) : hwTrans(dev, p, verbose)).concat(v === 'huawei' && verbose ? [NOTE] : []));
        }
        if (v === 'h3c') return null; // H3C 要求带 interface（不带的写法交给原命令层报错）
        var all = (dev.ports || []).filter(function (p) { return info(dev, p); });
        if (!all.length) return ok(['Info: No transceiver is present.']);
        var out = []; all.forEach(function (p, i) { out = out.concat(hwTrans(dev, p, verbose)); if (i < all.length - 1) out.push(''); });
        return ok(verbose ? out.concat([NOTE]) : out);
      }
      if (/^pow/.test(k) && w.length === 2) return ok(v === 'h3c' ? h3Power(dev) : hwPower(dev));
      if (/^fan$/.test(k) && w.length === 2) return ok(v === 'h3c' ? h3Fan(dev) : hwFan(dev));
      if (v === 'huawei' && /^temp/.test(k) && /^all$/i.test(w[2] || '') && w.length === 3) return ok(hwTemp(dev));
      if (v === 'h3c' && /^env/.test(k) && w.length === 2) return ok(h3Env(dev));
      return null;
    }
    var mode = dev.cisco && dev.cisco.mode;
    if (/^do$/i.test(w[0]) && mode && mode !== 'priv' && mode !== 'user') { w = w.slice(1); t = w.join(' '); mode = 'priv'; }
    if (!/^sh(?:o(?:w)?)?$/i.test(w[0] || '') || (mode && mode !== 'priv' && mode !== 'user')) return null;
    if (/^int/i.test(w[1] || '')) {
      if (/^trans/i.test(w[2] || '')) { if (w.length > 4 || (w[3] && !/^det/i.test(w[3]))) return null; return ok(csTrans(dev, dev.ports || [], !!w[3])); }
      if (w[2] && /^trans/i.test(w[3] || '') && w.length <= 5) { var p2 = findPort(dev, w[2]); if (!p2) return null; if (!info(dev, p2)) return ok(['% Transceiver is not present on ' + shortIf(p2.name) + '.']); return ok(csTrans(dev, [p2], /^det/i.test(w[4] || ''))); }
      return null;
    }
    if (/^env/i.test(w[1] || '') && w.length === 3 && (m = /^(pow|fan|temp)/i.exec(w[2]))) return ok(csEnv(dev, m[1].toLowerCase() === 'pow' ? 'power' : m[1].toLowerCase() === 'fan' ? 'fan' : 'temp'));
    return null;
  }
  var inner = NE.execute;
  NE.execute = function (dev, rawLine) {
    if (dev && isNet(dev)) { var h = null; try { h = handle(dev, String(rawLine == null ? '' : rawLine)); } catch (e) { h = null; } if (h) return h; }
    return inner.apply(this, arguments);
  };
  root.NEX_PORT = { info: info, isOptical: isOptical, simNote: NOTE, findPort: findPort };
})(typeof window !== 'undefined' ? window : this);
