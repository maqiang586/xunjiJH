/* 华为命令行 · 主机访问服务（DNS / HTTP） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ======================= 主机访问服务（DNS / HTTP） ======================= */

  function hostClientCommands(dev, cmd, args) {
    // dns <服务器地址>：给主机配 DNS 服务器（PC 和服务器都能配）
    if (cmd === 'dns' && E.isValidIp(args[1])) {
      dev.ports[0].dns = args[1];
      return { lines: [`DNS 服务器：${args[1]}`] };
    }
    if (cmd === 'dns' && String(args[1] || '').toLowerCase() === 'query') {
      if (!args[2]) return errIncomplete('dns query');
      const r = E.resolveName(dev, args[2]);
      if (r.error) return { lines: ['// ' + r.error] };
      return { lines: [`${args[2]} 解析为 ${r.ip}（来自 ${r.server.hostname}）`] };
    }
    if (cmd === 'http' && String(args[1] || '').toLowerCase() === 'get') {
      if (!args[2]) return errIncomplete('http get');
      return { lines: httpGet(dev, args[2]) };
    }
    return null;
  }

  /** 访问一台服务器的网页：先解析域名，再按 http 服务走一遍转发（防火墙策略按 http 匹配） */
  function httpGet(dev, target) {
    let ip = target;
    let name = null;
    if (!E.isValidIp(ip)) {
      const rn = E.resolveName(dev, target);
      if (rn.error) return ['// ' + rn.error];
      ip = rn.ip;
      name = target;
    }
    const res = E.reach(dev, ip, 'http');
    if (!res.ok) return [`// 无法访问 ${name || ip}：${res.reason}`];
    let owner = E.Net.devices.find((d) => d.ports.some((p) => p.ip === ip));
    if (!owner || owner.type !== 'server') {
      for (const nd of E.Net.devices) for (const p of nd.ports) for (const ns of p.natServers || []) {
        if (ns.globalIp === ip && (!ns.globalPort || String(ns.globalPort) === '80' || ns.globalPort === 'www')) {
          const srv = E.Net.devices.find((d) => d.ports.some((q) => q.ip === ns.insideIp));
          if (srv) { owner = srv; }
        }
      }
    }
    if (!owner || owner.type !== 'server' || !owner.services || !owner.services.http) {
      return [`// ${ip} 上没有开启 HTTP 服务（在服务器上敲：http server enable）`];
    }
    // 按服务器的 DocumentRoot 取首页 —— 改了 httpd.conf 就访问到不同目录的页面
    const root = owner.httpRoot || '/var/www/html';
    const page = fsRead(owner, root.replace(/\/$/, '') + '/index.html');
    if (page == null) {
      logHttpAccess(owner, dev, '/index.html', 404, 0);
      return [
        `Connecting to ${name || ip} ...`,
        '',
        '// 404 Not Found',
        `// ${owner.hostname} 的 DocumentRoot 是 ${root}，但那个目录下没有 index.html`
      ];
    }
    logHttpAccess(owner, dev, '/index.html', 200, page.length);
    return [`Connecting to ${name || ip} ...`, '', ...page.split('\n')];
  }

  /**
   * 往服务器的访问日志记一条（NCSA 通用日志格式）。
   * 只影响 display —— 但学生 tail 一下就能看到「我刚才这次访问」，比讲十遍日志格式有用。
   */
  function logHttpAccess(srv, client, url, code, bytes) {
    if (!Array.isArray(srv.httpLogs)) srv.httpLogs = [];
    const p0 = client && client.ports && client.ports[0];
    const ip = (p0 && p0.ip) || '127.0.0.1';
    const d = new Date();
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const two = (n) => (n < 10 ? '0' + n : String(n));
    const stamp =
      `${two(d.getDate())}/${MON[d.getMonth()]}/${d.getFullYear()}:` +
      `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} +0800`;
    // 日志里记的是 URL 路径（/index.html），不是服务器上的绝对路径 —— 跟真机 access_log 一致
    srv.httpLogs.push(`${ip} - - [${stamp}] "GET ${url} HTTP/1.1" ${code} ${bytes}`);
    if (srv.httpLogs.length > 50) srv.httpLogs.shift();
  }
