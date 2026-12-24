/* 华为命令行 · 接口名解析 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* --------------------------- 接口名解析 --------------------------- */

  /** 解析接口名，返回 { kind:'eth'|'vlanif'|'trunk', port?, label } 或 null */
  /** 接口名里的前缀 → 介质族（ge=千兆 / eth=百兆） */
  function portFamilyOf(token) {
    const t = String(token || '').toLowerCase();
    if (t === 'gigabitethernet' || t === 'ge' || t === 'g') return 'ge';
    if (t === 'ethernet' || t === 'eth' || t === 'e') return 'eth';
    if (t === '10ge' || t === 'xgigabitethernet' || t === 'xge' || t === 'tengigabitethernet' || t === 'ten-gigabitethernet') return '10ge';
    return null;
  }

  /**
   * 端口名 → { fam, unit, slot, port }
   *   GigabitEthernet0/0/1 → ge,  0, 0, 1   （板载电口）
   *   GigabitEthernet0/1/1 → ge,  0, 1, 1   （插卡光口）
   *   Ethernet0/0/1        → eth, 0, 0, 1   （百兆电口）
   *   10GE0/0/0            → 10ge,0, 0, 0   （万兆光口）
   */
  function parsePortName(name) {
    const m = String(name || '').match(/^(ten-gigabitethernet|gigabitethernet|ethernet|10ge|tengigabitethernet)(\d+)\/(\d+)\/(\d+)$/i);
    if (!m) return null;
    const fam = /^gigabit/i.test(m[1]) ? 'ge' : /^ethernet/i.test(m[1]) ? 'eth' : '10ge';
    return { fam, unit: parseInt(m[2], 10), slot: parseInt(m[3], 10), port: parseInt(m[4], 10) };
  }

  /** 按「族 + 槽位 + 端口号」找口：0/0/1 与 0/1/1 是两口，E0/0/1 与 GE0/0/1 也是两口 */
  function findPortByName(dev, fam, slot, idx, unit) {
    return (
      dev.ports.find((x) => {
        const p = parsePortName(x.name);
        return p && p.fam === fam && p.slot === slot && p.port === idx && (unit == null || !dev.ports.some((y) => { const q = parsePortName(y.name); return q && q.unit !== p.unit; }) || p.unit === unit);
      }) || null
    );
  }

  function resolveIface(dev, token) {
    if (!token) return null;
    const t = token.toLowerCase();

    let m = t.match(/^vlanif\s*(\d+)$/);
    if (m) return { kind: 'vlanif', vlanId: parseInt(m[1], 10), label: `Vlanif${m[1]}` };

    m = t.match(/^eth-?trunk\s*(\d+)$/);
    if (m) return { kind: 'trunk', trunkId: parseInt(m[1], 10), label: `Eth-Trunk${m[1]}` };

    // 子接口：gigabitethernet 0/0/0.10 / ge0/0/0.10 —— 必须放在物理口之前匹配
    m = t.match(/^(ten-gigabitethernet|tengigabitethernet|gigabitethernet|ge|g|ethernet|eth|e|10ge|xgigabitethernet|xge)\s*(\d+)\/(\d+)\/(\d+)\.(\d+)$/);
    if (m) {
      const fam = portFamilyOf(m[1]);
      const slot = parseInt(m[3], 10);
      const idx = parseInt(m[4], 10);
      const num = parseInt(m[5], 10);
      const p = findPortByName(dev, fam, slot, idx);
      return p ? { kind: 'subif', port: p, num, label: `${p.name}.${num}` } : null;
    }

    // 物理口：`<型号><单元>/<槽位>/<端口>` —— 中间那段是**槽位**（0=板载，1=插卡），不是端口号。
    // ❗必须按「前缀族 + 槽位 + 端口号」找：
    //   S5700 的 GE0/0/1 是板载电口、GE0/1/1 是插卡光口；
    //   S3700 的 E0/0/1 是百兆电口、GE0/0/1 是上行光口。
    m = t.match(/^(ten-gigabitethernet|tengigabitethernet|gigabitethernet|ge|g|ethernet|eth|e|10ge|xgigabitethernet|xge)\s*(\d+)\/(\d+)\/(\d+)$/);
    if (m) {
      const p = findPortByName(dev, portFamilyOf(m[1]), parseInt(m[3], 10), parseInt(m[4], 10), parseInt(m[2], 10));
      return p ? { kind: 'eth', port: p, label: p.name } : null;
    }
    return null;
  }

  /** 按「父端口 id#编号」定位子接口对象 */
  function findSubif(dev, key) {
    if (!key) return null;
    const parts = String(key).split('#');
    return (dev.subifs || []).find((s) => s.parentPortId === parts[0] && String(s.num) === String(parts[1])) || null;
  }

  /**
   * 解析 nat server 参数：
   *   nat server [protocol tcp|udp|icmp] global <ip> [port] inside <ip> [port]
   * 返回 { proto, globalIp, globalPort, insideIp, insidePort }，非法返回 null。
   */
  function parseNatServerArgs(args) {
    let i = 2; // args[0]='nat', args[1]='server'
    let proto = null;
    if (String(args[i] || '').toLowerCase() === 'protocol') {
      proto = String(args[i + 1] || '').toLowerCase();
      if (!['tcp', 'udp', 'icmp'].includes(proto)) return null;
      i += 2;
    }
    if (String(args[i] || '').toLowerCase() !== 'global') return null;
    i++;
    const globalIp = args[i++];
    if (!E.isValidIp(globalIp)) return null;
    let globalPort = null;
    if (/^\d+$/.test(args[i] || '')) globalPort = parseInt(args[i++], 10);
    if (String(args[i] || '').toLowerCase() !== 'inside') return null;
    i++;
    const insideIp = args[i++];
    if (!E.isValidIp(insideIp)) return null;
    let insidePort = null;
    if (/^\d+$/.test(args[i] || '')) insidePort = parseInt(args[i++], 10);
    return { proto, globalIp, globalPort, insideIp, insidePort };
  }

  function vlanList(token) {
    // "10 20 30" / "10 to 20" / "all"
    if (!token) return null;
    const t = token.toLowerCase().trim();
    if (t === 'all') return 'all';
    const out = [];
    const parts = t.split(/\s+/);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p === 'to') {
        const from = out[out.length - 1];
        const to = parseInt(parts[++i], 10);
        if (isNaN(to) || isNaN(from)) return null;
        for (let v = from + 1; v <= to && v <= 4094; v++) out.push(v);
        continue;
      }
      const n = parseInt(p, 10);
      if (isNaN(n) || n < 1 || n > 4094) return null;
      out.push(n);
    }
    return out.length ? [...new Set(out)].sort((a, b) => a - b) : null;
  }

  /** 真实 VRP 允许 "interface gigabitethernet 0/0/1" 这种中间带空格的写法，这里合并成一个词 */
  function joinIfaceTokens(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (
        /^(vlanif|eth-?trunk|gigabitethernet|ge|g|ethernet|eth|e|10ge|xgigabitethernet|xge)$/i.test(t) &&
        tokens[i + 1] &&
        !/^to$/i.test(tokens[i + 1])
      ) {
        out.push(t + tokens[i + 1]);
        i++;
      } else {
        out.push(t);
      }
    }
    return out;
  }

  /**
   * 展开接口列表，支持批量写法：
   *   ge0/0/1 to ge0/0/5        区间（与真实 VRP 一致：两端要在同一块接口板上）
   *   ge0/0/1 ge0/0/3 ge0/0/5   离散列举
   * 返回端口 id 数组；解析失败返回 null。
   */
  function expandIfaceList(dev, tokens) {
    const ids = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (/^to$/i.test(t)) {
        const fromId = ids[ids.length - 1];
        const toRes = resolveIface(dev, tokens[++i]);
        if (fromId == null || !toRes || toRes.kind !== 'eth') return null;
        const a = dev.ports.findIndex((p) => p.id === fromId);
        const b = dev.ports.findIndex((p) => p.id === toRes.port.id);
        if (a < 0 || b < a) return null;
        for (let k = a + 1; k <= b; k++) ids.push(dev.ports[k].id);
        continue;
      }
      const r = resolveIface(dev, t);
      if (!r || r.kind !== 'eth') return null;
      ids.push(r.port.id);
    }
    return ids.length ? [...new Set(ids)] : null;
  }

  /**
   * 解析 ACL 规则（真实 VRP 顺序：序号 → permit/deny → 可选协议 → 可选源/目的）：
   *   rule <序号> permit|deny [ip|icmp|tcp|udp] [source <ip> <反掩码>|any] [destination <ip> <反掩码>|any]
   * 返回 { rule } 或 { err }
   */
  /** ACL 端口号：数字或常见服务名（www、telnet、ftp、domain …） */
  const ACL_PORT_NAMES = { www: 80, http: 80, https: 443, telnet: 23, ftp: 21, 'ftp-data': 20, smtp: 25, domain: 53, dns: 53, pop3: 110, ssh: 22, tftp: 69, snmp: 161, bootps: 67, bootpc: 68, ntp: 123 };
  function aclPortNum(t) {
    if (t == null) return null;
    const s = String(t).toLowerCase();
    if (/^\d+$/.test(s)) { const n = +s; return n >= 0 && n <= 65535 ? n : null; }
    return ACL_PORT_NAMES[s] != null ? ACL_PORT_NAMES[s] : null;
  }

  function parseAclRule(toks) {
    const ruleId = parseInt(toks[0], 10);
    if (isNaN(ruleId) || ruleId < 0) return { err: errWrong(toks[0]) };
    let i = 1;
    const action = (toks[i] || '').toLowerCase();
    if (action !== 'permit' && action !== 'deny') return { err: errWrong(toks[i]) };
    i++;
    // 协议跟在 permit/deny 之后，例如 rule 5 deny ip source ...
    let proto = null;
    if (toks[i] && /^(ip|icmp|tcp|udp|gre|ospf|ipv6)$/i.test(toks[i])) {
      proto = toks[i].toLowerCase();
      i++;
    }

    const rule = { ruleId, action, proto, src: null, srcWildcard: null, dst: null, dstWildcard: null };
    while (i < toks.length) {
      const key = toks[i].toLowerCase();
      if (key === 'source' || key === 'destination') {
        const v1 = toks[i + 1];
        if (v1 && v1.toLowerCase() === 'any') {
          i += 2;
          continue;
        }
        if (!E.isValidIp(v1)) return { err: errWrong(v1) };
        const v2 = toks[i + 2] === '0' ? '0.0.0.0' : toks[i + 2];
        const hasWc = !!v2 && E.isValidIp(v2);
        if (key === 'source') {
          rule.src = v1;
          rule.srcWildcard = hasWc ? v2 : '0.0.0.0';
        } else {
          rule.dst = v1;
          rule.dstWildcard = hasWc ? v2 : '0.0.0.0';
        }
        i += hasWc ? 3 : 2;
      } else if (key === 'source-port' || key === 'destination-port') {
        // 端口号只对 tcp / udp 规则有意义（真机同样）
        if (proto !== 'tcp' && proto !== 'udp') return { err: errWrong(toks[i]) };
        const op = String(toks[i + 1] || '').toLowerCase();
        if (!/^(eq|gt|lt|neq|range)$/.test(op)) return { err: toks[i + 1] ? errWrong(toks[i + 1]) : errIncomplete(toks[i]) };
        const a = aclPortNum(toks[i + 2]);
        if (a == null) return { err: toks[i + 2] ? errWrong(toks[i + 2]) : errIncomplete(op) };
        let b = null, used = 3;
        if (op === 'range') { b = aclPortNum(toks[i + 3]); if (b == null || b < a) return { err: errWrong(toks[i + 3] || op) }; used = 4; }
        rule[key === 'source-port' ? 'sport' : 'dport'] = { op, a, b, text: toks.slice(i + 1, i + used).join(' ') };
        i += used;
      } else if (key === 'icmp-type') {
        if (proto !== 'icmp') return { err: errWrong(toks[i]) };
        if (!toks[i + 1]) return { err: errIncomplete(toks[i]) };
        rule.icmpType = toks[i + 1].toLowerCase();
        i += 2;
      } else if (key === 'time-range') {
        if (!toks[i + 1]) return { err: errIncomplete(toks[i]) };
        rule.timeRange = toks[i + 1];
        i += 2;
      } else if (key === 'logging' || key === 'counting') {
        rule[key] = true;
        i += 1;
      } else {
        return { err: errWrong(toks[i]) };
      }
    }
    return { rule };
  }
