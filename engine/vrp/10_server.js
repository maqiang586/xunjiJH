/* 华为命令行 · 服务器（Server） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ======================= 服务器（Server） ======================= */

  /* ---------------- 服务器操作系统：Windows / Linux ----------------
   * 真机上这两个系统的服务配置方式完全不同，而软考《网络工程师》恰好两套都考：
   *   Windows：图形界面 + net start / dnscmd / ipconfig
   *   Linux  ：systemctl + 配置文件（named.conf、zone 文件、httpd.conf）
   * 这里用同一份数据（services / dnsRecords）配两套「外壳」，让学生看到两种系统的差别。
   * ----------------------------------------------------------------- */
  const SVC_NAMES = {
    windows: { http: 'w3svc', dns: 'dns', ftp: 'msftpsvc' },
    linux: { http: 'httpd', dns: 'named', ftp: 'vsftpd' }
  };

  const hostOs = (dev) => (dev.os === 'linux' ? 'linux' : 'windows');

  /** 服务名（w3svc / httpd …）→ 内部键（http / dns / ftp） */
  function svcKeyOf(dev, name) {
    const n = String(name || '').toLowerCase();
    const map = SVC_NAMES[hostOs(dev)];
    for (const k of ['http', 'dns', 'ftp']) if (map[k] === n) return k;
    return null;
  }

  function hostNet(dev) {
    const p = (dev.ports || [])[0] || {};
    return {
      ip: p.ip || null,
      mask: p.mask == null ? null : p.mask,
      maskText: p.mask == null ? null : E.prefixToMask(p.mask),
      gw: p.gateway || null,
      dns: p.dns || null,
      mac: p.mac || '00-0c-29-1a-2b-3c',
      up: !!p.cableId && !p.shutdown
    };
  }
