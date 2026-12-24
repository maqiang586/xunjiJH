/* 第七批 · 配置体检补规则：配置未保存（在第一批 CONFIG_UNSAVED 基础上补充）、版本过旧、电源/风扇告警 */
const { suite } = require('./harness');
const f = require('./fixtures');
const K = require('../diag/cfgcheck');
const s = suite('cfgcheck7 保存/版本/电源风扇');
const { assert } = s;
const of = (r, code) => r.issues.filter((i) => i.code === code);
const NOW = '2026-12-24T14:00:00+08:00';
const FIELDS = ['code', 'category', 'severity', 'deviceId', 'hostname', 'target', 'message', 'fix'];
const chk = (t, o) => K.check(t, Object.assign({ now: NOW }, o || {}));
const set = (t, id, k, v) => { f.dev(t, id)[k] = v; return t; };

s.normal('加固拓扑：第七批规则 0 问题', () => { assert.strictEqual(chk(f.hardened()).issues.length, 0); });
s.normal('改动 30 小时没保存 → CONFIG_UNSAVED_LONG(warn)；超过 7 天 → error', () => {
  const x = of(chk(set(f.hardened(), 'r1', 'unsavedSince', '2026-12-23T08:00:00+08:00')), 'CONFIG_UNSAVED_LONG')[0];
  assert.strictEqual(x.severity, 'warn'); assert.strictEqual(x.hours, 30); assert.strictEqual(x.category, '配置未保存');
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'unsavedSince', '2026-12-10T00:00:00+08:00')), 'CONFIG_UNSAVED_LONG')[0].severity, 'error');
});
s.normal('lastChangeAt 晚于 savedAt 也按未保存时长算', () => {
  const t = f.hardened(); Object.assign(f.dev(t, 'sw1'), { savedAt: '2026-12-20T10:00:00+08:00', lastChangeAt: '2026-12-22T10:00:00+08:00' });
  assert.strictEqual(of(chk(t), 'CONFIG_UNSAVED_LONG')[0].hours, 52);
});
s.normal('下次启动文件与当前不同 → CONFIG_STARTUP_MISMATCH(warn)', () => {
  const x = of(chk(set(f.hardened(), 'r1', 'startup', { current: 'vrpcfg.zip', next: 'old.cfg' })), 'CONFIG_STARTUP_MISMATCH')[0];
  assert.strictEqual(x.severity, 'warn'); assert.match(x.fix, /startup saved-configuration/);
});
s.normal('备份超过 30 天 / 没有备份 → CONFIG_NO_BACKUP(info)', () => {
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'backup', { lastAt: '2026-10-01' })), 'CONFIG_NO_BACKUP')[0].days, 84);
  assert.ok(of(chk(f.hardened(), { backup: 'required' }), 'CONFIG_NO_BACKUP').length >= 3);
});
s.normal('VRP 低于基线 → VERSION_OLD(warn)；EOL → VERSION_EOL(error)', () => {
  const x = of(chk(set(f.hardened(), 'r1', 'version', 'V200R010C00SPC600')), 'VERSION_OLD')[0];
  assert.strictEqual(x.severity, 'warn'); assert.strictEqual(x.baseline, 'V200R019C10'); assert.strictEqual(x.category, '软件版本');
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', { software: 'V200R019C10SPC800', eol: true })), 'VERSION_EOL')[0].severity, 'error');
});
s.normal('思科 / H3C 版本也能比；发布超过 5 年算过旧', () => {
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', '12.2(55)SE12')), 'VERSION_OLD').length, 1);
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', 'Comware 7.1.045 Release 2418')), 'VERSION_OLD').length, 1);
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', { software: 'V200R021C00', releaseDate: '2020-06-01' })), 'VERSION_OLD').length, 1);
});
s.normal('同型号版本不一致 → VERSION_INCONSISTENT(info)；VRP 没补丁(patch:null) → PATCH_MISSING(info)', () => {
  const t = f.stpTopo(); f.dev(t, 's1').model = f.dev(t, 's2').model = 'S5735'; f.dev(t, 's1').version = 'V200R021C00'; f.dev(t, 's2').version = 'V200R022C00';
  assert.strictEqual(of(chk(t), 'VERSION_INCONSISTENT').length, 2);
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', { software: 'V200R021C00', patch: null })), 'PATCH_MISSING').length, 1);
});
s.normal('一个电源故障、另一个正常 → POWER_FAULT(warn)；全故障 → error', () => {
  const x = of(chk(set(f.hardened(), 'r1', 'hardware', { power: [{ slot: 1, state: 'normal' }, { slot: 2, state: 'abnormal' }] })), 'POWER_FAULT')[0];
  assert.strictEqual(x.severity, 'warn'); assert.strictEqual(x.slot, 2); assert.strictEqual(x.category, '电源/风扇');
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { power: [{ slot: 1, state: 'fault' }] })), 'POWER_FAULT')[0].severity, 'error');
});
s.normal('两个电源槽只插一个 → POWER_NO_REDUNDANCY(warn)', () => {
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { power: [{ slot: 1, state: 'normal' }, { slot: 2, state: 'absent' }] })), 'POWER_NO_REDUNDANCY').length, 1);
});
s.normal('部分风扇故障 warn、全部 error；温度超门限 → TEMP_HIGH', () => {
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { fans: [{ id: 1, state: 'normal' }, { id: 2, state: 'abnormal' }] })), 'FAN_FAULT')[0].severity, 'warn');
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { fans: [{ id: 1, state: 'fault' }, { id: 2, state: 'absent' }] })), 'FAN_FAULT')[0].severity, 'error');
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { temperature: { current: 68 } })), 'TEMP_HIGH')[0].severity, 'warn');
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { temperature: { current: 80 } })), 'TEMP_HIGH')[0].severity, 'error');
});
s.normal('报告格式沿用：字段齐全、byCategory、评分', () => {
  const t = set(set(f.hardened(), 'r1', 'version', 'V200R010C00'), 'sw1', 'hardware', { fans: [{ id: 1, state: 'fault' }] });
  const r = chk(t); r.issues.forEach((i) => FIELDS.forEach((k) => assert.ok(k in i, k)));
  assert.ok(r.byCategory['软件版本'] >= 1 && r.byCategory['电源/风扇'] >= 1);
  assert.strictEqual(r.score, Math.max(0, 100 - r.issues.reduce((a, i) => a + { error: 15, warn: 5, info: 1 }[i.severity], 0)));
});

s.edge('第一批 CONFIG_UNSAVED 行为不变（没保存过照样报，不重复报 LONG）', () => {
  const r = chk(set(f.hardened(), 'r1', 'savedConfig', null)); assert.strictEqual(of(r, 'CONFIG_UNSAVED').length, 1); assert.strictEqual(of(r, 'CONFIG_UNSAVED_LONG').length, 0);
});
s.edge('未保存 23 小时不报；unsavedHours 可调', () => {
  const t = set(f.hardened(), 'r1', 'unsavedSince', '2026-12-23T15:00:00+08:00');
  assert.strictEqual(of(chk(t), 'CONFIG_UNSAVED_LONG').length, 0); assert.strictEqual(of(chk(t, { unsavedHours: 4 }), 'CONFIG_UNSAVED_LONG').length, 1);
});
s.edge('版本刚好等于基线不报；自定义基线 versionBaseline', () => {
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', 'V200R019C10')), 'VERSION_OLD').length, 0);
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', 'V200R019C10'), { versionBaseline: { vrp: 'V200R021C00' } }), 'VERSION_OLD').length, 1);
});
s.edge('无法识别的版本串不报过旧；eos 日期已过算 EOL', () => {
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', 'custom-build')), 'VERSION_OLD').length, 0);
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'version', { software: 'V200R021C00', eos: '2025-12-31' })), 'VERSION_EOL').length, 1);
});
s.edge('温度自定义门限；单电源机型（powerSlots:1）不报冗余', () => {
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { temperature: { current: 68, warn: 70, alarm: 85 } })), 'TEMP_HIGH').length, 0);
  assert.strictEqual(of(chk(set(f.hardened(), 'r1', 'hardware', { powerSlots: 1, power: [{ slot: 1, state: 'normal' }] })), 'POWER_NO_REDUNDANCY').length, 0);
});
s.edge('rules7:false 关闭第七批规则', () => {
  const t = set(set(f.hardened(), 'r1', 'version', 'V200R010C00'), 'r1', 'hardware', { fans: [{ id: 1, state: 'fault' }] });
  assert.strictEqual(chk(t, { rules7: false }).issues.length, 0);
});

s.error('version / hardware / 时间字段垃圾值：不崩溃', () => {
  const t = f.hardened(); Object.assign(f.dev(t, 'r1'), { version: 12, hardware: { power: 'x', fans: [null, 3], temperature: { current: 'hot' } }, unsavedSince: 'yesterday', startup: 'q', backup: [] });
  assert.strictEqual(chk(t).ok, true);
});
s.error('hardware 为数组 / null：忽略', () => {
  const t = set(set(f.hardened(), 'r1', 'hardware', [1]), 'sw1', 'hardware', null); assert.strictEqual(chk(t).ok, true);
});
s.error('随机打乱 200 次不抛异常', () => {
  let seed = 181; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const st = ['normal', 'abnormal', 'absent', 'fault', ''];
  for (let k = 0; k < 200; k++) {
    const t = rnd() < 0.5 ? f.hardened() : f.office();
    t.devices.forEach((d) => {
      if (rnd() < 0.3) d.version = ['V200R010C00', 'V200R021C00SPC100', '15.2(7)E3', 'Comware 7.1.070', { software: 'V200R019C10', eol: rnd() < 0.5 }][Math.floor(rnd() * 5)];
      if (rnd() < 0.3) d.hardware = { power: [{ slot: 1, state: st[Math.floor(rnd() * 5)] }, { slot: 2, state: st[Math.floor(rnd() * 5)] }], fans: [{ id: 1, state: st[Math.floor(rnd() * 5)] }], temperature: { current: Math.floor(rnd() * 100) } };
      if (rnd() < 0.2) d.unsavedSince = new Date(Date.parse(NOW) - rnd() * 864e6).toISOString();
      if (rnd() < 0.1) d.model = 'M' + Math.floor(rnd() * 2);
    });
    const r = chk(t, rnd() < 0.3 ? { backup: 'required' } : {}); assert.strictEqual(r.ok, true); assert.ok(r.score >= 0 && r.score <= 100);
  }
});
if (require.main === module) process.exitCode = s.run().fail ? 1 : 0;
module.exports = s;
