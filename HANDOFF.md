# HANDOFF · 网络设备模拟器（xunjiJH）交接单

> 给下一个接手的人：先读完这一页再动代码。你交出去的时候，也请用同样的方式更新这一页（做到哪、验收结果、没做的、下一步、验收标准），然后提交推送，再把位置告诉主人。
> 额度快用完时：**先停手 → 提交推送已改好的代码 → 更新本页 → 告诉主人**，不要等额度耗尽。

最后更新：2026-12-30 17:08（北京时间）

## 本轮增量：三批修补与分区 Enter（2026-12-30；仅本地交付，未推送）
- 第一批：`cfg_io.js` 修复配置/拓扑导入的端口占用冲突；导入拓扑优先、旧线替换告警、导入失败尝试恢复旧线；拓扑测试 11/11。独立补丁 `dist/xunjiJH-v0.38.2-batch1.patch`，页面 `dist/网络设备模拟器-v0.38.2-批次1.html`。
- 第二批：`display vlan summary` 输出静态 VLAN 数量与连续范围，未建模的动态/预留 VLAN 明确为 0；官方资料对照已标出未真机验证。show 测试 7/7，拓扑测试 11/11。独立补丁 `dist/xunjiJH-v0.38.2-batch2.patch`，累计页面 `dist/网络设备模拟器-v0.38.2-批次2.html`。
- 第三批：新增 `test/r8_coverage.json` 与 `test/r8_coverage_check.py`，743 条样本逐条映射到 19 类；新增 README 上真机前清单；R8 自检 7/7。配置类别 16/18 有场景关联，明确缺口为 BGP 7 条、EIGRP 3 条；10 条需先配前置、ASA `nat (inside,outside) dynamic interface` 1 条被模拟器标为不支持。命令级全量覆盖和真机证据均未宣称。独立补丁 `dist/xunjiJH-v0.38.2-batch3.patch`，累计页面 `dist/网络设备模拟器-v0.38.2-批次3.html`。
- 分区标题修复：`topo_zones.js` 改为同步聚焦并选中标题输入框；真实 Chromium 在最终构建页和交付页各连续测试 30/30，均无页面错误。测试脚本：`test/zone_enter_30.py`。
- 最终版本 `VERSION=0.38.3`。累计增量补丁 `dist/xunjiJH-v0.38.3.patch`；页面 `dist/网络设备模拟器-v0.38.3.html` 与 `dist/网络设备模拟器-v0.38.3-交付.html`。最终页回归：R8 7/7、show 7/7、线缆 11/11、Enter 30/30 × 2。`nex_regress/` 无本轮差异。

## 0. 工作队列（主人 2026-12-25 16:18 排定，做完一批自动接下一批，额度到 85% 前交接停）
| # | 批次 | 状态 |
|---|---|---|
| 1 | 合并 PR #1（R11+R12 nex_hw/）、PR #2（R10+R13 nex_ops/），集成回归 | 已完成 ✅：合并 1a986ba、97af506；shell.html 在 cfg_check.js 后接 nex_ver / nex_log / nex_port / nex_netq；R11+R12 71/71、R10+R13 53/53、两份浏览器冒烟 4/4；全量回归不回退（见 1o 节） |
| 2 | R9 重启与保存（save / write memory 落盘、reboot / reload 从已保存配置启动、未保存改动丢失、重启前保存提示、display saved-configuration / show startup-config） | 已完成 ✅：r9_reboot 22/22，见 1p 节 |
| 3 | 全量回归 + 真浏览器用户路径（双击设备、命令行入口、保存编辑），逐项报数 | 已完成 ✅：新增 test/e2e_reboot.py 14/14（双击进命令行→改配置→save→再改→reboot 不保存丢改动→重启后编辑保存再重启保留→连线不断→导出含保存配置→左侧命令行入口→无页面错误）；全量回归数字见 1p 节（同口径全过，R10+R13 51/53 是小哈测试第 27 行待改，改后 53/53） |
| 4 | 重打 Windows 包（含 R1–R13），更新下载入口 | 已完成 ✅：download/NetSim-win64-v0.25.0.zip（102,180,298 字节，sha256 前16位 1673cf7c018a44cf，第 6 批后重打，Electron 33.2.1，未签名、未在真 Windows 实测），替换 v0.21.0 / v0.24.0；README 下载表、download/使用说明.txt 已改 |
| 5 | 集成小哈后续 PR（框选对齐等 4 批，逐个审查、合并、回归、推送） | 已完成 ✅：PR#3 合并 51ca005，集成见 1v 节（第三十一批） |
| 6 | 网页细节与最终单文件版 | 已完成 ✅：选中连线出「连线质量（模拟值）」面板（时延 / 抖动 / 丢包，调 NEX_NETQ.setLink，全 0 = 不设置，netq_ui.js，e2e_netq_ui 7/7）；华为 shutdown 口 `display interface` 首行改为 `current state : Administratively DOWN`（小哈 R11 转来的差异，已一致）；单文件 release/网络设备模拟器_20261225b.html = download/网络设备模拟器.html |
| 7 | 更新 HANDOFF，附统计表和额度 | 已完成 ✅（2026-12-25 17:20，见 1q 节）；之后小哈新 PR 到了按第 5 批流程做 |
| 6b | 收尾小批（主人 17:29）：License 演示开关界面入口、修 HANDOFF 过时处、回归、最终单文件 | 已完成 ✅（第二十六批，见 1r 节） |
| 6c | 主人 18:27：R9 遗留 startup saved-configuration、连线质量进导出/图库、回归、Windows v0.26.0 | 已完成 ✅（第二十七批，见 1s 节） |
| 7b | 主人 19:49：真机对齐下一阶段 R14–R23，计划表与队列见「真机对齐下一阶段计划表」节 | 进行中：第二十九批计划表已写，第三十批 R14 起自动接 |
| 6d | 主人 19:28：收尾验收小批（全量回归、真浏览器用户路径、下载入口一致性、统计表） | 已完成 ✅（第二十八批，见 1t 节） |
接手顺序：从表里第一个「未开始 / 进行中 / 部分」往下做；每批推 GitHub 并更新本表。
额度规矩（主人 2026-12-25 16:58）：按月额度做完为止，不在 85% 停；只有实在到顶前才推 GitHub、写 HANDOFF 再停。

## 0. 规矩（主人定的，不要改）
- 参考：拓扑编辑交互参考 GNS3 Web UI（GPL，只参考交互不拷代码）、eNSP 式拓扑（只看）；底座 NE_HWSIM（MIT）。
- 源码以本仓库为准；GitHub 上别人的项目只作参考，功能自己写；**没开源许可的只看不抄**。engine/ 源自 NE_HWSIM（MIT），生成文件开头保留其许可。
- **排错模式、配置体检、数据包动画三个模块归小哈写，我们不写**；我们只做左侧栏入口、接口对接和最后集成（接口约定见第 4 节）。
- 简短中文、北京时间；做完一次交付（单文件 html 作附件）；额度不够就停在能交付的批次并说明停在哪。
- 公开仓库**不放现网数据**：`sites/`、`topo_dgfj.js`、`test/run.js`、`test/scenes.js` 不上传（build.py 缺文件自动跳过）。

## 1. 怎么构建、怎么验收
```
python3 build.py                       # → dist/网络设备模拟器.html
cd test && npm install                 # 首次
node cmd_gap.js && python3 gap_table.py   # 743 条命令真敲 → cmd_gap.json / 缺口表.csv / 汇总
node func_partial.js                   # 「部分支持」功能实测（ACL 端口号、syslog、SNMP、NTP，三家）
node ui_check.js                       # 左侧栏、图标模式、分区框、三入口接口
python3 zone_persist.py                # 分区框保存（真浏览器，需 pip install playwright && playwright install chromium）
python3 test/e2e_lib.py                # 第十一批真浏览器：分区框拖动、端口名悬停、拓扑图库（21 项）
node test/diag_int.js                  # 诊断三模块集成核对：入口、33 实验排错 vs 引擎 ping、体检、动画、ACL 默认拒绝
(cd nex_diag && node test/run_all.js)  # 小哈三模块自带用例 107/107
node acl_default.js                    # 接口 ACL 未命中=拒绝，三家 3/3（华为 traffic-filter / H3C packet-filter / 思科 access-group）
python3 e2e_web.py                    # 真浏览器端到端 15/15：分区框、命名保存载入、导出→清空→导入、拓扑文件、光纤黄/网线绿接线
node run.js && node scenes.js          # 回归（不在公开仓库，在主人那边的工作目录）：须 33/33 往返一致、对照差异 0、场景 10/10
```

## 1b. 收尾验收批结果（2026-12-24 16:50 北京时间，基于第十一批 a1a1ac3，全量重跑）
| 项目 | 命令 | 结果 |
|---|---|---|
| 743 条（华为 314 / H3C 166 / 思科 263） | `node cmd_gap.js && python3 gap_table.py` | 742/743（华为 314/314、H3C 166/166、思科 262/263；唯一不支持是 ASA 全局 `nat (inside,outside) dynamic interface`，真机同样报错） |
| 扩展清单（743 之外） | `node cmd_ext.js` | 236/236（华为 71、H3C 43、思科 122；含 4 条需先配前置） |
| 扩展往返 | `node ext_rt.js` | 3/3 |
| 33 实验往返 | `node run.js` | 33/33，对照差异 0，H3C ping 6/6 |
| 场景 | `node scenes.js` | 10/10 |
| UI 冒烟 | `node ui_check.js` | 全 true，页面错误 无（本批把 jsdom 缺 matchMedia 的噪声按 run.js 同口径过滤） |
| 部分支持功能（LACP 7 组合等） | `node func_partial.js` | 7/7 一致 |
| ACL 未命中默认拒绝 | `node acl_default.js` | 3/3 |
| 诊断集成 | `node diag_int.js` | 通过 |
| 小哈三模块 | `(cd nex_diag && node test/run_all.js)` | 107/107，浏览器冒烟通过 |
| 分区框保存 | `python3 zone_persist.py` | 刷新/命名保存/json/txt 四条路都不丢 |
| 真浏览器 e2e | `python3 e2e_web.py` / `python3 e2e_lib.py` | 19/19 / 21/21 |
- 本批改动文件：`test/ui_check.js`（过滤 jsdom matchMedia 噪声）、`HANDOFF.md`。功能代码未改。
- 额度（验收时）：周 66%（2027-01-05 16:11 重置），日 0%（2026-12-25 16:13 重置）。
- 环境提示：playwright 装在用户目录，`sudo playwright install-deps` 要写成 `sudo env PYTHONPATH=$HOME/.local/lib/python3.12/site-packages python3 -m playwright install-deps chromium`。

## 真机对齐计划表（主人 2026-12-24 定「超真机去做」）
对照基准：华为 S5700/AR 系列 VRP V200R010、H3C S5130 Comware 7（R31xx）、思科 IOS 15 / IOS-XE 16、ASA 9.x 的官方命令参考与配置手册；改一处在「依据」栏写明手册章节或命令原文。

| 批次 | 内容 | 验收标准 | 状态 |
|---|---|---|---|
| R1 | 华为/H3C 二层：VLAN、Access、Trunk、STP 的配置导出与显示。① `vlan batch` / trunk 放行列表连续号写成 `10 to 20`；② trunk `port trunk pvid vlan` 导出不丢；③ Access 口导出带 `port link-type access`；④ H3C 导出文件用 Comware 写法（`vlan 10` 分段、`port access vlan`、`port trunk permit vlan`、`Vlan-interface`），不再混华为写法；⑤ 去掉开头重复的 `#`；⑥ `display port vlan`、H3C `display port trunk` 按真机格式 | 新测试 r1_l2.js：导出文本逐行对照手册样例；导出→清空→导入→再导出一致；743 条 742/743 不回退；33/33、场景 10/10、e2e 全过 | 已完成 ✅（第十五批） |
| R2 | 华为/H3C 二层协议行为：Trunk 默认放行 VLAN 1（`undo port trunk allow-pass vlan 1`）、STP 默认模式 MSTP（真机缺省）及导出、`display stp brief` 端口角色/状态、边缘口与 BPDU 保护 | 连通性按真机（VLAN 1 走 trunk）；33 实验对照基线同步说明；STP 根桥/阻塞口与三模块 stpView 一致 | 已完成 ✅（第十六批） |
| R3 | 三层：接口 IP、静态路由、OSPF、RIP。`display ip routing-table` 格式与优先级/开销、OSPF 邻居状态（Down/Init/2-Way/ExStart/Exchange/Loading/Full）与 DR/BDR、默认值（cost、hello/dead）与导出顺序 | display 输出逐字段对照手册样例；路由表优先级（直连 0、OSPF 10、静态 60、RIP 100）一致；OSPF 实验往返一致 | 已完成 ✅（第十七批，华为；H3C 显示格式留到 R7 前补） |
| R4 | ACL / NAT / 防火墙：规则号缺省步长 5、`display acl` 计数格式、NAT Easy IP/地址池/NAT Server 导出与 `display nat session`、安全策略缺省动作 | ACL/NAT 实验对照；导出语法逐行对照手册 | 已完成 ✅（第十八批） |
| R5 | DHCP、VRRP、链路聚合（Eth-Trunk/Bridge-Aggregation/Port-channel，LACP 状态） | display 格式、协商规则对照手册；func_partial LACP 7 组合不回退 | 已完成 ✅（第十九批） |
| R6 | 思科 IOS / ASA：`show running-config` 顺序与缺省行（`!` 分隔、`no shutdown` 呈现）、`show ip interface brief` / `show vlan brief` / `show ip route` 格式、ASA nameif/security-level | 输出逐行对照；思科 262/263 不回退 | 已完成 ✅（第二十批） |
| R7 | 报错与提示原文：三家报错全面核对（A 批对照表 typical 20 格逐条按手册定稿），不自创说法 | ERRORS_TABLE 每格有依据；cw_err、a6_check、sim_check 全过 | 已完成 ✅（第二十一批；H3C 部分原文待真机核对，见 1m） |
| R8 | 配置可搬真机：导出配置自检（按厂商语法逐行校验、默认值不重复写、视图顺序正确），出一份「上真机前核对清单」 | 33 实验导出全部过自检；清单写进 README | 已完成 ✅（第二十二批；2026-12-30 复核：自检 7/7、743/743 样本映射、19 类齐全；配置类别 16/18 有场景；BGP 7 条、EIGRP 3 条缺场景；10 条需前置、ASA 样本 1 条不支持；无真机证据） |
| R9 | 重启与保存：`save` / `write memory` 落盘、`reboot` / `reload` 后从已保存配置启动、未保存的改动丢失、重启前「配置已更改，是否保存」提示、`display saved-configuration` / `show startup-config`、`startup saved-configuration` 指定下次启动文件 | 改配置→不保存→重启→配置回到上次保存；保存后重启不变；三家提示原文对照手册；导出/图库存的是运行配置还是保存配置写清 | 已完成 ✅（第二十四批；浏览器路径 e2e_reboot 14/14 第二十五批；`startup saved-configuration` / 思科 `boot config` 指定下次启动文件第二十七批） |
| R10 | 固件版本与 License：`display version` / `show version` 按真机格式（版本号、补丁、运行时间、型号、内存/Flash 行）随型号变化；`display license` / `show license`；未授权功能（如 AR 的部分高级特性、防火墙 IPS）给真机式受限提示 | 三家版本输出逐行对照手册样例；运行时间随模拟时间增长；受限提示原文有依据 | 已完成 ✅（小哈 PR #2 nex_ops/nex_ver.js，第二十三批集成；License 演示开关界面入口 lic_ui.js 第二十六批） |
| R11 | 日志与告警：`display logbuffer` / `display trapbuffer` / `show logging` 格式（时间戳、模块/级别/助记符）；端口 up/down、OSPF 邻居变化、STP 拓扑变化、登录/配置变更等常见日志按真机原文生成；`info-center` / `logging` 级别过滤生效 | 拔线、改配置、邻居变化各产生一条真机格式日志；级别过滤对照手册；Syslog 服务器收到同样内容 | 已完成 ✅（小哈 PR #1 nex_hw/nex_log.js，第二十三批集成） |
| R12 | 硬件端口与光模块：`display interface` / `show interfaces` 的物理状态、速率、双工、协商、MTU、计数器格式；光口 `display transceiver` / `show interfaces transceiver` 的模块类型、波长、收发光功率、温度（模拟值）；电源/风扇/温度 `display device` / `show environment` | 输出格式逐行对照；拔线/shutdown 状态变化正确；光功率标注为模拟值 | 已完成 ✅（小哈 PR #1 nex_hw/nex_port.js，第二十三批集成；华为 shutdown 口 Administratively DOWN 第二十五批修） |
| R13 | 时延与丢包模拟：ping/tracert 时延按链路类型与跳数给出带波动的数值，链路可设丢包率/时延（拓扑连线属性），ping 结果的统计行随之变化 | 可调参数生效、有波动；回显注明为模拟值；默认值下 33 实验连通结果不变 | 已完成 ✅（小哈 PR #2 nex_ops/nex_netq.js，第二十三批集成；连线质量面板 netq_ui.js 第二十五批） |

**模拟到什么程度 / 仍不对齐什么**：
- 硬件：端口状态、光模块、电源风扇温度按真机格式显示（R12），数值为模拟值；不模拟板卡热插拔、硬件故障的真实电气表现。
- 性能：时延、丢包按参数模拟并带波动（R13），标明是模拟值；不承诺和真机实测一致，不模拟真实转发速率、带宽争用、CPU/内存负载。
- 固件版本与 License：显示与受限提示按真机格式（R10）；不做真实升级、补丁加载、License 文件校验。
- 日志告警：格式、级别、常见日志按真机原文（R11）；不覆盖全部告警 ID。
- 重启保存：保存/重启/丢失行为按真机（R9）；重启按瞬时完成，不模拟启动耗时与 BootROM 交互。
- 协议定时器按简化处理（收敛瞬时）；大规模表项容量不模拟；加密只模拟协商结果；SNMP/NTP/Syslog/AAA 只在拓扑内通信；版本间细小差异以基准版本为准。
- 安排顺序理由：先做二层/三层/安全（R1–R8，配置能不能直接上真机，影响最大）；R9 重启保存紧随其后（影响「配置是否丢」）；R10–R12 是显示类，改动独立、风险小；R13 时延丢包会动 ping 回显，放最后并保证默认值下实验结果不变。

## 1x. 第三十四批：H1 待改第 1 条 display ip interface brief 版式（2026-12-25 20:55 北京时间）
- engine/vrp/04_display.js 重写 cmdDisplayIpInterfaceBrief：华为按 S/AR 命令参考示例——图例 4 行、物理/协议 UP/DOWN 计数 4 行、列 `Interface / IP Address/Mask / Physical / Protocol`；只列三层接口（路由口、子接口、Vlanif、LoopBack、NULL0），交换机二层口不再列出；shutdown 显示 `*down`；LoopBack、NULL0 协议 `up(s)`；Vlanif 物理状态按 VLAN 内有无 up 的端口。H3C 改为 Comware 7 版式：图例 2 行 + `Interface / Physical / Protocol / IP address/Mask / VPN instance / Description`，接口名缩写（Vlan1、GE1/0/1、Loop0）。核查过解析处：思科 show ip interface brief 不经此输出，其他只在提示文字里提到，无需改。
- 待真机核对：S5700 的 MEth0/0/1 管理口模拟器没有，故不列；两家列宽按示例目测。
- 对照清单更新为 一致 10、已修 9、待核对 2；r_h1_doc.js 23/23。
- 全量回归：742/743；扩展 382/382、往返 3/3；33/33、差异 0、H3C ping 6/6；场景 10/10；诊断通过；三模块 520/520；A 批 58/58；R1–R9、R9 补、R14、H1 全过；R11+R12 71/71；R10+R13 53/53；小哈 PR#3 全过；e2e 全过，无一项失败。
- Windows v0.30.0；最终单文件 release/网络设备模拟器_20261225h.html。

## 1zf. 第四十二批：R19 第二片 故障注入界面入口与拓扑标记（2026-12-26 01:40 北京时间）
- 新增 fault_ui.js（window.NEX_FAULT）：连线右键弹菜单——模拟线缆断开（cut）/ 模拟光模块无光（optic-down，仅光纤线）/ 模拟大量 CRC 错包（不断链）/ 恢复链路（当前：…）/ 删除连线。设故障后重算 OSPF/RIP/STP、保存、重画并 toast。触摸端长按仍是删除（手机版不做）。
- engine/ui/09_render.js：故障线（cableBroken）画红色虚线、线为 dead，中点上方 ⚡ 标记，悬停说明「链路故障：线缆断开（右键可恢复）」；连线提示改为「右键：模拟故障、恢复或删除」；右键改走 NEX_FAULT.menu（没有该模块时仍直接删除）。23_boot.js 导出 UI.removeCable。
- cable.fault 随拓扑保存（localStorage / 导出），刷新后仍在。字段与小哈一致，三模块未改。
- H1：本片只改界面，不涉及新华为命令（显示类已在第四十一批对照行覆盖），未加行，仍 27 行。
- 验收 test/r19_fault_ui.js 13/13（右键菜单、断开后标记与 ping 不通、保存带 fault、恢复、CRC 不断链、光口无光、删除）；全量回归 742/743、扩展 382/382、33/33、差异 0、场景 10/10、往返 3/3、520/520、A 批 58/58、R1–R19 各项、R10–R13 53/53、R11+R12 71/71 全过。浏览器 e2e 未跑（沙箱缺 playwright）。
- Windows v0.38.0；最终单文件 release/网络设备模拟器_20261226b.html。
- 下一片：按主人 2026-12-26 01:29 队列转 R16 最小一片（R19 余下光模块拔出 / 端口物理故障 / 掉电上电留后）。

## 1ze. 第四十一批：R19 第一片 连线故障 cable.fault（2026-12-26 00:40 北京时间）
- engine/core/03_net.js：新增 Net.cableFault / cableBroken / physUp / setCableFault。字段与小哈 NEX_DIAG（diag/common.js cableFault）一致：cable.down===true 或 cable.fault 为 true / 非空字符串（'none'|'ok'|'up' 视为无故障）；'crc' 只丢包不断链，其余（down/cut/flapping/optic-down/peer-power-off…）按物理中断。portUp 也看故障。
- 引擎按断链处理：deliverL2 跳过故障线（ping、OSPF/RIP 邻接、ARP 都走它）；l3Interfaces 的 up（05_vrrp、10_ipv6）、STP（13_stp）、OSPF 起点（11_ospf）、ping 出口（09_ping）、ospf_timers.ifUp、lacp_timers、hark_cisco.linkUp 改用 physUp；华为 display interface 首行 DOWN、display ip interface brief down、Eth-Trunk 成员 Unselect。
- display ip routing-table：物理 down 的接口（未接线 / shutdown / 故障）不再列 Direct 路由（原来全列，和 routeLookup 不一致），按真机。
- 小哈三模块未改；nex_port 仍可从 NE.Net.peerOf 拿到 cable 读 fault。
- H1 清单加 1 行（接口/路由表 链路故障，已修），共 27 行：一致 10、已修 15、待核对 2。
- 验收 test/r19_fault.js 15/15（三角 OSPF 故障前/中/后 ping、邻居、路由改走备份、crc 不断链、PC 经交换机、cable.down）；全量回归 742/743、扩展 382/382、33/33、差异 0、场景 10/10、往返 3/3、BGP 邻居 10/10、520/520、A 批 58/58、R1–R15 各项、R10–R13 53/53、R11+R12 71/71 全过。浏览器 e2e 未跑（沙箱缺 playwright）；UI 上设故障的入口未做（由小哈 UI 或后续批次接 setCableFault）。
- 待真机核对：flapping 实为反复 up/down，这里按持续 down；故障时华为 display interface 的 Line protocol 行与 down 原因字段。
- Windows v0.37.0；最终单文件 release/网络设备模拟器_20261226a.html。
- 下一片：R19 光模块拔出（port.transceiver.present=false → 端口 DOWN，与 nex_port 字段一致），再端口物理故障、设备掉电/上电。

## 1zd. 第四十批：R15 BGP 定时器最小一片（2026-12-25 23:40 北京时间）
- route_plus.js：`peer X timer keepalive K hold H` 原来只接受、不存、不导出，现按华为 AR 命令参考校验（keepalive 0–21845，hold 0 或 3–65535，越界 Wrong parameter），存入并导出 `peer X timer keepalive K hold H`。
- 保持时间：已 Established 的会话因路由丢失收不到 Keepalive 时，保持 Established 到协商保持时间（两端 hold 取小，缺省 180 秒；任一端 0 表示不检测）到期再 Down，原因写「保持时间 N 秒到期」。按虚拟时钟。直连失败、AS 不符等配置错误仍立即 Idle。
- 简化与待真机核对：保持期间只保留邻居状态显示，BGP 路由按可达性即时重算；hold 须 ≥3×keepalive 时真机的提示原文未取到（模拟器不拦）；EBGP 直连口 down 的快速断开（fast-external-fallover）沿用原立即 Down。
- H1 清单加 1 行（BGP peer timer，已修），共 26 行：一致 10、已修 14、待核对 2。
- 验收 test/r15_bgp_timer.js 11/11；全量回归 742/743、扩展 382/382、33/33、差异 0、场景 10/10、往返 3/3、BGP 邻居 10/10、520/520、A 批 58/58、R1–R15 各项、R10–R13 53/53、R11+R12 71/71 全过。浏览器 e2e 仍因沙箱缺 playwright 未跑（本片未改页面）。
- Windows v0.36.0；最终单文件 release/网络设备模拟器_20261225n.html。
- R15 剩余：BGP 状态机细节（Idle/Connect/Active/OpenSent/OpenConfirm 过渡、ConnectRetry 32 秒），可选。之后按队列 R19 → R16 → R18 → R20 → R17 → R21 → R22 → R23。

## 1zc. 第三十九批：R15 LACP 第三片 超时计时（2026-12-25 23:35 北京时间）
- lacp_timers.js（新）：包住 NEX_AGG.memberUp。协商通过过的 LACP 成员，对端停发 LACPDU（退出聚合、改手工等，物理仍 up）后，从首次看到协商失败起本端保持 Selected 并转发，满超时才 Unselect：短超时 3 秒（华为 Eth-Trunk `lacp timeout fast`、H3C 成员口 `lacp period short`），缺省长超时 90 秒。物理断开（拔线、任一端 shutdown）立即 Unselect。手工模式不适用。按虚拟时钟。依据 IEEE 802.1AX 与华为命令参考 lacp timeout。
- comware.js：新增 H3C 成员口 `undo port link-aggregation group`（原来不认），映射 undo eth-trunk。
- H1 清单加 1 行（lacp timeout，已修），共 25 行：一致 10、已修 13、待核对 2。
- 验收 test/r15_lacp_timeout.js 11/11；r15_lacp_neg 8/8 不变；全量回归 742/743、扩展 382/382、33/33、差异 0、场景 10/10、往返 3/3、520/520、A 批 58/58、R1–R15 各项、R10–R13 53/53、R11+R12 71/71 全过。浏览器 e2e 仍因沙箱缺 playwright 未跑（本片未改页面）。
- 简化与待真机核对：超时从「模拟器首次观察到对端停发」起算（页面每次刷新都会观察，实际等同于停发时刻）；超时期间单向转发黑洞未单独模拟。
- Windows v0.35.0；最终单文件 release/网络设备模拟器_20261225m.html。
- 下一片：BGP 定时器最小一片（keepalive 60 / hold 180 缺省、timer keepalive/hold 协商取小、hold 超时邻居 Down，虚拟时钟），然后 R19。

## 1zb. 第三十八批：R15 LACP 第二片 成员 Selected 按对端协商（2026-12-25 22:45 北京时间）
- engine/vrp/04_display.js：display eth-trunk 的成员 Status 改为「线缆 up 且 NEX_AGG.memberUp 协商通过」才 Selected，否则 Unselect。转发面（04_l2l3.js 63 行）原本已用 NEX_AGG.memberUp（cisco_plus.js），显示与转发现用同一判定：LACP 对手工、对端未聚合、两端 passive 都不成组不转发。
- comware.js：H3C `lacp mode passive` 同时把端口记为 lacpRole=passive，参与协商（第三十七批只落配置）。
- H1 清单加 1 行（Eth-Trunk/LACP 已修），共 24 行：一致 10、已修 12、待核对 2。
- 验收 test/r15_lacp_neg.js 8/8；全量回归 742/743、扩展 382/382、33/33、差异 0、场景 10/10、往返 3/3、520/520、A 批 58/58、R1–R15 各项、R10–R13 53/53、R11+R12 71/71 全过。浏览器 e2e 仍因沙箱缺 playwright 未跑（本片未改页面交互）。
- Windows v0.34.0；最终单文件 release/网络设备模拟器_20261225l.html。
- 下一片：LACP timeout 计时（对端成员口 shutdown → 本端按 fast 3 秒 / slow 90 秒后 Unselect，虚拟时钟），然后 BGP 状态机。仍待真机核对：华为 lacp 对端未聚合时成员口 Status 是否显示 Unselect（按配置指南推断）。

## 1za. 第三十七批：R15 LACP 第一片 H3C 成员口命令（2026-12-25 22:40 北京时间）
- comware.js：成员口 `lacp mode passive`、`lacp period short` 由 Unrecognized 改为识别并写进成员口配置（重复输入只留一行），导出→导入→再导出一致。依据 Comware 7 二层链路聚合命令参考。只落配置，协商效果（两端 passive 不聚合、短超时 3×1 秒）留到下一片。华为 S 系列无 lacp mode passive，仍报错（测试已覆盖）。
- H1：本片是 H3C 命令，不涉及华为命令族，不加对照行（清单仍 23 行）。
- 验收 test/r15_lacp_h3c.js 7/7；全量回归 742/743、扩展 382/382（华为 123、H3C 84、思科 175）、33/33、差异 0、场景 10/10、往返 3/3、520/520、A 批 58/58、R1–R15 各项与 R10–R13 53/53、R11+R12 71/71 全过。浏览器 e2e 本次未跑：沙箱 playwright 丢失（本片未改页面代码，下一接手先按「已知注意」重装再补跑）。
- Windows v0.33.0；最终单文件 release/网络设备模拟器_20261225k.html。
- 下一片：华为 Eth-Trunk LACP 成员 Selected 按对端协商（两端模式不一致、两端 passive → Unselect 且不转发），见 1z 的 LACP 摸底 ②；之后 timeout 计时 ③、BGP。

## 1z. 第三十六批：R15 第二部分 STP 端口状态随 forward-delay 推进（2026-12-25 21:40 北京时间）
- stp_timers.js（新）：STP 模式下端口当上根/指定端口后，display stp brief 的 State 按虚拟时钟 DISCARDING → LEARNING → FORWARDING（各 forward-delay，缺省 15 秒）；RSTP/MSTP（华为缺省 MSTP）点到点立即 FORWARDING，对端为 STP 模式时退回慢速；边缘端口立即转发；换线或改模式重新计时。依据 IEEE 802.1D/802.1w 与华为 STP/RSTP/MSTP 配置指南。简化：转发面仍按角色即时生效（真机 Learning 结束前不转发），记入「仍不对齐」。
- vrp_plus.js：新增 `stp timer forward-delay <厘秒>`（400–3000，100 的倍数，越界报 Wrong parameter，写进配置）；原先的 `stp timer .+` 通配记行改为排除 forward-delay。engine/vrp/04_display.js 的 State 列接上。
- H1 对照清单加 2 行（已修），共 23 行：一致 10、已修 11、待核对 2。
- 验收 test/r15_stp.js 12/12；全量回归无一项失败（742/743、382/382、33/33、场景 10/10、520/520、诊断通过、R1–R9/R9 补/R14/H1 23/23/R15 VRRP 11/11、R10–R13 53/53、PR#3、e2e 全过）。
- Windows v0.32.0；最终单文件 release/网络设备模拟器_20261225j.html。
- R15 剩余：LACP 收发周期与两端 passive、BGP 状态机与 keepalive/hold。
- **LACP 摸底（21:45，未改代码，下一接手从这里开始）**：① H3C 成员口 `lacp mode passive`、`lacp period short` 现为 Unrecognized（Comware 7 命令参考有这两条），需在 comware.js 加映射并导出；② 华为 Eth-Trunk 的 LACP 成员 Selected 现只看本端线缆 up（engine/vrp/04_display.js cmdDisplayEthTrunk 的 upOf），没有对端协商：两端模式不一致（lacp 对 manual）、两端 passive（思科 cisco_plus.js 852 行已有 active/passive 判定，可参照）都应 Unselect 且不转发；③ lacp timeout fast/slow 已可配置、可导出，但模拟器没有单向故障，超时（3×1 秒 / 3×30 秒）无可观察效果，建议在 ② 之后用「对端成员口 shutdown → 本端按 timeout 计时后 Unselect」体现。验收建议：test/r15_lacp.js 覆盖 ①②③ 与导出往返。

## 1y. 第三十五批：R15 第一部分 VRRP 抢占与抢占延时（2026-12-25 21:05 北京时间）
- vrrp_timers.js（新）+ engine/core/05_vrrp.js 选 Master 处加钩子：每个 VRID 记住当前 Master；优先级更高的成员只有允许抢占时才接管，配了 `preempt-mode timer delay N` 则按虚拟时钟等满 N 秒；非抢占时现 Master 一直保持。依据 RFC 3768/5798、华为 VRRP 命令参考（缺省抢占、延时 0）。当前 Master 失效仍为立即接管（真机约 3×通告间隔 + 偏移时间），记入「仍不对齐」。
- 修 bug（engine/vrp/15_vrrp.js）：`undo vrrp vrid N preempt-mode` / `undo … priority` 等子命令原来会把整个 VRRP 组删掉；现在分别为改非抢占、优先级恢复 100，只有 `undo vrrp vrid N [virtual-ip X]` 才删组。
- 验收 test/r15_vrrp.js 11/11；全量回归无一项失败（742/743、382/382、33/33、场景 10/10、520/520、R1–R9/R9 补/R14/H1/R15、R10–R13 53/53、PR#3、e2e 全过）。
- Windows v0.31.0；最终单文件 release/网络设备模拟器_20261225i.html。
- R15 剩余：STP 端口状态随 forward-delay 推进、LACP 收发周期与两端 passive、BGP 状态机与 keepalive/hold。

## 额度交接（2026-12-25 20:55 北京时间，Monthly 约 94%，Daily 约 55%）
- 已完成并推送：第二十七至三十四批（见 1s–1x 节）。
- **未完队列**（按顺序接）：R15 剩余（LACP、BGP；VRRP 第三十五批、STP 第三十六批已完成）→ R19 故障注入 → R16 表项 → R18 拓扑内对外通信 → R20 固件升级 → R17 加密 → R21 二层安全 → R22 QoS → R23 回滚；每批对涉及的华为命令族补 H1 对照行；H1 剩余待核对 2 条（display vlan summary、ip route-static 掩码不匹配提示）。
- 每批做法与验收口径：见「真机对齐下一阶段计划表」节；全量回归用 test/reg_all.sh（基线：742/743、扩展 382/382、33/33、场景 10/10、三模块 520/520、诊断 84/84、R1–R9/R9 补/R14/H1、R10–R13、小哈 PR#3、e2e 全过）。
- 与小哈边界：不改 nex_diag/、nex_ops/、nex_hw/、nex_topo/、nex_regress/（r10_r13.js 第 27 行为 H 代改，已注明）；电源/风扇/温度、版本号显示要小哈出接口（dev.hwFault、dev.software）。
- 给下一个接手人：先读本文件第 0 节与计划表；环境丢了 playwright 按「已知注意」重装；Windows 包每批重打（winpkg/NetSim，改 package.json 版本、README-使用说明.txt，zip 放 download/，README 下载表同步）。

## 1w. 第三十三批：H1 华为官方文档对照（基础命令族，2026-12-25 20:45 北京时间）
- 基准：华为官方命令参考 / 配置指南（S 系列 V200R0xx、AR V300R0xx）；eNSP 本环境不能运行，只用公开操作记录佐证；不参考、不抄华为专有代码。
- 对照清单 test/huawei_doc_check.json：21 行（一致 10、已修 8、待核对 3），每行写命令、依据、期望、结论。
- 已修（engine/vrp/19_execute.js、04_display.js）：
  1. `interface Vlanif 4095` 原来接受并顺带建出 VLAN 4095（导出成 `vlan batch … 4094 to 4095`）→ 1–4094 外报 Wrong parameter，不建 VLAN。
  2. `port link-type` 在端口还有非缺省 VLAN 配置（access 的 port default vlan ≠1、trunk 放行了 VLAN 1 以外）时 → `Error: Please renew the default configurations.`（仅华为；H3C 不受影响）。
  3. `stp priority` 取值 0–61440（原来接受 65536）。
  4. `ospf <进程>` 取值 1–65535（原来接受 65536，0 报成未识别）。
  5. `user-interface vty a b` 编号 0–14（仅华为；H3C 为 0–63，不受影响——第一次回归 H3C 掉 8 条即因此，已限定厂商后恢复 742/743）。
  6. `display interface brief` 图例改为原文 9 行（`*down: administratively down` 等）；未连线口显示 `down`，只有 shutdown 口显示 `*down`。
- 待核对 / 待改（下一接手先做第 1 条）：
  1. `display ip interface brief`：真机为图例 4 行 + UP/DOWN 计数 4 行 + 列 `Interface / IP Address/Mask / Physical / Protocol`，交换机只列三层接口；现为 PHY/Protocol/IP Address/Mask 且列出全部物理口。这个输出被 hark_cisco（show ip interface brief）、comware 转换、诊断与多处测试解析，改格式要同步改解析并重跑全量。
  2. `display vlan summary` 现报 The VLAN does not exist.，手册版式未取到原文。
  3. `ip route-static` 地址与掩码不匹配时真机是否出提示句，未找到命令参考原文。
- Windows v0.29.0，最终单文件 release/网络设备模拟器_20261225g.html。
- 验收 test/r_h1_doc.js 20/20；全量回归：742/743；扩展 382/382、往返 3/3；33/33、差异 0、H3C ping 6/6；场景 10/10；诊断通过；三模块 520/520；A 批 58/58；R1–R9、R9 补、R14 全过；R11+R12 71/71；R10+R13 53/53；小哈 PR#3 22/27/35/21；e2e 全过。

## 1v. 第三十一、三十二批：集成小哈 PR#3（队列第 5 批）+ 代改 reboot 测试（2026-12-25 20:25 北京时间）
- PR#3「小哈队列4批 框选历史校验回归」（分支 xiaha/queue4-20261225，18 个文件只新增）已合并（51ca005）。shell.html 在 cfg_check.js 后接 nex_topo/topo_align.js（框选整组对齐/等间距，NEX_ALIGN）、hist_persist.js（撤销历史刷新后可继续，NEX_HISTP）、touch_select.js（触屏长按框选，NEX_TOUCHSEL）、topo_validate.js（拓扑导入导出校验，NEX_TVAL，自动挂在文件选择上，只报告不拦截）；nex_regress/ 为一键回归脚本（只读）。小哈文件未改。
- 小哈验收在集成构建上重跑：对齐 22/22、历史持久化与触屏 27/27、拓扑校验 35/35、回归脚本 21/21、浏览器冒烟 7/7（另 smoke_b2 4/4、smoke_b3 5/5、smoke_b4 7/7）。已加入 test/reg_all.sh。
- 代改小哈测试 nex_ops/test/r10_r13.js 第 27 行：`['reboot','y']` → `['reboot','y','y']`（华为 reboot 先问保存再问确认，R9 行为），行尾注明 H 代改。R10+R13 51/53 → **53/53**。
- 全量回归（集成后）：742/743；扩展 382/382、往返 3/3；33/33、差异 0；场景 10/10；诊断通过（84/84）；三模块 520/520；A 批 58/58；引擎、模拟器对照一致；ACL 3/3；A6 8/8；R1–R9、R9 补 29/29、R14 35/35；R11+R12 71/71；R10+R13 53/53；e2e 29/6/35/41/30/21/19/14/7/10/17/18 全过，无一项退出码非 0。
- 队列第 5 批（等小哈 PR）至此完成。Windows v0.28.0；最终单文件 release/网络设备模拟器_20261225f.html。

## 1u. 第三十批：R14 OSPF 定时器与邻居协商（2026-12-25 20:10 北京时间）
- sim_clock.js（新）：虚拟时钟 NEX_CLOCK（now / advance(秒) / setSpeed / pause / resume / onTick），后续定时器、老化都用它。
- ospf_timers.js（新）+ engine/core/11_ospf.js 邻接判定加钩子：Hello / Dead 间隔不一致、认证方式或密钥不一致（接口优先，没有再看区域认证）、区域类型（stub/nssa）不一致 → 不建邻居；MTU 不一致且有一端检查 MTU（思科缺省检查；华为/H3C 需 `ospf mtu-enable`）→ 卡 ExStart、不学路由。缺省定时器：广播/P2P 10/40，NBMA/P2MP 30/120；只改 hello 时 dead=4×hello。
- 旧邻居在参数改错或中间断线后，保留到 Dead 时间到才删（Dead 按邻居最后一次正常时的间隔算），期间显示 Full；本端接口 down 立即删。简化：黑洞期内路由表不保留旧 OSPF 路由（真机会保留到邻居删除），已记入「仍不对齐」。
- 显示：华为 `display ospf peer` 的 Dead timer due in / Neighbor is up for 按虚拟时钟；无邻居时先列不一致原因（如「Hello 间隔不一致（本端 5 秒，对端 10 秒）」）。H3C `display ospf peer` 改为 Comware 7 版式（依据 H3C OSPF 命令参考 display ospf peer 示例：Neighbor Brief Information、Router ID / Address / Pri / Dead-Time / State / Interface，State 为 Full/DR 等，接口缩写 Vlan10、GE1/0/1）。思科 `show ip ospf neighbor` 的 Pri、邻居角色（DR/BDR/DROTHER，P2P 为 `FULL/  -`）、Dead Time 不再写死（解决原「待真机核对：思科 FULL/DR 角色固定」）。
- 命令补：华为 `ospf timer hello|dead` 范围 1–65535 校验、`ospf mtu-enable`；思科 `ip ospf dead-interval` / `ip ospf priority` / `ip ospf network` / `mtu` / `ip mtu` 进入判定，新增 `ip ospf authentication-key`。
- 验收 test/r14_ospf.js 35/35（华为 25、H3C 3、思科 7）。Windows v0.27.0、最终单文件 release/网络设备模拟器_20261225e.html。待真机核对：华为/H3C 只改 hello 时 dead 是否自动 4 倍；H3C MTU 缺省不检查；参数改动后旧邻居是否立即重置（模拟器按 Dead 到期）。
- 全量回归：742/743；扩展 382/382、往返 3/3；33/33、差异 0、H3C ping 6/6；场景 10/10；诊断 84/84；三模块 520/520；A 批 58/58；引擎对照、模拟器对照一致；ACL 3/3；A6 8/8；R1–R9 全过、R9 补 29/29；R11+R12 71/71；R10+R13 51/53（下一批代改小哈测试第 27 行）；e2e 29/6/35/41/30/21/19/14/7/10/17/18 全过。

## 真机对齐下一阶段计划表 R14–R23（主人 2026-12-25 19:49 定「继续往真机靠」，H 排，第二十九批写入）

**总原则**：只做网页版与 Windows；不改小哈文件（nex_diag/、nex_ops/、nex_hw/、拓扑累积包）。需要小哈模块配合的显示，只写接口约定、由小哈做，或在外层包一层且注明「待小哈接口替换」。每项写验收依据（手册/原文出处），没依据的写进「待真机核对」，不当成已对齐。时间相关的行为一律用**虚拟时钟**（R14 先建 sim_clock.js：可暂停、可快进 ×1/×10/×60、可「跳过 N 秒」），不做真实长时间计时。

| 编号 | 方向 | 内容（能模拟的） | 验收口径 | 与小哈的边界 |
|---|---|---|---|---|
| R14 | 协议定时器与邻居协商 ① | 虚拟时钟；OSPF：hello/dead 间隔、网络类型、区域号、认证、MTU（华为缺省不查）不一致时邻居不起或卡在对应状态（Init / 2-Way / ExStart），DR/BDR 按优先级与 Router ID 选举、priority 0 不参选；`display ospf peer` / `show ip ospf neighbor` 的 Dead timer 随虚拟时钟倒数；断线后 dead 时间到才掉邻居 | test/r14_ospf.js：三家 × 每种不匹配各 1 例 + 选举 + 倒数；原文按三家 OSPF 手册 | 排错模式只读引擎结果，不改 nex_diag |
| R15 | 协议定时器与邻居协商 ② | STP/RSTP/MSTP：hello / forward-delay / max-age，端口状态 Discarding→Learning→Forwarding 随虚拟时钟推进（RSTP P/A 快速）、边缘端口直接转发；VRRP：通告间隔、抢占与抢占延时、Master/Backup 切换时间；LACP：快/慢周期、两端 active/passive、两端都 passive 不起；BGP：keepalive/hold、Idle→Connect→Active→OpenSent→Established，AS 号/对端地址错停在 Active/Idle | test/r15_timers.js；状态名、display/show 字段按手册 | 同上；小哈 R11 日志只经 NEX_LOG.push 发，不改 nex_log.js |
| R16 | 表项规模（容量/溢出/老化） | MAC 老化（华为/H3C `mac-address aging-time` 缺省 300 s，思科 `mac address-table aging-time` 300）、ARP 老化（华为 1200 s 等，按手册取）随虚拟时钟老化；`mac-limit` / `port-security maximum` 达上限后不学习或丢弃 + 告警原文；按型号规格表给容量上限（只用数字判断溢出，批量注入测试条目，不真建百万条）；NAT 会话老化与 `display nat session` 计数；DHCP 地址池耗尽原文；`display mac-address summary` / `show mac address-table count` | test/r16_tables.js：老化前后、到上限、溢出提示、计数行 | 无 |
| R17 | 加密运算模拟 | IKE/IPsec：预共享密钥、提议（加密/认证/DH 组）不一致时协商失败并停在对应阶段，`display ike sa` / `show crypto isakmp sa` 状态与 `display ipsec statistics` / `show crypto ipsec sa` 的加解密包计数随 ping 增长；SSH：RSA/ECC 密钥生成提示与指纹（模拟值，用确定性哈希，不是真实密钥）、`stelnet` / `ssh` 登录拓扑内设备；口令 cipher 显示格式按真机样式 | test/r17_crypto.js；只模拟协商结果、计数与显示格式 | 无 |
| R18 | 对外通信（拓扑内模拟） | 拓扑内服务器扮演 TFTP/FTP/SNMP/NTP/DNS：`tftp x get/put`、`ftp` 交互、`copy tftp:`、`copy running-config tftp:`（配置备份到服务器、从服务器恢复）；NTP 客户端同步状态 `display ntp status` / `show ntp associations`；SNMP 服务器端 get/walk 读设备 sysName/接口表（PC 上的模拟工具）；可达性走引擎 ping 路径与 ACL | test/r18_comm.js；不可达、ACL 拒绝时报错原文 | Syslog 已由小哈 R11 做，不重复 |
| R19 | 硬件故障注入 | 连线断 / 光衰（cable.fault，与小哈 NEX_DIAG、NEX_PORT 已用字段一致）、端口物理故障、光模块拔出（port.transceiver.present=false）、设备掉电/上电；**引擎**按故障断链路：邻居掉、路由与 STP 重算、ping 不通；UI 选中连线/设备出「故障注入（演示）」面板 | test/r19_fault.js + e2e；故障前后 ping、邻居、路由逐项 | 电源/风扇/温度的显示归小哈 R12：约定字段 dev.hwFault = { power:[..], fan:[..], temp } 由小哈读取显示（写进接口约定，未接前只在面板与日志体现）；日志经 NEX_LOG.push |
| R20 | 固件升级流程模拟 | flash 文件：`dir` / `copy` / `delete` / `rename`；从拓扑内 TFTP/FTP 服务器取 .cc/.ipe/.bin；华为 `startup system-software x.cc`、H3C `boot-loader file flash:/x.ipe main`、思科 `boot system flash:x.bin`；`display startup` / `display boot-loader` / `show boot` 的 Next 行；重启后「当前版本」变；补丁 `patch load/active/run` 显示 | test/r20_upgrade.js；不做真实镜像校验与升级耗时 | 版本号显示归小哈 R10（nex_ver.js）：约定 dev.software = { file, version } 由 NEX_VER.info 读取；未接前在外层替换 display/show version 的版本行并注明「待小哈接口替换」 |
| R21 | 二层安全 | 端口安全（华为 `port-security enable` / 思科 `switchport port-security`，违规 protect/restrict/shutdown 原文）、DHCP Snooping（信任口、非信任口丢 Offer）、ARP 检测/DAI、IP Source Guard | test/r21_l2sec.js | 无 |
| R22 | QoS 显示与计数 | 华为 traffic classifier/behavior/policy、H3C 同、思科 class-map/policy-map/service-policy；`display traffic policy statistics` / `show policy-map interface` 计数随 ping 增长、限速 CAR 丢包按 R13 时延模型给结果 | test/r22_qos.js | 时延与丢包模型归小哈 R13，只读 NEX_NETQ，不改 |
| H1 | 华为官方文档对照清单（主人 19:51 补充） | 不找、不抄华为专有代码。基准 = 华为官方命令参考 / 配置指南（S 系列 V200R0xx、AR V300R0xx）+ eNSP 的公开实际回显（本环境不能运行 eNSP，只能用官方文档示例与公开的 eNSP 操作记录作佐证，佐证不足的写「待 eNSP/真机核对」）。做 test/huawei_doc_check.json 对照清单：每行 = 命令、文档出处（文档名+版本+章节/URL）、文档里的回显/报错/缺省值/参数范围、我们的实际输出、结论（一致/已修/待核对）。第三十一批覆盖基础命令族：用户视图与文件系统（save/reboot/dir/display startup/reset saved-configuration）、sysname/display version/display current-configuration 缺省行、VLAN（vlan batch/port link-type/trunk allow-pass/hybrid）、接口（shutdown/description/ip address/display interface brief、display ip interface brief）、STP（stp mode/priority/root/display stp brief）、静态路由与 OSPF（ip route-static/ospf/area/network/display ospf peer brief/display ip routing-table）、ACL（acl number/rule/traffic-filter/display acl）、NAT（nat outbound/nat server/nat address-group）、DHCP（dhcp enable/ip pool/dhcp select global）、VRRP、Eth-Trunk、AAA/本地用户/VTY（authentication-mode/user privilege）、报错原文（Unrecognized/Incomplete/Wrong parameter/Too many parameters/Ambiguous 的 ^ 位置）、参数范围（VLAN 1–4094、OSPF 进程号 1–65535、ACL 2000–3999 等越界报错）。之后 R14–R23 每批对本批新增的华为命令族同样补对照行。 | 清单逐行有出处；不一致处已修并有回归用例（test/r_h1_doc.js），清单与修正写进本节与 1q 统计 | 只核对引擎/我们写的模块；小哈模块（display version、logbuffer、transceiver、power/fan、netq）发现不一致只记录并通知小哈，不改其文件 |
| R23 | 配置回滚与归档 | 华为 `configuration commit` 风格之外的回滚点（`display configuration commit list` 视型号）、H3C `archive configuration` / `configuration replace file`、思科 `archive` / `configure replace`；回滚后与目标文件一致 | test/r23_rollback.js | 无 |

**暂不能模拟 / 需真机的部分**：真实电气与光功率物理过程（只给模拟值）；真实转发性能、带宽争用、CPU/内存负载；真实密码学运算与密钥（指纹只为显示）；真实镜像校验、BootROM、升级耗时；拓扑外的真实网络通信（浏览器安全限制，只在拓扑内模拟服务器）；百万级表项真实建表（只按规格数字判断溢出）；各版本间细小差异与全部告警 ID；没有手册原文依据的报错（列「待真机核对」）。IRF/堆叠、MPLS/VPN 实例、组播：能模拟但工作量大，列为 R24 以后候选，本阶段不排。

**队列（自动接，不逐批等确认）**：第二十九批 写本计划表 → 第三十批 R14 → 第三十一批 H1 华为官方文档对照（基础命令族）→ 第三十二批 R15 → 第三十三批 R19（故障注入，依赖 R14/R15 的邻居与定时器）→ 第三十四批 R16 → 第三十五批 R18 → 第三十六批 R20（依赖 R18 文件传输）→ 第三十七批 R17 → 第三十八批 R21 → 第三十九批 R22 → 第四十批 R23。R14 起每批都对本批涉及的华为命令族补 H1 对照行。每批：做 → 本批测试 → 全量回归不回退（742/743、扩展 382/382、33/33、场景 10/10、三模块 520/520、诊断 84/84、e2e 全过）→ 最终单文件 → 推 GitHub → 更新本表状态与 1q 统计表。每两批或有界面改动时重打 Windows 包（v0.27.0 起）。

**额度交接安排**：每批开工前查额度（billing：Daily / Monthly）。Monthly ≥ 96% 不再开新批，直接写交接推送；批中途到 98% 立即提交已完成且测试通过的部分，未完部分写进本表「进行中」，HANDOFF 写清已做/未做/下一步/验收标准后推送再停。Daily 到顶则停到次日 16:13 重置后续做。

**状态**：R14 完成（第三十批，1u 节）；PR#3 集成与 reboot 测试代改完成（第三十一、三十二批，1v 节）；H1 第一轮完成（第三十三批，1w 节）。**下一步**（1w 待改第 1 条已于第三十四批完成，见 1x）：按队列 R15 → R19 → R16 → R18 → R20 → R17 → R21 → R22 → R23，每批补 H1 对照行。

## 1t. 第二十八批：收尾验收小批（2026-12-25 19:50 北京时间）
- PR：GitHub maqiang586/xunjiJH 无打开的 PR（19:30 查），topo-align 未到，第 5 批继续等待。
- 新增 test/e2e_userpath.py（真浏览器、一条连续用户路径）18/18：开实验 → 双击设备开命令行、键盘敲 display version / system-view / display this → 左侧排错（出「引擎实测」）、配置体检（出评分）、数据包动画（画布播放）→ 悬停端口显示两端端口、移开隐藏 → 拖分区框标题，框与框内设备同步移动 → 左栏「另存」进图库、管理里写备注 → 刷新页面：图库与左栏都在、备注在、为当前拓扑、设备连线数不变、分区框位置不变 → 刷新后再双击开命令行可用 → 全程无页面错误。未发现功能问题。已加入 reg_all.sh 与 sync_repo.sh。
- 下载入口一致性：Windows 包内 README-使用说明.txt 原为 v0.21.0 文字，已换成 v0.26.0 说明并重打（版本号不变，包内 index.html 与最终单文件 20261225d 逐字节一致）；README 单文件大小「约 1.8 MB」改「约 2 MB」；README 下载表、download/使用说明.txt、download/网络设备模拟器.html（= release/网络设备模拟器_20261225d.html）三处核对一致。
- 全量回归（本批）：743 条 742/743；扩展 382/382（华为 123、H3C 84、思科 175）、往返 3/3；33/33、差异 0、H3C 14 台 23 线 ping 6/6；场景 10/10；诊断 84/84；三模块 520/520；A 批 58/58；引擎对照、模拟器对照一致；ACL 3/3；A6 8/8；R1–R9 14/20/17/17/16/16/27/5/22、R9 补 29/29；R11+R12 71/71；R10+R13 51/53；e2e 撤销重做 29/29、命令行 6/6、拓扑模块 35/35、拓扑编辑 41/41、双击 30/30、图库 21/21、页面 19/19、重启保存 14/14、连线质量 7/7、License 10/10、持久化 17/17、用户路径 18/18、分区持久化通过。
- 环境注意：本批中途沙箱浏览器依赖丢失，按「已知注意」重装 playwright + chromium + install-deps 后恢复。

## 1s. 第二十七批：下次启动文件 + 连线质量持久化（2026-12-25 18:50 北京时间）
- startup_cfg.js（新，接在 lic_ui.js 后）：华为/H3C save 存过的文件都记在 dev.cfgFiles，dev.nextStartup 为下次启动文件，恒有 savedConfig = cfgFiles[nextStartup]，重启按它启动。
  - 华为（依据：S/AR 命令参考 startup saved-configuration，用户视图，文件须存在，.zip/.cfg；回显 `This operation will take several minutes, please wait.....` / `Info: Succeeded in setting the file for booting system`）；`display startup` 的 Startup / Next startup saved-configuration file 随之变（未指定 NULL）；`save` 默认文件名改为下次启动文件；`save x.cfg` 首次存时成为下次启动文件，之后只建文件；`dir` 列全部配置文件；`undo startup saved-configuration`。
  - H3C（依据：Comware 7 配置文件管理命令参考）：只认 .cfg，`[ main | backup ]`，回显 `Please wait ....... Done.`；`display startup` 三行 Current / Next main / Next backup；`save 文件名` 只建文件不改下次启动；主用没有时用备用。
  - 思科：`copy running-config flash:x.cfg`（问 `Destination filename [x.cfg]?`，回 `N bytes copied in …`）；全局 `boot config flash:x.cfg` / `no boot config`，show running-config 写在 boot-start-marker 段内；reload 时文件在就按文件启动，不在用 startup-config。
  - engine/vrp/19_execute.js save 默认名、comware.js 文件名提示、ext_cmds.js display startup、vrp_plus.js 重启保留文件表与 dir、hark_cisco.js copyf/bootcfg/doReload、cmdlib_cisco.js / cmdlib_vrp.js 命令表。
  - 验收 test/r9b_startup.js 29/29。
- 连线质量持久化：cfg_io.js 导出文本对设了质量的连线多写一行 `@netq 序号A 端口A 序号B 端口B 时延 抖动 丢包`（旧版导入忽略这一行），导入时按两端端口找到连线写回 cable.netq；本地存档与拓扑图库本来就整份存连线对象，已核实带走。验收 test/e2e_persist_b27.py 17/17（导出、导入恢复、旧格式、坏行跳过、R8 自检不变、localStorage 恢复、图库打开恢复、面板读回、下次启动文件随图库保留）。
- 全量回归：743 条 742/743；扩展 382/382（华为 123、H3C 84、思科 175）、往返 3/3；33/33、差异 0、H3C ping 6/6；场景 10/10；诊断 84/84；三模块 520/520；A 批 58/58；引擎对照、模拟器对照一致；ACL 3/3；A6 8/8；R1–R9 14/20/17/17/16/16/27/5/22、R9 补 29/29；R11+R12 71/71；R10+R13 51/53（小哈测试第 27 行待改）；e2e 撤销重做 29/29（首轮 28/29 偶发，重跑过）、命令行 6/6、拓扑模块 35/35、拓扑编辑 41/41、双击 30/30、图库 21/21、页面 19/19、重启保存 14/14、连线质量 7/7、License 10/10、持久化 17/17、分区持久化通过。
- Windows v0.26.0：（已由 v0.27.0 替换）download/NetSim-win64-v0.26.0.zip（第二十八批重打：102,184,262 字节，sha256 前16位 d6403dfab0fb4ca5；首打 78a1d445… 包内说明还是 v0.21.0，已替换），已删 v0.25.0；Electron 33.2.1，未签名，未在真 Windows 实测。最终单文件 release/网络设备模拟器_20261225d.html。
- 待真机核对（新增）：华为/H3C 指定不存在文件、扩展名不对的报错原文（现为 `Error: The file does not exist.` / `The file does not exist.` 等，无手册依据）；华为 `save 别名` 在已有下次启动文件时是否另有提示；华为 undo 回显；思科 boot config 是否需 write memory 才生效（模拟器即时生效、跨重启保留）。

## 1r. 第二十六批：收尾小批（2026-12-25 17:50 北京时间）
- License 演示开关（lic_ui.js，接在 netq_ui.js 后）：选中一台网络设备（PC/服务器除外）右上角出「License（演示用）· 主机名」面板，列各项与当前状态（已激活 / 试用中 / 已过期 / 未激活），勾选即 `NEX_VER.setLicense(dev, id, { active, expire: null })`，「过期」按钮把该项设为已过期；只改 display license / show license 回显和受限提示，不做真实校验。小哈 nex_ver.js 不改。验收 test/e2e_lic_ui.py 10/10。
- HANDOFF：最后更新日期改为 2026-12-25；真机对齐计划表 R9–R13 由「未开始」改为已完成并注明批次（README 简表此前已改）。
- 全量回归：743 条 742/743；扩展 382/382（华为 123、H3C 84、思科 175）、往返 3/3；33/33、差异 0、H3C ping 6/6；场景 10/10；诊断 84/84；三模块 520/520；A 批 58/58；引擎对照、模拟器对照一致；ACL 3/3；A6 8/8；R1–R9 14/20/17/17/16/16/27/5/22；R11+R12 71/71；R10+R13 51/53（小哈测试第 27 行待改）；e2e 撤销重做 29/29、命令行入口 6/6、拓扑模块 35/35、拓扑编辑 41/41、双击 30/30、图库 21/21、页面 19/19、重启保存 14/14、连线质量 7/7、License 10/10、分区持久化通过。
- 最终单文件 release/网络设备模拟器_20261225c.html = download/网络设备模拟器.html。Windows 包未重打（仍 v0.25.0，不含 License 面板），下次有引擎改动时一起重打。

## 1q. 统计表（随批更新，现为第二十八批后，2026-12-25 19:50 北京时间）
| 指标 | 结果 |
|---|---|
| 743 条命令 | 742/743（唯一不支持 ASA `nat (inside,outside) dynamic interface`） |
| 扩展清单 · 往返 | 382/382（华为 123、H3C 84、思科 175）· 3/3 |
| 33 实验往返 · 对照差异 · H3C 现网 | 33/33 · 0 · 14 台 23 线、未生效 0、ping 6/6 |
| 场景 · 诊断 | 10/10 · 84/84 |
| 三模块 · A 批补全 | 520/520 · 58/58（命令表对照达标、模拟器对照一致） |
| 引擎对照 | LACP / STP 一致 |
| R1–R9 · R9 补 · R14 · H1 | 14/14、20/20、17/17、17/17、16/16、16/16、27/27、5/5、22/22 · 29/29 · 35/35 · 23/23（清单 21 行） · R15 VRRP 11/11、STP 12/12、LACP H3C 7/7、LACP 协商 8/8、LACP 超时 11/11、BGP 定时器 11/11、R19 连线故障 15/15、故障注入界面 13/13 |
| R11+R12 · R10+R13 · 小哈 PR#3 | 71/71 · 53/53 · 22/22、27/27、35/35、21/21 |
| ACL · A6 | 3/3 · 8/8 |
| 真浏览器 | 撤销重做 29/29、命令行入口 6/6、拓扑模块 35/35、拓扑编辑 41/41、双击 30/30、图库 21/21、页面 19/19、重启与保存路径 14/14、连线质量面板 7/7、分区持久化通过、License 10/10、持久化 17/17、用户路径 18/18 |
| Windows | v0.38.0（含 R1–R14、R15 VRRP/STP/LACP/BGP 定时器、R19 连线故障与右键故障注入、H1 两轮、小哈 PR#3 四模块、连线质量面板、License 演示开关、下次启动文件；102207653 字节，sha256 前16位 5b3fd15f1e52a468），download/ 与 README 已更新 |
| 额度 | 19:39 实查：Daily 已用 28%（2026-12-26 16:13 重置）、Monthly 已用 88%（2027-01-05 16:11 重置）；主人定按月额度做完为止，到顶前先推 GitHub + 写 HANDOFF |
- 回归脚本：test/reg_all.sh（工作区，不进公开仓库）。playwright 丢了：`pip install --user playwright && python3 -m playwright install chromium && sudo env PYTHONPATH=$HOME/.local/lib/python3.12/site-packages python3 -m playwright install-deps chromium`。
- 还没做：License 演示开关的界面入口（NEX_VER.setLicense，演示用，非必要）；连线质量参数不进导出文本（只在本机持久化）；第 5 批等小哈新 PR。

## 1p. 第二十四批：真机对齐 R9（重启与保存，2026-12-25 16:45 北京时间）
| 改了什么 | 文件 | 依据 |
|---|---|---|
| 华为 / H3C `reboot`：先比较当前与已保存配置；有改动才问是否保存（华为 `Warning: All the configuration will be saved to the next startup configuration. Continue ? [y/n]:`，H3C `Current configuration may be lost after the reboot, save current configuration? [Y/N]:`），再确认重启（华为 `System will reboot! Continue ? [y/n]:`，H3C `This command will reboot the device. Continue? [Y/N]:`）；H3C 开头 `Start to check configuration with next startup configuration file, please wait.........DONE!`、结尾 `Now rebooting, please wait...` | vrp_plus.js | 华为 S 系列 reboot 示例；H3C Comware 7 基础配置手册 reboot 示例 |
| 重启真正按已保存配置启动：恢复出厂（保留连线、主机名、保存文件），重放 savedConfig；未保存改动丢失；没保存过就按出厂配置启动；原来是「重启=自动保存」，已改掉 | vrp_plus.js `NE.rebootFromSaved` | — |
| 重启清掉运行中加的逻辑口（LoopBack 等虚拟口）和运行中才出现的键；思科 `reload` 同样修（原来不保存 reload 后 Loopback0 还在） | vrp_plus.js、hark_cisco.js `doReload` | — |
| 重启后调用小哈 `NEX_VER.reboot(dev)`，运行时间归零 | vrp_plus.js | nex_ops/INTERFACE-r10-r13.md |
- 验收 `test/r9_reboot.js` 22/22：华为无保存→出厂、save 落盘、`display saved-configuration`、有改动保存提示、不保存丢改动（含 LoopBack0）、一致时直接确认、答 y 先存再重启、`reset saved-configuration`；H3C 原文四句、丢改动、`display saved-configuration`；思科 `show startup-config`、`Save? [yes/no]`、`Proceed with reload? [confirm]`、不保存丢 Loopback0；ASA 不保存丢 nameif。
- 全量回归（R9 后）：743 条 742/743；扩展 382/382、往返 3/3；33/33、差异 0、H3C ping 6/6；场景 10/10；诊断 84/84；三模块 520/520；A 批 58/58；引擎对照、模拟器对照一致；ACL 3/3；A6 8/8；R1 14、R2 20、R3 17、R4 17、R5 16、R6 16、R7 27、R8 5、R9 22（全过）；R11+R12 71/71；e2e_hist 29/29、e2e_cli 6/6、e2e_topo_mod 35/35、e2e_edit 41/41、e2e_dblclick 30/30、e2e_lib 21/21、e2e_web 19/19。
- **给小哈**：`nex_ops/test/r10_r13.js` 第 27 行 `X(sw, ['reboot', 'y'])` 按旧流程只答一次；R9 后有改动时要答两次，请改为 `['reboot', 'y', 'y']`（改后 53/53，我们没改小哈文件；不改则 51/53，第二条失败是第一条留下的待答提示吞掉了下一条命令）。
- 待真机核对：华为 reboot 最后一句原文（现为 `Info: system is rebooting ,please wait...`）；配置未改时华为是否仍出 comparing 一句。

## 1o. 第二十三批：集成小哈 R10–R13（PR #1、#2，2026-12-25 16:30 北京时间）
- 合并：PR #1 nex_hw/（R11 日志告警 nex_log.js、R12 端口光模块 nex_port.js）→ 1a986ba；PR #2 nex_ops/（R10 版本 License nex_ver.js、R13 时延丢包 nex_netq.js）→ 97af506。模块原样不改，只在 engine/shell.html 接四行（都包 NE.execute，放在所有命令模块之后）；sync_repo.sh 同步 nex_hw/、nex_ops/。
- 验收：R11+R12 71/71（正常 43、边界 20、异常 8）；R10+R13 53/53（正常 37、边界 9、异常 7）；浏览器冒烟 4/4 + 4/4。
- 全量回归：743 条 742/743；扩展 382/382（华为 123、H3C 84、思科 175）、往返 3/3；33/33、对照差异 0、H3C 14 台 ping 6/6；场景 10/10；诊断 84/84；三模块 520/520；A 批 58/58；引擎对照一致、模拟器对照一致；ACL 3/3；A6 8/8；R1 14/14、R2 20/20、R3 17/17、R4 17/17、R5 16/16、R6 16/16、R7 27/27、R8 5/5；e2e_hist 29/29、e2e_cli 6/6、e2e_topo_mod 35/35、e2e_edit 41/41、e2e_dblclick 30/30、e2e_lib 21/21、e2e_web 19/19；zone_persist 通过。
- 小哈转来一条引擎差异（未改）：华为 `shutdown` 后 `display interface` 首行引擎为 `current state : DOWN`，真机为 `current state : Administratively DOWN`——留给后续批改。
- 界面入口（连线属性里的时延/抖动/丢包输入框、License 演示开关）本批未接，按 nex_ops/INTEGRATION-r10-r13.txt 第 5 条放到队列第 6 批「网页细节」。

## 1n. 第二十二批：真机对齐 R8（配置可搬真机：导出自检 + 上真机核对清单，2026-12-24 21:00 北京时间）
| 改了什么 | 文件 | 依据 |
|---|---|---|
| 新模块 `cfg_check.js`（`NE.CfgCheck`）：按厂商查导出配置——结构（华为/H3C `#`…`return`，IOS `Building configuration`…`end`，ASA `: Saved`…`: end`，缺 sysname）、同一视图重复行、同一视图出现两次（ASA `object network` 定义+NAT 两段是真机写法，豁免）、缺省值被写出（VRP `undo shutdown`/`port default vlan 1`/`stp mode mstp`/Eth-Trunk `mode manual`；Comware `port access vlan 1`；IOS `no shutdown`/`switchport mode dynamic auto`/`switchport access vlan 1`/`duplex auto`/`speed auto`；ASA `no shutdown`）、视图顺序（sysname→vlan→acl/地址池→interface（Vlanif→Eth-Trunk→物理→LoopBack）→路由协议/静态路由；IOS hostname→interface→router→ip route→line；ASA interface→route）、ASA nameif 缺 security-level。语法逐行校验 = 导入重放，失败行由 `NE.CfgCheck.syntax()` 列出 | cfg_check.js、engine/shell.html | 各厂商 display current-configuration / show running-config 样例（R1–R7 已对齐的写法） |
| 导出按钮接自检：有问题弹提示，详情打在控制台 | engine/ui/21_export.js | — |
| **修导出顺序**：华为全局 `ip pool` 原来排在路由之后，改到接口之前（dhcp enable → ip pool → interface） | engine/core/15_config.js | AR display current-configuration |
| README 新增「上真机前核对清单」10 条 | README.md | — |
| 补 1m 节待核对两条：H3C 网络号/广播/掩码错 → `Invalid IP address or subnet mask!`；H3C `undo vlan 1` → `Error: Can't delete default VLAN.` | comware.js、test/r7_errors.js（27/27） | 知了社区实测帖（Comware 7；S3100V2/S3110） |
- 验收：`test/r8_selfcheck.js` 5/5——33 个实验答案导出全部过自检且导入重放 0 失败行、思科 IOS/ASA 场景、H3C 场景；两个反例（华为、ASA）能抓到结构/重复/缺省值/顺序/缺 security-level。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、差异 0；场景 10/10；三模块 520/520、LACP/STP 一致；A 批 58/58；A6 8/8；R1–R7 14/20/17/17/16/16/27；诊断 84/84；拓扑 29/29、35/35、41/41、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 3/3。工作区回归脚本改为 test/reg_all.sh（不上公开仓库；playwright 若丢失按第 1 节重装）。
- 还没做：自检规则是「真机不会这样写」的保守集合，不是完整语法表；USG 安全策略 / NAT 策略段、H3C 接口细分顺序没排；H3C `display ospf peer`（无进程）、`display saved-configuration`（无文件）原文、华为 `traffic-filter` 引用未建 ACL 的行为仍待真机核对。

## 1m. 第二十一批：真机对齐 R7（三家报错与提示原文，2026-12-24 20:00 北京时间）
| 改了什么 | 文件 | 对照依据 |
|---|---|---|
| 华为配 IP 前的真机检查：网络号 / 广播 / 0.x / 127.x / 组播 / 不连续掩码 → `Error: The specified IP address is invalid.`；与本机另一接口同网段（含互相包含）→ `Error: The specified address conflicts with another address.`（`sub` 从地址、本接口原地址不算） | engine/vrp/02_helpers.js、19_execute.js | 华为 S5700/AR 配置指南《接口下配置IP地址不成功》表 1-7（V200R024 / V300R023） |
| 华为 telnet 不可达：`  Press CTRL_] to quit telnet mode` / `  Trying x ...` / `  Error: Can't connect to the remote host` | 19_execute.js | eNSP/AR 实验手册 telnet 输出 |
| H3C 同网段：`This subnet overlaps with another interface!`；telnet 不可达：`Trying x ...` / `Press CTRL+K to abort` / `Can't connect to the remote host!` | comware.js | H3C 知了社区报错原文（Comware 7）、H3C 命令手册 telnet 示例 |
| H3C `save`：`The current configuration will be written to the device. Are you sure? [Y/N]:` → 文件名提示 `Please input the file name(*.cfg)[flash:/startup.cfg]` / `(To leave the existing filename unchanged, press the enter key):` → `Validating file. Please wait...` / `Saved the current configuration to mainboard device successfully.`（原来是华为原文）；待答提示的回应也走 Comware 改写 | comware.js | Comware 7 基础配置手册 save 示例 |
| 思科配 IP：同网段 `% 10.1.1.0 overlaps with GigabitEthernet0/0/0`（原来写成 IP 和 another interface）；网络号 / 广播 `Bad mask /24 for address 10.2.2.0`；不连续掩码 `Bad mask 0xFF00FF00 for address x`；0/127/组播 `Not a valid host address - x` | hark_cisco.js | IOS 常见原文 |
| 思科 `ip access-group` 引用未建 ACL 不报错（原来报 Access-list not found），未建前不过滤，建好后自动生效 | hark_cisco.js、cisco_plus.js | IOS 行为 |
| 思科 telnet：不可达 `% Connection timed out; remote host not responding`，对方没开服务 `% Connection refused by remote host`（原来是华为原文） | hark_cisco.js | IOS 常见原文 |
| **VRRP 实验改正**：原答案 R3 两个接口同在 10.0.0.0/24，真机会报 address conflicts；改为 R2–R3 用 10.0.1.0/24（R2 10.0.1.2、R3 10.0.1.3），对照基线同步 | engine/ui/18_labs.js、labs_answers.js | 同上表 1-7 |
- 验收：新测试 `test/r7_errors.js` 25/25（华为 9 条、H3C 6 条、思科 10 条）。nex_cli 的 ERRORS_TABLE（小哈模块）没有改，模拟器实际输出以本节为准。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、差异 0；场景 10/10；三模块 520/520、LACP 28/28、STP 21/21；A 批 58/58；A6 8/8；R1–R6 14/20/17/17/16/16；诊断 84/84；拓扑 C 29/29、35/35（偶发超时重跑通过）、41/41、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 3/3。
- 还没对齐 / 待真机核对（R8 已补：H3C 网络号/广播 `Invalid IP address or subnet mask!`、`undo vlan 1` `Error: Can't delete default VLAN.`）：H3C `display ospf peer`（无进程）、`display saved-configuration`（无文件）原文；华为 `traffic-filter` 引用未建 ACL 的真机行为；华为 S 系列 `save` 的文件名提示是否每次出现。

## 1l. 第二十批：真机对齐 R6（思科 IOS / IOS XE / ASA，2026-12-24 19:45 北京时间）
| 改了什么 | 文件 | 对照依据 |
|---|---|---|
| **修 R3 引入的思科路由表回退**：华为路由表右对齐后思科 `show ip route` 解析不到行（只剩 InLoopBack 两条），现放宽解析并滤掉华为特有的 InLoopBack0 / 127.x / 子网广播 /32 | hark_cisco.js | IOS show ip route 样例 |
| `show ip route` 按主类网络分组（`x/len is subnetted, N subnets`、`x/8 is variably subnetted, N subnets, M masks`），组内缩进 9 列、组外 6 列；静态路由只写下一跳不带接口 | hark_cisco.js | IOS XE 17.x 输出样例 |
| ASA `show route`：9.x 表头（V - VPN、P、+、SI 行，Gateway 前无空行）、掩码写法、显示 L 路由、代码列 9 宽 | hark_cisco.js | ASA 9.16 输出样例 |
| **OSPF 开销加末梢开销**（华为、思科共用引擎）：远端网段开销 = 到通告路由器的开销 + 该路由器在网段接口上的开销（GE 1；LoopBack 华为 0、思科 1）。原来少加一段，IOS 两跳网段显示 [110/1]，真机 [110/2] | engine/core/11_ospf.js | RFC 2328 stub link；IOS / VRP 实际开销 |
| IOS `show running-config`：自动选出的 router-id 不写进配置，只有手工 `router-id` 才写；`ip route` 后加 `control-plane` 段（真机固定有），导入接受 `control-plane` | hark_cisco.js、cisco_plus.js | IOS XE show running-config 样例 |
| ASA 导入接受 `route inside … 1`（真机 show run 总带距离），原来导出→导入这一行报 Invalid input | cmdlib_cisco.js | ASA 9.16 show running-config |
| ASA `show interface ip brief` 列对齐（原来多 1 空格）、补 Management1/1 行 | hark_cisco.js | ASA 输出样例 |
- 验收：新测试 `test/r6_cisco.js` 16/16（router-id 写法、show run 顺序与缺省行、ip int brief 对齐、show ip route 缺省/静态/分组/无 InLoopBack、OSPF [110/2]、show vlan brief、ASA nameif 提示原文、ASA brief/nameif/route/show run、跨 OSPF 连通、思科导出→导入→再导出一致）。对照基线同步 11_ospf 改动（基线无 ospf cost，按 1 计）。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、差异 0；场景 10/10；三模块 520/520、LACP 28/28、STP 21/21；A 批 58/58；A6 8/8；R1 14/14、R2 20/20、R3 17/17、R4 17/17、R5 16/16；诊断 84/84；拓扑 C 29/29（e2e_hist 偶发 28/29，重跑通过）、35/35、41/41、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 3/3。
- 还没对齐：IOS `Current configuration : N bytes` 只是本文长度；C9300 管理口 GigabitEthernet0/0（Mgmt-vrf）未建；`show ip ospf neighbor` 的 FULL/DR 角色固定；ASA 唯一不支持的 `nat (inside,outside) dynamic interface` 仍未做。

## 1k. 第十九批：真机对齐 R5（DHCP / VRRP / 链路聚合，2026-12-24 18:50 北京时间）
| 改了什么 | 文件 | 对照依据 |
|---|---|---|
| `excluded-ip-address 起 止` 范围整体生效并完整导出（原来只记起始地址，范围内地址照样发出去） | 19_execute.js、14_dhcp.js | VRP 命令参考 excluded-ip-address |
| DHCP 从高地址往低分配（第一台拿 .254/.253）；分配前跳过网络里已被设备占用的地址（冲突探测）；同一主机续租拿回原地址（原来每次续租换新地址、租约越积越多） | 14_dhcp.js、18_pc.js | VRP 地址分配行为 / eNSP 实测常见 .254 起 |
| `display ip pool` / `display ip pool name <池>` 改真机格式（Lease、Gateway-0、Address Statistic、Network section，Disabled = 排除 + 网关）；修 `name` 关键字被当成池名 | 05_display_rip.js、16_ipsec.js | VRP V200R010 输出样例 |
| `display vrrp brief`（Total/Master/Backup/Non-active 汇总、Type Normal）与 `display vrrp`（Master IP、PriorityRun/Config、MasterPriority、虚拟 MAC 0000-5e00-01xx 等）改真机格式 | engine/vrp/15_vrrp.js | VRP 输出样例 |
| **Eth-Trunk 缺省手工模式（manual）**（原来加成员就默认 LACP）；缺省不导出 mode，LACP 导出 `mode lacp` | 19_execute.js、15_config.js | VRP 命令参考 mode（缺省 manual） |
| `trunkport GigabitEthernet 0/0/10 to 0/0/11`（类型与编号间有空格的真机写法）；修 `mode lacp` 写在成员之前会把视图踢出、后续 trunkport 报错 | vrp_plus.js | VRP 命令参考 trunkport |
| 导出顺序：Eth-Trunk 段在物理口之前（粘到真机时 `eth-trunk 1` 要求聚合口已存在） | 15_config.js | VRP display current-configuration 顺序 |
| `display eth-trunk [编号]` 改真机格式：LACP 列 Local/Partner（System ID、PortKey、PortState），手工列 WorkingMode NORMAL 与成员 Up/Down | 04_display.js、16_ipsec.js | VRP 输出样例 |
- 验收：新测试 `test/r5_dhcp_vrrp_lag.js` 16/16（高地址分配、续租、冲突跳过、排除范围导出、ip pool 两种格式、vrrp brief/详细格式、虚拟网关连通、Master shutdown 后 Backup 接管、导出→导入→再导出、Eth-Trunk 缺省手工、trunkport 空格写法、mode lacp 先于成员、导出顺序、聚合导出→导入一致）。三模块 engine_compare：LACP 28/28、STP 根桥 21/21。对照基线同步 14_dhcp/18_pc/19_execute/15_config 改动（备份 `ref_before_r5.html`），run.js 差异 0。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、差异 0；场景 10/10；三模块 520/520；A 批 58/58；A6 8/8；R1 14/14、R2 20/20、R3 17/17、R4 17/17；诊断集成 84/84；拓扑 C 29/29（e2e_hist 偶发一次 28/29，重跑 29/29，原因见第 1e 节）、35/35、41/41、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 3/3。
- 还没对齐：DHCP 统计 `display dhcp server statistics` 计数恒 0；VRRP 抢占延时 / 通告报文过程；LACP 两端模式不一致时华为侧的 Unselect 表现（现由 NEX_AGG 判定）；H3C 的 DHCP/VRRP/聚合显示格式。

## 1j. 第十八批：真机对齐 R4（ACL / NAT / 防火墙，2026-12-24 18:40 北京时间）
| 改了什么 | 文件 | 对照依据 |
|---|---|---|
| ACL 省略编号时取「大于现有最大编号的步长整数倍」（rule 7 之后为 10；原来是 12），`step` 参与编号与显示 | engine/vrp/19_execute.js、06_display_acl_nat.js | VRP 命令参考 rule / step |
| 主机反掩码 `0` 与 `0.0.0.0` 都收（原来 `destination 8.8.8.8 0` 报 Wrong parameter），显示与导出写 `0` | 03_iface_names.js、15_config.js | VRP display acl 样例 |
| `display acl`：命中过的规则后跟 `(N matches)`（一次 ping 按报文数计：PC 4、设备 5）；Acl's step 显示实际步长；「已应用」提示改成 `//` 模拟器说明 | 06_display_acl_nat.js、17_ping.js、06_ipsec.js、08_nat.js | VRP display acl 样例 |
| NAT 匹配改为按顺序找第一条命中的规则再看动作（原来只要有一条 permit 命中就转换，前面的 deny 不起作用） | engine/core/08_nat.js | ACL 自上而下匹配 |
| **AR 地址池一行写法** `nat address-group 1 起 止`（原来进地址池视图且导出缺地址，后续命令全部报错）；防火墙仍为视图 + section | 19_execute.js、15_config.js | AR 命令参考 nat address-group；USG nat address-group |
| 导出顺序：acl、nat address-group 在 interface 之前（粘到真机时 nat outbound / traffic-filter 引用的 ACL 已存在） | 15_config.js | VRP display current-configuration 顺序 |
| `display nat session all`、`display nat outbound`（Type easyip/pat）、`display nat server` 改真机格式 | 06_display_acl_nat.js | AR V200R010 输出样例 |
| `display security-policy rule all`：显示规则自己的动作（原来一律 permit）、前后分隔线、缺省规则 default 动作 deny | ext_cmds.js | USG6000 输出样例 |
- 验收：新测试 `test/r4_acl_nat.js` 17/17（自动编号、step、反掩码 0、命中计数、Easy IP 与地址池 NAT 连通、session/outbound/server 格式、导出一行地址池与顺序、导出→导入→再导出、防火墙缺省 deny 与策略放行、security-policy 格式）。对照基线同步 19_execute/03/15_config 改动（备份 `ref_before_r4.html`），run.js 差异 0。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、差异 0；场景 10/10；三模块 520/520、STP 根桥 21/21；A 批 58/58；A6 8/8；R1 14/14、R2 20/20、R3 17/17；诊断集成 84/84；拓扑 C 29/29、35/35、41/41、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 3/3。
- 还没对齐：安全策略命中计数（HITTED 恒 0）；USG 缺省区域的 `set priority` 行（真机显示里有，导出暂不写，避免粘贴时报错，待真机核对）；NAT 会话老化时间；H3C 的 ACL/NAT 显示格式。

## 1i. 第十七批：真机对齐 R3（华为三层：接口、路由表、静态、OSPF、RIP，2026-12-24 17:55 北京时间）
| 改了什么 | 文件 | 对照依据 |
|---|---|---|
| **路由器/防火墙导出不再写 `undo portswitch`**（AR 物理口、LoopBack 上写这条，上真机会报错）；只有交换机切三层的物理口写 | engine/core/15_config.js | VRP：AR 接口缺省三层，undo portswitch 只用于交换机 |
| `display ip routing-table`：目的地址右对齐、按地址从小到大排序；补本网段广播 /32 与 InLoopBack0 四条（127.0.0.0/8、127.0.0.1/32、127.255.255.255/32、255.255.255.255/32）；Flags：OSPF/RIP 为 D，带下一跳静态/BGP 为 RD | engine/vrp/04_display.js | VRP V200R010 display ip routing-table 样例 |
| `display ospf peer` 改真机详细格式（Router ID/Address、State、Mode Master/Slave、Priority、DR/BDR、MTU、Dead timer 等）；`peer brief` 加首尾分隔线、去掉「(没有邻居)」 | 04_display.js | VRP display ospf peer 样例 |
| **DR/BDR 选举按 RFC 2328**：先比接口优先级（`ospf dr-priority`）再比 Router ID，优先级 0 不参选（原来按接口 IP 最大）；广播网段两台 DROther 之间显示 2-Way | 09_display_ospf.js、04_display.js | RFC 2328 9.4 / 10.4 |
| OSPF 接口开销按带宽参考值 100M（GE=1、FE=1、LoopBack=0），`ospf cost` 优先；LoopBack 状态 P-2-P | 09_display_ospf.js | VRP bandwidth-reference 缺省 100 |
| `display ospf brief` 改为真机进程概要（原来错显示成邻居表） | 04_display.js、16_ipsec.js | VRP display ospf brief 样例 |
| `display rip` 改真机字段；`display rip 1 route` 按邻居列路由（原来带进程号时显示成进程信息） | 05_display_rip.js、16_ipsec.js | VRP display rip / display rip route 样例 |
| **修 bug**：接口 `ospf dr-priority`、`ospf enable <进程> area <区域>` 正则分组错位，配置不生效 | vrp_plus.js | — |
- 验收：新测试 `test/r3_l3.js` 17/17（路由表格式/排序/广播与 InLoopBack 行、优先级直连 0/OSPF 10/静态 60/RIP 100、OSPF 开销、Flags、跨三台 RIP ping、rip route、peer/peer brief/ospf brief 格式、DR/BDR 与 dr-priority、DROther 2-Way、路由器导出无 undo portswitch、交换机三层口保留、导出→导入→再导出）。对照基线同步了 15_config 改动（备份 `ref_before_r3.html`），run.js 差异 0。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、差异 0；场景 10/10；三模块 520/520、STP 根桥 21/21；A 批 58/58；A6 8/8；R1 14/14；R2 20/20；诊断集成 84/84；拓扑 C 29/29、35/35、41/41、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 3/3。
- 还没对齐：H3C（Comware）的路由表 / OSPF 显示格式；RIPv2 缺省自动汇总（真机跨主类网络汇总成 /8，模拟器仍发明细）；`interface NULL0` 段；OSPF 邻居状态机过程（只显示终态）；OSPF 定时器与 Up Time 为固定值。

## 1h. 第十六批：真机对齐 R2（华为/H3C 二层协议行为，2026-12-24 17:45 北京时间）
| 改了什么 | 文件 | 对照依据 |
|---|---|---|
| Trunk 缺省只放行 VLAN 1（原来改成 trunk 就放行全部）；`port trunk allow-pass vlan` 改为追加；`undo port trunk allow-pass vlan <列表>` 只删列出的 | engine/vrp/19_execute.js | VRP 命令参考 port link-type / port trunk allow-pass vlan（缺省 VLAN 1 放行，命令为追加） |
| 导出：VLAN 1 不写；去掉 VLAN 1 写 `undo port trunk allow-pass vlan 1`；全放行写 `2 to 4094` | engine/core/15_config.js | VRP display current-configuration 样例 |
| H3C：配置写 `port trunk permit vlan 1 10 …`，去掉 VLAN 1 写 `undo port trunk permit vlan 1`；`display port trunk` 列表含 1 | comware.js | Comware 7 display current-configuration / display port trunk 样例（**H3C 列表含 VLAN 1 的写法待真机核对**） |
| STP 缺省模式改 MSTP，`stp mode` 非缺省才导出；`display stp` 显示实际模式 | 02_templates.js、15_config.js、04_display.js | VRP / Comware 手册 stp mode 缺省值 MSTP |
| `display stp brief` 改真机格式：只有表格、MSTID 为实例号 0、端口全称、保护列 BPDU/ROOT/LOOP/NONE | engine/vrp/04_display.js | VRP display stp brief 输出样例 |
| **STP 端口角色按 802.1D/802.1w 标准算**：根路径开销（GE 20000、10GE 2000、FE 200000）、根端口、每条链路一端指定口一端替代口（原来环路两端都阻塞） | engine/core/13_stp.js | IEEE 802.1D/802.1w；VRP 缺省 dot1t 开销 |
| 边缘口 + BPDU 保护：边缘口收到交换机 BPDU 即 error-down（运行态，不改配置），日志 `MSTP/4/BPDU_PROTECTION` | 13_stp.js、04_l2l3.js、03_net.js | VRP stp bpdu-protection 说明与日志原文 |
| H3C 中文备注先按落地的华为写法找（`port trunk permit vlan` 原来被误配成 port-group 的备注） | comware.js | — |
- 验收：新测试 `test/r2_l2.js` 20/20（VLAN 1 走 trunk、未放行不通、追加与 undo、导出、H3C 写法、导出→导入→再导出、MSTP 缺省、stp brief 格式、根桥与阻塞口和三模块 stpView 一致、BPDU 保护）。三模块 engine_compare STP 根桥 21/21。
- 33 实验：对照基线 `test/ref.html` 打了同样的 19_execute/15_config/02_templates 改动（备份 `ref_before_r2.html`）；另用改前基线对照，33 个实验成品配置与连通性**无变化**（实验答案都显式写了 allow-pass，且没用 stp mode）。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、对照差异 0；场景 10/10；三模块 520/520；A 批 58/58；A 批 6 条 8/8；R1 14/14；诊断集成 84/84；拓扑 C 29/29、35/35、41/41（偶发一次超时，重跑通过）、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 默认拒绝 3/3。
- 还没对齐：MSTP 多实例（instance 映射只记配置，按 VLAN 各算一棵）、STP 定时器与收敛过程、根保护/环路保护的实际动作、端口 priority 参与选举（目前用端口序号）。

## 1g. 第十五批：真机对齐 R1（华为/H3C 二层导出与显示，2026-12-24 17:25 北京时间）
| 改了什么 | 文件 | 对照依据 |
|---|---|---|
| `vlan batch`、`port trunk allow-pass vlan` 连续号合并成 `a to b` | engine/core/15_config.js（vlanListCfg） | VRP 命令参考 vlan batch / port trunk allow-pass vlan 示例「vlan batch 10 20 30 to 33」 |
| Access 口导出写 `port link-type access` 再写 `port default vlan` | 15_config.js | VRP display current-configuration 样例（配过 access 的口两行都显示） |
| **修 bug**：Trunk 口 `port trunk pvid vlan` 导出被误判重复丢掉 | vrp_plus.js inject（port 开头按前三个词比较） | 真机配置里 pvid 与 allow-pass 是两条 |
| `display current-configuration` 开头只一个 `#` | engine/vrp/04_display.js | VRP 输出样例 |
| `display port vlan` 放行列表空格分隔、连续号 `30-33`，all 显示 `1-4094` | engine/vrp/08_display_port_vlan.js | VRP display port vlan 输出样例 |
| H3C 配置每个 VLAN 单独一段、含 `vlan 1`；access 口不写缺省的 `port link-type access` | comware.js toCW、hark_h3c.js | Comware 7 display current-configuration 样例（缺省 access 不显示） |
| **导出文件 H3C 段改用 Comware 写法**（原来混着华为写法，上真机会报错） | cfg_io.js | Comware 7 命令：port access vlan / port trunk permit vlan / Vlan-interface / acl advanced |
| H3C `display port trunk` | ext_cmds.js | Comware 7 display port trunk 输出 |
- 验收：新测试 `test/r1_l2.js` 14/14（含导出→导入→再导出一致、导入无失败命令）。对照基线 `test/ref.html` 打了同样的导出改动（改前备份 `ref_before_r1.html`，不上公开仓库），run.js 对照差异 0。
- 全量回归：743 条 742/743；扩展 382/382、往返 3/3；33/33、场景 10/10；三模块 520/520；A 批 58/58（sim_check 一致）；A 批 6 条 8/8；诊断集成 84/84；拓扑 C 29/29、35/35、41/41、30/30；e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6；ACL 默认拒绝 3/3。
- R1 里还没对齐、移到 R2：Trunk 缺省放行 VLAN 1（真机 `port trunk allow-pass vlan` 是在 VLAN 1 基础上追加）、STP 缺省模式 MSTP 及 `stp mode` 导出、`display stp brief` 端口角色/状态。

## 1f. Windows 软件包 v0.14.0 与下载入口（2026-12-24 17:12 北京时间，内容同第十四批 1b538fb）
- 下载入口：仓库首页 README「⬇ 下载」一节，指向 `download/NetSim-win64-v0.21.0.zip`（Windows 软件，约 98 MB；旧包已替换，历史版本在 git 记录里）、`download/网络设备模拟器.html`（单文件网页版）、`download/使用说明.txt`；另建 Release `v0.14.0`（发布说明，GitHub 上传附件接口本环境无权限，所以包放在 download/ 目录）。
- 打包方式：Electron 33.2.1 win32-x64 官方包，`electron.exe` 改名 `NetSim.exe`，`resources/app/` 放 `index.html`（= dist 单文件）、`main.js`（窗口、外链走系统浏览器、F5/F12/缩放、单实例）、`package.json`。userData 固定 `%APPDATA%\NetSim`，IndexedDB / localStorage 都在那里，关掉再开还在。为压到 GitHub 单文件 100 MB 以内，删了 locales（只留 zh-CN、en-US）和 vk_swiftshader / vulkan-1（软件渲染备用）。打包目录在工作区 `/workspace/work/winpkg/`（不进仓库）。
- 更新做法：`python3 build.py` → 复制 dist 到 `winpkg/NetSim/resources/app/index.html` → 改 package.json 版本 → 重新 zip → 覆盖 `download/` 里的包和 html，README 表格改版本号。
- 已知问题：未签名（SmartScreen 提示）、默认 Electron 图标（无 rcedit）、**未在真 Windows 上实测**（本环境是 Linux，只做了 main.js 语法检查）；拿到第一位用户反馈后优先修。
- 后续方向（主人 2026-12-24 17:04「超真机去做」）：协议行为、报错原文、导出配置都按真机对齐，先做华为/H3C 二层（VLAN、Trunk、STP）的导出顺序与默认值、display 格式、报错原文，再做三层路由与 ACL/NAT；每改一处在本页记改了哪、对照依据、还剩哪些。

## 1e. 第十四批：A 批 6 条判错按真机对齐 + ping 查回程 ACL（主人 2026-12-24 16:55 定「改」，基于 1672721）
1. **判错向真机看齐**（`nex_cli_int.js` 末尾新增一层，包装 NE.execute，只管华为/H3C，思科不变）：引擎报 Unrecognized / Wrong parameter 时用 NEX_CLI.complete 按真机规则复判——整行能唯一展开成全称就按全称执行（不报错才采用）；真机判「命令没写完」的改报该厂商 Incomplete 原文；其它保持原判。另在 `ext_cmds.js` 实现华为/H3C `display ip interface`（逐接口列状态、地址、广播地址）。
   - 6 条改后：华为 `display ip interface` 正常列接口；华为 `vlan`、`sysnam` → `Error: Incomplete command…`；华为 `port link-type acces` 正常生效；H3C `vlan`、`port link-type` → `% Incomplete command…`。新测试 `test/a6_check.js` 8/8（含 2 条对照：xyzzy 仍 Unrecognized、vlan 5000 仍报错）。
   - A 批 `nex_cli/test/sim_check.js` 判定补一句「模拟器与真机都认为命令正确也算一致」（原逻辑默认这几条必报错），现 13/13、已知差异 0、模拟器对照一致。
2. **ping 查回程 ACL**（`engine/core/09_ping.js`）：去程通后，从目的设备反向 forward 一次，回程被接口 ACL 拦（含 aclDefault deny 未命中）就判不通，原因写「回程报文被拦：ACL …」。经过防火墙（有会话）或做了源 NAT（私网→公网）的路径不查回程；回程的其它问题沿用原判法。aclDefault 仍为 deny。
   - 对照基线同步：`test/ref.html` 的 ping 打了同一段（改前备份 `test/ref_before_backacl.html`，均不上公开仓库），run.js 对照差异 0。
   - 诊断集成：排错与引擎 ping **84/84 一致**，已知差异清空（原 acl-return 2 条已对齐）。

| 项目 | 结果 |
|---|---|
| 743 条 | 742/743（华为 314/314、H3C 166/166、思科 262/263） |
| 扩展清单 | 382/382，扩展往返 3/3 |
| 33 实验往返 / 场景 | 33/33，对照差异 0（基线已同步回程 ACL），H3C ping 6/6 / 10/10 |
| 三模块 / A 批 | 520/520 / 58/58（sim_check 13/13、缩写 15/15） |
| A 批 6 条 | a6_check 8/8 |
| 诊断集成 | 84/84，已知差异 0，未解释 0 |
| 拓扑 C 包 e2e_hist | 29/29 与 28/29 交替：「新建拓扑后历史从头开始」一项靠 400ms 轮询，机器忙时偶发超时；改前的 g 版同样 28/29，非本批引起，已告知可让小哈把该用例等待时间放宽 |
| 拓扑其它 | e2e_topo_mod 35/35、e2e_edit 41/41、e2e_dblclick 30/30 |
| 真浏览器 | e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6、分区框通过 |
| ui_check / ACL 默认拒绝 | 全 true / 3/3 |

## 1d. 第十三批：拓扑 C 包替换 B 包 + 扩展命令第二批 + H3C 报错（2026-12-24 16:40 北京时间，基于 d4edb37）
1. **拓扑 C 累积包**（topo_c_pkg.zip，SHA256 0a0c40c7…395d89 已核对）替换 B 包：与 B 重叠的文件逐个比对完全一致，C 新增 `topo_history.js`（撤销/重做 Ctrl+Z/Y、Shift 框选、多台拖动/删除）、`test/e2e_hist.py`，`engine/shell.html` 按 C 加 1 行 @mod（顺序与 C 一致，另保留 A 批 6 行）。没有叠旧包。
2. **扩展命令第二批**（`ext_cmds.js`）：新增 186 条候选（运维查看、二层防护、基础管理，三家），先真敲 166 条已支持，补齐 20 条：华为 `display elabel / alarm active / trapbuffer / interface description / tcp status / ssh server session`、`port-isolate mode all`、`arp anti-attack rate-limit enable`、接口 `flow-control`；H3C `display irf / boot-loader / dhcp server free-ip`、`header motd`、`flow-control`；思科 `show environment all / switch / boot`、`terminal length|width`、接口 `lldp transmit|receive`、`cdp enable`。去重后 146 条并入 `test/cmd_ext.js` 扩展清单。
3. **H3C 报错**（`comware.js`）：`Error: Ambiguous command…` 转成 Comware 的 `% Ambiguous command found at '^' position.`（A 批对照表标 real）。A 批 typical 原文与现有 CW_MSG 不同的条目没改，待真机核对；A 批 6 条判错差异待主人定，未改。

| 项目 | 结果 |
|---|---|
| 743 条 | 742/743（华为 314/314、H3C 166/166、思科 262/263） |
| 扩展清单 | 382/382（华为 123、H3C 84、思科 175；原 236 + 新 146），扩展往返 3/3 |
| 33 实验往返 / 场景 | 33/33，对照差异 0，H3C ping 6/6 / 10/10 |
| 三模块 / A 批 | 520/520 / 58/58（743 缩写还原 100%） |
| 拓扑 C 包 e2e_hist | 29/29（另 e2e_topo_mod 35/35、e2e_edit 41/41、e2e_dblclick 30/30） |
| 真浏览器 | e2e_web 19/19、e2e_lib 21/21、e2e_cli 6/6、分区框通过 |
| ui_check / ACL 默认拒绝 / 诊断集成 | 全 true / 3/3 / 通过（82/84，差 2 = 回程 ACL，未改） |
- 额度（16:40）：周 68%（2027-01-05 16:11 重置），日约 10%（2026-12-25 16:13 重置）。

## 1c. 第十二批：集成小哈三个包（2026-12-24 16:32 北京时间，基于 139d537）
集成内容（只集成这三个，拓扑只用累积包）：
1. `nex_diag_batch7.zip`：第二至七批（520 用例）原样覆盖 `nex_diag/`，算法文件未改。diagnose 的 reachable=「无 error 级 Finding」（第五批改判）、warn 级 QoS 口径照包；集成层 aclDefault 仍为 deny。
2. `topo_b_pkg.zip`（累积包，含双击修复 + 拓扑编辑七项 + 悬停模块化 + 问号）：在 a1a1ac3 基线上 `git apply topo_b_cumulative.patch`，与包内 files/ 逐个比对一致。新文件 `topo_hover.js`、`topo_edit.js`；改 `engine/ui/09_render.js`、`10_gestures.js`、`11_drag.js`、`23_boot.js`、`engine/shell.html`、`side_ui.js`、`topo_zones.js`；测试 `test/e2e_topo_mod.py`、`e2e_edit.py`、`e2e_dblclick.py`。
3. `nex_cli_batchA.zip`：原样放 `nex_cli/`（cli/、test/），不改包。接线：新 `nex_cli_int.js`（启动并入 743 条命令表、Tab 连按轮换）、`nex_cli/gap_rows.js`（由 test/cmd_gap.json 精简生成，命令表重测后要重新生成）、`engine/ui/14_input.js` autocomplete 开头加约 10 行（网络设备先走 NEX_CLI 逐词补全，PC/服务器和无结果走原逻辑）、`engine/shell.html` 加 6 行 @mod。新测试 `test/e2e_cli.py`。

| 项目 | 命令 | 结果 |
|---|---|---|
| 743 条 | `node cmd_gap.js && python3 gap_table.py` | 742/743（华为 314/314、H3C 166/166、思科 262/263），部分 0 |
| 扩展清单 | `node cmd_ext.js` | 236/236（华为 71、H3C 43、思科 122） |
| 扩展往返 | `node ext_rt.js` | 3/3 |
| 33 实验往返 | `node run.js` | 33/33，对照差异 0，H3C ping 6/6 |
| 场景 | `node scenes.js` | 10/10 |
| UI 冒烟 / LACP / ACL 默认拒绝 | `ui_check.js` / `func_partial.js` / `acl_default.js` | 全 true / 7 组合一致 / 3/3 |
| 诊断集成 | `node diag_int.js` | 通过：排错与引擎 ping 一致 82/84，未解释 0（差 2 = 回程 ACL，待主人定，未改基线） |
| 三模块（小哈） | `(cd nex_diag && node test/run_all.js)` | 520/520，浏览器冒烟通过 |
| 拓扑累积包 | `python3 e2e_topo_mod.py` | 35/35（另 e2e_edit 41/41、e2e_dblclick 30/30） |
| A 批命令补全 | `(cd nex_cli && node test/run_all.js)` / `engine_check.js` | 58/58 / 743 条缩写还原 100% |
| A 批接入真浏览器 | `python3 e2e_cli.py` | 6/6 |
| 真浏览器 e2e | `e2e_web.py` / `e2e_lib.py` / `zone_persist.py` | 19/19 / 21/21 / 通过 |
- 额度（16:32）：周 67%（2027-01-05 16:11 重置），日 6%（2026-12-25 16:13 重置）。
- 行为变化：右键/长按设备弹菜单不再直接删除；网络设备 Tab 改为逐词补全（`dis ver`+Tab → `dis version `，同真机）；悬停连线浮出提示。
- 未处理：A 批 sim_check 列出 6 条模拟器判错与真机不同（如华为 `display ip interface`、`vlan` 缺参报 Wrong parameter 而真机 Incomplete），是否向真机看齐待主人定；typical 20 格报错原文待真机核对。

## 2. 本轮需求（2026-12-23 主人原话整理）与进度
| # | 需求 | 状态 |
|---|------|------|
| 4a | 12 个实验导出→导入不一致修到 33/33，报错不误报成功 | ✅ 33/33，对照差异 0，场景 10/10 |
| 4b | 补视图入口 + H3C 独立 Comware 写法 | ✅ 新模块 `comware.js`；「视图进不去」从 55 条降到 0 |
| 4c | 逐项补不支持/部分支持命令 | ✅ 本批完成，见第 3 节 |
| 4d | 同一套 743 条重测 + 新缺口表 + 回归结果 | ✅ `test/缺口表.csv`、`test/cmd_gap.json` |
| 1 | 拓扑 D 混合式：平时清爽图标，点开看真机面板与端口，需要时加分区框 | ✅ 线按端口类型自动上色：光口/光纤黄、电口/网线绿，端口关闭为同色虚线，画布右上角有图例；真机面板模式线从端口插出、垂到面板下方再走（跳线画在卡片上层，看得见插在哪个口），线头下方标「本端口 → 对端设备 对端口」，标签重叠自动上下错开，端口悬停提示带对端；默认图标模式；连线两端标端口名（参考 GNS3/eNSP）；「连线模式」点图标弹端口菜单直接连线；单击设备展开真机面板（端口可接线），再点收起；左栏可切「真机面板」全展开；分区框可命名/换色/拖动（连框内设备）/改大小，随自动保存、拓扑管理、配置导出（@zone）走 |
| 2 | 网页版左侧栏代替顶部按钮（功能+设备库），手机收成抽屉；排错/体检/动画三入口 | ✅ `side_ui.js`；顶栏只剩 ☰ 和品牌；三入口已留，显示「待集成」，等小哈模块按第 5 节接口注册 |
| 5 | 三家完整命令、交换/路由/防火墙、中文备注默认开、33 实验、拓扑命名保存导入导出 | ✅ 命令见第 3 节；备注默认开、33 实验、拓扑命名保存导入导出（scenes.js 验过） |

## 3. 743 条命令重测结果（现行基线：742/743，2026-12-24 复核）
| 厂商 | 总数 | 支持 | 部分 | 不支持 | 视图进不去 |
|---|---|---|---|---|---|
| 华为 | 314 | 314 | 0 | 0 | 0 |
| H3C | 166 | 166 | 0 | 0 | 0 |
| 思科 | 263 | 262 | 0 | 1 | 0 |
| 合计 | 743 | 742 | 0 | 1 | 0 |

**扩展清单（743 条之外，`test/cmd_ext.js`，第四批起）**：华为 71/71、H3C 43/43、思科 122/122 全部能敲（含 7 条需先配前置）。
- 包括 QoS（traffic classifier/behavior/policy、class-map/policy-map）、VRF / vpn-instance、OSPFv3、NQA/IP SLA、BFD、SSH/AAA、端口安全与 DAI/IPSG、端口镜像、ASA packet-tracer 等。
- 这些命令进对的视图、记进 running-config、能导出导入还原（`test/ext_rt.js` 3/3）；其中 QoS 限速、VRF 隔离、OSPFv3 邻居**只记配置不算转发**；`ip ospf <进程> area <区域>` 折算成精确 network 宣告，转发生效。

（历史：最初基线 华为 305+9、H3C 74/166、思科 149/263 → 第一批后 733 支持 / 9 部分 → 第二批起 742 支持 / 0 部分 / 1 不支持，至今未变。）
- 「支持」= 在对应设备、对应视图里真敲不报错；其中「需先配前置」7 条是真机也要求先有配置（如没开 OSPF 就 display ospf peer）。
- 不支持 1 条：`nat (inside,outside) dynamic interface` 在 ASA **全局模式**真机也报错（只能在 object network 里敲），全局等价写法 `nat (inside,outside) source dynamic any interface` 已支持。
- 原「部分」9 条已补实：LACP/PAgP 协商（两端模式配不上就不成组、不转发，show etherchannel 标 P/I/s）、OSPF 邻居事件与调试输出（思科 %OSPF-5-ADJCHG + debug ip ospf adj；华为 NBR_CHANGE + debugging ospf；H3C OSPF_NBR_CHG）、logging synchronous（模拟器日志本来就不打断输入）。
- ACL 端口号、SNMP、NTP、syslog、LACP 用 `test/func_partial.js` 实测；OSPF 事件用 `test/dbg_t.js` 实测。
- **主人 2026-12-24 定的两条判定**：① ping 成功三家说法都认（华为/PC `Reply from x: bytes=`、H3C `56 bytes from x: icmp_seq=`、思科 `!!!!!` / `Success rate is N percent`），统一在 `test/ping_ok.js`，run.js、scenes.js 都用它；H3C 设备的 ping 回显已改成 Comware 原样写法。② 接口 ACL（华为 traffic-filter、H3C packet-filter、思科 access-group）**没命中任何规则=拒绝**，不默认放行；失败原因和中文备注里都写明「ACL 最后要加 permit」。（注：H3C 真机可用 `packet-filter default deny/permit` 改全局缺省，本模拟器统一按拒绝。）
- 注意：这张表测的是「命令认不认、视图进不进得去」，转发效果靠 run.js / scenes.js / func_partial.js 覆盖。

## 4. 改了哪些文件
第十一批（2026-12-24 12:50，主人三条：分区框拖动 / 端口名悬停 / 拓扑图库）：
- `topo_zones.js`：拖标题或四条边框都能移动；框、框里设备（中心在框内或一半以上在框内，压边的不丢）、文字注释、套在里面的小分区框一起走；拖动时按帧重画，连线跟着设备走；`style.css` 加边框拖动区。
- `engine/ui/09_render.js`：连线端口名默认「悬停显示」——每条线的标签包在 `.wlab-set`，鼠标停在线或面板端口上才显示这条线的「本端口 → 对端」并高亮该线；`side_ui.js` 按钮三档：悬停显示（默认）/ 全部显示 / 关。
- `topo_store.js` 重写为「拓扑图库」：IndexedDB 存储（数量不限，刷新不丢；不支持时退回 localStorage；老版本 nex-topos-v1 自动迁移）；每份带备注；当前拓扑自动写回、左栏和弹窗高亮；载入实验 / 清空画布自动脱离当前拓扑（`engine/ui/18_labs.js` clearAll 加 `UI.onClearAll` 钩子）；导入可多选文件，配置文本导入后也收进图库；左栏新增「拓扑图库」区（新建 / 导入 / 另存 / 管理 + 列表，悬停可改名 / 备注 / 删除）。
- 测试：新增 `test/e2e_lib.py`（21/21）；`e2e_web.py` 适配（打开图库里的拓扑不再多弹确认）；scenes.js「拓扑导出再导入」按图库新行为改判定（不上公开仓库）。

第十批（2026-12-24 11:40，三模块集成）：新增 `nex_diag/`（小哈包原样，含 INTERFACE.md、HANDOFF.md、test/、demo.js）、`diag_ui.js`、`test/diag_int.js`；`engine/shell.html`（加 6 行 @mod）；`engine/ui/style.css`（诊断弹窗、红框、动画样式）；`test/e2e_web.py`（加 4 项诊断真浏览器检查，现 19 项）。

第九批（2026-12-24 10:20，主人定 ping 判定 + ACL 默认拒绝）：新增 `test/ping_ok.js`（三家 ping 成功判定）、`test/acl_default.js`；`comware.js`（H3C ping 回显改 Comware 写法；H3C 命令补上中文备注，之前 H3C 一条备注都不出）；`cmdlib_vrp.js`（traffic-filter / packet-filter 备注写明未命中即拒绝）；`engine/core/06_ipsec.js`（失败原因措辞）；`ext_cmds.js`（补 H3C `port-security port-mode`，扩展清单里这条之前回退成不支持，已修）；run.js / scenes.js 改用 ping_ok（这两份不上公开仓库）。

第八批（2026-12-24，网页版收尾）：新增 `test/e2e_web.py`（真浏览器端到端，真点按钮、真下载、真选文件，15 项）；`cfg_io.js` 导出文件头「# 时间」改为北京时间 ISO（原来是浏览器英文格式）；`engine/ui/21_export.js` 导出文件名日期按北京时间；HANDOFF 基线 733 统一为 742/743。

第七批（18:05，主人要求光纤黄 / 网线绿、真机接线看得清）：`engine/ui/09_render.js`（按端口类型分光纤/网线、面板端跳线 plugOut/stub、标签挂在跳线下端）、`engine/ui/style.css`（颜色、图例、上层线）、`engine/shell.html`（新增上层 svg #wiresTop）、`side_ui.js`（图例）。

第六批（17:50，主人要求“真机面板看得出接哪个口”）：`engine/ui/09_render.js`（面板端标签、避让、端口提示加对端）、`engine/ui/style.css`、`side_ui.js`（切换显示方式时左栏按钮同步）。

第五批（17:10）：`topo_zones.js`（⤢ 一键包住框里设备）、`side_ui.js`（连线端口名开关并记住、Esc 关端口菜单 / 退出连线模式、连线模式十字光标）、`engine/ui/style.css`、`test/zone_persist.py`（新，真浏览器验分区框：刷新、命名保存载入、.nettopo.json、配置 txt 四条路都不丢；需 playwright）。

第四批（17:00）：`ext_cmds.js`（新，扩展命令）、`cisco_plus.js`（导出工具给扩展模块）、`comware.js`（H3C 语义报错换成 Comware 说法、去掉 Error: 前缀并打 failed 标记）、`engine/ui/09_render.js`（图标模式线头落在边框上、同两台设备多条线错开、端口标签错位）、`engine/shell.html`、`test/cmd_ext.js`、`test/ext_rt.js`、`test/cw_err.js`（新）、`test/cmd_gap.js`（按 failed 标记判；前置判定补 Failed to connect / 先建域名 / 先建 RSA / 二层口不能配地址）。

第三批（16:50）：`engine/ui/09_render.js`（连线端口名标签、连线模式入口）、`engine/ui/23_boot.js`（导出 UI.portClick）、`engine/ui/style.css`、`side_ui.js`（连线模式 + 端口菜单）。

第二批（16:45）：`dbg_events.js`（新，OSPF 邻居事件与调试输出）、`engine/core/04_l2l3.js`（聚合成员口按 LACP/PAgP 协商结果转发）、`hark_cisco.js`（show etherchannel summary 标志）、`engine/shell.html`、`test/cmd_gap.js`、`test/func_partial.js`、`test/dbg_t.js`（新）。

第一批：
- `comware.js`（新）：H3C Comware 命令层。Comware 特有命令自己处理（local-user 视图、line class、stp global enable、port-isolate group、broadcast-suppression、loopback-detection…），写法不同的翻成 VRP 交给华为补全+引擎落地（dev.__vrp 方式，和思科同一套），回显换回 Comware 写法，报错用 `% Unrecognized …`。
- `vrp_plus.js`：允许 H3C 经 __vrp 走华为补全；额外配置回显也对 H3C 生效；导出 `NEX_VRPX.sendSyslog`；H3C 的 SNMP sysDescr 改成 Comware。
- `hark_cisco.js`：接口名参数允许带连字符（Port-channel1）；同分写法由扩展模块覆盖命令库（解决 Ambiguous）；ASA 配置模式下可直接 show/write/copy/clear/ping；addCmd 标记 plus。
- `cisco_plus.js`：接入页面（之前写了没接）；修 Loopback/Port-channel/Tunnel 的正则取组错位；补「特权模式再敲 enable」、ASA 全局 twice NAT。
- `engine/shell.html`：接入 cisco_plus.js、comware.js。
- `engine/ui/03_layout.js / 04_state.js / 06_coords.js / 09_render.js / 17_persist.js / 23_boot.js`、`engine/core/03_net.js`、`engine/ui/style.css`、`engine/shell.html`：图标模式（UI.view / UI.open / toggleOpen / setView）、分区框数据 Net.zones 与保存、样式。
- `topo_zones.js`（新）：分区框。`side_ui.js`（新）：左侧栏、手机抽屉、三个诊断入口与接口。`cfg_io.js`：配置导出/导入带 @zone。
- `test/ui_check.js`（新）：左侧栏 / 图标模式 / 分区框 / 入口接口冒烟测试。
- `test/cmd_gap.js`：H3C/ASA 前置条件补齐（和华为同口径）、记录前置失败原因、PARTIAL 按实测更新；`test/gap_table.py`、`test/func_partial.js`（新）。

## 5. 下一步先改什么（按顺序）
0. 第二十二批已完成：真机对齐 R8（导出自检 + 上真机核对清单），见第 1n 节。下一步 R9（重启与保存：save/write memory 落盘、reboot/reload 从已保存配置启动、未保存改动丢失、重启前保存提示、display saved-configuration/show startup-config），R9 后重打 Windows 包。
0. 第二十一批已完成：真机对齐 R7（报错原文），见第 1m 节；Windows 包重打 v0.21.0。下一步 R8（配置可搬真机：导出自检 + 上真机核对清单），先补 1m 节「待真机核对」几条。
0. 第二十批已完成：真机对齐 R6（思科），见第 1l 节。下一步 R7（三家报错与提示原文）。
0. 第十九批已完成：真机对齐 R5，见第 1k 节；Windows 包随本批重打 v0.19.0。下一步 R6（思科 IOS / ASA）。
0. 第十八批已完成：真机对齐 R4，见第 1j 节。下一步 R5（DHCP / VRRP / 链路聚合）。
0. 第十七批已完成：真机对齐 R3，见第 1i 节。下一步 R4（ACL / NAT / 防火墙）；Windows 包已随本批重打 v0.17.0。
0. 第十六批已完成：真机对齐 R2，见第 1h 节。下一步 R3（三层）。
0. 第十五批已完成：真机对齐 R1，见第 1g 节。下一步 R2（二层协议行为）。
0. 第十四批已完成：A 批 6 条判错按真机、ping 查回程 ACL，见第 1e 节。下一步：Windows 软件包发布。
0. 第十三批已完成：拓扑 C 包（撤销/重做/框选）替换 B、扩展清单 382/382、H3C Ambiguous 报错，见第 1d 节。
0. 第十二批已完成：集成 nex_diag 第七批（520）、拓扑累积包（35）、A 批命令补全（58），见第 1c 节。
0. 第十一批已完成：分区框拖动、端口名悬停显示、拓扑图库（见第 4 节）。验收：`python3 test/e2e_lib.py` 21/21。
1. **三模块已集成（2026-12-24 第十批）**：小哈的 nex_diag 包（SHA256 f2afd793…d6c3，主人核对过）原样放在 `nex_diag/`，**算法文件不改**；集成层只有 `diag_ui.js`（三个弹窗 + 画布动画 + 故障点红框），用 `NEX_SIDE.register` 接到左栏，「待集成」已消失。
   - 主人定 A3：ACL 未命中=拒绝，排错传 `aclDefault:'deny'`；动画包内没透传这个参数，集成层给 `NEX_DIAG.forward.trace` 补了缺省值 deny（不改包）。其余假设按小哈 HANDOFF 接受。
   - 动态路由：引擎把 OSPF/RIP/BGP 学到的路由也写进 `dev.routes`（带 proto），包的选路本来就读它，**routesOf 不需要补**。
   - 体检 `runningConfig` 回调用 `NE.runningConfig(dev)`（和引擎 save 存的是同一份，思科不会误报未保存）。
   - 排错结果下方加「引擎实测（ping 推演）」对照。33 实验 84 对终端：一致 73；不一致 11 全部有原因并在界面上说明：防火墙安全策略 / NAT 包不覆盖（7）、公网丢私网源地址包不检查（2）、**回程 ACL**（2：包查回程接口 ACL，引擎 ping 只查去程；真机无状态过滤回程也会被拦，包更接近真机）。
2. 回程 ACL：主人 2026-12-24 定「改」，已在第十四批完成（见第 1e 节）。
3. 小哈包下一步（HANDOFF 第 5 节）：防火墙安全策略 FW_POLICY_DENY、NAT、体检补 SSH/Telnet/STP/DHCP 规则——归小哈，我们不写。
4. 743 条之外的扩展命令继续补；H3C 新报错原文继续加进 comware.js 的 CW_MSG 表。
5. 先做网页版，手机只保证能打开、抽屉能用。每次交付前重跑第 1 节全部测试，更新第 2、3 节，提交推送，单文件 html 交给主人。
## 6. 给下一个接手人的留言
- 先跑第 1 节命令确认基线（743 条：742 支持 / 0 部分 / 1 不支持），再按第 5 节顺序干。
- 改哪块就改哪个模块文件，别在 dist 里改；新功能尽量做成新模块挂在 engine/shell.html 里。
- 三个模块（排错/体检/动画）别写，只留入口和接口。
- 交出去前照这一页的格式更新，写清做到哪、验收了什么、下一步先改什么。
