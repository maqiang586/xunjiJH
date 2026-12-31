/* 引擎 · IPv6 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ IPv6 ------------------------------ */

  /* BigInt 是 Chromium 67 才有的东西。原来这里直接写 `0n` / `16n` 字面量，
     在老浏览器上是**语法错误** —— 整个 engine.js 不执行，页面全白。
     现在统一改成 BigInt(...) 调用（语法上老浏览器也认），再用 HAS_BIGINT 兜底：
     真没有 BigInt 的环境里 IPv6 功能自动降级成「不可用」，其余功能照常。 */
  const HAS_BIGINT = typeof BigInt === 'function';
  const BI_0 = HAS_BIGINT ? BigInt(0) : null;
  const BI_16 = HAS_BIGINT ? BigInt(16) : null;
  const BI_64K = HAS_BIGINT ? BigInt(0xffff) : null;

  /** IPv6 文本 → 128 位整数（支持 :: 压缩与 ::ffff:1.2.3.4 混合写法） */
  function ipv6ToBigInt(input) {
    if (!HAS_BIGINT) return null;
    if (typeof input !== 'string') return null;
    let t = input.trim().toLowerCase();
    if (!t || !/^[0-9a-f:.]+$/.test(t) || !t.includes(':')) return null;
    if (t.includes('.')) {
      const idx = t.lastIndexOf(':');
      const v4 = t.slice(idx + 1);
      const q = v4.split('.');
      if (q.length !== 4) return null;
      // parseInt("1a", 10) 接受前缀 1，导致非法 IPv4 后缀与合法地址碰撞。
      if (q.some((x) => !/^\d{1,3}$/.test(x))) return null;
      const oct = q.map((x) => Number(x));
      if (oct.some((x) => x < 0 || x > 255)) return null;
      t = t.slice(0, idx + 1) + ((oct[0] << 8) | oct[1]).toString(16) + ':' + ((oct[2] << 8) | oct[3]).toString(16);
    }
    const dbl = t.indexOf('::');
    let head = [];
    let tail = [];
    if (dbl >= 0) {
      if (t.indexOf('::', dbl + 1) >= 0) return null;
      head = t.slice(0, dbl) ? t.slice(0, dbl).split(':') : [];
      tail = t.slice(dbl + 2) ? t.slice(dbl + 2).split(':') : [];
    } else {
      head = t.split(':');
    }
    const groups = [...head, ...tail];
    if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
    if (dbl >= 0) {
      if (groups.length > 7) return null;
    } else if (groups.length !== 8) {
      return null;
    }
    const full = dbl >= 0 ? [...head, ...Array(8 - groups.length).fill('0'), ...tail] : head;
    return full.reduce((acc, g) => (acc << BI_16) | BigInt(parseInt(g, 16)), BI_0);
  }

  /** 128 位整数 → 规范化 IPv6 文本（压缩最长的一段连续 0） */
  function bigIntToIpv6(n) {
    if (!HAS_BIGINT || n == null) return null;
    const parts = [];
    for (let i = 7; i >= 0; i--) parts.push(((n >> BigInt(i * 16)) & BI_64K).toString(16));
    let best = -1;
    let bestLen = 0;
    let cur = -1;
    let curLen = 0;
    parts.forEach((p, i) => {
      if (p === '0') {
        if (cur < 0) cur = i;
        curLen++;
        if (curLen > bestLen) {
          best = cur;
          bestLen = curLen;
        }
      } else {
        cur = -1;
        curLen = 0;
      }
    });
    if (bestLen > 1) {
      return parts.slice(0, best).join(':') + '::' + parts.slice(best + bestLen).join(':');
    }
    return parts.join(':');
  }

  function isValidIpv6(s) {
    return ipv6ToBigInt(s) != null;
  }

  /** 规范化：所有比较都走它，避免 2001:db8::1 与 2001:0db8:0000::1 被当成两个地址 */
  function normIpv6(v) {
    const n = ipv6ToBigInt(v);
    return n == null ? null : bigIntToIpv6(n);
  }

  function sameSubnet6(a, prefix, b) {
    const na = ipv6ToBigInt(a);
    const nb = ipv6ToBigInt(b);
    if (na == null || nb == null) return false;
    const p = Math.max(0, Math.min(128, Number(prefix) || 0));
    if (p === 0) return true;
    const shift = BigInt(128 - p);
    return na >> shift === nb >> shift;
  }

  /** 设备的三层 IPv6 接口（全局 ipv6 未开启时为空 —— 和真机一样） */
  function l3Interfaces6(device) {
    const list = [];
    // PC 是主机，配了就有地址，不要求 ipv6 全局开关
    if (isHost(device)) {
      for (const p of device.ports) {
        if (!p.ipv6 || !p.ipv6.addr) continue;
        list.push({ kind: 'pc', name: p.name, portId: p.id, addr: p.ipv6.addr, prefix: p.ipv6.prefix, up: !!p.cableId });
      }
      return list;
    }
    if (!device.ipv6Enabled) return list;
    for (const vi of device.vlanifs) {
      if (!vi.enabled || !vi.ipv6 || !vi.ipv6.addr) continue;
      list.push({
        kind: 'vlanif',
        name: `Vlanif${vi.vlanId}`,
        vlanId: vi.vlanId,
        addr: vi.ipv6.addr,
        prefix: vi.ipv6.prefix,
        up: true
      });
    }
    for (const p of device.ports) {
      if (p.mode !== 'routed' || !p.ipv6 || !p.ipv6.addr) continue;
      list.push({
        kind: 'port',
        name: p.name,
        portId: p.id,
        addr: p.ipv6.addr,
        prefix: p.ipv6.prefix,
        up: !p.shutdown && Net.physUp(p)
      });
    }
    for (const s of device.subifs || []) {
      if (!s.enabled || !s.ipv6 || !s.ipv6.addr) continue;
      const parent = (device.ports || []).find((p) => p.id === s.parentPortId);
      if (!parent) continue;
      list.push({
        kind: 'subif',
        name: subifName(device, s),
        portId: parent.id,
        num: s.num,
        vlanId: s.vid,
        addr: s.ipv6.addr,
        prefix: s.ipv6.prefix,
        up: !parent.shutdown && Net.physUp(parent)
      });
    }
    return list;
  }

  /** IPv6 版「本设备在这个二层域里是否拥有该地址」 */
  function ownsIpInDomain6(device, domain, ip, viaPortId) {
    const want = normIpv6(ip);
    if (!want) return false;
    const hit = (addr) => normIpv6(addr) === want;
    for (const vi of device.vlanifs) {
      if (!vi.enabled || !vi.ipv6 || !vi.ipv6.addr) continue;
      if (!hit(vi.ipv6.addr)) continue;
      if (domain.type === VLAN_DOMAIN && vi.vlanId === domain.vlan) return true;
      if (domain.type === P2P_DOMAIN) continue;
    }
    for (const p of device.ports) {
      if (p.mode === 'routed' && p.ipv6 && p.ipv6.addr && hit(p.ipv6.addr)) {
        if (domain.type === P2P_DOMAIN && (viaPortId == null || p.id === viaPortId)) return true;
        const d = egressDomain(device, p);
        if (d && d.type === VLAN_DOMAIN && d.vlan === domain.vlan) return true;
      }
    }
    for (const s of device.subifs || []) {
      if (!s.enabled || !s.ipv6 || !s.ipv6.addr || !hit(s.ipv6.addr)) continue;
      if (domain.type !== VLAN_DOMAIN || s.vid !== domain.vlan) continue;
      if (viaPortId != null && s.parentPortId !== viaPortId) continue;
      const parent = (device.ports || []).find((p) => p.id === s.parentPortId);
      if (!parent || parent.shutdown || !parent.cableId) continue;
      return true;
    }
    if (isHost(device)) {
      for (const p of device.ports) {
        if (p.ipv6 && p.ipv6.addr && hit(p.ipv6.addr) && p.cableId) {
          if (domain.type === P2P_DOMAIN && viaPortId != null && p.id !== viaPortId) continue;
          return true;
        }
      }
    }
    return false;
  }

  /** IPv6 路由查找：直连 → 最长前缀匹配（静态）→ PC 缺省网关 */
  function routeLookup6(device, dst) {
    const ifs = l3Interfaces6(device);
    for (const i of ifs) {
      if (i.up === false) continue;
      if (sameSubnet6(i.addr, i.prefix, dst)) return { type: 'direct', iface: i, nextHop: null };
    }
    let best = null;
    for (const r of device.routes) {
      if (r.family !== 'v6' || r.prefix == null) continue;
      if (!sameSubnet6(r.dest, r.prefix, dst)) continue;
      if (!best || r.prefix > best.prefix) best = r;
    }
    if (best) {
      const iface =
        ifs.find((i) => r0Name(best) && i.name === r0Name(best)) ||
        ifs.find((i) => best.nextHop && sameSubnet6(i.addr, i.prefix, best.nextHop)) ||
        null;
      return { type: 'route', iface, nextHop: best.nextHop, route: best };
    }
    if (isHost(device)) {
      const p = device.ports.find((x) => x.ipv6 && x.ipv6.gw && x.cableId);
      if (p) {
        return {
          type: 'route',
          iface: ifs.find((i) => i.portId === p.id) || null,
          nextHop: p.ipv6.gw,
          route: { family: 'v6', dest: '::', prefix: 0, nextHop: p.ipv6.gw, proto: 'Static', pre: 0 }
        };
      }
    }
    return { type: 'none' };
  }

  function r0Name(r) {
    return r && r.ifaceName ? r.ifaceName : null;
  }

  function forwardViaPort6(device, dst, lookup, port, domain, ctx) {
    const target = lookup.type === 'direct' ? dst : lookup.nextHop || dst;
    const hit = deliverL2(device, port, domain, target, null, 'v6');
    if (!hit) {
      return {
        ok: false,
        path: ctx.path,
        reason: `${device.hostname} 的二层域内无法到达 ${target}（检查 VLAN 划分、Trunk 放行、端口是否 shutdown，以及对端是否配了 IPv6 地址）`
      };
    }
    const newPath = [...ctx.path, ...hit.path.slice(1)];
    const arrived = hit.device;
    if (lookup.type === 'direct' && normIpv6(target) === normIpv6(dst)) {
      return { ok: true, path: newPath, reason: 'direct' };
    }
    if (arrived.id === device.id) {
      return { ok: false, path: newPath, reason: `${device.hostname} 的下一跳 ${target} 不可达` };
    }
    if (ctx.visitedDevices.has(arrived.id)) return { ok: false, path: newPath, reason: '路由环路' };
    const nv = new Set(ctx.visitedDevices);
    nv.add(arrived.id);
    return forward6(arrived, dst, { path: newPath, visitedDevices: nv, maxHops: ctx.maxHops - 1 });
  }

  /** IPv6 转发：只做直连 + 静态（不含 NAT / ACL，和当前 IPv6 教学范围一致） */
  function forward6(device, dst, opts) {
    const o = opts || {};
    const maxHops = o.maxHops == null ? 16 : o.maxHops;
    const path = o.path ? [...o.path] : [device.id];
    const visited = o.visitedDevices || new Set([device.id]);
    const want = normIpv6(dst);

    if (maxHops <= 0) return { ok: false, path, reason: 'TTL 超时（路由环路）' };
    if (l3Interfaces6(device).some((i) => normIpv6(i.addr) === want)) {
      return { ok: true, path, reason: 'local' };
    }

    const lookup = routeLookup6(device, dst);
    if (lookup.type === 'none') {
      return {
        ok: false,
        path,
        reason: `${device.hostname} 上没有到达 ${dst} 的 IPv6 路由（直连网段之外要配 ipv6 route-static，或检查 ipv6 全局开关）`
      };
    }
    const egress = lookup.iface;
    if (!egress) {
      return {
        ok: false,
        path,
        reason: `${device.hostname} 上找不到去往 ${lookup.nextHop || dst} 的 IPv6 出接口（下一跳不在任何直连网段内？）`
      };
    }

    const ctx = { path, visitedDevices: visited, maxHops };
    if (egress.kind === 'port' || egress.kind === 'pc') {
      const port = Net.getPort(device, egress.portId);
      if (!port || port.shutdown) return { ok: false, path, reason: `${device.hostname} 的 ${egress.name} 接口已关闭（shutdown）` };
      if (!port.cableId) return { ok: false, path, reason: `${device.hostname} 的出接口 ${egress.name} 未连接线缆` };
      return forwardViaPort6(device, dst, lookup, port, egressDomain(device, port), ctx);
    }
    if (egress.kind === 'subif') {
      const port = Net.getPort(device, egress.portId);
      if (!port || !port.cableId) return { ok: false, path, reason: `${device.hostname} 的父端口未连线` };
      if (egress.vlanId == null) return { ok: false, path, reason: `${device.hostname} 的 ${egress.name} 没有绑定 VLAN` };
      return forwardViaPort6(device, dst, lookup, port, { type: VLAN_DOMAIN, vlan: egress.vlanId }, ctx);
    }

    const cands = device.ports.filter((p) => !p.shutdown && p.cableId && portPassesVlan(p, egress.vlanId));
    if (!cands.length) {
      return {
        ok: false,
        path,
        reason: `${device.hostname} 的 VLAN ${egress.vlanId} 内没有可用物理端口（检查连线与 VLAN 划分）`
      };
    }
    let last = null;
    for (const cp of cands) {
      const r = forwardViaPort6(device, dst, lookup, cp, { type: VLAN_DOMAIN, vlan: egress.vlanId }, ctx);
      if (r && r.ok) return r;
      if (r) last = r;
    }
    return last || { ok: false, path, reason: `${device.hostname} 的 VLAN ${egress.vlanId} 内无法到达 ${lookup.nextHop || dst}` };
  }

  /** IPv6 ping：失败原因按主机/路由器分别说清楚 */
  function ping6(srcDevice, dstRaw) {
    const dst = normIpv6(dstRaw);
    if (!dst) return { ok: false, reason: 'IPv6 地址格式不正确', path: [srcDevice.id], dstIp: dstRaw };
    const ifs = l3Interfaces6(srcDevice);
    const src = ifs.find((i) => i.up !== false);
    if (!src) {
      return {
        ok: false,
        reason:
          isHost(srcDevice)
            ? `${srcDevice.hostname} 还没有配置 IPv6 地址（ipv6 <地址> <前缀长度> <网关>）`
            : `${srcDevice.hostname} 没有可用的 IPv6 接口地址（先 ipv6 全局开启，再在接口下 ipv6 address）`,
        path: [srcDevice.id],
        dstIp: dst
      };
    }
    const res = forward6(srcDevice, dst, {});
    if (!res.ok && isHost(srcDevice) && String(res.reason || '').includes(srcDevice.hostname)) {
      const p = srcDevice.ports.find((x) => x.ipv6 && x.ipv6.addr);
      if (p && sameSubnet6(p.ipv6.addr, p.ipv6.prefix, dst)) {
        res.reason = `${srcDevice.hostname} 和 ${dst} 在同一 IPv6 网段，属于直连访问 —— 查中间链路的 VLAN / 端口状态`;
      } else if (p && !p.ipv6.gw) {
        res.reason = `${srcDevice.hostname} 没有配置 IPv6 默认网关 —— 跨网段访问必须配网关`;
      }
    }
    return { ...res, srcIp: src.addr, dstIp: dst };
  }

  /**
   * IPv6 邻居（模拟 ND）：只列「这条链路二层域内」的邻居。
   * 关键是不能穿过路由器 —— 三层设备是广播域的边界，跨过去就会把对端后面的主机也算成邻居。
   */
  function ipv6Neighbors(device) {
    const out = [];
    const seen = new Set();
    for (const i of l3Interfaces6(device)) {
      if (i.kind !== 'port' && i.kind !== 'pc') continue;
      const port = Net.getPort(device, i.portId);
      if (!port || !port.cableId) continue;
      const domain = egressDomain(device, port);
      const visited = new Set([device.id]);
      const q = [];
      const first = Net.peerOf(device, port);
      if (first && first.device && !visited.has(first.device.id)) {
        visited.add(first.device.id);
        q.push({ dev: first.device, via: first.port });
      }
      while (q.length) {
        const cur = q.shift();
        const d = cur.dev;
        for (const j of l3Interfaces6(d)) {
          if (j.kind === 'vlanif') continue; // Vlanif 不是链路对端
          if (normIpv6(j.addr) === normIpv6(i.addr)) continue;
          if (!ownsIpInDomain6(d, domain, j.addr, cur.via ? cur.via.id : null)) continue;
          const key = j.addr + '|' + d.id;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ addr: j.addr, iface: i.name, device: d.hostname, mac: macOf(d) });
        }
        // 只有交换机才继续扩散（路由器是三层边界，到此为止）
        if (d.type !== 'switch') continue;
        for (const p of d.ports) {
          if (p.shutdown || !p.cableId) continue;
          if (domain.type === VLAN_DOMAIN && !portPassesVlan(p, domain.vlan)) continue;
          const np = Net.peerOf(d, p);
          if (!np || !np.device || visited.has(np.device.id)) continue;
          visited.add(np.device.id);
          q.push({ dev: np.device, via: np.port });
        }
      }
    }
    return out;
  }
