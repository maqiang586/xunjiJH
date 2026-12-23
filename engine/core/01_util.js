/* 引擎 · 工具函数 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 工具函数 ------------------------------ */

  let _seq = 0;
  const uid = (p) => `${p || 'id'}-${(++_seq).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

  const HEX = '0123456789ABCDEF';
  function randomMac() {
    let mac = '50:50:00';
    for (let i = 0; i < 3; i++) mac += ':' + HEX[(Math.random() * 16) | 0] + HEX[(Math.random() * 16) | 0];
    return mac;
  }

  const clone = (o) => JSON.parse(JSON.stringify(o));

  /** 主机类设备（PC / 服务器）：没有路由表，跨网段只靠默认网关，ping 失败也要给主机视角的提示 */
  const isHost = (d) => !!d && (d.type === 'pc' || d.type === 'server');

  /** "255.255.255.0" -> 24 ; "24" -> 24 ; 支持 /24 形式 */
  function maskToPrefix(mask) {
    if (mask == null) return null;
    if (typeof mask === 'number') return mask;
    const s = String(mask).trim();
    if (s.includes('.')) {
      let n = 0;
      for (const oct of s.split('.')) {
        const v = parseInt(oct, 10);
        if (isNaN(v)) return null;
        n += v.toString(2).split('').filter((c) => c === '1').length;
      }
      return n;
    }
    const p = parseInt(s, 10);
    return isNaN(p) ? null : p;
  }

  function prefixToMask(prefix) {
    if (prefix === 0) return '0.0.0.0';
    const n = prefix == null ? 24 : prefix;
    const bits = '1'.repeat(n) + '0'.repeat(32 - n);
    return [0, 8, 16, 24].map((i) => parseInt(bits.slice(i, i + 8), 2)).join('.');
  }

  function isValidIp(ip) {
    if (typeof ip !== 'string') return false;
    const parts = ip.split('.');
    if (parts.length !== 4) return false;
    return parts.every((p) => /^\d{1,3}$/.test(p) && +p >= 0 && +p <= 255);
  }

  function ipToInt(ip) {
    const p = ip.split('.').map(Number);
    return ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
  }

  function intToIp(v) {
    return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.');
  }

  /** 两个 IP 是否在同一网段 */
  function sameSubnet(ipA, prefix, ipB) {
    if (!isValidIp(ipA) || !isValidIp(ipB) || prefix == null) return false;
    if (prefix === 0) return true;
    const m = prefix === 32 ? 0xffffffff : (~((1 << (32 - prefix)) - 1) >>> 0);
    return ((ipToInt(ipA) & m) >>> 0) === ((ipToInt(ipB) & m) >>> 0);
  }

  function networkOf(ip, prefix) {
    if (!isValidIp(ip)) return null;
    if (prefix === 0) return '0.0.0.0';
    const m = prefix === 32 ? 0xffffffff : (~((1 << (32 - prefix)) - 1) >>> 0);
    return intToIp((ipToInt(ip) & m) >>> 0);
  }

  /** 通配符掩码反查前缀长度：0.0.0.255 -> 24 */
  function wildcardToPrefix(wc) {
    if (!isValidIp(wc)) return null;
    const inv = ipToInt(wc);
    const mask = (~inv) >>> 0;
    const bits = mask.toString(2).padStart(32, '0');
    if (!/^1*0*$/.test(bits)) return null;
    return bits.split('').filter((c) => c === '1').length;
  }

  /**
   * 是否是私网（RFC1918 / 保留）地址。
   * 私网地址在公网上不可路由，出公网必须做 NAT —— 转发引擎靠这个判断给出教学提示。
   */
  function isPrivateIp(ip) {
    if (!isValidIp(ip)) return false;
    const n = ipToInt(ip);
    const inNet = (base, bits) => {
      const m = bits === 0 ? 0 : (~((1 << (32 - bits)) - 1) >>> 0);
      return ((n & m) >>> 0) === ((ipToInt(base) & m) >>> 0);
    };
    return (
      inNet('10.0.0.0', 8) ||
      inNet('172.16.0.0', 12) ||
      inNet('192.168.0.0', 16) ||
      inNet('127.0.0.0', 8) ||
      inNet('169.254.0.0', 16)
    );
  }
