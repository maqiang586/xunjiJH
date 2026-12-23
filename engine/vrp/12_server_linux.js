/* 华为命令行 · Linux —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* -------- Linux -------- */

  function linuxIfconfig(dev) {
    const n = hostNet(dev);
    if (!n.ip) {
      return ['eth0: flags=4098<BROADCAST,MULTICAST>  mtu 1500', '        ether ' + n.mac + '  txqueuelen 1000  (Ethernet)'];
    }
    const maskText = E.prefixToMask(n.mask);
    const bc = E.intToIp(((E.ipToInt(n.ip) | (~E.ipToInt(maskText) >>> 0)) >>> 0));
    return [
      'eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500',
      `        inet ${n.ip}  netmask ${maskText}  broadcast ${bc}`,
      `        ether ${n.mac}  txqueuelen 1000  (Ethernet)`,
      '        RX packets 128  bytes 16384 (16.0 KiB)',
      '        TX packets 96   bytes 12288 (12.0 KiB)'
    ];
  }

  function linuxSystemctl(dev, act, name) {
    const map = SVC_NAMES.linux;
    const svc = dev.services || (dev.services = { http: false, dns: false, ftp: false });
    const a = String(act || '').toLowerCase();
    const key = svcKeyOf(dev, name);
    if (!key) {
      return [
        `Failed to ${a || 'start'} ${name || '?'}: Unit ${name || '?'}.service not found.`,
        '// 提示：这台服务器上的服务是 httpd（Web）、named（DNS）、vsftpd（FTP）。'
      ];
    }
    if (a === 'status') {
      const on = svc[key];
      return [
        `● ${map[key]}.service - ${key === 'http' ? 'The Apache HTTP Server' : key === 'dns' ? 'Berkeley Internet Name Domain (DNS)' : 'Vsftpd ftp daemon'}`,
        `   Loaded: loaded (/usr/lib/systemd/system/${map[key]}.service; ${on ? 'enabled' : 'disabled'})`,
        `   Active: ${on ? 'active (running)' : 'inactive (dead)'}`
      ];
    }
    if (a === 'start' || a === 'restart') {
      if (svc[key] && a === 'start') return [`// ${map[key]}.service 已经在运行`];
      svc[key] = true;
      // 重启才真正读配置文件 —— 这也是真机行为：改完文件不 restart 等于没改
      const extra = [];
      if (key === 'dns') {
        const n = applyZoneFile(dev);
        if (n != null) extra.push(`// 已从 /var/named/${dev.dnsZone || 'lab.cn'}.zone 重新载入 ${n} 条 A 记录`);
      }
      if (key === 'http') {
        const root = applyHttpdConf(dev);
        if (root != null) extra.push(`// 已按 httpd.conf 应用 DocumentRoot=${root}`);
      }
      return [`==== AUTHENTICATING FOR org.freedesktop.systemd1.manage-units ===`, '', `Started ${map[key]}.service.`, ...extra, ''];
    }
    if (a === 'stop') {
      if (!svc[key]) return [`// ${map[key]}.service 没有在运行`];
      svc[key] = false;
      return [`Stopped ${map[key]}.service.`];
    }
    if (a === 'enable' || a === 'disable') {
      return [`Created symlink /etc/systemd/system/multi-user.target.wants/${map[key]}.service → /usr/lib/systemd/system/${map[key]}.service.`];
    }
    return [`Unknown command verb ${act}.`, '// 可用：start / stop / restart / status / enable'];
  }

  /** 找 zone 名：域名最后两段（www.lab.cn → lab.cn） */
  function zoneOfName(name) {
    const parts = String(name || '').split('.');
    return parts.length >= 2 ? parts.slice(-2).join('.') : String(name || '');
  }

  function linuxZoneFile(dev, zone) {
    const z = zone || dev.dnsZone || 'lab.cn';
    const recs = (dev.dnsRecords || []).filter((r) => r.name.endsWith(z));
    const lines = [
      '$TTL 1D',
      '@       IN      SOA     ns.' + z + '. admin.' + z + '. (',
      '                        2026111301      ; serial',
      '                        1D              ; refresh',
      '                        1H              ; retry',
      '                        1W              ; expire',
      '                        3H )            ; minimum',
      '        IN      NS      ns.' + z + '.',
      'ns      IN      A       192.168.1.100'
    ];
    for (const r of recs) {
      const host = r.name.replace('.' + z, '');
      lines.push(`${host}${' '.repeat(Math.max(1, 8 - host.length))}IN      A       ${r.ip}`);
    }
    return lines;
  }

  /* ---------------- Linux 虚拟文件系统 ----------------
   * 不做 inode 与真实权限内核，只把「目录结构 + 文件内容」建出来：
   *   · 目录树按 CentOS 7 布局（配置文件在哪，学生要能自己找）
   *   · 文件内容由设备数据实时渲染（改了服务配置，文件跟着变）
   *   · 用户改过的文件存在 dev.fs.files[path]，优先级高于渲染结果
   * 这样既能让 ls/cd/cat 有东西可看，也不会为一堆假目录写几百行垃圾。
   * ----------------------------------------------------------------- */

  /** 目录树：dirs 子目录，files 文件名 */
  function fsLayout(dev) {
    const zone = (dev.dnsZone || 'lab.cn') + '.zone';
    return {
      '/': { dirs: ['bin', 'etc', 'home', 'root', 'tmp', 'usr', 'var'] },
      '/bin': { dirs: [], files: [] },
      '/etc': { dirs: ['dhcp', 'httpd', 'sysconfig', 'vsftpd'], files: ['hosts', 'named.conf', 'passwd', 'resolv.conf'] },
      '/etc/dhcp': { dirs: [], files: ['dhcpd.conf'] },
      '/etc/httpd': { dirs: ['conf'], files: [] },
      '/etc/httpd/conf': { dirs: [], files: ['httpd.conf'] },
      '/etc/sysconfig': { dirs: ['network-scripts'], files: [] },
      '/etc/sysconfig/network-scripts': { dirs: [], files: ['ifcfg-eth0'] },
      '/etc/vsftpd': { dirs: [], files: ['vsftpd.conf'] },
      '/home': { dirs: [], files: [] },
      '/root': { dirs: [], files: ['.bash_history'] },
      '/tmp': { dirs: [], files: [] },
      '/usr': { dirs: ['bin', 'sbin'], files: [] },
      '/usr/bin': { dirs: [], files: [] },
      '/usr/sbin': { dirs: [], files: [] },
      '/var': { dirs: ['log', 'named', 'www'], files: [] },
      '/var/log': { dirs: ['httpd'], files: ['messages', 'secure'] },
      '/var/log/httpd': { dirs: [], files: ['access_log', 'error_log'] },
      '/var/named': { dirs: [], files: [zone] },
      '/var/www': { dirs: ['html', 'lab'], files: [] },
      '/var/www/html': { dirs: [], files: ['index.html'] },
      '/var/www/lab': { dirs: [], files: ['index.html'] }
    };
  }

  /** 路径归一化：相对路径按 cwd 展开，处理 . / .. / ~ */
  function fsNormalize(dev, p) {
    let s = String(p == null ? '' : p).trim();
    const cwd = (dev.fs && dev.fs.cwd) || '/';
    if (!s) return cwd;
    if (s === '~' || s.indexOf('~/') === 0) s = '/root' + s.slice(1);
    if (s.charAt(0) !== '/') s = (cwd === '/' ? '' : cwd) + '/' + s;
    const out = [];
    for (const seg of s.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') { out.pop(); continue; }
      out.push(seg);
    }
    return '/' + out.join('/');
  }

  /** 内置文件内容（用户没改过时用）；返回 null 表示不存在 */
  function fsBuiltin(dev, path) {
    const zone = dev.dnsZone || 'lab.cn';
    const Z = zone + '.zone';
    const n = hostNet(dev);
    const maskText = n.mask == null ? '255.255.255.0' : E.prefixToMask(n.mask);

    if (path === '/var/named/' + Z) return linuxZoneFile(dev, zone).join('\n');
    if (path === '/etc/named.conf') {
      return [
        'options {',
        '        listen-on port 53 { any; };',
        '        directory       "/var/named";',
        '        allow-query     { any; };',
        '};',
        'zone "' + zone + '" IN {',
        '        type master;',
        '        file "/var/named/' + Z + '";',
        '};'
      ].join('\n');
    }
    if (path === '/etc/httpd/conf/httpd.conf') {
      return [
        'ServerRoot "/etc/httpd"',
        'Listen 80',
        'ServerName www.' + zone + ':80',
        'DocumentRoot "' + (dev.httpRoot || '/var/www/html') + '"',
        '<Directory "' + (dev.httpRoot || '/var/www/html') + '">',
        '    Require all granted',
        '</Directory>'
      ].join('\n');
    }
    if (path === '/etc/vsftpd/vsftpd.conf') {
      return ['anonymous_enable=NO', 'local_enable=YES', 'write_enable=YES', 'local_root=/var/ftp', 'chroot_local_user=YES'].join('\n');
    }
    if (path === '/etc/hosts') {
      return ['127.0.0.1   localhost localhost.localdomain', `${n.ip || '127.0.0.1'}   ${dev.hostname.toLowerCase()}.${zone} ${dev.hostname.toLowerCase()}`, ''].join('\n');
    }
    if (path === '/etc/resolv.conf') {
      return ['# Generated by NetworkManager', 'search ' + zone, 'nameserver ' + (n.dns || '192.168.1.100')].join('\n');
    }
    if (path === '/etc/passwd') {
      return [
        'root:x:0:0:root:/root:/bin/bash',
        'bin:x:1:1:bin:/bin:/sbin/nologin',
        'daemon:x:2:2:daemon:/sbin:/sbin/nologin',
        'apache:x:48:48:Apache:/usr/share/httpd:/sbin/nologin',
        'named:x:25:25:Named:/var/named:/sbin/nologin',
        'ftp:x:14:50:FTP User:/var/ftp:/sbin/nologin'
      ].join('\n');
    }
    if (path === '/etc/sysconfig/network-scripts/ifcfg-eth0') {
      return [
        'TYPE=Ethernet',
        'BOOTPROTO=none',
        'NAME=eth0',
        'DEVICE=eth0',
        'ONBOOT=yes',
        'IPADDR=' + (n.ip || ''),
        'PREFIX=' + (n.mask == null ? '' : n.mask),
        'NETMASK=' + maskText,
        'GATEWAY=' + (n.gw || ''),
        'DNS1=' + (n.dns || '')
      ].join('\n');
    }
    if (path === '/etc/dhcp/dhcpd.conf') {
      const pool = (dev.dhcp && dev.dhcp.pools && dev.dhcp.pools[0]) || null;
      if (!pool) return '# 还没有配置地址池（本模拟器用 ip pool 命令配，或在这里手写）';
      return [
        'default-lease-time 86400;',
        'max-lease-time 172800;',
        'authoritative;',
        'subnet ' + pool.network + ' netmask ' + E.prefixToMask(pool.mask) + ' {',
        '  range ' + (pool.start || '') + ' ' + (pool.end || '') + ';',
        '  option routers ' + (pool.gateway || '') + ';',
        '  option domain-name-servers ' + (pool.dns || '') + ';',
        '}'
      ].join('\n');
    }
    if (path === '/var/www/html/index.html') {
      return [
        '<html><head><title>' + dev.hostname + '</title></head>',
        '<body><h1>It works!</h1>',
        '<p>' + dev.hostname + ' 的默认主页（模拟页面）。</p></body></html>'
      ].join('\n');
    }
    if (path === '/var/www/lab/index.html') {
      return [
        '<html><head><title>Network Lab</title></head>',
        '<body><h1>网络实验室主页</h1>',
        '<p>这个页面在 /var/www/lab 目录下 —— 把 httpd.conf 的 DocumentRoot 指过来就能看到它。</p>',
        '</body></html>'
      ].join('\n');
    }
    if (path === '/var/log/httpd/access_log') {
      // 真的会增长：主机上每 http get 一次就多一行（NCSA 通用日志格式，跟真机 access_log 一个样子）
      const logs = dev.httpLogs || [];
      if (!logs.length) {
        return '# 还没有访问记录 —— 在主机上 http get 一次，再回来看这个文件';
      }
      return logs.join('\n');
    }
    if (path === '/var/log/httpd/error_log') {
      if (!(dev.services && dev.services.http)) {
        return '[notice] httpd 没有运行（systemctl start httpd 之后才会有启动记录）';
      }
      return [
        '[Sun Nov 13 20:00:00.123456 2026] [mpm_prefork:notice] [pid 1288] AH00163: Apache/2.4.6 (CentOS) configured -- resuming normal operations',
        '[Sun Nov 13 20:00:00.123470 2026] [core:notice] [pid 1288] AH00094: Command line: \'/usr/sbin/httpd -D FOREGROUND\''
      ].join('\n');
    }
    if (path === '/var/log/messages') {
      return [
        'Nov 13 20:00:01 ' + dev.hostname.toLowerCase() + ' systemd: Started Session 1 of user root.',
        'Nov 13 20:00:02 ' + dev.hostname.toLowerCase() + ' NetworkManager: <info> device eth0 state change',
        'Nov 13 20:00:05 ' + dev.hostname.toLowerCase() + ' systemd: ' + (dev.services && dev.services.dns ? 'Started Berkeley Internet Name Domain (DNS).' : 'Starting Berkeley Internet Name Domain (DNS)...')
      ].join('\n');
    }
    if (path === '/var/log/secure') {
      return [
        'Nov 13 20:00:03 ' + dev.hostname.toLowerCase() + ' sshd[1024]: Server listening on 0.0.0.0 port 22.',
        'Nov 13 20:01:11 ' + dev.hostname.toLowerCase() + ' sshd[1102]: Accepted password for root from ' + (n.gw || '192.168.1.1') + ' port 51234 ssh2'
      ].join('\n');
    }
    if (path === '/root/.bash_history') {
      const hist = (dev.cmdHistory || []).slice(-20);
      if (!hist.length) return '# 还没有历史命令';
      return hist.join('\n');
    }
    return null;
  }

  /** 读文件：用户改过的优先，否则用渲染结果 */
  function fsRead(dev, path) {
    if (dev.fs && dev.fs.files && dev.fs.files[path] != null) return dev.fs.files[path];
    return fsBuiltin(dev, path);
  }

  /** 文件大小（字节，粗略按字符算） */
  function fsSize(dev, path) {
    const c = fsRead(dev, path);
    return c == null ? 0 : c.length;
  }

  /** 权限位 → ls -l 的 9 字符（chmod 改过的用 dev.fs.modes） */
  function fsModeStr(dev, path, isDir) {
    const m = (dev.fs && dev.fs.modes && dev.fs.modes[path]) || (isDir ? '755' : '644');
    const conv = (d) => {
      const n = parseInt(d, 10) || 0;
      return (n & 4 ? 'r' : '-') + (n & 2 ? 'w' : '-') + (n & 1 ? 'x' : '-');
    };
    return (isDir ? 'd' : '-') + conv(m[0]) + conv(m[1]) + conv(m[2]) + '.';
  }

  /** ls：返回行数组 */
  function fsList(dev, dir, long, showAll) {
    const lay = fsLayout(dev)[dir];
    if (!lay) return null;
    const names = [];
    for (const d of lay.dirs || []) names.push({ name: d, dir: true });
    for (const f of lay.files || []) names.push({ name: f, dir: false });
    const list = showAll ? names : names.filter((x) => x.name.charAt(0) !== '.');
    if (!long) {
      if (!list.length) return [];
      // 简版 ls：多个名字排成几列（终端宽度按 80 估算）
      const cols = 4;
      const out = [];
      for (let i = 0; i < list.length; i += cols) {
        out.push(list.slice(i, i + cols).map((x) => x.name).join('  '));
      }
      return out;
    }
    const lines = ['total ' + list.length * 4];
    for (const x of list) {
      const full = (dir === '/' ? '' : dir) + '/' + x.name;
      const mode = fsModeStr(dev, full, x.dir);
      const size = x.dir ? 4096 : fsSize(dev, full);
      lines.push(
        `${mode} ${x.dir ? '2' : '1'} root root ${String(size).padStart(6)} Nov 13 20:00 ${x.name}`
      );
    }
    return lines;
  }

  function linuxCat(dev, file) {
    const f = String(file || '').trim();
    if (!f) return ['// 用法：cat /etc/named.conf —— 不知道有哪些文件就先 ls'];
    const p = fsNormalize(dev, f);
    if (fsLayout(dev)[p]) return [`cat: ${f}: Is a directory`];
    const c = fsRead(dev, p);
    if (c == null) return [`cat: ${f}: No such file or directory`];
    return c.split('\n');
  }

  /** head / tail：-n N 或 -N 形式 */
  function linuxHeadTail(dev, args, tail) {
    let n = 10;
    let file = null;
    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a === '-n') { n = parseInt(args[++i], 10) || 10; continue; }
      if (/^-\d+$/.test(a)) { n = parseInt(a.slice(1), 10) || 10; continue; }
      if (!file) file = a;
    }
    if (!file) return [`// 用法：${tail ? 'tail' : 'head'} [-n N] <文件>`];
    const p = fsNormalize(dev, file);
    const c = fsRead(dev, p);
    if (c == null) return [`${tail ? 'tail' : 'head'}: cannot open '${file}' for reading: No such file or directory`];
    const lines = c.split('\n');
    return tail ? lines.slice(-n) : lines.slice(0, n);
  }

  /** grep pattern file（暂不支持正则里的花活，用子串/简单正则） */
  function linuxGrep(dev, args) {
    if (!args[1] || !args[2]) return ['// 用法：grep <关键字> <文件>'];
    const pat = args[1];
    const file = args[2];
    const p = fsNormalize(dev, file);
    const c = fsRead(dev, p);
    if (c == null) return [`grep: ${file}: No such file or directory`];
    let re = null;
    try { re = new RegExp(pat, 'i'); } catch (e) { re = null; }
    const hit = c.split('\n').filter((l) => (re ? re.test(l) : l.indexOf(pat) >= 0));
    return hit;
  }

  /* ---------------- 行模式 vi ----------------
   * 真 vi 是全屏字符编辑器，浏览器终端里做那一套成本高、收益低（还要处理光标、翻页、模式切换）。
   * 这里给一个 ex 行命令版本：能看、能改、能存，学生「改配置文件」这个动作是完整的。
   * ------------------------------------------------------------------ */

  function viOpen(dev, file) {
    if (!file) return ['// 用法：vi /var/named/lab.cn.zone —— 要先知道文件在哪，用 ls 找'];
    const p = fsNormalize(dev, file);
    const c = fsRead(dev, p);
    if (c == null) return [`vi: ${file}: No such file or directory（本模拟器只能编辑已存在的文件）`];
    const lines = c.split('\n');
    dev.fs.editing = { path: p, lines };
    return [
      `"${p}" ${lines.length}L`,
      '-- 行模式编辑（模拟器简化）：:p 看全文 | :3 看第3行 | :3c 新内容 替换该行 | :3d 删该行 | :a 内容 末尾追加 --',
      '-- :s/旧/新/ 替换一处，:%s/旧/新/g 全文替换 | :w 保存 | :q 退出 | :wq 保存并退出 --'
    ];
  }

  function viSave(dev) {
    const ed = dev.fs.editing;
    if (!ed) return ['E32: No file name'];
    dev.fs.files[ed.path] = ed.lines.join('\n');
    const isZone = /\.zone$/.test(ed.path);
    const isHttpd = /httpd\.conf$/.test(ed.path);
    // 只有「需要 restart 才生效」的两类文件才记 dirty（dirty = 改了但服务还没重新载入）
    if (isZone || isHttpd) dev.fs.dirty[ed.path] = true;
    // 站点目录里的文件（/var/www/...）是 httpd 直接读盘的静态文件 —— 改完不用重启，
    // 这跟「改配置文件必须 restart」正好是一对，值得让学生自己对比一次。
    const isWeb = /^\/var\/www\//.test(ed.path) && !isHttpd;
    if (isWeb) {
      return [
        `"${ed.path}" ${ed.lines.length}L written`,
        '// 已写入。这是站点里的静态文件，httpd 直接从磁盘读 —— 不用重启服务，',
        '// 在主机上再 http get 一次就能看到新内容（对比：改 httpd.conf 才要 systemctl restart httpd）'
      ];
    }
    if (!isZone && !isHttpd) {
      return [`"${ed.path}" ${ed.lines.length}L written`, '// 已写入。这个文件在本模拟器里只用于查看，不会影响服务行为（真正生效的是 zone 文件、httpd.conf 与 /var/www 下的页面）'];
    }
    return [
      `"${ed.path}" ${ed.lines.length}L written`,
      `// 已写入文件。要让服务用上新配置：systemctl restart ${isZone ? 'named' : 'httpd'}`
    ];
  }

  function viCommand(dev, line) {
    const ed = dev.fs.editing;
    if (!ed) return [];
    const s = String(line == null ? '' : line).trim();
    if (!s) return [];
    if (s.charAt(0) !== ':') {
      return [`E492: Not an editor command: ${s}`, '// 提示：这里用 : 开头的行命令，输入 :p 看全文、:wq 保存退出。'];
    }
    const body = s.slice(1).trim();
    if (!body) return [];

    if (body === 'p' || body === 'n') {
      return ed.lines.map((l, i) => `${String(i + 1).padStart(3)}  ${l}`);
    }
    if (/^\d+$/.test(body)) {
      const n = parseInt(body, 10);
      if (n < 1 || n > ed.lines.length) return ['E16: Invalid range'];
      return [`${String(n).padStart(3)}  ${ed.lines[n - 1]}`];
    }
    const mDel = /^(\d+)d$/.exec(body);
    if (mDel) {
      const n = parseInt(mDel[1], 10);
      if (n < 1 || n > ed.lines.length) return ['E16: Invalid range'];
      ed.lines.splice(n - 1, 1);
      return [`"${ed.path}" ${ed.lines.length}L`];
    }
    const mChg = /^(\d+)c\s+(.*)$/.exec(body);
    if (mChg) {
      const n = parseInt(mChg[1], 10);
      if (n < 1 || n > ed.lines.length) return ['E16: Invalid range'];
      ed.lines[n - 1] = mChg[2];
      return [`"${ed.path}" ${ed.lines.length}L`];
    }
    if (body.charAt(0) === 'a') {
      ed.lines.push(body.slice(1).trim());
      return [`"${ed.path}" ${ed.lines.length}L`];
    }
    if (body.indexOf('s/') === 0 || body.indexOf('%s/') === 0) {
      const all = body.charAt(0) === '%';
      const parts = body.replace(/^%?s\//, '').split('/');
      if (parts.length < 2) return ['E486: Pattern not found'];
      const from = parts[0];
      const to = parts[1];
      let hit = 0;
      for (let i = 0; i < ed.lines.length; i++) {
        if (ed.lines[i].indexOf(from) < 0) continue;
        ed.lines[i] = ed.lines[i].split(from).join(to);
        hit++;
        if (!all) break;
      }
      return hit ? [`${hit} substitution(s)`] : ['E486: Pattern not found'];
    }
    if (body === 'w') return viSave(dev);
    if (body === 'wq' || body === 'x') {
      const r = viSave(dev);
      dev.fs.editing = null;
      return r.concat(['-- 已退出编辑 --']);
    }
    if (body === 'q') {
      dev.fs.editing = null;
      return ['-- 已退出编辑（未保存的修改已丢弃）--'];
    }
    if (body === 'q!') {
      dev.fs.editing = null;
      return ['-- 已退出编辑（放弃修改）--'];
    }
    return [`E492: Not an editor command: ${body}`];
  }

  /** 把 zone 文件里改过的 A 记录同步到解析数据（restart named 时调用） */
  function applyZoneFile(dev) {
    const zone = dev.dnsZone || 'lab.cn';
    const p = '/var/named/' + zone + '.zone';
    if (!dev.fs || !dev.fs.dirty || !dev.fs.dirty[p]) return null;
    const content = dev.fs.files[p] || '';
    const recs = [];
    for (const line of content.split('\n')) {
      const t = line.trim();
      if (!t || t.charAt(0) === ';' || t.charAt(0) === '(') continue;
      const m = /^(\S+)\s+IN\s+A\s+(\d+\.\d+\.\d+\.\d+)\s*$/i.exec(t);
      if (!m) continue;
      const host = m[1];
      recs.push({ name: host.indexOf('.') >= 0 ? host : `${host}.${zone}`, ip: m[2] });
    }
    dev.dnsRecords = recs;
    dev.fs.dirty[p] = false;
    return recs.length;
  }

  /** 把 httpd.conf 里的 DocumentRoot 同步到服务（restart httpd 时调用） */
  function applyHttpdConf(dev) {
    const p = '/etc/httpd/conf/httpd.conf';
    if (!dev.fs || !dev.fs.dirty || !dev.fs.dirty[p]) return null;
    const content = dev.fs.files[p] || '';
    const m = /^\s*DocumentRoot\s+"?([^"\n]+)"?/mi.exec(content);
    if (m) dev.httpRoot = m[1].trim();
    dev.fs.dirty[p] = false;
    return dev.httpRoot;
  }

  /** echo "www IN A 1.2.3.4" >> /var/named/lab.cn.zone */
  function linuxEchoAppend(dev, args) {
    const text = args.slice(1, -2).join(' ').replace(/^["']|["']$/g, '');
    const file = args[args.length - 1];
    if (!/>>/.test(args[args.length - 2] || '')) {
      return ['// 追加记录请用：echo "www IN A 192.168.1.100" >> /var/named/lab.cn.zone'];
    }
    if (!/\.zone$/.test(file)) return ['// 目前只支持追加到 zone 文件'];
    const m = /^\s*(\S+)\s+IN\s+A\s+(\d+\.\d+\.\d+\.\d+)\s*$/i.exec(text);
    if (!m || !E.isValidIp(m[2])) {
      return ['// 记录格式应为：<主机名> IN A <IP>，例如 echo "www IN A 192.168.1.100" >> /var/named/lab.cn.zone'];
    }
    const zone = file.split('/').pop().replace('.zone', '');
    const fqdn = m[1].indexOf('.') >= 0 ? m[1] : `${m[1]}.${zone}`;
    // 走文件系统：追加到 zone 文件本身（与 vi 编辑同一份数据），restart named 才生效
    const p = fsNormalize(dev, file);
    const cur = fsRead(dev, p);
    if (cur == null) return [`// ${file}: No such file or directory`];
    const line = `${m[1]}${' '.repeat(Math.max(1, 8 - m[1].length))}IN      A       ${m[2]}`;
    dev.fs.files[p] = cur.replace(/\s*$/, '') + '\n' + line;
    dev.fs.dirty[p] = true;
    return [`// 已写入 ${file}（记录 ${fqdn} → ${m[2]}）。执行 systemctl restart named 后生效`];
  }

  /* ---------------- 常用运维命令 ----------------
   * 都是只读的"看一眼"命令，但内容跟服务状态联动：
   * 服务没起来，netstat 就没有那个端口、ps 里也没有那个进程 —— 这是排查的基本功。
   * ------------------------------------------------------------------ */

  const PKG = { http: ['httpd', '2.4.6-97'], dns: ['bind', '9.11.4-26'], ftp: ['vsftpd', '3.0.2-29'], dhcp: ['dhcp', '4.2.5-82'] };

  function linuxPs(dev) {
    const lines = [
      'USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND',
      'root         1  0.0  0.2 128164  6824 ?        Ss   20:00   0:01 /usr/lib/systemd/systemd --switched-root',
      'root       824  0.0  0.0  55512  1876 ?        Ss   20:00   0:00 /usr/sbin/sshd -D',
      'root       900  0.0  0.0      0     0 ?        S    20:00   0:00 [kworker/0:1]'
    ];
    if (dev.services && dev.services.dns) lines.push('named     1290  0.0  0.6 158420 24812 ?        Ssl  20:05   0:00 /usr/sbin/named -u named');
    if (dev.services && dev.services.http) lines.push('apache    1352  0.0  0.4 224680 16420 ?        S    20:06   0:00 /usr/sbin/httpd -DFOREGROUND');
    if (dev.services && dev.services.ftp) lines.push('root      1401  0.0  0.1  53216  2048 ?        Ss   20:06   0:00 /usr/sbin/vsftpd /etc/vsftpd/vsftpd.conf');
    return lines;
  }

  function linuxNetstat(dev) {
    const lines = [
      'Active Internet connections (only servers)',
      'Proto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program name'
    ];
    lines.push('tcp        0      0 0.0.0.0:22              0.0.0.0:*               LISTEN      824/sshd');
    if (dev.services && dev.services.ftp) lines.push('tcp        0      0 0.0.0.0:21              0.0.0.0:*               LISTEN      1401/vsftpd');
    if (dev.services && dev.services.http) lines.push('tcp        0      0 0.0.0.0:80              0.0.0.0:*               LISTEN      1352/httpd');
    if (dev.services && dev.services.dns) lines.push('udp        0      0 0.0.0.0:53              0.0.0.0:*                           1290/named');
    if (!(dev.services && (dev.services.http || dev.services.dns || dev.services.ftp))) {
      lines.push('// 除了 sshd 的 22 端口，没有别的服务在监听 —— 服务没启动');
    }
    return lines;
  }

  function linuxDf() {
    return [
      'Filesystem      Size  Used Avail Use% Mounted on',
      '/dev/sda3        50G  8.2G   39G  18% /',
      '/dev/sda1       976M  126M  783M  14% /boot',
      'tmpfs           1.9G     0  1.9G   0% /dev/shm'
    ];
  }

  function linuxFree() {
    return [
      '              total        used        free      shared  buff/cache   available',
      'Mem:           3.8G        1.1G        1.2G         16M        1.5G        2.4G',
      'Swap:          4.0G          0B        4.0G'
    ];
  }

  function linuxRpm(dev) {
    const lines = ['bash-4.2.46-34.el7.x86_64', 'kernel-3.10.0-1160.el7.x86_64', 'openssh-server-7.4p1-21.el7.x86_64'];
    for (const k of ['http', 'dns', 'ftp', 'dhcp']) {
      if (dev.services && dev.services[k]) {
        lines.push(`${PKG[k][0]}-${PKG[k][1]}.x86_64`);
      }
    }
    lines.push('// 提示：rpm -qa 列的是整机已安装的包；装了包 ≠ 服务在跑，还要 systemctl start');
    return lines;
  }

  /** 两台系统的命令分派；未命中返回 null，交给下面的通用命令 */
  function osCommands(dev, cmd, args) {
    const os = hostOs(dev);

    // 查看 / 切换系统（模拟器专用，真机不能这样切）
    if (cmd === 'os') {
      const want = String(args[1] || '').toLowerCase();
      if (!want) {
        return {
          lines: [
            `当前系统：${os === 'linux' ? 'Linux（CentOS 7 风格）' : 'Windows Server'}`,
            '// 切换：os linux / os windows（这是模拟器的便利命令，真机需要重装系统）'
          ]
        };
      }
      if (want !== 'linux' && want !== 'windows') return errWrong(args[1]);
      dev.os = want;
      return { lines: [`已切换为 ${want === 'linux' ? 'Linux' : 'Windows'} —— 命令、配置文件与提示符都会跟着变。`] };
    }

    if (os === 'windows') {
      if (cmd === 'ipconfig') return { lines: winIpconfig(dev, args.indexOf('/all') > 0) };
      if (cmd === 'net') {
        const act = String(args[1] || '').toLowerCase();
        if (act === 'start') return { lines: winNetStart(dev, args[2]) };
        if (act === 'stop') return { lines: winNetStop(dev, args[2]) };
        return { lines: ['// 用法：net start [服务名] / net stop 服务名'] };
      }
      if (cmd === 'dnscmd') return { lines: winDnsCmd(dev, args) };
      if (cmd === 'nslookup') {
        if (!args[1]) return { lines: ['// 用法：nslookup www.lab.cn'] };
        const r = E.resolveName(dev, args[1]);
        if (r.error) return { lines: ['服务器:  UnKnown', 'Address:  192.168.1.100', '', '*** ' + r.error] };
        return {
          lines: [
            `服务器:  ${r.server.hostname}`,
            `Address:  ${r.server.ports[0] && r.server.ports[0].ip}`,
            '',
            `名称:    ${args[1]}`,
            `Address:  ${r.ip}`
          ]
        };
      }
      return null;
    }

    // Linux
    if (cmd === 'ip') {
      const sub = String(args[1] || '').toLowerCase();
      if (!sub || sub === 'addr' || sub === 'a' || sub === 'address') return { lines: linuxIfconfig(dev) };
      if (sub === 'route' || sub === 'r') {
        return {
          lines: [
            'default via ' + (hostNet(dev).gw || '192.168.1.1') + ' dev eth0 proto static metric 100',
            '192.168.1.0/24 dev eth0 proto kernel scope link src ' + (hostNet(dev).ip || '-')
          ]
        };
      }
      if (E.isValidIp(args[1])) {
        return [
          '// Linux 下没有 `ip 地址 掩码 网关` 这种写法 —— 那是本模拟器给 PC 用的快捷命令。',
          '// 真机是改 /etc/sysconfig/network-scripts/ifcfg-eth0，然后 systemctl restart network。'
        ];
      }
      return { lines: ['bash: ip: 本模拟器支持的子命令有 addr / route'] };
    }
    if (cmd === 'ifconfig') {
      return { lines: linuxIfconfig(dev) };
    }
    if (cmd === 'ls' || cmd === 'll' || cmd === 'dir') {
      const long = cmd === 'll' || args.some((a) => /^-[a-zA-Z]*l/.test(a));
      const all = args.some((a) => /^-[a-zA-Z]*a/.test(a));
      const target = args.slice(1).find((a) => a && a.charAt(0) !== '-') || dev.fs.cwd;
      const p = fsNormalize(dev, target);
      if (fsLayout(dev)[p]) {
        return { lines: fsList(dev, p, long, all) || [] };
      }
      // 目标是个文件：ls 只回显文件名
      if (fsRead(dev, p) != null) {
        const nm = target.split('/').pop();
        return { lines: [long ? `${fsModeStr(dev, p, false)} 1 root root ${String(fsSize(dev, p)).padStart(6)} Nov 13 20:00 ${nm}` : nm] };
      }
      return { lines: [`ls: cannot access '${target}': No such file or directory`] };
    }
    if (cmd === 'cd') {
      const p = fsNormalize(dev, args[1] || '/root');
      if (!fsLayout(dev)[p]) {
        const why = fsRead(dev, p) != null ? 'Not a directory' : 'No such file or directory';
        return { lines: [`cd: ${args[1] || ''}: ${why}`] };
      }
      dev.fs.cwd = p;
      return { lines: [] };
    }
    if (cmd === 'pwd') return { lines: [dev.fs.cwd] };
    if (cmd === 'head' || cmd === 'tail') return { lines: linuxHeadTail(dev, args, cmd === 'tail') };
    if (cmd === 'grep') return { lines: linuxGrep(dev, args) };
    if (cmd === 'systemctl') {
      return { lines: linuxSystemctl(dev, args[1], args[2]) };
    }
    if (cmd === 'cat') return { lines: linuxCat(dev, args[1]) };
    if (cmd === 'vi' || cmd === 'vim') return { lines: viOpen(dev, args[1]) };
    if (cmd === 'echo') return { lines: linuxEchoAppend(dev, args) };
    if (cmd === 'ps') return { lines: linuxPs(dev) };
    if (cmd === 'top') {
      return {
        lines: [
          'top - 20:10:01 up  1:20,  1 user,  load average: 0.00, 0.01, 0.05',
          'Tasks: 128 total,   1 running, 127 sleeping,   0 stopped,   0 zombie',
          '%Cpu(s):  0.3 us,  0.2 sy,  0.0 ni, 99.5 id',
          'MiB Mem :   3891.4 total,   1228.6 free,   1126.4 used,   1536.4 buff/cache',
          '',
          '  PID USER      PR  NI    VIRT    RES  %CPU  %MEM     TIME+ COMMAND',
          '    1 root      20   0  128164   6824   0.0   0.2   0:01.12 systemd',
          ...(dev.services && dev.services.dns ? [' 1290 named     20   0  158420  24812   0.0   0.6   0:00.21 named'] : []),
          ...(dev.services && dev.services.http ? [' 1352 apache    20   0  224680  16420   0.0   0.4   0:00.08 httpd'] : [])
        ]
      };
    }
    if (cmd === 'df') return { lines: linuxDf() };
    if (cmd === 'free') return { lines: linuxFree() };
    if (cmd === 'netstat' || cmd === 'ss') return { lines: linuxNetstat(dev) };
    if (cmd === 'rpm') return { lines: linuxRpm(dev) };
    if (cmd === 'uname') {
      return { lines: [`Linux ${String(dev.hostname).toLowerCase()} 3.10.0-1160.el7.x86_64 #1 SMP x86_64 x86_64 x86_64 GNU/Linux`] };
    }
    if (cmd === 'whoami') return { lines: ['root'] };
    if (cmd === 'id') return { lines: ['uid=0(root) gid=0(root) groups=0(root) context=unconfined_u:unconfined_r:unconfined_t:s0-s0:c0.c1023'] };
    if (cmd === 'hostname') return { lines: [`${String(dev.hostname).toLowerCase()}.${dev.dnsZone || 'lab.cn'}`] };
    if (cmd === 'date') return { lines: [new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-') + ' CST'] };
    if (cmd === 'uptime') return { lines: [' 20:10:01 up  1:20,  1 user,  load average: 0.00, 0.01, 0.05'] };
    if (cmd === 'history') {
      const h = dev.cmdHistory || [];
      if (!h.length) return { lines: ['// 还没有历史命令'] };
      return { lines: h.map((c, i) => `${String(i + 1).padStart(4)}  ${c}`) };
    }
    if (cmd === 'chmod') {
      const mode = String(args[1] || '');
      const file = args[2];
      if (!/^[0-7]{3,4}$/.test(mode) || !file) {
        return ['// 用法：chmod 644 /etc/named.conf —— 三位八进制（u/g/o 各一位）'];
      }
      const p = fsNormalize(dev, file);
      if (fsRead(dev, p) == null) return [`chmod: cannot access '${file}': No such file or directory`];
      if (!dev.fs.modes) dev.fs.modes = {};
      dev.fs.modes[p] = mode.slice(-3);
      return [`// 权限改为 ${mode.slice(-3)}（ls -l 能看到变化）。你现在是 root，权限位不影响自己读写。`];
    }
    if (cmd === 'nslookup') {
      if (!args[1]) return { lines: ['// 用法：nslookup www.lab.cn'] };
      const r = E.resolveName(dev, args[1]);
      if (r.error) return { lines: ['Server:         192.168.1.100', 'Address:        192.168.1.100#53', '', '** server can\'t find ' + args[1] + ': ' + r.error] };
      return {
        lines: [
          'Server:         ' + (r.server.ports[0] ? r.server.ports[0].ip : '192.168.1.100'),
          'Address:        ' + (r.server.ports[0] ? r.server.ports[0].ip : '192.168.1.100') + '#53',
          '',
          'Name:   ' + args[1],
          'Address: ' + r.ip
        ]
      };
    }
    return null;
  }

  /** 服务器面板命令：三个服务开关 + DNS 记录维护 */
  function serverCommands(dev, cmd, args) {
    const svc = dev.services || (dev.services = { http: false, dns: false, ftp: false });
    const sub = String(args[1] || '').toLowerCase();
    const on = String(args[2] || '').toLowerCase();
    const toggle = (key, name) => {
      if (on !== 'enable' && on !== 'disable') return errIncomplete(`${cmd} ${name}`);
      svc[key] = on === 'enable';
      return { lines: [] };
    };
    if (cmd === 'http' && sub === 'server') return toggle('http', 'server');
    if (cmd === 'dns' && sub === 'server') return toggle('dns', 'server');
    if (cmd === 'ftp' && sub === 'server') return toggle('ftp', 'server');
    if (cmd === 'dns') {
      if (sub === 'add') {
        if (!args[2] || !E.isValidIp(args[3])) return errWrong('dns add');
        dev.dnsRecords = (dev.dnsRecords || []).filter((r) => r.name !== args[2]);
        dev.dnsRecords.push({ name: args[2], ip: args[3] });
        return { lines: [] };
      }
      if (sub === 'delete' || sub === 'del') {
        if (!args[2]) return errIncomplete('dns delete');
        dev.dnsRecords = (dev.dnsRecords || []).filter((r) => r.name !== args[2]);
        return { lines: [] };
      }
    }
    if (cmd === 'display' && sub === 'server') return { lines: serverStatusLines(dev) };
    return null;
  }

  function serverStatusLines(dev) {
    const svc = dev.services || {};
    const p = dev.ports[0] || {};
    const ok = (v) => (v ? 'enabled' : 'disabled');
    const lines = [
      `Hostname     : ${dev.hostname}`,
      `OS           : ${dev.os === 'linux' ? 'Linux (CentOS 7)' : 'Windows Server'}`,
      `IP address   : ${p.ip ? p.ip + '/' + p.mask : '未配置'}`,
      `Gateway      : ${p.gateway || '未配置'}`,
      `HTTP server  : ${ok(svc.http)}`,
      `DNS server   : ${ok(svc.dns)}`,
      `FTP server   : ${ok(svc.ftp)}`
    ];
    if ((dev.dnsRecords || []).length) {
      lines.push('DNS records  :');
      for (const r of dev.dnsRecords) lines.push(`  ${padEnd(r.name, 22)} -> ${r.ip}`);
    } else {
      lines.push('DNS records  : 无');
    }
    return lines;
  }
