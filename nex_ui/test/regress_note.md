# 回归说明（单项集成构建，基线 82c68a8）

e2e_web、e2e_userpath 点左栏 #nexTool-troubleshoot（排错模式）时它已按定版收进「?」旁 → 超时失败，属预期；改成先点 #nexDiagBtn 再点菜单项即可（菜单项 = 原按钮 click）。其余 32 套件与基线一致。

8 项合装构建（all8）：各项验收在合装页上重跑全过（NEX_COMBINED=1）；全量回归的差异 = 上述各项差异之和，无额外差异。
