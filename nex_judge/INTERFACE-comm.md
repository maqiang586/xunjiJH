# NEX_COMM 接口（第 6 批 R18 拓扑内通信：状态 / 报错 / 可达 · 纯判定）

全局 `window.NEX_COMM`（Node：`require`）。判定 TFTP / FTP / SNMP / NTP / DNS 客户端命令的结果与报错；服务器描述与可达性由调用方给（或 `reachFromEngine` 只读跑引擎 ping）。不建服务器、不传文件、不改引擎；不读墙钟、无随机。回显与报错**全部 basis='inferred'**（按常见文档示例拟写，未取真机原文逐字核对）。

判定顺序（每个服务都一样）：可达（REACH：NO_ROUTE / TIMEOUT）→ ACL 放不放该端口（ACL：ACL_DENY）→ 服务器开没开服务（SERVICE：SERVICE_DOWN）→ 业务细节（TRANSFER / LOGIN …）。

| 函数 | 说明 |
|---|---|
| `parse(vendor, line)` | 华为/H3C `tftp <ip> get｜put <src> [dst]`、`ftp <ip>`、`ntp-service unicast-server <ip>`；思科 `copy tftp://ip/f flash:[f]`、`copy running-config｜flash:f tftp://ip/f`、`ntp server <ip>`。错误码 E_EMPTY / E_SERVER / E_OP / E_INCOMPLETE / E_FILE（含 ..）/ E_TOO_MANY / E_UNKNOWN |
| `tftp(vendor, cmd, env, local)` | → `{ok, code, stage, bytes, lines, basis}`；code：OK / NO_ROUTE / TIMEOUT / ACL_DENY / SERVICE_DOWN / FILE_NOT_FOUND / NO_SPACE / LOCAL_NOT_FOUND / ACCESS_DENIED / 语法错误码 |
| `ftpSession(vendor, ip, env, {user, pass, ops})` | 220 / 230 / 530 / 550 / 226 逐步；code OK / AUTH_FAILED / PARTIAL / … |
| `snmpGet(env, agentIp, {version, community, user}, agent)` | 团体字错 → TIMEOUT（v1/v2c 代理静默丢，与真机表现一致的推断）；v3 用户不存在 → UNKNOWN_USER |
| `ntpStatus(vendor, env, serverIp)` | 同步 → 层级 = 服务器 + 1；不可达 / 服务器未同步 / 层级 ≥15 / 未配 → 不同步、层级 16；附 display ntp-service status / show ntp status 版式 |
| `dnsResolve(env, serverIp, name)` | OK / NXDOMAIN / TIMEOUT / E_NAME |
| `reachFromEngine(NE, srcDev)` | 返回 `ip → {reachable, code}`，只读执行引擎 ping（无路由 → NO_ROUTE） |

env = `{ reach: bool｜fn｜{reachable,code}, servers: { ip: { tftp:{enabled, files:{名:字节}, writable}, ftp:{enabled, users, files}, ntp:{enabled, stratum, synced}, dns:{enabled, zone:{名:ip}} } }, aclDeny: { 'tftp@ip': true, … } }`
