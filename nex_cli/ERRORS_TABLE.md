# 三家报错原文对照表（华为 VRP / H3C Comware / 思科 IOS）

由 cli/errors.js 生成（node -e "console.log(require('./cli/errors.js').table('markdown'))"）。可信度：sim = 模拟器已在用的原文（逐字一致）；real = 真机常见原文；typical = 各版本写法有出入，需真机核对。

| 类型 | 华为 VRP | H3C Comware | 思科 IOS | 说明 |
|---|---|---|---|---|
| unrecognized | Error: Unrecognized command found at '^' position. | % Unrecognized command found at '^' position. | % Invalid input detected at '^' marker. | 命令不认识：拼错了，或者这条命令不在当前视图/模式下用。 |
| incomplete | Error: Incomplete command found at '^' position. | % Incomplete command found at '^' position. | % Incomplete command. | 命令没写完，后面还缺参数。 |
| ambiguous | Error: Ambiguous command found at '^' position. | % Ambiguous command found at '^' position. | % Ambiguous command:  "{word}" | 缩写太短，对上了好几个命令。 |
| wrong | Error: Wrong parameter found at '^' position. | % Wrong parameter found at '^' position. | % Invalid input detected at '^' marker. | 参数不对：编号超范围、地址/掩码写错、接口名不存在。 |
| toomany | Error: Too many parameters found at '^' position. | % Too many parameters found at '^' position. | % Invalid input detected at '^' marker. | 参数写多了，^ 指的位置及后面是多余的。 |
| vlan_not_exist | Error: The VLAN does not exist. | VLAN {vid} does not exist. | % Access VLAN does not exist. Creating vlan {vid} | 接口要加入的 VLAN 还没创建。思科会自动创建并给出提示，华为、H3C 直接拒绝。 |
| vlan_default_delete | Error: The default VLAN cannot be deleted. | VLAN 1 is the default VLAN and cannot be deleted. | %Default VLAN 1 may not be deleted. | VLAN 1 是默认 VLAN，不能删除。 |
| acl_not_exist | Error: ACL {acl} does not exist. | ACL {acl} does not exist. | （不报错） | 引用的 ACL 还没创建。思科 IOS 允许引用不存在的 ACL，不报错（效果等于不过滤）。 |
| ip_overlap | Error: The specified IP address conflicts with another address. | The IP address you entered overlaps with another interface. | % {net} overlaps with {if} | 这个地址和本机另一个接口在同一网段（或完全相同）。 |
| ip_invalid | Error: The specified IP address is invalid. | % Wrong parameter found at '^' position. | Not a valid host address - {addr} | 地址不能用：网络地址、广播地址、0.0.0.0、组播或环回地址不能配在接口上。 |
| mask_invalid | Error: Wrong parameter found at '^' position. | % Wrong parameter found at '^' position. | Bad mask {mask} for address {addr} | 掩码写错（不是连续的 1，或长度超过 32）。 |
| iface_not_exist | Error: Wrong parameter found at '^' position. | % Wrong parameter found at '^' position. | % Invalid input detected at '^' marker. | 没有这个接口：类型或编号写错。 |
| l2_port_no_ip | Error: Wrong parameter found at '^' position. | % Wrong parameter found at '^' position. | % Invalid input detected at '^' marker. | 二层交换口不能直接配 IP。 |
| ospf_not_enabled | Error: OSPF is not enabled. | The OSPF process does not exist. | % OSPF: Router process {word} is not running | 还没启用 OSPF 进程。 |
| rip_not_enabled | Error: RIP is not enabled. | The RIP process does not exist. | （不报错） | 还没启用 RIP 进程。 |
| pool_not_exist | Error: The IP pool does not exist. | The DHCP address pool does not exist. | %DHCP pool {word} does not exist | 地址池还没创建。 |
| ipv6_not_enabled | Error: IPv6 is not enabled. | IPv6 is not enabled. | % IPv6 routing not enabled | 还没全局开启 IPv6。 |
| subif_on_l2 | Error: The sub-interface is not supported on a layer 2 switch. | % Unrecognized command found at '^' position. | % Invalid input detected at '^' marker. | 二层交换机不支持子接口。 |
| auth_fail | Error: Authentication fail. | % Login failed! | % Login invalid | 用户名或密码不对。 |
| telnet_not_allowed | Error: The user is not allowed to use telnet service. | % The user is not allowed to access the device by Telnet. | % Password required, but none set | 这个用户没有 telnet 权限（思科：VTY 没设密码）。 |
| connect_fail | Error: Can not connect to the remote host. | Failed to connect to the remote host! | % Connection refused by remote host | 连不上对方：地址不通，或对方没开 telnet/SSH 服务。 |
| connect_timeout | Error: Failed to connect to the remote host. | Connection to the remote host timed out! | % Connection timed out; remote host not responding | 连接超时，对方没响应。 |
| connection_lost | Error: Connection lost. | Connection lost. | [Connection to {host} closed by foreign host] | 连接断开。 |
| no_saved_config | Error: The saved configuration file does not exist. | The file does not exist. | startup-config is not present | 还没保存过配置，没有启动配置可看。 |
| save_prompt | Warning: The current configuration will be written to the device. Continue? [Y/N]: | The current configuration will be written to the device. Are you sure? [Y/N]: | Building configuration... | 保存配置时的确认提示（不是报错）。 |
| ping_timeout |     Request time out |   Request time out | . | ping 超时：这个包没有回应。思科每个点代表一个超时。 |

## 每条可信度

| 类型 | 华为 | H3C | 思科 |
|---|---|---|---|
| unrecognized | sim | sim | sim |
| incomplete | sim | sim | sim |
| ambiguous | real | real | sim |
| wrong | sim | sim | sim |
| toomany | sim | real | sim |
| vlan_not_exist | sim | typical | real |
| vlan_default_delete | sim | typical | real |
| acl_not_exist | sim | typical | real |
| ip_overlap | typical | typical | real |
| ip_invalid | typical | typical | real |
| mask_invalid | sim | real | real |
| iface_not_exist | sim | sim | sim |
| l2_port_no_ip | sim | sim | sim |
| ospf_not_enabled | sim | typical | typical |
| rip_not_enabled | sim | typical | real |
| pool_not_exist | sim | typical | typical |
| ipv6_not_enabled | sim | typical | real |
| subif_on_l2 | sim | typical | real |
| auth_fail | sim | typical | real |
| telnet_not_allowed | sim | typical | real |
| connect_fail | sim | typical | real |
| connect_timeout | sim | typical | real |
| connection_lost | sim | typical | real |
| no_saved_config | sim | typical | real |
| save_prompt | real | real | real |
| ping_timeout | sim | real | real |
