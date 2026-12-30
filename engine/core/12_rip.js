/* 引擎 · RIP 计算 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ RIP 计算 ------------------------------ */

  /** 主类网络前缀：RIP 的 network 只写 IP 时按 A/B/C 类理解 */
  function classfulPrefix(ip) {
    const first = parseInt(String(ip).split('.')[0], 10);
    if (isNaN(first)) return null;
    if (first < 128) return 8;
    if (first < 192) return 16;
    if (first < 224) return 24;
    return null;
  }

  /** 接口是否被 rip 的 network 覆盖：只写 IP 按主类算，写成 IP+反掩码按反掩码算 */
  function ripCovers(device, ip) {
    for (const n of device.rip.networks) {
      let pfx = null;
      if (n.wildcard) pfx = wildcardToPrefix(n.wildcard);
      else pfx = classfulPrefix(n.ip);
      if (pfx == null) continue;
      if (sameSubnet(n.ip, pfx, ip)) return n;
    }
    return null;
  }

  /**
   * 重新计算全网 RIP 路由。
   * 真实 RIP 是距离矢量协议，这里按「跳数」收敛：邻接之间互告网段，取最小跳数，
   * 15 跳以内有效、16 跳视为不可达（和真机一致）。silent-interface 的口不建邻居。
   */
  function recomputeRip() {
    for (const d of Net.devices) {
      if (!d.rip) {
        d.rip = { enabled: false, pid: null, version: 1, networks: [], silent: [] };
      }
      d.routes = d.routes.filter((r) => r.proto !== 'RIP');
      d.ripNeighbors = [];
      d.ripActiveIfaces = [];
      d.ripAdvertisedIfaces = [];
    }

    // 1) 分开记录参与通告的直连接口与可收发 RIP 更新、建立邻居的接口。
    for (const d of Net.devices) {
      if (!d.rip.enabled) continue;
      const silent = d.rip.silent || [];
      for (const i of l3Interfaces(d)) {
        if (!ripCovers(d, i.ip)) continue;
        d.ripAdvertisedIfaces.push(i);
        if (silent.includes('all') || silent.includes(i.name)) continue;
        d.ripActiveIfaces.push(i);
      }
    }

    // 2) 建立邻接：二层可达、同网段、两端都通告且都不是 silent
    const adj = new Map();
    const add = (a, b, aIf, bIf) => {
      if (!adj.has(a.id)) adj.set(a.id, []);
      if (!adj.has(b.id)) adj.set(b.id, []);
      adj.get(a.id).push({ peer: b, myIface: aIf, peerIface: bIf });
      adj.get(b.id).push({ peer: a, myIface: bIf, peerIface: aIf });
    };
    const ripDevs = Net.devices.filter((d) => d.rip && d.rip.enabled && (d.ripActiveIfaces || []).length);
    for (let i = 0; i < ripDevs.length; i++) {
      for (let j = i + 1; j < ripDevs.length; j++) {
        const a = ripDevs[i];
        const b = ripDevs[j];
        for (const aIf of a.ripActiveIfaces) {
          for (const bIf of b.ripActiveIfaces) {
            if (!sameSubnet(aIf.ip, aIf.mask, bIf.ip) || !sameSubnet(bIf.ip, bIf.mask, aIf.ip)) continue;
            // ❗RIP v1 与 v2 的报文互不兼容：一端 v1 一端 v2 永远建不起邻居（真机就是这样）
            if ((a.rip.version || 1) !== (b.rip.version || 1)) continue;
            // 二层可达即可（中间可以隔着交换机）—— 和 OSPF 用同一套判定
            if (!l2Adjacent(a, aIf, b, bIf.ip)) continue;
            add(a, b, aIf, bIf);
          }
        }
      }
    }

    // 3) 每台设备自己要通告的直连网段
    const subnets = new Map();
    for (const d of Net.devices) {
      const list = [];
      for (const i of d.ripAdvertisedIfaces || d.ripActiveIfaces) list.push({ network: networkOf(i.ip, i.mask), mask: i.mask });
      subnets.set(d.id, list);
    }

    // 4) 按跳数收敛
    for (const d of Net.devices) {
      if (!d.rip.enabled) continue;
      const visited = new Set([d.id]);
      const queue = [{ dev: d, nextHop: null, cost: 0, firstIface: null }];
      const learned = new Map();

      while (queue.length) {
        const cur = queue.shift();
        for (const n of adj.get(cur.dev.id) || []) {
          if (visited.has(n.peer.id)) continue;
          visited.add(n.peer.id);
          const nextHop = cur.nextHop || n.peerIface.ip;
          const cost = cur.cost + 1;
          if (cost > 15) continue; // RIP 最大 15 跳
          const firstIface = cur.firstIface || n.myIface;
          queue.push({ dev: n.peer, nextHop, cost, firstIface });

          for (const s of subnets.get(n.peer.id) || []) {
            const key = `${s.network}/${s.mask}`;
            if ((subnets.get(d.id) || []).some((x) => x.network === s.network && x.mask === s.mask)) continue;
            if (learned.has(key) && learned.get(key).cost <= cost) continue;
            learned.set(key, {
              dest: s.network,
              mask: s.mask,
              nextHop,
              proto: 'RIP',
              pre: 100,
              cost,
              ifaceName: firstIface ? firstIface.name : null
            });
          }
        }
      }

      d.ripNeighbors = (adj.get(d.id) || []).map((n) => ({
        address: n.peerIface.ip,
        iface: n.myIface.name,
        name: n.peer.hostname
      }));
      for (const r of learned.values()) d.routes.push(r);
    }
  }
