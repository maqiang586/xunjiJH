/* 引擎 · VRRP —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ VRRP ------------------------------ */

  /**
   * VRRP（虚拟路由器冗余协议）：多台路由器共用一个虚拟 IP 作网关，Master 应答 ARP、转发报文，
   * Master 失效后 Backup 按优先级接管。真机上还有抢占延时、认证、跟踪接口，这里保留
   * **优先级 + 抢占 + 接口状态** 三件事 —— 恰好是考题里真正会问的部分。
   */

  /** VRRP 组绑定的接口信息：{ kind, ip, mask, up, vlanId?/portId? }，拿不到返回 null */
  function vrrpIface(dev, g) {
    if (g.vlanifId) {
      const vi = (dev.vlanifs || []).find((x) => x.id === g.vlanifId);
      if (!vi || !vi.enabled || !vi.ip) return null;
      return { kind: 'vlanif', ip: vi.ip, mask: vi.mask, vlanId: vi.vlanId, up: true };
    }
    const p = (dev.ports || []).find((x) => x.id === g.portId);
    if (!p || !p.ip || p.mask == null) return null;
    return { kind: 'port', name: p.name, ip: p.ip, mask: p.mask, portId: p.id, up: !p.shutdown && Net.physUp(p) };
  }

  function vrrpIfaceUp(dev, g) {
    const i = vrrpIface(dev, g);
    return !!(i && i.up);
  }

  /** 参选同一虚拟 IP 的所有设备（同 vrid + 同虚拟地址 + 接口 up） */
  function vrrpMembers(g) {
    const out = [];
    for (const d of Net.devices) {
      for (const x of d.vrrp || []) {
        if (x.vrid !== g.vrid || x.virtualIp !== g.virtualIp) continue;
        if (!vrrpIfaceUp(d, x)) continue;
        const i = vrrpIface(d, x);
        // 接口地址必须和虚拟地址同网段，否则这个组根本不可能生效
        if (!sameSubnet(i.ip, i.mask, g.virtualIp)) continue;
        out.push({ dev: d, g: x, iface: i });
      }
    }
    return out;
  }

  /** 选 Master：优先级高者胜（默认 100），相同时接口 IP 大者胜 —— 与真机规则一致 */
  function vrrpMasterOf(g) {
    const ms = vrrpMembers(g);
    if (!ms.length) return null;
    ms.sort((a, b) => {
      const pa = a.g.priority == null ? 100 : a.g.priority;
      const pb = b.g.priority == null ? 100 : b.g.priority;
      if (pa !== pb) return pb - pa;
      return ipToInt(b.iface.ip) - ipToInt(a.iface.ip);
    });
    // R15：抢占 / 抢占延时按虚拟时钟（vrrp_timers.js）；没有模块时按原来的「谁优先谁当」
    const VT = typeof window !== 'undefined' && window.NEX_VRRPT;
    return VT ? VT.pick(g, ms) : ms[0];
  }

  /** 这条虚拟地址此刻是否由 dev 应答（Master + 在该二层域内） */
  function isVrrpMasterIp(dev, ip, domain, viaPortId) {
    for (const g of dev.vrrp || []) {
      if (g.virtualIp !== ip) continue;
      const i = vrrpIface(dev, g);
      if (!i || !i.up) continue;
      if (domain.type === P2P_DOMAIN) {
        if (i.kind !== 'port') continue;
        if (viaPortId != null && i.portId !== viaPortId) continue;
      } else if (domain.type === VLAN_DOMAIN) {
        if (i.kind === 'vlanif') {
          if (i.vlanId !== domain.vlan) continue;
        } else {
          const p = (dev.ports || []).find((x) => x.id === i.portId);
          if (!p) continue;
          if (p.mode === 'routed') {
            // 路由口在二层域里是「终结者」：它不属于任何 VLAN，但可以落在某个 VLAN 域上
            const d = egressDomain(dev, p);
            if (!d || d.type !== VLAN_DOMAIN || d.vlan !== domain.vlan) continue;
          } else if (!portPassesVlan(p, domain.vlan)) {
            continue;
          }
        }
      }
      const m = vrrpMasterOf(g);
      if (!m || m.dev !== dev) continue;
      return true;
    }
    return false;
  }

  /** 设备的 VRRP 组状态（给 display vrrp 用） */
  function vrrpStatus(dev) {
    return (dev.vrrp || []).map((g) => {
      const i = vrrpIface(dev, g);
      const m = vrrpMasterOf(g);
      const members = vrrpMembers(g);
      return {
        group: g,
        iface: i,
        up: !!(i && i.up),
        role: !i || !i.up ? 'Initialize' : m && m.dev === dev ? 'Master' : 'Backup',
        master: m ? m.dev : null,
        priority: g.priority == null ? 100 : g.priority,
        members: members.length
      };
    });
  }

  /** 设备在给定二层域下是否拥有该 IP 地址（三层拥有关系） */
  /**
   * 设备在给定二层域下是否拥有该 IP 地址（三层拥有关系）。
   * ❗点到点域必须带上「报文是从哪个端口进/出的」——否则同一台设备另一根线上的地址也会被当成
   * 在这条链路上答 ARP，既会让邻居诊断张冠李戴，也会让二层投递走错设备。
   */
  function ownsIpInDomain(device, domain, ip, viaPortId) {
    if (!ip) return false;
    // Vlanif
    for (const vi of device.vlanifs) {
      if (!vi.enabled) continue;
      if (vi.ip !== ip) continue;
      if (domain.type === VLAN_DOMAIN && vi.vlanId === domain.vlan) return true;
      if (domain.type === P2P_DOMAIN) return false;
    }
    // 物理路由口
    for (const p of device.ports) {
      if (p.mode !== 'routed' || p.shutdown || !p.ip) continue;
      if (p.ip !== ip) continue;
      if (domain.type === P2P_DOMAIN) {
        // 点到点域只认本域的那个端口
        if (viaPortId == null || p.id === viaPortId) return true;
        continue;
      }
      // 路由口挂在某个 VLAN 域里（路由口直连交换机二层口）
      const d = egressDomain(device, p);
      if (d && d.type === VLAN_DOMAIN && d.vlan === domain.vlan) return true;
    }
    // 子接口：只在自己绑定的那个 VLAN 里、且必须经绑定的父端口进出才应答 ARP
    for (const s of device.subifs || []) {
      if (!s.enabled || s.ip !== ip) continue;
      if (domain.type !== VLAN_DOMAIN || s.vid !== domain.vlan) continue;
      if (viaPortId != null && s.parentPortId !== viaPortId) continue;
      // 父端口 down 时子接口协议也 down，不会应答 ARP（真机行为）
      const parent = (device.ports || []).find((p) => p.id === s.parentPortId);
      if (!parent || parent.shutdown || !parent.cableId) continue;
      return true;
    }
    // PC 主机口
    if (isHost(device)) {
      for (const p of device.ports) {
        if (p.ip !== ip || !p.cableId) continue;
        if (domain.type === P2P_DOMAIN && viaPortId != null && p.id !== viaPortId) continue;
        return true;
      }
    }
    // VRRP 虚拟地址：只有 Master 应答（Backup 不应答 ARP，所以主机只能找到 Master）
    if (isVrrpMasterIp(device, ip, domain, viaPortId)) return true;
    for (const p of device.ports) {
      if (p.shutdown || !p.ip || !(p.natServers || []).some((ns) => ns.globalIp === ip)) continue;
      if (viaPortId == null || p.id === viaPortId) return true;
    }
    return false;
  }

  /** 子接口名：GigabitEthernet0/0/0.10（父端口名 + "." + 子接口编号） */
  function subifName(device, s) {
    const p = (device.ports || []).find((x) => x.id === s.parentPortId);
    return p ? `${p.name}.${s.num}` : `?.${s.num}`;
  }

  /** 设备所有三层接口（含 Vlanif / 子接口 / 路由口） */
  function l3Interfaces(device) {
    const list = [];
    for (const vi of device.vlanifs) {
      if (!vi.enabled || !vi.ip || vi.mask == null) continue;
      list.push({ kind: 'vlanif', name: `Vlanif${vi.vlanId}`, vlanId: vi.vlanId, ip: vi.ip, mask: vi.mask, enabled: vi.enabled });
    }
    for (const p of device.ports) {
      if (p.mode !== 'routed') continue;
      if (!p.ip || p.mask == null) continue;
      list.push({ kind: 'port', name: p.name, portId: p.id, ip: p.ip, mask: p.mask, up: !p.shutdown && Net.physUp(p) });
    }
    // 子接口：三层地址 + 绑定 VLAN（单臂路由）。父端口必须存在。
    for (const s of device.subifs || []) {
      if (!s.enabled || !s.ip || s.mask == null) continue;
      const parent = (device.ports || []).find((p) => p.id === s.parentPortId);
      if (!parent) continue;
      list.push({
        kind: 'subif',
        name: subifName(device, s),
        portId: parent.id,
        num: s.num,
        vlanId: s.vid,
        ip: s.ip,
        mask: s.mask,
        up: !parent.shutdown && Net.physUp(parent),
        arpBroadcast: !!s.arpBroadcast,
        subif: s
      });
    }
    return list;
  }

  /** 路由表里命中 dstIp 的最优路由（最长前缀，前缀相同比优先级） */
  function bestRouteTo(device, dstIp) {
    let best = null;
    for (const r of device.routes) {
      if (r.mask == null) continue;
      if (!sameSubnet(r.dest, r.mask, dstIp)) continue;
      if (!best || r.mask > best.mask || (r.mask === best.mask && (r.pre || 0) < (best.pre || 0))) best = r;
    }
    return best;
  }

  /** 设备上能直达 nextHop 的三层接口；给了接口名时优先按名字找（直连接口路由） */
  function ifaceTo(device, nextHop, ifaceName) {
    const ifaces = l3Interfaces(device);
    if (ifaceName) {
      const byName = ifaces.find((i) => i.name === ifaceName);
      if (byName) return byName;
    }
    if (!nextHop) return null;
    return ifaces.find((i) => (i.kind === 'port' ? i.up : true) && sameSubnet(i.ip, i.mask, nextHop)) || null;
  }

  /**
   * 把一条路由解析成「出接口 + 真正发往的下一跳」。
   * 真实路由器支持**路由递归**：下一跳不在直连网段时，先按路由表再查一次，
   * 报文实际发给递归解析出来的那个网关（最多 4 层，防环）。
   * 解析不出来说明这条路由的下一跳当前不可达 —— 报文不能靠它转发。
   */
  function resolveRoute(device, route, depth) {
    const d = depth || 0;
    if (route.nextHop) {
      const via = ifaceTo(device, route.nextHop, route.ifaceName);
      if (via) return { iface: via, nextHop: route.nextHop };
    } else if (route.ifaceName) {
      // 只指定出接口的路由（点到点直连），下一跳就是目的地址
      const via = ifaceTo(device, null, route.ifaceName);
      if (via) return { iface: via, nextHop: null };
    }
    if (d >= 4) return null;
    if (!route.nextHop) return null;
    const rec = bestRouteTo(device, route.nextHop);
    if (!rec || rec === route) return null;
    const sub = resolveRoute(device, rec, d + 1);
    if (!sub) return null;
    return { iface: sub.iface, nextHop: sub.nextHop, recursed: true };
  }

  /** 这条静态 / 动态路由当前能不能真正用来转发 */
  function routeActive(device, route) {
    return !!resolveRoute(device, route, 0);
  }

  /** 查路由表：返回 { type:'direct'|'route'|'none', iface, nextHop } */
  function routeLookup(device, dstIp) {
    const ifaces = l3Interfaces(device);
    // 1) 直连
    for (const i of ifaces) {
      if ((i.kind === 'port' || i.kind === 'subif') && !i.up) continue;
      // 二层交换机（S3700）的 Vlanif 只是管理地址：能应答 ping / telnet，
      // 但绝不能当出接口把它变成三层网关。
      if (device.l2only && i.kind === 'vlanif') continue;
      if (sameSubnet(i.ip, i.mask, dstIp)) {
        return { type: 'direct', iface: i, nextHop: null };
      }
    }
    // 2) 最长前缀匹配（静态 / OSPF / RIP）
    const best = bestRouteTo(device, dstIp);
    if (best) {
      const r = resolveRoute(device, best, 0);
      if (!r) {
        // 路由在表里，但下一跳当前不可达 —— 明确标出来，别让路由表「看着是好的」
        return { type: 'route', iface: null, nextHop: best.nextHop, route: best, unreachable: true };
      }
      return { type: 'route', iface: r.iface, nextHop: r.nextHop, route: best, recursed: !!r.recursed };
    }
    // 3) PC 的缺省网关兜底
    if (isHost(device)) {
      const p = device.ports.find((x) => x.ip && x.gateway && x.cableId);
      if (p) {
        const iface = ifaces.find((i) => i.portId === p.id) || null;
        return {
          type: 'route',
          iface,
          nextHop: p.gateway,
          route: { dest: '0.0.0.0', mask: 0, nextHop: p.gateway, proto: 'Static', pre: 0 }
        };
      }
    }
    return { type: 'none' };
  }

  /** 找到设备上用于转发到某个下一跳/目的的出接口 */
  function findEgressIface(device, dstIp, lookup) {
    if (lookup.type === 'direct') return lookup.iface;
    if (lookup.iface) return lookup.iface;
    for (const i of l3Interfaces(device)) {
      if (lookup.nextHop && sameSubnet(i.ip, i.mask, lookup.nextHop)) return i;
    }
    return null;
  }

  /** 由三层接口反查其承载端口（用于 Eth-Trunk / 物理口） */
  function ifaceToPort(device, iface) {
    if (!iface) return null;
    if (iface.kind === 'port') return Net.getPort(device, iface.portId);
    return null;
  }
