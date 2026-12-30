/* 华为命令行 · display 系列 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* --------------------------- display 系列 --------------------------- */

  function cmdDisplayVersion(dev) {
    const isRouter = dev.type === 'router';
    return [
      `Huawei Versatile Routing Platform Software`,
      `VRP (R) software, Version 5.170 (${isRouter ? 'AR6121' : 'S5700 V200R019C10SPC500'})`,
      `Copyright (C) 2012-2024 Huawei Technologies Co., Ltd.`,
      `${dev.model} uptime is 0 day, 0 hour, 3 minutes`,
      `SDRAM Memory Size   : 1024 M bytes`,
      `Flash Memory Size   : 512 M bytes`,
      `MPU version information :`,
      `  1. PCB      Version  : ${isRouter ? 'AR01SRU' : 'S5700'} VER.A`,
      `  2. Board    Type     : ${dev.model}`,
      `  3. MPU Slot Quantity : 1`
    ];
  }

  function cmdDisplayCurrentConfig(dev) {
    const lines = E.runningConfig(dev);
    // runningConfig 已以 # 开头，不再多加一行（真机开头只有一个 #）
    const out = lines[0] === '#' ? [] : ['#'];
    out.push(...lines);
    if (!out[out.length - 1].startsWith('return')) out.push('return');
    return out;
  }

  /** display this —— 按当前所在视图回显该视图下的配置 */
  function cmdDisplayThis(dev) {
    const view = dev.cli.view;
    const out = ['#'];

    if (view === 'interface-view' || view === 'portgroup-view') {
      if (view === 'portgroup-view' && dev.cli.groupName) {
        out.push(`port-group ${dev.cli.groupName}`);
        for (const p of viewPorts(dev)) out.push(` group-member ${p.name}`);
        out.push('#', 'return');
        return out;
      }
      const ports = viewPorts(dev);
      if (!ports.length) return ['#', 'return'];
      for (const p of ports) {
        out.push(`interface ${p.name}`);
        out.push(...E.portConfigLines(dev, p));
        out.push('#');
      }
      out.push('return');
      return out;
    }

    if (view === 'vlan-view') {
      const n = dev.cli.vlanId;
      const m = (dev.vlanMeta || {})[n] || {};
      out.push(`vlan ${n}`);
      if (m.desc) out.push(` description ${m.desc}`);
      if (m.name) out.push(` name ${m.name}`);
      out.push('#', 'return');
      return out;
    }

    if (view === 'vty-view') {
      out.push('user-interface vty 0 4');
      out.push(` authentication-mode ${dev.vty.authMode}`);
      if (dev.vty.protocol !== 'all') out.push(` protocol inbound ${dev.vty.protocol}`);
      if (dev.vty.password) out.push(` set authentication password cipher ${dev.vty.password}`);
      if (dev.vty.idleTimeout !== 10) out.push(` idle-timeout ${dev.vty.idleTimeout} 0`);
      out.push('#', 'return');
      return out;
    }

    if (view === 'aaa-view') {
      out.push('aaa');
      for (const u of dev.aaa.users || []) {
        if (u.password) out.push(` local-user ${u.name} password irreversible-cipher ${u.password}`);
        if (u.level != null) out.push(` local-user ${u.name} privilege level ${u.level}`);
        if (u.serviceType) out.push(` local-user ${u.name} service-type ${u.serviceType}`);
      }
      out.push('#', 'return');
      return out;
    }

    if (view === 'subif-view') {
      const s = findSubif(dev, dev.cli.subifKey);
      if (!s) return ['#', 'return'];
      out.push(`interface ${E.subifName(dev, s)}`);
      out.push(...E.subifConfigLines(dev, s));
      out.push('#', 'return');
      return out;
    }

    if (view === 'vlanif-view') {
      const vi = dev.vlanifs.find((v) => v.vlanId === dev.cli.vlanifId);
      if (!vi) return ['#', 'return'];
      out.push(`interface Vlanif${vi.vlanId}`);
      out.push(...E.vlanifConfigLines(dev, vi));
      out.push('#', 'return');
      return out;
    }

    if (view === 'nat-group-view') {
      const g = (dev.natAddrGroups || []).find((x) => x.id === dev.cli.natGroupId);
      if (!g) return ['#', 'return'];
      out.push(`nat address-group ${g.id}`);
      for (const s of g.sections || []) out.push(` section ${s.index} ${s.start} ${s.end}`);
      out.push('#', 'return');
      return out;
    }

    if (view === 'trunk-view') {
      const t = E.ethTrunks(dev).find((x) => x.id === dev.cli.trunkId);
      out.push(`interface Eth-Trunk${dev.cli.trunkId}`);
      if (t) out.push(` mode ${t.mode === 'lacp' ? 'lacp-static' : 'manual load-balance'}`);
      out.push('#', 'return');
      return out;
    }

    if (view === 'pool-view') {
      const pl = dev.dhcp.pools.find((x) => x.name === dev.cli.poolName);
      if (!pl) return ['#', 'return'];
      out.push(`ip pool ${pl.name}`);
      if (pl.network) out.push(` network ${pl.network} mask ${E.prefixToMask(pl.mask)}`);
      if (pl.gateway) out.push(` gateway-list ${pl.gateway}`);
      if (pl.dns) out.push(` dns-list ${pl.dns}`);
      for (const e of pl.excluded || []) out.push(` excluded-ip-address ${e}`);
      if (pl.leaseDays) out.push(` lease day ${pl.leaseDays}`);
      out.push('#', 'return');
      return out;
    }

    if (view === 'acl-view') {
      const a = dev.acl.find((x) => x.id === dev.cli.aclId);
      if (!a) return ['#', 'return'];
      out.push(`acl number ${a.id}`);
      if (a.desc) out.push(` description ${a.desc}`);
      for (const r of a.rules) out.push(' ' + E.aclRuleText(r));
      out.push('#', 'return');
      return out;
    }

    if (view === 'ospf-view') {
      out.push(`ospf ${dev.ospf.pid || 1} router-id ${dev.ospf.routerId || '0.0.0.0'}`);
      for (const a of dev.ospf.areas) {
        out.push(` area ${fmtArea(a.areaId)}`);
        for (const n of a.networks) out.push(`  network ${n.ip} ${n.wildcard}`);
      }
      out.push('#', 'return');
      return out;
    }

    if (view === 'ospf-area-view') {
      const a = dev.ospf.areas.find((x) => String(x.areaId) === String(dev.cli.areaId));
      out.push(`ospf ${dev.ospf.pid || 1} router-id ${dev.ospf.routerId || '0.0.0.0'}`);
      out.push(` area ${fmtArea(dev.cli.areaId)}`);
      for (const n of (a ? a.networks : [])) out.push(`  network ${n.ip} ${n.wildcard}`);
      out.push('#', 'return');
      return out;
    }

    if (view === 'rip-view') {
      const rip = dev.rip || {};
      out.push(`rip ${rip.pid || 1}`);
      out.push(` version ${rip.version || 1}`);
      for (const n of rip.networks || []) out.push(` network ${n.ip}${n.wildcard ? ' ' + n.wildcard : ''}`);
      for (const s of rip.silent || []) out.push(` silent-interface ${s}`);
      out.push('#', 'return');
      return out;
    }

    // 系统视图（含用户视图兜底）：回显整机当前配置
    out.push(...E.runningConfig(dev));
    if (!out[out.length - 1].startsWith('return')) out.push('return');
    return out;
  }

  /* display ip interface brief —— H1 按真机版式（华为 S/AR 命令参考输出示例；H3C Comware 7 命令参考 display ip interface brief 示例）：
   * 华为：图例 4 行 + 物理/协议 UP/DOWN 计数 4 行 + 列 Interface / IP Address/Mask / Physical / Protocol；
   * 只列三层接口（路由口、子接口、Vlanif、LoopBack、NULL0），交换机的二层口不列；shutdown 为 *down，LoopBack / NULL0 协议为 up(s)。
   * H3C：图例 2 行 + 列 Interface / Physical / Protocol / IP address/Mask / VPN instance / Description，接口名用缩写。 */
  function cmdDisplayIpInterfaceBrief(dev) {
    if (isHost(dev)) return [];
    const rows = [];
    const portUp = (p) => !!p && !p.shutdown && (!!p.virtual || E.Net.physUp(p));
    for (const p of dev.ports) {
      if (p.mode !== 'routed') continue;
      const phy = p.shutdown ? '*down' : portUp(p) ? 'up' : 'down';
      const loop = !!p.virtual || /^LoopBack/i.test(p.name);
      rows.push({ name: p.name, ip: p.ip ? `${p.ip}/${p.mask}` : null, phy, proto: phy === 'up' && (p.ip || loop) ? (loop ? 'up(s)' : 'up') : 'down' });
    }
    for (const sb of dev.subifs || []) {
      const parent = dev.ports.find((p) => p.id === sb.parentPortId);
      const phy = !sb.enabled || (parent && parent.shutdown) ? '*down' : portUp(parent) ? 'up' : 'down';
      rows.push({ name: E.subifName(dev, sb), ip: sb.ip ? `${sb.ip}/${sb.mask}` : null, phy, proto: phy === 'up' && sb.ip ? 'up' : 'down' });
    }
    for (const vi of dev.vlanifs) {
      const anyUp = dev.ports.some((p) => p.mode !== 'routed' && portUp(p) && E.portPassesVlan(p, vi.vlanId));
      const phy = !vi.enabled ? '*down' : anyUp ? 'up' : 'down';
      rows.push({ name: `Vlanif${vi.vlanId}`, ip: vi.ip ? `${vi.ip}/${vi.mask}` : null, phy, proto: phy === 'up' && vi.ip ? 'up' : 'down' });
    }
    rows.push({ name: 'NULL0', ip: null, phy: 'up', proto: 'up(s)' });
    const rank = (n) => (/^Eth-Trunk/i.test(n) ? 0 : /^(XGigabit|10GE|GigabitEthernet|Ethernet)/i.test(n) ? 1 : /^LoopBack/i.test(n) ? 2 : /^NULL/i.test(n) ? 3 : /^Vlanif/i.test(n) ? 4 : 5);
    const nat = (a, b) => a.localeCompare(b, 'en', { numeric: true });
    rows.sort((a, b) => rank(a.name) - rank(b.name) || nat(a.name, b.name));
    if (dev.vendor === 'H3C') {
      const ab = (n) => String(n).replace(/^GigabitEthernet/i, 'GE').replace(/^Ten-GigabitEthernet|^XGigabitEthernet/i, 'XGE').replace(/^Vlanif/i, 'Vlan').replace(/^LoopBack/i, 'Loop');
      const out = ['*down: administratively down', '(s): spoofing  (l): loopback', padEnd('Interface', 25) + padEnd('Physical', 9) + padEnd('Protocol', 9) + padEnd('IP address/Mask', 19) + padEnd('VPN instance', 13) + 'Description'];
      for (const r of rows) out.push(padEnd(ab(r.name), 25) + padEnd(r.phy, 9) + padEnd(r.proto, 9) + padEnd(r.ip || '--', 19) + padEnd('--', 13) + '--');
      return out;
    }
    const cnt = (k, v) => rows.filter((r) => (k === 'phy' ? r.phy === v : (v === 'up' ? /^up/.test(r.proto) : !/^up/.test(r.proto)))).length;
    const out = ['*down: administratively down', '^down: standby', '(l): loopback', '(s): spoofing',
      `The number of interface that is UP in Physical is ${cnt('phy', 'up')}`,
      `The number of interface that is DOWN in Physical is ${rows.length - cnt('phy', 'up')}`,
      `The number of interface that is UP in Protocol is ${cnt('proto', 'up')}`,
      `The number of interface that is DOWN in Protocol is ${cnt('proto', 'down')}`,
      '',
      padEnd('Interface', 34) + padEnd('IP Address/Mask', 21) + padEnd('Physical', 11) + 'Protocol  '];
    for (const r of rows) out.push(padEnd(r.name, 34) + padEnd(r.ip || 'unassigned', 21) + padEnd(r.phy, 11) + padEnd(r.proto, 10));
    return out;
  }

  function cmdDisplayVlan(dev, arg) {
    const vlans = dev.vlans.slice().sort((a, b) => a - b);
    if (String(arg || '').toLowerCase() === 'summary') {
      const ranges = [];
      for (let i = 0; i < vlans.length;) {
        let end = i;
        while (end + 1 < vlans.length && vlans[end + 1] === vlans[end] + 1) end++;
        ranges.push(end > i ? `${vlans[i]} to ${vlans[end]}` : String(vlans[i]));
        i = end + 1;
      }
      // 模拟器暂不产生动态/预留 VLAN；按 S 系列官方 summary 字段报告为 0。
      return [`Static VLAN: Total ${vlans.length} static VLAN.`, ranges.join(' '),
        'Dynamic VLAN: Total 0 dynamic VLAN.', 'Reserved VLAN: Total 0 reserved VLAN.'];
    }
    const out = [`The total number of VLANs is : ${vlans.length}`, ''];
    out.push('VID  Status  Property      MAC-LRN STAT    BC  MC  UC  Description');
    out.push('-'.repeat(78));
    const meta = dev.vlanMeta || {};
    for (const v of vlans) {
      const m = meta[v] || {};
      // 真实 VRP 的 Description 列放 VLAN 名：缺省是 VLAN0010 这种格式化名，可被 name 覆盖
      const desc = v === 1 ? 'VLAN 1' : m.name || `VLAN ${String(v).padStart(4, '0')}`;
      out.push(
        padEnd(v, 5) +
          padEnd('enable', 8) +
          padEnd(v === 1 ? 'default' : 'static', 14) +
          padEnd('enable', 8) +
          padEnd('disable', 8) +
          'FWD FWD FWD ' +
          desc
      );
    }
    if (arg) {
      const n = parseInt(arg, 10);
      if (!vlans.includes(n)) return [`Error: The VLAN does not exist.`];
      out.push('');
      out.push(`U: Up  D: Down  TG: Tagged  UT: Untagged`);
      out.push(`                          Untagged    Tagged`);
      for (const p of dev.ports) {
        const tags = [];
        if (p.mode === 'access' && p.vlan === n) tags.push('UT');
        if (p.mode === 'trunk' && (p.allowedVlans === 'all' || (p.allowedVlans || []).includes(n))) tags.push('TG');
        if (p.mode === 'hybrid') tags.push('UT');
        if (!tags.length) continue;
        out.push(`${p.name}${' '.repeat(Math.max(1, 26 - p.name.length))}${tags.join(' ')}`);
      }
    }
    return out;
  }

  function cmdDisplayIpRoutingTable(dev) {
    const ifaces = E.l3Interfaces(dev);
    const entries = [];

    for (const i of ifaces) {
      // 接口物理 down（未接线 / shutdown / R19 连线故障）时直连路由不进路由表，与 routeLookup 一致
      if ((i.kind === 'port' || i.kind === 'subif') && !i.up) continue;
      const net = E.networkOf(i.ip, i.mask);
      entries.push({
        dest: net,
        mask: i.mask,
        proto: 'Direct',
        pre: 0,
        cost: 0,
        nextHop: i.ip,
        iface: i.name,
        flag: 'D'
      });
      entries.push({
        dest: i.ip,
        mask: 32,
        proto: 'Direct',
        pre: 0,
        cost: 0,
        nextHop: '127.0.0.1',
        iface: i.name,
        flag: 'D'
      });
      // 真机还有本网段广播地址的主机路由（/31、/32 没有）
      if (i.mask < 31) entries.push({ dest: E.intToIp((E.ipToInt(net) | (~0 >>> i.mask)) >>> 0), mask: 32, proto: 'Direct', pre: 0, cost: 0, nextHop: '127.0.0.1', iface: i.name, flag: 'D', bcast: true });
    }
    // 真机固定有 InLoopBack0 的四条（VRP V200R008 起含 255.255.255.255/32）
    if (ifaces.length) {
      for (const [d, m] of [['127.0.0.0', 8], ['127.0.0.1', 32], ['127.255.255.255', 32], ['255.255.255.255', 32]]) entries.push({ dest: d, mask: m, proto: 'Direct', pre: 0, cost: 0, nextHop: '127.0.0.1', iface: 'InLoopBack0', flag: 'D' });
    }
    const inactive = [];
    for (const r of dev.routes) {
      const active = E.routeActive(dev, r);
      let ifName = r.ifaceName || '-';
      if (active && !r.ifaceName) {
        const lk = E.routeLookup(dev, r.nextHop);
        ifName = (lk.iface && lk.iface.name) || '-';
      }
      entries.push({
        dest: r.dest,
        mask: r.mask,
        proto: r.proto,
        pre: r.pre != null ? r.pre : r.proto === 'OSPF' ? 10 : 60,
        cost: r.cost != null ? r.cost : 0,
        nextHop: r.nextHop,
        iface: ifName,
        // 真实设备上「下一跳不可达」的路由不会下到转发表，这里用 R（无 D）表示不活跃；
        // 下一跳直连的动态路由（OSPF/RIP）只标 D，带下一跳的静态路由 / BGP 标 RD（VRP 输出样例）
        flag: !active ? 'R' : /^(OSPF|RIP|O_ASE|O_NSSA|ISIS)/.test(r.proto) ? 'D' : r.nextHop ? 'RD' : 'D'
      });
      if (!active) inactive.push(r);
    }
    // 去重 & 排序
    const map = new Map();
    for (const e of entries) map.set(`${e.dest}/${e.mask}|${e.proto}`, e);
    // 真机按目的地址从小到大排（同地址按掩码），目的地址右对齐
    const ipn = (s) => s.split('.').reduce((x, o) => x * 256 + (+o || 0), 0);
    const list = [...map.values()].sort((a, b) => ipn(a.dest) - ipn(b.dest) || a.mask - b.mask);

    const out = [
      'Route Flags: R - relay, D - download to fib',
      '-'.repeat(78),
      'Routing Tables: Public',
      `         Destinations : ${list.length}        Routes : ${list.length}`,
      '',
      'Destination/Mask    Proto   Pre  Cost      Flags NextHop         Interface',
      ''
    ];
    for (const e of list) {
      out.push(
        `${e.dest}/${e.mask}`.padStart(18) + '  ' +
          padEnd(e.proto, 8) +
          padEnd(e.pre, 5) +
          padEnd(e.cost, 10) +
          String(e.flag).padStart(3) + '   ' +
          padEnd(e.nextHop, 16) +
          e.iface
      );
    }
    if (inactive.length) {
      out.push('');
      out.push('// 提示：下面这些路由的下一跳当前不可达，报文不会按它们转发（Flags 只有 R、没有 D）');
      for (const r of inactive) out.push(`//   ${r.proto}  ${r.dest}/${r.mask}  →  ${r.nextHop}`);
      out.push('//   常见原因：互联口两端地址不在同一网段、对端接口未配地址或端口未接通。');
    }
    return out;
  }

  /** 生成交换机 MAC 地址表 */
  function computeMacTable(dev) {
    const rows = [];
    const devVlans = new Set(dev.vlans);
    for (const p of dev.ports) {
      if (!p.cableId || p.shutdown) continue;
      if (p.mode === 'routed') continue;
      const peer = E.Net.peerOf(dev, p);
      if (!peer || !peer.device) continue;
      const peerDev = peer.device;
      const vlan = E.portVlan(p);
      if (!devVlans.has(vlan)) continue;
      if (isHost(peerDev)) {
        rows.push({ mac: E.macOf(peerDev), vlan, port: p.name, type: 'dynamic' });
      } else if (peerDev.type === 'router' && peer.port && peer.port.ip) {
        rows.push({ mac: E.macOf(peerDev), vlan, port: p.name, type: 'dynamic' });
      }
    }
    for (const sm of dev.staticMac || []) {
      rows.push({ mac: sm.mac, vlan: sm.vlan, port: sm.port, type: 'static' });
    }
    return rows;
  }

  function cmdDisplayMacAddress(dev) {
    const rows = computeMacTable(dev);
    const out = [
      'MAC Address    VLAN/VSI                          Learned-From        Type',
      '-'.repeat(78)
    ];
    if (!rows.length) {
      out.push('(no MAC address entries)');
      return out;
    }
    for (const r of rows) {
      out.push(padEnd(r.mac.replace(/:/g, '-').toLowerCase(), 15) + padEnd(r.vlan, 34) + padEnd(r.port.replace('GigabitEthernet', 'GE'), 20) + r.type);
    }
    out.push('');
    out.push(`Total: ${rows.length}    Dynamic: ${rows.filter((r) => r.type === 'dynamic').length}    Static: ${rows.filter((r) => r.type === 'static').length}`);
    return out;
  }

  function cmdDisplayArp(dev) {
    const out = [
      'IP ADDRESS      MAC ADDRESS     EXPIRE(M) TYPE        INTERFACE   VPN-INSTANCE',
      '-'.repeat(78)
    ];
    let count = 0;
    for (const i of E.l3Interfaces(dev)) {
      for (const d of E.Net.devices) {
        if (d.id === dev.id) continue;
        for (const p of d.ports) {
          if (!p.ip || !E.sameSubnet(i.ip, i.mask, p.ip)) continue;
          const res = E.ping(dev, p.ip, i.ip);
          if (!res.ok) continue;
          out.push(
            padEnd(p.ip, 16) +
              padEnd(E.macOf(d).replace(/:/g, '-').toLowerCase(), 16) +
              padEnd('20', 12) +
              padEnd('dynamic', 12) +
              i.name
          );
          count++;
        }
      }
    }
    if (!count) out.push('(no ARP entries)');
    out.push('');
    out.push(`Total: ${count}    Dynamic: ${count}    Static: 0`);
    return out;
  }

  function cmdDisplayInterfaceBrief(dev) {
    const out = [
      // H1：图例按 VRP display interface brief 原文（*down 是管理性 down，不是物理 down）
      'PHY: Physical',
      '*down: administratively down',
      '(l): loopback',
      '(s): spoofing',
      '(b): BFD down',
      '^down: standby',
      '(e): ETHOAM down',
      '(d): Dampening Suppressed',
      'InUti/OutUti: input utility/output utility',
      padEnd('Interface', 34) + padEnd('PHY', 8) + 'Protocol  InUti  OutUti  inErrors  outErrors'
    ];
    for (const p of dev.ports) {
      const up = E.Net.physUp(p) && !p.shutdown;
      out.push(
        padEnd(p.name, 34) +
          padEnd(up ? 'up' : p.shutdown ? '*down' : 'down', 8) +
          padEnd(up ? 'up' : 'down', 10) +
          padEnd(up ? '0.01%' : '0%', 7) +
          padEnd(up ? '0.01%' : '0%', 8) +
          padEnd('0', 10) +
          '0'
      );
    }
    for (const vi of dev.vlanifs) {
      out.push(padEnd(`Vlanif${vi.vlanId}`, 34) + padEnd(vi.enabled ? 'up' : '*down', 8) + padEnd(vi.enabled ? 'up' : 'down', 10) + padEnd('0%', 7) + padEnd('0%', 8) + padEnd('0', 10) + '0');
    }
    return out;
  }

  function cmdDisplayStpBrief(dev) {
    if (dev.type !== 'switch') return errUnrecognized('display stp');
    E.recomputeStp();
    const st = dev.stpState || { portRole: {}, rootId: null };
    const rows = [];
    for (const p of dev.ports) {
      if (p.mode === 'routed' || !p.cableId) continue;
      const role = st.portRole[p.id];
      if (!role || role === 'disabled') continue;
      const roleStr = role === 'root' ? 'ROOT' : role === 'designated' ? 'DESI' : 'ALTE';
      // R15：端口进入转发要经过 Discarding → Learning → Forwarding（stp_timers.js 按虚拟时钟算）
      const STT = typeof window !== 'undefined' && window.NEX_STPT;
      const stateStr = role === 'alternate' ? 'DISCARDING' : STT ? STT.state(dev, p) : 'FORWARDING';
      // 保护列：BPDU 保护（边缘口）/ 根保护 / 环路保护，没有写 NONE（VRP display stp brief 样例）
      const xl = ((dev.xcfg && dev.xcfg.ifc && dev.xcfg.ifc[p.name]) || []).map((e) => e.t).join('|');
      const prot = p.stpEdged && ((dev.stp && dev.stp.bpduProtection) || p.bpduProtect) ? 'BPDU' : /root-protection/.test(xl) ? 'ROOT' : /loop-protection/.test(xl) ? 'LOOP' : 'NONE';
      rows.push({ port: p.name, role: roleStr, state: stateStr, prot });
    }
    // 真机 display stp brief 只有表格：MSTID 是生成树实例号（CIST 为 0），端口写全称
    const out = [' MSTID  Port                        Role  STP State     Protection'];
    for (const r of rows) {
      out.push('   0    ' + padEnd(r.port, 28) + padEnd(r.role, 6) + padEnd(r.state, 16) + r.prot);
    }
    return out;
  }

  function cmdDisplayStp(dev) {
    E.recomputeStp();
    const st = dev.stpState || {};
    return [
      `-------[CIST Global Info][Mode ${String((dev.stp && dev.stp.mode) || 'mstp').toUpperCase()}]-------`,
      `CIST Bridge         :${String(dev.stp.priority)} .${E.macOf(dev).replace(/:/g, '-').toLowerCase()}`,
      `Config Times        : Hello 2s MaxAge 20s FwDly 15s MaxHop 20`,
      `Active Times        : Hello 2s MaxAge 20s FwDly 15s MaxHop 20`,
      `CIST Root/ERPC      :${st.rootId || '--'} / ${st.isRoot ? 0 : 20000}`,
      `CIST RegRoot/IRPC   :${String(dev.stp.priority)} .${E.macOf(dev).replace(/:/g, '-').toLowerCase()} / 0`,
      `CIST RootPortId     :${st.isRoot ? '0.0' : '128.x'}`,
      `${st.isRoot ? 'This bridge is the root of the CIST.' : 'This bridge is not the root of the CIST.'}`,
      `Topology Changes    : 0`,
      `Last Topology Change: 0day:0h:0m:0s`
    ];
  }

  /** display eth-trunk [编号] —— 真机格式（VRP V200R010：LACP 模式列 Local/Partner，手工模式列成员 Up/Down） */
  function cmdDisplayEthTrunk(dev, idArg) {
    const trunks = E.ethTrunks(dev).filter((t) => idArg == null || String(t.id) === String(idArg));
    if (!trunks.length) return idArg != null ? [`Error: The Eth-Trunk${idArg} does not exist.`] : [];
    const sysId = (d) => E.macOf(d).replace(/:/g, '').replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3').toLowerCase();
    // R15：成员 Selected 还要看对端协商（两端模式不一致、两端 passive → Unselect），判定与转发面共用 NEX_AGG.memberUp
    const AG = typeof window !== 'undefined' && window.NEX_AGG;
    const upOf = (m) => !!(E.Net.physUp(m) && !m.shutdown) && (!AG || AG.memberUp(dev, m));
    const out = [];
    for (const t of trunks) {
      const ups = t.members.filter(upOf).length, bar = '-'.repeat(80);
      out.push(`Eth-Trunk${t.id}'s state information is:`);
      if (t.mode === 'lacp') {
        out.push('Local:', `LAG ID: ${padEnd(t.id, 20)}WorkingMode: LACP`, 'Preempt Delay: Disabled     Hash arithmetic: According to SIP-XOR-DIP',
          `System Priority: 32768      System ID: ${sysId(dev)}`, 'Least Active-linknumber: 1  Max Active-linknumber: 8',
          `Operate status: ${padEnd(ups ? 'up' : 'down', 12)}Number Of Up Port In Trunk: ${ups}`, bar,
          'ActorPortName          Status   PortType PortPri PortNo PortKey PortState Weight');
        t.members.forEach((m, k) => out.push(padEnd(m.name, 23) + padEnd(upOf(m) ? 'Selected' : 'Unselect', 9) + padEnd('1GE', 9) + padEnd(32768, 8) + padEnd(dev.ports.indexOf(m) + 1, 7) + padEnd(305 + t.id * 256 - 256, 8) + padEnd(upOf(m) ? '10111100' : '10100000', 10) + '1'));
        out.push('', 'Partner:', bar, 'ActorPortName          SysPri   SystemID        PortPri PortNo PortKey PortState');
        t.members.forEach((m) => {
          const pr = m.cableId ? E.Net.peerOf(dev, m) : null;
          if (!pr || !upOf(m)) { out.push(padEnd(m.name, 23) + padEnd(0, 9) + padEnd('0000-0000-0000', 16) + padEnd(0, 8) + padEnd(0, 7) + padEnd(0, 8) + '10100011'); return; }
          out.push(padEnd(m.name, 23) + padEnd(32768, 9) + padEnd(sysId(pr.device), 16) + padEnd(32768, 8) + padEnd(pr.device.ports.indexOf(pr.port) + 1, 7) + padEnd(305 + t.id * 256 - 256, 8) + '10111100');
        });
      } else {
        out.push('WorkingMode: NORMAL           Hash arithmetic: According to SIP-XOR-DIP', 'Least Active-linknumber: 1    Max Bandwidth-affected-linknumber: 8',
          `Operate status: ${padEnd(ups ? 'up' : 'down', 14)}Number Of Up Port In Trunk: ${ups}`, bar, 'PortName                      Status      Weight');
        t.members.forEach((m) => out.push(padEnd(m.name, 30) + padEnd(upOf(m) ? 'Up' : 'Down', 12) + '1'));
      }
      out.push('');
    }
    return out;
  }

  /** 多区域提示：本机是不是合法的 ABR（有没有接口在骨干区域 0） */
  function ospfAreaHint(dev) {
    const norm = (a) => (String(a) === '0' || String(a) === '0.0.0.0' ? '0' : String(a));
    const areas = [...new Set((dev.ospfActiveIfaces || []).map((i) => norm(i.area)))];
    if (areas.length < 2) return [];
    const list = areas.map((a) => fmtArea(a)).join(' / ');
    if (areas.indexOf('0') >= 0) {
      return [`本机是 ABR：接口分属区域 ${list}，区域间路由由本机注入（LSA Type 3）。`];
    }
    return [
      `本机接口跨了区域 ${list}，但没有一个在骨干区域 0 —— 真实 OSPF 不会让两个非骨干区域互相转发，`,
      '所以别的区域的路由学不到。把其中一个接口划回 area 0（或让它直连骨干区域）再试。'
    ];
  }

  function cmdDisplayOspfPeer(dev, brief) {
    if (!dev.ospf.enabled) return ['Error: OSPF is not enabled.'];
    E.recomputeOspf();
    const nbrs = dev.ospfNeighbors || [];
    const rid = dev.ospf.routerId || '0.0.0.0';
    // 广播网段上两台都是 DROther 的路由器只停在 2-Way，不建完全邻接（RFC 2328 10.4）
    const nbrState = (n) => {
      if (n.state !== 'Full') return n.state;
      const my = (dev.ospfActiveIfaces || []).find((i) => i.name === n.iface);
      if (!my || ospfIfx(dev, my.name).netType === 'p2p') return n.state;
      const d = ospfDrInfo(dev, my), isDB = (c) => c && (c === d.dr || c === d.bdr);
      return isDB(d.me) || (d.dr && d.dr.rid === n.routerId) || (d.bdr && d.bdr.rid === n.routerId) ? 'Full' : '2-Way';
    };
    // 真机格式（VRP V200R010 display ospf peer [brief] 样例）
    const out = ['', `\t OSPF Process ${dev.ospf.pid || 1} with Router ID ${rid}`];
    if (brief) {
      out.push('\t\t  Peer Statistic Information');
      out.push(' ' + '-'.repeat(76));
      out.push(' ' + padEnd('Area Id', 17) + padEnd('Interface', 33) + padEnd('Neighbor id', 17) + 'State');
      for (const n of nbrs) out.push(' ' + padEnd(fmtArea(n.area), 17) + padEnd(n.iface, 33) + padEnd(n.routerId, 17) + nbrState(n));
      out.push(' ' + '-'.repeat(76));
      if (!nbrs.length) {
        out.push('');
        out.push('// 为什么没有邻居：');
        const OTw = typeof window !== 'undefined' && window.NEX_OSPFT;
        for (const l of OTw ? OTw.why(dev) : []) out.push('//   ' + l);
        for (const l of E.ospfPeerDiag(dev)) out.push('//   ' + l);
      }
      for (const l of ospfAreaHint(dev)) out.push('// ' + l);
      return out;
    }
    out.push('\t\t Neighbors ');
    if (!nbrs.length) {
      out.push('');
      out.push('// 为什么没有邻居：');
      for (const l of E.ospfPeerDiag(dev)) out.push('//   ' + l);
      for (const l of ospfAreaHint(dev)) out.push('// ' + l);
      return out;
    }
    for (const n of nbrs) {
      const my = (dev.ospfActiveIfaces || []).find((i) => i.name === n.iface) || { ip: '0.0.0.0', name: n.iface };
      const dr = ospfDrInfo(dev, my);
      const p2p = ospfIfx(dev, my.name).netType === 'p2p';
      const master = E.ipToInt(n.routerId) > E.ipToInt(rid) ? 'Master' : 'Slave';
      const pri = (dr.dr && dr.dr.rid === n.routerId ? dr.dr : dr.bdr && dr.bdr.rid === n.routerId ? dr.bdr : null);
      out.push('');
      out.push(` Area ${fmtArea(n.area)} interface ${my.ip}(${n.iface})'s neighbors`);
      out.push(` Router ID: ${padEnd(n.routerId, 17)}Address: ${n.address}`);
      out.push(`   State: ${nbrState(n)}  Mode:Nbr is  ${master}  Priority: ${pri ? pri.pri : n.priority}`);
      out.push(`   DR: ${p2p ? 'None' : dr.dr ? dr.dr.ip : 'None'}  BDR: ${p2p ? 'None' : dr.bdr ? dr.bdr.ip : 'None'}  MTU: 0`);
      // R14：Dead 倒计时与建立时长按虚拟时钟（ospf_timers.js）
      const OT = typeof window !== 'undefined' && window.NEX_OSPFT, tt = OT ? OT.times(dev, n) : { dead: 37, up: 322 };
      out.push(`   Dead timer due in ${tt.dead}  sec `);
      out.push('   Retrans timer interval: 5 ');
      out.push(`   Neighbor is up for ${OT ? OT.hms(tt.up) : '00:05:22'}     `);
      out.push('   Authentication Sequence: [ 0 ] ');
    }
    const areaHint = ospfAreaHint(dev);
    if (areaHint.length) {
      out.push('');
      for (const l of areaHint) out.push('// ' + l);
    }
    return out;
  }

  /** display ospf brief —— 进程概要（VRP 样例：Router ID、缺省参数、各区域及接口的开销/状态/DR/BDR/定时器） */
  function cmdDisplayOspfBrief(dev) {
    if (!dev.ospf.enabled) return ['Error: OSPF is not enabled.'];
    E.recomputeOspf();
    const rid = dev.ospf.routerId || '0.0.0.0', ifs = dev.ospfActiveIfaces || [];
    const areas = [...new Set(ifs.map((i) => fmtArea(i.area)))];
    const border = areas.length > 1 ? 'AREA ' : '';
    const out = ['', `\t OSPF Process ${dev.ospf.pid || 1} with Router ID ${rid}`, '\t\t OSPF Protocol Information', '',
      ` RouterID: ${padEnd(rid, 17)}Border Router: ${border}`, ' Multi-VPN-Instance is not enabled', ' Global DS-TE Mode: Non-Standard IETF Mode',
      ' Graceful-restart capability: disabled', ' Helper support capability  : not configured', ' Applications Supported: MPLS Traffic-Engineering ',
      ' Spf-schedule-interval: max 10000ms, start 500ms, hold 1000ms', ' Default ASE Parameters: Metric: 1 Tag: 1 Type: 2',
      ' Route Preference: 10 ', ' ASE Route Preference: 150 ', ' SPF Computation Count: 1   ', ' RFC 1583 Compatible',
      ' Retransmission limitation is disabled', ` Area Count: ${areas.length}   Nssa Area Count: 0 `, ' ExChange/Loading Neighbors: 0', ''];
    for (const a of areas) {
      const ai = ifs.filter((i) => fmtArea(i.area) === a);
      out.push(` Area: ${padEnd(a, 17)}(MPLS TE not enabled)`, ' Authtype: None   Area flag: Normal', ' SPF scheduled Count: 1     ',
        ' ExChange/Loading Neighbors: 0', ' Router ID conflict state: Normal', ` Area interface count: ${ai.length}`, '');
      for (const i of ai) {
        const st = ospfIfaceState(dev, i), d = ospfDrInfo(dev, i), p2p = st === 'P-2-P';
        out.push(` Interface: ${i.ip} (${i.name})`);
        out.push(` Cost: ${padEnd(ospfIfCost(dev, i.name), 8)}State: ${padEnd(st, 10)}Type: ${padEnd(p2p ? 'P2P' : 'Broadcast', 11)}MTU: 1500  `);
        if (!p2p) {
          out.push(` Priority: ${d.me.pri}`);
          out.push(` Designated Router: ${d.dr ? d.dr.ip : '0.0.0.0'}`);
          out.push(` Backup Designated Router: ${d.bdr ? d.bdr.ip : '0.0.0.0'}`);
        }
        out.push(' Timers: Hello 10 , Dead 40 , Poll  120 , Retransmit 5 , Transmit Delay 1 ', '');
      }
    }
    return out;
  }

  function cmdDisplayOspfRouting(dev) {
    if (!dev.ospf.enabled) return ['Error: OSPF is not enabled.'];
    E.recomputeOspf();
    const routes = dev.routes.filter((r) => r.proto === 'OSPF');
    const out = [
      'Route Flags: R - relay, D - download to fib',
      '-'.repeat(78),
      `         Destinations : ${routes.length + 1}        Routes : ${routes.length + 1}`,
      '',
      'Destination/Mask    Proto   Pre  Cost      Flags NextHop         Interface',
      ''
    ];
    for (const i of E.l3Interfaces(dev)) {
      out.push(padEnd(`${E.networkOf(i.ip, i.mask)}/${i.mask}`, 20) + padEnd('Direct', 8) + padEnd(0, 5) + padEnd(0, 10) + padEnd('D', 6) + padEnd(i.ip, 16) + i.name);
    }
    for (const r of routes) {
      out.push(padEnd(`${r.dest}/${r.mask}`, 20) + padEnd('OSPF', 8) + padEnd(r.pre != null ? r.pre : 10, 5) + padEnd(r.cost, 10) + padEnd('D', 6) + padEnd(r.nextHop, 16) + (r.ifaceName || '-'));
    }
    return out;
  }
