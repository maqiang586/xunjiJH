/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 方案库 · 思科实训（加到实验列表里，和华为实验同样可以「一键载入成品配置」）
 * 拓扑用共用网络对象直接搭；成品配置放在 LABLIB.answers 里（从用户模式开始敲）。
 */
(function (root) {
  var NE = root.NE;
  if (!NE || !NE.LABS || !NE.Net) return;
  var N = NE.Net;
  function mk(key, x, y, name) { var d = N.addDevice(key, x, y); d.hostname = name; if (root.NEX_CISCO && d.vendor === 'Cisco') root.NEX_CISCO.init(d); return d; }
  function link(a, ai, b, bi) { return N.addCable(a, a.ports[ai], b, b.ports[bi]).ok; }
  function pc(d, ip, gw) { Object.assign(d.ports[0], { ip: ip, mask: 24, gateway: gw || null }); }

  var LABS = [
    {
      id: 'c-vlan', group: 'lan', name: '思科：VLAN + Trunk 跨交换机', level: '思科',
      desc: '两台 Catalyst 9300，销售部（VLAN 10）和财务部（VLAN 20）分布在两台交换机上，用 Trunk 把同部门连起来。',
      build: function () {
        var s1 = mk('C9300', 60, 100, 'SW1'), s2 = mk('C9300', 460, 100, 'SW2');
        var p1 = mk('PC', 20, 320, 'PC1'), p2 = mk('PC', 200, 320, 'PC2'), p3 = mk('PC', 420, 320, 'PC3'), p4 = mk('PC', 600, 320, 'PC4');
        pc(p1, '192.168.10.1'); pc(p2, '192.168.20.1'); pc(p3, '192.168.10.2'); pc(p4, '192.168.20.2');
        link(p1, 0, s1, 0); link(p2, 0, s1, 1); link(p3, 0, s2, 0); link(p4, 0, s2, 1); link(s1, 24, s2, 24);
        return { focus: s1 };
      },
      goals: ['两台交换机：enable → configure terminal → vlan 10,20', 'Gi1/0/1：switchport mode access + switchport access vlan 10；Gi1/0/2 划进 VLAN 20',
        '互联口 Gi1/1/1：switchport mode trunk，switchport trunk allowed vlan 10,20', 'PC1 ping 192.168.10.2（通），ping 192.168.20.2（不通，不同 VLAN）', '验证：show vlan brief、show interfaces trunk'],
      tips: ['思科的 access 口要先 switchport mode access 再划 VLAN；VLAN 不存在会自动创建', '思科 Trunk 默认放行全部 VLAN，allowed vlan 是“只放行这些”，追加要用 add']
    },
    {
      id: 'c-roas', group: 'route', name: '思科：单臂路由（Router-on-a-Stick）', level: '思科',
      desc: 'ISR 4331 一根线接 9300 的 Trunk 口，用子接口给 VLAN 10 / 20 当网关。',
      build: function () {
        var s = mk('C9300', 200, 100, 'SW1'), r = mk('ISR4331', 200, 330, 'R1');
        var p1 = mk('PC', 20, 330, 'PC1'), p2 = mk('PC', 420, 330, 'PC2');
        pc(p1, '192.168.10.10', '192.168.10.1'); pc(p2, '192.168.20.10', '192.168.20.1');
        link(p1, 0, s, 0); link(p2, 0, s, 1); link(s, 23, r, 0);
        return { focus: r };
      },
      goals: ['SW1：vlan 10,20；Gi1/0/1 → VLAN 10，Gi1/0/2 → VLAN 20，Gi1/0/24 → trunk', 'R1：interface g0/0/0 → no shutdown（思科路由器接口默认是关的）',
        'R1：interface g0/0/0.10 → encapsulation dot1Q 10 → ip address 192.168.10.1 255.255.255.0；.20 同理', 'PC1 ping 192.168.20.10 通', '验证：show ip interface brief、show ip route'],
      tips: ['和华为不同：思科子接口不用 arp broadcast enable', '主接口忘了 no shutdown，子接口全都是 down']
    },
    {
      id: 'c-ospf', group: 'route', name: '思科 + 华为：OSPF 混合组网', level: '思科',
      desc: '思科 ISR 和华为 AR 跑 OSPF 互通 —— 同一个协议，两种写法。',
      build: function () {
        var r1 = mk('ISR4331', 100, 100, 'R1'), r2 = mk('AR6121', 500, 100, 'R2');
        var p1 = mk('PC', 60, 330, 'PC1'), p2 = mk('PC', 540, 330, 'PC2');
        pc(p1, '192.168.1.10', '192.168.1.1'); pc(p2, '192.168.2.10', '192.168.2.1');
        link(r1, 1, r2, 0); link(p1, 0, r1, 0); link(p2, 0, r2, 3);
        return { focus: r1 };
      },
      goals: ['R1（思科）：g0/0/0 192.168.1.1/24、g0/0/1 10.0.0.1/24，都要 no shutdown', 'R1：router ospf 1 → router-id 1.1.1.1 → network 10.0.0.0 0.0.0.255 area 0（192.168.1.0 同理）',
        'R2（华为）：GE0/0/0 10.0.0.2/24、GE0/0/2 192.168.2.1/24；ospf 1 router-id 2.2.2.2 → area 0 → network …', 'PC1 ping 192.168.2.10 通', '验证：思科 show ip ospf neighbor，华为 display ospf peer brief'],
      tips: ['思科 network 后面跟 area，华为先进 area 再 network', '两边都写反掩码 0.0.0.255']
    },
    {
      id: 'c-nat-dhcp', group: 'svc', name: '思科：核心 DHCP + 出口 NAT 上网', level: '思科',
      desc: '9600X 核心做 VLAN 网关和 DHCP，ISR 出口做 PAT，内网电脑自动拿地址并上网。',
      build: function () {
        var core = mk('C9600X', 300, 90, 'CORE'), acc = mk('C9300', 60, 230, 'ACC'), r = mk('ISR4331', 560, 230, 'EDGE');
        var p1 = mk('PC', 20, 400, 'PC1'), p2 = mk('PC', 220, 400, 'PC2'), net = mk('PC', 600, 400, 'NET');
        pc(net, '203.0.113.10', '203.0.113.1');
        link(p1, 0, acc, 0); link(p2, 0, acc, 1); link(acc, 24, core, 16); link(core, 0, r, 0); link(r, 1, net, 0);
        return { focus: core };
      },
      goals: ['ACC：Gi1/0/1 → VLAN 10，Gi1/0/2 → VLAN 20，Gi1/1/1 → trunk', 'CORE：interface vlan 10 / 20 配网关 192.168.10.1 / 192.168.20.1；Gi2/0/1 → trunk；Te1/0/1 → no switchport，10.0.0.2 255.255.255.252',
        'CORE：ip dhcp pool V10 / V20（network + default-router），ip route 0.0.0.0 0.0.0.0 10.0.0.1', 'EDGE：g0/0/0 10.0.0.1/30 ip nat inside；g0/0/1 203.0.113.1/24 ip nat outside；access-list 1 + ip nat inside source list 1 interface g0/0/1 overload；回程路由指向 10.0.0.2',
        'PC1、PC2：ipconfig /renew 拿到地址，ping 203.0.113.10 通；EDGE 上 show ip nat translations'],
      tips: ['DHCP 池建在核心上，Vlan 接口有地址就能直接发，不用像华为那样 dhcp select global', 'ip dhcp excluded-address 把网关地址留出来']
    },
    {
      id: 'c-asa', group: 'sec', name: '思科 ASA：内网上网 + DMZ 发布网站', level: '思科',
      desc: 'ASA 5506-X 三个区域：inside（100）、dmz（50）、outside（0）。内网能上网，外网只能访问 DMZ 的网站。',
      build: function () {
        var fw = mk('ASA5506', 330, 110, 'ASA'), pin = mk('PC', 60, 330, 'PC1'), web = mk('Server', 330, 360, 'WEB'), out = mk('PC', 620, 330, 'NET');
        pc(pin, '192.168.1.10', '192.168.1.1'); pc(web, '172.16.1.10', '172.16.1.1'); pc(out, '203.0.113.10', '203.0.113.2');
        NE.execute(web, 'http server enable');
        link(pin, 0, fw, 1); link(web, 0, fw, 2); link(out, 0, fw, 0);
        return { focus: fw };
      },
      goals: ['Gi1/1：nameif outside，203.0.113.2/24；Gi1/2：nameif inside，192.168.1.1/24；Gi1/3：nameif dmz，security-level 50，172.16.1.1/24；都 no shutdown',
        'object network INSIDE-NET → subnet 192.168.1.0 255.255.255.0 → nat (inside,outside) dynamic interface', 'object network WEB → host 172.16.1.10 → nat (dmz,outside) static 203.0.113.5',
        'access-list OUTSIDE_IN extended permit tcp any host 172.16.1.10 eq www → access-group OUTSIDE_IN in interface outside', 'PC1 ping 203.0.113.10 通；NET 上 http get 203.0.113.5 能打开网页，ping 192.168.1.10 不通'],
      tips: ['安全级别高 → 低默认放行，低 → 高要 ACL', 'ASA 8.3 以后 ACL 里写服务器的真实地址（172.16.1.10），不是公网地址']
    },
    {
      id: 'c-ssh', group: 'ops', name: '思科：SSH 远程管理', level: '思科',
      desc: '给 ISR 配用户名、域名、RSA 密钥和 VTY，只允许 SSH / Telnet 用账号登录。',
      build: function () {
        var r = mk('ISR4331', 300, 100, 'R1'), p = mk('PC', 300, 330, 'PC1');
        pc(p, '192.168.1.10', '192.168.1.1'); link(p, 0, r, 0);
        return { focus: r };
      },
      goals: ['g0/0/0：192.168.1.1 255.255.255.0，no shutdown', 'hostname R1、ip domain-name lab.local、crypto key generate rsa（填 2048）、ip ssh version 2',
        'username admin privilege 15 secret Admin@123、enable secret Cisco@123', 'line vty 0 4 → login local → transport input all', 'PC1：telnet 192.168.1.1，用 admin / Admin@123 登录'],
      tips: ['生成密钥前必须先改 hostname 和 ip domain-name', 'login local 才会用 username 建的账号']
    }
  ];
  LABS.forEach(function (l) { NE.LABS.push(l); });

  var A = (root.LABLIB = root.LABLIB || { answers: {} }).answers;
  function ios(cmds) { return ['enable', 'configure terminal'].concat(cmds, ['end', 'write memory']); }
  A['c-vlan'] = {
    SW1: ios(['vlan 10,20', 'exit', 'interface g1/0/1', 'switchport mode access', 'switchport access vlan 10', 'interface g1/0/2', 'switchport mode access', 'switchport access vlan 20', 'interface g1/1/1', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20']),
    SW2: ios(['vlan 10,20', 'exit', 'interface g1/0/1', 'switchport mode access', 'switchport access vlan 10', 'interface g1/0/2', 'switchport mode access', 'switchport access vlan 20', 'interface g1/1/1', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20'])
  };
  A['c-roas'] = {
    SW1: ios(['vlan 10,20', 'exit', 'interface g1/0/1', 'switchport mode access', 'switchport access vlan 10', 'interface g1/0/2', 'switchport mode access', 'switchport access vlan 20', 'interface g1/0/24', 'switchport mode trunk']),
    R1: ios(['interface g0/0/0', 'no shutdown', 'interface g0/0/0.10', 'encapsulation dot1Q 10', 'ip address 192.168.10.1 255.255.255.0', 'interface g0/0/0.20', 'encapsulation dot1Q 20', 'ip address 192.168.20.1 255.255.255.0'])
  };
  A['c-ospf'] = {
    R1: ios(['interface g0/0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'interface g0/0/1', 'ip address 10.0.0.1 255.255.255.0', 'no shutdown', 'exit',
      'router ospf 1', 'router-id 1.1.1.1', 'network 10.0.0.0 0.0.0.255 area 0', 'network 192.168.1.0 0.0.0.255 area 0']),
    R2: ['system-view', 'interface GigabitEthernet0/0/0', 'ip address 10.0.0.2 24', 'quit', 'interface GigabitEthernet0/0/2', 'ip address 192.168.2.1 24', 'quit',
      'ospf 1 router-id 2.2.2.2', 'area 0', 'network 10.0.0.0 0.0.0.255', 'network 192.168.2.0 0.0.0.255', 'quit', 'quit', 'return']
  };
  A['c-nat-dhcp'] = {
    ACC: ios(['vlan 10,20', 'exit', 'interface g1/0/1', 'switchport mode access', 'switchport access vlan 10', 'interface g1/0/2', 'switchport mode access', 'switchport access vlan 20', 'interface g1/1/1', 'switchport mode trunk']),
    CORE: ios(['vlan 10,20', 'exit', 'interface g2/0/1', 'switchport mode trunk', 'interface vlan 10', 'ip address 192.168.10.1 255.255.255.0', 'interface vlan 20', 'ip address 192.168.20.1 255.255.255.0',
      'interface te1/0/1', 'no switchport', 'ip address 10.0.0.2 255.255.255.252', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.0.1',
      'ip dhcp excluded-address 192.168.10.1', 'ip dhcp excluded-address 192.168.20.1', 'ip dhcp pool V10', 'network 192.168.10.0 255.255.255.0', 'default-router 192.168.10.1', 'dns-server 8.8.8.8',
      'ip dhcp pool V20', 'network 192.168.20.0 255.255.255.0', 'default-router 192.168.20.1', 'dns-server 8.8.8.8']),
    EDGE: ios(['interface g0/0/0', 'ip address 10.0.0.1 255.255.255.252', 'ip nat inside', 'no shutdown', 'interface g0/0/1', 'ip address 203.0.113.1 255.255.255.0', 'ip nat outside', 'no shutdown', 'exit',
      'access-list 1 permit 192.168.0.0 0.0.255.255', 'ip nat inside source list 1 interface g0/0/1 overload', 'ip route 192.168.10.0 255.255.255.0 10.0.0.2', 'ip route 192.168.20.0 255.255.255.0 10.0.0.2']),
    PC1: ['ipconfig /renew'], PC2: ['ipconfig /renew']
  };
  A['c-asa'] = {
    ASA: ['enable', '', 'configure terminal', 'interface g1/1', 'nameif outside', 'ip address 203.0.113.2 255.255.255.0', 'no shutdown', 'interface g1/2', 'nameif inside', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown',
      'interface g1/3', 'nameif dmz', 'security-level 50', 'ip address 172.16.1.1 255.255.255.0', 'no shutdown', 'exit',
      'object network INSIDE-NET', 'subnet 192.168.1.0 255.255.255.0', 'nat (inside,outside) dynamic interface', 'object network WEB', 'host 172.16.1.10', 'nat (dmz,outside) static 203.0.113.5', 'exit',
      'access-list OUTSIDE_IN extended permit tcp any host 172.16.1.10 eq www', 'access-group OUTSIDE_IN in interface outside', 'end', 'write memory']
  };
  A['c-ssh'] = {
    R1: ios(['interface g0/0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'exit', 'ip domain-name lab.local', 'crypto key generate rsa modulus 2048', 'ip ssh version 2',
      'username admin privilege 15 secret Admin@123', 'enable secret Cisco@123', 'line vty 0 4', 'login local', 'transport input all'])
  };
})(typeof window !== 'undefined' ? window : globalThis);
