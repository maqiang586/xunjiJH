/* 界面 · 命令输入 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 命令输入 ------------------------------ */
  function setupInput() {
    const inp = $('cmd');
    // 手机上点一下终端区域就聚焦输入框（不然要去戳那条很窄的输入行）
    $('screen').addEventListener('click', () => {
      if (narrow()) inp.focus();
    });
    inp.addEventListener('focus', () => {
      // 手机软键盘会顶掉半个屏幕，聚焦时把面板放到最大，并滚到能看到输入行
      if (!narrow()) return;
      $('term').classList.add('max');
      setTimeout(() => {
        inp.scrollIntoView({ block: 'nearest' });
        const sc = $('screen');
        sc.scrollTop = sc.scrollHeight;
      }, 260);
    });
    inp.addEventListener('input', refreshCands);
    inp.addEventListener('keydown', (ev) => {
      const d = activeDev();
      if (!d) return;
      const key = ev.key;
      if (key === 'Enter') {
        ev.preventDefault();
        const v = inp.value;
        inp.value = '';
        // 等待确认的回答（y / 文件名）不进历史，避免 ↑ 翻出一堆 y
        if (v.trim() && !d.cli.pending) {
          if (!UI.hist[d.id]) UI.hist[d.id] = [];
          UI.hist[d.id].push(v.trim());
          UI.histIdx = UI.hist[d.id].length;
        }
        runCommand(v);
      } else if (key === 'ArrowUp') {
        ev.preventDefault();
        const h = UI.hist[d.id] || [];
        if (!h.length) return;
        UI.histIdx = Math.max(0, (UI.histIdx == null ? h.length : UI.histIdx) - 1);
        inp.value = h[UI.histIdx] || '';
        refreshCands();
      } else if (key === 'ArrowDown') {
        ev.preventDefault();
        const h = UI.hist[d.id] || [];
        UI.histIdx = Math.min(h.length, (UI.histIdx == null ? 0 : UI.histIdx) + 1);
        inp.value = h[UI.histIdx] || '';
        refreshCands();
      } else if (key === 'Tab') {
        ev.preventDefault();
        autocomplete(d, inp);
      } else if (key === '?' && !inp.value) {
        ev.preventDefault();
        runCommand('?');
      }
    });
  }

  const CANDIDATES = {
    'user-view': ['system-view', 'display version', 'display current-configuration', 'display ip interface brief', 'display interface ', 'display port vlan', 'display vlan', 'display ip routing-table', 'display mac-address', 'display arp', 'display stp brief', 'display eth-trunk', 'display ospf peer brief', 'display ospf interface', 'display ospf routing', 'display rip', 'display rip routing', 'display rip neighbor', 'display ip pool', 'display acl all', 'display nat session all', 'display port-group all', 'display ipv6 interface brief', 'display ipv6 routing-table', 'display ipv6 neighbors', 'display nat server', 'display nat outbound', 'display security-policy rule all', 'display firewall session table', 'display zone', 'display vrrp', 'display vrrp brief', 'display ipsec proposal', 'display ipsec policy', 'display ipsec sa', 'display ike peer', 'ping ', 'ping ipv6 ', 'tracert ', 'telnet ', 'save', 'help'],
    'system-view': ['sysname ', 'vlan ', 'vlan batch ', 'interface ', 'interface range GigabitEthernet0/0/1 to GigabitEthernet0/0/5', 'interface Ethernet0/0/1', 'interface GigabitEthernet0/1/1', 'interface 10GE0/0/0', 'interface range Ethernet0/0/1 to Ethernet0/0/8', 'port-group group-member GigabitEthernet0/0/1 to GigabitEthernet0/0/8', 'port-group group-member Ethernet0/0/1 to Ethernet0/0/8', 'port-group 1', 'ip route-static ', 'ip pool ', 'dhcp enable', 'nat address-group 1', 'ospf 1 router-id ', 'rip 1', 'undo rip', 'acl number 2000', 'acl number 3000', 'stp mode rstp', 'stp priority ', 'ipv6', 'ipv6 route-static ', 'telnet server enable', 'stelnet server enable', 'firewall zone trust', 'firewall zone untrust', 'firewall zone dmz', 'security-policy', 'ipsec proposal prop1', 'ipsec policy p1 10 isakmp', 'ike peer peer1 v2', 'aaa', 'user-interface vty 0 4', 'display current-configuration', 'display this', 'save', 'quit', 'return'],
    'vlan-view': ['description ', 'name ', 'display this', 'display vlan', 'quit', 'return'],
    'interface-view': ['description ', 'shutdown', 'undo shutdown', 'port link-type access', 'port link-type trunk', 'port default vlan ', 'port trunk allow-pass vlan ', 'portswitch', 'undo portswitch', 'ip address ', 'eth-trunk 1', 'stp edged-port enable', 'port-security enable', 'port-security max-mac-num 2', 'traffic-filter inbound acl 3000', 'nat outbound 2000', 'nat server global ', 'dhcp select relay', 'dhcp relay server-ip ', 'ipv6 address ', 'ipv6 enable', 'vrrp vrid 1 virtual-ip ', 'vrrp vrid 1 priority 120', 'vrrp vrid 1 preempt-mode', 'ipsec policy p1', 'display vrrp brief', 'display this', 'display interface ', 'quit', 'return'],
    'portgroup-view': ['group-member GigabitEthernet0/0/1 to GigabitEthernet0/0/8', 'group-member Ethernet0/0/1 to Ethernet0/0/8', 'description ', 'shutdown', 'undo shutdown', 'port link-type access', 'port link-type trunk', 'port default vlan ', 'port trunk allow-pass vlan ', 'stp edged-port enable', 'port-security enable', 'display this', 'quit', 'return'],
    'vlanif-view': ['ip address ', 'dhcp select global', 'dhcp select relay', 'dhcp relay server-ip ', 'traffic-filter inbound acl 3000', 'ipv6 address ', 'vrrp vrid 1 virtual-ip ', 'vrrp vrid 1 priority 120', 'display vrrp brief', 'description ', 'shutdown', 'undo shutdown', 'display this', 'quit', 'return'],
    'subif-view': ['dot1q termination vid 10', 'ip address ', 'arp broadcast enable', 'undo arp broadcast enable', 'description ', 'shutdown', 'undo shutdown', 'display this', 'quit', 'return'],
    'vty-view': ['authentication-mode aaa', 'authentication-mode password', 'authentication-mode none', 'protocol inbound all', 'protocol inbound ssh', 'set authentication password cipher ', 'idle-timeout 10 0', 'display this', 'quit', 'return'],
    'aaa-view': ['local-user admin password irreversible-cipher ', 'local-user admin privilege level 15', 'local-user admin service-type telnet', 'undo local-user admin', 'display this', 'quit', 'return'],
    'pool-view': ['network ', 'gateway-list ', 'dns-list ', 'excluded-ip-address ', 'lease day 1', 'display this', 'quit', 'return'],
    'acl-view': ['rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255', 'rule 10 permit ip', 'rule 5 permit source ', 'undo rule 5', 'display this', 'quit', 'return'],
    'nat-group-view': ['section 0 ', 'display this', 'quit', 'return'],
    'ospf-view': ['router-id ', 'area 0', 'display this', 'quit', 'return'],
    'ospf-area-view': ['network ', 'display this', 'quit', 'return'],
    'rip-view': ['version 2', 'version 1', 'network ', 'undo network ', 'silent-interface all', 'silent-interface GigabitEthernet0/0/1', 'silent-interface Ethernet0/0/1', 'display this', 'quit', 'return'],
    'trunk-view': ['mode lacp-static', 'mode manual load-balance', 'ip address ', 'display this', 'quit', 'return'],
    'zone-view': ['add interface GigabitEthernet1/0/1', 'add interface GigabitEthernet1/0/0', 'delete interface GigabitEthernet1/0/1', 'display this', 'display zone', 'quit', 'return'],
    'policy-view': ['rule name allow-icmp', 'rule name allow-web', 'display this', 'display security-policy rule all', 'quit', 'return'],
    'ipsec-proposal-view': ['esp encryption-algorithm aes-256', 'esp authentication-algorithm sha2-256', 'esp encryption-algorithm aes-128', 'display this', 'quit', 'return'],
    'ike-peer-view': ['pre-shared-key cipher Huawei@123', 'remote-address 200.1.1.2', 'remote-address 200.1.1.1', 'display this', 'quit', 'return'],
    'ipsec-policy-view': ['security acl 3000', 'ike-peer peer1', 'proposal prop1', 'display this', 'quit', 'return'],
    'policy-rule-view': [
      'source-zone trust', 'source-zone untrust', 'source-zone any',
      'destination-zone trust', 'destination-zone untrust', 'destination-zone any',
      'source-address any', 'source-address 192.168.1.0 mask 255.255.255.0',
      'destination-address any', 'destination-address 192.168.1.0 mask 255.255.255.0',
      'service any', 'service icmp', 'service http', 'service dns', 'service ftp',
      'action permit', 'action deny', 'description ', 'display this', 'quit', 'return'
    ]
  };

  /** 当前设备 / 视图下的命令候选：Tab 补全与输入框上方的候选条共用这一份 */
  function candidatesFor(d) {
    if (window.NEX_CISCO && d && d.vendor === 'Cisco') return window.NEX_CISCO.candidates(d);
    let list = CANDIDATES[d.cli.view] || [];
    if (d.type === 'pc') {
      list = ['ipconfig', 'ipconfig /renew', 'ipconfig /release', 'ip ', 'ipv6 ', 'sysname ', 'dns ', 'dns query ', 'http get ', 'ping ', 'ping ipv6 ', 'tracert ', 'telnet ', 'help'];
    } else if (d.type === 'server') {
      list = ['ip ', 'ipv6 ', 'sysname ', 'os linux', 'os windows',
        'ping ', 'tracert ', 'telnet ', 'nslookup ', 'display server', 'help'];
      if (d.os === 'linux') {
        list = list.concat([
          'ls', 'ls -l', 'cd ', 'cd /etc', 'cd /var/named', 'cd ..', 'pwd', 'cat ', 'head -5 ', 'tail -5 ', 'grep ',
          'vi ', 'ps aux', 'top', 'df -h', 'free -h', 'netstat -tunlp', 'uname -a', 'whoami', 'id', 'hostname',
          'date', 'history', 'uptime', 'chmod 644 ', 'ip', 'ip route', 'rpm -qa',
          'ifconfig', 'ip addr', 'systemctl start httpd', 'systemctl stop httpd', 'systemctl status httpd',
          'systemctl start named', 'systemctl restart named', 'systemctl start vsftpd',
          'cat /etc/named.conf', 'cat /etc/httpd/conf/httpd.conf', 'cat /etc/passwd',
          'cat /var/named/lab.cn.zone', 'vi /var/named/lab.cn.zone', 'vi /etc/httpd/conf/httpd.conf',
          'ls /etc', 'ls /var/named', 'ls /var/www/html', 'ls /var/log',
          'vi /var/www/html/index.html', 'cat /var/www/html/index.html',
          'cat /var/log/httpd/access_log', 'tail -n 5 /var/log/httpd/access_log',
          'echo "www IN A 192.168.1.100" >> /var/named/lab.cn.zone'
        ]);
      } else {
        list = list.concat([
          'ipconfig', 'ipconfig /all', 'net start', 'net start w3svc', 'net stop w3svc',
          'net start dns', 'net stop dns', 'net start msftpsvc', 'net stop msftpsvc',
          'dnscmd /recordadd lab.cn www A 192.168.1.100', 'dnscmd /recorddelete lab.cn www A',
          'dnscmd /zoneinfo lab.cn'
        ]);
      }
    }
    return list;
  }

  function autocomplete(d, inp) {
    const cur = inp.value;
    // A 批：逐词补全（认缩写、接口名缩写、连按 Tab 轮换），仅网络设备；失败或无结果走原逻辑
    const ax = window.NEX_CLI_INT && cur.trim() ? window.NEX_CLI_INT.tab(d, inp) : false;
    if (ax && ax.list) {
      d.logs.push({ t: '', c: '' });
      d.logs.push({ t: '  匹配到的关键字：', c: 'dim' });
      for (const x of ax.list) d.logs.push({ t: '    ' + x.word + (x.desc ? '    ' + x.desc : ''), c: 'hl' });
      renderConsole();
      return;
    }
    if (ax) { refreshCands(); return; }
    const list = candidatesFor(d);

    if (!cur.trim()) {
      const d2 = activeDev();
      d2.logs.push({ t: '', c: '' });
      d2.logs.push({ t: '  可输入的命令：', c: 'dim' });
      for (const c of list) d2.logs.push({ t: '    ' + c, c: 'hl' });
      renderConsole();
      return;
    }
    const hits = list.filter((c) => c.toLowerCase().startsWith(cur.toLowerCase()));
    if (hits.length === 1) {
      inp.value = hits[0];
      return;
    }
    if (hits.length > 1) {
      const common = commonPrefix(hits);
      if (common.length > cur.length) inp.value = common;
      else {
        const d2 = activeDev();
        d2.logs.push({ t: '', c: '' });
        d2.logs.push({ t: '  匹配到的命令：', c: 'dim' });
        for (const c of hits) d2.logs.push({ t: '    ' + c, c: 'hl' });
        renderConsole();
      }
    }
  }
