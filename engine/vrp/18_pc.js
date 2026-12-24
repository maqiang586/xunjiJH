/* 华为命令行 · PC 专用命令 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* --------------------------- PC 专用命令 --------------------------- */

  function cmdIpconfig(dev, args) {
    const p = dev.ports[0];
    if (args[1] === '/renew' || args[1] === '/refresh') {
      return { lines: doDhcp(dev), device: dev };
    }
    if (args[1] === '/release') {
      p.ip = null;
      p.mask = null;
      p.gateway = null;
      return { lines: ['IP 地址已释放。'], device: dev };
    }
    const out = ['', 'Windows IP Configuration', ''];
    out.push('Ethernet adapter Ethernet0/0/0:');
    out.push('');
    out.push('   Connection-specific DNS Suffix  . :');
    out.push('   Link-local IPv6 Address . . . . . : fe80::1%4');
    out.push(`   IPv4 Address. . . . . . . . . . . : ${p.ip || '（未配置）'}`);
    out.push(`   Subnet Mask . . . . . . . . . . . : ${p.ip ? E.prefixToMask(p.mask) : '（未配置）'}`);
    out.push(`   Default Gateway . . . . . . . . . : ${p.gateway || '（未配置）'}`);
    if (p.ip && !p.gateway) {
      out.push('');
      out.push('// 提示：没有默认网关，只能访问同网段主机。跨网段请执行 ip <地址> <掩码> <网关>。');
    }
    if (p.dhcp) out.push('   DHCP Enabled. . . . . . . . . . . : Yes');
    else out.push('   DHCP Enabled. . . . . . . . . . . : No');
    return { lines: out, device: dev };
  }

  function cmdPing6(dev, dstRaw) {
    if (!dstRaw) return errIncomplete('ping ipv6');
    const dst = E.normIpv6(dstRaw);
    if (!dst) return errWrong(dstRaw);
    const res = E.ping6(dev, dst);
    const out = [`PING ${dst}: 56 data bytes, press CTRL_C to break`];
    if (res.ok) {
      for (let i = 1; i <= 4; i++) {
        out.push(`    Reply from ${dst}: bytes=56 Sequence=${i} ttl=${Math.max(1, 64 - res.path.length + 1)} time=${1 + i} ms`);
      }
      out.push('');
      out.push(`--- ${dst} ping statistics ---`);
      out.push('    4 packet(s) transmitted');
      out.push('    4 packet(s) received');
      out.push('    0.00% packet loss');
      return { lines: out, traffic: res };
    }
    out.push('    Request time out');
    out.push('');
    out.push(`--- ${dst} ping statistics ---`);
    out.push('    4 packet(s) transmitted');
    out.push('    0 packet(s) received');
    out.push('    100.00% packet loss');
    out.push(`失败原因：${res.reason}`);
    return { lines: out, traffic: res };
  }

  function cmdDisplayIpv6Interface(dev, brief) {
    void brief;
    const rows = [padEnd('Interface', 34) + padEnd('PHY', 6) + 'IPv6 Address'];
    for (const p of dev.ports) {
      if (isHost(dev)) break;
      const up = p.cableId && !p.shutdown;
      const v6 = p.ipv6 && p.ipv6.addr ? `${p.ipv6.addr}/${p.ipv6.prefix}` : 'unassigned';
      rows.push(padEnd(p.name, 34) + padEnd(up ? 'up' : 'down', 6) + v6);
    }
    for (const vi of dev.vlanifs) {
      const v6 = vi.ipv6 && vi.ipv6.addr ? `${vi.ipv6.addr}/${vi.ipv6.prefix}` : 'unassigned';
      rows.push(padEnd(`Vlanif${vi.vlanId}`, 34) + padEnd(vi.enabled ? 'up' : 'down', 6) + v6);
    }
    if (!dev.ipv6Enabled && dev.type !== 'pc') {
      rows.push('');
      rows.push('// 提示：本机没有执行 ipv6（全局未开启 IPv6），接口地址不会生效。');
    }
    return rows;
  }

  function cmdDisplayIpv6Routing(dev) {
    if (!dev.ipv6Enabled) return ['Error: IPv6 is not enabled.', '// 提示：先在系统视图执行 ipv6。'];
    const out = ['Route Flags: R - relay, D - download to fib', '-'.repeat(80)];
    out.push(padEnd('Destination', 34) + padEnd('Proto', 8) + padEnd('Pre', 5) + padEnd('Cost', 5) + padEnd('Flags', 6) + 'NextHop');
    let n = 0;
    for (const i of E.l3Interfaces6(dev)) {
      out.push(padEnd(`${i.addr}/${i.prefix}`, 34) + padEnd('Direct', 8) + padEnd('0', 5) + padEnd('0', 5) + padEnd('D', 6) + i.addr);
      n++;
    }
    for (const r of dev.routes.filter((x) => x.family === 'v6')) {
      out.push(
        padEnd(`${r.dest}/${r.prefix}`, 34) +
          padEnd(r.proto, 8) +
          padEnd(String(r.pre == null ? 60 : r.pre), 5) +
          padEnd(String(r.cost || 0), 5) +
          padEnd('RD', 6) +
          (r.nextHop || '-')
      );
      n++;
    }
    if (!n) out.push('(没有 IPv6 路由 —— 先给接口配 ipv6 address)');
    return out;
  }

  function cmdDisplayIpv6Neighbors(dev) {
    const list = E.ipv6Neighbors(dev);
    if (!list.length) return ['  (没有 IPv6 邻居 —— 对端要配 IPv6 地址，且链路二层可达)'];
    const out = [padEnd('IPv6 Address', 40) + padEnd('MAC', 20) + padEnd('Interface', 26) + 'Device'];
    for (const nb of list) out.push(padEnd(nb.addr, 40) + padEnd(nb.mac, 20) + padEnd(nb.iface, 26) + nb.device);
    return out;
  }

  function doDhcp(pc) {
    const found = E.findDhcpServer(pc);
    if (!found) {
      return [
        'DHCP 请求失败：没有找到可用的 DHCP 服务器。',
        '请检查：① 服务器是否执行 dhcp enable ② 是否创建 ip pool ③ 三层接口是否配置 dhcp select global ④ 链路与 VLAN 是否正确。',
        '跨网段的话还要配中继：网关接口下 dhcp select relay + dhcp relay server-ip <服务器地址>。'
      ];
    }
    const { server, pool } = found;
    server.dhcp.leases = server.dhcp.leases || [];
    // 同一台主机（按 MAC）续租拿回原来的地址（DHCP 客户端会请求上次的地址，服务器有记录就给）
    const mine = server.dhcp.leases.find((l) => l.mac === E.macOf(pc) && l.poolName === pool.name);
    const usedIps = server.dhcp.leases.map((l) => l.ip);
    const ip = mine ? mine.ip : E.allocateFromPool(server, pool, usedIps);
    if (!ip) return ['DHCP 请求失败：地址池中没有空闲地址。'];
    if (mine) server.dhcp.leases = server.dhcp.leases.filter((l) => l !== mine);
    const p = pc.ports[0];
    p.ip = ip;
    p.mask = pool.mask;
    p.gateway = pool.gateway;
    p.dhcp = true;
    server.dhcp.leases.push({ ip, mac: E.macOf(pc), poolName: pool.name, t: Date.now() });
    const lines = [
      `已通过 DHCP 获取地址：${ip}/${pool.mask}`,
      `  网关：${pool.gateway || '--'}    DNS：${pool.dns || '--'}`
    ];
    if (found.relayed) {
      lines.push(
        `  （经 DHCP 中继：${found.relayDev.hostname} ${found.relayIface} → 服务器 ${server.hostname} ${found.relayIp}，地址池 ${pool.name}）`
      );
      if (!found.backOk) {
        lines.push('');
        lines.push('// 注意：服务器上没有到客户端网段的路由 —— 请求能到、回应回不来，真机上拿不到地址。');
        lines.push(`//   在 ${server.hostname} 上补一条回程路由（或把该网段也通告出去）。`);
      }
    } else {
      lines.push(`  （来自 ${server.hostname} 的地址池 ${pool.name}）`);
    }
    // 地址池漏配 gateway-list 是「PC 上 ping 不通、路由器上能通」最常见的原因，必须当场提醒
    if (!pool.gateway) {
      lines.push('');
      lines.push('// 注意：这个地址池没有配置 gateway-list，所以这台 PC 没有默认网关 —— 只能访问同网段，跨网段一律不通。');
      lines.push(`//   进地址池视图补：ip pool ${pool.name} → gateway-list <网关地址>，然后让这台 PC 重新 dhcp。`);
    }
    return lines;
  }
