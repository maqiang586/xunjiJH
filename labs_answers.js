/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 方案库（LABLIB）—— 每个实训实验的“成品配置”
 * ------------------------------------------------------------
 * 纯数据：按实验 id → 设备名 → 要执行的命令（从用户视图开始敲）。
 * 「一键载入成品配置」就是把这里的命令逐条在对应设备上执行一遍。
 * 想加新方案，只在这里加数据，不用改引擎和界面。
 */
(function (root) {
  var A = {};
  function sw(cmds) { return ['system-view'].concat(cmds, ['return']); }
  function acc(port, vlan) { return ['interface ' + port, 'port link-type access', 'port default vlan ' + vlan, 'quit']; }
  function ip(port, addr) { return ['interface ' + port, 'ip address ' + addr, 'quit']; }

  A['vlan-basic'] = { SW1: sw(['vlan batch 10 20'].concat(acc('Ethernet0/0/1', 10), acc('Ethernet0/0/2', 10))) };
  A['trunk'] = {
    SW1: sw(['vlan batch 10'].concat(acc('Ethernet0/0/1', 10), ['interface Ethernet0/0/24', 'port trunk allow-pass vlan 10', 'quit'])),
    SW2: sw(['vlan batch 10'].concat(acc('Ethernet0/0/1', 10), ['interface Ethernet0/0/24', 'port trunk allow-pass vlan 10', 'quit']))
  };
  A['intervlan'] = { SW1: sw([].concat(ip('Vlanif10', '192.168.10.1 24'), ip('Vlanif20', '192.168.20.1 24'))) };
  A['one-arm'] = {
    SW1: sw(['vlan batch 10 20'].concat(acc('Ethernet0/0/1', 10), acc('Ethernet0/0/2', 20),
      ['interface Ethernet0/0/3', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'quit'])),
    R1: sw(['interface GigabitEthernet0/0/0.10', 'dot1q termination vid 10', 'ip address 192.168.10.254 24', 'arp broadcast enable', 'quit',
      'interface GigabitEthernet0/0/0.20', 'dot1q termination vid 20', 'ip address 192.168.20.254 24', 'arp broadcast enable', 'quit'])
  };
  A['static'] = {
    R1: sw(ip('GigabitEthernet0/0/1', '10.0.0.1 24').concat(['ip route-static 192.168.2.0 24 10.0.0.2'])),
    R2: sw(ip('GigabitEthernet0/0/1', '10.0.0.2 24').concat(['ip route-static 192.168.1.0 24 10.0.0.1']))
  };
  A['ospf'] = {
    R1: sw([].concat(ip('GigabitEthernet0/0/1', '10.0.0.1 24'), ip('GigabitEthernet0/0/2', '10.0.1.1 24'),
      ['ospf 1 router-id 1.1.1.1', 'area 0', 'network 192.168.1.0 0.0.0.255', 'network 10.0.0.0 0.0.0.255', 'network 10.0.1.0 0.0.0.255', 'quit', 'quit'])),
    R2: sw([].concat(ip('GigabitEthernet0/0/1', '10.0.0.2 24'), ip('GigabitEthernet0/0/2', '10.0.2.2 24'),
      ['ospf 1 router-id 2.2.2.2', 'area 0', 'network 192.168.2.0 0.0.0.255', 'network 10.0.0.0 0.0.0.255', 'network 10.0.2.0 0.0.0.255', 'quit', 'quit'])),
    R3: sw([].concat(ip('GigabitEthernet0/0/0', '10.0.1.3 24'), ip('GigabitEthernet0/0/1', '10.0.2.3 24'),
      ['ospf 1 router-id 3.3.3.3', 'area 0', 'network 10.0.1.0 0.0.0.255', 'network 10.0.2.0 0.0.0.255', 'quit', 'quit']))
  };
  A['ospf-multi'] = {
    R1: sw(['ospf 1 router-id 10.1.12.1', 'area 1', 'network 192.168.10.0 0.0.0.255', 'network 10.1.12.0 0.0.0.255', 'quit', 'quit']),
    R2: sw(['ospf 1 router-id 10.1.12.2', 'area 1', 'network 10.1.12.0 0.0.0.255', 'quit', 'area 0', 'network 10.1.23.0 0.0.0.255', 'quit', 'quit']),
    R3: sw(['ospf 1 router-id 10.1.23.3', 'area 0', 'network 10.1.23.0 0.0.0.255', 'network 192.168.20.0 0.0.0.255', 'quit', 'quit'])
  };
  A['rip'] = {
    R1: sw(ip('GigabitEthernet0/0/1', '10.0.0.1 24').concat(['rip 1', 'version 2', 'network 192.168.1.0', 'network 10.0.0.0', 'quit'])),
    R2: sw(ip('GigabitEthernet0/0/1', '10.0.0.2 24').concat(['rip 1', 'version 2', 'network 192.168.2.0', 'network 10.0.0.0', 'quit']))
  };
  A['dhcp'] = {
    R1: sw(['dhcp enable', 'ip pool pool1', 'network 192.168.10.0 mask 255.255.255.0', 'gateway-list 192.168.10.1', 'dns-list 8.8.8.8', 'quit',
      'interface GigabitEthernet0/0/0', 'dhcp select global', 'quit']),
    PC1: ['ipconfig /renew'], PC2: ['ipconfig /renew']
  };
  A['dhcp-relay'] = {
    R1: sw(['dhcp enable', 'interface GigabitEthernet0/0/0', 'ip address 192.168.10.254 24', 'dhcp select relay', 'dhcp relay server-ip 10.0.0.2', 'quit']),
    R2: sw(['dhcp enable', 'ip pool p10', 'network 192.168.10.0 mask 255.255.255.0', 'gateway-list 192.168.10.254', 'quit',
      'ip route-static 192.168.10.0 24 10.0.0.1']),
    PC1: ['dhcp']
  };
  A['acl'] = {
    SW1: sw(['acl number 3000', 'rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255', 'rule 10 permit ip', 'quit',
      'interface Vlanif10', 'traffic-filter inbound acl 3000', 'quit'])
  };
  A['nat'] = {
    R1: sw(['ip route-static 0.0.0.0 0 200.1.1.2', 'acl number 2000', 'rule 5 permit source 192.168.1.0 0.0.0.255', 'quit',
      'interface GigabitEthernet0/0/1', 'nat outbound 2000', 'quit'])
  };
  A['nat-server'] = {
    R1: sw(['interface GigabitEthernet0/0/1', 'nat server global 100.1.1.2 inside 192.168.10.10', 'quit'])
  };
  A['mgmt'] = {
    R1: sw(['telnet server enable', 'aaa', 'local-user admin password irreversible-cipher Huawei@123', 'local-user admin privilege level 15',
      'local-user admin service-type telnet', 'quit', 'user-interface vty 0 4', 'authentication-mode aaa', 'quit'])
  };
  A['ipv6'] = {
    R1: sw(['ipv6', 'interface GigabitEthernet0/0/0', 'ipv6 enable', 'ipv6 address 2001:db8:1::1 64', 'quit',
      'interface GigabitEthernet0/0/1', 'ipv6 enable', 'ipv6 address 2001:db8:12::1 64', 'quit', 'ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2']),
    R2: sw(['ipv6', 'interface GigabitEthernet0/0/0', 'ipv6 enable', 'ipv6 address 2001:db8:2::1 64', 'quit',
      'interface GigabitEthernet0/0/1', 'ipv6 enable', 'ipv6 address 2001:db8:12::2 64', 'quit', 'ipv6 route-static 2001:db8:1:: 64 2001:db8:12::1'])
  };
  A['srv-dns'] = {
    SRV1: ['http server enable', 'dns server enable', 'dns add www.lab.cn 192.168.1.100'],
    PC1: ['dns 192.168.1.100'],
    R1: sw(['interface GigabitEthernet0/0/0', 'nat server protocol tcp global 200.1.1.1 80 inside 192.168.1.100 80', 'quit'])
  };
  A['fw-policy'] = {
    FW1: sw([].concat(ip('GigabitEthernet1/0/1', '192.168.1.254 24'), ip('GigabitEthernet1/0/0', '10.1.1.254 24'),
      ['firewall zone trust', 'add interface GigabitEthernet1/0/1', 'quit', 'firewall zone untrust', 'add interface GigabitEthernet1/0/0', 'quit',
        'security-policy', 'rule name allow-icmp', 'source-zone trust', 'destination-zone untrust', 'service icmp', 'action permit', 'quit', 'quit']))
  };
  A['vrrp'] = {
    R1: sw(['interface GigabitEthernet0/0/2', 'ip address 192.168.1.1 24', 'vrrp vrid 1 virtual-ip 192.168.1.254', 'vrrp vrid 1 priority 120', 'quit']
      .concat(ip('GigabitEthernet0/0/0', '10.0.0.1 24'))),
    R2: sw(['interface GigabitEthernet0/0/2', 'ip address 192.168.1.2 24', 'vrrp vrid 1 virtual-ip 192.168.1.254', 'quit']
      .concat(ip('GigabitEthernet0/0/0', '10.0.0.2 24'))),
    R3: sw([].concat(ip('GigabitEthernet0/0/0', '10.0.0.3 24'), ip('GigabitEthernet0/0/1', '10.0.0.4 24')))
  };
  function ipsecSide(lan, wan, peer, src, dst) {
    return sw([].concat(ip('GigabitEthernet0/0/2', lan), ip('GigabitEthernet0/0/0', wan), [
      'ip route-static ' + dst + ' 24 ' + peer,
      'acl number 3000', 'rule permit ip source ' + src + ' 0.0.0.255 destination ' + dst + ' 0.0.0.255', 'quit',
      'ipsec proposal prop1', 'quit',
      'ike peer peer1 v2', 'pre-shared-key cipher Huawei@123', 'remote-address ' + peer, 'quit',
      'ipsec policy p1 10 isakmp', 'security acl 3000', 'ike-peer peer1', 'proposal prop1', 'quit',
      'interface GigabitEthernet0/0/0', 'ipsec policy p1', 'quit']));
  }
  A['ipsec'] = {
    R1: ipsecSide('192.168.1.1 24', '200.1.1.1 24', '200.1.1.2', '192.168.1.0', '192.168.2.0'),
    R2: ipsecSide('192.168.2.1 24', '200.1.1.2 24', '200.1.1.1', '192.168.2.0', '192.168.1.0')
  };
  // —— 排错实训：载入的是“修复命令” ——
  A['fault-trunk'] = {
    SW1: sw(['interface GigabitEthernet0/0/1', 'port trunk allow-pass vlan 20', 'quit']),
    SW2: sw(['interface GigabitEthernet0/0/1', 'port trunk allow-pass vlan 20', 'quit'])
  };
  A['fault-arp'] = {
    R1: sw(['interface GigabitEthernet0/0/2.10', 'arp broadcast enable', 'quit', 'interface GigabitEthernet0/0/2.20', 'arp broadcast enable', 'quit'])
  };
  A['fault-acl'] = { R1: sw(['acl number 3000', 'undo rule 5', 'rule 5 deny ip source 192.168.1.10 0.0.0.0', 'quit']) };
  A['fault-nat'] = { R1: sw(['acl number 2000', 'undo rule 5', 'rule 5 permit source 192.168.10.0 0.0.0.255', 'quit']) };
  A['fault-fw'] = { FW1: sw(['firewall zone untrust', 'add interface GigabitEthernet1/0/0', 'quit']) };
  A['fault-ospf'] = {
    R2: sw(['ospf 1', 'undo area 1', 'area 0', 'network 10.0.0.0 0.0.0.255', 'network 192.168.2.0 0.0.0.255', 'quit', 'quit'])
  };

  root.LABLIB = { version: '1.0.0', answers: A };
  if (typeof module !== 'undefined') module.exports = root.LABLIB;
})(typeof window !== 'undefined' ? window : globalThis);
