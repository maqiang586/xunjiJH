/* 华为命令行 · display interface（详细回显） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------- display interface（详细回显） ------------------- */

  function hwAddr(dev) {
    return E.macOf(dev).replace(/:/g, '-').toUpperCase();
  }

  /** 物理口详细回显：接近真实 VRP 的 display interface 排版 */
  function ethInterfaceLines(dev, p) {
    const up = E.Net.physUp(p) && !p.shutdown;
    const routed = p.mode === 'routed';
    const out = [];
    out.push(`${p.name} current state : ${up ? 'UP' : p.shutdown ? 'Administratively DOWN' : 'DOWN'}`);
    out.push(`Line protocol current state : ${up ? 'UP' : 'DOWN'}`);
    out.push(`Description:${p.desc || ''}`);

    if (routed) {
      out.push('Route Port,The Maximum Transmit Unit is 1500');
      out.push(`Internet Address is ${p.ip ? `${p.ip}/${p.mask}` : 'unassigned'}`);
    } else {
      out.push(`Switch Port, PVID : ${E.portVlan(p)}, TPID : 8100(Hex), The Maximum Frame Length is 9216`);
      out.push(`Port link-type : ${p.mode === 'trunk' ? 'Trunk' : p.mode === 'hybrid' ? 'Hybrid' : 'Access'}`);
      if (p.mode === 'trunk') {
        const list = p.allowedVlans === 'all' ? 'all' : (p.allowedVlans || []).join(', ');
        out.push(`Trunk VLAN List : ${list || 'none'}`);
      }
      const st = dev.stpState && dev.stpState.portRole ? dev.stpState.portRole[p.id] : null;
      if (st && st === 'alternate') out.push(`Stp Port State : DISCARDING   (端口被生成树阻塞)`);
    }

    out.push(`IP Sending Frames' Format is PKTFMT_ETHNT_2, Hardware address is ${hwAddr(dev)}`);
    // 介质：电口 COPPER、光口 FIBER；Combo 口按「实际插的是哪种」显示，没连就是 AUTO
    let portMode = 'COMMON COPPER';
    if (p.kind === 'COMBO') {
      const peer = p.cableId ? E.Net.peerOf(dev, p) : null;
      const peerKind = peer && peer.port ? peer.port.kind : null;
      portMode = peerKind === 'SFP' ? 'COMBO AUTO(FIBER)' : peerKind ? 'COMBO AUTO(COPPER)' : 'COMBO AUTO';
    } else if (p.kind === 'SFP') {
      portMode = 'COMMON FIBER';
    }
    out.push(`Port Mode: ${portMode}`);
    out.push(`Speed : ${p.speed === '100M' ? 100 : 1000},   Loopback: NONE`);
    out.push('Duplex: FULL,   Negotiation: ENABLE');
    out.push('Mdi: AUTO');
    out.push('Last 300 seconds input rate 0 bits/sec, 0 packets/sec');
    out.push('Last 300 seconds output rate 0 bits/sec, 0 packets/sec');
    out.push('Input:  0 packets, 0 bytes');
    out.push('  Unicast: 0, Multicast: 0');
    out.push('  Broadcast: 0, Jumbo: 0');
    out.push('  Discard: 0, Total Error: 0');
    out.push('Output: 0 packets, 0 bytes');
    out.push('  Unicast: 0, Multicast: 0');
    out.push('  Broadcast: 0, Jumbo: 0');
    out.push('  Discard: 0, Total Error: 0');
    return out;
  }

  function vlanifInterfaceLines(dev, vi) {
    const up = vi.enabled;
    return [
      `Vlanif${vi.vlanId} current state : ${up ? 'UP' : 'DOWN'}`,
      `Line protocol current state : ${up ? 'UP' : 'DOWN'}`,
      `Description:${vi.desc || ''}`,
      'The Maximum Transmit Unit is 1500',
      `Internet Address is ${vi.ip ? `${vi.ip}/${vi.mask}` : 'unassigned'}`,
      `IP Sending Frames' Format is PKTFMT_ETHNT_2, Hardware address is ${hwAddr(dev)}`,
      '    Last 300 seconds input rate 0 bits/sec, 0 packets/sec',
      '    Last 300 seconds output rate 0 bits/sec, 0 packets/sec',
      '    Input:  0 packets, 0 bytes',
      '    Output: 0 packets, 0 bytes'
    ];
  }

  function ethTrunkInterfaceLines(dev, t) {
    const up = t.members.some((m) => m.cableId && !m.shutdown);
    const withIp = t.members.find((m) => m.ip);
    const out = [
      `Eth-Trunk${t.id} current state : ${up ? 'UP' : 'DOWN'}`,
      `Line protocol current state : ${up ? 'UP' : 'DOWN'}`,
      'Description:',
      'Switch Port, PVID : 1, TPID : 8100(Hex), The Maximum Frame Length is 9216',
      `Internet Address is ${withIp ? `${withIp.ip}/${withIp.mask}` : 'unassigned'}`,
      `IP Sending Frames' Format is PKTFMT_ETHNT_2, Hardware address is ${hwAddr(dev)}`,
      `WorkingMode: ${t.mode === 'lacp' ? 'LACP' : 'NORMAL'}`,
      `Number of members: ${t.members.length}`,
      '    Input:  0 packets, 0 bytes',
      '    Output: 0 packets, 0 bytes'
    ];
    for (const m of t.members) {
      out.push(`  ${padEnd(m.name, 24)}${padEnd(m.cableId && !m.shutdown ? 'Up' : 'Down', 8)}${t.mode === 'lacp' ? 'Selected' : 'Unselected'}`);
    }
    return out;
  }

  function cmdDisplayInterface(dev, token) {
    if (!token) return errIncomplete('display interface');
    const iface = resolveIface(dev, token);
    if (!iface) return errWrong(token);
    if (iface.kind === 'vlanif') {
      const vi = dev.vlanifs.find((v) => v.vlanId === iface.vlanId);
      if (!vi) return [`Error: The interface Vlanif${iface.vlanId} does not exist.`];
      return vlanifInterfaceLines(dev, vi);
    }
    if (iface.kind === 'trunk') {
      const t = E.ethTrunks(dev).find((x) => x.id === iface.trunkId);
      if (!t) return [`Error: The interface Eth-Trunk${iface.trunkId} does not exist.`];
      return ethTrunkInterfaceLines(dev, t);
    }
    return ethInterfaceLines(dev, iface.port);
  }
