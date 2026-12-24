/* 华为命令行 · display ospf interface —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------ display ospf interface ------------------------ */

  /** 接口的 OSPF 参数（ospf cost / dr-priority 记在 xcfg.ospf.ifc 里） */
  function ospfIfx(dev, name) { return (dev.xcfg && dev.xcfg.ospf && dev.xcfg.ospf.ifc && dev.xcfg.ospf.ifc[name]) || {}; }
  /** OSPF 接口开销：配了 ospf cost 用配的；否则 带宽参考值 100 Mbit/s ÷ 接口带宽，最小 1（VRP 缺省 bandwidth-reference 100） */
  function ospfIfCost(dev, name) {
    const x = ospfIfx(dev, name);
    if (x.cost) return x.cost;
    if (/^LoopBack/i.test(name)) return 0;
    const bw = /^(XGigabit|10GE)/i.test(name) ? 10000 : /^(GigabitEthernet|GE|Vlanif|Eth-Trunk)/i.test(name) ? 1000 : 100;
    return Math.max(1, Math.floor(100 / bw));
  }
  /** DR / BDR 选举（RFC 2328 9.4）：优先级高者当选，相同比 Router ID；优先级 0 不参选。返回 { dr, bdr, me } */
  function ospfDrInfo(dev, iface) {
    const me = { ip: iface.ip, rid: dev.ospf.routerId || '0.0.0.0', pri: ospfIfx(dev, iface.name).drPrio != null ? ospfIfx(dev, iface.name).drPrio : 1 };
    const cands = [me];
    for (const n of dev.ospfNeighbors || []) {
      if (n.iface !== iface.name) continue;
      const pd = E.Net.devices.find((d) => d.ospf && d.ospf.routerId === n.routerId);
      const pi = pd && (pd.ospfActiveIfaces || []).find((i) => i.ip === n.address);
      const pri = pd && pi && ospfIfx(pd, pi.name).drPrio != null ? ospfIfx(pd, pi.name).drPrio : (n.priority != null ? n.priority : 1);
      cands.push({ ip: n.address, rid: n.routerId, pri });
    }
    const el = cands.filter((c) => c.pri > 0).sort((x, y) => y.pri - x.pri || E.ipToInt(y.rid) - E.ipToInt(x.rid));
    return { dr: el[0] || null, bdr: el[1] || null, me };
  }
  /** 接口状态：DR / BDR / DROther；LoopBack 为 P-2-P（VRP display ospf interface 样例） */
  function ospfIfaceState(dev, iface) {
    if (/^LoopBack/i.test(iface.name)) return 'P-2-P';
    if (ospfIfx(dev, iface.name).netType === 'p2p') return 'P-2-P';
    const d = ospfDrInfo(dev, iface);
    return d.dr === d.me ? 'DR' : d.bdr === d.me ? 'BDR' : 'DROther';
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
          ' ' + padEnd(i.ip, 17) + padEnd(ospfIfaceState(dev, i), 9) + padEnd(ospfIfCost(dev, i.name), 6) + padEnd(/^LoopBack/i.test(i.name) || ospfIfx(dev, i.name).netType === 'p2p' ? 'P2P' : 'Broadcast', 11) + padEnd(1500, 6) + i.name
        );
      }
    }
    if (dev.ospfNeighbors && dev.ospfNeighbors.length) {
      out.push('');
      out.push(` Neighbor Count is ${dev.ospfNeighbors.length}`);
    }
    return out;
  }
