/* 华为命令行 · display ospf interface —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------ display ospf interface ------------------------ */

  /** 按 OSPF 的 DR 选举规则（网段内最高接口 IP 当选）判断接口状态 */
  function ospfIfaceState(dev, iface) {
    let best = iface.ip;
    for (const cable of E.Net.cables) {
      if (cable.aDeviceId !== dev.id && cable.bDeviceId !== dev.id) continue;
      const otherId = cable.aDeviceId === dev.id ? cable.bDeviceId : cable.aDeviceId;
      const other = E.Net.getDevice(otherId);
      if (!other || !other.ospf || !other.ospf.enabled) continue;
      for (const oi of other.ospfActiveIfaces || []) {
        if (!E.sameSubnet(iface.ip, iface.mask, oi.ip)) continue;
        if (E.ipToInt(oi.ip) > E.ipToInt(best)) best = oi.ip;
      }
    }
    return best === iface.ip ? 'DR' : 'DROther';
  }

  function cmdDisplayOspfInterface(dev) {
    if (!dev.ospf.enabled) return ['Error: OSPF is not enabled.'];
    E.recomputeOspf();
    const list = dev.ospfActiveIfaces || [];
    const out = [`OSPF Process ${dev.ospf.pid || 1} with Router ID ${dev.ospf.routerId || '0.0.0.0'}`];
    if (!list.length) {
      out.push(' No OSPF interface is up.');
      return out;
    }
    const byArea = new Map();
    for (const i of list) {
      const k = String(i.area);
      if (!byArea.has(k)) byArea.set(k, []);
      byArea.get(k).push(i);
    }
    for (const [area, ifs] of byArea) {
      out.push(' Interfaces');
      out.push(` Area: ${area}          (MPLS TE not enabled)`);
      out.push(' IP Address       State    Cost  Type       MTU   Interface');
      for (const i of ifs) {
        out.push(
          ' ' + padEnd(i.ip, 17) + padEnd(ospfIfaceState(dev, i), 9) + padEnd(1, 6) + padEnd('Broadcast', 11) + padEnd(1500, 6) + i.name
        );
      }
    }
    if (dev.ospfNeighbors && dev.ospfNeighbors.length) {
      out.push('');
      out.push(` Neighbor Count is ${dev.ospfNeighbors.length}`);
    }
    return out;
  }
