/* NEX_QOS 验收（第 4 批 R22 QoS 分类 / CAR / 计数）：纯 Node；正常 / 边界 / 异常 */
const Q = require('../qos_calc.js');
const R = []; const ok = (n, c, x) => R.push([n, !!c, x || '']);
const near = (a, b, tol) => Math.abs(a - b) <= tol;

/* ---------- CAR 参数 ---------- */
const c1 = Q.checkCar('huawei', { cir: 1000 });
ok('正常：华为 cir 1000 kbit/s → 1 000 000 bit/s，未配 cbs 按 125×cir=125000 B（inferred）', c1.ok && c1.cirBps === 1e6 && c1.cbs === 125000 && c1.mode === 'srTCM' && c1.defaulted.cbs);
ok('正常：思科 police cir 8000000 bit/s 缺省 bc = cir/32 = 250000 B；小速率取下限 1500', Q.checkCar('cisco', { cir: 8000000 }).cbs === 250000 && Q.checkCar('cisco', { cir: 8000 }).cbs === 1500);
ok('正常：给 pir → trTCM', Q.checkCar('h3c', { cir: 1000, pir: 2000, cbs: 10000, pbs: 20000 }).mode === 'trTCM');
ok('边界：华为 cir 下限 8 合法、7 越界；思科 cir 下限 8000', Q.checkCar('huawei', { cir: 8 }).ok && Q.checkCar('huawei', { cir: 7 }).errors[0].code === 'E_RANGE' && Q.checkCar('cisco', { cir: 7999 }).errors[0].code === 'E_RANGE');
ok('异常：缺 cir、pir < cir、非整数', Q.checkCar('huawei', {}).errors[0].code === 'E_MISSING' && Q.checkCar('huawei', { cir: 2000, pir: 1000 }).errors[0].code === 'E_PIR_LT_CIR' && Q.checkCar('huawei', { cir: 10.5 }).errors[0].code === 'E_TYPE');

/* ---------- 令牌桶数学 ---------- */
{
  const car = Q.checkCar('huawei', { cir: 1000, cbs: 10000 }); // 1 Mbit/s，桶 10000 B，ebs 0
  const m = Q.meter(car), pk = Q.flow({ rate: 2e6, bytes: 1000, seconds: 10 }); // 2 Mbit/s 发 10 秒 = 2500 包
  const col = pk.map((p) => m.mark(p.t, p.bytes)), g = col.filter((x) => x === 'green').length, r = col.filter((x) => x === 'red').length;
  const expectG = (10 * 1e6 / 8 + 10000) / 1000; // 速率 × 时间 + 初始桶
  ok('正常：srTCM 2 倍超速 10 s：绿 ≈ cir×t/8 + cbs（' + expectG + ' 包，±2），其余红', pk.length === 2500 && near(g, expectG, 2) && g + r === 2500, g + '/' + r);
  const m2 = Q.meter(car), low = Q.flow({ rate: 5e5, bytes: 1000, seconds: 10 });
  ok('正常：低于 cir 的流全部绿', low.every((p) => m2.mark(p.t, p.bytes) === 'green'));
  const m3 = Q.meter(car); const burst = Array.from({ length: 12 }, () => m3.mark(0, 1000));
  ok('边界：t=0 突发 12 个 1000 B：前 10 个绿（初始桶 10000 B），后 2 个红', burst.slice(0, 10).every((x) => x === 'green') && burst.slice(10).every((x) => x === 'red'));
  const m4 = Q.meter(car); m4.mark(0, 10000);
  ok('边界：桶清空后等 0.008 s（恰好补 1000 B）再来 1000 B → 绿；早 1 ms → 红', Q.meter(car).mark(0, 10000) === 'green' && m4.mark(0.008, 1000) === 'green' && (() => { const z = Q.meter(car); z.mark(0, 10000); return z.mark(0.007, 1000) === 'red'; })());
  const se = Q.meter(Q.checkCar('huawei', { cir: 1000, cbs: 10000, ebs: 5000 })); const b2 = Array.from({ length: 16 }, () => se.mark(0, 1000));
  ok('正常：srTCM 带 ebs 5000：突发 16 个 → 10 绿 5 黄 1 红', b2.filter((x) => x === 'green').length === 10 && b2.filter((x) => x === 'yellow').length === 5 && b2.filter((x) => x === 'red').length === 1);
  const tr = Q.checkCar('huawei', { cir: 1000, pir: 2000, cbs: 10000, pbs: 20000 }), mt = Q.meter(tr), f3 = Q.flow({ rate: 3e6, bytes: 1000, seconds: 10 });
  const ct = f3.map((p) => mt.mark(p.t, p.bytes)), G = ct.filter((x) => x === 'green').length, Y = ct.filter((x) => x === 'yellow').length;
  ok('正常：trTCM 3 倍 cir 10 s：绿+黄 ≈ pir×t/8 + pbs（2520 包），绿 ≈ cir×t/8 + cbs（1260），±3', near(G + Y, 2520, 3) && near(G, 1260, 3), G + '/' + Y);
  ok('异常：时间倒退抛 E_TIME_BACKWARD', (() => { const z = Q.meter(car); z.mark(5, 100); try { z.mark(4, 100); return false; } catch (e) { return e.message === 'E_TIME_BACKWARD'; } })());
  ok('边界：确定性（同输入两次着色完全一致）', JSON.stringify(pk.map((p) => Q.meter(car).mark(p.t, p.bytes))) === JSON.stringify(pk.map((p) => Q.meter(car).mark(p.t, p.bytes))));
}

/* ---------- 分类匹配 ---------- */
{
  const p = { src: '192.168.1.10', dst: '10.0.0.1', proto: 'tcp', dport: 80, dscp: 0, pcp: 3, vlan: 10 };
  ok('正常：ACL 源网段 + 目的端口命中', Q.classify({ rules: [{ type: 'acl', rules: [{ action: 'permit', proto: 'tcp', src: '192.168.1.0', srcWild: '0.0.0.255', dport: 80 }] }] }, p));
  ok('正常：ACL deny 规则先命中 → 不属于该类', !Q.classify({ rules: [{ type: 'acl', rules: [{ action: 'deny', src: '192.168.1.10' }, { action: 'permit', src: '192.168.1.0', srcWild: '0.0.0.255' }] }] }, p));
  ok('正常：and 需全部满足，or 任一', !Q.classify({ operator: 'and', rules: [{ type: 'vlan', value: 10 }, { type: 'dscp', value: 46 }] }, p) && Q.classify({ operator: 'or', rules: [{ type: 'vlan', value: 10 }, { type: 'dscp', value: 46 }] }, p));
  ok('正常：8021p / protocol / any', Q.classify({ rules: [{ type: '8021p', value: 3 }] }, p) && Q.classify({ rules: [{ type: 'protocol', value: 'tcp' }] }, p) && !Q.classify({ rules: [{ type: 'protocol', value: 'udp' }] }, p) && Q.classify({ rules: [{ type: 'any' }] }, p));
  ok('边界：没有规则的分类不匹配任何报文', !Q.classify({ rules: [] }, p));
}

/* ---------- 策略：校验 + 计数 ---------- */
const POL = {
  vendor: 'huawei',
  classifiers: { voice: { rules: [{ type: 'dscp', value: 46 }] }, web: { rules: [{ type: 'acl', rules: [{ action: 'permit', proto: 'tcp', dport: 80 }] }] }, bad: { rules: [{ type: 'acl', rules: [{ action: 'permit', src: '10.9.9.9' }] }] } },
  behaviors: { prio: { remarkDscp: 46 }, limit: { car: { cir: 1000, cbs: 10000 } }, block: { deny: true } },
  bindings: [{ classifier: 'voice', behavior: 'prio' }, { classifier: 'web', behavior: 'limit' }, { classifier: 'bad', behavior: 'block' }]
};
{
  ok('正常：策略校验通过', Q.checkPolicy(POL).ok);
  const web = Q.flow({ rate: 2e6, bytes: 1000, seconds: 10, pkt: { src: '192.168.1.10', dst: '10.0.0.1', proto: 'tcp', dport: 80, dscp: 0 } });
  const voice = Q.flow({ rate: 1e5, bytes: 200, seconds: 10, pkt: { src: '192.168.1.20', dst: '10.0.0.2', proto: 'udp', dport: 5060, dscp: 46 } });
  const bad = Q.flow({ rate: 8e4, bytes: 100, seconds: 10, pkt: { src: '10.9.9.9', dst: '10.0.0.3', proto: 'udp', dport: 53, dscp: 0 } });
  const other = Q.flow({ rate: 8e4, bytes: 500, seconds: 10, pkt: { src: '192.168.1.30', dst: '10.0.0.4', proto: 'udp', dport: 123, dscp: 0 } });
  const all = Q.merge(Q.merge(web, voice), Q.merge(bad, other)), res = Q.apply(POL, all), s = res.stats;
  ok('正常：web 2 Mbit/s 被 1 Mbit/s CAR：通过 ≈ 1260、丢 ≈ 1240，matched = 2500', s.web.matched === 2500 && near(s.web.passed, 1260, 2) && s.web.passed + s.web.dropped === 2500 && s.web.red === s.web.dropped, JSON.stringify(s.web));
  ok('正常：voice 全部通过，计数 = 报文数与字节数', s.voice.matched === voice.length && s.voice.passed === voice.length && s.voice.matchedBytes === voice.length * 200);
  ok('正常：bad 全部 deny 丢弃', s.bad.dropped === bad.length && s.bad.passed === 0);
  ok('正常：未命中流量走缺省放行，不计入任何分类', res.unmatched.packets === other.length && res.unmatched.bytes === other.length * 500);
  ok('边界：分类按绑定顺序取第一个命中（dscp 46 的 web 报文算 voice）', Q.apply(POL, [{ t: 0, bytes: 100, proto: 'tcp', dport: 80, dscp: 46, src: '1.1.1.1', dst: '2.2.2.2' }]).perPacket[0].class === 'voice');
  const rm = Q.apply({ vendor: 'huawei', classifiers: { a: { rules: [{ type: 'any' }] } }, behaviors: { b: { remarkDscp: 26 } }, bindings: [{ classifier: 'a', behavior: 'b' }] }, [{ t: 0, bytes: 100, dscp: 0 }, { t: 1, bytes: 100, dscp: 0 }]);
  ok('正常：remark dscp 计 remarked，报文 dscp 改为 26', rm.stats.a.remarked === 2 && rm.perPacket.every((x) => x.dscp === 26));
  const yr = Q.apply({ vendor: 'huawei', classifiers: { a: { rules: [{ type: 'any' }] } }, behaviors: { b: { car: { cir: 1000, cbs: 1000, ebs: 1000, yellow: { remarkDscp: 10 } } } }, bindings: [{ classifier: 'a', behavior: 'b' }] }, [{ t: 0, bytes: 1000, dscp: 0 }, { t: 0, bytes: 1000, dscp: 0 }, { t: 0, bytes: 1000, dscp: 0 }]);
  ok('正常：CAR 黄色重标记、红色丢弃（绿/黄/红 各 1）', yr.stats.a.green === 1 && yr.stats.a.yellow === 1 && yr.stats.a.red === 1 && yr.perPacket[1].dscp === 10 && yr.perPacket[2].action === 'drop');
  ok('异常：引用不存在的分类 / 行为、分类重复绑定、空策略', (() => { const e = Q.checkPolicy({ classifiers: {}, behaviors: {}, bindings: [{ classifier: 'x', behavior: 'y' }, { classifier: 'x', behavior: 'y' }] }).errors.map((x) => x.code); return e.includes('E_NO_CLASSIFIER') && e.includes('E_NO_BEHAVIOR') && e.includes('E_DUP_CLASSIFIER') && Q.checkPolicy({ bindings: [] }).errors[0].code === 'E_EMPTY'; })());
  ok('异常：dscp 64、8021p 8、vlan 0、未知匹配类型、行为里 CAR 非法', ['dscp:64', '8021p:8', 'vlan:0', 'zz:1'].every((k) => { const [t, v] = k.split(':'); return !Q.checkPolicy({ classifiers: { a: { rules: [{ type: t, value: +v }] } }, behaviors: { b: {} }, bindings: [{ classifier: 'a', behavior: 'b' }] }).ok; }) && Q.checkPolicy({ classifiers: { a: { rules: [{ type: 'any' }] } }, behaviors: { b: { car: { cir: 1 } } }, bindings: [{ classifier: 'a', behavior: 'b' }] }).errors[0].code === 'E_CAR');
  ok('异常：报文时间倒退 / 字节数为 0 → apply 报错', Q.apply(POL, [{ t: 2, bytes: 10 }, { t: 1, bytes: 10 }]).errors[0].code === 'E_TIME_BACKWARD' && Q.apply(POL, [{ t: 0, bytes: 0 }]).errors[0].code === 'E_BYTES');
  ok('边界：空报文流 → 计数全 0', (() => { const z = Q.apply(POL, []); return z.ok && Object.values(z.stats).every((x) => x.matched === 0) && z.unmatched.packets === 0; })());
  /* 显示版式 */
  for (const v of ['huawei', 'h3c', 'cisco']) {
    const L = Q.statsLines(v, 'GigabitEthernet0/0/1', 'inbound', res);
    ok('格式：' + v + ' 统计显示（' + L.cmd + '）标 inferred，且显示数字与计数自洽', L.basis === 'inferred' && Q.statsConsistent(v, L.lines, res));
  }
  ok('格式：思科 class-default 行等于未命中计数', Q.statsLines('cisco', 'Gi0/1', 'inbound', res).lines.join('\n').includes(res.unmatched.packets + ' packets, ' + res.unmatched.bytes + ' bytes'));
}
let n = 0; R.forEach(([k, c, x]) => { console.log((c ? '✔ ' : '✘ ') + k + (c || !x ? '' : '  ← ' + x)); if (c) n++; });
console.log(`NEX_QOS QoS 计数 CAR：${n}/${R.length}`); process.exit(n === R.length ? 0 : 1);
