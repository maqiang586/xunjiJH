/* 华为命令行 · Windows —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* -------- Windows -------- */

  function winIpconfig(dev, all) {
    const n = hostNet(dev);
    const mask = n.mask == null ? '' : (E.prefixToMask ? E.prefixToMask(n.mask) : '255.255.255.0');
    const lines = ['', 'Windows IP Configuration', '', '以太网适配器 本地连接:', ''];
    if (!n.ip) {
      lines.push('   Media State . . . . . . . . . . . : 媒体已断开');
      lines.push('   连接特定的 DNS 后缀 . . . . . . . :');
      return lines;
    }
    lines.push(`   Connection-specific DNS Suffix  . : ${dev.dnsZone || 'lab.cn'}`);
    lines.push(`   IPv4 Address. . . . . . . . . . . : ${n.ip}`);
    lines.push(`   Subnet Mask . . . . . . . . . . . : ${mask}`);
    lines.push(`   Default Gateway . . . . . . . . . : ${n.gw || ''}`);
    lines.push(`   DNS Servers . . . . . . . . . . . : ${n.dns || ''}`);
    if (all) {
      lines.push(`   Physical Address. . . . . . . . . : ${n.mac}`);
      lines.push(`   DHCP Enabled. . . . . . . . . . . : No`);
      lines.push(`   自动配置 IPv4 地址 . . . . . . . : 否`);
    }
    return lines;
  }

  function winNetStart(dev, name) {
    const map = SVC_NAMES.windows;
    const svc = dev.services || (dev.services = { http: false, dns: false, ftp: false });
    if (!name) {
      const lines = ['这些 Windows 服务正在运行:', ''];
      let n = 0;
      for (const k of ['http', 'dns', 'ftp']) {
        if (svc[k]) { lines.push(`   ${map[k]}`); n++; }
      }
      if (!n) lines.push('   （没有已启动的服务器角色，用 net start w3svc 之类启动）');
      return lines;
    }
    const key = svcKeyOf(dev, name);
    if (!key) {
      return [
        `系统错误 5。`,
        `// 提示：这台服务器上可用的服务名是 w3svc（Web）、dns（DNS）、msftpsvc（FTP）。`
      ];
    }
    if (svc[key]) {
      return [`请求的服务已经启动。`, '', `请键入 NET HELPMSG 2182 以获得更多的帮助。`];
    }
    svc[key] = true;
    return ['', `${map[key]} 服务正在启动 .`, `${map[key]} 服务已经启动成功。`, ''];
  }

  function winNetStop(dev, name) {
    const map = SVC_NAMES.windows;
    const svc = dev.services || (dev.services = { http: false, dns: false, ftp: false });
    const key = svcKeyOf(dev, name);
    if (!key) {
      return [`系统错误 5。`, '// 提示：服务名是 w3svc、dns、msftpsvc。'];
    }
    if (!svc[key]) return [`没有启动 ${map[key]} 服务。`, '', '请键入 NET HELPMSG 2185 以获得更多的帮助。'];
    svc[key] = false;
    return ['', `${map[key]} 服务已成功停止。`, ''];
  }

  function winDnsCmd(dev, args) {
    const act = String(args[1] || '').toLowerCase();
    const zone = String(args[2] || dev.dnsZone || 'lab.cn');
    const name = args[3];
    if (!dev.dnsRecords) dev.dnsRecords = [];
    if (act === '/recordadd') {
      const ip = args[args.length - 1];
      if (!name || !E.isValidIp(ip)) {
        return ['命令失败: 参数不正确。', '// 用法：dnscmd /recordadd lab.cn www A 192.168.1.100'];
      }
      const fqdn = name.indexOf('.') >= 0 ? name : `${name}.${zone}`;
      dev.dnsRecords = dev.dnsRecords.filter((r) => r.name !== fqdn);
      dev.dnsRecords.push({ name: fqdn, ip });
      return ['', `在 ${zone} 区域添加记录 ${fqdn} A ${ip} 成功。`, ''];
    }
    if (act === '/recorddelete') {
      if (!name) return ['命令失败: 参数不正确。', '// 用法：dnscmd /recorddelete lab.cn www A'];
      const fqdn = name.indexOf('.') >= 0 ? name : `${name}.${zone}`;
      const before = dev.dnsRecords.length;
      dev.dnsRecords = dev.dnsRecords.filter((r) => r.name !== fqdn);
      return before === dev.dnsRecords.length
        ? [`// 没有找到记录 ${fqdn}`]
        : ['', `删除记录 ${fqdn} 成功。`, ''];
    }
    if (act === '/zoneinfo' || args.length === 1) {
      const recs = dev.dnsRecords.filter((r) => r.name.endsWith(zone));
      const lines = [`区域名称: ${zone}`, `记录数: ${recs.length}`];
      for (const r of recs) lines.push(`  ${r.name}  A  ${r.ip}`);
      return lines;
    }
    return ['命令失败: 未知参数。', '// 可用：/recordadd、/recorddelete、/zoneinfo'];
  }
