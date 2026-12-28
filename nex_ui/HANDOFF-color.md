# HANDOFF · 第 1 项 设置：界面颜色 + 命令行字体（定版「字体背景色自选保存」+ 12:51 追加「问号旁加设置、与诊断并排；CLI 字体色 / 背景色 / 大小 / 字体可选、保存并记住」，合并为一项）（NEX_COLOR）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/ui-settings-20261228`（由 H 推；替代上一版 nb_ui_color 的 xiaha/ui-color-20261228）。
- 改动：**只新增** `nex_color/`；引擎、UI、style.css、shell.html 未改。

## 做了什么
- 入口：顶栏「?」左边「⚙ 设置」。装了第 5 项时与「诊断 ▾」并排，顺序固定为 诊断 · 设置 · ?（MutationObserver 保证谁先加载都一样）；没装第 5 项时它自己靠右。上一版放在画布右下 HUD 的「颜色」按钮已去掉（合并进设置，免得重复）。
- 面板在按钮下方展开，两页：
  - 界面颜色：11 项颜色取色即时生效、预设（默认 / 高对比 / 护眼）、WCAG 对比度检查（文字 <4.5、图形 <3 警告）、恢复本主题默认；深色 / 浅色两套分开存 nex-colors-v1。
  - 命令行：文字颜色、背景颜色、字号 10–24 px、字体（缺省等宽 / Consolas / Cascadia Mono / JetBrains Mono / Menlo / Courier New / Lucida Console / 宋体 / 微软雅黑 / 系统等宽），带预览与对比度提示，存 nex-cli-v1，深浅主题共用；恢复命令行默认。只作用于下方命令行面板（输出区 + 输入行），文字色只给面板本身，回显里自带颜色的提示符 / 备注 / 报错保持原色；字号、字体整块统一。
- 点空白 / 完成 / × 关闭；刷新后都记住。

## 验收
- `node nex_color/test/color_test.js` → 19/19（含 CLI：合法保存、字号边界 10/24 与 9/25/12.5、坏颜色、未知字体、对比度警告、只写设了的项）
- `python3 nex_color/test/smoke_browser.py dist/网络设备模拟器.html` → 单项 21/21；8 项合装（NEX_COMBINED=1）22/22（多一条「与诊断并排」），连跑 6 次全过。截图 test/settings_cli.png。
- 全量回归见 test/regress_report.md / regress_note.md。

## 回归
单项构建 33 套件全部与基线相同（ui_check 也相同）。上一版的 ui_check 差异其实是启动时读计算样式拖慢 jsdom、挤乱 side_ui / topo_edit 启动顺序，已修（见 test/regress_note.md）。

## 需要 H / 待核对
- 无主体改动需求。
- 测试发现（环境，非本模块）：无头 Chromium 打开 file:// 页面，刷新后 localStorage 偶发整批丢掉最近写入（没有任何 removeItem / clear 调用，主体自己的主题键也丢）；基线 main 82c68a8 不装模块用 test/env_storage_probe.py 实测 1/6 复现。本测试用探针键识别后重放重试；H 的老 e2e 若有「刷新后还在」的断言，可能同样偶发。是否影响真实浏览器未验证（推断：桌面 Chrome 打开本地文件时也可能出现，建议 H 用 http 本地服务跑测试再看）。
- issue #4（深色提示框、浅色设备文字看不清）可用「高对比」预设或命令行页临时缓解，根治仍在 style.css（主体）。
