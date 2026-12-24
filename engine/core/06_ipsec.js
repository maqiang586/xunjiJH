/* 引擎 · IPsec VPN —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ IPsec VPN ------------------------------ */

  /**
   * 站点到站点 IPsec（隧道模式）。真实流程：路由 → 出接口匹配 ipsec policy →
   * 查 IKE 对端 → 协商 SA → ESP 封装 → 走公网到对端 → 解封装后继续路由。
   *
   * 本引擎是单向转发，所以把「加密走公网 + 对端解密」折叠成一步：
   * 命中感兴趣流且对端也有反向策略，就把报文直接交给对端设备继续转发。
   * 这样配错任何一环（ACL、对端地址、密钥、对端没配）都能得到明确提示。
   */

  /** 某台设备上是否有匹配 src→dst 且已应用到接口的策略；返回 { pol, portId } */
  function findIpsecPolicyFor(dev, srcIp, dstIp) {
    const ip = dev.ipsec;
    if (!ip || !Array.isArray(ip.policies)) return null;
    for (const pol of ip.policies) {
      if (!pol.applied) continue;
      const acl = (dev.acl || []).find((a) => a.id === pol.aclId);
      if (!acl || !Array.isArray(acl.rules)) continue;
      for (const r of acl.rules) {
        if (!matchAclRule(r, srcIp, dstIp)) continue;
        if (r.action !== 'permit') break; // 显式 deny：这条流不加密，继续找下一条策略
        const port = (dev.ports || []).find((p) => p.name === pol.ifaceName);
        return { pol, portId: port ? port.id : null };
      }
    }
    return null;
  }

  /** 记一条 IPsec SA（供 display ipsec sa 查看） */
  function recordIpsecSa(dev, srcIp, dstIp, peer, pol) {
    if (!dev.ipsec) dev.ipsec = { proposals: [], ikePeers: [], policies: [], sas: [] };
    if (!Array.isArray(dev.ipsec.sas)) dev.ipsec.sas = [];
    const key = `${srcIp}|${dstIp}|${pol.name}`;
    const old = dev.ipsec.sas.find((s) => s.key === key);
    if (old) { old.count = (old.count || 1) + 1; return old; }
    const sa = {
      key,
      src: srcIp,
      dst: dstIp,
      spi: (Math.abs(hashStr(key)) % 0xffffff).toString(16).toUpperCase().padStart(8, '0').slice(-8),
      proto: 'ESP',
      mode: 'Tunnel',
      peerName: peer.name,
      policy: pol.name,
      count: 1,
      at: Date.now()
    };
    dev.ipsec.sas.push(sa);
    return sa;
  }

  /** 简单字符串散列，用来生成稳定的 SPI（同一对地址每次一致，便于对比） */
  function hashStr(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
  }

  /**
   * 出接口的 IPsec 判定。
   * 返回 null（不涉及） / { blocked, reason } / { peerDev, peerPortId, peer, pol }
   */
  function ipsecEgress(device, srcIp, dstIp, port) {
    const ip = device.ipsec;
    if (!ip || !port) return null;
    const pol = (ip.policies || []).find((p) => p.applied && p.ifaceName === port.name);
    if (!pol) return null;

    const acl = (device.acl || []).find((a) => a.id === pol.aclId);
    if (!acl) {
      return { blocked: `${device.hostname} 的 IPsec 策略 ${pol.name} 引用的 ACL ${pol.aclId} 不存在（先 acl number ${pol.aclId} 建规则）` };
    }
    let matched = false;
    for (const r of acl.rules || []) {
      if (!matchAclRule(r, srcIp, dstIp)) continue;
      matched = r.action === 'permit';
      break;
    }
    if (!matched) return null; // 不在感兴趣流里 → 明文转发

    const peer = (ip.ikePeers || []).find((x) => x.name === pol.peerName);
    if (!peer) {
      return { blocked: `IPsec 策略 ${pol.name} 引用的 IKE 对端 ${pol.peerName || '(未配置)'} 不存在` };
    }
    if (!peer.remoteAddress) {
      return { blocked: `IKE 对端 ${peer.name} 没有配置 remote-address，不知道隧道对端是谁` };
    }
    if (!peer.psk) {
      return { blocked: `IKE 对端 ${peer.name} 没有配置 pre-shared-key，IKE 认证会失败` };
    }
    const peerDev = Net.devices.find(
      (d) => d !== device && (d.ports || []).some((p) => p.ip === peer.remoteAddress) ||
        d !== device && (d.vlanifs || []).some((v) => v.enabled && v.ip === peer.remoteAddress)
    );
    if (!peerDev) {
      return { blocked: `IPsec 对端地址 ${peer.remoteAddress} 在拓扑里没有设备使用（检查 remote-address 是否写成了对端公网口地址）` };
    }
    const back = findIpsecPolicyFor(peerDev, dstIp, srcIp);
    if (!back) {
      return {
        blocked: `${peerDev.hostname} 上没有匹配 ${dstIp} → ${srcIp} 的 IPsec 策略，隧道两端都要配（反向 ACL 也要写对）`
      };
    }
    recordIpsecSa(device, srcIp, dstIp, peer, pol);
    return { peerDev, peerPortId: back.portId, peer, pol };
  }

  /** 命中 NAT Server 表项？（按公网地址匹配；端口/协议在转发层不细分，仅作展示） */
  function matchNatServer(device, dstIp) {
    for (const p of device.ports) {
      for (const ns of p.natServers || []) {
        if (ns.globalIp === dstIp) return { ...ns, portName: p.name, portId: p.id };
      }
    }
    return null;
  }

  /** 记一条 NAT Server 会话（供 display nat session 查看） */
  function recordNatServerSession(device, ns, globalIp, srcIp) {
    if (!Array.isArray(device.natSessions)) device.natSessions = [];
    const key = `NS|${globalIp}|${srcIp || '-'}`;
    const old = device.natSessions.find((s) => s.key === key);
    if (old) {
      old.count = (old.count || 1) + 1;
      old.t = Date.now();
      return;
    }
    device.natSessions.push({
      key,
      type: 'NAT-SERVER',
      protocol: ns.proto || 'any',
      globalIp,
      globalPort: ns.globalPort || 0,
      insideIp: ns.insideIp,
      insidePort: ns.insidePort || 0,
      srcIp: srcIp || '-',
      count: 1,
      t: Date.now()
    });
  }

  /**
   * 核心：从 device 转发一个报文到 dstIp。
   * 返回 { ok, path:[devId], reason, blocked }
   */
  function forward(device, dstIp, opts) {
    const options = opts || {};
    // 当前报文的业务类型（icmp / http / dns …），ACL 按协议和端口号匹配时要用
    aclFlow.service = options.service || aclFlow.service || 'icmp';
    const maxHops = options.maxHops || 16;
    const srcIp = options.srcIp || null;
    const path = options.path ? [...options.path] : [device.id];
    const visitedDevices = options.visitedDevices || new Set([device.id]);

    if (maxHops <= 0) return { ok: false, path, reason: 'TTL 超时（路由环路）' };

    // NAT Server（入向）：公网地址映射到私网服务器。
    // 放在「本机地址」判断之前，外部访问 global 地址才会被转到 inside；
    // 但本机自己 ping 这个地址不转（否则路由器 ping 自己的接口地址会莫名其妙跑到内网去）。
    const nsHit = matchNatServer(device, dstIp);
    if (nsHit) {
      const srcIsLocal = srcIp && l3Interfaces(device).some((i) => i.ip === srcIp);
      if (!srcIsLocal) {
        recordNatServerSession(device, nsHit, dstIp, srcIp);
        dstIp = nsHit.insideIp;
      }
    }

    // 目的地址是否就是本机
    for (const i of l3Interfaces(device)) {
      if (i.ip === dstIp) return { ok: true, path, reason: 'local' };
    }
    if (isHost(device)) {
      for (const p of device.ports) if (p.ip === dstIp) return { ok: true, path, reason: 'local' };
    }

    // ACL 检查（仅检查报文入接口绑定的 ACL）
    const aclDeny = checkAcl(device, srcIp, dstIp, options.ingressPortId, options.ingressVlanId);
    if (aclDeny) return { ok: false, path, reason: aclDeny, blocked: true };

    const lookup = routeLookup(device, dstIp);
    if (lookup.type === 'none') {
      return {
        ok: false,
        path,
        reason: `${device.hostname} 上没有到达 ${dstIp} 的路由（检查静态 / 动态路由是否配全，回程方向也要配）`
      };
    }
    if (lookup.unreachable) {
      return {
        ok: false,
        path,
        reason: `${device.hostname} 上到 ${dstIp} 的路由下一跳 ${lookup.nextHop} 不可达（检查互联口的两端地址是否在同一网段、端口是否接通）`
      };
    }

    const egress = findEgressIface(device, dstIp, lookup);
    if (!egress) return { ok: false, path, reason: `${device.hostname} 上找不到去往 ${lookup.nextHop || dstIp} 的出接口` };

    // ACL 出方向过滤：报文从出接口发出时检查该接口绑定的 ACL
    const aclOutDeny = checkAclOutbound(device, srcIp, dstIp, egress);
    if (aclOutDeny) return { ok: false, path, reason: aclOutDeny, blocked: true };

    // ---- 防火墙：区域间安全策略（在 NAT 之前判，策略里写的通常是内网原始地址）----
    if (device.type === 'firewall') {
      const fwDeny = checkFirewall(device, srcIp, dstIp, options.ingressPortId, egress.name, options.service);
      if (fwDeny) return { ok: false, path, reason: fwDeny.reason, blocked: true };
    }

    // ---- IPsec：出接口应用了策略、且报文落在感兴趣流里 → 加密后直达隧道对端 ----
    // 放在 NAT 之前：隧道里传的是内网原始地址，被 NAT 改写就对不上了（这也是真实网络里
    // 「IPsec 与 NAT 打架」的根源，NAT 穿越要额外处理）。
    if (egress.kind === 'port') {
      const ipsecPort = Net.getPort(device, egress.portId);
      const tunnel = ipsecEgress(device, srcIp, dstIp, ipsecPort);
      if (tunnel) {
        if (tunnel.blocked) return { ok: false, path, reason: tunnel.blocked, blocked: true };
        const nextPath = [...path, tunnel.peerDev.id];
        return forward(tunnel.peerDev, dstIp, {
          srcIp,
          path: nextPath,
          visitedDevices: new Set([...visitedDevices, tunnel.peerDev.id]),
          maxHops: maxHops - 1,
          ingressPortId: tunnel.peerPortId
        });
      }
    }

    // ---- NAT：私网源地址去往公网地址，必须在出口做地址转换 ----
    // 真实网络里公网侧没有到 192.168.x/10.x 的回程路由，报文会被丢弃。
    const natRes = applyNatOnEgress(device, egress, srcIp, dstIp);
    if (natRes.blocked) return { ok: false, path, reason: natRes.reason, blocked: true };
    const outSrcIp = natRes.translated || srcIp;

    const ctx = { srcIp: outSrcIp, path, visitedDevices, maxHops, service: options.service };
    let port = null;
    let domain = null;

    if (egress.kind === 'port') {
      port = Net.getPort(device, egress.portId);
      if (!port || port.shutdown) return { ok: false, path, reason: `${device.hostname} 的 ${egress.name} 接口已关闭（shutdown）` };
      if (!port.cableId) return { ok: false, path, reason: `${device.hostname} 的出接口 ${egress.name} 未连接线缆` };
      domain = egressDomain(device, port);
      const res = forwardViaPort(device, dstIp, lookup, port, domain, ctx);
      return res || { ok: false, path, reason: `${device.hostname} 的二层域内无法到达 ${lookup.nextHop || dstIp}` };
    }

    // 子接口（单臂路由）：报文从父端口以「带 VLAN 标签」的形式进入该 VLAN 的广播域。
    // 真机上有两个硬性前提，这里如实模拟，否则单臂路由就成了「配了 IP 就能通」的假象：
    //   ① 必须 dot1q termination vid 绑定 VLAN —— 否则不知道该拆哪个 VLAN 的标签；
    //   ② 必须 arp broadcast enable —— 三层转发要先 ARP 找目的 MAC，而子接口默认不发广播 ARP。
    if (egress.kind === 'subif') {
      const name = egress.name;
      if (egress.vlanId == null) {
        return {
          ok: false,
          path,
          reason: `${device.hostname} 的 ${name} 没有绑定 VLAN（缺 dot1q termination vid），无法收发该 VLAN 的报文`
        };
      }
      port = Net.getPort(device, egress.portId);
      if (!port) return { ok: false, path, reason: `${device.hostname} 的 ${name} 父端口不存在` };
      if (port.shutdown) return { ok: false, path, reason: `${device.hostname} 的父端口 ${port.name} 已 shutdown（子接口随之失效）` };
      if (!port.cableId) return { ok: false, path, reason: `${device.hostname} 的父端口 ${port.name} 未连接线缆` };
      if (!egress.arpBroadcast) {
        return {
          ok: false,
          path,
          reason: `${device.hostname} 的 ${name} 没有开 arp broadcast enable，子接口无法发起 ARP，报文发不出去`
        };
      }
      domain = { type: VLAN_DOMAIN, vlan: egress.vlanId };
      const res = forwardViaPort(device, dstIp, lookup, port, domain, ctx);
      return res || { ok: false, path, reason: `${device.hostname} 的 VLAN ${egress.vlanId}（子接口 ${name}）内无法到达 ${lookup.nextHop || dstIp}` };
    }

    // Vlanif：在对应 VLAN 内寻找物理出端口
    const cands = device.ports.filter((p) => !p.shutdown && p.cableId && portPassesVlan(p, egress.vlanId));
    if (!cands.length) {
      return {
        ok: false,
        path,
        reason: `${device.hostname} 的 VLAN ${egress.vlanId} 内没有可用的物理端口（检查端口是否已连线、是否已划入该 VLAN）`
      };
    }
    domain = { type: VLAN_DOMAIN, vlan: egress.vlanId };
    let last = null;
    for (const cp of cands) {
      const res = forwardViaPort(device, dstIp, lookup, cp, domain, ctx);
      if (res && res.ok) return res;
      if (res) last = res;
    }
    return last || { ok: false, path, reason: `${device.hostname} 的 VLAN ${egress.vlanId} 内无法到达 ${lookup.nextHop || dstIp}` };
  }

  function forwardViaPort(device, dstIp, lookup, port, domain, ctx) {
    // 目标 IP 在本二层域内？（只指定出接口的点到点路由，下一跳就是目的地址）
    const target = lookup.type === 'direct' ? dstIp : lookup.nextHop || dstIp;
    if (!target) return { ok: false, path: ctx.path, reason: '缺少下一跳' };

    const hit = deliverL2(device, port, domain, target, { srcIp: ctx.srcIp, dstIp });
    if (hit && hit.denied) {
      return { ok: false, path: hit.path || ctx.path, reason: hit.denied, blocked: true };
    }
    if (!hit) {
      return {
        ok: false,
        path: ctx.path,
        reason: `${device.hostname} 的二层域内无法到达 ${target}（检查 VLAN 划分、Trunk 放行、端口是否 shutdown）`
      };
    }

    const newPath = [...ctx.path, ...hit.path.slice(1)];
    const arrived = hit.device;

    if (lookup.type === 'direct' && target === dstIp) {
      // 目的地址直连可达（或就是落脚设备的接口地址）。但如果落脚的那台设备上配了
      // NAT Server 映射这个地址，就不能在「送到」这里收工 —— 要交给它做入向转换。
      if (arrived.id !== device.id && !ctx.visitedDevices.has(arrived.id) && matchNatServer(arrived, dstIp)) {
        const nv = new Set(ctx.visitedDevices);
        nv.add(arrived.id);
        return forward(arrived, dstIp, {
          srcIp: ctx.srcIp,
          path: newPath,
          visitedDevices: nv,
          service: ctx.service,
          maxHops: ctx.maxHops - 1,
          ingressPortId: hit.ingressPortId,
          ingressVlanId: hit.ingressVlanId
        });
      }
      return { ok: true, path: newPath, reason: 'direct' };
    }
    if (arrived.id === device.id) {
      return { ok: false, path: newPath, reason: `${device.hostname} 的下一跳 ${target} 不可达` };
    }
    if (ctx.visitedDevices.has(arrived.id)) {
      return { ok: false, path: newPath, reason: '路由环路' };
    }

    const nextVisited = new Set(ctx.visitedDevices);
    nextVisited.add(arrived.id);
    return forward(arrived, dstIp, {
      srcIp: ctx.srcIp,
      path: newPath,
      visitedDevices: nextVisited,
      service: ctx.service,
      maxHops: ctx.maxHops - 1,
      ingressPortId: hit.ingressPortId,
      ingressVlanId: hit.ingressVlanId
    });
  }

  /**
   * ACL 过滤检查（inbound / outbound 共用）。
   * 传入的是「报文经过的那个接口」：物理口用 portId，三层口用 vlanId（对应 Vlanif）。
   * 返回拒绝原因字符串；放行返回 null。
   *
   * 注意：ACL 末尾有一条隐含的「拒绝所有」缺省规则 —— 只要包没有命中任何 permit，
   * 就会被丢弃（真实设备就是这个行为，也是学生最容易踩的坑）。
   */
  function checkAclBound(device, srcIp, dstIp, direction, portId, vlanId) {
    if (!srcIp) return null;
    aclFlow.device = device;
    if (portId == null && vlanId == null) return null;
    for (const b of device.aclBindings || []) {
      if (b.direction !== direction) continue;
      const hitPort = portId != null && b.portId === portId;
      const hitVlanif = vlanId != null && b.vlanifId != null && b.vlanifId === vlanId;
      if (!hitPort && !hitVlanif) continue;

      const acl = device.acl.find((a) => a.id === b.aclId);
      if (!acl) continue;

      let matched = null;
      for (const rule of acl.rules) {
        if (matchAclRule(rule, srcIp, dstIp, aclFlow)) {
          matched = rule;
          break;
        }
      }
      if (matched && globalThis.__nexAclHit) matched.hits = (matched.hits || 0) + globalThis.__nexAclHit;
      if (!matched) {
        return `ACL ${acl.id} 拒绝了该流量 (${srcIp} -> ${dstIp})：没有命中任何规则，按真机默认「未命中即拒绝」丢弃（ACL 最后要加 permit）`;
      }
      if (matched.action === 'deny') {
        return `ACL ${acl.id} 拒绝了该流量 (${srcIp} -> ${dstIp})`;
      }
      return null; // 命中 permit，放行
    }
    return null;
  }

  /** 报文入方向：进入设备时检查入接口绑定的 ACL */
  function checkAcl(device, srcIp, dstIp, ingressPortId, ingressVlanId) {
    return checkAclBound(device, srcIp, dstIp, 'inbound', ingressPortId, ingressVlanId);
  }

  /** 报文出方向：从出接口发出时检查该接口绑定的 ACL */
  function checkAclOutbound(device, srcIp, dstIp, egress) {
    if (!egress) return null;
    return checkAclBound(
      device,
      srcIp,
      dstIp,
      'outbound',
      egress.kind === 'port' ? egress.portId : null,
      egress.kind === 'vlanif' ? egress.vlanId : null
    );
  }
