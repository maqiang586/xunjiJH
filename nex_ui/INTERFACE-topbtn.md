# NEX_TOPBTN 接口（第 6 项 画布上方去重复按钮）

文件：topbar_dedupe.js。全局 `window.NEX_TOPBTN`。只新增，不改主体 / 引擎 / UI / shell.html。

## 对外
NEX_TOPBTN.PAIRS（对照表）/ plan(keys, present, keep) / apply() / last；KEEP 保留名单。

## 需要 H 的（INTERFACE，主体改动小哈未做）
无。

## PR6（14:28）
- KEEP 缺省 []；PAIRS 加 save → #nexLibSaveCur。
- save()：点工具条隐藏的保存；mountSave()：在 #libNew 后插「保存」#nexLibSaveCur；document keydown Ctrl/⌘+S → save()。
