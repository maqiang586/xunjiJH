/* 华为命令行 · 防火墙（USG6000V） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ======================= 防火墙（USG6000V） ======================= */

  const FW_ZONES = ['trust', 'untrust', 'dmz', 'local'];
  /** 系统自带 4 个区域 + 用 firewall zone name 自建的区域 */
  function zonesOf(dev) { return FW_ZONES.concat(Object.keys((dev && dev.zones) || {}).filter((z) => FW_ZONES.indexOf(z) < 0)); }

  /** 掩码 / 前缀长度 → 前缀长度 */
  function maskArgToPrefix(tok) {
    if (tok == null) return null;
    const t = String(tok).trim();
    if (/^\d+$/.test(t)) {
      const v = parseInt(t, 10);
      return v >= 0 && v <= 32 ? v : null;
    }
    return E.maskToPrefix(t);
  }

  /** source-address / destination-address 的参数 → 地址条件（'any' 或 { ip, prefix }） */
  function parsePolicyAddr(args, i) {
    const first = String(args[i] || '');
    if (!first) return { err: true };
    if (first.toLowerCase() === 'any') return { val: 'any' };
    if (!E.isValidIp(first)) return { err: true };
    const next = String(args[i + 1] || '').toLowerCase();
    if (next === 'mask' || next === 'wildcard') {
      const p = maskArgToPrefix(args[i + 2]);
      if (p == null) return { err: true };
      return { val: { ip: first, prefix: p } };
    }
    const p = maskArgToPrefix(args[i + 1]);
    if (p != null) return { val: { ip: first, prefix: p } };
    return { val: { ip: first, prefix: 32 } };
  }

  /** 接口名（含缩写）→ 设备上的真实接口名 */
  function canonIface(dev, token) {
    const r = resolveIface(dev, token);
    if (!r || r.kind !== 'eth' || !r.port) return null;
    return { name: r.port.name, port: r.port };
  }

  function fwSystemCommands(dev, cmd, args) {
    if (cmd === 'firewall' && String(args[1] || '').toLowerCase() === 'zone') {
      const z = String(args[2] || '').toLowerCase();
      if (zonesOf(dev).indexOf(z) < 0) return errWrong(args[2] || 'firewall zone');
      enterView(dev, 'zone-view', { zoneName: z });
      return { lines: [] };
    }
    if (cmd === 'security-policy') {
      enterView(dev, 'policy-view', {});
      return { lines: [] };
    }
    return null;
  }

  function fwZoneCommands(dev, cmd, args) {
    const z = dev.cli.zoneName;
    const list = dev.zones[z] || (dev.zones[z] = []);
    const sub2 = String(args[1] || '').toLowerCase();
    if (cmd === 'add' && sub2 === 'interface') {
      const hit = canonIface(dev, args[2]);
      if (!hit) return errWrong(args[2] || 'add interface');
      if (list.indexOf(hit.name) >= 0) return { lines: [] };
      // 一个接口只能属于一个区域：加到新区域前先从旧区域移除
      for (const other of zonesOf(dev)) {
        if (other === z) continue;
        const ol = dev.zones[other] || [];
        const i = ol.indexOf(hit.name);
        if (i >= 0) ol.splice(i, 1);
      }
      list.push(hit.name);
      return { lines: ['Info: The interface has been added to the zone.'] };
    }
    if (cmd === 'delete' && sub2 === 'interface') {
      const hit = canonIface(dev, args[2]);
      if (!hit) return errWrong(args[2] || 'delete interface');
      const i = list.indexOf(hit.name);
      if (i >= 0) list.splice(i, 1);
      return { lines: ['Info: The interface has been deleted from the zone.'] };
    }
    if (cmd === 'display') {
      const sub = String(args[1] || '').toLowerCase();
      if (sub === 'this') return { lines: fwZoneLines(dev, z) };
      if (sub === 'zone') return { lines: fwZoneTable(dev) };
    }
    return null;
  }

  function fwZoneLines(dev, z) {
    const lines = [`firewall zone ${z}`];
    for (const n of dev.zones[z] || []) lines.push(` add interface ${n}`);
    return lines;
  }

  function fwZoneTable(dev) {
    const lines = [];
    for (const z of zonesOf(dev)) {
      const arr = (dev.zones && dev.zones[z]) || [];
      lines.push(`${padEnd(z, 10)}: ${arr.length ? arr.join(', ') : '--'}`);
    }
    return lines;
  }

  function fwPolicyCommands(dev, cmd, args) {
    const sub = String(args[1] || '').toLowerCase();
    if (cmd === 'rule' && sub === 'name') {
      const name = args[2];
      if (!name) return errIncomplete('rule name');
      let r = (dev.securityPolicies || []).find((p) => p.name === name);
      if (!r) {
        r = { name, srcZone: 'any', dstZone: 'any', action: 'deny', service: 'any', srcAddr: 'any', dstAddr: 'any', desc: '' };
        dev.securityPolicies.push(r);
      }
      enterView(dev, 'policy-rule-view', { ruleName: name });
      return { lines: [] };
    }
    if (cmd === 'display') {
      if (sub === 'this') return { lines: fwPolicyLines(dev) };
      if (sub === 'security-policy') return { lines: fwPolicyTable(dev) };
    }
    return null;
  }

  function fwRuleCommands(dev, cmd, args) {
    const r = (dev.securityPolicies || []).find((p) => p.name === dev.cli.ruleName);
    if (!r) return null;
    const a1 = String(args[1] || '').toLowerCase();
    const zoneOk = (z) => z === 'any' || zonesOf(dev).indexOf(z) >= 0;
    if (cmd === 'source-zone') {
      if (!zoneOk(a1)) return errWrong(args[1] || 'source-zone');
      r.srcZone = a1;
      return { lines: [] };
    }
    if (cmd === 'destination-zone') {
      if (!zoneOk(a1)) return errWrong(args[1] || 'destination-zone');
      r.dstZone = a1;
      return { lines: [] };
    }
    if (cmd === 'action') {
      if (a1 !== 'permit' && a1 !== 'deny') return errWrong(args[1] || 'action');
      r.action = a1;
      return { lines: [] };
    }
    if (cmd === 'service') {
      const allow = ['any', 'icmp', 'http', 'https', 'dns', 'ftp'];
      const sv = a1 || 'any';
      if (allow.indexOf(sv) < 0) return errWrong(args[1] || 'service');
      r.service = sv;
      return { lines: [] };
    }
    if (cmd === 'source-address') {
      const v = parsePolicyAddr(args, 1);
      if (v.err) return errWrong(args[1] || 'source-address');
      r.srcAddr = v.val;
      return { lines: [] };
    }
    if (cmd === 'destination-address') {
      const v = parsePolicyAddr(args, 1);
      if (v.err) return errWrong(args[1] || 'destination-address');
      r.dstAddr = v.val;
      return { lines: [] };
    }
    if (cmd === 'description') {
      r.desc = args.slice(1).join(' ');
      return { lines: [] };
    }
    if (cmd === 'display' && String(args[1] || '').toLowerCase() === 'this') {
      return { lines: fwPolicyLines(dev) };
    }
    return null;
  }

  function addrText(a) {
    if (!a || a === 'any' || !a.ip) return 'any';
    return a.prefix == null || a.prefix === 32 ? a.ip : `${a.ip}/${a.prefix}`;
  }

  function fwPolicyLines(dev) {
    const lines = [];
    for (const r of dev.securityPolicies || []) {
      lines.push(` rule name ${r.name}`);
      if (r.srcZone && r.srcZone !== 'any') lines.push(`  source-zone ${r.srcZone}`);
      if (r.dstZone && r.dstZone !== 'any') lines.push(`  destination-zone ${r.dstZone}`);
      if (r.srcAddr && r.srcAddr !== 'any') lines.push(`  source-address ${addrText(r.srcAddr)}`);
      if (r.dstAddr && r.dstAddr !== 'any') lines.push(`  destination-address ${addrText(r.dstAddr)}`);
      if (r.service && r.service !== 'any') lines.push(`  service ${r.service}`);
      lines.push(`  action ${r.action}`);
      if (r.desc) lines.push(`  description ${r.desc}`);
    }
    return lines.length ? lines : ['// 还没有配置安全策略'];
  }

  function fwPolicyTable(dev) {
    const list = dev.securityPolicies || [];
    if (!list.length) return ['// 当前没有安全策略（缺省策略为 deny，所有区域间流量都会被丢弃）'];
    const lines = [
      ` Total rules: ${list.length}`,
      ' -------------------------------------------------------------------------',
      ` ${padEnd('Rule name', 18)}${padEnd('Source', 14)}${padEnd('Destination', 14)}${padEnd('Service', 9)}Action`
    ];
    for (const r of list) {
      lines.push(
        ` ${padEnd(r.name, 18)}${padEnd((r.srcZone || 'any') + '(' + addrText(r.srcAddr) + ')', 14)}` +
        `${padEnd((r.dstZone || 'any') + '(' + addrText(r.dstAddr) + ')', 14)}${padEnd(r.service || 'any', 9)}${r.action}`
      );
    }
    lines.push(' -------------------------------------------------------------------------');
    return lines;
  }

  function fwSessionTable(dev) {
    const list = dev.fwSessions || [];
    if (!list.length) return ['  Current Total Sessions : 0'];
    const lines = [`  Current Total Sessions : ${list.length}`];
    for (const s of list) {
      lines.push(
        `  ${padEnd(s.service, 6)}VPN: public --> public  ${s.srcZone}(${s.srcIp}) --> ${s.dstZone}(${s.dstIp})  policy: ${s.policy}`
      );
    }
    return lines;
  }
