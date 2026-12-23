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
      const kind = a.id >= 2000 && a.id <= 2999 ? 'Basic' : 'Advanced';
      out.push(`${kind} ACL ${a.id}, ${a.rules.length} rule${a.rules.length === 1 ? '' : 's'}`);
      out.push("Acl's step is 5");
      for (const r of a.rules) out.push(' ' + E.aclRuleText(r));
      // 列出被哪些接口引用，帮学生定位「规则配了但没生效」
      const refs = (dev.aclBindings || []).filter((b) => b.aclId === a.id);
      for (const b of refs) {
        const p = b.portId ? E.Net.getPort(dev, b.portId) : null;
        const name = p ? p.name : b.vlanifId != null ? `Vlanif${b.vlanifId}` : '?';
        out.push(`  已应用：interface ${name} (${b.direction})`);
      }
      const nats = dev.ports.filter((p) => p.nat && p.nat.aclId === a.id);
      for (const p of nats) out.push(`  已应用：interface ${p.name} (nat outbound)`);
    }
    return out;
  }

  function cmdDisplayNatSession(dev) {
    const list = dev.natSessions || [];
    if (!list.length) return ['  The number of NAT sessions is 0.'];
    const out = [`  The number of NAT sessions is ${list.length}.`, ''];
    out.push(padEnd('', 1) + padEnd('Protocol', 9) + padEnd('InsideAddr:Port', 23) + padEnd('OutsideAddr:Port', 24) + 'DestAddr:Port');
    out.push('-'.repeat(80));
    for (const s of list) {
      // NAT Server（入向映射）：Inside=私网服务器，Outside=公网映射地址，Dest=发起访问的公网源
      if (s.type === 'NAT-SERVER') {
        out.push(
          '*' +
            padEnd(s.protocol || 'any', 9) +
            padEnd(`${s.insideIp}:${s.insidePort || 0}`, 23) +
            padEnd(`${s.globalIp}:${s.globalPort || 0}`, 24) +
            `${s.srcIp}`
        );
        continue;
      }
      out.push(
        ' ' +
          padEnd(s.proto, 9) +
          padEnd(`${s.inside}:${s.insidePort}`, 23) +
          padEnd(`${s.outside}:${s.outsidePort}`, 24) +
          `${s.dest}:${s.destPort}`
      );
    }
    out.push('');
    const ifs = [...new Set(list.filter((s) => s.iface).map((s) => s.iface))];
    if (ifs.length) out.push(`  转换出口：${ifs.join(', ')}`);
    if (list.some((s) => s.type === 'NAT-SERVER')) {
      out.push('  标 * 的是 NAT Server 入向会话（外网访问内网服务器）。');
    }
    return out;
  }

  function cmdDisplayNatServer(dev) {
    const rows = [];
    for (const p of dev.ports) for (const ns of p.natServers || []) rows.push({ ns, port: p });
    if (!rows.length) return ['  (no nat server configured)'];
    const out = [
      padEnd('Protocol', 10) + padEnd('Global', 26) + padEnd('Inside', 26) + 'Interface',
      '-'.repeat(78)
    ];
    for (const r of rows) {
      const g = r.ns.globalIp + (r.ns.globalPort ? ':' + r.ns.globalPort : '');
      const i = r.ns.insideIp + (r.ns.insidePort ? ':' + r.ns.insidePort : '');
      out.push(padEnd(r.ns.proto || 'any', 10) + padEnd(g, 26) + padEnd(i, 26) + r.port.name);
    }
    return out;
  }

  function cmdDisplayNatOutbound(dev) {
    const rows = dev.ports.filter((p) => p.nat && p.nat.aclId != null);
    if (!rows.length) return ['  (no nat outbound configured)'];
    const out = [padEnd('Interface', 26) + padEnd('ACL', 8) + 'Address-group'];
    out.push('-'.repeat(52));
    for (const p of rows) {
      out.push(
        padEnd(p.name, 26) +
          padEnd(p.nat.aclId, 8) +
          (p.nat.addrGroup != null ? String(p.nat.addrGroup) : 'Easy IP (接口地址)')
      );
    }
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
