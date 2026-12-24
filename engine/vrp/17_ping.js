/* 华为命令行 · ping / tracert —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* --------------------------- ping / tracert --------------------------- */

  function cmdPing(dev, args) {
    // ping [-c count] <ip | 域名>
    let count = 5;
    let target = null;
    for (let i = 1; i < args.length; i++) {
      if (args[i] === '-c') {
        count = parseInt(args[++i], 10) || 5;
        continue;
      }
      /* 不再要求必须是 IP：域名交给引擎处理（会先做 DNS 解析，解析不了再给明确原因） */
      if (!target) target = args[i];
    }
    if (!target) return errIncomplete('ping');

    // ACL 命中计数：一次 ping 发几个报文就记几次（display acl 的 (N matches)）
    globalThis.__nexAclHit = isHost(dev) ? 4 : count;
    let res;
    try { res = E.ping(dev, target); } finally { globalThis.__nexAclHit = 0; }
    const ip = res.dstIp || target;
    const shown = ip === target ? target : `${target} (${ip})`;
    const dnsFail = /DNS|域名/.test(res.reason || '');

    if (isHost(dev)) {
      const out = [`Pinging ${shown} with 32 bytes of data:`];
      if (res.ok) {
        for (let i = 0; i < 4; i++) out.push(`Reply from ${ip}: bytes=32 time=${2 + i}ms TTL=${20 + res.path.length * 3}`);
        out.push('');
        out.push(`Ping statistics for ${ip}:`);
        out.push('    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),');
        return { lines: out, traffic: res };
      }
      // 域名解析失败时不要打 4 行 "Request timed out" —— 包根本没发出去，那样写会误导
      if (!dnsFail) {
        for (let i = 0; i < 4; i++) out.push('Request timed out.');
        out.push('');
        out.push(`Ping statistics for ${target}:`);
        out.push('    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss),');
      }
      out.push(`失败原因：${res.reason}`);
      return { lines: out, traffic: res };
    }

    const out = [`  PING ${shown}: ${count} data bytes, press CTRL_C to break`];
    if (res.ok) {
      for (let i = 0; i < count; i++) {
        out.push(`    Reply from ${ip}: bytes=56 Sequence=${i + 1} ttl=${64 - res.path.length} time=${2 + i * 2} ms`);
      }
      out.push('');
      out.push(`  --- ${ip} ping statistics ---`);
      out.push(`    ${count} packet(s) transmitted`);
      out.push(`    ${count} packet(s) received`);
      out.push(`    0.00% packet loss`);
      out.push(`    round-trip min/avg/max = 2/3/6 ms`);
      return { lines: out, traffic: res };
    }
    if (!dnsFail) {
      out.push(`    Request time out`);
      out.push('');
      out.push(`  --- ${target} ping statistics ---`);
      out.push(`    ${count} packet(s) transmitted`);
      out.push(`    0 packet(s) received`);
      out.push(`    100.00% packet loss`);
    }
    out.push(`失败原因：${res.reason}`);
    return { lines: out, traffic: res };
  }

  function cmdTracert(dev, args) {
    // 和 ping 一样：不再要求必须是 IP，域名交给引擎解析
    let target = null;
    for (let i = 1; i < args.length; i++) if (!target && args[i] !== '-a') target = args[i];
    if (!target) return errIncomplete('tracert');
    const res = E.traceroute(dev, target);
    const ip = res.dstIp || target;
    const isPc = isHost(dev);
    const out = [];
    if (isPc) out.push(`Tracing route to ${ip} over a maximum of 30 hops:`);
    else out.push(`traceroute to ${ip}, 8 hops max, press CTRL_C to break`);

    let i = 0;
    for (const h of res.hops) {
      i++;
      if (isPc) {
        out.push(`  ${padStart(i, 2)}    ${padEnd(4 + i, 6)} ms    ${padEnd(2 + i, 6)} ms    ${padEnd(3 + i, 6)} ms  ${h.ip}`);
      } else {
        out.push(`${padStart(i, 2)}  ${padEnd(h.ip, 20)} ${padEnd(4 + i, 8)} ms  ${padEnd(2 + i, 8)} ms  ${3 + i} ms`);
      }
    }
    if (res.ok) {
      out.push('');
      if (isPc) out.push('Trace complete.');
      else out.push(`  Trace complete.`);
    } else {
      out.push(` ${isPc ? 'Trace incomplete:' : 'trace incomplete:'} ${res.reason}`);
    }
    return { lines: out, traffic: { ...res, ok: res.ok, path: res.hops.map((h) => h.device.id) } };
  }
