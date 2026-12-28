# NEX_WHEEL 接口（第 2 项 画布滚轮缩放）

文件：wheel_zoom.js。全局 `window.NEX_WHEEL`。只新增，不改主体 / 引擎 / UI / shell.html。

## 对外
NEX_WHEEL.factor(deltaY, deltaMode) / anchorZoom(view, mx, my, f) / mode() / setMode('zoom'|'off')

## 需要 H 的（INTERFACE，主体改动小哈未做）
Shift+滚轮平移时主体的 applyTransform 未导出，本模块按同一写法直接写 #stageInner 的 transform；建议 H 导出 UI.applyTransform（一行），模块会改用它。
