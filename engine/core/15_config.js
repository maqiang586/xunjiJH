/* 引擎 · 配置回显 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 配置回显 ------------------------------ */

  /**
   * 单个端口的非缺省配置行（不含 `interface xxx` 行本身）。
   * display current-configuration 与接口视图下的 display this 共用这一份，
   * 避免两处各写一遍导致回显不一致。
   */
  /** 一条 VRRP 组的配置行（缺省值不写：优先级 100、抢占开启、通告 1s） */
  function vrrpConfigLines(g) {
    const out = [` vrrp vrid ${g.vrid} virtual-ip ${g.virtualIp}`];
    if (g.priority != null && g.priority !== 100) out.push(` vrrp vrid ${g.vrid} priority ${g.priority}`);
    if (g.preempt === false) out.push(` undo vrrp vrid ${g.vrid} preempt-mode`);
    else if (g.preemptDelay) out.push(` vrrp vrid ${g.vrid} preempt-mode timer delay ${g.preemptDelay}`);
    if (g.adverInterval && g.adverInterval !== 1) out.push(` vrrp vrid ${g.vrid} timer adver ${g.adverInterval}`);
    return out;
  }

  /** VLAN 列表 → 真机写法：连续号合并成「a to b」（VRP 手册 vlan batch / port trunk allow-pass vlan 示例：vlan batch 10 20 30 to 33） */
  function vlanListCfg(arr) {
    const v = [...new Set(arr.map(Number))].sort((a, b) => a - b), out = [];
    for (let i = 0; i < v.length; ) { let j = i; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; out.push(j > i ? `${v[i]} to ${v[j]}` : String(v[i])); i = j + 1; }
    return out.join(' ');
  }

  function portConfigLines(dev, p) {
    const lines = [];
    if (p.desc) lines.push(` description ${p.desc}`);
    if (p.mode === 'trunk') {
      lines.push(' port link-type trunk');
      // 真机 display current-configuration：VLAN 1 是缺省放行的不写；去掉了才写 undo port trunk allow-pass vlan 1；全放行写 2 to 4094
      if (p.allowedVlans === 'all') {
        lines.push(' port trunk allow-pass vlan 2 to 4094');
      } else if (Array.isArray(p.allowedVlans)) {
        if (!p.allowedVlans.includes(1)) lines.push(' undo port trunk allow-pass vlan 1');
        const rest = p.allowedVlans.filter((v) => v !== 1);
        if (rest.length) lines.push(` port trunk allow-pass vlan ${vlanListCfg(rest)}`);
      }
    }
    if (p.mode === 'hybrid') {
      lines.push(' port link-type hybrid');
      lines.push(` port hybrid pvid vlan ${p.vlan}`);
    }
    // 真机 display current-configuration：配过 access 的口先写 port link-type access，再写 port default vlan
    if (p.mode === 'access' && p.vlan !== 1) { lines.push(' port link-type access'); lines.push(` port default vlan ${p.vlan}`); }
    // 真机：路由器 / 防火墙的口本来就是三层口，没有 undo portswitch（写了上真机会报错）；LoopBack、Tunnel 等逻辑口也没有。只有交换机切成三层的物理口才写
    if (p.mode === 'routed' && dev.type === 'switch' && !/^(LoopBack|Tunnel|NULL|Vlanif|Eth-Trunk)/i.test(p.name)) lines.push(' undo portswitch');
    if (p.ip) lines.push(` ip address ${p.ip} ${prefixToMask(p.mask)}`);
    if (p.ipv6 && p.ipv6.addr) {
      lines.push(' ipv6 enable');
      lines.push(` ipv6 address ${p.ipv6.addr} ${p.ipv6.prefix}`);
    }
    if (p.dhcpRelay && p.dhcpRelay.enabled) {
      lines.push(' dhcp select relay');
      for (const s of p.dhcpRelay.servers || []) lines.push(` dhcp relay server-ip ${s}`);
    } else if (p.dhcpSelect) {
      lines.push(' dhcp select global');
    }
    if (p.trunkId != null) lines.push(` eth-trunk ${p.trunkId}`);
    if (p.stpEdged) lines.push(' stp edged-port enable');
    if (p.bpduProtect) lines.push(' bpdu-protection');
    if (p.portSec && p.portSec.enabled) {
      lines.push(' port-security enable');
      lines.push(` port-security max-mac-num ${p.portSec.maxMac}`);
    }
    for (const b of dev.aclBindings.filter((b) => b.portId === p.id)) {
      lines.push(` traffic-filter ${b.direction} acl ${b.aclId}`);
    }
    if (p.nat && p.nat.aclId != null) {
      lines.push(` nat outbound ${p.nat.aclId}${p.nat.addrGroup != null ? ' address-group ' + p.nat.addrGroup : ''}`);
    }
    for (const ns of p.natServers || []) {
      const gp = ns.globalPort ? ` ${ns.globalPort}` : '';
      const ip = ns.insidePort ? ` ${ns.insidePort}` : '';
      lines.push(
        ` nat server${ns.proto ? ' protocol ' + ns.proto : ''} global ${ns.globalIp}${gp} inside ${ns.insideIp}${ip}`
      );
    }
    for (const g of (dev.vrrp || []).filter((x) => x.portId === p.id)) lines.push(...vrrpConfigLines(g));
    for (const pol of (dev.ipsec && dev.ipsec.policies) || []) {
      if (pol.applied && pol.ifaceName === p.name) lines.push(` ipsec policy ${pol.name}`);
    }
    if (p.shutdown) lines.push(' shutdown');
    return lines;
  }

  /**
   * 单个 Vlanif 的非缺省配置行（不含 `interface Vlanifx` 行本身）。
   * display current-configuration 与 Vlanif 视图下的 display this 共用这一份。
   */
  function vlanifConfigLines(dev, vi) {
    const lines = [];
    if (vi.desc) lines.push(` description ${vi.desc}`);
    if (vi.ip) lines.push(` ip address ${vi.ip} ${prefixToMask(vi.mask)}`);
    if (vi.ipv6 && vi.ipv6.addr) {
      lines.push(' ipv6 enable');
      lines.push(` ipv6 address ${vi.ipv6.addr} ${vi.ipv6.prefix}`);
    }
    if (vi.dhcpRelay && vi.dhcpRelay.enabled) {
      lines.push(' dhcp select relay');
      for (const s of vi.dhcpRelay.servers || []) lines.push(` dhcp relay server-ip ${s}`);
    } else if (vi.dhcpSelect) {
      lines.push(' dhcp select global');
    }
    for (const b of (dev.aclBindings || []).filter((b) => b.vlanifId === vi.vlanId)) {
      lines.push(` traffic-filter ${b.direction} acl ${b.aclId}`);
    }
    for (const g of (dev.vrrp || []).filter((x) => x.vlanifId === vi.id)) lines.push(...vrrpConfigLines(g));
    if (!vi.enabled) lines.push(' shutdown');
    return lines;
  }

  /**
   * 单个子接口的非缺省配置行（不含 `interface X.n` 行本身）。
   * 单臂路由的三件套：dot1q termination vid（脱 VLAN 标签）、ip address、arp broadcast enable。
   */
  function subifConfigLines(dev, s) {
    const lines = [];
    if (s.desc) lines.push(` description ${s.desc}`);
    if (s.vid != null) lines.push(` dot1q termination vid ${s.vid}`);
    if (s.ip) lines.push(` ip address ${s.ip} ${prefixToMask(s.mask)}`);
    if (s.arpBroadcast) lines.push(' arp broadcast enable');
    if (!s.enabled) lines.push(' shutdown');
    return lines;
  }

  /** 一条 ACL 规则回显成 VRP 配置行的样子 */
  function aclRuleText(r) {
    const parts = [`rule ${r.ruleId} ${r.action}`];
    if (r.proto) parts.push(r.proto);
    // 真机显示：主机反掩码写成 0（rule 5 permit source 10.1.1.1 0）
    const wc = (w) => (!w || w === '0.0.0.0' ? '0' : w);
    if (r.src) parts.push(`source ${r.src} ${wc(r.srcWildcard)}`);
    if (r.dst) parts.push(`destination ${r.dst} ${wc(r.dstWildcard)}`);
    if (r.dport) parts.push(`destination-port ${r.dport.text}`);
    if (r.sport) parts.push(`source-port ${r.sport.text}`);
    if (r.icmpType) parts.push(`icmp-type ${r.icmpType}`);
    if (r.timeRange) parts.push(`time-range ${r.timeRange}`);
    if (r.logging) parts.push('logging');
    return parts.join(' ');
  }

  /** 策略里的地址条件 → 配置文本（192.168.1.0/24 → "192.168.1.0 mask 255.255.255.0"） */
  function addrCfg(a) {
    if (!a || a === 'any' || !a.ip) return 'any';
    return a.prefix == null || a.prefix === 32 ? a.ip : `${a.ip} mask ${prefixToMask(a.prefix)}`;
  }

  function runningConfig(dev) {
    const out = ['#', `sysname ${dev.hostname}`, '#'];
    if (isHost(dev)) {
      // Linux 服务器要写一行 os，否则导出的配置读回来就变回 Windows（这条是模拟器命令）
      if (dev.type === 'server' && dev.os === 'linux') {
        out.push('# 系统：Linux（CentOS 7 风格）—— os linux 是模拟器专用命令，真机需重装系统');
        out.push('os linux');
      }
      const p = dev.ports[0];
      if (p.ip) {
        out.push(`ip address ${p.ip} ${prefixToMask(p.mask)}`);
        if (p.gateway) out.push(`ip gateway ${p.gateway}`);
      }
      if (p.ipv6 && p.ipv6.addr) {
        out.push(`ipv6 address ${p.ipv6.addr} ${p.ipv6.prefix}`);
        if (p.ipv6.gw) out.push(`ipv6 gateway ${p.ipv6.gw}`);
      }
      if (p.dns) out.push(`dns ${p.dns}`);
      if (dev.type === 'server') {
        const svc = dev.services || {};
        if (svc.http) out.push('http server enable');
        if (svc.dns) out.push('dns server enable');
        if (svc.ftp) out.push('ftp server enable');
        for (const r of dev.dnsRecords || []) out.push(`dns add ${r.name} ${r.ip}`);
      }
      return out;
    }

    /* 防火墙：安全区域与安全策略。顺序按真机习惯（区域在前，策略在后），导入时也按这个顺序重放 */
    if (dev.type === 'firewall') {
      for (const z of ['trust', 'untrust', 'dmz']) {
        const arr = (dev.zones && dev.zones[z]) || [];
        if (!arr.length) continue;
        out.push(`firewall zone ${z}`);
        for (const n of arr) out.push(` add interface ${n}`);
        out.push('#');
      }
      const pols = dev.securityPolicies || [];
      if (pols.length) {
        out.push('security-policy');
        for (const r of pols) {
          out.push(` rule name ${r.name}`);
          if (r.srcZone && r.srcZone !== 'any') out.push(`  source-zone ${r.srcZone}`);
          if (r.dstZone && r.dstZone !== 'any') out.push(`  destination-zone ${r.dstZone}`);
          if (r.srcAddr && r.srcAddr !== 'any') out.push(`  source-address ${addrCfg(r.srcAddr)}`);
          if (r.dstAddr && r.dstAddr !== 'any') out.push(`  destination-address ${addrCfg(r.dstAddr)}`);
          if (r.service && r.service !== 'any') out.push(`  service ${r.service}`);
          out.push(`  action ${r.action}`);
          if (r.desc) out.push(`  description ${r.desc}`);
        }
        out.push('#');
      }
    }

    /* IPsec VPN：提议 → IKE 对端 → 策略（接口上的应用在端口段里写） */
    const ipsec = dev.ipsec || {};
    for (const p of ipsec.proposals || []) {
      out.push(`ipsec proposal ${p.name}`);
      out.push(` esp encryption-algorithm ${p.enc}`);
      out.push(` esp authentication-algorithm ${p.auth}`);
      out.push('#');
    }
    for (const p of ipsec.ikePeers || []) {
      out.push(`ike peer ${p.name} v${p.version || 1}`);
      if (p.remoteAddress) out.push(` remote-address ${p.remoteAddress}`);
      if (p.psk) out.push(` pre-shared-key cipher ${p.psk}`);
      out.push('#');
    }
    for (const pol of ipsec.policies || []) {
      out.push(`ipsec policy ${pol.name} ${pol.seq} isakmp`);
      if (pol.aclId != null) out.push(` security acl ${pol.aclId}`);
      if (pol.peerName) out.push(` ike-peer ${pol.peerName}`);
      if (pol.proposalName) out.push(` proposal ${pol.proposalName}`);
      out.push('#');
    }

    // 真实 VRP 里没有附加属性的 VLAN 会合并成 vlan batch，有描述/名称的单独成段
    const meta = dev.vlanMeta || {};    const plainVlans = dev.vlans.filter((v) => {
      const m = meta[v];
      return !m || (!m.desc && !m.name);
    });
    const namedVlans = dev.vlans.filter((v) => plainVlans.indexOf(v) < 0).sort((a, b) => a - b);
    const batchVlans = plainVlans.filter((v) => v !== 1).sort((a, b) => a - b);
    if (batchVlans.length) {
      out.push(`vlan batch ${vlanListCfg(batchVlans)}`);
      out.push('#');
    }
    // STP 全局参数：非缺省才写，缺省不写（导入时缺省值由设备模板给）
    const stpLines = [];
    if (dev.stp && dev.stp.mode && dev.stp.mode !== 'mstp') stpLines.push(`stp mode ${dev.stp.mode}`);
    if (dev.stp && dev.stp.priority != null && dev.stp.priority !== 32768) stpLines.push(`stp priority ${dev.stp.priority}`);
    if (stpLines.length) {
      out.push(...stpLines);
      out.push('#');
    }

    if (dev.ipv6Enabled) {
      out.push('ipv6');
      out.push('#');
    }

    // 设备管理：AAA 本地用户 / Telnet 服务 / VTY 认证（缺省值不写，保持配置干净）
    if (dev.aaa && dev.aaa.enabled && (dev.aaa.users || []).length) {
      out.push('aaa');
      for (const u of dev.aaa.users) {
        if (u.password) out.push(` local-user ${u.name} password irreversible-cipher ${u.password}`);
        if (u.level != null) out.push(` local-user ${u.name} privilege level ${u.level}`);
        if (u.serviceType) out.push(` local-user ${u.name} service-type ${u.serviceType}`);
      }
      out.push('#');
    }
    if (dev.telnetServer) {
      out.push('telnet server enable');
      out.push('#');
    }
    if (dev.sshServer) {
      out.push('stelnet server enable');
      out.push('#');
    }
    if (dev.vty && (dev.vty.authMode !== 'none' || dev.vty.protocol !== 'all' || dev.vty.password || dev.vty.idleTimeout !== 10)) {
      out.push('user-interface vty 0 4');
      out.push(` authentication-mode ${dev.vty.authMode}`);
      if (dev.vty.protocol !== 'all') out.push(` protocol inbound ${dev.vty.protocol}`);
      if (dev.vty.password) out.push(` set authentication password cipher ${dev.vty.password}`);
      if (dev.vty.idleTimeout !== 10) out.push(` idle-timeout ${dev.vty.idleTimeout} 0`);
      out.push('#');
    }

    for (const v of namedVlans) {
      const m = meta[v] || {};
      out.push(`vlan ${v}`);
      if (m.desc) out.push(` description ${m.desc}`);
      if (m.name) out.push(` name ${m.name}`);
      out.push('#');
    }
    if (dev.dhcp.enabled) {
      out.push('dhcp enable');
      out.push('#');
    }
    if (dev.acl.length) {
      for (const a of dev.acl) {
        out.push(`acl number ${a.id}`);
        if (a.desc) out.push(` description ${a.desc}`);
        if (a.step && a.step !== 5) out.push(` step ${a.step}`);
        for (const r of a.rules) out.push(' ' + aclRuleText(r));
        out.push('#');
      }
    }
    for (const g of dev.natAddrGroups || []) {
      // 路由器（AR）是一行写法；防火墙（USG）是地址池视图 + section
      if (dev.type !== 'firewall' && (g.sections || []).length === 1) { out.push(`nat address-group ${g.id} ${g.sections[0].start} ${g.sections[0].end}`); out.push('#'); continue; }
      out.push(`nat address-group ${g.id}`);
      for (const s of g.sections || []) out.push(` section ${s.index} ${s.start} ${s.end}`);
      out.push('#');
    }
    // 全局地址池在接口之前（AR display current-configuration：dhcp enable → ip pool → aaa → interface）
    for (const pl of dev.dhcp.pools) {
      if (pl.ifacePool) continue; // 接口地址池的配置写在接口下（dhcp select interface）
      out.push(`ip pool ${pl.name}`);
      out.push(` network ${pl.network} mask ${prefixToMask(pl.mask)}`);
      if (pl.gateway) out.push(` gateway-list ${pl.gateway}`);
      if (pl.dns) out.push(` dns-list ${pl.dns}`);
      for (const e of pl.excluded || []) out.push(` excluded-ip-address ${e}`);
      if (pl.leaseDays) out.push(` lease day ${pl.leaseDays}`);
      out.push('#');
    }
    for (const vi of dev.vlanifs) {
      out.push(`interface Vlanif${vi.vlanId}`);
      out.push(...vlanifConfigLines(dev, vi));
      out.push('#');
    }
    for (const s of dev.subifs || []) {
      out.push(`interface ${subifName(dev, s)}`);
      out.push(...subifConfigLines(dev, s));
      out.push('#');
    }
    // Eth-Trunk 段放在物理口之前（真机顺序；粘到真机时成员口的 eth-trunk 1 要求聚合口已存在）
    for (const t of ethTrunks(dev)) {
      out.push(`interface Eth-Trunk${t.id}`);
      // 缺省 manual 不显示；LACP 写 mode lacp（VRP V200R005 起的写法）
      if (t.mode === 'lacp') out.push(' mode lacp');
      out.push('#');
    }
    for (const p of dev.ports) {
      const lines = portConfigLines(dev, p);
      if (lines.length) {
        out.push(`interface ${p.name}`);
        out.push(...lines);
        out.push('#');
      }
    }
    for (const g of dev.portGroups || []) {
      out.push(`port-group ${g.name}`);
      for (const id of g.memberIds) {
        const p = dev.ports.find((x) => x.id === id);
        if (p) out.push(` group-member ${p.name}`);
      }
      out.push('#');
    }
    if (dev.ospf.enabled) {
      out.push(`ospf ${dev.ospf.pid || 1} router-id ${dev.ospf.routerId || '0.0.0.0'}`);
      for (const a of dev.ospf.areas) {
        out.push(` area ${fmtArea(a.areaId)}`);
        for (const n of a.networks) out.push(`  network ${n.ip} ${n.wildcard}`);
      }
      out.push('#');
    }
    if (dev.rip && dev.rip.enabled) {
      out.push(`rip ${dev.rip.pid || 1}`);
      if ((dev.rip.version || 1) !== 1) out.push(` version ${dev.rip.version}`);
      for (const n of dev.rip.networks) out.push(` network ${n.ip}${n.wildcard ? ' ' + n.wildcard : ''}`);
      for (const s of dev.rip.silent || []) out.push(` silent-interface ${s}`);
      out.push('#');
    }
    for (const r of dev.routes.filter((x) => x.proto === 'Static' && x.family === 'v6')) {
      out.push(`ipv6 route-static ${r.dest} ${r.prefix} ${r.nextHop}`);
    }
    for (const r of dev.routes.filter((x) => x.proto === 'Static' && x.family !== 'v6')) {
      out.push(`ip route-static ${r.dest} ${prefixToMask(r.mask)} ${r.blackhole ? 'NULL0' : r.nextHop}` +
        (r.pre != null && r.pre !== 60 ? ` preference ${r.pre}` : '') + (r.extra ? ` ${r.extra}` : ''));
    }
    if (!dev.savedConfig) out.push('return');
    return out;
  }

  function fmtArea(id) {
    if (typeof id === 'number') return String(id);
    return id;
  }

  function ethTrunks(dev) {
    const map = new Map();
    for (const p of dev.ports) {
      if (p.trunkId == null) continue;
      if (!map.has(p.trunkId)) map.set(p.trunkId, { id: p.trunkId, mode: p.trunkMode || 'lacp', members: [] });
      map.get(p.trunkId).members.push(p);
    }
    return [...map.values()];
  }
