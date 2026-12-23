# xunjiJH · 网络设备模拟器（模块版）

华为 / H3C / 思科网络设备模拟器：拓扑连线、三家命令行、中文备注、实验保存。Copyright (c) 2026 MQ。

> 接手先看 **HANDOFF.md**（做到哪、验收结果、下一步、验收标准）。排错模式 / 配置体检 / 数据包动画三个模块归小哈写，这里只留入口。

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
