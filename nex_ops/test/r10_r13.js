/* R10 固件版本 / License + R13 时延 / 丢包 验收：载入基线 80b80c7 构建页，注入 nex_ver.js、nex_netq.js 后逐项核对。
   用法：node test/r10_r13.js（在 nex_ops/ 下）；退出码 0 = 全过。每项标 [正常] / [边界] / [异常]。 */
require('./load.js')(['nex_ver.js', 'nex_netq.js'], (w, pageErrs) => {
  const NE = w.NE, V = w.NEX_VER, Q = w.NEX_NETQ, R = [], cats = {};
  let now = Date.UTC(2026, 11, 25, 6, 0, 0); V._setClock(() => now); V._reset();
  function ck(cat, name, ok, info) { R.push([cat, name, !!ok, info]); const c = cats[cat] = cats[cat] || [0, 0]; c[1]++; if (ok) c[0]++; }
  const X = (d, l) => (Array.isArray(l) ? l : [l]).map((x) => ((NE.execute(d, x) || {}).lines || []));
  const out = (d, c) => X(d, c)[0].join('\n');
  const fresh = () => { NE.UI.clearAll(); V._reset(); };
  const cable = (a, pa, b, pb) => { const r = NE.Net.addCable(a, pa, b, pb); return r && r.cable ? r.cable : r; };
  try {
  /* ======================= R10 ======================= */
  fresh();
  const sw = NE.Net.addDevice('S5700', 0, 0), ar = NE.Net.addDevice('AR6121', 100, 0), fw = NE.Net.addDevice('USG6000V', 200, 0), ce = NE.Net.addDevice('S16700', 300, 0), h3 = NE.Net.addDevice('S5130', 400, 0), h7 = NE.Net.addDevice('S7506E', 500, 0);
  const c93 = NE.Net.addDevice('C9300', 0, 200), isr = NE.Net.addDevice('ISR4331', 100, 200), asa = NE.Net.addDevice('ASA5506', 200, 200);
  const v1 = out(sw, 'display version').split('\n');
  ck('正常', '华为 S5700 display version：VRP 版本行 + 型号运行时间行 + 内存 / Flash 行（真机版式）', v1[0] === 'Huawei Versatile Routing Platform Software' && v1[1] === 'VRP (R) software, Version 5.170 (S5700 V200R019C10SPC500)' && /^HUAWEI S5700-28C-EI Routing Switch uptime is 0 week, 0 day, 0 hour, 0 minute$/.test(v1[3]) && v1.some((l) => /^DDR\s+Memory Size : \d+\s+M bytes$/.test(l)) && v1.some((l) => /^FLASH Total\s+Memory Size :/.test(l)), v1.slice(0, 4));
  ck('正常', '模拟值说明：版本回显最后一行注明为模拟值', v1[v1.length - 1] === V.simNote && /模拟值/.test(V.simNote));
  ck('正常', '随型号变化：AR6121E / USG6000V / CloudEngine S16700 各自版式', /AR6100 V300R021C10SPC100/.test(out(ar, 'display version')) && /Huawei AR6121E Router uptime is/.test(out(ar, 'display version')) && /^Huawei Versatile Security Platform Software\nSoftware Version: USG6000V1 V500R005C20SPC300/.test(out(fw, 'display version')) && /Version 8\.211 \(S16700 V600R022C10SPC500\)/.test(out(ce, 'display version')));
  const hv = out(h3, 'display version');
  ck('正常', 'H3C display version：Comware 7 版式（基线原来输出华为 VRP，已纠正）', /^H3C Comware Software, Version 7\.1\.070, Release 6126P20\nCopyright \(c\) 2004-2021 New H3C Technologies Co\., Ltd\. All rights reserved\.\nH3C S5130-52S-EI uptime is 0 weeks, 0 days, 0 hours, 0 minutes/.test(hv) && !/Huawei/.test(hv) && /Boot image: flash:\/s5130ei-cmw710-boot-r6126p20\.bin/.test(hv));
  ck('正常', 'H3C S7506E 换型号换版本', /Version 7\.1\.045, Release 7577P01/.test(out(h7, 'display version')));
  now += (2 * 3600 + 5 * 60) * 1000;
  ck('正常', '运行时间随模拟时间增长：+2 小时 5 分（华为复数规则 / H3C）', /uptime is 0 week, 0 day, 2 hours, 5 minutes$/.test(out(sw, 'display version').split('\n')[3]) && /uptime is 0 weeks, 0 days, 2 hours, 5 minutes/.test(out(h3, 'display version')));
  now += (8 * 86400 + 3600) * 1000;
  ck('边界', '跨周：+8 天 → 1 week, 1 day', /uptime is 1 week, 1 day, 3 hours, 5 minutes$/.test(out(sw, 'display version').split('\n')[3]), out(sw, 'display version').split('\n')[3]);
  X(sw, ['reboot', 'y', 'y']); // H 代改（2026-12-25）：华为 reboot 先问保存再问确认，要答两次（R9）
  ck('正常', '华为 reboot 确认后运行时间归零', /uptime is 0 week, 0 day, 0 hour, 0 minute$/.test(out(sw, 'display version').split('\n')[3]), out(sw, 'display version').split('\n')[3]);
  const lic = out(fw, 'display license');
  ck('正常', '华为 display license：Active License / License state / Item 表（YES / NO / 到期日）', /^Active License\s+: flash:\/LIC\d{8}_USG6000V\.dat\nLicense state\s+: Normal/.test(lic) && /LIC-IPS\s+Function\s+NO\s+PERMANENT/.test(lic) && /LIC-SSLVPN-100\s+Function\s+YES\s+\d{4}-\d\d-\d\d/.test(lic) && lic.endsWith(V.simNote));
  ck('正常', '华为 display license esn', /^MainBoard:\n  ESN: 2102\d{8}[A-Z]\d{6}/.test(out(fw, 'display license esn')));
  ck('正常', 'H3C display license', /^Slot 1:\nFeature\s+Licensed\s+State\s+Expired date\nBasic\s+Yes\s+In use\s+Never/.test(out(h3, 'display license')));
  X(isr, 'enable'); X(c93, 'enable');
  const iv = out(isr, 'show version').split('\n'); const li = iv.findIndex((l) => l === 'Technology Package License Information:'), ci = iv.findIndex((l) => /^cisco ISR4331/.test(l));
  ck('正常', '思科 ISR show version：保留原输出，在 processor 行之前补 Technology Package License 段（securityk9 / ipbasek9）', li > 0 && ci > li && iv.some((l) => /^securityk9\s+Smart License\s+securityk9\s+securityk9$/.test(l)) && iv.some((l) => /^ipbase\s+Smart License\s+ipbasek9/.test(l)) && iv[0].startsWith('Cisco IOS XE Software') && iv[iv.length - 1] === V.simNote);
  ck('正常', '思科 C9300 show version：network-advantage / dna-advantage', /network-advantage\s+Smart License\s+network-advantage/.test(out(c93, 'show version')));
  ck('正常', '思科 show license summary（show license 同）：License Usage 表', /License Usage:\n  License\s+Entitlement Tag\s+Count Status/.test(out(isr, 'show license summary')) && out(isr, 'show license') === out(isr, 'show license summary'));
  ck('正常', '思科 show license feature：Feature name / Enforcement / Evaluation / Subscription / Enabled / RightToUse', /^Feature name\s+Enforcement\s+Evaluation\s+Subscription\s+Enabled\s+RightToUse\nipbasek9\s+no\s+no\s+no\s+yes\s+no/.test(out(isr, 'show license feature')));
  ck('正常', '思科 show license usage：IN USE 项', /securityk9 \(ISR4331 securityk9\):[\s\S]*Status: IN USE/.test(out(isr, 'show license usage')));
  X(asa, ['enable', '']); const av = out(asa, 'show version');
  ck('正常', 'ASA show version：Licensed features for this platform 段 + This platform has a Base license', /Licensed features for this platform:\nMaximum Physical Interfaces\s+: Unlimited\s+perpetual/.test(av) && /This platform has a Base license\./.test(av), av.split('\n').slice(0, 3));
  ck('正常', 'ASA show activation-key', /^Serial Number:  JAD\d{8}\nRunning Permanent Activation Key: 0x/.test(out(asa, 'show activation-key')));
  // 受限提示
  X(fw, 'system-view');
  ck('正常', 'USG 未激活 IPS：profile type ips 给受限提示', /^Error: The IPS function is unavailable because the license is not activated\./.test(out(fw, 'profile type ips name p1')));
  V.setLicense(fw, 'ips', { active: true, expire: now - 1000 });
  ck('正常', 'USG IPS License 已过期：提示 has expired；display license 到期日带 (E)', /license has expired/.test(out(fw, 'profile type ips name p1')) && /LIC-IPS\s+Function\s+NO\s+\d{4}-\d\d-\d\d\(E\)/.test(out(fw, 'display license')));
  V.setLicense(fw, 'ips', { active: true, expire: null });
  ck('正常', '激活后不再拦截（交回原命令层）', !/license/.test(out(fw, 'profile type ips name p1')));
  X(ar, 'system-view');
  ck('正常', 'AR 未激活增值安全包：profile type url-filter 给受限提示', /value-added security service is unavailable/.test(out(ar, 'profile type url-filter name u1')));
  X(isr, 'configure terminal');
  ck('正常', 'ISR 缺省 securityk9 已激活：crypto 命令照常（不挡实验用到的 IPSec）', !/Invalid input/.test(out(isr, 'crypto isakmp policy 10')));
  X(isr, 'exit'); V.setLicense(isr, 'securityk9', { active: false }); X(isr, 'configure terminal');
  const cr = X(isr, 'crypto map M 10 ipsec-isakmp')[0];
  ck('正常', 'ISR 关掉 securityk9：crypto 命令按思科手册原文报 Invalid input（^ 对齐到命令开头）', cr[1] === '% Invalid input detected at \'^\' marker.' && cr[0].indexOf('^') === String(NE.promptOf ? NE.promptOf(isr) : '').length, cr.slice(0, 2));
  ck('正常', 'ISR 关掉 securityk9 后 show version 当前包为 None、crypto throughput 0', (() => { X(isr, 'end'); const t = out(isr, 'show version'); return /^securityk9\s+Smart License\s+None\s+None$/m.test(t) && /crypto throughput level is 0 kbps/.test(t); })());
  V.setLicense(isr, 'securityk9', { active: true });
  now += 61 * 86400000;
  ck('边界', '试用 License 到期（SSL VPN 60 天）：状态变 expired', V.licenses(fw).find((l) => l.id === 'sslvpn').state === 'expired');
  ck('边界', '缩写 dis ver / dis lic 可用', /VRP \(R\) software/.test(out(ar, 'dis ver')) && /Active License/.test(out(ar, 'dis lic')));
  ck('边界', 'License 与开机时间不写进设备对象（不进存档 / 导出）', !/LIC-IPS|sslvpn|securityk9"/.test(JSON.stringify(NE.Net.devices)));
  ck('异常', 'setLicense 不存在的项：返回 null', V.setLicense(sw, 'nope', { active: true }) === null);
  ck('异常', 'display license 后跟乱写参数：交回原命令层报错', /Error|Unrecognized|Wrong/.test(out(sw, 'display license foo')));
  ck('异常', 'show license 乱写子命令：交回原命令层', !/License Usage/.test(out(c93, 'show license bogus')));
  const pc = NE.Net.addDevice('PC', 0, 400);
  ck('异常', 'PC 不受影响', !/VRP|Comware/.test(out(pc, 'display version')));

  /* ======================= R13 ======================= */
  fresh(); Q.seed(7);
  const s1 = NE.Net.addDevice('S5700', 0, 0), hh = NE.Net.addDevice('S5130', 100, 0), cc = NE.Net.addDevice('C9300', 200, 0), p1 = NE.Net.addDevice('PC', 0, 100), rt = NE.Net.addDevice('AR6121', 300, 0), p2 = NE.Net.addDevice('PC', 400, 0);
  cable(s1, s1.ports[0], hh, hh.ports[0]); cable(s1, s1.ports[1], cc, cc.ports[0]); cable(s1, s1.ports[2], p1, p1.ports[0]); const kR = cable(s1, s1.ports[3], rt, rt.ports[1]); const kP = cable(rt, rt.ports[3], p2, p2.ports[0]);
  X(s1, ['system-view', 'interface Vlanif1', 'ip address 10.0.0.254 24', 'quit', 'ip route-static 0.0.0.0 0 10.0.0.9', 'quit']);
  X(hh, ['system-view', 'interface Vlan-interface1', 'ip address 10.0.0.3 24', 'quit', 'ip route-static 0.0.0.0 0 10.0.0.9', 'quit']);
  X(cc, ['enable', 'configure terminal', 'interface Vlan1', 'ip address 10.0.0.4 255.255.255.0', 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.0.9', 'end']);
  X(rt, ['system-view', 'interface ' + rt.ports[1].name, 'ip address 10.0.0.9 24', 'quit', 'interface ' + rt.ports[3].name, 'ip address 10.0.1.9 24', 'quit', 'quit']);
  X(p1, 'ip 10.0.0.1 255.255.255.0 10.0.0.9'); X(p2, 'ip 10.0.1.2 255.255.255.0 10.0.1.9');
  const hwP = X(s1, 'ping 10.0.1.2')[0];
  const hwT = hwP.filter((l) => /Reply from/.test(l)).map((l) => +/time=(\d+) ms/.exec(l)[1]);
  const st = (hwP.find((l) => /round-trip/.test(l)) || '').match(/= (\d+)\/(\d+)\/(\d+)/);
  ck('正常', '华为 ping 缺省：5 个回包全在、统计行按显示值重算（min/avg/max 与各行一致）', hwT.length === 5 && st && +st[1] === Math.min(...hwT) && +st[3] === Math.max(...hwT) && +st[2] === Math.floor(hwT.reduce((a, b) => a + b, 0) / 5) && hwP.some((l) => /^\s+5 packet\(s\) received$/.test(l)), [hwT, st && st[0]]);
  ck('正常', '回显注明模拟值', hwP.includes(Q.simNote));
  const h3P = out(hh, 'ping 10.0.1.2');
  ck('正常', 'H3C ping：time 三位小数、min/avg/max/std-dev 与各行一致', (() => { const t = [...h3P.matchAll(/time=([\d.]+) ms/g)].map((m) => +m[1]); const m = /std-dev = ([\d.]+)\/([\d.]+)\/([\d.]+)\/([\d.]+) ms/.exec(h3P); return t.length === 5 && m && +m[1] === Math.min(...t) && +m[3] === Math.max(...t) && /5 packet\(s\) transmitted, 5 packet\(s\) received, 0\.0% packet loss/.test(h3P); })());
  X(cc, 'enable'); const csP = out(cc, 'ping 10.0.1.2');
  ck('正常', '思科 ping：!!!!! 与 Success rate 100 percent (5/5), round-trip', /\n!!!!!\nSuccess rate is 100 percent \(5\/5\), round-trip min\/avg\/max = \d+\/\d+\/\d+ ms/.test(csP));
  const pcP = out(p1, 'ping 10.0.1.2');
  ck('正常', 'PC ping：Windows 版式，补 Approximate round trip times / Minimum Maximum Average 行', /Packets: Sent = 4, Received = 4, Lost = 0 \(0% loss\),\nApproximate round trip times in milli-seconds:\n    Minimum = \d+ms, Maximum = \d+ms, Average = \d+ms/.test(pcP) && /time(<1|=\d+)ms TTL=/.test(pcP));
  const mNear = Q.model(s1, '10.0.0.9'), mFar = Q.model(hh, '10.0.0.9'), mH1 = Q.model(p1, '10.0.0.9'), mH2 = Q.model(p1, '10.0.1.2');
  ck('正常', '时延随经过的链路 / 跳数增加（同一应答方比较）：1 条线 < 2 条线；跨路由器到主机 > 到网关', mNear.rttMs < mFar.rttMs && mFar.links.length > mNear.links.length && mH2.hops > mH1.hops && mH2.links.length > mH1.links.length, [mNear.rttMs, mFar.rttMs, mH1.hops, mH2.hops]);
  Q.setLink(kP.id, { delay: 20 });
  const dT = X(s1, ['ping 10.0.1.2'])[0].filter((l) => /Reply from/.test(l)).map((l) => +/time=(\d+) ms/.exec(l)[1]);
  ck('正常', '连线设 delay 20 ms（单程）：ping 往返约 40 ms 以上，波动在 ±15% 内', dT.length === 5 && dT.every((t) => t >= 34 && t <= 48) && new Set(dT).size > 1, dT);
  const tr = out(hh, 'tracert 10.0.1.2').split('\n'); const h1 = tr.find((l) => /^\s*1\s/.test(l)), h2 = tr.find((l) => /^\s*2\s/.test(l));
  const nums = (l) => (l.match(/(\d+)\s*ms/g) || []).map((x) => +x.replace(/\D/g, ''));
  ck('正常', 'tracert：经过加了时延的那条线之后的一跳明显变大', nums(h1).every((t) => t < 10) && nums(h2).every((t) => t >= 34), [h1, h2]);
  Q.setLink(kP.id, { delay: 0, loss: 100 });
  const lP = out(s1, 'ping 10.0.1.2'), lC = out(cc, 'ping 10.0.1.2'), lH = out(hh, 'ping 10.0.1.2'), lPc = out(p1, 'ping 10.0.1.2');
  ck('正常', '丢包 100%：华为 5 个 Request time out、0 received、100.00% loss、没有 round-trip 行', (lP.match(/Request time out/g) || []).length === 5 && /\n\s+0 packet\(s\) received\n\s+100\.00% packet loss/.test(lP) && !/round-trip/.test(lP));
  ck('正常', '丢包 100%：思科 ..... / Success rate is 0 percent (0/5)；H3C 100.0%；PC Lost = 4 (100% loss)', /\n\.\.\.\.\.\nSuccess rate is 0 percent \(0\/5\)$/m.test(lC) && /0 packet\(s\) received, 100\.0% packet loss/.test(lH) && /Lost = 4 \(100% loss\),/.test(lPc) && !/Approximate round trip/.test(lPc));
  Q.setLink(kP.id, { loss: 30 }); Q.seed(11);
  let tot = 0, got = 0, consistent = true;
  for (let i = 0; i < 20; i++) { const o = X(s1, 'ping 10.0.1.2')[0]; const n = o.filter((l) => /Reply from/.test(l)).length; tot += 5; got += n; const rc = +/^\s+(\d+) packet\(s\) received$/m.exec(o.join('\n'))[1]; const pl = +/([\d.]+)% packet loss/.exec(o.join('\n'))[1]; if (rc !== n || Math.abs(pl - (5 - n) * 20) > 0.001) consistent = false; }
  const lr = 1 - got / tot, expect = 1 - Math.pow(0.7, 2);
  ck('正常', '丢包 30%（来回两次，期望单包丢失约 51%）：100 包实测落在合理范围，统计行与回包行一致', consistent && lr > 0.3 && lr < 0.72, [lr.toFixed(2), expect.toFixed(2)]);
  ck('边界', 'model() 丢失概率 = 1 − (1 − 0.3)²', Math.abs(Q.model(s1, '10.0.1.2').lossP - expect) < 1e-9);
  ck('边界', 'setLink 越界被夹住：loss 150 → 100、delay −5 → 0', (() => { const r = Q.setLink(kR.id, { loss: 150, delay: -5 }); return r.loss === 100 && r.delay === 0; })());
  ck('边界', 'setLink(null) 清除；没设的连线没有 netq 字段', (() => { Q.setLink(kR.id, null); Q.setLink(kP.id, null); return Q.getLink(kR.id) === null && NE.Net.cables.every((c) => !('netq' in c)); })());
  ck('边界', '连线设置写在连线对象上（随拓扑存档保存）', (() => { Q.setLink(kP.id, { delay: 5 }); const ok = NE.Net.getCable(kP.id).netq.delay === 5; Q.setLink(kP.id, null); return ok; })());
  ck('边界', '光纤链路比网线时延小', (() => { const a = NE.Net.addDevice('S5700', 0, 600), b = NE.Net.addDevice('S5700', 200, 600), c = NE.Net.addDevice('S5700', 400, 600); const fa = a.ports.filter((p) => p.kind === 'SFP'), fb = b.ports.filter((p) => p.kind === 'SFP'); cable(a, fa[0], b, fb[0]); cable(b, b.ports[5], c, c.ports[5]);
    X(a, ['system-view', 'interface Vlanif1', 'ip address 10.9.0.1 24', 'quit', 'quit']); X(b, ['system-view', 'interface Vlanif1', 'ip address 10.9.0.2 24', 'quit', 'quit']); X(c, ['system-view', 'interface Vlanif1', 'ip address 10.9.0.3 24', 'quit', 'quit']);
    const m1 = Q.model(a, '10.9.0.2'), m2 = Q.model(b, '10.9.0.3'); return m1 && m2 && m1.rttMs < m2.rttMs; })());
  const un = X(s1, 'ping 10.99.99.99')[0];
  ck('异常', '引擎判不通的 ping 不改（不加模拟值说明、不造回包）', !un.includes(Q.simNote) && !un.some((l) => /Reply from/.test(l)));
  ck('异常', '非法地址 ping 不报错', (() => { try { X(s1, 'ping 999.1.1.1'); return true; } catch (e) { return false; } })());
  X(cc, 'configure terminal'); const cfgP = out(cc, 'ping 10.0.1.2'); X(cc, 'end');
  ck('异常', '思科配置模式下不加 do 的 ping：不处理（交回原命令层）', !cfgP.includes(Q.simNote));
  // 33 实验：缺省（不设丢包）下连通结果不变
  let labs = 0, bad = [];
  for (const lab of NE.LABS) {
    NE.UI.loadLab(lab.id); NE.UI.closeModal && NE.UI.closeModal(); if (w.NEX && w.NEX.hasAnswer(lab.id)) w.NEX.applyAnswer(lab.id);
    const hosts = NE.Net.devices.filter((d) => d.type === 'pc' || d.type === 'server'); const ips = hosts.map((d) => (d.ports.find((p) => p.ip) || {}).ip).filter(Boolean);
    const src = hosts.find((d) => d.ports.some((p) => p.ip));
    if (src) for (const ip of ips) { const okE = !!(NE.ping(src, ip) || {}).ok; const o = X(src, 'ping ' + ip)[0]; const rep = o.filter((l) => /^Reply from/.test(l)).length; const sent = o.filter((l) => /^Reply from|^Request timed out/.test(l)).length; if (okE ? (rep !== sent || rep === 0) : rep > 0) bad.push(lab.id + ' ' + ip); }
    labs++;
  }
  ck('正常', '33 个实验（应用答案后）缺省下连通结果不变：引擎判通的全通、判不通的仍不通（' + labs + ' 个）', labs === NE.LABS.length && !bad.length, bad.slice(0, 5));
  } catch (e) { ck('异常', '测试运行未抛异常', false, String(e && e.stack || e)); }
  const ours = pageErrs.filter((e) => !/matchMedia is not a function/.test(e));
  ck('正常', '页面无新增脚本错误（基线 jsdom 自带的 matchMedia 报错除外）', !ours.length, ours.slice(0, 3));
  for (const [c, n, ok, info] of R) console.log((ok ? '✔ ' : '✘ ') + '[' + c + '] ' + n + (ok || info === undefined ? '' : '  ' + JSON.stringify(info)));
  const tot2 = R.length, pass = R.filter((r) => r[2]).length;
  console.log('分类：' + Object.keys(cats).map((k) => k + ' ' + cats[k][0] + '/' + cats[k][1]).join('，'));
  console.log(`R10+R13 验收：${pass}/${tot2}，失败 ${tot2 - pass}`); process.exit(pass === tot2 ? 0 : 1);
});
