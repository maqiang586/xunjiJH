/* 引擎 · 防火墙（USG6000V） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 防火墙（USG6000V） ------------------------------ */

  const ZONE_NAMES = ['local', 'trust', 'untrust', 'dmz'];

  /** GigabitEthernet1/0/10 → GE1/0/10（回显里用短名，和 display 输出一致） */
  function shortIface(name) {
    return String(name || '')
      .replace(/^GigabitEthernet/i, 'GE')
      .replace(/^XGigabitEthernet/i, 'XGE')
      .replace(/^Ethernet/i, 'E');
  }

  /** 接口名 → 所在安全区域；不属于任何区域返回 null（真机上这种接口不收发报文） */
  function zoneOf(device, ifaceName) {
    if (!device.zones || !ifaceName) return null;
    for (const z of ZONE_NAMES) {
      if ((device.zones[z] || []).indexOf(ifaceName) >= 0) return z;
    }
    return null;
  }

  /** 策略里的地址条件：{ ip, prefix } 或 'any'（null/undefined 也当 any） */
  function addrMatch(rule, ip) {
    if (!rule || rule === 'any' || !rule.ip) return true;
    if (!isValidIp(ip)) return false;
    if (rule.prefix == null) return ip === rule.ip;
    const m = prefixToMask(rule.prefix);
    return ((ipToInt(ip) & m) >>> 0) === ((ipToInt(rule.ip) & m) >>> 0);
  }

  /** 策略里的服务条件：any / icmp / http / https / dns / ftp */
  function serviceMatch(policyService, service) {
    const want = String(policyService || 'any').toLowerCase();
    if (want === 'any') return true;
    return want === String(service || 'icmp').toLowerCase();
  }

  function recordFwSession(device, srcIp, dstIp, srcZone, dstZone, policy, service) {
    const list = device.fwSessions || (device.fwSessions = []);
    const key = `${srcIp}|${dstIp}|${srcZone}|${dstZone}|${service}`;
    if (list.some((s) => `${s.srcIp}|${s.dstIp}|${s.srcZone}|${s.dstZone}|${s.service}` === key)) return;
    list.push({ srcIp, dstIp, srcZone, dstZone, policy, service, at: Date.now() });
    if (list.length > 64) list.shift();
  }

  /**
   * 防火墙区域间策略检查。放行返回 null，拒绝返回 { reason }。
   *
   * 三条和真机一致、也是学生最容易踩的行为：
   *   ① 接口没加入安全区域 → 报文直接丢弃（不是「放行」）—— 最常见的漏配；
   *   ② 区域间**缺省策略是 deny**，只放行写了 permit 的流量（和交换机的 ACL 相反）；
   *   ③ 策略自上而下匹配，命中第一条就停。
   * 例外：local 区（防火墙自身接口）默认放行，否则连 ping 管理地址都进不来。
   */
  function checkFirewall(device, srcIp, dstIp, ingressPortId, egressName, service) {
    const inPort = ingressPortId ? Net.getPort(device, ingressPortId) : null;
    const inName = inPort ? inPort.name : null;
    const srcZone = inName ? zoneOf(device, inName) : 'local';
    const dstZone = egressName ? zoneOf(device, egressName) : 'local';

    if (inName && !srcZone) {
      return {
        reason:
          `${device.hostname} 的入接口 ${shortIface(inName)} 不属于任何安全区域，报文被丢弃` +
          '（先 firewall zone trust / untrust，再 add interface）'
      };
    }
    if (egressName && !dstZone) {
      return {
        reason:
          `${device.hostname} 的出接口 ${shortIface(egressName)} 不属于任何安全区域，报文被丢弃` +
          '（先 firewall zone trust / untrust，再 add interface）'
      };
    }
    if (srcZone === 'local' || dstZone === 'local') return null;

    const svc = service || 'icmp';
    for (const p of device.securityPolicies || []) {
      if (p.srcZone && p.srcZone !== 'any' && p.srcZone !== srcZone) continue;
      if (p.dstZone && p.dstZone !== 'any' && p.dstZone !== dstZone) continue;
      if (!serviceMatch(p.service, svc)) continue;
      if (!addrMatch(p.srcAddr, srcIp)) continue;
      if (!addrMatch(p.dstAddr, dstIp)) continue;
      if (p.action === 'permit') {
        recordFwSession(device, srcIp, dstIp, srcZone, dstZone, p.name, svc);
        return null;
      }
      return {
        reason: `${device.hostname} 的安全策略 ${p.name} 拒绝：${srcZone}(${srcIp}) → ${dstZone}(${dstIp}) ${svc}`
      };
    }
    return {
      reason:
        `${device.hostname} 上没有匹配的安全策略，按缺省策略 deny 丢弃：` +
        `${srcZone}(${srcIp}) → ${dstZone}(${dstIp}) ${svc}（在 security-policy 里加一条 action permit 的规则）`
    };
  }

  /* 业务 → 协议 / 端口（ACL 的协议、端口号匹配用；ping 是 icmp） */
  const SERVICE_FLOW = {
    icmp: { proto: 'icmp' }, http: { proto: 'tcp', dport: 80 }, https: { proto: 'tcp', dport: 443 }, www: { proto: 'tcp', dport: 80 },
    dns: { proto: 'udp', dport: 53 }, ftp: { proto: 'tcp', dport: 21 }, telnet: { proto: 'tcp', dport: 23 }, ssh: { proto: 'tcp', dport: 22 },
    smtp: { proto: 'tcp', dport: 25 }, dhcp: { proto: 'udp', dport: 67 }, tftp: { proto: 'udp', dport: 69 }, snmp: { proto: 'udp', dport: 161 }
  };
  const aclFlow = { service: null, device: null };
  function portMatch(cond, port) {
    if (!cond) return true;
    if (port == null) return false;
    switch (cond.op) {
      case 'eq': return port === cond.a;
      case 'neq': return port !== cond.a;
      case 'gt': return port > cond.a;
      case 'lt': return port < cond.a;
      case 'range': return port >= cond.a && port <= cond.b;
      default: return true;
    }
  }
  /** 时间段是否生效：dev.xcfg.timeRanges[名字] = [{ from:'08:00', to:'18:00', days:['working-day'] }] */
  function timeRangeActive(device, name) {
    const trs = device && device.xcfg && device.xcfg.timeRanges && device.xcfg.timeRanges[name];
    if (!trs || !trs.length) return false; // 引用了不存在的时间段：规则不生效（真机同样）
    const now = (globalThis.__nexClock && globalThis.__nexClock()) || new Date();
    const mins = now.getHours() * 60 + now.getMinutes(), day = now.getDay();
    const dayName = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][day];
    return trs.some((t) => {
      if (t.absFrom && now < t.absFrom) return false;
      if (t.absTo && now > t.absTo) return false;
      if (t.from == null) return true;
      const [fh, fm] = t.from.split(':').map(Number), [th, tm] = t.to.split(':').map(Number);
      const inTime = mins >= fh * 60 + fm && mins <= th * 60 + tm;
      const days = (t.days || ['daily']).map((x) => String(x).toLowerCase());
      const inDay = days.some((x) => x === 'daily' || x === String(day) || x.slice(0, 3) === dayName ||
        (x === 'working-day' && day >= 1 && day <= 5) || (x === 'off-day' && (day === 0 || day === 6)));
      return inTime && inDay;
    });
  }

  function matchAclRule(rule, srcIp, dstIp, flow) {
    // 协议 / 端口号 / 时间段：只有带了业务信息（转发检查时）才比较；策略预览等场景不带 flow，按地址匹配
    if (flow) {
      if (rule.timeRange && !timeRangeActive(flow.device, rule.timeRange)) return false;
      const f = SERVICE_FLOW[flow.service] || { proto: null };
      const rp = rule.proto && rule.proto !== 'ip' ? rule.proto : null;
      if (rp && /^\d+$/.test(rp)) {
        const num = { icmp: 1, tcp: 6, udp: 17 }[f.proto];
        if (num !== +rp) return false;
      } else if (rp && rp !== f.proto) return false;
      if (rule.dport && !portMatch(rule.dport, f.dport)) return false;
      if (rule.sport && !portMatch(rule.sport, f.sport)) return false;
      if (rule.icmpType && f.proto === 'icmp' && !/^(echo|echo-reply)$/.test(rule.icmpType)) return false;
    }
    if (rule.src) {
      const pfx = rule.srcPrefix == null ? wildcardToPrefix(rule.srcWildcard || '0.0.0.0') : rule.srcPrefix;
      if (pfx == null) return false;
      if (!sameSubnet(rule.src, pfx, srcIp)) return false;
    }
    if (rule.dst) {
      const pfx = rule.dstPrefix == null ? wildcardToPrefix(rule.dstWildcard || '0.0.0.0') : rule.dstPrefix;
      if (pfx == null) return false;
      if (!sameSubnet(rule.dst, pfx, dstIp)) return false;
    }
    return true;
  }
