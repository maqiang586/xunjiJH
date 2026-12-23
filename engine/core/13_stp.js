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

    // 收集所有 VLAN 域
    const vlans = new Set();
    for (const sw of switches) for (const p of sw.ports) if (p.mode !== 'routed') vlans.add(portVlan(p));
    for (const sw of switches) for (const vi of sw.vlanifs) vlans.add(vi.vlanId);

    for (const vlan of vlans) {
      const members = switches.filter((sw) => sw.ports.some((p) => !p.shutdown && p.cableId && portPassesVlan(p, vlan)));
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
          if (p.shutdown || !p.cableId || !portPassesVlan(p, vlan)) continue;
          const peer = Net.peerOf(m, p);
          if (!peer || !peer.device || peer.device.type !== 'switch') continue;
          if (!portPassesVlan(peer.port, vlan)) continue;
          adjL.get(m.id).push({ portId: p.id, peerId: peer.device.id, peerPortId: peer.port.id });
        }
      }

      // 从根做 BFS 生成树
      const inTree = new Set(); // "devId:portId"
      const visited = new Set([root.id]);
      const q = [root.id];
      while (q.length) {
        const cur = q.shift();
        for (const e of adjL.get(cur) || []) {
          if (visited.has(e.peerId)) continue;
          visited.add(e.peerId);
          inTree.add(`${cur}:${e.portId}`);
          inTree.add(`${e.peerId}:${e.peerPortId}`);
          q.push(e.peerId);
        }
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
          m.stpState.portRole[p.id] = inTree.has(`${m.id}:${p.id}`) ? (m.stpState.isRoot ? 'designated' : 'root') : 'alternate';
        }
        // 根桥端口统一为 designated
        if (m.stpState.isRoot) {
          for (const p of m.ports) if (m.stpState.portRole[p.id] === 'root') m.stpState.portRole[p.id] = 'designated';
        }
      }
    }
  }

  function macOf(dev) {
    if (!dev._mac) dev._mac = randomMac();
    return dev._mac;
  }
