# HANDOFF · 第 5 项 诊断工具收进「?」旁，点击在下方展开（NEX_DIAGFOLD）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/ui-diag-fold-20261228`（由 H 推）。
- 依据：主人 11:54 定版；11:52 暂停前的草稿已按定版核对改正。
- 改动：**只新增** `nex_diagfold/`；引擎、UI、shell.html 未改。

## 做了什么
左栏「诊断工具」组（排错模式 / 配置体检 / 数据包动画）收起不占位；顶栏「?」紧左边加「诊断 ▾」，点一下在按钮下方展开三项，菜单项 = 点原按钮（原按钮留在 DOM，状态、测试照常）；开着的工具打勾、按钮上显示绿点；点空白 / Esc / 再点一次收起。

## 验收
- `python3 nex_diagfold/test/diagfold_test.py dist/网络设备模拟器.html（11/11）`
- 8 项合装构建上每项验收再跑一遍全过；全量回归结果见 test/regress_report.md。

## 回归（与基线不同的都已查明原因）
e2e_web、e2e_userpath 点左栏 #nexTool-troubleshoot（排错模式）时它已按定版收进「?」旁 → 超时失败，属预期；改成先点 #nexDiagBtn 再点菜单项即可（菜单项 = 原按钮 click）。其余 32 套件与基线一致。

## 需要 H / 待核对
无。
