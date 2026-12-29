/* NEX_LABVERIFY · 实验预期答案（小哈 2026-12-29，第一批）· Copyright (c) 2026 MQ
 * 每个实验：从实验「目标」(goals) 原文里能判定的验证句，写成可执行检查。
 *   pre：载入实验后、套用成品配置（LABLIB.answers，界面「一键载入成品配置」）之前要成立的现象（主要是排错实验「先不通」）。
 *   post：套用成品配置之后要成立的结果。
 *   每条 [设备名, 命令或命令数组, 预期, 目标原文摘要]；预期：'ok' = ping 通，'fail' = ping 不通，{ re: '正则' } = 输出要匹配，{ nre } = 不匹配。
 *   目标地址写 '@PC2' = 取设备 PC2 当前第一个口的 IP。
 *   skip：不核对的部分及原因（写进覆盖率）。 */
'use strict';
const E = {
  'vlan-basic': { post: [['PC1', 'ping 192.168.10.2', 'ok', '在 PC1 上 ping 192.168.10.2，确认同 VLAN 二层互通']], skip: ['「把 E0/0/2 改到 VLAN 20 再 ping」是观察题，没有给出明确预期'] },
  'trunk': { post: [['PC1', 'ping 192.168.10.2', 'ok', '在 PC1 上 ping 192.168.10.2，验证跨交换机互通']] },
  'intervlan': { post: [['SW1', 'display vlan', { re: '\\b10\\b[\\s\\S]*\\b20\\b' }, '确认 VLAN 10 / VLAN 20 已存在'], ['PC1', 'ping 192.168.20.10', 'ok', 'PC1 ping 192.168.20.10 跨 VLAN 互通'], ['SW1', 'display ip routing-table', { re: '192\\.168\\.10\\.0/24\\s+Direct[\\s\\S]*192\\.168\\.20\\.0/24\\s+Direct' }, 'display ip routing-table 观察直连路由']] },
  'one-arm': { post: [['R1', 'display ip interface brief', { re: 'GigabitEthernet0/0/0\\.10[\\s\\S]*GigabitEthernet0/0/0\\.20' }, 'display ip interface brief 看到两个子接口'], ['PC1', 'ping 192.168.20.10', 'ok', 'PC1 ping 192.168.20.10 通了就成功']] },
  'static': { pre: [['PC1', 'ping 192.168.2.10', 'fail', '（配置前）没有静态路由时跨网段不通']], post: [['PC1', 'ping 192.168.2.10', 'ok', 'PC1 ping 192.168.2.10'], ['PC1', 'tracert 192.168.2.10', { re: '10\\.0\\.0\\.2' }, '用 tracert 观察路径（经 R2 10.0.0.2）']] },
  'ospf': { post: [['R1', 'display ospf peer brief', { re: 'Full' }, 'display ospf peer brief 邻居 Full'], ['R1', 'display ip routing-table', { re: '192\\.168\\.2\\.0/24\\s+OSPF' }, 'display ip routing-table Proto 为 OSPF'], ['PC1', 'ping 192.168.2.10', 'ok', 'PC1 ping 192.168.2.10']] },
  'ospf-multi': { post: [['R2', 'display ospf peer', { re: 'Full[\\s\\S]*Full' }, 'R2 display ospf peer 看到两个邻居'], ['R1', 'display ip routing-table', { re: '192\\.168\\.20\\.0/24\\s+OSPF' }, 'R1 上 192.168.20.0 是 OSPF 学来的'], ['PC1', 'ping @PC2', 'ok', 'PC1 ping PC2 要通']], skip: ['「反例：把区域 0 改成区域 2 再 ping」是思考题，未核对'] },
  'rip': { post: [['R1', 'display rip 1 neighbor', { re: '\\d+\\.\\d+\\.\\d+\\.\\d+' }, 'display rip neighbor 看到邻居'], ['R1', 'display ip routing-table', { re: '192\\.168\\.2\\.0/24\\s+RIP' }, 'Proto 为 RIP 的路由'], ['PC1', 'ping 192.168.2.10', 'ok', 'PC1 ping 192.168.2.10 照样通']] },
  'dhcp': { post: [['PC1', 'ipconfig /renew', { re: '192\\.168\\.10\\.\\d+' }, 'PC1 ipconfig /renew 拿到 192.168.10.x'], ['PC2', 'ipconfig /renew', { re: '192\\.168\\.10\\.\\d+' }, '（PC2 同样获取地址，供下一条 ping）'], ['R1', 'display ip pool', { re: 'pool1' }, 'R1 display ip pool 查看地址池'], ['PC1', 'ping @PC2', 'ok', 'PC1 ping PC2 验证互通']] },
  'dhcp-relay': { post: [['PC1', 'ipconfig', { re: '192\\.168\\.10\\.\\d+[\\s\\S]*192\\.168\\.10\\.254' }, 'PC1 拿到 192.168.10.x、网关 192.168.10.254']] },
  'acl': { pre: [['PC1', 'ping 192.168.20.10', 'ok', '（配置前）两条路都通'], ['PC1', 'ping 192.168.30.10', 'ok', '（配置前）两条路都通']], post: [['PC1', 'ping 192.168.20.10', 'fail', '192.168.20.10 应该不通了'], ['PC1', 'ping 192.168.30.10', 'ok', '192.168.30.10 仍然通'], ['SW1', 'display acl 3000', { re: 'rule 5 deny[\\s\\S]*rule 10 permit' }, 'display acl 3000 查看规则']] },
  'nat': { pre: [['PC1', 'ping 8.8.8.2', 'fail', '（配置前）私网地址直接出公网被丢弃']], post: [['PC1', 'ping 8.8.8.2', 'ok', '再 ping 8.8.8.2 应该通了'], ['R1', 'display nat session all', { re: '8\\.8\\.8\\.2' }, 'display nat session all 查看转换表项']] },
  'nat-server': { pre: [['PubPC', 'ping 100.1.1.2', 'ok', '（配置前）PubPC ping 100.1.1.2 通（到 R1 自己）']], post: [['PubPC', 'ping 100.1.1.2', 'ok', 'PubPC 再 ping 100.1.1.2'], ['R1', 'display nat server', { re: '100\\.1\\.1\\.2[\\s\\S]*192\\.168\\.10\\.10' }, 'display nat server 看映射表'], ['R1', 'display nat session all', { re: '192\\.168\\.10\\.10' }, 'display nat session all 看会话（报文被打到内网服务器）']] },
  'mgmt': { post: [['R2', ['telnet 10.0.0.1', 'admin', 'Huawei@123'], { re: '<R1>' }, 'R2 telnet 10.0.0.1，输入用户名 admin、密码 Huawei@123，登录成功后终端切到 R1']], skip: ['登录后在 R1 上敲 display ip interface brief：界面终端会切到 R1 标签，脚本里的 NE.execute 仍对 R2 执行，未自动核对'] },
  'ipv6': { post: [['PC1', 'ping ipv6 2001:db8:2::10', 'ok', 'PC1 ping ipv6 2001:db8:2::10 通了就成功']], skip: ['display ipv6 neighbors 为观察项，未核对内容'] },
  'srv-dns': { post: [['PC1', 'ping www.lab.cn', 'ok', 'PC1 dns 192.168.1.100 后 ping www.lab.cn 应该能通'], ['PC2', 'http get 200.1.1.1', { re: '200 OK|<html|HTTP/1\\.[01] 200|页面' }, 'PC2 http get 200.1.1.1 应该能看到页面']] },
  'fw-policy': { pre: [['PC1', 'ping 10.1.1.10', 'fail', '（配置前）被缺省策略 deny']], post: [['PC1', 'ping 10.1.1.10', 'ok', 'PC1 再 ping 一次 —— 通了'], ['FW1', 'display firewall session table', { re: '10\\.1\\.1\\.10' }, 'display firewall session table 看会话']], skip: ['「把 action 改成 deny 再试」为观察题'] },
  'vrrp': { post: [['PC1', 'ping 10.0.0.3', 'ok', 'PC1 ping 10.0.0.3 应该能通'], ['R1', 'display vrrp brief', { re: 'Master' }, 'display vrrp brief 看谁是 Master（R1 优先级 120）']], skip: ['「shutdown R1 GE0/0/2 看 R2 接管」未核对（需改配置）'] },
  'linux-srv': { skip: ['方案库没有 linux-srv 的成品配置（LABLIB.answers 无此键），目标需要 vi 编辑区域文件，未自动核对'] },
  'ipsec': { post: [['PC1', 'ping 192.168.2.10', 'ok', 'PC1 ping 192.168.2.10 通'], ['R1', 'display ipsec sa', { re: 'ESP|SPI|spi' }, 'R1 display ipsec sa 看建立的隧道']] },
  'fault-trunk': { pre: [['PC1', 'ping 192.168.1.20', 'fail', 'PC1 ping 192.168.1.20 —— 不通']], post: [['PC1', 'ping 192.168.1.20', 'ok', '改好两端再 ping —— 应该通']] },
  'fault-arp': { pre: [['PC1', 'ping 192.168.10.254', 'ok', 'ping 网关是通的'], ['PC1', 'ping 192.168.20.10', 'fail', 'ping 192.168.20.10 不通']], post: [['PC1', 'ping 192.168.10.254', 'ok', '补齐后两处都要通'], ['PC1', 'ping 192.168.20.10', 'ok', '补齐后两处都要通']] },
  'fault-acl': { pre: [['PC1', 'ping 192.168.2.100', 'fail', 'PC1 ping 192.168.2.100 —— 不通'], ['PC2', 'ping 192.168.2.100', 'fail', 'PC2 也不通']], post: [['PC1', 'ping 192.168.2.100', 'fail', '（实验说明：本来只想禁止一台 PC）修复后 PC1 仍被禁止'], ['PC2', 'ping 192.168.2.100', 'ok', '（实验说明：结果全公司都访问不了）修复后其他 PC 恢复访问']], skip: ['修复后的预期取自实验说明 desc，目标 goals 未写明'] },
  'fault-nat': { pre: [['PC1', 'ping 200.1.1.10', 'fail', 'PC1 ping 200.1.1.10 —— 不通'], ['PC1', 'ping 192.168.10.1', 'ok', '但 ping 192.168.10.1（网关）是通的']], post: [['PC1', 'ping 200.1.1.10', 'ok', '改对网段后再 ping'], ['R1', 'display nat session all', { re: '200\\.1\\.1\\.10' }, 'display nat session all 确认产生了转换表项']] },
  'fault-fw': { pre: [['PC1', 'ping 10.1.1.10', 'fail', 'PC1 ping 10.1.1.10 —— 不通']], post: [['PC1', 'ping 10.1.1.10', 'ok', '把漏掉的接口加进区域，再 ping']] },
  'fault-ospf': { pre: [['PC1', 'ping 192.168.2.10', 'fail', 'PC1 ping 192.168.2.10 —— 不通']], post: [['R1', 'display ospf peer', { re: 'Full' }, '统一区域后等邻居 Full'], ['PC1', 'ping 192.168.2.10', 'ok', '再 ping']] },
  'c-vlan': { post: [['PC1', 'ping 192.168.10.2', 'ok', 'PC1 ping 192.168.10.2（通）'], ['PC1', 'ping 192.168.20.2', 'fail', 'ping 192.168.20.2（不通，不同 VLAN）'], ['SW1', ['enable', 'show vlan brief'], { re: '\\b10\\b[\\s\\S]*\\b20\\b' }, 'show vlan brief']] },
  'c-roas': { post: [['PC1', 'ping 192.168.20.10', 'ok', 'PC1 ping 192.168.20.10 通']] },
  'c-ospf': { post: [['PC1', 'ping 192.168.2.10', 'ok', 'PC1 ping 192.168.2.10 通']] },
  'c-nat-dhcp': { post: [['PC1', 'ipconfig /renew', { re: '\\d+\\.\\d+\\.\\d+\\.\\d+' }, 'PC1 ipconfig /renew 拿到地址'], ['PC1', 'ping 203.0.113.10', 'ok', 'ping 203.0.113.10 通'], ['EDGE', ['enable', 'show ip nat translations'], { re: '203\\.0\\.113' }, 'EDGE show ip nat translations']] },
  'c-asa': { post: [['PC1', 'ping 203.0.113.10', 'ok', 'PC1 ping 203.0.113.10 通'], ['NET', 'http get 203.0.113.5', { re: '200 OK|<html|HTTP/1\\.[01] 200|页面' }, 'NET 上 http get 203.0.113.5 能打开网页'], ['NET', 'ping 192.168.1.10', 'fail', 'NET ping 192.168.1.10 不通']] },
  'c-ssh': { post: [['PC1', ['telnet 192.168.1.1', 'admin', 'Admin@123'], { re: 'R1[#>]' }, 'PC1 telnet 192.168.1.1，用 admin / Admin@123 登录']] }
};
if (typeof module !== 'undefined') module.exports = E;
