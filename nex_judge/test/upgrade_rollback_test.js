/* 第 7 批验收：NEX_UPG（R20 升级判定）+ NEX_ROLLBACK（R23 回滚归档校验）。Node 纯判定 + 基线构建页里取真实运行配置做回滚校验；正常 / 边界 / 异常 */
const U = require('../upgrade_judge.js'), B = require('../rollback_check.js');
const R = []; const ok = (n, c, x) => R.push([n, !!c, x || '']);

/* ================= R20 ================= */
const hw1 = U.parseImage('S5700-V200R010C00SPC600.cc'), hw2 = U.parseImage('flash:/S5700-V200R011C10SPC100.cc');
ok('正常：解析华为镜像名（平台 / V R C SPC），可比大小', hw1.ok && hw1.platform === 'S5700' && hw1.version === 'V200R010C00SPC600' && U.cmpKey(hw1.key, hw2.key) < 0);
const h3 = U.parseImage('S5130EI-CMW710-R3208P10.ipe'), cs = U.parseImage('c2960-lanbasek9-mz.150-2.SE11.bin');
ok('正常：解析 H3C（7.10 R3208P10）与思科（15.0(2)SE11）', h3.ok && h3.version === '7.10 R3208P10' && cs.ok && cs.version === '15.0(2)SE11' && cs.platform === 'c2960');
ok('异常：无法识别的文件名', !U.parseImage('firmware.zip').ok && !U.parseImage('S5700.cc').ok && U.parseImage('').error === 'E_NAME');

const dev = () => ({ model: 'S5700-28C-HI', flash: { total: 200e6, files: { 'S5700-V200R010C00SPC600.cc': 40e6, 'vrpcfg.zip': 2000, 'S5700-V200R011C10SPC100.cc': 42e6, 'p1.pat': 300, 'S5130EI-CMW710-R3208P10.ipe': 30e6 } }, boot: { current: 'S5700-V200R010C00SPC600.cc', next: 'S5700-V200R010C00SPC600.cc' } });
/* flash 操作 */
{
  const d = dev(), free = U.free(d.flash);
  ok('正常：可用空间 = 总量 − 已用', free === 200e6 - (40e6 + 2000 + 42e6 + 300 + 30e6));
  const big = U.fileOp(d.flash, d.boot, { op: 'copy', src: 'tftp:new.cc', dst: 'new.cc', size: free + 1 }), fit = U.fileOp(d.flash, d.boot, { op: 'copy', src: 'tftp:new.cc', dst: 'new.cc', size: free });
  ok('边界：下载大小 = 可用空间成功，多 1 字节 E_NO_SPACE', fit.ok && big.code === 'E_NO_SPACE');
  ok('异常：删除正在运行的系统文件 → E_IN_USE；删下次启动文件 → 告警 W_NEXT_BOOT', U.fileOp(d.flash, d.boot, { op: 'delete', src: 'S5700-V200R010C00SPC600.cc' }).code === 'E_IN_USE' && U.fileOp(d.flash, { current: 'x', next: 'vrpcfg.zip' }, { op: 'delete', src: 'vrpcfg.zip' }).warnings[0].code === 'W_NEXT_BOOT');
  ok('异常：改名目标已存在 / 源不存在 / 启动文件改名 / 文件名非法', U.fileOp(d.flash, d.boot, { op: 'rename', src: 'p1.pat', dst: 'vrpcfg.zip' }).code === 'E_EXISTS' && U.fileOp(d.flash, d.boot, { op: 'rename', src: 'nope', dst: 'a' }).code === 'E_NOT_FOUND' && U.fileOp(d.flash, d.boot, { op: 'rename', src: 'S5700-V200R010C00SPC600.cc', dst: 'a.cc' }).code === 'E_IN_USE' && U.fileOp(d.flash, d.boot, { op: 'copy', src: 'p1.pat', dst: 'a b' }).code === 'E_NAME');
  ok('正常：flash 内复制覆盖已有文件 → 告警 W_OVERWRITE；不改入参', (() => { const before = JSON.stringify(d.flash); const r = U.fileOp(d.flash, d.boot, { op: 'copy', src: 'p1.pat', dst: 'vrpcfg.zip' }); return r.ok && r.warnings[0].code === 'W_OVERWRITE' && JSON.stringify(d.flash) === before; })());
  ok('异常：未知操作', U.fileOp(d.flash, d.boot, { op: 'format' }).code === 'E_OP');
}
/* 下次启动 + 重启后版本 */
{
  const d = dev(), r = U.setNextBoot('huawei', d, 'flash:/S5700-V200R011C10SPC100.cc');
  ok('正常：华为指定 R011 为下次启动 → nextVersion，命令 startup system-software', r.ok && r.nextVersion === 'V200R011C10SPC100' && /^startup system-software/.test(r.cmd) && !r.warnings.length);
  d.boot = r.newBoot; const a = U.afterReboot(d);
  ok('正常：重启后版本变为 R011，current = next', a.ok && a.version === 'V200R011C10SPC100' && a.changed && a.newBoot.current === 'S5700-V200R011C10SPC100.cc');
  ok('边界：指定当前同一版本 → W_SAME；指定更老版本 → W_DOWNGRADE', U.setNextBoot('huawei', dev(), 'S5700-V200R010C00SPC600.cc').warnings[0].code === 'W_SAME' && (() => { const x = dev(); x.boot.current = 'S5700-V200R011C10SPC100.cc'; return U.setNextBoot('huawei', x, 'S5700-V200R010C00SPC600.cc').warnings[0].code === 'W_DOWNGRADE'; })());
  ok('异常：文件不在 flash / 扩展名不对（华为设 .ipe）/ 名字不认 / 平台不符', U.setNextBoot('huawei', dev(), 'x.cc').code === 'E_NOT_FOUND' && U.setNextBoot('huawei', dev(), 'S5130EI-CMW710-R3208P10.ipe').code === 'E_EXT' && U.setNextBoot('huawei', Object.assign(dev(), { flash: { total: 1e9, files: { 'weird.cc': 1 } } }), 'weird.cc').code === 'E_NAME' && U.setNextBoot('huawei', Object.assign(dev(), { model: 'AR6121', flash: { total: 1e9, files: { 'S5700-V200R011C10SPC100.cc': 1 } } }), 'S5700-V200R011C10SPC100.cc').code === 'E_PLATFORM');
  ok('正常：H3C 设备设 .ipe → boot-loader 命令', (() => { const x = { model: 'S5130S-28P-EI', flash: { total: 1e9, files: { 'S5130EI-CMW710-R3208P10.ipe': 1 } }, boot: {} }; const r2 = U.setNextBoot('h3c', x, 'S5130EI-CMW710-R3208P10.ipe'); return r2.ok && /^boot-loader file/.test(r2.cmd); })());
  ok('异常：下次启动文件被删 → 重启回退当前文件（E_NEXT_MISSING）；都没了 → E_NO_IMAGE', (() => { const x = dev(); x.boot.next = 'gone.cc'; const y = dev(); y.flash.files = {}; return U.afterReboot(x).code === 'E_NEXT_MISSING' && U.afterReboot(x).version === 'V200R010C00SPC600' && U.afterReboot(y).code === 'E_NO_IMAGE'; })());
  ok('格式：华为 display startup 有 Next startup system software 行，标 inferred', (() => { const L = U.startupLines('huawei', { boot: { current: 'a.cc', next: 'b.cc' } }); return L.basis === 'inferred' && L.lines.some((l) => /Next startup system software:\s+flash:\/b\.cc/.test(l)); })());
}
/* 补丁 */
{
  const fl = dev().flash; let s = 'none'; const seq = []; for (const a of ['load', 'active', 'run']) { const r = U.patchStep(s, a, 'p1.pat', fl); seq.push(r.ok); s = r.state; }
  ok('正常：补丁 load → active → run，状态 running；重启后保持', seq.every(Boolean) && s === 'running' && U.patchAfterReboot(s) === 'running');
  ok('正常：只 active 不 run，重启后回到 idle', U.patchAfterReboot('active') === 'idle');
  ok('异常：未加载就激活 → E_STATE；补丁不在 flash / 扩展名不对；未知操作', U.patchStep('none', 'active').code === 'E_STATE' && U.patchStep('none', 'load', 'x.pat', fl).code === 'E_NOT_FOUND' && U.patchStep('none', 'load', 'vrpcfg.zip', fl).code === 'E_EXT' && U.patchStep('idle', 'install').code === 'E_ACTION');
  ok('边界：重复 load（已 idle）→ E_STATE', U.patchStep('idle', 'load', 'p1.pat', fl).code === 'E_STATE');
}

/* ================= R23 ================= */
ok('正常：归档参数缺省（思科 max 10、H3C 5）与命名', B.checkArchive('cisco', {}).cfg.max === 10 && B.checkArchive('h3c', {}).cfg.max === 5);
ok('边界：思科 max 1 / 14 合法、15 越界；H3C 10 合法、11 越界', B.checkArchive('cisco', { max: 1 }).ok && B.checkArchive('cisco', { max: 14 }).ok && B.checkArchive('cisco', { max: 15 }).errors[0].code === 'E_MAX' && B.checkArchive('h3c', { max: 10 }).ok && B.checkArchive('h3c', { max: 11 }).errors[0].code === 'E_MAX');
ok('异常：路径不在 flash / 前缀非法 / max 非整数', B.checkArchive('h3c', { path: 'usb:/x' }).errors[0].code === 'E_PATH' && B.checkArchive('h3c', { prefix: 'a b' }).errors[0].code === 'E_PREFIX' && B.checkArchive('cisco', { max: 2.5 }).errors[0].code === 'E_MAX');
{
  const cfg = B.checkArchive('cisco', { max: 3 }).cfg; let st = { seq: 0, items: [] }; const files = [], rem = [];
  for (let i = 1; i <= 5; i++) { const r = B.archive(st, cfg, 'hostname R' + i, i * 10); st = r.state; files.push(r.file); rem.push(...r.removed); }
  ok('正常：思科归档 5 次、max 3 → 保留 -3 -4 -5，删掉 -1 -2，序号不复用', st.items.map((x) => x.n).join() === '3,4,5' && rem.join() === 'flash:archive/archive-1,flash:archive/archive-2' && files[4] === 'flash:archive/archive-5');
  ok('格式：show archive 最新一份标 Most Recent（inferred）', B.listLines('cisco', st).lines.slice(-1)[0].includes('archive-5 <- Most Recent'));
  ok('异常：回滚到已被轮转删除的归档 → E_NOT_FOUND；正常可回滚的给出 configure replace 命令', B.checkReplace('cisco', st, 'archive-1').code === 'E_NOT_FOUND' && /^configure replace flash:archive\/archive-4$/.test(B.checkReplace('cisco', st, 'archive-4').cmd));
  const h = B.archive({ seq: 0, items: [] }, B.checkArchive('h3c', {}).cfg, '', 0);
  ok('边界：H3C 命名 cfg_1.cfg；空归档拒绝回滚 E_EMPTY', h.file === 'flash:/archive/cfg_1.cfg' && B.checkReplace('h3c', h.state, 'cfg_1.cfg').code === 'E_EMPTY');
}
{
  const a = '#\nsysname R1\n#\nvlan batch 10 20\n#\ninterface GigabitEthernet0/0/1\n port link-type access\n port default vlan 10\n#\nreturn';
  const b = '#\nsysname R1\n#\nvlan batch 10 20\n#\ninterface GigabitEthernet0/0/1\n port link-type access\n port default vlan 20\n#\ninterface GigabitEthernet0/0/2\n shutdown\n#\nreturn';
  const d = B.diff(b, a);
  ok('正常：差异按视图分段 —— GE0/0/1 改了 VLAN、GE0/0/2 整段要删', d.sections.changed.join() === 'interface GigabitEthernet0/0/1' && d.sections.removed.join() === 'interface GigabitEthernet0/0/2' && d.remove.includes('interface GigabitEthernet0/0/1 >> port default vlan 20') && d.add.includes('interface GigabitEthernet0/0/1 >> port default vlan 10'));
  ok('边界：相同配置 diff.same；注释 / 空行 / return / 时间戳行不计', B.diff(a, a).same && B.diff(a, '!Last configuration change at 10:00\n' + a.replace(/#/g, '\n#\n') + '\n\n').same);
  ok('正常：verify —— 段顺序、段内行顺序不同也算一致；多一行 / 少一行列出', B.verify('#\nvlan batch 10 20\n#\nsysname R1\n#\ninterface GigabitEthernet0/0/1\n port default vlan 10\n port link-type access\n', a).ok && (() => { const v = B.verify(b, a); return !v.ok && v.mismatches.some((m) => m.extra === 'interface GigabitEthernet0/0/2') && v.mismatches.some((m) => m.missing === 'interface GigabitEthernet0/0/1 >> port default vlan 10'); })());
  ok('边界：思科 ! 分段与 version / end 行', B.verify('!\nversion 15.0\nhostname R1\n!\ninterface Gi0/1\n no shutdown\n!\nend', 'hostname R1\ninterface Gi0/1\n no shutdown').ok);
}

/* ---------- 引擎真实配置：归档 → 改配置 → 差异 → 手工撤回 → 校验一致 ---------- */
const { JSDOM, VirtualConsole } = require(__dirname + '/../../test/node_modules/jsdom'); const fs = require('fs');
const vc = new VirtualConsole(), errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
const dom = new JSDOM(fs.readFileSync(__dirname + '/../../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/' });
setTimeout(() => {
  const w = dom.window, NE = w.NE, X = (d, c) => (NE.execute(d, c).lines || []).join('\n'), cur = (d) => X(d, 'display current-configuration');
  NE.UI.clearAll(); const sw = NE.Net.addDevice('S5700', 0, 0);
  ['system-view', 'vlan batch 10', 'interface ' + sw.ports[0].name, 'port link-type access', 'port default vlan 10', 'return'].forEach((c) => X(sw, c));
  const cfg = B.checkArchive('huawei', {}).cfg, ar = B.archive({ seq: 0, items: [] }, cfg, cur(sw), 0);
  ['system-view', 'sysname CORE', 'vlan batch 30', 'interface ' + sw.ports[1].name, 'shutdown', 'return'].forEach((c) => X(sw, c));
  const d = B.diff(cur(sw), ar.state.items[0].text);
  ok('引擎：改了 sysname、加 VLAN 30、shutdown 一个口 → diff 识别出这些改动', d.remove.some((l) => /sysname CORE/.test(l)) && d.remove.some((l) => /shutdown/.test(l)) && !d.same, JSON.stringify(d).slice(0, 300));
  ['system-view', 'sysname ' + (ar.state.items[0].text.match(/sysname (\S+)/) || [])[1], 'undo vlan batch 30', 'interface ' + sw.ports[1].name, 'undo shutdown', 'return'].forEach((c) => X(sw, c));
  const v = B.verify(cur(sw), B.checkReplace('huawei', ar.state, ar.file).target);
  ok('引擎：按差异撤回后，运行配置与归档一致（verify 通过）', v.ok, JSON.stringify(v.mismatches));
  ok('引擎：只读 —— 校验不改设备', (() => { const t = cur(sw); B.diff(t, 'x'); B.verify(t, t); return t === cur(sw); })());
  const real = errs.filter((x) => !/matchMedia/.test(x)); ok('页面无新增脚本错误', real.length === 0, real.join('|'));
  let n = 0; R.forEach(([k, c, x]) => { console.log((c ? '✔ ' : '✘ ') + k + (c || !x ? '' : '  ← ' + x)); if (c) n++; });
  console.log(`第 7 批 R20 升级判定 + R23 回滚归档校验：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
}, 1500);
