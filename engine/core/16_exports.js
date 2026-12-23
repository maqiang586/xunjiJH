/* 引擎 · 导出 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 导出 ------------------------------ */

  global.NE = global.NE || {};
  Object.assign(global.NE, {
    // 工具
    uid,
    clone,
    randomMac,
    macOf,
    isValidIp,
    ipToInt,
    intToIp,
    maskToPrefix,
    prefixToMask,
    sameSubnet,
    networkOf,
    wildcardToPrefix,
    isPrivateIp,
    // 数据
    TEMPLATES,
    Net,
    createDevice,
    normalizeDevice,
    // 转发
    l3Interfaces,
    l3Interfaces6,
    ping6,
    isValidIpv6,
    normIpv6,
    sameSubnet6,
    routeLookup6,
    ipv6Neighbors,
    routeLookup,
    portPassesVlan,
    portVlan,
    primaryIp,
    ping,
    traceroute,
    resolveName,
    reach,
    portConfigLines,
    vlanifConfigLines,
    subifConfigLines,
    subifName,
    aclRuleText,
    hasNatConfig,
    // 协议
    recomputeOspf,
    recomputeRip,
    recomputeStp,
    ospfPeerDiag,
    ripPeerDiag,
    routeActive,
    // VRRP
    vrrpIface,
    vrrpIfaceUp,
    vrrpMasterOf,
    vrrpStatus,
    // IPsec
    findIpsecPolicyFor,
    ipsecEgress,
    // DHCP
    findDhcpServer,
    allocateFromPool,
    // 回显
    runningConfig,
    ethTrunks
  });
