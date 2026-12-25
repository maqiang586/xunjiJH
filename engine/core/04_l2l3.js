/* 引擎 · 二层 / 三层转发模型 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ======================== 二层 / 三层转发模型 ======================== */

  const VLAN_DOMAIN = 'vlan';
  const P2P_DOMAIN = 'p2p';

  /** 判断某端口在给定 VLAN 域下能否通行（作为二层口） */
  function portPassesVlan(port, vlanId) {
    if (!port || port.shutdown || port.errDown) return false;
    if (port.mode === 'routed') return false;
    if (port.mode === 'access') return port.vlan === vlanId;
    if (port.mode === 'trunk' || port.mode === 'hybrid') {
      if (port.allowedVlans === 'all') return true;
      return Array.isArray(port.allowedVlans) && port.allowedVlans.includes(vlanId);
    }
    return false;
  }

  /** 端口的缺省 VLAN（access / hybrid 用） */
  function portVlan(port) {
    return port.vlan == null ? 1 : port.vlan;
  }

  /**
   * 计算某个出接口把报文送到对端时，所在的二层域。
   * 返回 { type:'vlan', vlan } 或 { type:'p2p' }
   */
  function egressDomain(device, port) {
    if (!port) return null;
    if (port.mode === 'routed') {
      // 路由口：若对端是交换机的二层口，则实际落在对端所属 VLAN 里
      const peer = Net.peerOf(device, port);
      if (peer && peer.port && peer.device.type === 'switch' && peer.port.mode !== 'routed') {
        return { type: VLAN_DOMAIN, vlan: portVlan(peer.port) };
      }
      return { type: P2P_DOMAIN };
    }
    return { type: VLAN_DOMAIN, vlan: portVlan(port) };
  }

  /**
   * 从 (device, port) 出发，在二层域内做 BFS，寻找「拥有 targetIp 三层地址」的设备。
   * 返回 { device, path:[devId...], reason } 或 null
   */
  function deliverL2(device, port, domain, targetIp, aclCtx, family) {
    // family === 'v6' 时按 IPv6 地址判断「谁拥有这个地址」，其余逻辑（BFS / VLAN / ACL）完全复用
    const owns = family === 'v6' ? ownsIpInDomain6 : ownsIpInDomain;
    const visited = new Set([device.id]);
    // 队列元素：{ device, path, ingressPortId }
    const queue = [{ device, path: [device.id], ingressPortId: null }];

    // 起点设备自身是否拥有该 IP（例如本地 Vlanif）
    if (owns(device, domain, targetIp, port.id)) {
      return { device, path: [device.id], ingressPortId: null };
    }

    while (queue.length) {
      const cur = queue.shift();
      for (const p of cur.device.ports) {
        if (p.shutdown || !p.cableId) continue;
        // 聚合成员口：两端 LACP / PAgP 模式配不上时不成组、不转发（cisco_plus.js 的 NEX_AGG）
        if (p.trunkId != null && global.NEX_AGG && !global.NEX_AGG.memberUp(cur.device, p)) continue;

        // 起点只允许从指定端口出发（该端口的域已由 egressDomain 判定，无需再校验）
        const isFirst = cur.device.id === device.id;
        if (isFirst) {
          if (p.id !== port.id) continue;
        } else if (domain.type === VLAN_DOMAIN) {
          if (cur.device.type !== 'pc' && !portPassesVlan(p, domain.vlan)) continue;
        }

        const peer = Net.peerOf(cur.device, p);
        if (!peer || !peer.device || !peer.port) continue;
        if (Net.cableBroken(peer.cable)) continue; // R19：连线故障，链路物理断开
        if (visited.has(peer.device.id)) continue;

        // 对端端口必须也能承载该域（对端是路由口/PC 时表示二层段在此终结，允许进入）
        const peerIsL3End = peer.port.mode === 'routed' || isHost(peer.device);
        if (domain.type === VLAN_DOMAIN && !peerIsL3End) {
          if (!portPassesVlan(peer.port, domain.vlan)) continue;
        }
        if (domain.type === P2P_DOMAIN && !peerIsL3End) {
          // 点到点域只走路由口/主机口
          if (peer.port.mode !== 'routed' && peer.device.type !== 'pc') continue;
        }

        visited.add(peer.device.id);
        const path = [...cur.path, peer.device.id];

        // 报文经过的每一台设备都要检查入接口绑定的 ACL
        if (aclCtx && aclCtx.srcIp && family !== 'v6') {
          const dv = domain.type === VLAN_DOMAIN ? domain.vlan : null;
          const deny = checkAcl(peer.device, aclCtx.srcIp, aclCtx.dstIp, peer.port.id, dv);
          if (deny) return { denied: deny, path };
        }

        if (owns(peer.device, domain, targetIp, peer.port.id)) {
          return {
            device: peer.device,
            path,
            ingressPortId: peer.port.id,
            ingressVlanId: domain.type === VLAN_DOMAIN ? domain.vlan : null
          };
        }
        queue.push({ device: peer.device, path, ingressPortId: peer.port.id });
      }
    }
    return null;
  }
