/* 华为命令行 · RIP 显示 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ RIP 显示 ------------------------------ */

  /** display rip —— 真机格式（VRP V200R010 display rip 样例，按本模拟器有的参数显示） */
  function cmdDisplayRip(dev) {
    if (!dev.rip || !dev.rip.enabled) return ['Error: RIP is not enabled.'];
    E.recomputeRip();
    const rip = dev.rip, routes = dev.routes.filter((r) => r.proto === 'RIP');
    const ifs = dev.ripActiveIfaces || [];
    const sil = (rip.silent || []).length ? rip.silent.join(' ') : 'None';
    const x = (dev.xcfg && dev.xcfg.rip) || {};
    return [' Public VPN-instance', `    RIP process : ${rip.pid || 1}`, `       RIP version   : ${rip.version || 1}`, '       Preference    : 100',
      '       Checkzero     : Enabled', '       Default-cost  : 0', `       Summary       : ${x.summary === false ? 'Disabled' : 'Enabled'}`, '       Host-route    : Enabled',
      '       Maximum number of balanced paths : 8', '       Update time   : 30 sec           Age time : 180 sec', '       Garbage-collect time : 120 sec',
      '       Graceful restart  : Disabled', '       BFD               : Disabled', `       Silent-interfaces : ${sil}`,
      `       Default-route : ${x.defaultRoute ? 'Enabled' : 'Disabled'}`, '       Verify-source : Enabled', '       Networks : ']
      .concat(rip.networks.map((n) => '       ' + n.ip))
      .concat(['       Configured peers           : None', `       Number of routes in database : ${routes.length + ifs.length}`, `       Number of interfaces enabled : ${ifs.length}`,
        '       Triggered updates sent     : 0', '       Number of route changes    : 0', '       Number of replies to queries : 0', `       Number of routes in ADV DB : ${routes.length + ifs.length}`]);
  }

  /** display rip 1 route —— 按邻居列出学到的路由（VRP 样例：Destination/Mask  Nexthop  Cost  Tag  Flags  Sec） */
  function cmdDisplayRipRoute(dev) {
    if (!dev.rip || !dev.rip.enabled) return ['Error: RIP is not enabled.'];
    E.recomputeRip();
    const routes = dev.routes.filter((r) => r.proto === 'RIP');
    const out = [' Route Flags : R - RIP', '               A - Aging, G - Garbage-collect', ' ' + '-'.repeat(76)];
    const byPeer = new Map();
    for (const r of routes) { const k = `${r.nextHop}|${r.ifaceName || '-'}`; if (!byPeer.has(k)) byPeer.set(k, []); byPeer.get(k).push(r); }
    for (const [k, rs] of byPeer) {
      const [nh, ifn] = k.split('|');
      out.push(` Peer ${nh}  on ${ifn}`);
      out.push('      Destination/Mask        Nexthop     Cost   Tag     Flags   Sec');
      for (const r of rs) out.push(`${(r.dest + '/' + r.mask).padStart(22)}${String(r.nextHop).padStart(15)}${String(r.cost != null ? r.cost : 1).padStart(7)}${'0'.padStart(8)}${'RA'.padStart(9)}${'14'.padStart(8)}`);
    }
    return out;
  }

  function cmdDisplayRipRouting(dev) {
    if (!dev.rip || !dev.rip.enabled) return ['Error: RIP is not enabled.'];
    E.recomputeRip();
    const routes = dev.routes.filter((r) => r.proto === 'RIP');
    const out = [
      'Route Flags: R - relay, D - download to fib',
      '-'.repeat(78),
      `         Destinations : ${routes.length}        Routes : ${routes.length}`,
      '',
      'Destination/Mask    Proto   Pre  Cost      Flags NextHop         Interface',
      ''
    ];
    for (const r of routes) {
      out.push(
        padEnd(`${r.dest}/${r.mask}`, 20) +
          padEnd('RIP', 8) +
          padEnd(r.pre != null ? r.pre : 100, 5) +
          padEnd(r.cost != null ? r.cost : 1, 10) +
          padEnd('RD', 6) +
          padEnd(r.nextHop, 16) +
          (r.ifaceName || '-')
      );
    }
    if (!routes.length) out.push('// 还没有学到任何 RIP 路由：确认两端都 rip → network 通告了互联口所在网段。');
    return out;
  }

  function cmdDisplayRipNeighbor(dev) {
    if (!dev.rip || !dev.rip.enabled) return ['Error: RIP is not enabled.'];
    E.recomputeRip();
    const nbrs = dev.ripNeighbors || [];
    const out = ['Neighbor        Interface                         Peer', '-'.repeat(70)];
    for (const n of nbrs) out.push(padEnd(n.address, 16) + padEnd(n.iface, 34) + n.name);
    if (!nbrs.length) {
      out.push('(没有邻居)');
      out.push('');
      out.push('// 为什么没有邻居：');
      for (const l of E.ripPeerDiag(dev)) out.push('//   ' + l);
    }
    return out;
  }

  /** display ip pool [name 池名] —— 真机格式（VRP V200R010 样例）。地址统计：Total 不含网络号/广播，Disabled = 排除地址 + 网关 */
  function cmdDisplayIpPool(dev, name) {
    const pools = dev.dhcp.pools.filter((pl) => !name || pl.name === name);
    if (!pools.length) return [name ? `Error: The pool ${name} does not exist.` : 'Error: The IP pool does not exist.'];
    const stat = (pl) => {
      const total = pl.mask >= 31 ? 2 : Math.pow(2, 32 - pl.mask) - 2;
      const used = (dev.dhcp.leases || []).filter((l) => l.poolName === pl.name).length;
      let dis = 0;
      for (const e of pl.excluded || []) { const [a, b] = String(e).split(/\s+/); dis += b ? E.ipToInt(b) - E.ipToInt(a) + 1 : 1; }
      if (pl.gateway) dis += 1;
      return { total, used, dis, idle: Math.max(0, total - used - dis) };
    };
    const lease = (pl) => `${pl.leaseDays != null ? pl.leaseDays : 1} Days 0 Hours 0 Minutes`;
    const out = [];
    if (!name) {
      pools.forEach((pl, k) => {
        const s = stat(pl);
        out.push('  ' + '-'.repeat(77), `  Pool-name      : ${pl.name}`, `  Pool-No        : ${k}`, '  Position       : Local           Status           : Unlocked',
          `  Gateway-0      : ${pl.gateway || '-'}`, `  Network        : ${pl.network}`, `  Mask           : ${E.prefixToMask(pl.mask)}`, '  VPN instance   : --',
          '  IP address Statistic', `    Total       :${s.total}`, `    Used        :${padEnd(s.used, 11)}Idle        :${s.idle}`,
          `    Expired     :0          Conflict    :0          Disable   :${s.dis}`, '');
        if (!pl.gateway) out.push('  // 注意：没有 gateway-list —— 从这个池拿到地址的 PC 没有默认网关，跨网段 ping 不通。');
      });
      return out;
    }
    const pl = pools[0], s = stat(pl), k = dev.dhcp.pools.indexOf(pl);
    const first = E.intToIp((E.ipToInt(pl.network) + 1) >>> 0), last = E.intToIp((E.ipToInt(pl.network) + s.total) >>> 0);
    out.push(`  Pool-name      : ${pl.name}`, `  Pool-No        : ${k}`, `  Lease          : ${lease(pl)}`, '  Domain-name    : -',
      `  DNS-server0    : ${padEnd(pl.dns || '-', 16)}`, '  NBNS-server0   : -               ', '  Netbios-type   : -               ',
      '  Position       : Local           Status           : Unlocked', `  Gateway-0      : ${padEnd(pl.gateway || '-', 16)}`,
      `  Network        : ${pl.network}`, `  Mask           : ${E.prefixToMask(pl.mask)}`, '  VPN instance   : --', '  Logging        : Disable',
      '  Conflicted address recycle interval: -', `  Address Statistic: Total       :${padEnd(s.total, 10)}Used        :${s.used}`,
      `                     Idle        :${padEnd(s.idle, 10)}Expired     :0`, `                     Conflict    :0         Disabled    :${s.dis}`, '',
      ' ' + '-'.repeat(79), '  Network section ', '  Start           End             Total  Used Idle(Expired) Conflict Disabled', ' ' + '-'.repeat(79),
      '  ' + padEnd(first, 16) + padEnd(last, 16) + padEnd(s.total, 7) + padEnd(s.used, 9) + padEnd(`${s.idle}(0)`, 12) + padEnd(0, 9) + s.dis, ' ' + '-'.repeat(79));
    if (!pl.gateway) out.push('  // 注意：没有 gateway-list —— 从这个池拿到地址的 PC 没有默认网关，跨网段 ping 不通。');
    return out;
  }

  function cmdDisplayPortSecurity(dev) {
    const out = ['Port Security: ' + (dev.ports.some((p) => p.portSec.enabled) ? 'Enabled' : 'Disabled')];
    for (const p of dev.ports) {
      if (!p.portSec || !p.portSec.enabled) continue;
      out.push(`  ${p.name}: max-mac-num=${p.portSec.maxMac}, status=${p.cableId && !p.shutdown ? 'up' : 'down'}`);
    }
    return out;
  }
