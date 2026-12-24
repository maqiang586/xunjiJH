/* 诊断三模块集成核对：在真实页面里用 Net.devices / Net.cables 跑小哈的 NEX_DIAG。
 * 1) 左栏三入口已注册、「待集成」消失、点开有结果；
 * 2) 33 个实验（套答案后）逐对终端：排错 diagnose 的通/不通 与 引擎真 ping 对照；
 * 3) 每个实验 cfgcheck（传 runningConfig 回调）、packetanim 单播/广播都能出结果、不报错；
 * 4) ACL 未命中按拒绝（aclDefault deny，主人 2026-12-24 定），排错和动画都一致。 */
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const ok = require('./ping_ok');
const vc = new VirtualConsole(); const errs = [];
vc.on('jsdomError', (e) => { if (!/matchMedia|navigation/.test(e.message)) errs.push(e.message); });
const dom = new JSDOM(fs.readFileSync(__dirname + '/../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'https://x.test/' });
const w = dom.window; w.requestAnimationFrame = (f) => setTimeout(() => f(Date.now()), 16);
setTimeout(() => {
  const NE = w.NE, D = w.NEX_DIAG, doc = w.document, R = { 入口: {}, 已知差异: {}, 已知列表: [], 实验: 0, 对照: 0, 一致: 0, 不一致: [], 体检: 0, 动画: 0, 出错: [] };
  // 1) 入口
  ['troubleshoot', 'cfgcheck', 'packetanim'].forEach((id) => {
    const b = doc.getElementById('nexTool-' + id), st = b && b.querySelector('.st');
    R.入口[id] = { 已注册: !!(w.NEX_MODULES[id] && w.NEX_MODULES[id].open), 待集成消失: !!b && !b.classList.contains('pending') && (!st || st.textContent === '') };
  });
  NE.UI.loadLab(NE.LABS[0].id); NE.UI.closeModal(); if (w.NEX.hasAnswer(NE.LABS[0].id)) w.NEX.applyAnswer(NE.LABS[0].id);
  const pcs = NE.Net.devices.filter((d) => d.type === 'pc' && d.ports[0].ip);
  doc.getElementById('nexTool-cfgcheck').click(); R.入口.cfgcheck.打开有结果 = /分/.test(doc.getElementById('modal').textContent); NE.UI.closeModal();
  doc.getElementById('nexTool-troubleshoot').click(); doc.getElementById('dgDst').value = pcs[1] ? pcs[1].hostname : '1.1.1.1'; doc.getElementById('dgGo').click();
  R.入口.troubleshoot.打开有结果 = /通/.test(doc.getElementById('dgOut').textContent); NE.UI.closeModal();
  doc.getElementById('nexTool-packetanim').click(); doc.getElementById('paDst').value = pcs[1] ? pcs[1].hostname : '1.1.1.1'; doc.getElementById('paGo').click();
  R.入口.packetanim.打开有结果 = !!doc.querySelector('.dg-bar') && !!doc.querySelector('#wiresTop .dg-anim'); w.NEX_DIAG_UI.stop();
  // 2)(3) 每个实验
  for (const lab of NE.LABS) {
    try {
      NE.UI.loadLab(lab.id); NE.UI.closeModal(); if (w.NEX.hasAnswer(lab.id)) w.NEX.applyAnswer(lab.id);
      R.实验++;
      const topo = { devices: NE.Net.devices, cables: NE.Net.cables };
      const hosts = NE.Net.devices.filter((d) => (d.type === 'pc' || d.type === 'server') && d.ports[0] && d.ports[0].ip);
      for (const a of hosts.slice(0, 4)) for (const b of hosts.slice(0, 4)) {
        if (a === b) continue;
        const r = D.troubleshoot.diagnose(topo, { src: a.id, dst: b.ports[0].ip }, { aclDefault: 'deny' });
        if (!r.ok) { R.出错.push(lab.id + ' diagnose ' + r.error.message); continue; }
        const real = ok(NE.execute(a, 'ping ' + b.ports[0].ip).lines || []);
        R.对照++; const rc = w.NEX_DIAG_UI.realCheck(a, r);
        if (rc && rc.ok !== real) R.出错.push(lab.id + ' realCheck 与真 ping 不符');
        if (r.reachable === real) R.一致++; else if (rc && rc.why !== 'other') (R.已知差异[rc.why] = (R.已知差异[rc.why] || 0) + 1, R.已知列表.push(lab.id + ' ' + rc.why)); else R.不一致.push(`${lab.id} ${a.hostname}>${b.hostname} 排错=${r.reachable ? '通' : '不通'} 真ping=${real ? '通' : '不通'} ${r.reachable ? '' : r.summary}`);
        const an = D.packetanim.build(topo, { type: 'unicast', src: a.id, dst: b.ports[0].ip });
        if (!an.ok) R.出错.push(lab.id + ' anim ' + an.error.message); else { R.动画++; if ((an.summary.result === 'delivered') !== r.reachable && !r.back) {} }
      }
      if (hosts[0]) { const bc = D.packetanim.build(topo, { type: 'broadcast', src: hosts[0].id }); if (!bc.ok) R.出错.push(lab.id + ' 广播 ' + bc.error.message); else R.动画++; }
      const c = D.cfgcheck.check(topo, { runningConfig: w.NEX_DIAG_UI.runCfg });
      if (!c.ok) R.出错.push(lab.id + ' check ' + c.error.message); else R.体检++;
    } catch (e) { R.出错.push(lab.id + ' 崩溃 ' + e.message); }
  }
  // 4) ACL 未命中=拒绝：PC-R-PC，只放行 tcp 80
  NE.UI.clearAll(); const N = NE.Net, X = (d, c) => NE.execute(d, c);
  const r = N.addDevice('AR6121', 0, 0), a = N.addDevice('PC', 0, 0), b = N.addDevice('PC', 0, 0);
  const P = (n) => r.ports.find((x) => x.name === n);
  N.addCable(r, P('GigabitEthernet0/0/0'), a, a.ports[0]); N.addCable(r, P('GigabitEthernet0/0/1'), b, b.ports[0]);
  Object.assign(a.ports[0], { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' }); Object.assign(b.ports[0], { ip: '10.0.0.10', mask: 24, gateway: '10.0.0.1' });
  ['system-view', 'interface GigabitEthernet0/0/0', 'ip address 192.168.1.1 24', 'quit', 'interface GigabitEthernet0/0/1', 'ip address 10.0.0.1 24', 'quit', 'acl number 3000', 'rule 10 permit tcp destination-port eq 80', 'quit', 'interface GigabitEthernet0/0/0', 'traffic-filter inbound acl 3000', 'return'].forEach((c) => X(r, c));
  const T = { devices: N.devices, cables: N.cables };
  const dg = D.troubleshoot.diagnose(T, { src: a.id, dst: '10.0.0.10' }, { aclDefault: 'deny' });
  const an = D.packetanim.build(T, { type: 'unicast', src: a.id, dst: '10.0.0.10' });
  const real = ok(X(a, 'ping 10.0.0.10').lines);
  R.ACL默认拒绝 = { 排错: dg.ok && !dg.reachable && dg.findings[0] && dg.findings[0].code === 'ACL_DENY', 动画: an.ok && an.summary.result === 'dropped' && an.summary.dropCode === 'ACL_DENY', 真ping不通: !real };
  R.页面错误 = errs.length;
  const pass = Object.values(R.入口).every((x) => Object.values(x).every(Boolean)) && !R.不一致.length && !R.出错.length && Object.values(R.ACL默认拒绝).every(Boolean) && !errs.length;
  fs.writeFileSync(__dirname + '/diag_int.json', JSON.stringify(R, null, 1));
  console.log(JSON.stringify({ 入口: R.入口, 实验: R.实验, 排错与真ping一致: R.一致 + '/' + R.对照, 已知差异: R.已知差异, 未解释差异: R.不一致.length, 体检: R.体检, 动画: R.动画, 出错: R.出错.length, ACL默认拒绝: R.ACL默认拒绝, 页面错误: errs.slice(0, 3) }, null, 1));
  if (R.不一致.length) console.log('不一致：\n' + R.不一致.slice(0, 30).join('\n'));
  if (R.出错.length) console.log('出错：\n' + R.出错.slice(0, 10).join('\n'));
  console.log('诊断集成：' + (pass ? '通过' : '未通过'));
  process.exit(pass ? 0 : 1);
}, 1500);
