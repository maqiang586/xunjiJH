# xunjiJH · 网络设备模拟器（模块版）

华为 / H3C / 思科网络设备模拟器：拓扑连线、三家命令行、中文备注、实验保存。Copyright (c) 2026 MQ。

> 接手先看 **HANDOFF.md**（做到哪、验收结果、下一步、验收标准）。排错模式 / 配置体检 / 数据包动画三个模块归小哈写，这里只留入口。

## ⬇ 下载（先用起来）
| 版本 | 文件 | 怎么用 |
|---|---|---|
| **Windows 软件 v0.38.0**（2026-12-26，含真机对齐 R1–R14、R15 VRRP 抢占与 STP 状态迁移、LACP 成员口命令、对端协商与超时、BGP 定时器、R19 连线故障与右键故障注入、华为文档对照两轮、框选对齐 / 撤销历史持久化 / 触屏框选 / 拓扑校验、License 演示开关、下次启动文件） | [download/NetSim-win64-v0.38.0.zip](download/NetSim-win64-v0.38.0.zip)（约 98 MB） | 解压整个文件夹 → 双击 `NetSim.exe` |
| 单文件网页版（同一版本） | [download/网络设备模拟器.html](download/网络设备模拟器.html)（约 2 MB，随每批更新） | 下载后用 Edge / Chrome 打开 |

- 打开 GitHub 上的文件页后点右侧「Download raw file」（下载图标）即可下载。旧版发布说明见 [Releases v0.14.0](https://github.com/maqiang586/xunjiJH/releases/tag/v0.14.0)。
- 首次运行 Windows 可能提示「Windows 已保护你的电脑」（软件未做数字签名）：点「更多信息 → 仍要运行」。要求 Windows 10/11 64 位。
- **本地存档**：Windows 软件存在 `%APPDATA%\NetSim`（拓扑图库、分区框、设置，关掉再开还在）；网页版存在浏览器里（换浏览器或清缓存会丢）。换电脑用「拓扑图库 → 导出 / 导入」。
- 快捷键：F5 刷新、F12 调试、Ctrl +/- 缩放、Ctrl+Z / Ctrl+Y 撤销重做。
- 详细说明：[download/使用说明.txt](download/使用说明.txt)。

**已知问题 / 还在改的地方**（不影响先用，后续更新会重新上传同一位置）：
- 软件未签名、图标还是默认图标；Windows 版外壳为 Electron 33，去掉了软件渲染备用库，极少数没有显卡驱动的电脑可能显示异常，可改用网页版。
- 命令：743 条基线 742 条支持（思科 ASA `nat (inside,outside) dynamic interface` 不支持）；扩展常用命令 382 条已支持；部分协议细节（OSPF/BGP 定时器、IS-IS、VXLAN 等）只做到教学级，正在按真机逐步对齐。
- 防火墙 / 源 NAT 路径的 ping 不检查回程接口 ACL（按真机会话放行处理）。
- 手机版不做，手机浏览器只保证能打开。

## 真机对齐计划（简表，详表见 [HANDOFF.md](HANDOFF.md)「真机对齐计划表」）
| 批次 | 内容 | 状态 |
|---|---|---|
| R1 | 华为/H3C 二层 VLAN·Access·Trunk 的配置导出与显示 | 已完成 ✅ |
| R2 | 二层协议行为：Trunk 默认放行 VLAN 1、STP 缺省 MSTP、端口角色 | 已完成 ✅ |
| R3 | 三层：接口 IP、静态路由、OSPF、RIP 的显示、状态与默认值 | 已完成 ✅（华为） |
| R4 | ACL / NAT / 防火墙 | 已完成 ✅ |
| R5 | DHCP、VRRP、链路聚合 LACP | 已完成 ✅ |
| R6 | 思科 IOS / ASA 输出与配置顺序 | 已完成 ✅ |
| R7 | 三家报错与提示原文按手册定稿 | 已完成 ✅ |
| R8 | 配置可搬真机：导出自检 + 上真机前核对清单 | 已完成 ✅ |
| R9 | 重启与保存：未保存重启丢失、保存后重启保留、真机提示 | 已完成 ✅ |
| R10 | 固件版本与 License：版本信息格式、授权受限提示 | 已完成 ✅（小哈） |
| R11 | 日志与告警：真机格式、级别过滤、常见日志 | 已完成 ✅（小哈） |
| R12 | 硬件端口与光模块：接口物理状态、光模块、电源风扇（模拟值） | 已完成 ✅（小哈） |
| R13 | 时延与丢包模拟：可调、有波动，标明模拟值 | 已完成 ✅（小哈） |

模拟到什么程度：硬件状态、版本、License、日志、时延丢包都按真机格式模拟（R9–R13），数值为模拟值；仍不对齐：真实性能与实测时延、硬件电气故障、真实升级与 License 校验、协议定时器真实计时、大规模表项、加密真实运算、对外真实通信。详见 HANDOFF。

## 构建
```
python3 build.py        # 生成 dist/网络设备模拟器.html（单文件，双击打开）
```
改哪块就改哪个文件，再运行 build.py。模块清单见 `模块说明.txt`。

## 目录
- `engine/shell.html` 页面骨架，按 `<!--@mod 文件 | 标题-->` 拼入各模块
- `engine/core/` 数据模型与转发（二三层、VRRP、IPsec、防火墙、NAT、OSPF、RIP、STP、DHCP…）
- `engine/vrp/` 华为命令行；`engine/ui/` 画布、终端、实验、导入导出
- 根目录 `*.js` 扩展模块：思科（hark_cisco）、H3C（hark_h3c）、华为补全（vrp_plus）、路由补全/BGP（route_plus）、配置导入导出（cfg_io）、命令库（cmdlib*）、拓扑推断与管理、实验、界面扩展、PC 桌面
- `test/` 命令缺口统计等脚本（`cd test && npm install` 后用 node 运行）
- `vendor/` 原版 NE_HWSIM 及其 MIT 许可，engine/ 代码源自它

## 未放进公开仓库
现网配置（`sites/`、`topo_dgfj.js`）和用到现网地址的回归脚本（`test/run.js`、`test/scenes.js`）。缺这些时 build.py 自动跳过，生成的页面不含内置现网拓扑。
