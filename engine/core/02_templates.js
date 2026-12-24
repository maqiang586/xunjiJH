/* 引擎 · 设备模板 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 设备模板 ------------------------------ */

  const TEMPLATES = {
    'S5700': {
      key: 'S5700',
      model: 'S5700-28C-EI',
      type: 'switch',
      label: '三层交换机',
      vendor: 'Huawei',
      // 真机 S5700-28C-EI：24 个 10/100/1000Base-T 板载电口（GigabitEthernet0/0/1-24）
      // + 1 个接口插卡槽，插 4 口 GE 光接口卡后是 GigabitEthernet0/1/1-4。
      // ❗第二段是槽位：0/0/x 是板载，0/1/x 是插卡，两者不会重号。
      desc: '24×GE 电口 + 4×GE 光口（插卡）',
      ports: [
        ...Array.from({ length: 24 }, (_, i) => ({ name: `GigabitEthernet0/0/${i + 1}`, kind: 'RJ45' })),
        ...Array.from({ length: 4 }, (_, i) => ({ name: `GigabitEthernet0/1/${i + 1}`, kind: 'SFP' }))
      ]
    },
    'S3700': {
      key: 'S3700',
      model: 'S3700-28TP-EI',
      type: 'switch',
      label: '二层交换机',
      vendor: 'Huawei',
      desc: '24×10/100 电口 + 2×GE Combo + 2×GE 光口',
      l2only: true,
      // 真机 S3700-28TP-EI：24 个 10/100Base-TX 电口（Ethernet0/0/1-24）
      // + 4 个千兆上行口：前 2 个是 **Combo（光电复用）**，后 2 个是纯 SFP 光口
      ports: [
        ...Array.from({ length: 24 }, (_, i) => ({ name: `Ethernet0/0/${i + 1}`, kind: 'RJ45', speed: '100M' })),
        ...Array.from({ length: 2 }, (_, i) => ({ name: `GigabitEthernet0/0/${i + 1}`, kind: 'COMBO', speed: '1G' })),
        ...Array.from({ length: 2 }, (_, i) => ({ name: `GigabitEthernet0/0/${i + 3}`, kind: 'SFP', speed: '1G' }))
      ]
    },
    'AR6121': {
      key: 'AR6121',
      // 真机 NetEngine AR6121E：2×GE Combo WAN + 1×10GE SFP+ WAN + 8×GE 电口 LAN + 1×GE Combo LAN
      // （共 11 个 GE + 1 个 10GE）。Combo 口面板上光、电两个连接器复用，内部只有一个转发通道，二选一工作。
      model: 'AR6121E',
      type: 'router',
      label: '企业路由器',
      vendor: 'Huawei',
      desc: '2×GE Combo WAN + 1×10GE + 9×GE LAN',
      ports: [
        { name: 'GigabitEthernet0/0/0', kind: 'COMBO', role: 'WAN' },
        { name: 'GigabitEthernet0/0/1', kind: 'COMBO', role: 'WAN' },
        { name: '10GE0/0/0', kind: 'SFP', role: 'WAN' },
        ...Array.from({ length: 8 }, (_, i) => ({ name: `GigabitEthernet0/0/${i + 2}`, kind: 'RJ45', role: 'LAN' })),
        { name: 'GigabitEthernet0/0/10', kind: 'COMBO', role: 'LAN' }
      ]
    },
    'PC': {
      key: 'PC',
      model: 'PC',
      type: 'pc',
      label: 'PC 终端',
      vendor: 'PC',
      desc: '1×以太网口',
      ports: [{ name: 'Ethernet0/0/0', kind: 'RJ45' }]
    },
    'Server': {
      key: 'Server',
      model: 'Server',
      type: 'server',
      label: '服务器',
      vendor: 'Server',
      desc: '1×以太网口 · HTTP / DNS / FTP',
      os: 'windows',
      ports: [{ name: 'Ethernet0/0/0', kind: 'RJ45' }]
    },
    'USG6000V': {
      key: 'USG6000V',
      // 真机 USG6000V 是虚拟防火墙，4 个千兆电口 GigabitEthernet1/0/0 ~ 1/0/3（第二段是槽位，固定 1）。
      // ❗出厂时这些接口**不属于任何安全区域**，必须手动 firewall zone xxx + add interface 才会转发 ——
      //   这一点和路由器不同，也是最容易漏的一步。
      model: 'USG6000V',
      type: 'firewall',
      label: '防火墙',
      vendor: 'Huawei',
      desc: '4×GE 电口 · 安全区域 / 安全策略',
      ports: [
        { name: 'GigabitEthernet1/0/0', kind: 'RJ45', role: 'WAN' },
        { name: 'GigabitEthernet1/0/1', kind: 'RJ45', role: 'LAN' },
        { name: 'GigabitEthernet1/0/2', kind: 'RJ45', role: 'LAN' },
        { name: 'GigabitEthernet1/0/3', kind: 'RJ45', role: 'DMZ' }
      ]
    }
  };

  /** 创建端口对象 */
  function makePort(name, kind, mode, extra) {
    return {
      id: uid('p'),
      name,
      kind, // RJ45（电口）| SFP（光口）| COMBO（光电复用）
      mode, // access | trunk | hybrid | routed
      role: (extra && extra.role) || null, // WAN | LAN（路由器固定口的面板角色）
      speed: (extra && extra.speed) || null, // 100M | 1G（display interface 用）
      shutdown: false,
      vlan: 1, // access / hybrid 缺省 VLAN
      allowedVlans: 'all', // trunk 允许的 VLAN：'all' 或 number[]
      ip: null,
      mask: null, // 前缀长度
      desc: '',
      trunkId: null, // 加入的 Eth-Trunk 编号
      stpEdged: false,
      bpduProtect: false,
      portSec: { enabled: false, maxMac: 1 },
      dhcpSelect: false,
      nat: null, // { aclId, addrGroup } —— 接口下的 nat outbound 配置
      natServers: [], // 接口下的 nat server（入向映射）：{ proto, globalIp, globalPort, insideIp, insidePort }
      ipv6: null, // { addr, prefix } / PC 上还有 gw
      cableId: null
    };
  }

  /** 创建一台设备 */
  /**
   * 新建一台设备。
   * opts.os：只对服务器有意义 —— 'windows'（默认）或 'linux'。
   * 从设备库添加时由用户选，实验脚本里也能一行指定。
   */
  function createDevice(key, x, y, opts) {
    const t = TEMPLATES[key];
    if (!t) throw new Error('未知设备型号: ' + key);
    const wantOs = opts && opts.os === 'linux' && t.type === 'server' ? 'linux' : null;
    const isRouted = t.type === 'router' || t.type === 'pc' || t.type === 'server' || t.type === 'firewall';
    const dev = {
      id: uid('d'),
      key: t.key,
      model: t.model,
      type: t.type,
      vendor: t.vendor,
      l2only: !!t.l2only,
      hostname: t.defaultHost || (
        t.type === 'pc' ? 'PC' :
        t.type === 'router' ? 'Router' :
        t.type === 'server' ? 'Server' :
        t.type === 'firewall' ? 'USG' : 'Huawei'),
      x: x == null ? 120 : x,
      y: y == null ? 120 : y,
      ports: t.ports.map((p) => makePort(p.name, p.kind, isRouted ? 'routed' : 'access', p)),
      vlans: [1],
      vlanifs: [],
      // 子接口（单臂路由用）：{ parentPortId, num, vid, ip, mask, enabled, arpBroadcast, desc }
      subifs: [],
      routes: [],
      acl: [],
      aclBindings: [], // { portId | vlanifId, direction, aclId }
      portGroups: [], // 永久端口组：{ name, memberIds:[portId] }
      natAddrGroups: [], // NAT 公网地址池：{ id, sections:[{ index, start, end }] }
      natSessions: [], // NAT 会话表（做地址转换时记录下来，供 display nat session 查看）
      dhcp: { enabled: false, pools: [] },
      ospf: { enabled: false, pid: null, routerId: null, areas: [], ifaces: [] },
      // RIP：version 只影响回显（本模拟器两种版本都按「有类网络 + 跳数」收敛）
      rip: { enabled: false, pid: null, version: 1, networks: [], silent: [] },
      stp: { mode: 'mstp', priority: 32768 }, // 真机缺省 MSTP（VRP / Comware 手册 stp mode 缺省值）
      ipv6Enabled: false, // 系统视图执行 ipv6 之后才为 true（与真机一致）
      // 设备管理：Telnet/SSH 登录 + AAA 本地用户 + VTY 认证
      telnetServer: false,
      sshServer: false,
      aaa: { enabled: false, users: [] },
      vty: { authMode: 'none', protocol: 'all', idleTimeout: 10, password: null },
      staticMac: [],
      netconf: { enabled: false },
      savedConfig: null,
      lastSaved: 0,
      logs: [],
      /* 服务器：对外提供哪些应用层服务 + 本机 DNS 记录（只有 Server 用，其它设备留空即可） */
      services: { http: false, dns: false, ftp: false },
      dnsRecords: [], // { name, ip }
      /* Web 访问日志：每次 http get 成功/404 都记一条，Linux 下可从 /var/log/httpd/access_log 看 */
      httpLogs: [],
      os: wantOs || t.os || 'windows', // 服务器操作系统：windows | linux（决定可用命令与配置文件格式）
      dnsZone: 'lab.cn', // Linux 下 zone 文件名用（/var/named/lab.cn.zone）
      /* 服务器的虚拟文件系统（只在 Linux 模式下用）：
         cwd 当前目录；files 存用户改过的文件内容（覆盖内置渲染结果）；dirty 记录「改了但还没重启服务」 */
      fs: { cwd: '/', files: {}, dirty: {}, modes: {} },
      /* 防火墙：安全区域成员（存接口名，不是 portId —— 区域里记的就是接口名，和 running-config 一致）/
         安全策略 / 会话表。只有 firewall 用，其它设备留空。 */
      zones: { local: [], trust: [], untrust: [], dmz: [] },
      securityPolicies: [], // { name, srcZone, dstZone, action, srcAddr, dstAddr, service, desc }
      fwSessions: [], // { srcIp, dstIp, srcZone, dstZone, policy, service, at }
      vrrp: [], // { vrid, virtualIp, priority, preempt, portId | vlanifId }
      /* IPsec VPN：提议 / IKE 对端 / 策略 / 已建立的 SA（只有路由器与防火墙用） */
      ipsec: { proposals: [], ikePeers: [], policies: [], sas: [] },
      // VLAN 附加信息：{ [vlanId]: { desc, name } }。VLAN 号本身仍存在 vlans 数组里，这里只放可选属性，
      // 避免改动既有引擎逻辑。
      vlanMeta: {},
      // 命令行视图状态。stack 是视图栈，quit 逐级弹栈返回上一级视图，
      // 与真实 VRP 的「一级一级进入、quit 一级一级退出」保持一致。
      cli: {
        view: 'user-view',
        stack: [],
        ifaceId: null,
        ifaceIds: null, // 端口组视图下可能是多个口（interface range / port-group group-member）
        groupName: null, // 永久端口组名，临时端口组为 null
        vlanifId: null,
        vlanId: null,
        trunkId: null,
        poolName: null,
        aclId: null,
        natGroupId: null,
        ospfPid: null,
        areaId: null,
        // 交互式命令的等待状态，例如 save 的 y/n 确认、文件名输入。
        pending: null
      }
    };
    return dev;
  }

  /**
   * 兼容性修复：把从 localStorage 恢复出来的旧版设备对象补齐到当前结构。
   * 旧存档缺 vlanMeta / cli.stack 等字段，直接使用会报错。
   * 特别注意：pending（交互式等待状态）一律清空 —— 存档不能停在"等待输入 y/n"这种中间态。
   */
  function normalizeDevice(dev) {
    if (!dev || typeof dev !== 'object') return dev;
    if (!dev.vlanMeta) dev.vlanMeta = {};
    if (!Array.isArray(dev.vlans)) dev.vlans = [1];
    if (!dev.vlans.includes(1)) dev.vlans.unshift(1);
    for (const k of ['vlanifs', 'subifs', 'routes', 'acl', 'aclBindings', 'staticMac', 'logs', 'portGroups', 'natAddrGroups', 'natSessions', 'httpLogs']) {
      if (!Array.isArray(dev[k])) dev[k] = [];
    }
    /* 服务器 / 防火墙的新字段：老存档和手写导入里没有，补齐后再往下走 */
    if (!dev.services || typeof dev.services !== 'object') dev.services = { http: false, dns: false, ftp: false };
    if (!Array.isArray(dev.dnsRecords)) dev.dnsRecords = [];
    if (!dev.zones || typeof dev.zones !== 'object') dev.zones = { local: [], trust: [], untrust: [], dmz: [] };
    for (const z of ['local', 'trust', 'untrust', 'dmz']) if (!Array.isArray(dev.zones[z])) dev.zones[z] = [];
    if (!Array.isArray(dev.securityPolicies)) dev.securityPolicies = [];
    if (!Array.isArray(dev.fwSessions)) dev.fwSessions = [];
    if (dev.os == null) dev.os = 'windows';
    if (!dev.dnsZone) dev.dnsZone = 'lab.cn';
    if (!dev.fs || typeof dev.fs !== 'object') dev.fs = { cwd: '/', files: {}, dirty: {}, modes: {} };
    if (!dev.fs.cwd) dev.fs.cwd = '/';
    for (const k of ['files', 'dirty', 'modes']) {
      if (!dev.fs[k] || typeof dev.fs[k] !== 'object') dev.fs[k] = {};
    }
    // IPsec 结构补齐（老存档 / 早期实验里没有）
    if (!dev.ipsec || typeof dev.ipsec !== 'object') dev.ipsec = {};
    for (const k of ['proposals', 'ikePeers', 'policies', 'sas']) {
      if (!Array.isArray(dev.ipsec[k])) dev.ipsec[k] = [];
    }
    // VRRP 虚拟路由器组（网关冗余）：每条绑定物理路由口或 Vlanif
    if (!Array.isArray(dev.vrrp)) dev.vrrp = [];
    // 子接口字段补齐（老存档里没有）
    for (const s of dev.subifs) {
      if (s.enabled == null) s.enabled = true;
      if (s.arpBroadcast == null) s.arpBroadcast = false;
      if (s.vid === undefined) s.vid = null;
      if (s.ip === undefined) s.ip = null;
      if (s.mask === undefined) s.mask = null;
      if (s.desc === undefined) s.desc = '';
    }
    if (!dev.dhcp) dev.dhcp = { enabled: false, pools: [], leases: [] };
    if (!Array.isArray(dev.dhcp.pools)) dev.dhcp.pools = [];
    if (!dev.ospf) dev.ospf = { enabled: false, pid: null, routerId: null, areas: [], ifaces: [] };
    if (!Array.isArray(dev.ospf.areas)) dev.ospf.areas = [];
    if (!Array.isArray(dev.ospf.ifaces)) dev.ospf.ifaces = [];
    if (!dev.rip) dev.rip = { enabled: false, pid: null, version: 1, networks: [], silent: [] };
    if (!Array.isArray(dev.rip.networks)) dev.rip.networks = [];
    if (!Array.isArray(dev.rip.silent)) dev.rip.silent = [];
    if (dev.rip.version == null) dev.rip.version = 1;
    if (!dev.stp) dev.stp = { mode: 'mstp', priority: 32768 };
    if (!dev.aaa) dev.aaa = { enabled: false, users: [] };
    if (!Array.isArray(dev.aaa.users)) dev.aaa.users = [];
    if (!dev.vty) dev.vty = { authMode: 'none', protocol: 'all', idleTimeout: 10, password: null };
    if (dev.telnetServer == null) dev.telnetServer = false;
    if (dev.ipv6Enabled == null) dev.ipv6Enabled = false;
    for (const p of dev.ports || []) if (p.ipv6 === undefined) p.ipv6 = null;
    for (const vi of dev.vlanifs || []) if (vi.ipv6 === undefined) vi.ipv6 = null;
    if (dev.sshServer == null) dev.sshServer = false;
    if (!dev.cli || typeof dev.cli !== 'object') dev.cli = {};
    const c = dev.cli;
    if (!Array.isArray(c.stack)) c.stack = [];
    if (!c.view) c.view = 'user-view';
    for (const k of ['ifaceId', 'ifaceIds', 'groupName', 'vlanifId', 'vlanId', 'trunkId', 'poolName', 'aclId', 'natGroupId', 'ospfPid', 'areaId']) {
      if (c[k] === undefined) c[k] = null;
    }
    c.pending = null;
    for (const p of dev.ports || []) {
      if (p.dns === undefined) p.dns = null; // 主机（PC / 服务器）配的 DNS 服务器地址
      if (!p.portSec) p.portSec = { enabled: false, maxMac: 1 };
      if (p.nat === undefined) p.nat = null;
      if (!p.dhcpRelay) p.dhcpRelay = { enabled: false, servers: [] };
      if (!Array.isArray(p.dhcpRelay.servers)) p.dhcpRelay.servers = [];
      if (!Array.isArray(p.natServers)) p.natServers = [];
    }
    for (const vi of dev.vlanifs || []) {
      if (!vi.dhcpRelay) vi.dhcpRelay = { enabled: false, servers: [] };
      if (!Array.isArray(vi.dhcpRelay.servers)) vi.dhcpRelay.servers = [];
    }
    return dev;
  }
