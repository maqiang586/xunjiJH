/* 引擎 · STP 计算 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ STP 计算 ------------------------------ */

  /** 简化 STP：按 (优先级, MAC) 选根，生成树上的端口 Forwarding，其余 Discarding */
  function recomputeStp() {
    for (const d of Net.devices) {
      d.stpState = { rootId: null, isRoot: false, portRole: {} };
    }
    const switches = Net.devices.filter((d) => d.type === 'switch');
    if (!switches.length) return;

    // BPDU 保护（VRP 手册 stp bpdu-protection）：边缘口收到对端交换机的 BPDU 就被 error-down，不再转发；
    // 对端是终端（PC/服务器/路由器）不发 BPDU，不受影响。只置运行态标记，不改配置。
    for (const sw of switches) {
      for (const p of sw.ports) {
        const prot = (sw.stp && sw.stp.bpduProtection) || p.bpduProtect;
        const peer = Net.physUp(p) && !p.shutdown ? Net.peerOf(sw, p) : null;
        const was = !!p.errDown;
        p.errDown = !!(prot && p.stpEdged && peer && peer.device && peer.device.type === 'switch' && peer.port && peer.port.mode !== 'routed');
        if (p.errDown && !was && Array.isArray(sw.logs)) {
          sw.logs.push({ t: `%${new Date().toISOString().slice(0, 10)} ${sw.hostname} MSTP/4/BPDU_PROTECTION: This edged-port ${p.name} that enabled BPDU-Protection will be shutdown, because it received BPDU packet!`, c: 'warn' });
        }
      }
    }

    // 收集所有 VLAN 域
    const vlans = new Set();
    for (const sw of switches) for (const p of sw.ports) if (p.mode !== 'routed') vlans.add(portVlan(p));
    for (const sw of switches) for (const vi of sw.vlanifs) vlans.add(vi.vlanId);

    for (const vlan of vlans) {
      const members = switches.filter((sw) => sw.ports.some((p) => !p.shutdown && !p.errDown && p.cableId && portPassesVlan(p, vlan)));
      if (members.length < 1) continue;

      // 每台交换机在该 VLAN 的角色
      const swOf = new Map(members.map((m) => [m.id, m]));
      const bridgeId = (sw) => `${String(sw.stp.priority).padStart(5, '0')}.${macOf(sw)}`;
      const root = members.slice().sort((a, b) => (bridgeId(a) < bridgeId(b) ? -1 : 1))[0];

      // 在 VLAN 内做连通图（仅交换机之间）
      const adjL = new Map();
      for (const m of members) adjL.set(m.id, []);
      for (const m of members) {
        for (const p of m.ports) {
          if (p.shutdown || p.errDown || !p.cableId || !portPassesVlan(p, vlan)) continue;
          const peer = Net.peerOf(m, p);
          if (!peer || !peer.device || peer.device.type !== 'switch') continue;
          if (!portPassesVlan(peer.port, vlan)) continue;
          adjL.get(m.id).push({ portId: p.id, peerId: peer.device.id, peerPortId: peer.port.id });
        }
      }

      // 按 802.1D/802.1w 标准算端口角色（VRP / Comware 一致）：
      // 根路径开销用端口缺省开销（dot1t：GE 20000、10GE 2000、FE 200000）；
      // 根端口 = (到根开销, 对端桥 ID, 对端端口号) 最小的口；每条链路上 (到根开销, 桥 ID, 端口号) 小的一端为指定口，另一端不是根端口就是替代口（阻塞）。
      const pcost = (p) => /^(XGigabit|10GE|Ten-Gigabit)/i.test(p.name) ? 2000 : /^(GigabitEthernet|GE)/i.test(p.name) ? 20000 : /^(Eth-Trunk|Bridge-Aggregation)/i.test(p.name) ? 10000 : 200000;
      const pidx = (d, pid) => d.ports.findIndex((x) => x.id === pid);
      const dist = new Map([[root.id, 0]]);
      for (let changed = true, guard = 0; changed && guard < 64; guard++) {
        changed = false;
        for (const m of members) for (const e of adjL.get(m.id) || []) {
          if (!dist.has(e.peerId)) continue;
          const c = dist.get(e.peerId) + pcost(m.ports.find((x) => x.id === e.portId));
          if (m.id !== root.id && (!dist.has(m.id) || c < dist.get(m.id))) { dist.set(m.id, c); changed = true; }
        }
      }
      const rootPort = new Map();
      for (const m of members) {
        if (m.id === root.id || !dist.has(m.id)) continue;
        let best = null;
        for (const e of adjL.get(m.id) || []) {
          const pd = swOf.get(e.peerId); if (!pd || !dist.has(e.peerId)) continue;
          const key = [dist.get(e.peerId) + pcost(m.ports.find((x) => x.id === e.portId)), bridgeId(pd), pidx(pd, e.peerPortId), pidx(m, e.portId)];
          if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && (key[1] < best.key[1] || (key[1] === best.key[1] && (key[2] < best.key[2] || (key[2] === best.key[2] && key[3] < best.key[3])))))) best = { key, portId: e.portId };
        }
        if (best) rootPort.set(m.id, best.portId);
      }
      const better = (x, y) => x[0] < y[0] || (x[0] === y[0] && (x[1] < y[1] || (x[1] === y[1] && x[2] < y[2])));
      const segRole = new Map(); // "devId:portId" → 'designated' | 'root' | 'alternate'
      for (const m of members) for (const e of adjL.get(m.id) || []) {
        const pd = swOf.get(e.peerId); if (!pd) continue;
        const me = [dist.has(m.id) ? dist.get(m.id) : Infinity, bridgeId(m), pidx(m, e.portId)];
        const him = [dist.has(pd.id) ? dist.get(pd.id) : Infinity, bridgeId(pd), pidx(pd, e.peerPortId)];
        const k = `${m.id}:${e.portId}`;
        if (better(me, him)) segRole.set(k, 'designated');
        else segRole.set(k, rootPort.get(m.id) === e.portId ? 'root' : 'alternate');
      }

      for (const m of members) {
        m.stpState.rootId = bridgeId(root);
        m.stpState.isRoot = m.id === root.id;
        for (const p of m.ports) {
          if (p.mode === 'routed') continue;
          if (!p.cableId) {
            m.stpState.portRole[p.id] = portPassesVlan(p, vlan) ? 'root/designated' : 'disabled';
            continue;
          }
          if (!portPassesVlan(p, vlan)) {
            m.stpState.portRole[p.id] = 'disabled';
            continue;
          }
          // 接终端 / 路由器的口：没有对端 BPDU，就是指定口
          m.stpState.portRole[p.id] = segRole.get(`${m.id}:${p.id}`) || 'designated';
        }
      }
    }
  }

  function macOf(dev) {
    if (!dev._mac) dev._mac = randomMac();
    return dev._mac;
  }
