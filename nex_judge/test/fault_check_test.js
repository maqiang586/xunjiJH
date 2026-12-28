/* NEX_FCHK 验收（第 1 批 故障注入收窄）：正常 / 边界 / 异常；在基线构建页（dist）里跑，注入一律走引擎自带 NE.Net.setCableFault */
const load = require('./load');
load(['fault_check.js'], (w, errs) => {
  const NE = w.NE, F = w.NEX_FCHK, R = [];
  const ok = (name, cond, extra) => R.push([name, !!cond, extra || '']);
  const X = (d, c) => (NE.execute(d, c).lines || []).join('\n');
  const XS = (d, l) => l.forEach((c) => X(d, c));
  const apply = (acts) => { acts.forEach((a) => NE.Net.setCableFault(a.cableId, a.fault)); try { NE.recomputeOspf(); NE.recomputeRip(); NE.recomputeStp(); } catch (e) {} };
  const settle = () => { if (w.NEX_CLOCK) w.NEX_CLOCK.advance(60); };
  const ping = (d, a) => { const o = X(d, 'ping ' + a); return /bytes from|Reply from|!!!!/.test(o); };

  /* ---------- 拓扑：三角 OSPF（R1-R2 主、R1-R3-R2 备）+ R2 挂一台尾端 R4（单线，可被切断） ---------- */
  NE.UI.clearAll();
  const r1 = NE.Net.addDevice('AR6121', 0, 0), r2 = NE.Net.addDevice('AR6121', 400, 0), r3 = NE.Net.addDevice('AR6121', 200, 300), r4 = NE.Net.addDevice('AR6121', 600, 0);
  const c12 = NE.Net.addCable(r1, r1.ports[0], r2, r2.ports[0]).cable, c13 = NE.Net.addCable(r1, r1.ports[1], r3, r3.ports[0]).cable;
  const c32 = NE.Net.addCable(r3, r3.ports[1], r2, r2.ports[1]).cable;
  const fib2 = r2.ports.find((p) => p.kind === 'SFP'), fib4 = r4.ports.find((p) => p.kind === 'SFP');
  const c24 = NE.Net.addCable(r2, fib2, r4, fib4).cable;
  const ip = (d, p, a) => ['interface ' + p.name, 'ip address ' + a + ' 24', 'quit'];
  XS(r1, ['system-view'].concat(ip(r1, r1.ports[0], '10.0.12.1'), ip(r1, r1.ports[1], '10.0.13.1'), ['interface LoopBack0', 'ip address 1.1.1.1 32', 'quit', 'ospf 1 router-id 1.1.1.1', 'area 0', 'network 10.0.12.0 0.0.0.255', 'network 10.0.13.0 0.0.0.255', 'network 1.1.1.1 0.0.0.0', 'return']));
  XS(r2, ['system-view'].concat(ip(r2, r2.ports[0], '10.0.12.2'), ip(r2, r2.ports[1], '10.0.23.2'), ip(r2, fib2, '10.0.24.2'), ['interface LoopBack0', 'ip address 2.2.2.2 32', 'quit', 'ospf 1 router-id 2.2.2.2', 'area 0', 'network 10.0.12.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255', 'network 10.0.24.0 0.0.0.255', 'network 2.2.2.2 0.0.0.0', 'return']));
  XS(r3, ['system-view'].concat(ip(r3, r3.ports[0], '10.0.13.3'), ip(r3, r3.ports[1], '10.0.23.3'), ['ospf 1 router-id 3.3.3.3', 'area 0', 'network 10.0.13.0 0.0.0.255', 'network 10.0.23.0 0.0.0.255', 'return']));
  XS(r4, ['system-view'].concat(ip(r4, fib4, '10.0.24.4'), ['interface LoopBack0', 'ip address 4.4.4.4 32', 'quit', 'ospf 1 router-id 4.4.4.4', 'area 0', 'network 10.0.24.0 0.0.0.255', 'network 4.4.4.4 0.0.0.0', 'return']));
  settle();
  const probes = {
    reach: () => ({ 'R1>2.2.2.2': ping(r1, '2.2.2.2'), 'R1>4.4.4.4': ping(r1, '4.4.4.4'), 'R3>10.0.12.2': ping(r3, '10.0.12.2') }),
    ospfFull: () => [r1, r2, r3, r4].map((d) => (X(d, 'display ospf peer brief').match(/^\s*\d+\.\d+\.\d+\.\d+\s+\S+\s+\d+\.\d+\.\d+\.\d+\s+Full\s*$/gm) || []).length),
    nh: () => ((X(r1, 'display ip routing-table').split('\n').find((l) => l.trim().indexOf('2.2.2.2/32') === 0) || '').match(/10\.0\.\d+\.\d+/) || [''])[0]
  };
  const base = F.snapshot(NE, probes);
  ok('正常：基线快照无故障、四台 OSPF 邻居 Full 数 [2,3,2,1]（只数邻居表行，日志行不计）', !Object.keys(base.faults).length && JSON.stringify(base.probes.ospfFull) === '[2,3,2,1]', JSON.stringify(base.probes.ospfFull));

  /* ---------- 场景生成 ---------- */
  const T = F.topoOf(NE);
  ok('正常：topoOf 识别 4 台设备、4 条线、光纤线 1 条', T.devices.length === 4 && T.cables.length === 4 && T.cables.filter((c) => c.fiber).length === 1);
  const S1 = F.scenarios(NE, { seed: 7 }), S2 = F.scenarios(NE, { seed: 7 }), S3 = F.scenarios(NE, { seed: 8 });
  ok('正常：场景确定性（同种子两次完全一致）', JSON.stringify(S1) === JSON.stringify(S2));
  ok('正常：场景组成 cut×4 + optic×1 + crc×4 + 掉电×4 + 双断×3', ['cut', 'optic-down', 'crc', 'power-off', 'double-cut'].map((k) => S1.filter((s) => s.kind === k).length).join(',') === '4,1,4,4,3', S1.map((s) => s.kind).join(','));
  ok('边界：换种子双断抽样不同，单故障场景不变', JSON.stringify(S1.filter((s) => s.kind === 'double-cut').map((s) => s.id)) !== JSON.stringify(S3.filter((s) => s.kind === 'double-cut').map((s) => s.id)) && JSON.stringify(S1.filter((s) => s.kind === 'cut')) === JSON.stringify(S3.filter((s) => s.kind === 'cut')));
  const sc12 = S1.find((s) => s.id === 'cut:' + c12.id), sc24 = S1.find((s) => s.id === 'cut:' + c24.id);
  ok('正常：断 R1-R2 有备份路径不分区；断 R2-R4 分区（R4 与其余 3 台失联）', !sc12.expect.partitioned && sc24.expect.partitioned && sc24.expect.lostPairs.length === 3);
  ok('正常：CRC 场景预期不断链', S1.filter((s) => s.kind === 'crc').every((s) => !s.expect.broken.length && !s.expect.partitioned));
  ok('边界：max=2 只出 2 个场景；kinds 只要 optic 只出光纤线', F.scenarios(NE, { max: 2 }).length === 2 && F.scenarios(NE, { kinds: ['optic-down'] }).every((s) => s.actions[0].cableId === c24.id));

  /* ---------- 注入→观察→清除→恢复（引擎实测） ---------- */
  apply(sc12.actions); settle();
  const mid = F.snapshot(NE, probes);
  ok('正常：断 R1-R2 后 R1 仍可经 R3 到 2.2.2.2，下一跳改为 10.0.13.3', mid.probes.reach['R1>2.2.2.2'] && mid.probes.nh === '10.0.13.3', mid.probes.nh);
  const dc = F.diagCompare(F.predict(NE), { [r1.id + '>' + r2.id]: mid.probes.reach['R1>2.2.2.2'] });
  ok('正常：诊断对照 断主链路时物理推算与实测一致', dc.ok && dc.rows[0].verdict === '一致');
  apply(sc12.clear); settle();
  const rec1 = F.recovery(base, F.snapshot(NE, probes));
  ok('正常：清除后恢复判定通过（无残留、邻居与路由回到注入前）', rec1.recovered, JSON.stringify(rec1.diffs));

  apply(sc24.actions); settle();
  const mid2 = F.snapshot(NE, probes);
  ok('正常：断 R2-R4（光纤）后 R1 到 4.4.4.4 不通，与预期分区一致', !mid2.probes.reach['R1>4.4.4.4'] && F.diagCompare(F.predict(NE), { [r1.id + '>' + r4.id]: false }).ok);
  const recBad = F.recovery(base, mid2);
  ok('异常：未清除就判恢复 → 不通过，列出残留故障与差异', !recBad.recovered && recBad.residualFaults[0] === c24.id && recBad.diffs.some((d) => d.key === 'reach.R1>4.4.4.4'));
  apply(sc24.clear); settle();
  ok('正常：清除光纤故障后恢复判定通过', F.recovery(base, F.snapshot(NE, probes)).recovered);

  const pw = S1.find((s) => s.id === 'pwr:' + r3.id);
  apply(pw.actions); settle();
  const m3 = F.snapshot(NE, probes);
  ok('正常：R3 掉电（两条线 peer-power-off）→ R3 到 10.0.12.2 不通，R1 到 2.2.2.2 仍通', !m3.probes.reach['R3>10.0.12.2'] && m3.probes.reach['R1>2.2.2.2'] && Object.keys(m3.faults).length === 2);
  const vClr = F.validate(NE, { op: 'clear', target: 'device', id: r3.id });
  apply(vClr.actions); settle();
  ok('正常：按设备清除掉电（2 条动作）后恢复', vClr.actions.length === 2 && F.recovery(base, F.snapshot(NE, probes)).recovered);

  const dbl = S1.find((s) => s.kind === 'double-cut'); apply(dbl.actions); settle();
  const vAll = F.validate(NE, { op: 'clear' }); apply(vAll.actions); settle();
  ok('正常：双断后「全部清除」一次清干净并恢复', vAll.actions.length === 2 && F.recovery(base, F.snapshot(NE, probes)).recovered);
  ok('正常：清除后引擎侧无残留字段（cable.fault / cable.down 都不在）', NE.Net.cables.every((c) => !('fault' in c) && !('down' in c)));

  /* ---------- 参数校验 ---------- */
  const v = (r) => F.validate(NE, r);
  ok('正常：合法注入给出 1 条动作', v({ op: 'inject', target: 'cable', id: c13.id, fault: 'cut' }).actions.length === 1);
  ok('正常：fault=true 视为 down', v({ op: 'inject', id: c13.id, fault: true }).actions[0].fault === 'down');
  ok('异常：对不存在的连线注入 → E_NOT_FOUND', v({ op: 'inject', id: 'nope', fault: 'cut' }).errors[0].code === 'E_NOT_FOUND');
  ok('异常：对不存在的设备掉电 → E_NOT_FOUND', v({ op: 'inject', target: 'device', id: 'nope', fault: 'power-off' }).errors[0].code === 'E_NOT_FOUND');
  ok('异常：未知故障类型 → E_TYPE', v({ op: 'inject', id: c13.id, fault: 'melt' }).errors[0].code === 'E_TYPE');
  ok('异常：电口注入光模块无光 → E_FIBER_ONLY；光纤线可以', v({ op: 'inject', id: c13.id, fault: 'optic-down' }).errors[0].code === 'E_FIBER_ONLY' && v({ op: 'inject', id: c24.id, fault: 'optic-down' }).ok);
  ok('边界：crc rate=0 与 100 合法，100.1 / -1 / 字符串 → E_PARAM', v({ op: 'inject', id: c13.id, fault: 'crc', params: { rate: 0 } }).ok && v({ op: 'inject', id: c13.id, fault: 'crc', params: { rate: 100 } }).ok && ['100.1', -1, 'x'].every((r) => v({ op: 'inject', id: c13.id, fault: 'crc', params: { rate: r === '100.1' ? 100.1 : r } }).errors[0].code === 'E_PARAM'));
  ok('异常：给 cut 传参数 → E_PARAM', v({ op: 'inject', id: c13.id, fault: 'cut', params: { rate: 5 } }).errors[0].code === 'E_PARAM');
  ok('异常：操作名错误 → E_OP；对全部注入 → E_TARGET', v({ op: 'break', id: c13.id }).errors[0].code === 'E_OP' && v({ op: 'inject', target: 'all', fault: 'cut' }).errors[0].code === 'E_TARGET');
  ok('异常：注入时 fault 给 none → E_TYPE（恢复要用 clear）', v({ op: 'inject', id: c13.id, fault: 'none' }).errors[0].code === 'E_TYPE');
  ok('异常：设备级只认 power-off', v({ op: 'inject', target: 'device', id: r1.id, fault: 'cut' }).errors[0].code === 'E_TYPE');
  const r5 = NE.Net.addDevice('AR6121', 800, 300);
  ok('异常：对没有连线的设备掉电 → E_NO_LINK', v({ op: 'inject', target: 'device', id: r5.id, fault: 'power-off' }).errors[0].code === 'E_NO_LINK');
  NE.Net.removeDevice(r5.id);
  ok('异常：清除无故障的连线 → 0 动作 + W_NOOP_CLEAR；全部清除亦然', v({ op: 'clear', id: c13.id }).warnings[0].code === 'W_NOOP_CLEAR' && v({ op: 'clear' }).warnings[0].code === 'W_NOOP_CLEAR' && !v({ op: 'clear' }).actions.length);
  NE.Net.setCableFault(c13.id, 'cut');
  ok('异常：重复注入同一故障 → 0 动作 + W_DUP', v({ op: 'inject', id: c13.id, fault: 'cut' }).warnings[0].code === 'W_DUP' && !v({ op: 'inject', id: c13.id, fault: 'cut' }).actions.length);
  ok('边界：换一种故障 → 1 动作 + W_REPLACE', v({ op: 'inject', id: c13.id, fault: 'crc' }).warnings[0].code === 'W_REPLACE');
  NE.Net.setCableFault(c13.id, null);
  ok('边界：validate 是纯判定，不改引擎（校验前后 cables 完全一致）', (() => { const a = JSON.stringify(NE.Net.cables); v({ op: 'inject', id: c12.id, fault: 'cut' }); v({ op: 'clear' }); F.scenarios(NE); return a === JSON.stringify(NE.Net.cables); })());
  ok('边界：空拓扑：scenarios 为空、predict 无分量、validate clear → W_NOOP_CLEAR', F.scenarios({ devices: [], cables: [] }).length === 0 && F.predict({ devices: [], cables: [] }).components.length === 0 && F.validate({ devices: [], cables: [] }, { op: 'clear' }).warnings[0].code === 'W_NOOP_CLEAR');
  ok('异常：probe 抛错时快照记录 error，不中断', F.snapshot(NE, { bad: () => { throw new Error('x'); } }).probes.bad.error === 'x');

  /* ---------- 诊断对照：语义（本模块 / 引擎 / NEX_DIAG） ---------- */
  const sem = F.semanticsCheck({ engine: (c) => NE.Net.cableFault(c), nex_diag: (c) => w.NEX_DIAG.common.cableFault(c) });
  ok('正常：故障类型识别三方一致（17 个取值）', sem.ok && sem.rows.length === 17, JSON.stringify(sem.rows.filter((r) => !r.ok)));
  ok('正常：断链语义与引擎 cableBroken 一致（crc 不断链）', ['cut', 'down', 'crc', 'optic-down', 'flapping', 'peer-power-off', 'none', true].every((f) => F.broken({ fault: f }) === NE.Net.cableBroken({ fault: f })));
  // crc：引擎不断链（ping 通），排错模式按 LINK_FAULT 判不可达 → 对照必须能指出这一处不一致
  apply([{ cableId: c12.id, fault: 'crc' }]); settle();
  const engOk = ping(r1, '10.0.12.2');
  const dg = w.NEX_DIAG.troubleshoot.diagnose({ devices: NE.Net.devices, cables: NE.Net.cables }, { src: r1.id, dst: '10.0.12.2' }, { aclDefault: 'deny' });
  const cmp = F.diagCompare(F.predict(NE), { [r1.id + '>' + r2.id]: engOk }, { [r1.id + '>' + r2.id]: { reachable: dg.reachable, code: (dg.findings[0] || {}).code } });
  ok('诊断对照：crc 时引擎 ping 通、排错模式判不可达 → 标出「诊断不一致」', engOk && dg.reachable === false && !cmp.ok && cmp.mismatches[0].verdict === '诊断不一致', (cmp.mismatches[0] || {}).reason);
  apply([{ cableId: c12.id, fault: null }]); settle();
  const dg2 = w.NEX_DIAG.troubleshoot.diagnose({ devices: NE.Net.devices, cables: NE.Net.cables }, { src: r1.id, dst: '10.0.12.2' }, { aclDefault: 'deny' });
  ok('诊断对照：清除后引擎与排错模式都判可达', F.diagCompare(F.predict(NE), { [r1.id + '>' + r2.id]: ping(r1, '10.0.12.2') }, { [r1.id + '>' + r2.id]: { reachable: dg2.reachable } }).ok);
  ok('诊断对照：物理断却实测通 → 「不一致」（故障未生效）', F.diagCompare(F.predict(NE, [{ cableId: c24.id, fault: 'cut' }]), { [r2.id + '>' + r4.id]: true }).rows[0].verdict === '不一致');
  ok('诊断对照：物理通但实测不通 → 「非故障所致」', F.diagCompare(F.predict(NE), { [r1.id + '>' + r2.id]: false }).rows[0].verdict === '非故障所致');
  ok('收尾：全程注入全部清除，恢复判定通过', F.recovery(base, F.snapshot(NE, probes)).recovered);

  const real = errs.filter((e) => !/matchMedia/.test(e));
  ok('页面无新增脚本错误', real.length === 0, real.join(' | '));
  let n = 0; R.forEach(([k, c, x]) => { console.log((c ? '✔ ' : '✘ ') + k + (c || !x ? '' : '  ← ' + x)); if (c) n++; });
  console.log(`NEX_FCHK 故障注入判定：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
});
