/* 第三批 · 与引擎对照（可选，需要 xunjiJH 构建产物和 jsdom）：
 *   cd <xunjiJH>/test && node <本包>/test/engine_compare.js <xunjiJH>/dist/网络设备模拟器.html
 * 逐个实验（套答案后）对照：
 *   1) IPv6：每对有 IPv6 地址的终端，NE.ping6 与 diagnose(v6, 只查去程) 的通/不通；
 *   2) VRRP：每个 VRRP 组的 Master，NE.vrrpMasterOf 与包的 vrrpMaster；
 *   5) BGP（第六批）：现有实验没配 BGP，用引擎 CLI 在一对直连华为路由器上现场配 6 组场景，对照邻居是否 Established；
 *   3) LACP：每个聚合成员口，NEX_AGG.memberUp 与包的 aggState；
 *   4) STP：每个 VLAN 的根桥，与引擎同样按 (优先级, dev._mac) 选（只比根桥，端口角色见 HANDOFF 假设 D3）。 */
const path = require('path');
const fs = require('fs');
const htmlPath = process.argv[2] || path.join(process.cwd(), '..', 'dist', '网络设备模拟器.html');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require(require.resolve('jsdom', { paths: [process.cwd()] }))); } catch (e) { console.log('跳过：找不到 jsdom（在 xunjiJH/test 目录下运行）'); process.exit(0); }
if (!fs.existsSync(htmlPath)) { console.log('跳过：找不到 ' + htmlPath); process.exit(0); }
const D = { common: require('../diag/common'), troubleshoot: require('../diag/troubleshoot') };
const vc = new VirtualConsole();
const dom = new JSDOM(fs.readFileSync(htmlPath, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'https://x.test/' });
const w = dom.window; w.requestAnimationFrame = (f) => setTimeout(() => f(Date.now()), 16);
setTimeout(() => {
  const NE = w.NE;
  const R = { 实验: 0, v6: { 对照: 0, 一致: 0, 不一致: [] }, vrrp: { 对照: 0, 一致: 0, 不一致: [] }, lacp: { 对照: 0, 一致: 0, 不一致: [] }, stp根桥: { 对照: 0, 一致: 0, 不一致: [] }, ipsec: { 对照: 0, 一致: 0, 走隧道: 0, 不一致: [] }, bgp: { 对照: 0, 一致: 0, 不一致: [] }, 出错: [] };
  for (const lab of NE.LABS) {
    try {
      NE.UI.loadLab(lab.id); NE.UI.closeModal(); if (w.NEX.hasAnswer(lab.id)) w.NEX.applyAnswer(lab.id);
      R.实验++;
      const topo = { devices: NE.Net.devices, cables: NE.Net.cables };
      const idx = D.common.indexTopology(topo);
      // 1) IPv6
      const h6 = NE.Net.devices.filter((d) => (d.type === 'pc' || d.type === 'server') && d.ports.some((p) => p.ipv6 && p.ipv6.addr));
      for (const a of h6) for (const b of h6) {
        if (a === b) continue;
        const addr = b.ports.find((p) => p.ipv6 && p.ipv6.addr).ipv6.addr;
        const real = !!NE.ping6(a, addr).ok;
        const r = D.troubleshoot.diagnose(topo, { src: a.id, dst: addr, return: false }, { aclDefault: 'deny' });
        R.v6.对照++;
        if (r.ok && r.reachable === real) R.v6.一致++; else R.v6.不一致.push(`${lab.id} ${a.hostname}>${b.hostname} 包=${r.reachable} 引擎=${real} ${r.summary || JSON.stringify(r.error)}`);
      }
      // 1b) IPSec（第五批）：有已应用 IPSec 策略的实验，终端两两对照 NE.ping 与 diagnose(只查去程)，并统计走了隧道的
      if (NE.Net.devices.some((d) => d.ipsec && (d.ipsec.policies || []).some((p) => p.applied))) {
        const hs = NE.Net.devices.filter((d) => (d.type === 'pc' || d.type === 'server') && d.ports.some((p) => p.ip));
        for (const a of hs) for (const b of hs) {
          if (a === b) continue;
          const ip = b.ports.find((p) => p.ip).ip;
          const real = !!NE.ping(a, ip).ok;
          const r = D.troubleshoot.diagnose(topo, { src: a.id, dst: ip, return: false }, { aclDefault: 'deny' });
          R.ipsec.对照++;
          if (r.ok && r.reachable === real) R.ipsec.一致++; else R.ipsec.不一致.push(`${lab.id} ${a.hostname}>${b.hostname} 包=${r.reachable} 引擎=${real} ${r.summary}`);
          if (r.ok && r.forward && r.forward.events.some((e) => e.type === 'tunnel')) R.ipsec.走隧道++;
        }
      }
      // 1c) BGP（第六批）：邻居状态（Established 与否）对照引擎 route_plus 算出的 peers[ip].state
      NE.Net.devices.forEach((d) => {
        const b = d.xcfg && d.xcfg.bgp; if (!b || !b.as) return;
        const v = D.troubleshoot.bgpView(topo).sessions;
        Object.keys(b.peers || {}).forEach((ip) => {
          const real = b.peers[ip].state === 'Established';
          const mine = v.find((x) => x.deviceId === d.id && x.peerIp === ip);
          R.bgp.对照++;
          if (mine && (mine.state === 'Established') === real) R.bgp.一致++; else R.bgp.不一致.push(`${lab.id} ${d.hostname}>${ip} 包=${mine && mine.state}(${mine && mine.reason}) 引擎=${b.peers[ip].state} ${b.peers[ip].why || ''}`);
        });
      });
      // 2) VRRP
      const seen = new Set();
      NE.Net.devices.forEach((d) => (d.vrrp || []).forEach((g) => {
        const k = g.vrid + '|' + g.virtualIp; if (seen.has(k)) return; seen.add(k);
        const em = NE.vrrpMasterOf(g); const mm = D.common.vrrpMaster(idx, g);
        R.vrrp.对照++;
        const eid = em ? em.dev.id : null, mid = mm ? mm.dev.id : null;
        if (eid === mid) R.vrrp.一致++; else R.vrrp.不一致.push(`${lab.id} VRID ${g.vrid} 引擎=${em && em.dev.hostname} 包=${mm && mm.dev.hostname}`);
      }));
      // 3) LACP
      if (w.NEX_AGG) NE.Net.devices.forEach((d) => d.ports.forEach((p) => {
        if (p.trunkId == null || !p.cableId) return;
        const e = !!w.NEX_AGG.memberUp(d, p); const st = D.common.aggState(idx, d, p);
        R.lacp.对照++;
        if (e === (!st || st.up)) R.lacp.一致++; else R.lacp.不一致.push(`${lab.id} ${d.hostname} ${p.name} 引擎=${e} 包=${st && st.up}`);
      }));
      // 4) STP 根桥：引擎 recomputeStp 写 dev.stpState.rootId（"优先级.MAC"）
      try { NE.recomputeStp(); } catch (e) { /* 没有交换机 */ }
      const sws = NE.Net.devices.filter((d) => d.type === 'switch' && d.stpState && d.stpState.rootId);
      if (sws.length) {
        const eRoot = sws.find((d) => d.stpState.isRoot);
        const vids = new Set(); sws.forEach((d) => d.ports.forEach((p) => { if (p.mode !== 'routed') vids.add(p.vlan == null ? 1 : p.vlan); }));
        const roots = new Set([...vids].map((v) => (D.common.stpState(idx, v).roots[0] || {}).deviceId).filter(Boolean));
        if (eRoot) {
          R.stp根桥.对照++;
          if (roots.has(eRoot.id)) R.stp根桥.一致++; else R.stp根桥.不一致.push(`${lab.id} 引擎根=${eRoot.hostname} 包根=${[...roots].join(',')}`);
        }
      }
    } catch (e) { R.出错.push(lab.id + ' ' + e.message); }
  }
  // 5) BGP（第六批）：现有实验没配 BGP，这里用引擎 CLI 现场配：找一对直连路由器，跑几组场景，对照 peers[ip].state
  try {
    let pair = null;
    for (const lab of NE.LABS) {
      NE.UI.loadLab(lab.id); NE.UI.closeModal(); if (w.NEX.hasAnswer(lab.id)) w.NEX.applyAnswer(lab.id);
      const rs = NE.Net.devices.filter((d) => d.type === 'router' && !d.cisco && !/cisco|h3c|comware/i.test(String(d.vendor || d.os || '')));
      for (const c of NE.Net.cables) {
        const a = rs.find((d) => d.id === c.aDeviceId), b = rs.find((d) => d.id === c.bDeviceId);
        if (!a || !b) continue;
        const ap = a.ports.find((x) => x.id === c.aPortId), bp = b.ports.find((x) => x.id === c.bPortId);
        if (ap && bp && ap.ip && bp.ip && !ap.shutdown && !bp.shutdown) { pair = { lab: lab.id, a, b, aip: ap.ip, bip: bp.ip }; break; }
      }
      if (pair) break;
    }
    if (pair) {
      const run = (d, lines) => { NE.resetCli && NE.resetCli(d); ['system-view'].concat(lines, ['return']).forEach((l) => NE.execute(d, l)); };
      const clear = () => { [pair.a, pair.b].forEach((d) => run(d, ['undo bgp'])); };
      const scen = [
        ['EBGP 正常', [['bgp 100', `peer ${pair.bip} as-number 200`, 'quit'], ['bgp 200', `peer ${pair.aip} as-number 100`, 'quit']]],
        ['AS 写错', [['bgp 100', `peer ${pair.bip} as-number 300`, 'quit'], ['bgp 200', `peer ${pair.aip} as-number 100`, 'quit']]],
        ['对端没配 peer', [['bgp 100', `peer ${pair.bip} as-number 200`, 'quit'], ['bgp 200', 'quit']]],
        ['对端 AS 写错', [['bgp 100', `peer ${pair.bip} as-number 200`, 'quit'], ['bgp 200', `peer ${pair.aip} as-number 101`, 'quit']]],
        ['IBGP 直连', [['bgp 100', `peer ${pair.bip} as-number 100`, 'quit'], ['bgp 100', `peer ${pair.aip} as-number 100`, 'quit']]],
        ['对端地址不存在', [['bgp 100', 'peer 203.0.113.77 as-number 200', 'quit'], ['bgp 200', 'quit']]]
      ];
      R.bgp.场景 = pair.lab;
      for (const [name, [la, lb]] of scen) {
        clear(); run(pair.a, la); run(pair.b, lb);
        try { NE.recomputeOspf && NE.recomputeOspf(); } catch (e) { /* 忽略 */ }
        const topo = { devices: NE.Net.devices, cables: NE.Net.cables };
        const v = D.troubleshoot.bgpView(topo).sessions;
        [pair.a, pair.b].forEach((d) => {
          const b = d.xcfg && d.xcfg.bgp; if (!b) return;
          Object.keys(b.peers || {}).forEach((ip) => {
            const real = b.peers[ip].state === 'Established';
            const mine = v.find((x) => x.deviceId === d.id && x.peerIp === ip);
            R.bgp.对照++;
            if (mine && (mine.state === 'Established') === real) R.bgp.一致++; else R.bgp.不一致.push(`${name} ${d.hostname}>${ip} 包=${mine && mine.state}(${mine && mine.reason}) 引擎=${b.peers[ip].state} ${b.peers[ip].why || ''}`);
          });
        });
      }
      clear();
    }
  } catch (e) { R.出错.push('bgp-cli ' + e.message); }
  console.log(JSON.stringify({ 实验: R.实验, IPv6: `${R.v6.一致}/${R.v6.对照}`, VRRP: `${R.vrrp.一致}/${R.vrrp.对照}`, LACP: `${R.lacp.一致}/${R.lacp.对照}`, STP根桥: `${R.stp根桥.一致}/${R.stp根桥.对照}`, IPSec: `${R.ipsec.一致}/${R.ipsec.对照}（走隧道 ${R.ipsec.走隧道}）`, BGP邻居: `${R.bgp.一致}/${R.bgp.对照}${R.bgp.场景 ? "（CLI 场景，实验 " + R.bgp.场景 + "）" : ""}`, 不一致: [].concat(R.bgp.不一致, R.ipsec.不一致, R.v6.不一致, R.vrrp.不一致, R.lacp.不一致, R.stp根桥.不一致), 出错: R.出错 }, null, 1));
  const bad = R.bgp.不一致.length + R.ipsec.不一致.length + R.v6.不一致.length + R.vrrp.不一致.length + R.lacp.不一致.length + R.出错.length;
  console.log(bad ? '引擎对照：有差异' : '引擎对照：一致');
  process.exit(bad ? 1 : 0);
}, 1500);
