/* 测试用拓扑：字段形状与 xunjiJH 引擎一致（engine/core/02_templates.js makePort/createDevice）。
 * 每次调用返回全新对象，测试之间互不影响。
 *
 *  PC1 10.0.10.10 ─┐                                   ┌─ Server 192.168.1.10
 *  PC3 10.0.10.11 ─┤ SW1(接入) ══trunk══ SW2(核心三层) ─ R1 ─┘
 *  PC2 10.0.20.20 ─┘   10/20/30          Vlanif10/20/30   10.0.30.2 / 192.168.1.1
 */
let n = 0;
function port(name, extra) {
  return Object.assign({ id: 'p' + (++n), name, mode: 'access', vlan: 1, allowedVlans: 'all', ip: null, mask: null, desc: '', shutdown: false, cableId: null }, extra || {});
}
function device(id, type, hostname, ports, extra) {
  return Object.assign({
    id, type, hostname, vendor: 'huawei', ports, vlans: [1], vlanifs: [], subifs: [], routes: [], acl: [], aclBindings: [],
    aaa: { enabled: false, users: [] }, vty: { authMode: 'none', protocol: 'all', idleTimeout: 10, password: null },
    vlanMeta: {}, savedConfig: 'saved', telnetServer: false, sshServer: false
  }, extra || {});
}
function host(id, hostname, ip, mask, gw, type) {
  return device(id, type || 'pc', hostname, [port('Eth0/0/1', { mode: 'routed', ip, mask, gateway: gw })], { savedConfig: null });
}

function connect(topo, a, ap, b, bp) {
  const A = topo.devices.find((d) => d.id === a), B = topo.devices.find((d) => d.id === b);
  const pa = A.ports.find((p) => p.name === ap), pb = B.ports.find((p) => p.name === bp);
  const c = { id: 'c' + (++n), aDeviceId: A.id, aPortId: pa.id, bDeviceId: B.id, bPortId: pb.id };
  pa.cableId = c.id; pb.cableId = c.id;
  topo.cables.push(c);
  return c;
}

function office() {
  const t = { devices: [], cables: [] };
  const pc1 = host('pc1', 'PC1', '10.0.10.10', 24, '10.0.10.1');
  const pc3 = host('pc3', 'PC3', '10.0.10.11', 24, '10.0.10.1');
  const pc2 = host('pc2', 'PC2', '10.0.20.20', 24, '10.0.20.1');
  const srv = host('srv', 'Server', '192.168.1.10', 24, '192.168.1.1', 'server');
  const sw1 = device('sw1', 'switch', 'SW1', [
    port('GE0/0/1', { vlan: 10, desc: 'to PC1' }), port('GE0/0/2', { vlan: 20, desc: 'to PC2' }), port('GE0/0/3', { vlan: 10, desc: 'to PC3' }),
    port('GE0/0/4', { vlan: 10 }), port('GE0/0/24', { mode: 'trunk', allowedVlans: [10, 20, 30], desc: 'to SW2' })
  ], { vlans: [1, 10, 20, 30] });
  const sw2 = device('sw2', 'switch', 'SW2', [
    port('GE0/0/1', { vlan: 30, desc: 'to R1' }), port('GE0/0/24', { mode: 'trunk', allowedVlans: [10, 20, 30], desc: 'to SW1' })
  ], {
    vlans: [1, 10, 20, 30],
    vlanifs: [
      { vlanId: 10, enabled: true, ip: '10.0.10.1', mask: 24, desc: 'PC-A' },
      { vlanId: 20, enabled: true, ip: '10.0.20.1', mask: 24, desc: 'PC-B' },
      { vlanId: 30, enabled: true, ip: '10.0.30.1', mask: 24, desc: 'uplink' }
    ],
    routes: [{ dest: '0.0.0.0', mask: 0, nextHop: '10.0.30.2' }]
  });
  const r1 = device('r1', 'router', 'R1', [
    port('GE0/0/0', { mode: 'routed', ip: '10.0.30.2', mask: 24, desc: 'to SW2' }),
    port('GE0/0/1', { mode: 'routed', ip: '192.168.1.1', mask: 24, desc: 'to Server' }),
    port('GE0/0/2', { mode: 'routed' })
  ], { routes: [{ dest: '10.0.0.0', mask: 16, nextHop: '10.0.30.1' }] });
  t.devices.push(pc1, pc2, pc3, srv, sw1, sw2, r1);
  connect(t, 'pc1', 'Eth0/0/1', 'sw1', 'GE0/0/1');
  connect(t, 'pc2', 'Eth0/0/1', 'sw1', 'GE0/0/2');
  connect(t, 'pc3', 'Eth0/0/1', 'sw1', 'GE0/0/3');
  connect(t, 'sw1', 'GE0/0/24', 'sw2', 'GE0/0/24');
  connect(t, 'sw2', 'GE0/0/1', 'r1', 'GE0/0/0');
  connect(t, 'r1', 'GE0/0/1', 'srv', 'Eth0/0/1');
  return t;
}

/** 安全配置齐全的版本（体检应 0 问题） */
function hardened() {
  const t = office();
  t.devices.forEach((d) => {
    if (d.type === 'switch' || d.type === 'router') {
      d.ports.forEach((p) => { if (!p.desc) p.desc = 'spare'; });
      d.aaa = { enabled: true, users: [{ name: 'netops', password: 'N3t@ops-2026' }] };
      d.vty = { authMode: 'aaa', protocol: 'ssh', idleTimeout: 10, password: null };
      d.savedConfig = 'cfg-' + d.id;
    }
  });
  return t;
}

const dev = (t, id) => t.devices.find((d) => d.id === id);
const prt = (t, id, name) => dev(t, id).ports.find((p) => p.name === name);

module.exports = { office, hardened, dev, prt, port, device, host, connect };
