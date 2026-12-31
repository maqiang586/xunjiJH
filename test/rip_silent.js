/* RIP passive-interface end-to-end regression. Run after python3 build.py. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (process.env.DEBUG) console.error(e.message || e); });
const html = fs.readFileSync(path.join(__dirname, '../dist/网络设备模拟器.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'http://localhost/' });

setTimeout(() => {
  try {
    const w = dom.window, NE = w.NE, R = {};
    const testIp = (...octets) => octets.join('.');
    NE.UI.clearAll();
    const r1 = NE.Net.addDevice('AR6121', 0, 0);
    const r2 = NE.Net.addDevice('AR6121', 300, 0);
    const r3 = NE.Net.addDevice('AR6121', 150, 240);
    const [r1ToR2, r1Silent, r2ToR1, r3ToR1] = [r1.ports[0], r1.ports[1], r2.ports[0], r3.ports[0]];
    assert(NE.Net.addCable(r1, r1ToR2, r2, r2ToR1).ok, 'R1-R2 链路建立');
    assert(NE.Net.addCable(r1, r1Silent, r3, r3ToR1).ok, 'R1-R3 被动网段链路建立');

    function setAddress(dev, p, ip) {
      p.mode = 'routed'; p.ip = ip; p.mask = 24; p.shutdown = false;
    }
    setAddress(r1, r1ToR2, testIp(198, 51, 100, 1));
    setAddress(r1, r1Silent, testIp(203, 0, 113, 1));
    setAddress(r2, r2ToR1, testIp(198, 51, 100, 2));
    setAddress(r3, r3ToR1, testIp(203, 0, 113, 2));

    r1.rip = { enabled: true, pid: 1, version: 2, networks: [{ ip: testIp(198, 51, 100, 0), wildcard: null }, { ip: testIp(203, 0, 113, 0), wildcard: null }], silent: [r1Silent.name] };
    r2.rip = { enabled: true, pid: 1, version: 2, networks: [{ ip: testIp(198, 51, 100, 0), wildcard: null }], silent: [] };
    r3.rip = { enabled: true, pid: 1, version: 2, networks: [{ ip: testIp(203, 0, 113, 0), wildcard: null }], silent: [] };
    NE.recomputeRip();

    R['被动口仍属于 RIP network 的直连通告集合'] = r1.ripAdvertisedIfaces.some((i) => i.name === r1Silent.name);
    R['被动口不属于邻接/更新活动接口'] = !r1.ripActiveIfaces.some((i) => i.name === r1Silent.name);
    R['正常链路上的 R1-R2 邻居保持建立'] = r1.ripNeighbors.length === 1 && r1.ripNeighbors[0].iface === r1ToR2.name;
    R['被动接口对端不建立 RIP 邻居'] = r3.ripNeighbors.length === 0 && !r1.ripNeighbors.some((n) => n.address === testIp(203, 0, 113, 2));
    R['R2 经 R1 学到被动网段的直连前缀'] = r2.routes.some((r) => r.proto === 'RIP' && r.dest === testIp(203, 0, 113, 0) && r.mask === 24);
    const reach = NE.ping(r2, testIp(203, 0, 113, 1));
    R['R2 可经非被动邻接端到达 R1 的被动接口地址'] = !!reach.ok;

    Object.keys(R).forEach((name) => console.log((R[name] ? '✔ ' : '✘ ') + name));
    const passed = Object.values(R).filter(Boolean).length;
    console.log(`RIP passive-interface E2E: ${passed}/${Object.keys(R).length}`);
    if (passed !== Object.keys(R).length) throw new Error(JSON.stringify({ R, reach, route: r2.routes.filter((r) => r.proto === 'RIP') }, null, 2));
    dom.window.close();
    process.exit(0);
  } catch (e) {
    console.error(e.stack || e);
    dom.window.close();
    process.exit(1);
  }
}, 1500);
