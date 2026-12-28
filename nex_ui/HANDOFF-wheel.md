# HANDOFF · 第 2 项 画布滚轮缩放（NEX_WHEEL）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/ui-wheel-zoom-20261228`（由 H 推）。
- 依据：主人 11:54 定版；11:52 暂停前的草稿已按定版核对改正。
- 改动：**只新增** `nex_wheel/`；引擎、UI、shell.html 未改。

## 做了什么
原来只有 Ctrl/⌘+滚轮缩放；现在直接滚轮 = 以鼠标为锚点缩放（调 H 导出的 UI.zoomAt，上下限仍是主体 20%–260%），Shift+滚轮 = 横向平移，Ctrl/⌘+滚轮与触控板捏合仍走主体原逻辑；鼠标在工具条、弹窗、可滚动面板上不抢；缩放停 300 ms 后 UI.persist 记视图；可 NEX_WHEEL.setMode('off') 关掉。

## 验收
- `python3 nex_wheel/test/wheel_test.py dist/网络设备模拟器.html（14/14，含 Node 纯函数核对）`
- 8 项合装构建上每项验收再跑一遍全过；全量回归结果见 test/regress_report.md。

## 回归（与基线不同的都已查明原因）
33 套件全部相同；补跑套件、新 e2e 一致。

## 需要 H / 待核对
Shift+滚轮平移时主体的 applyTransform 未导出，本模块按同一写法直接写 #stageInner 的 transform；建议 H 导出 UI.applyTransform（一行），模块会改用它。
