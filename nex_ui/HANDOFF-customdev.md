# HANDOFF · 第 8 项 自定义设备（定版：端口类型、板卡、命令套一家）（NEX_CUSTOMDEV）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/ui-custom-device-20261228`（由 H 推）。
- 依据：主人 11:54 定版；11:52 暂停前的草稿已按定版核对改正。
- 改动：**只新增** `nex_customdev/`；引擎、UI、shell.html 未改。

## 做了什么
设备库末尾「＋ 自定义设备」：名称、型号、厂商（华为 VRP / H3C Comware / 思科 IOS → 命令行就套这一家）、类型（华为：三层 / 二层交换、路由器、防火墙；H3C：三层交换；思科：交换、路由器、防火墙），按板卡（槽位 0–15）加端口组（百兆电口 / 千兆电口 / 千兆光口 / 千兆 Combo / 万兆光口 × 1–48），同板连续编号，实时预览端口名与错误；保存进 localStorage，与 hark_cisco.js 一样注册 NE.TEMPLATES + NEX_PALETTE，刷新后照常在设备库；可删除（画布上已有的设备照常工作）。命名：华为 GigabitEthernet0/板/口、10GE0/板/口；H3C GigabitEthernet板/0/口、Ten-GigabitEthernet板/0/口；思科交换 GigabitEthernet1/模块/口、路由器 0/子槽/口（从 0 起）。上限 8 块板、128 口。

## 验收
- `python3 nex_customdev/test/customdev_test.py dist/网络设备模拟器.html（24/24，含 Node 纯函数与三家真实命令行；附 customdev.png）`
- 8 项合装构建上每项验收再跑一遍全过；全量回归结果见 test/regress_report.md。

## 回归（与基线不同的都已查明原因）
33 套件全部相同；补跑套件、新 e2e 一致。

## 需要 H / 待核对
需 H 改主体的（本模块只拒绝并提示，未动）：1）engine/vrp/03_iface_names.js 的 parsePortName 不认 XGigabitEthernet（华为 S 系列万兆口真名）、40GE / FortyGigE、思科 FastEthernet——认了之后把 PORT 表里对应前缀从 null 改成名字即可开放；2）08_palette.js 的 renderPalette 未导出，新增自定义型号时本模块自己往 #palette 插按钮，建议导出 UI.renderPalette；3）H3C 只开放三层交换、思科无纯二层型号，是因为引擎这两家只有这些类型的命令行。
