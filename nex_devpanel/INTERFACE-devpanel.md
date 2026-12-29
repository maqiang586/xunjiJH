# INTERFACE · NEX_DEVPANEL 设备面板与端口核对（第一批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_devpanel/devpanel_verify.js <网络设备模拟器.html> [--out 目录] [--name 名] [--repeat N]` | 对每种设备跑端口与面板检查，写 md / json；退出码 0 = 跑完（失败看报告），2 = 运行出错 |
| `node nex_devpanel/selftest/selftest.js <网络设备模拟器.html>` | 自测本模块 |

## 覆盖对象
`NE.TEMPLATES` 里的全部设备型号（当前 13 种：华为 S5700 / S3700 / AR6121 / USG6000V / S16700、PC、Server、思科 C9300 / C9600X / ISR4331 / ASA5506、华三 S7506E / S5130），另加实验 linux-srv 里的 Linux 服务器。每种设备新开一个内存页面。

## 检查项
| 编号 | 内容 |
|---|---|
| P1 | 端口数 = 模板说明 desc 里「N×…」合计 |
| P2 | 光 / 电 / Combo 数 = desc 里写明类型的段（有段没写类型时只要求「不少于」） |
| P2b | desc 里点名的端口名（如 GigabitEthernet1/1）在引擎里存在（desc 点名时才有） |
| P3 | 端口名不重复 |
| P4 | 画布真机面板（UI.view='panel'）画出的端口 = 引擎物理口：名字、数量、顺序，标签为 GE / E 缩写 |
| P5 | 面板端口标签缩写后不撞名 |
| P6 | 面板上每个端口都能接线（对端用同型号同类端口，NE.Net.addCable 后立刻拆掉） |
| P7 | 逻辑口不画、不接线（记录） |
| P8 | 命令行接口列表（华为 / 华三 display interface brief，思科 show ip interface brief，ASA show interface）列出全部物理口，不多不少；终端设备只看有输出 |
| P9 | 图标卡片「已连 / 总数」接线后正确 |
| L1 | 左侧设备库有这一项（文字与型号不同的记录） |
| D1–D4 | 「查看 / 编辑设备」面板（NEX_EDIT.openDevice）：能打开；型号 / 类型 / 厂商；端口表行数与「N 个，已连线 M 个」；对端列 |
| D5 | 命令行配地址（路由器 / 防火墙 / 终端）或 VLAN（交换机）后，面板地址 / VLAN 列跟着变 |
| D6 / D7 | 命令行 description / shutdown → 面板描述框 / 「开」勾选 |
| D8 | 新设备端口的「开」与命令行管理状态一致（思科路由器口出厂 shutdown） |
| D9 | 面板改名 → hostname、提示符、配置里 sysname / hostname |
| D10 / D11 | 面板改描述 / 关端口 → 配置里 description / shutdown |
| D12 | 面板备注保存 |
| D13 | 「打开命令行 / 打开 PC 桌面」按钮真的打开 |

## 输出
`<名>.json`：`summary{types, templates, checks, pass, fail}`、`perDev[{device, checks, pass, fail[]}]`、`rows[{device, item, expect, actual, pass, note}]`、`stable`。

## 依赖
Node ≥ 18 + jsdom。不依赖第二、三批。
