/* 引擎 · 连通性测试 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 连通性测试 ------------------------------ */

  /** 设备自身的源 IP（用于 ping 源地址） */
  function primaryIp(device) {
    if (isHost(device)) {
      const p = device.ports.find((x) => x.ip);
      return p ? { ip: p.ip, mask: p.mask, port: p } : null;
    }
    for (const vi of device.vlanifs) if (vi.enabled && vi.ip) return { ip: vi.ip, mask: vi.mask };
    for (const p of device.ports) if (p.mode === 'routed' && p.ip) return { ip: p.ip, mask: p.mask, port: p };
    for (const s of device.subifs || []) if (s.enabled && s.ip) return { ip: s.ip, mask: s.mask };
    return null;
  }

  /**
   * PC 不是路由器：它没有路由表，跨网段完全依赖默认网关。
   * 所以 PC 侧 ping 失败必须按主机的逻辑解释，不能套用「检查静态/动态路由」那套提示
   * —— 那会让用户去查 RIP，而真正的原因是网关没配或配错。
   */
  function pcHint(pc, dstIp) {
    const p = pc.ports.find((x) => x.ip) || null;
    if (!p) return `${pc.hostname} 还没有配置 IP 地址 —— 先在命令行执行 ip <地址> <掩码> <网关>`;
    if (!p.cableId) return `${pc.hostname} 的网线没有接到任何设备上（把这个口拖到对端设备的口上）`;

    // 同网段：直连访问，与网关无关
    if (sameSubnet(p.ip, p.mask, dstIp)) {
      // 目的地址正好是某台设备的接口 —— 如果那个接口 down 了，直接说，别让人去查线缆
      for (const d of Net.devices) {
        for (const s of d.subifs || []) {
          if (s.ip !== dstIp) continue;
          const parent = (d.ports || []).find((x) => x.id === s.parentPortId);
          if (parent && parent.shutdown) {
            return `${d.hostname} 的父端口 ${parent.name} 是 shutdown 的，子接口 ${subifName(d, s)} 随之失效`;
          }
          if (!s.enabled) return `${d.hostname} 的 ${subifName(d, s)} 被 shutdown 了`;
        }
        for (const x of d.ports) {
          if (x.ip === dstIp && x.shutdown) return `${d.hostname} 的 ${x.name} 是 shutdown 的，所以 ${dstIp} 不可达`;
        }
      }
      return (
        `${pc.hostname}(${p.ip}/${p.mask}) 和 ${dstIp} 在同一网段，属于直连访问、不经过网关 —— ` +
        '查两点之间的线缆，以及中间交换机的 VLAN / 端口是否 shutdown'
      );
    }

    if (!p.gateway) {
      return (
        `${pc.hostname} 没有配置默认网关 —— 主机自己只认识直连网段，跨网段必须先配网关：` +
        `ip ${p.ip} ${p.mask} <同一网段里的路由器接口地址>`
      );
    }
    if (!sameSubnet(p.ip, p.mask, p.gateway)) {
      return (
        `${pc.hostname} 的默认网关 ${p.gateway} 不在 ${p.ip}/${p.mask} 这个网段内 —— ` +
        '要么网关地址写错了（应填本网段里的路由器接口），要么掩码写错了（/24 写成 /25 这类）'
      );
    }

    const owner = Net.devices.find(
      (d) =>
        d.ports.some((x) => x.ip === p.gateway) ||
        d.vlanifs.some((v) => v.enabled && v.ip === p.gateway) ||
        (d.subifs || []).some((s) => s.ip === p.gateway)
    );
    // 网关是 VRRP 虚拟地址：真正应答它的是当前 Master，不是「拥有这个 IP 的设备」
    if (!owner) {
      let hasGroup = false;
      let master = null;
      for (const d of Net.devices) {
        for (const g of d.vrrp || []) {
          if (g.virtualIp !== p.gateway) continue;
          hasGroup = true;
          const m = vrrpMasterOf(g);
          if (m && m.dev) master = m.dev;
        }
      }
      if (hasGroup && !master) {
        return (
          `${pc.hostname} 的默认网关 ${p.gateway} 是 VRRP 虚拟地址，但组里没有一台处于 Master —— ` +
          '两台路由器的接口都要有 IP、网线要接、不能 shutdown（display vrrp brief 看状态）'
        );
      }
      if (master) {
        return (
          `${pc.hostname} 的默认网关 ${p.gateway} 是 VRRP 虚拟地址，Master 是 ${master.hostname} —— ` +
          '报文已经发出去了，检查 Master 上有没有到目的网段的路由或默认路由'
        );
      }
      return (
        `${pc.hostname} 的默认网关 ${p.gateway} 在整个拓扑里没有任何设备配置 —— ` +
        '检查路由器接口地址是否就是它（display ip interface brief），或网关是不是抄错了'
      );
    }
    const gwDev = owner;

    // 网关落在子接口上（单臂路由）—— 这里最常见的不是线缆，而是少配了一条命令
    const gwSub = (gwDev.subifs || []).find((s) => s.ip === p.gateway);
    if (gwSub) {
      const label = subifName(gwDev, gwSub);
      const parent = gwDev.ports.find((x) => x.id === gwSub.parentPortId);
      if (parent && parent.shutdown) {
        return `${gwDev.hostname} 的父端口 ${parent.name} 是 shutdown 的，子接口 ${label} 随之失效`;
      }
      if (!gwSub.enabled) return `${gwDev.hostname} 的 ${label} 被 shutdown 了`;
      if (gwSub.vid == null) {
        return `${gwDev.hostname} 的 ${label} 没有配 dot1q termination vid —— 子接口不知道自己负责哪个 VLAN，报文发不出去`;
      }
      if (!gwSub.arpBroadcast) {
        return `${gwDev.hostname} 的 ${label} 没有配 arp broadcast enable —— 子接口发不出广播 ARP，网关不可达`;
      }
      return (
        `${gwDev.hostname} 的 ${label}（VLAN ${gwSub.vid}）没有应答 —— ` +
        `检查上联口是否配成 trunk 并且放行 VLAN ${gwSub.vid}（port trunk allow-pass vlan ${gwSub.vid}）`
      );
    }

    const gwPort = gwDev.ports.find((x) => x.ip === p.gateway) || null;
    if (gwPort && gwPort.shutdown) {
      return `${pc.hostname} 的默认网关 ${p.gateway} 所在的 ${gwDev.hostname} ${gwPort.name} 端口是 shutdown 的`;
    }
    return (
      `${pc.hostname} 的默认网关 ${p.gateway}（${gwDev.hostname}）没有应答 —— ` +
      '查：① PC 与它之间的线缆接在哪个端口、那个端口是否 shutdown；' +
      '② 中间交换机是否放行 PC 所在的 VLAN；' +
      `③ ${gwDev.hostname} 上有没有到 ${dstIp} 的路由（display ip routing-table）`
    );
  }

  /** 执行 ping，返回 { ok, path, reason, srcIp, dstDevice } */
  /** 主机做 DNS 解析：查自己配的 DNS 服务器上的记录（服务器必须是 Service 类型且开了 DNS） */
  function resolveName(host, name) {
    const nm = String(name || '').trim();
    if (!host || !nm) return { error: '域名不能为空' };
    const p0 = host.ports && host.ports[0];
    const dnsIp = p0 && p0.dns;
    if (!dnsIp) return { error: `没有配置 DNS 服务器，域名 ${nm} 无法解析（在主机上敲：dns <DNS服务器IP>）` };
    const srv = Net.devices.find((d) => d.type === 'server' && d.ports.some((p) => p.ip === dnsIp));
    if (!srv) return { error: `DNS 服务器 ${dnsIp} 不在拓扑里，或者那个地址不是服务器` };
    if (!srv.services || !srv.services.dns) {
      return { error: `服务器 ${srv.hostname} 的 DNS 服务没有开启（先在服务器上敲 dns server enable）` };
    }
    const rec = (srv.dnsRecords || []).find((r) => String(r.name).toLowerCase() === nm.toLowerCase());
    if (!rec) return { error: `DNS 服务器 ${srv.hostname} 上没有 ${nm} 的记录（服务器上敲 dns add ${nm} <IP>）` };
    return { ip: rec.ip, server: srv };
  }

  function ping(srcDevice, dstIp, srcIpOverride) {
    const src = srcIpOverride ? { ip: srcIpOverride } : primaryIp(srcDevice);
    if (!src || !src.ip) {
      return { ok: false, reason: '源设备未配置 IP 地址', path: [srcDevice.id] };
    }
    // 允许直接 ping 域名：先走 DNS 解析，解析不了就把原因说清楚
    if (!isValidIp(dstIp)) {
      const rn = resolveName(srcDevice, dstIp);
      if (rn.error) return { ok: false, reason: rn.error, path: [srcDevice.id] };
      dstIp = rn.ip;
    }
    if (!isValidIp(dstIp)) {
      return { ok: false, reason: '目的地址不合法', path: [srcDevice.id] };
    }
    if (src.ip === dstIp) {
      return { ok: true, reason: 'local', path: [srcDevice.id], srcIp: src.ip };
    }

    // 找到目的设备（便于回显与高亮）
    let dstDevice = null;
    for (const d of Net.devices) {
      const owned =
        d.ports.some((p) => p.ip === dstIp) || d.vlanifs.some((v) => v.enabled && v.ip === dstIp);
      if (owned) {
        dstDevice = d;
        break;
      }
    }

    const res = forward(srcDevice, dstIp, { srcIp: src.ip, service: 'icmp' });
    // 回程：真机接口 ACL 是无状态的，回程报文也要过沿途接口的 ACL（主人 2026-12-24 定）。
    // 只拦 ACL；经过防火墙（有会话）或做了源 NAT（私网→公网）的路径不查，回程其它问题沿用原判法。
    if (res.ok && res.reason !== 'local' && dstDevice && dstDevice !== srcDevice &&
        !(isPrivateIp(src.ip) && !isPrivateIp(dstIp)) &&
        !(res.path || []).some((id) => { const d = Net.devices.find((x) => x.id === id); return d && d.type === 'firewall'; })) {
      const back = forward(dstDevice, src.ip, { srcIp: dstIp, service: 'icmp' });
      if (!back.ok && back.blocked && /^ACL \S+ 拒绝/.test(String(back.reason || ''))) {
        return { ok: false, reason: '回程报文被拦：' + back.reason, path: res.path, back: true, srcIp: src.ip, dstDevice, dstIp };
      }
    }
    // PC 侧失败 → 换成主机视角的解释。
    // 只在「失败发生在 PC 自己身上」时替换，别盖掉路由器给出的原因（那才是真线索）。
    if (!res.ok && isHost(srcDevice) && String(res.reason || '').startsWith(srcDevice.hostname)) {
      res.reason = pcHint(srcDevice, dstIp) || res.reason;
    }
    return { ...res, srcIp: src.ip, dstDevice: dstDevice || null, dstIp };
  }

  /** 通用可达性探测：给应用层命令（http get 等）用，service 决定防火墙策略匹配哪条服务 */
  function reach(srcDevice, dstIp, service) {
    const src = primaryIp(srcDevice);
    if (!src || !src.ip) return { ok: false, reason: '源设备未配置 IP 地址' };
    return forward(srcDevice, dstIp, { srcIp: src.ip, service: service || 'icmp' });
  }

  /** traceroute：逐跳收集（内部实现，PC 侧的失败原因在外面统一翻译） */
  function traceWalk(srcDevice, dstIp) {
    const hops = [];
    const src = primaryIp(srcDevice);
    if (!src || !src.ip) return { ok: false, hops, reason: '源设备未配置 IP 地址' };

    let cur = srcDevice;
    let ingressPortId = null; // 报文当前是从哪个口进到 cur 的（防火墙判区域要用）
    let guard = 0;
    const seen = new Set([srcDevice.id]);
    while (guard++ < 16) {
      const lookup = routeLookup(cur, dstIp);
      if (lookup.type === 'none') return { ok: false, hops, reason: `在 ${cur.hostname} 上没有到达 ${dstIp} 的路由` };
      const egress = findEgressIface(cur, dstIp, lookup);
      if (!egress) return { ok: false, hops, reason: `在 ${cur.hostname} 上找不到出接口` };
      // 防火墙的区域间策略同样会拦掉 traceroute 的探测包，否则会出现「tracert 通了、ping 不通」的怪象
      if (cur.type === 'firewall') {
        const fwDeny = checkFirewall(cur, src.ip, dstIp, ingressPortId, egress.name, 'icmp');
        if (fwDeny) return { ok: false, hops, reason: fwDeny.reason };
      }

      // 本机即目的
      for (const i of l3Interfaces(cur)) {
        if (i.ip === dstIp) return { ok: true, hops, reason: 'local' };
      }

      let port = egress.kind === 'port' ? Net.getPort(cur, egress.portId) : null;
      let domain;
      if (port) domain = egressDomain(cur, port);
      else {
        domain = { type: VLAN_DOMAIN, vlan: egress.vlanId };
        port = cur.ports.find((p) => !p.shutdown && Net.physUp(p) && portPassesVlan(p, egress.vlanId));
      }
      if (!port) return { ok: false, hops, reason: `在 ${cur.hostname} 上找不到可用出端口` };

      const target = lookup.type === 'direct' ? dstIp : lookup.nextHop;
      const hit = deliverL2(cur, port, domain, target);
      if (!hit) return { ok: false, hops, reason: `无法到达下一跳 ${target}` };

      hops.push({ device: hit.device, ip: target });

      if (lookup.type === 'direct' && target === dstIp) return { ok: true, hops, reason: 'ok' };
      if (seen.has(hit.device.id)) return { ok: false, hops, reason: '路由环路' };
      seen.add(hit.device.id);
      cur = hit.device;
      ingressPortId = hit.ingressPortId || null;
    }
    return { ok: false, hops, reason: 'TTL 超时' };
  }

  /** traceroute 对外入口：支持域名（先解析），PC 失败时换成主机视角的原因 */
  function traceroute(srcDevice, dstIp) {
    let target = dstIp;
    if (!isValidIp(target)) {
      const rn = resolveName(srcDevice, target);
      if (rn.error) return { ok: false, hops: [], reason: rn.error, dstIp: target };
      target = rn.ip;
    }
    const r = traceWalk(srcDevice, target);
    if (!r.ok && isHost(srcDevice) && String(r.reason || '').includes(srcDevice.hostname)) {
      r.reason = pcHint(srcDevice, target) || r.reason;
    }
    r.dstIp = target;
    return r;
  }
