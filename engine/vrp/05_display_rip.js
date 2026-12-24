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

  function cmdDisplayIpPool(dev, name) {
    if (!dev.dhcp.pools.length) return ['Error: The IP pool does not exist.'];
    const out = [];
    for (const pl of dev.dhcp.pools) {
      if (name && pl.name !== name) continue;
      const total = pl.mask >= 31 ? 2 : Math.pow(2, 32 - pl.mask) - 2;
      const used = (dev.dhcp.leases || []).filter((l) => l.poolName === pl.name).length;
      out.push(`  Pool-name        : ${pl.name}`);
      out.push(`  Network          : ${pl.network}  Mask: ${E.prefixToMask(pl.mask)}`);
      out.push(`  Gateway          : ${pl.gateway || '--'}`);
      out.push(`  DNS              : ${pl.dns || '--'}`);
      for (const e of pl.excluded || []) out.push(`  Excluded-IP      : ${e}`);
      out.push(`  Total-IP         : ${total}   Used: ${used}   Idle: ${Math.max(0, total - used)}`);
      if (!pl.gateway) out.push('  // 注意：没有 gateway-list —— 从这个池拿到地址的 PC 没有默认网关，跨网段 ping 不通。');
      out.push('');
    }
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
