/* 引擎 · NAT —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ NAT ------------------------------ */

  /**
   * 出口方向的 NAT 处理。
   *   · 私网源地址访问公网地址时，出口必须有匹配的 nat outbound，否则报文被丢弃
   *     （真实网络里公网设备没有回程路由，这是 NAT 存在的根本原因）
   *   · 命中 ACL 后把源地址换成出口接口地址（Easy IP）或地址池里的第一个地址
   *   · 转换结果记入会话表，供 display nat session all 查看
   * 返回 { translated } / { blocked, reason } / {}
   */
  function applyNatOnEgress(device, egress, srcIp, dstIp) {
    if (!srcIp || !dstIp) return {};
    if (isHost(device)) return {}; // PC 只管把包交给网关，NAT 是网关的事
    if (!isPrivateIp(srcIp) || isPrivateIp(dstIp)) return {}; // 只有「私网 → 公网」才需要转换

    const port = egress && egress.kind === 'port' ? Net.getPort(device, egress.portId) : null;
    const ifaceName = egress ? egress.name : '出口';
    const natCfg = port ? port.nat : null;

    if (natCfg && natCfg.aclId != null) {
      const acl = device.acl.find((a) => a.id === natCfg.aclId);
      // 按顺序找第一条命中的规则（真机 ACL 从上往下匹配），permit 才做转换；顺带记命中次数
      const hitRule = acl && acl.rules.find((r) => matchAclRule(r, srcIp, dstIp));
      if (hitRule && globalThis.__nexAclHit) hitRule.hits = (hitRule.hits || 0) + globalThis.__nexAclHit;
      const matched = !!(hitRule && hitRule.action === 'permit');
      if (matched) {
        const translated = natPublicAddr(device, port, natCfg);
        if (translated) {
          recordNatSession(device, port, srcIp, dstIp, translated);
          return { translated };
        }
        return {
          blocked: true,
          reason: `出口 ${ifaceName} 的 NAT 无法确定公网地址（Easy IP 需要接口已配置 IP，或地址池里要有可用地址）`
        };
      }
      return {
        blocked: true,
        reason: `私网源地址 ${srcIp} 未匹配 ACL ${natCfg.aclId}，出口 ${ifaceName} 不做 NAT 转换，报文被丢弃`
      };
    }

    if (port && port.ip && isPrivateIp(port.ip)) return {};
    return {
      blocked: true,
      reason: `私网源地址 ${srcIp} 无法在公网路由 —— 请在出口 ${ifaceName} 上配置 nat outbound（先建 ACL 指定源网段）`
    };
  }

  /** 取转换后的公网地址：配了地址池就用池里第一个地址，否则用出口接口地址（Easy IP） */
  function natPublicAddr(device, port, natCfg) {
    if (natCfg.addrGroup != null) {
      const g = (device.natAddrGroups || []).find((x) => x.id === natCfg.addrGroup);
      const sec = g && g.sections && g.sections[0];
      if (sec) return sec.start;
    }
    return port.ip || null;
  }

  /** 记录一条 NAT 会话（同一组「内网地址→目的地址」只记一条，便于阅读） */
  function recordNatSession(device, port, insideIp, dstIp, outsideIp) {
    device.natSessions = device.natSessions || [];
    if (device.natSessions.some((s) => s.inside === insideIp && s.dest === dstIp && s.outside === outsideIp)) return;
    const portNo = 1024 + (device.natSessions.length * 7) % 40000;
    device.natSessions.push({
      proto: 'ICMP',
      inside: insideIp,
      insidePort: portNo,
      outside: outsideIp,
      outsidePort: portNo,
      dest: dstIp,
      destPort: 0,
      iface: port.name,
      age: 0
    });
  }

  /** 该设备上是否配置了 NAT（供 CLI 判断提示文案） */
  function hasNatConfig(device) {
    return (device.ports || []).some((p) => p.nat && p.nat.aclId != null);
  }
