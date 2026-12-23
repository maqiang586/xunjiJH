# HANDOFF · 网络设备模拟器（xunjiJH）交接单

> 给下一个接手的人：先读完这一页再动代码。你交出去的时候，也请用同样的方式更新这一页（做到哪、验收结果、没做的、下一步、验收标准），然后提交推送，再把位置告诉主人。
> 额度快用完时：**先停手 → 提交推送已改好的代码 → 更新本页 → 告诉主人**，不要等额度耗尽。

最后更新：2026-12-23（北京时间）· 更新人：H（Hark）

## 0. 规矩（主人定的，不要改）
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
node run.js && node scenes.js          # 回归（不在公开仓库，在主人那边的工作目录）：须 33/33 往返一致、对照差异 0、场景 10/10
```

## 2. 本轮需求（2026-12-23 主人原话整理）与进度
| # | 需求 | 状态 |
|---|------|------|
| 4a | 12 个实验导出→导入不一致修到 33/33，报错不误报成功 | ✅ 33/33，对照差异 0，场景 10/10 |
| 4b | 补视图入口 + H3C 独立 Comware 写法 | ✅ 新模块 `comware.js`；「视图进不去」从 55 条降到 0 |
| 4c | 逐项补不支持/部分支持命令 | ✅ 本批完成，见第 3 节 |
| 4d | 同一套 743 条重测 + 新缺口表 + 回归结果 | ✅ `test/缺口表.csv`、`test/cmd_gap.json` |
| 1 | 拓扑 D 混合式：平时清爽图标，点开看真机面板与端口，需要时加分区框 | ⏳ 下一批 |
| 2 | 网页版左侧栏代替顶部按钮（功能+设备库），手机收成抽屉；排错/体检/动画三入口 | ⏳ 下一批 |
| 5 | 三家完整命令、交换/路由/防火墙、中文备注默认开、33 实验、拓扑命名保存导入导出 | 命令部分见第 3 节；其余已有，交付前再验 |

## 3. 743 条命令重测结果（2026-12-23）
| 厂商 | 总数 | 支持 | 部分 | 不支持 | 视图进不去 |
|---|---|---|---|---|---|
| 华为 | 314 | 312 | 2 | 0 | 0 |
| H3C | 166 | 166 | 0 | 0 | 0 |
| 思科 | 263 | 255 | 7 | 1 | 0 |
| 合计 | 743 | 733 | 9 | 1 | 0 |

（上一轮基线：华为 305+9、H3C 74/166、思科 149/263。）
- 「支持」= 在对应设备、对应视图里真敲不报错；其中「需先配前置」的是真机也要求先有配置（如没开 OSPF 就 display ospf peer）。
- 不支持 1 条：`nat (inside,outside) dynamic interface` 在 ASA **全局模式**真机也报错（只能在 object network 里敲），全局等价写法 `nat (inside,outside) source dynamic any interface` 已支持。
- 部分 9 条：debug/terminal monitor（只有 ping 有调试输出）、思科 LACP/PAgP 协商没模拟（按静态聚合）、logging synchronous（只记配置）。
- 以前标「部分」的 ACL 端口号、SNMP、NTP、syslog 已用 `test/func_partial.js` 实测三家都生效，改判为支持。
- 注意：这张表测的是「命令认不认、视图进不进得去」，不等于每条都有完整转发效果；转发效果靠 run.js/scenes.js/func_partial.js 覆盖。

## 4. 本批改了哪些文件
- `comware.js`（新）：H3C Comware 命令层。Comware 特有命令自己处理（local-user 视图、line class、stp global enable、port-isolate group、broadcast-suppression、loopback-detection…），写法不同的翻成 VRP 交给华为补全+引擎落地（dev.__vrp 方式，和思科同一套），回显换回 Comware 写法，报错用 `% Unrecognized …`。
- `vrp_plus.js`：允许 H3C 经 __vrp 走华为补全；额外配置回显也对 H3C 生效；导出 `NEX_VRPX.sendSyslog`；H3C 的 SNMP sysDescr 改成 Comware。
- `hark_cisco.js`：接口名参数允许带连字符（Port-channel1）；同分写法由扩展模块覆盖命令库（解决 Ambiguous）；ASA 配置模式下可直接 show/write/copy/clear/ping；addCmd 标记 plus。
- `cisco_plus.js`：接入页面（之前写了没接）；修 Loopback/Port-channel/Tunnel 的正则取组错位；补「特权模式再敲 enable」、ASA 全局 twice NAT。
- `engine/shell.html`：接入 cisco_plus.js、comware.js。
- `test/cmd_gap.js`：H3C/ASA 前置条件补齐（和华为同口径）、记录前置失败原因、PARTIAL 按实测更新；`test/gap_table.py`、`test/func_partial.js`（新）。

## 5. 下一步先改什么（按顺序）
1. **左侧栏**（需求 2）：把顶栏按钮（实训实验、命令行、帮助、导出/导入配置、清空，以及 hark_ui/topo_store 插进顶栏的「配置+备注、命令速查、拓扑管理」）收进左侧栏「功能」区，设备库在下方；窄屏（≤ 820px）左侧栏变抽屉（左上角按钮开合，点遮罩关）。新模块建议 `side_ui.js`，不要改 engine/ui 的逻辑，只搬 DOM。
   - 三个入口按钮：排错模式、配置体检、数据包动画。点击时调用 `window.NEX_MODULES.<id>.open(ctx)`；模块没装时提示「该模块由小哈开发，尚未集成」。
   - 接口约定（给小哈）：`window.NEX_MODULES = window.NEX_MODULES || {}; NEX_MODULES.troubleshoot | cfgcheck | packetanim = { title, open(ctx), close() }`，ctx = `{ NE, devices: NE.Net 的设备列表, cables, exec(dev, line), selected }`。
   - 验收：桌面顶栏只剩品牌和主题；所有原功能在左侧栏能点到；手机抽屉能开合；scenes.js 10/10、run.js 33/33 不变。
2. **拓扑 D 混合式**（需求 1）：默认清爽图标卡片；点设备弹出真机面板（hark_ui 已有「真机外观」，复用）显示每个端口状态/连线；画布加「分区框」工具（命名、可拖、可改大小、随拓扑保存导出导入）。
   - 验收：分区框能随拓扑保存/导出/导入恢复；不影响 33 实验往返。
3. 交付前：重跑第 1 节全部测试，更新本页第 2、3 节，提交推送，单文件 html 交给主人。

## 6. 给下一个接手人的留言
- 先跑第 1 节命令确认基线（743 条：733 支持），再按第 5 节顺序干。
- 改哪块就改哪个模块文件，别在 dist 里改；新功能尽量做成新模块挂在 engine/shell.html 里。
- 三个模块（排错/体检/动画）别写，只留入口和接口。
- 交出去前照这一页的格式更新，写清做到哪、验收了什么、下一步先改什么。
