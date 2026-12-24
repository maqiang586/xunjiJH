/* 引擎 · DHCP —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ DHCP ------------------------------ */

  /** 在 PC 所在二层域里寻找可用的 DHCP 服务器设备与地址池 */
  /** 中继设备在这个二层域里的网关接口（配了 dhcp select relay 且填了 server-ip） */
  function relayIfacesOf(device, domain, vlan) {
    const out = [];
    for (const vi of device.vlanifs) {
      if (!vi.enabled || !vi.ip) continue;
      if (domain.type === VLAN_DOMAIN && vi.vlanId !== vlan) continue;
      const rl = vi.dhcpRelay;
      if (rl && rl.enabled && (rl.servers || []).length) {
        out.push({ name: `Vlanif${vi.vlanId}`, ip: vi.ip, mask: vi.mask, servers: rl.servers });
      }
    }
    if (domain.type === P2P_DOMAIN) {
      for (const p of device.ports) {
        if (p.mode !== 'routed' || !p.ip) continue;
        const rl = p.dhcpRelay;
        if (rl && rl.enabled && (rl.servers || []).length) {
          out.push({ name: p.name, ip: p.ip, mask: p.mask, servers: rl.servers });
        }
      }
    }
    return out;
  }

  /**
   * 按中继配置找真正的 DHCP 服务器。
   * 三个前提缺一不可，和真机一致：
   *   ① 中继设备到 server-ip 可达；② 服务器开了 DHCP 且有匹配「客户端网段」的地址池；
   *   ③ 服务器有回程路由（否则请求能到、回应回不来，一样拿不到地址）。
   */
  function resolveRelayedServer(relayDev, relay, domain, vlan) {
    for (const sip of relay.servers) {
      if (routeLookup(relayDev, sip).type === 'none') continue;
      const server = Net.devices.find(
        (d) => d.ports.some((x) => x.ip === sip) || d.vlanifs.some((v) => v.enabled && v.ip === sip)
      );
      if (!server || !server.dhcp || !server.dhcp.enabled) continue;
      const pool = (server.dhcp.pools || []).find(
        (pl) => pl.network && pl.mask != null && sameSubnet(relay.ip, relay.mask, pl.network)
      );
      if (!pool) continue;
      const backOk = routeLookup(server, relay.ip).type !== 'none';
      return { server, pool, vlan, relayed: true, relayDev, relayIface: relay.name, relayIp: sip, backOk };
    }
    return null;
  }

  function findDhcpServer(pc) {
    const port = pc.ports.find((p) => p.cableId);
    if (!port) return null;
    const peer = Net.peerOf(pc, port);
    if (!peer || !peer.device) return null;
    const switchDev = peer.device;

    let domain;
    if (switchDev.type === 'switch' && peer.port.mode !== 'routed') {
      domain = { type: VLAN_DOMAIN, vlan: portVlan(peer.port) };
    } else {
      domain = { type: P2P_DOMAIN };
    }
    const vlan = domain.type === VLAN_DOMAIN ? domain.vlan : 1;

    const visited = new Set([pc.id]);
    const q = [switchDev];
    visited.add(switchDev.id);
    while (q.length) {
      const d = q.shift();
      if (d.dhcp.enabled) {
        // 服务接口：已开启 dhcp select global 的 Vlanif 或路由口
        const serving = [
          ...d.vlanifs.filter((v) => v.enabled && v.ip && v.dhcpSelect && (domain.type !== VLAN_DOMAIN || d !== switchDev && d.type !== 'switch' || v.vlanId === vlan)).map((v) => ({ ip: v.ip, mask: v.mask })),
          ...d.ports.filter((p) => p.mode === 'routed' && p.ip && p.dhcpSelect).map((p) => ({ ip: p.ip, mask: p.mask }))
        ];
        const pool = d.dhcp.pools.find(
          (pl) => pl.network && pl.mask != null && serving.some((s) => sameSubnet(s.ip, s.mask, pl.network))
        );
        if (pool) return { server: d, pool, vlan };

        // 本地没池子，看看这台设备是不是 DHCP 中继
        for (const rl of relayIfacesOf(d, domain, vlan)) {
          const hit = resolveRelayedServer(d, rl, domain, vlan);
          if (hit) return hit;
        }
      }
      // 继续在同 VLAN 内扩散
      for (const p of d.ports) {
        if (p.shutdown || !p.cableId) continue;
        if (d.type === 'switch' && !portPassesVlan(p, vlan)) continue;
        const np = Net.peerOf(d, p);
        if (!np || !np.device || visited.has(np.device.id)) continue;
        if (isHost(np.device)) continue;
        visited.add(np.device.id);
        q.push(np.device);
      }
    }
    return null;
  }

  /** 地址池内分配一个可用 IP */
  function allocateFromPool(server, pool, excludeIps) {
    if (!pool.network || pool.mask == null) return null;
    const prefix = pool.mask;
    const size = prefix >= 31 ? 2 : Math.pow(2, 32 - prefix);
    const base = ipToInt(pool.network);
    const used = new Set();
    (excludeIps || []).forEach((i) => used.add(i));
    // excluded-ip-address 支持「起 止」范围（VRP 命令参考）
    (pool.excluded || []).forEach((e) => {
      const [a, b] = String(e).split(/\s+/);
      if (!b) { used.add(a); return; }
      for (let v = ipToInt(a); v <= ipToInt(b) && v - ipToInt(a) < 65536; v++) used.add(intToIp(v >>> 0));
    });
    if (pool.gateway) used.add(pool.gateway);
    // 真机分配前会探测地址冲突：网络里已被设备占用的地址不发
    for (const d of Net.devices) {
      for (const p of d.ports || []) if (p.ip && !p.dhcp) used.add(p.ip); // DHCP 客户端的地址归租约管，不算冲突
      for (const vi of d.vlanifs || []) if (vi.ip) used.add(vi.ip);
    }
    // VRP 地址池从高地址往低分配（eNSP / 真机常见第一台拿到 .254）
    for (let i = Math.min(size - 2, 254); i >= 1; i--) {
      const ip = intToIp((base + i) >>> 0);
      if (used.has(ip)) continue;
      return ip;
    }
    return null;
  }
