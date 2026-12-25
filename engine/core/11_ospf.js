/* 引擎 · OSPF 计算 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ OSPF 计算 ------------------------------ */

  /** 该接口是否被 area 的 network 语句覆盖 */
  function ospfCovers(device, ip, mask) {
    for (const area of device.ospf.areas) {
      for (const n of area.networks) {
        const pfx = n.prefix == null ? wildcardToPrefix(n.wildcard) : n.prefix;
        if (pfx == null) continue;
        // 接口网段需要落在 network 范围内
        if (sameSubnet(n.ip, pfx, ip) && pfx <= mask) return { area: area.areaId, network: n };
      }
    }
    return null;
  }

  /**
   * 两个三层接口是否在**同一个二层域**里 —— 中间可以隔着若干台交换机。
   * ❗以前 OSPF / RIP 的邻接只按「同一根线缆两端」判定，所以两台路由器之间只要隔一台交换机，
   * 邻居就永远建不起来（RIP 学不到路由、OSPF 也没邻居）。这里直接复用它自己的报文投递逻辑
   * （deliverL2）走一遍二层域，能走到对端接口就算邻接 —— 和真实的广播网行为一致。
   */
  function l2Adjacent(devA, ifaceA, devB, ipB) {
    if (!ifaceA || !ipB || !devA || !devB || devA.id === devB.id) return false;
    const starts =
      ifaceA.kind === 'port'
        ? [Net.getPort(devA, ifaceA.portId)].filter(Boolean)
        : devA.ports.filter((p) => !p.shutdown && Net.physUp(p) && portPassesVlan(p, ifaceA.vlanId));
    for (const port of starts) {
      if (!port || port.shutdown || !Net.physUp(port)) continue;
      const domain = egressDomain(devA, port);
      if (!domain) continue;
      const hit = deliverL2(devA, port, domain, ipB);
      if (hit && hit.device && hit.device.id === devB.id) return true;
    }
    return false;
  }

  /** 重新计算全网 OSPF 路由（邻居建立 + SPF 计算） */
  /** 接口是否 silent-interface（华为补全模块记在 dev.xcfg.ospf.silent） */
  function ospfSilent(d, name) {
    const s = (d.xcfg && d.xcfg.ospf && d.xcfg.ospf.silent) || [];
    return s.includes('all') || s.some((x) => String(x).toLowerCase() === String(name).toLowerCase());
  }
  /** 接口 OSPF 开销：ospf cost 配了就用，否则 1（千兆口在默认带宽参考值下就是 1） */
  function ospfIfCost(d, iface) {
    const c = d.xcfg && d.xcfg.ospf && d.xcfg.ospf.ifc && d.xcfg.ospf.ifc[iface.name];
    return c && c.cost ? c.cost : 1;
  }

  function recomputeOspf() {
    // 1) 清理旧 OSPF 路由
    for (const d of Net.devices) {
      d.routes = d.routes.filter((r) => r.proto !== 'OSPF');
      d.ospfNeighbors = [];
      d.ospfActiveIfaces = [];
    }

    // 2) 找出每台设备的 OSPF 活跃接口
    for (const d of Net.devices) {
      if (!d.ospf.enabled) continue;
      if (!d.ospf.routerId) {
        const p = primaryIp(d);
        if (p) d.ospf.routerId = p.ip;
      }
      for (const i of l3Interfaces(d)) {
        const cover = ospfCovers(d, i.ip, i.mask);
        if (cover) d.ospfActiveIfaces.push({ ...i, area: cover.area });
      }
    }

    // 3) 建立邻接关系：二层可达 + 同网段 + 同区域 + 双方 OSPF 启用且接口已通告
    const adj = new Map(); // devId -> [{ peer, myIface, peerIface, area }]
    const addAdj = (a, b, aIf, bIf, area) => {
      if (!adj.has(a.id)) adj.set(a.id, []);
      if (!adj.has(b.id)) adj.set(b.id, []);
      adj.get(a.id).push({ peer: b, myIface: aIf, peerIface: bIf, area });
      adj.get(b.id).push({ peer: a, myIface: bIf, peerIface: aIf, area });
    };

    const stuck = [];
    try { if (typeof window !== 'undefined' && window.NEX_OSPFT) window.NEX_OSPFT.begin(); } catch (e) { /* 无定时器模块 */ }
    const ospfDevs = Net.devices.filter((d) => d.ospf && d.ospf.enabled && (d.ospfActiveIfaces || []).length);
    for (let i = 0; i < ospfDevs.length; i++) {
      for (let j = i + 1; j < ospfDevs.length; j++) {
        const a = ospfDevs[i];
        const b = ospfDevs[j];
        for (const aIf of a.ospfActiveIfaces) {
          for (const bIf of b.ospfActiveIfaces) {
            if (String(aIf.area) !== String(bIf.area)) continue;
            if (!sameSubnet(aIf.ip, aIf.mask, bIf.ip) || !sameSubnet(bIf.ip, bIf.mask, aIf.ip)) continue;
            // 二层可达即可（中间可以隔着交换机），不再要求「同一根线缆两端」
            if (!l2Adjacent(a, aIf, b, bIf.ip)) continue;
            // silent-interface：照样通告这个网段，但不发 Hello、不建邻居
            if (ospfSilent(a, aIf.name) || ospfSilent(b, bIf.name)) continue;
            // R14：Hello / Dead 间隔、认证、区域类型不一致 → 邻居起不来；MTU 检查不一致 → 卡在 ExStart（ospf_timers.js 判定）
            const OT = typeof window !== 'undefined' && window.NEX_OSPFT;
            const mm = OT ? OT.check(a, aIf, b, bIf) : null;
            if (mm) { stuck.push({ a, b, aIf, bIf, mm }); continue; }
            addAdj(a, b, aIf, bIf, aIf.area);
          }
        }
      }
    }

    // 4) 收集每台设备的直连网段（LSA）
    const subnets = new Map(); // devId -> [{network, mask, area}]
    for (const d of Net.devices) {
      const list = [];
      for (const i of d.ospfActiveIfaces || []) {
        // 末梢开销 = 通告该网段那台设备在这个接口上的开销（RFC 2328 stub link metric）；LoopBack 华为 0、思科 1
        const stub = /^(LoopBack|Loopback)/.test(String(i.name || '')) ? (d.cisco ? 1 : 0) : ospfIfCost(d, i);
        list.push({ network: networkOf(i.ip, i.mask), mask: i.mask, area: i.area, stub });
      }
      subnets.set(d.id, list);
    }

    // 5) SPF：BFS 学习远端网段。
    //    多区域的关键：链路只存在于同一区域内，**跨区域必须在骨干区域（area 0）上转折**。
    //    所以这里的 BFS 节点是「设备 × 区域」而不是设备本身：
    //      · 同区域邻居 → 正常扩散；
    //      · 同一台设备内部 area0 ↔ areaX 的转折 = ABR 注入区域间路由，只有「有接口在 area 0」才允许；
    //      · 两个非骨干区域直接互注 → 真实 OSPF 不允许，这里也不允许（软考常考）。
    const areaKey = (a) => (String(a) === '0' || String(a) === '0.0.0.0' ? '0' : String(a));
    const areasOf = (d) => [...new Set((d.ospfActiveIfaces || []).map((i) => areaKey(i.area)))];
    const isAbr = (d) => areasOf(d).indexOf('0') >= 0 && areasOf(d).length > 1;

    for (const d of Net.devices) {
      if (!d.ospf.enabled) continue;
      const mine = subnets.get(d.id) || [];
      const visited = new Set();
      const queue = [];
      const learned = new Map(); // network/mask -> route
      for (const a of areasOf(d)) {
        queue.push({ dev: d, area: a, nextHop: null, cost: 0, firstIface: null });
      }

      // Dijkstra：每次取开销最小的节点（接口开销可以用 ospf cost 改）
      while (queue.length) {
        let bi = 0;
        for (let qi = 1; qi < queue.length; qi++) if (queue[qi].cost < queue[bi].cost) bi = qi;
        const cur = queue.splice(bi, 1)[0];
        const ck = cur.dev.id + '@' + cur.area;
        if (visited.has(ck)) continue;
        visited.add(ck);
        // 学到「当前节点」的直连网段（只学属于这个区域的接口）
        if (cur.nextHop) {
          for (const s of subnets.get(cur.dev.id) || []) {
            if (areaKey(s.area) !== cur.area) continue;
            if (mine.some((x) => x.network === s.network && x.mask === s.mask)) continue;
            const key = `${s.network}/${s.mask}`;
            const old = learned.get(key);
            const tot = cur.cost + (s.stub || 0);
            if (old && old.cost <= tot) continue;
            learned.set(key, {
              dest: s.network,
              mask: s.mask,
              nextHop: cur.nextHop,
              proto: 'OSPF',
              pre: 10,
              cost: tot,
              ifaceName: cur.firstIface ? cur.firstIface.name : null,
              area: s.area
            });
          }
        }
        // 同区域邻居
        for (const n of adj.get(cur.dev.id) || []) {
          if (areaKey(n.area) !== cur.area) continue;
          const k = n.peer.id + '@' + cur.area;
          if (visited.has(k)) continue;
          queue.push({
            dev: n.peer,
            area: cur.area,
            nextHop: cur.nextHop || n.peerIface.ip,
            cost: cur.cost + ospfIfCost(cur.dev, n.myIface),
            firstIface: cur.firstIface || n.myIface
          });
        }
        // ABR 转折：同一台设备内部换区域（必须有接口在 area 0）
        if (isAbr(cur.dev)) {
          for (const a2 of areasOf(cur.dev)) {
            if (a2 === cur.area) continue;
            const k = cur.dev.id + '@' + a2;
            if (visited.has(k)) continue;
            queue.push({ dev: cur.dev, area: a2, nextHop: cur.nextHop, cost: cur.cost, firstIface: cur.firstIface });
          }
        }
      }

      // 6) 回写邻居表（用于 display ospf peer）
      d.ospfNeighbors = (adj.get(d.id) || []).map((n) => ({
        routerId: n.peer.ospf.routerId || '0.0.0.0',
        address: n.peerIface.ip,
        iface: n.myIface.name,
        state: 'Full',
        area: n.area,
        priority: 1
      }));
      // 卡在 ExStart 的邻居（MTU 不一致）：能看到对方，不交换 LSDB、不算路由
      for (const st of stuck) {
        if (!st.mm.state) continue;
        const mine = st.a === d ? { peer: st.b, my: st.aIf, pf: st.bIf } : st.b === d ? { peer: st.a, my: st.bIf, pf: st.aIf } : null;
        if (mine) d.ospfNeighbors.push({ routerId: mine.peer.ospf.routerId || '0.0.0.0', address: mine.pf.ip, iface: mine.my.name, state: st.mm.state, area: mine.my.area, priority: 1 });
      }

      for (const r of learned.values()) d.routes.push(r);
    }
    try { const OT = typeof window !== 'undefined' && window.NEX_OSPFT; if (OT) OT.after(stuck); } catch (e) { /* 定时器模块出错不影响路由 */ }
  }

  /**
   * OSPF 邻居起不来时逐条链路找出原因（display ospf peer 没邻居时输出）。
   * 教学里「OSPF 配好了却看不到邻居」绝大多数就是下面这几种，直接把原因写出来最有价值。
   */
  /**
   * 邻居起不来时逐条链路找原因（display ospf peer / display rip neighbor 没邻居时输出）。
   * 按「二层可达」找对端 —— 中间隔着交换机也能查出来，和邻接判定用的是同一套逻辑。
   */
  function peerDiag(device, proto) {
    const isOspf = proto === 'ospf';
    const label = isOspf ? 'OSPF' : 'RIP';
    const st = isOspf ? device.ospf : device.rip;
    const activeKey = isOspf ? 'ospfActiveIfaces' : 'ripActiveIfaces';
    const out = [];
    if (!st || !st.enabled) {
      out.push(isOspf ? '本机没有启用 OSPF（先 ospf 1，再进 area 0 用 network 通告网段）' : '本机没有启用 RIP（先 rip 1，再 network 通告网段）');
      return out;
    }
    const ifaces = l3Interfaces(device);
    if (!ifaces.length) {
      out.push('本机没有已配置 IP 的三层接口（路由口 ip address / Vlanif ip address 都要配）');
      return out;
    }
    const active = device[activeKey] || [];
    if (!active.length) {
      out.push(
        isOspf
          ? '没有任何接口被 network 通告 —— 检查 network 的网段与反掩码是否覆盖接口地址'
          : '没有任何接口被 network 通告 —— RIP 的 network 只写网段时按主类匹配（192.168.x.0 → /24，10.x → /8）'
      );
    }
    for (const i of ifaces) {
      if (!active.some((a) => a.name === i.name)) out.push(`接口 ${i.name}(${i.ip}/${i.mask}) 没有被任何 network 语句通告`);
    }
    if (!active.length) return out;

    for (const own of active) {
      let sawLink = false;
      for (const peer of Net.devices) {
        if (peer.id === device.id) continue;
        if (isHost(peer)) continue; // PC 不会跑动态路由，别当成邻居候选
        for (const pIf of l3Interfaces(peer)) {
          if (!l2Adjacent(device, own, peer, pIf.ip)) continue;
          sawLink = true;
          const where = `${own.name}(${own.ip}) ↔ ${peer.hostname} ${pIf.name}(${pIf.ip})`;
          const pSt = isOspf ? peer.ospf : peer.rip;
          if (!pSt || !pSt.enabled) {
            out.push(`${where}：对端没有启用 ${label}`);
            continue;
          }
          // silent-interface 的接口不会出现在 activeIfaces 里，得先说清楚，不能笼统报「没被通告」
          const pSilent = !isOspf && peer.rip ? peer.rip.silent || [] : [];
          if (pSilent.includes('all') || pSilent.includes(pIf.name)) {
            out.push(`${where}：对端把 ${pIf.name} 配成了 silent-interface（只收不发），不会向本机发送路由`);
            continue;
          }
          const pActive = (peer[activeKey] || []).find((x) => x.name === pIf.name && x.ip === pIf.ip);
          if (!pActive) {
            out.push(`${where}：对端接口没被它的 network 通告`);
            continue;
          }
          if (!isOspf && (peer.rip.version || 1) !== (st.version || 1)) {
            out.push(
              `${where}：两端 RIP 版本不一致（本机 v${st.version || 1} / 对端 v${peer.rip.version || 1}）` +
                ' —— v1 与 v2 的报文互不兼容，两端必须都配 version 2（或都不配）'
            );
            continue;
          }
          if (!sameSubnet(own.ip, own.mask, pIf.ip) || !sameSubnet(pIf.ip, pIf.mask, own.ip)) {
            out.push(`${where}：两端地址不在同一网段或掩码不一致`);
            continue;
          }
          if (isOspf && String(pActive.area) !== String(own.area)) {
            out.push(`${where}：两端区域不同（${fmtArea(own.area)} / ${fmtArea(pActive.area)}）`);
            continue;
          }
          out.push(`${where}：参数一致，报文却过不去（检查端口 shutdown / VLAN 划分 / Trunk 放行）`);
        }
      }
      if (!sawLink) out.push(`接口 ${own.name}(${own.ip}) 这一侧没有可达的对端三层接口（接线？两端端口是否同一 VLAN / Trunk 是否放行？）`);
    }
    return out;
  }

  function ospfPeerDiag(device) {
    return peerDiag(device, 'ospf');
  }

  function ripPeerDiag(device) {
    return peerDiag(device, 'rip');
  }
