/* 华为命令行 · display acl / nat / port-group —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* --------------------------- display acl / nat / port-group --------------------------- */

  function cmdDisplayAcl(dev, arg) {
    if (!dev.acl.length) return ['Error: The ACL does not exist.'];
    const list = dev.acl.filter(
      (a) => !arg || String(arg).toLowerCase() === 'all' || String(a.id) === String(arg)
    );
    if (!list.length) return ['Error: The ACL does not exist.'];
    const out = [];
    for (const a of list) {
      // 真机格式（VRP display acl 样例）：命中过的规则后面跟 (N matches)
      const kind = a.id >= 2000 && a.id <= 2999 ? 'Basic' : a.id >= 4000 && a.id <= 4999 ? 'L2' : 'Advanced';
      out.push(`${kind} ACL ${a.id}, ${a.rules.length} rule${a.rules.length === 1 ? '' : 's'}`);
      out.push(`Acl's step is ${a.step || 5}`);
      for (const r of a.rules) out.push(' ' + E.aclRuleText(r) + (r.hits ? ` (${r.hits} matches)` : ''));
      out.push('');
      // 列出被哪些接口引用，帮学生定位「规则配了但没生效」（模拟器提示，真机没有）
      const refs = (dev.aclBindings || []).filter((b) => b.aclId === a.id);
      for (const b of refs) {
        const p = b.portId ? E.Net.getPort(dev, b.portId) : null;
        const name = p ? p.name : b.vlanifId != null ? `Vlanif${b.vlanifId}` : '?';
        out.push(`// 已应用：interface ${name} (${b.direction})`);
      }
      const nats = dev.ports.filter((p) => p.nat && p.nat.aclId === a.id);
      for (const p of nats) out.push(`// 已应用：interface ${p.name} (nat outbound)`);
    }
    return out;
  }

  /** display nat session all —— 真机逐条列出（AR V200R010 样例：Protocol / SrcAddr / DestAddr / NAT-Info） */
  function cmdDisplayNatSession(dev) {
    const list = dev.natSessions || [];
    const pnum = { ICMP: 1, TCP: 6, UDP: 17 };
    const out = ['  NAT Session Table Information:', ''];
    for (const s of list) {
      if (s.type === 'NAT-SERVER') {
        const pr = String(s.protocol || 'tcp').toUpperCase();
        out.push(`     Protocol          : ${pr}(${pnum[pr] || 0})`, `     SrcAddr   Port Vpn : ${s.srcIp}     ${s.srcPort || 1024}`,
          `     DestAddr  Port Vpn : ${s.globalIp}     ${s.globalPort || 0}`, '     NAT-Info', '       New SrcAddr     : ----', '       New SrcPort     : ----',
          `       New DestAddr    : ${s.insideIp}`, `       New DestPort    : ${s.insidePort || 0}`, '');
        continue;
      }
      const pr = String(s.proto || 'ICMP').toUpperCase();
      if (pr === 'ICMP') {
        out.push(`     Protocol          : ICMP(1)`, `     SrcAddr   Vpn     : ${s.inside}`, `     DestAddr  Vpn     : ${s.dest}`,
          `     Type Code IcmpId  : 0   8   ${s.insidePort}`, '     NAT-Info', `       New SrcAddr     : ${s.outside}`, '       New DestAddr    : ----',
          `       New IcmpId      : ${s.outsidePort}`, '');
      } else {
        out.push(`     Protocol          : ${pr}(${pnum[pr] || 0})`, `     SrcAddr   Port Vpn : ${s.inside}     ${s.insidePort}`,
          `     DestAddr  Port Vpn : ${s.dest}     ${s.destPort}`, '     NAT-Info', `       New SrcAddr     : ${s.outside}`, `       New SrcPort     : ${s.outsidePort}`,
          '       New DestAddr    : ----', '       New DestPort    : ----', '');
      }
    }
    out.push(`  Total : ${list.length}`);
    return out;
  }

  /** display nat server —— 真机按条目列（AR 样例） */
  function cmdDisplayNatServer(dev) {
    const rows = [];
    for (const p of dev.ports) for (const ns of p.natServers || []) rows.push({ ns, port: p });
    const svc = { 80: 'www', 21: 'ftp', 23: 'telnet', 22: 'ssh', 25: 'smtp', 53: 'domain', 443: 'https' };
    const pnum = { tcp: 6, udp: 17, icmp: 1 };
    const out = ['  Nat Server Information:'];
    for (const r of rows) {
      const pr = String(r.ns.proto || 'any').toLowerCase();
      out.push(`  Interface  : ${r.port.name}`);
      out.push(`    Global IP/Port     : ${r.ns.globalIp}/${r.ns.globalPort || '0'}${r.ns.globalPort && svc[r.ns.globalPort] ? '(' + svc[r.ns.globalPort] + ')' : ''} `);
      out.push(`    Inside IP/Port     : ${r.ns.insideIp}/${r.ns.insidePort || '0'}${r.ns.insidePort && svc[r.ns.insidePort] ? '(' + svc[r.ns.insidePort] + ')' : ''}`);
      out.push(`    Protocol : ${pnum[pr] != null ? pnum[pr] + '(' + pr + ')' : '0(any)'}`);
      out.push('    VPN instance-name  : ----', '    Acl number         : ----', '    Description : ----', '');
    }
    out.push(`  Total :    ${rows.length}`);
    return out;
  }


  /** display nat outbound —— 真机格式（AR 样例：Interface / Acl / Address-group/IP/Interface / Type） */
  function cmdDisplayNatOutbound(dev) {
    const rows = dev.ports.filter((p) => p.nat && p.nat.aclId != null);
    const bar = ' ' + '-'.repeat(74);
    const out = [' NAT Outbound Information:', bar, ' ' + padEnd('Interface', 30) + padEnd('Acl', 8) + padEnd('Address-group/IP/Interface', 32) + 'Type', bar];
    for (const p of rows) {
      const ag = p.nat.addrGroup != null;
      out.push(' ' + padEnd(p.name, 30) + padEnd(p.nat.aclId, 8) + String(ag ? p.nat.addrGroup : p.ip || '').padStart(20) + '      ' + (ag ? (p.nat.noPat ? 'no-pat' : 'pat') : 'easyip'));
    }
    out.push(bar, `  Total : ${rows.length}`);
    return out;
  }

  function cmdDisplayPortGroup(dev, name) {
    const all = !name || String(name).toLowerCase() === 'all';
    const list = (dev.portGroups || []).filter((g) => all || g.name === name);
    if (!list.length) return ['(no port-group configured)'];
    const out = [];
    for (const g of list) {
      out.push(`Port-group ${g.name}`);
      for (const id of g.memberIds) {
        const p = E.Net.getPort(dev, id);
        if (p) out.push(`  ${p.name}`);
      }
      out.push(`  成员数：${g.memberIds.length}`);
      out.push('');
    }
    return out;
  }

  function fmtArea(id) {
    if (typeof id === 'number') return id + '.0.0.0';
    return id;
  }
