/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 网络设备命令库 CMDLIB
 * ------------------------------------------------------------
 * 纯数据模块：只描述“有哪些命令、怎么写、在哪个模式用、什么意思”，
 * 不含界面、不含设备状态。模拟器、速查表、? 帮助、Tab 补全、快捷词条、
 * 练习提示、执行后的备注，全部从这里读取。以后做别的工具可直接复用。
 *
 * 结构：
 *   CMDLIB.version             版本号
 *   CMDLIB.devices[设备][品牌]  设备信息：型号、主机名默认值、模式提示符模板、父模式
 *   CMDLIB.params[类型]         参数类型说明（? 帮助里显示）
 *   CMDLIB.cats                 分类（速查表分组）
 *   CMDLIB.cmds[]               命令条目，字段：
 *       d  设备类型  switch | router | firewall
 *       b  品牌      huawei | cisco
 *       m  可用模式  数组，如 ["system"]；"*" 表示任意模式
 *       p  语法      关键字 + 参数，参数写成 <类型> 或 <类型:最小-最大>
 *                    带 * 的类型会吃掉剩余全部内容
 *       a  动作名    模拟器按这个名字执行
 *       n  中文备注
 *       c  分类      mode | show | port | ip | save
 *       e  对照编号  华为、思科同一功能用同一个编号（速查表据此配对）
 *       x  示例      速查表/点选插入时用的示例命令（不写则用语法）
 *
 * 路由器、防火墙部分先留空，后续版本补充。
 */
(function (root) {
  var L = [];
  function C(d, b, m, p, a, n, c, e, x) { L.push({ d: d, b: b, m: m, p: p, a: a, n: n, c: c, e: e || null, x: x || null }); }
  var H = 'huawei', K = 'cisco', S = 'switch';

  /* ====================== 华为 交换机 ====================== */
  // 模式切换
  C(S,H,['user'],'system-view','sysview','进入系统视图（配置模式）','mode','sysview','system-view');
  C(S,H,['*'],'quit','quit','退回上一级视图；在用户视图下为退出登录','mode','quit','quit');
  C(S,H,['*'],'return','return','直接回到用户视图','mode','return','return');
  C(S,H,['system'],'sysname <word>','hostname','修改设备名称','mode','hostname','sysname SW1');
  C(S,H,['system'],'interface <if>','intf','进入某个端口的视图','port','intf','interface GigabitEthernet0/0/1');
  C(S,H,['system'],'interface vlanif <vid>','svi','进入 VLAN 三层接口（Vlanif）视图，用来配管理/网关 IP','ip','svi','interface Vlanif10');
  C(S,H,['system'],'port-group group-member <if> to <if>','range','把一组端口放在一起批量配置','port','range','port-group group-member GigabitEthernet0/0/1 to GigabitEthernet0/0/8');
  C(S,H,['system'],'user-interface vty <num:0-4> <num:0-4>','vty','进入远程登录（VTY）线路视图','ip','vty','user-interface vty 0 4');
  C(S,H,['system'],'aaa','aaa','进入 AAA 视图，管理本地用户','ip','aaa','aaa');
  // VLAN
  C(S,H,['system'],'vlan <vid>','vlan','创建 VLAN 并进入 VLAN 视图','port','vlan','vlan 10');
  C(S,H,['system'],'vlan batch <vlistH*>','vlanbatch','批量创建多个 VLAN（可写 10 20 或 10 to 20）','port','vlanbatch','vlan batch 10 20');
  C(S,H,['system'],'undo vlan <vid>','novlan','删除 VLAN','port','novlan','undo vlan 10');
  C(S,H,['system'],'undo vlan batch <vlistH*>','novlanbatch','批量删除 VLAN','port',null,'undo vlan batch 10 20');
  C(S,H,['vlan'],'description <text*>','vlanname','给 VLAN 写备注名','port','vlanname','description 办公');
  C(S,H,['vlan'],'name <word>','vlanname','给 VLAN 起名字','port',null,'name office');
  // 端口
  C(S,H,['if','pg'],'port link-type access','pmode_access','把端口设为接入（access）模式，用来接电脑等终端','port','access','port link-type access');
  C(S,H,['if','pg'],'port link-type trunk','pmode_trunk','把端口设为干道（trunk）模式，用来连交换机，可走多个 VLAN','port','trunk','port link-type trunk');
  C(S,H,['if','pg'],'port link-type hybrid','pmode_hybrid','把端口设为混合（hybrid）模式','port',null,'port link-type hybrid');
  C(S,H,['if','pg'],'port default vlan <vid>','pvid','把接入口划进某个 VLAN','port','pvid','port default vlan 10');
  C(S,H,['if','pg'],'undo port default vlan','nopvid','把端口恢复到默认 VLAN 1','port','nopvid','undo port default vlan');
  C(S,H,['if','pg'],'port trunk allow-pass vlan <vlistH*>','trunkallow','干道口放行哪些 VLAN（可写 all）','port','trunkallow','port trunk allow-pass vlan 10 20');
  C(S,H,['if','pg'],'undo port trunk allow-pass vlan <vlistH*>','trunkremove','干道口不再放行这些 VLAN','port','trunkremove','undo port trunk allow-pass vlan 20');
  C(S,H,['if','pg'],'port trunk pvid vlan <vid>','trunkpvid','设置干道口的本征（缺省）VLAN','port','native','port trunk pvid vlan 1');
  C(S,H,['if','pg','vlanif'],'description <text*>','desc','给端口/接口写备注','port','desc','description 接核心交换机');
  C(S,H,['if','pg','vlanif'],'undo description','nodesc','删除端口备注','port','nodesc','undo description');
  C(S,H,['if','pg','vlanif'],'shutdown','shut','关闭端口（管理性关闭）','port','shut','shutdown');
  C(S,H,['if','pg','vlanif'],'undo shutdown','noshut','打开端口','port','noshut','undo shutdown');
  // IP 与管理
  C(S,H,['vlanif'],'ip address <ip> <maskx>','ipaddr','给 Vlanif 配 IP（掩码可写 24 或 255.255.255.0）','ip','ipaddr','ip address 192.168.10.1 24');
  C(S,H,['vlanif'],'undo ip address','noipaddr','删除接口 IP','ip','noipaddr','undo ip address');
  C(S,H,['system'],'undo interface vlanif <vid>','nosvi','删除 Vlanif 接口','ip','nosvi','undo interface Vlanif10');
  C(S,H,['system'],'ip route-static <ip> <maskx> <ip>','route','配置静态路由（0.0.0.0 0 = 默认路由）','ip','route','ip route-static 0.0.0.0 0 192.168.10.254');
  C(S,H,['system'],'undo ip route-static <ip> <maskx> <ip>','noroute','删除静态路由','ip','noroute','undo ip route-static 0.0.0.0 0 192.168.10.254');
  C(S,H,['system'],'stp mode stp','stp_stp','生成树模式改为 STP','port','stpmode','stp mode rstp');
  C(S,H,['system'],'stp mode rstp','stp_rstp','生成树模式改为 RSTP（快速生成树）','port',null,'stp mode rstp');
  C(S,H,['system'],'stp mode mstp','stp_mstp','生成树模式改为 MSTP（默认）','port',null,'stp mode mstp');
  C(S,H,['system'],'stelnet server enable','sshon','开启 SSH（STelnet）服务','ip','sshon','stelnet server enable');
  C(S,H,['system'],'undo stelnet server enable','sshoff','关闭 SSH 服务','ip',null,'undo stelnet server enable');
  C(S,H,['system'],'telnet server enable','telneton','开启 Telnet 服务','ip',null,'telnet server enable');
  C(S,H,['system'],'rsa local-key-pair create','rsagen','生成 SSH 用的 RSA 密钥','ip','rsagen','rsa local-key-pair create');
  C(S,H,['aaa'],'local-user <word> password irreversible-cipher <word>','user','创建本地用户并设置密码','ip','user','local-user admin password irreversible-cipher Admin@123');
  C(S,H,['aaa'],'local-user <word> service-type ssh','usersvc_ssh','允许该用户用 SSH 登录','ip','usersvc','local-user admin service-type ssh');
  C(S,H,['aaa'],'local-user <word> service-type telnet','usersvc_telnet','允许该用户用 Telnet 登录','ip',null,'local-user admin service-type telnet');
  C(S,H,['aaa'],'local-user <word> privilege level <num:0-15>','userlevel','设置用户权限级别（15 最高）','ip','userlevel','local-user admin privilege level 15');
  C(S,H,['aaa'],'undo local-user <word>','nouser','删除本地用户','ip','nouser','undo local-user admin');
  C(S,H,['vty'],'authentication-mode aaa','vtyaaa','远程登录用用户名+密码（AAA）认证','ip','vtylocal','authentication-mode aaa');
  C(S,H,['vty'],'authentication-mode password','vtypwmode','远程登录只用密码认证','ip','vtypw','authentication-mode password');
  C(S,H,['vty'],'set authentication password cipher <word>','vtypw','设置远程登录密码','ip',null,'set authentication password cipher Huawei@123');
  C(S,H,['vty'],'protocol inbound ssh','vtyssh','只允许 SSH 远程登录','ip','vtyssh','protocol inbound ssh');
  C(S,H,['vty'],'protocol inbound telnet','vtytelnet','只允许 Telnet 远程登录','ip',null,'protocol inbound telnet');
  C(S,H,['vty'],'protocol inbound all','vtyall','允许 SSH 和 Telnet','ip',null,'protocol inbound all');
  C(S,H,['vty'],'user privilege level <num:0-15>','vtylevel','远程登录用户的权限级别','ip',null,'user privilege level 15');
  // 查看
  C(S,H,['*'],'display current-configuration','showrun','查看当前正在运行的配置','show','showrun','display current-configuration');
  C(S,H,['*'],'display saved-configuration','showstart','查看已保存（下次启动用）的配置','show','showstart','display saved-configuration');
  C(S,H,['*'],'display this','showthis','查看当前视图下的配置','show','showthis','display this');
  C(S,H,['*'],'display version','showver','查看设备型号和系统版本','show','showver','display version');
  C(S,H,['*'],'display interface brief','showintbr','查看所有端口的状态（up/down）','show','showintbr','display interface brief');
  C(S,H,['*'],'display ip interface brief','showipintbr','查看三层接口的 IP 和状态','show','showipintbr','display ip interface brief');
  C(S,H,['*'],'display vlan','showvlan','查看 VLAN 以及各端口属于哪个 VLAN','show','showvlan','display vlan');
  C(S,H,['*'],'display port vlan','showportvlan','查看每个端口的类型、PVID、放行的 VLAN','show','showtrunk','display port vlan');
  C(S,H,['*'],'display mac-address','showmac','查看 MAC 地址表（查电脑接在哪个口）','show','showmac','display mac-address');
  C(S,H,['*'],'display arp','showarp','查看 IP 与 MAC 的对应表','show','showarp','display arp');
  C(S,H,['*'],'display ip routing-table','showroute','查看路由表','show','showroute','display ip routing-table');
  C(S,H,['*'],'display stp brief','showstp','查看生成树端口状态','show','showstp','display stp brief');
  C(S,H,['*'],'display clock','showclock','查看设备时间','show','showclock','display clock');
  C(S,H,['*'],'ping <ip>','ping','测试到某个 IP 是否连通','show','ping','ping 192.168.10.254');
  // 保存
  C(S,H,['*'],'save','save','保存配置，重启后仍生效','save','save','save');
  C(S,H,['user'],'reboot','reload','重启设备（没保存的配置会丢）','save','reload','reboot');
  C(S,H,['user'],'reset saved-configuration','erase','清空已保存的配置（恢复出厂，慎用）','save','erase','reset saved-configuration');

  /* ====================== 思科 交换机 ====================== */
  C(S,K,['user'],'enable','enable','进入特权模式','mode','enable','enable');
  C(S,K,['priv'],'disable','disable','退回用户模式','mode',null,'disable');
  C(S,K,['priv'],'configure terminal','sysview','进入全局配置模式','mode','sysview','configure terminal');
  C(S,K,['*'],'exit','quit','退回上一级模式；在特权/用户模式下为退出登录','mode','quit','exit');
  C(S,K,['config','if','vlan','line'],'end','return','直接回到特权模式','mode','return','end');
  C(S,K,['config'],'hostname <word>','hostname','修改设备名称','mode','hostname','hostname SW1');
  C(S,K,['config'],'interface <if>','intf','进入某个端口的配置模式','port','intf','interface GigabitEthernet0/1');
  C(S,K,['config'],'interface vlan <vid>','svi','进入 VLAN 三层接口（SVI），用来配管理/网关 IP','ip','svi','interface vlan 10');
  C(S,K,['config'],'no interface vlan <vid>','nosvi','删除 VLAN 接口','ip','nosvi','no interface vlan 10');
  C(S,K,['config'],'interface range <ifr*>','range','批量选择多个端口一起配置','port','range','interface range g0/1 - 8');
  C(S,K,['config'],'line vty <num:0-15> <num:0-15>','vty','进入远程登录（VTY）线路配置','ip','vty','line vty 0 4');
  C(S,K,['config'],'vlan <vid>','vlan','创建 VLAN 并进入 VLAN 配置','port','vlan','vlan 10');
  C(S,K,['config'],'vlan <vlistC>','vlanbatch','一次创建多个 VLAN（写成 10,20,30-35）','port','vlanbatch','vlan 10,20');
  C(S,K,['config'],'no vlan <vid>','novlan','删除 VLAN','port','novlan','no vlan 10');
  C(S,K,['vlan'],'name <word>','vlanname','给 VLAN 起名字','port','vlanname','name office');
  C(S,K,['if','range'],'switchport mode access','pmode_access','把端口设为接入（access）模式，用来接电脑等终端','port','access','switchport mode access');
  C(S,K,['if','range'],'switchport mode trunk','pmode_trunk','把端口设为干道（trunk）模式，用来连交换机，可走多个 VLAN','port','trunk','switchport mode trunk');
  C(S,K,['if','range'],'switchport access vlan <vid>','pvid','把接入口划进某个 VLAN','port','pvid','switchport access vlan 10');
  C(S,K,['if','range'],'no switchport access vlan','nopvid','把端口恢复到默认 VLAN 1','port','nopvid','no switchport access vlan');
  C(S,K,['if','range'],'switchport trunk allowed vlan <vlistC>','trunkset','干道口只放行这些 VLAN（覆盖原来的）','port','trunkallow','switchport trunk allowed vlan 10,20');
  C(S,K,['if','range'],'switchport trunk allowed vlan add <vlistC>','trunkallow','干道口在原有基础上再放行这些 VLAN','port',null,'switchport trunk allowed vlan add 30');
  C(S,K,['if','range'],'switchport trunk allowed vlan remove <vlistC>','trunkremove','干道口不再放行这些 VLAN','port','trunkremove','switchport trunk allowed vlan remove 20');
  C(S,K,['if','range'],'switchport trunk allowed vlan all','trunkall','干道口放行所有 VLAN','port',null,'switchport trunk allowed vlan all');
  C(S,K,['if','range'],'switchport trunk native vlan <vid>','trunkpvid','设置干道口的本征（native）VLAN','port','native','switchport trunk native vlan 1');
  C(S,K,['if','range'],'description <text*>','desc','给端口/接口写备注','port','desc','description 接核心交换机');
  C(S,K,['if','range'],'no description','nodesc','删除端口备注','port','nodesc','no description');
  C(S,K,['if','range'],'shutdown','shut','关闭端口（管理性关闭）','port','shut','shutdown');
  C(S,K,['if','range'],'no shutdown','noshut','打开端口','port','noshut','no shutdown');
  C(S,K,['if'],'ip address <ip> <mask>','ipaddr','给 VLAN 接口配 IP（掩码写 255.255.255.0）','ip','ipaddr','ip address 192.168.10.1 255.255.255.0');
  C(S,K,['if'],'no ip address','noipaddr','删除接口 IP','ip','noipaddr','no ip address');
  C(S,K,['config'],'ip default-gateway <ip>','defgw','二层交换机设置默认网关','ip','route','ip default-gateway 192.168.10.254');
  C(S,K,['config'],'no ip default-gateway','nodefgw','删除默认网关','ip',null,'no ip default-gateway');
  C(S,K,['config'],'ip route <ip> <mask> <ip>','route','配置静态路由（0.0.0.0 0.0.0.0 = 默认路由）','ip',null,'ip route 0.0.0.0 0.0.0.0 192.168.10.254');
  C(S,K,['config'],'no ip route <ip> <mask> <ip>','noroute','删除静态路由','ip','noroute','no ip route 0.0.0.0 0.0.0.0 192.168.10.254');
  C(S,K,['config'],'spanning-tree mode pvst','stp_pvst','生成树模式改为 PVST（默认）','port','stpmode','spanning-tree mode rapid-pvst');
  C(S,K,['config'],'spanning-tree mode rapid-pvst','stp_rstp','生成树模式改为 Rapid-PVST（快速生成树）','port',null,'spanning-tree mode rapid-pvst');
  C(S,K,['config'],'spanning-tree mode mst','stp_mstp','生成树模式改为 MST','port',null,'spanning-tree mode mst');
  C(S,K,['config'],'ip domain-name <word>','domain','设置域名（生成 SSH 密钥前必须先设）','ip','domain','ip domain-name lab.local');
  C(S,K,['config'],'crypto key generate rsa','rsagen','生成 SSH 用的 RSA 密钥','ip','rsagen','crypto key generate rsa');
  C(S,K,['config'],'crypto key generate rsa general-keys modulus <num:360-4096>','rsagenm','直接指定长度生成 RSA 密钥','ip',null,'crypto key generate rsa general-keys modulus 1024');
  C(S,K,['config'],'ip ssh version 2','sshon','使用 SSH 第 2 版','ip','sshon','ip ssh version 2');
  C(S,K,['config'],'username <word> secret <word>','user','创建本地用户并设置加密密码','ip','user','username admin secret Admin@123');
  C(S,K,['config'],'username <word> privilege <num:0-15> secret <word>','userlvl','创建本地用户，带权限级别','ip','userlevel','username admin privilege 15 secret Admin@123');
  C(S,K,['config'],'no username <word>','nouser','删除本地用户','ip','nouser','no username admin');
  C(S,K,['config'],'enable secret <word>','esecret','设置进入特权模式的密码','ip','esecret','enable secret Cisco@123');
  C(S,K,['config'],'no enable secret','noesecret','删除特权模式密码','ip',null,'no enable secret');
  C(S,K,['line'],'login local','vtyaaa','远程登录用本地用户名+密码认证','ip','vtylocal','login local');
  C(S,K,['line'],'login','vtylogin','远程登录只用线路密码认证','ip','vtypw','login');
  C(S,K,['line'],'password <word>','vtypw','设置线路（远程登录）密码','ip',null,'password Cisco@123');
  C(S,K,['line'],'transport input ssh','vtyssh','只允许 SSH 远程登录','ip','vtyssh','transport input ssh');
  C(S,K,['line'],'transport input telnet','vtytelnet','只允许 Telnet 远程登录','ip',null,'transport input telnet');
  C(S,K,['line'],'transport input all','vtyall','允许 SSH 和 Telnet','ip',null,'transport input all');
  C(S,K,['config','if','vlan','line'],'do <text*>','do','在配置模式里直接执行 show 等特权命令','show','do','do show vlan brief');
  // 查看
  C(S,K,['priv'],'show running-config','showrun','查看当前正在运行的配置','show','showrun','show running-config');
  C(S,K,['priv'],'show startup-config','showstart','查看已保存（下次启动用）的配置','show','showstart','show startup-config');
  C(S,K,['user','priv'],'show version','showver','查看设备型号和系统版本','show','showver','show version');
  C(S,K,['user','priv'],'show interfaces status','showintbr','查看所有端口的状态（connected/notconnect）','show','showintbr','show interfaces status');
  C(S,K,['user','priv'],'show ip interface brief','showipintbr','查看接口 IP 和状态','show','showipintbr','show ip interface brief');
  C(S,K,['user','priv'],'show vlan brief','showvlan','查看 VLAN 以及各端口属于哪个 VLAN','show','showvlan','show vlan brief');
  C(S,K,['user','priv'],'show interfaces trunk','showtrunk','查看干道口及放行的 VLAN','show','showtrunk','show interfaces trunk');
  C(S,K,['user','priv'],'show mac address-table','showmac','查看 MAC 地址表（查电脑接在哪个口）','show','showmac','show mac address-table');
  C(S,K,['user','priv'],'show arp','showarp','查看 IP 与 MAC 的对应表','show','showarp','show arp');
  C(S,K,['user','priv'],'show ip route','showroute','查看路由表','show','showroute','show ip route');
  C(S,K,['user','priv'],'show spanning-tree','showstp','查看生成树状态','show','showstp','show spanning-tree');
  C(S,K,['user','priv'],'show clock','showclock','查看设备时间','show','showclock','show clock');
  C(S,K,['user','priv'],'ping <ip>','ping','测试到某个 IP 是否连通','show','ping','ping 192.168.10.254');
  // 保存
  C(S,K,['priv'],'write','save','保存配置（write 的简写，等同 write memory）','save',null,'write');
  C(S,K,['priv'],'write memory','save','保存配置，重启后仍生效','save','save','write');
  C(S,K,['priv'],'copy running-config startup-config','savecopy','把运行配置复制为启动配置（等于保存）','save',null,'copy running-config startup-config');
  C(S,K,['priv'],'reload','reload','重启设备（没保存的配置会丢）','save','reload','reload');
  C(S,K,['priv'],'erase startup-config','erase','清空已保存的配置（恢复出厂，慎用）','save','erase','erase startup-config');

  root.CMDLIB = {
    version: '1.0.0',
    devices: {
      switch: {
        huawei: { model: 'S5735-L24T4S-A1', host: 'Huawei', ifPrefix: 'GigabitEthernet0/0/', ifShort: 'GE0/0/', ports: 24, connected: [1, 2, 3, 24],
          prompts: { user: '<{h}>', system: '[{h}]', if: '[{h}-{i}]', pg: '[{h}-port-group]', vlan: '[{h}-vlan{v}]', vlanif: '[{h}-Vlanif{v}]', vty: '[{h}-ui-vty{a}-{b}]', aaa: '[{h}-aaa]' },
          parent: { system: 'user', if: 'system', pg: 'system', vlan: 'system', vlanif: 'system', vty: 'system', aaa: 'system' }, top: 'system' },
        cisco: { model: 'WS-C2960-24TT-L', host: 'Switch', ifPrefix: 'GigabitEthernet0/', ifShort: 'Gi0/', ports: 24, connected: [1, 2, 3, 24],
          prompts: { user: '{h}>', priv: '{h}#', config: '{h}(config)#', if: '{h}(config-if)#', range: '{h}(config-if-range)#', vlan: '{h}(config-vlan)#', line: '{h}(config-line)#' },
          parent: { priv: 'user', config: 'priv', if: 'config', range: 'config', vlan: 'config', line: 'config' }, top: 'config' }
      },
      router: {}, firewall: {}
    },
    params: {
      vid: ['<1-4094>', 'VLAN 编号'], vlistH: ['<1-4094>', 'VLAN 列表，如 10 20 或 10 to 20'], vlistC: ['WORD', 'VLAN 列表，如 10,20,30-35'],
      'if': ['GigabitEthernet', '端口，如 g0/0/1、GE0/0/1、gi0/1'], ifr: ['WORD', '端口范围，如 g0/1 - 8'], ip: ['A.B.C.D', 'IP 地址'],
      mask: ['A.B.C.D', '子网掩码，如 255.255.255.0'], maskx: ['INTEGER<0-32>|A.B.C.D', '掩码长度或掩码'], num: ['<n>', '数字'],
      word: ['WORD', '名称/密码等文字'], text: ['LINE', '备注文字']
    },
    cats: { mode: '模式切换', show: '查看', port: 'VLAN 与端口', ip: 'IP 与管理', save: '保存 / 取消 / 重启' },
    cmds: L
  };
  if (typeof module !== 'undefined') module.exports = root.CMDLIB;
})(typeof window !== 'undefined' ? window : globalThis);
