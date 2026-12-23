/* 华为命令行 · 帮助提示 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 帮助提示 ------------------------------ */

  const VIEW_LABEL = {
    'user-view': '用户视图',
    'system-view': '系统视图',
    'vlan-view': 'VLAN 视图',
    'interface-view': '接口视图',
    'portgroup-view': '端口组视图',
    'vlanif-view': 'Vlanif 视图',
    'subif-view': '子接口视图',
    'vty-view': 'VTY 用户界面视图',
    'aaa-view': 'AAA 视图',
    'trunk-view': 'Eth-Trunk 视图',
    'pool-view': '地址池视图',
    'acl-view': 'ACL 视图',
    'nat-group-view': 'NAT 地址池视图',
    'ospf-view': 'OSPF 视图',
    'ospf-area-view': 'OSPF 区域视图',
    'rip-view': 'RIP 视图'
  };

  /** 把视图栈拼成"一级一级"的路径，帮学生搞清自己在第几层 */
  function viewChain(dev) {
    const chain = dev.cli.stack.map((f) => VIEW_LABEL[f.view] || f.view);
    chain.push(VIEW_LABEL[dev.cli.view] || dev.cli.view);
    return chain;
  }

  function helpLines(dev) {
    const v = dev.cli.view;
    const chain = viewChain(dev);
    const common = ['', `  ---- 当前视图路径：${chain.join('  ›  ')} ----`];
    if (chain.length > 1) common.push('  ---- quit 回上一级，return 直接回用户视图 ----');
    common.push('', '  ---- 本视图可用命令（模拟器提供）----');
    const map = {
      'user-view': [
        'system-view                  进入系统视图',
        'display version              查看版本信息',
        'display current-configuration  查看当前配置',
        'display ip interface brief   查看接口 IP 简要信息',
        'display interface <接口名>   查看接口详细信息',
        'display port vlan            查看端口 VLAN 归属',
        'display vlan                 查看 VLAN',
        'display ip routing-table     查看路由表',
        'display mac-address          查看 MAC 地址表',
        'display arp                  查看 ARP 表',
        'display stp brief            查看生成树状态',
        'display eth-trunk            查看链路聚合',
        'display ospf peer brief      查看 OSPF 邻居',
        'display ospf interface       查看 OSPF 接口状态',
        'display rip                  查看 RIP 进程与邻居',
        'display rip routing          查看 RIP 学到的路由',
        'display rip neighbor         查看 RIP 邻居',
        'display ip pool              查看 DHCP 地址池',
        'display acl all              查看所有 ACL 规则',
        'display nat session all      查看 NAT 地址转换表项',
        'display port-group all       查看永久端口组',
        'ping <ip>                    连通性测试',
        'tracert <ip>                 路由跟踪',
        'save                         保存配置（会先问 y/n，再问文件名）'
      ],
      'system-view': [
        'sysname <名字>               修改设备名',
        'vlan <id>                    创建并进入 VLAN 视图',
        'vlan batch <ids>             批量创建 VLAN（不进入视图）',
        'undo vlan <id>               删除 VLAN',
        'undo vlan batch <ids>        批量删除 VLAN',
        'interface <接口名>           进入接口视图',
        'interface <接口名>.<编号>     进入子接口（单臂路由，如 GigabitEthernet0/0/0.10）',
        'interface range <起> to <止>   批量进入多个端口（临时端口组）',
        'port-group group-member <起> to <止>  批量进入多个端口',
        'port-group <组名>            创建永久端口组，再 group-member 加成员',
        'ip route-static <目的> <掩码> <下一跳>   配置静态路由',
        'ip route-static <目的> <掩码> <接口>   下一跳写成出接口（点到点）',
        'rip [进程号]                 开启 RIP 并进入 RIP 视图',
        'ip pool <名字>               创建 DHCP 地址池',
        'dhcp enable                  开启 DHCP 服务',
        'nat address-group <编号>     创建 NAT 公网地址池',
        'ospf <进程号> router-id <id> 开启 OSPF',
        'acl number <2000-3999>       创建 ACL（2000-2999 基本 / 3000-3999 高级）',
        'stp mode rstp                设置生成树模式',
        'stp priority <4096的倍数>    设置桥优先级'
      ],
      'vlan-view': [
        'description <描述>           给 VLAN 加备注',
        'name <名称>                  给 VLAN 命名（display vlan 的 Description 列）',
        'display this                 查看本 VLAN 配置'
      ],
      'interface-view': [
        'description <描述>           接口描述',
        'shutdown / undo shutdown     关闭 / 开启接口',
        'port link-type access|trunk|hybrid   端口类型',
        'port default vlan <id>       Access 口加入 VLAN',
        'port trunk allow-pass vlan <列表|all>  Trunk 放行 VLAN',
        'undo portswitch              转为路由口（可配 IP）',
        'ip address <ip> <掩码>       配置 IP（路由口）',
        'eth-trunk <编号>             加入链路聚合组',
        'stp edged-port enable        配置边缘端口',
        'port-security enable         开启端口安全',
        'port-security max-mac-num <n>  限制 MAC 数量',
        'traffic-filter inbound acl <编号>  应用 ACL 过滤',
        'nat outbound <ACL编号>       出口做 NAT（Easy IP）',
        'display this                 查看本接口配置'
      ],
      'portgroup-view': [
        '（这里的命令会批量下发到端口组内每个成员口）',
        'group-member <起> to <止>    永久端口组里添加成员口',
        'shutdown / undo shutdown     批量关闭 / 开启',
        'port link-type access|trunk  批量设置端口类型',
        'port default vlan <id>       批量划入 VLAN',
        'port trunk allow-pass vlan <列表|all>  批量放行 VLAN',
        'description <描述>           批量设置描述',
        'display this                 查看组内各端口的配置',
        'quit                         退出端口组（临时端口组随即消失）'
      ],
      'vlanif-view': [
        'ip address <ip> <掩码>       配置 VLAN 三层网关地址',
        'dhcp select global           在本接口用本地全局地址池（服务器与客户端同网段）',
        'dhcp select relay            改用 DHCP 中继（跨网段找服务器）',
        'dhcp relay server-ip <地址>  指定 DHCP 服务器地址（中继）',
        'traffic-filter inbound acl <编号>   在 VLAN 网关上下发 ACL',
        'description <描述>           接口描述',
        'shutdown / undo shutdown     关闭 / 开启接口',
        'display this                 查看本接口配置'
      ],
      'subif-view': [
        'dot1q termination vid <VLAN> 绑定该子接口负责的 VLAN（单臂路由必配）',
        'ip address <ip> <掩码>       配置该 VLAN 的网关地址',
        'arp broadcast enable         允许子接口发送广播 ARP（不配则不通）',
        'description <描述>           子接口描述',
        'shutdown / undo shutdown     关闭 / 开启子接口',
        'display this                 查看本子接口配置'
      ],
      'trunk-view': [
        'mode lacp-static             设置为 LACP 模式',
        'mode manual load-balance     设置为手工负载分担',
        'ip address <ip> <掩码>       配置 IP',
        'display this                 查看本接口配置'
      ],
      'pool-view': [
        'network <网段> mask <掩码>   地址池网段',
        'gateway-list <ip>            网关',
        'dns-list <ip>                DNS',
        'excluded-ip-address <ip>     排除地址',
        'lease day <n>                租期',
        'display this                 查看本地址池配置'
      ],
      'acl-view': [
        'rule <序号> permit|deny [ip] source <ip> <反掩码> [destination <ip> <反掩码>]',
        'rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255',
        'rule 10 permit ip            放行其余流量（ACL 末尾缺省是拒绝所有）',
        'undo rule <序号> | undo rule all    删除规则',
        'display this                 查看本 ACL 配置'
      ],
      'nat-group-view': [
        'section <序号> <起始IP> <结束IP>   指定可用的公网地址范围',
        'display this                 查看本地址池配置'
      ],
      'ospf-view': [
        'router-id <ip>               指定 Router ID',
        'area 0                       进入区域视图',
        'display this                 查看 OSPF 配置'
      ],
      'ospf-area-view': [
        'network <网段> <反掩码>      通告网段（/24 的反掩码是 0.0.0.255）',
        'display this                 查看本区域配置'
      ],
      'rip-view': [
        'version 1|2                  设置 RIP 版本（缺省 1；两端必须一致，一般都用 2）',
        'network <网段>               通告网段（只写 IP 时按 A/B/C 主类网络处理）',
        'network <网段> <反掩码>      按反掩码精确通告',
        'undo network <网段>          取消通告',
        'silent-interface <接口|all>  抑制接口发送/接收 RIP 报文',
        'display this                 查看 RIP 配置'
      ]
    };
    if (isHost(dev)) {
      return [
        '',
        '  ---- PC 可用命令 ----',
        'ipconfig                     查看 IP 配置',
        'ipconfig /renew              通过 DHCP 重新获取地址',
        'ipconfig /release            释放地址',
        'ip <地址> <掩码> <网关>      手工配置 IP',
        'sysname <名字>               给这台 PC 改名',
        'ping <ip>                    连通性测试',
        'tracert <ip>                 路由跟踪',
        'telnet <ip>                  远程登录到路由器 / 三层交换机（需要对方开了 telnet server）'
      ];
    }
    return [...common, ...(map[v] || [])];
  }

  global.NE = global.NE || {};
  Object.assign(global.NE, {
    execute,
    promptOf,
    resolveIface,
    helpLines,
    computeMacTable,
    viewChain,
    viewPorts,
    expandIfaceList,
    resetCli,
    VIEW_LABEL,
    parseAclRule,
    cmdTracert,
    cmdPing
  });
