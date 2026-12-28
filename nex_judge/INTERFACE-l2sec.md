# NEX_L2SEC 接口（第 3 批 R21 二层安全 · 纯判定）

全局 `window.NEX_L2SEC`（Node：`require`）。给「配置 + 状态 + 一个帧/报文」返回动作；状态（已学安全 MAC、绑定表）由调用方持有，函数返回新状态、**不改入参**。时间为虚拟秒（页面里用 `NEX_CLOCK.sec()`）。不接引擎转发（主体归 H）。

| 函数 | 说明 |
|---|---|
| `checkConfig(cfg)` → `{ok, errors, warnings, cfg}` | 补全缺省并校验。`cfg = { vendor, portSecurity:{enable,max,violation,sticky,staticMacs}, dhcpSnooping:{enable,vlans,trusted}, dai:{enable,trusted}, ipsg:{enable,mode:'ip'｜'ip-mac'} }`。错误码 E_MAX / E_VIOLATION / E_MAC / E_STATIC_OVER / E_VLAN / E_IPSG_MODE；警告 W_NO_BINDING_SRC（开了 DAI/IPSG 没开 Snooping） |
| `portSecurity(cfg, state, {srcMac, vlan}, now)` | → `{action:'forward'｜'drop'｜'drop-log'｜'err-disable'｜'drop-port-down'｜'error', learn, newState, log, errDisable:'until-recover'｜'temporary', counters}` |
| `dhcpSnooping(cfg, bindings, msg, now)` | 服务器报文（OFFER/ACK/NAK）只从信任口放行，否则 `UNTRUSTED_SERVER`；信任口 ACK 建绑定（到期 = now+租期），RELEASE/DECLINE 删绑定；→ `{action, reason, bindings}` |
| `liveBindings(bindings, now)` | 去掉到期绑定 |
| `dai(cfg, bindings, arp, now)` | ARP 检测：信任口放行；否则发送者 IP 要在绑定表且 MAC / VLAN / 端口一致。reason：NO_BINDING / MAC_MISMATCH / PORT_OR_VLAN_MISMATCH / MALFORMED |
| `ipsg(cfg, bindings, pkt, now)` | IP Source Guard：ip 模式只比 IP、ip-mac 比 IP+MAC；DHCP 报文本身放行。reason：NO_BINDING / MISMATCH / MALFORMED |
| `violationText(vendor, log, port)` | 违规提示文案，**inferred** |
| `DEFAULTS` / `COMMANDS` | 三家缺省（华为 max 1、restrict；H3C 不限、blockmac；思科 max 1、shutdown）与 9 项功能命令对照，每项 basis |

MAC 写法 xxxx-xxxx-xxxx、xx:xx:xx:xx:xx:xx、xxxx.xxxx.xxxx 都认，内部统一为 xxxx-xxxx-xxxx。
