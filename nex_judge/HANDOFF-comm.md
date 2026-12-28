# HANDOFF · 第 6 批 R18 拓扑内通信：状态 / 报错 / 可达（NEX_COMM，纯判定）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/comm-judge-20261228`（由 H 推）。
- 改动：**只新增** `nex_comm/`；引擎、UI、shell.html 未改。Syslog 已在 R11（NEX_LOG），不重复。

## 做了什么
1. 命令解析与语法校验：华为 / H3C `tftp <ip> get|put`、`ftp <ip>`、`ntp-service unicast-server`；思科 `copy tftp://… flash:`、`copy running-config tftp://…`、`ntp server`。文件名防 `..`。
2. 统一判定顺序：可达（无路由 / 超时）→ ACL → 服务是否开 → 业务（文件不存在、本地空间不足、只读、登录失败、团体字、层级）。
3. TFTP（get / put、备份运行配置）、FTP（220 / 230 / 530 / 550 / 226）、SNMP（团体字错 = 超时、v3 未知用户）、NTP（层级 = 服务器 + 1，失步层级 16）、DNS（NXDOMAIN / 超时）。
4. 三家回显 / 报错行（**全部 inferred**）。
5. `reachFromEngine`：只读跑引擎 ping 取可达性（含「无路由」区分），与 H 的 cable.fault 联动（断链即判失败）。

## 验收
- `node nex_comm/test/comm_test.js` → **31/31**（含基线构建页：两台 AR 真实连线，ping 通 → tftp 成功；拓扑外地址 → NO_ROUTE；H 的 setCableFault 断链 → tftp 失败、NTP 失步；恢复 → 层级 3；判定前后设备与连线不变）。
- 浏览器冒烟（集成构建，界面 NEX_FAULT.set 断链）→ **3/3**。
- 全量回归（集成构建）对基线 82c68a8：见 test/regress_report.md，33 套件全部「相同」PASS；新增套件与 5 个新 e2e 一致；33/33、场景 10/10 私有 N/A。

## 待核对
- 所有回显 / 报错原文是按常见文档示例拟写的推断版式，未取真机原文逐字核对；华为 TFTP 失败时真机报错是否区分「超时 / 无路由」未核实，这里三种都给同一行。
