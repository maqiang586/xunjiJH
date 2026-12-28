# NEX_DIAGFOLD 接口（第 5 项 诊断工具收进「?」旁，点击在下方展开）

文件：diag_fold.js。全局 `window.NEX_DIAGFOLD`。只新增，不改主体 / 引擎 / UI / shell.html。

## 对外
NEX_DIAGFOLD.items() / open() / close() / mount()；GROUP 组名。

## 需要 H 的（INTERFACE，主体改动小哈未做）
无。

## PR6（14:28）
- 菜单定位：left = 按钮左边（放不下则贴右 6 px），top = 按钮底 + 6；data-dir="down"；CSS 变量 --nex-caret 是小三角横向位置。
