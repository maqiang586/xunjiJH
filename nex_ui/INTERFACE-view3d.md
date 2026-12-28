# NEX_VIEW3D 接口（第 7 项 立体图（定版：标注设备位置、切换、编辑、旋转、缩放；原需求：导入图片））

文件：view3d.js。全局 `window.NEX_VIEW3D`。只新增，不改主体 / 引擎 / UI / shell.html。

## 对外
NEX_VIEW3D.open / close / setMode / mark(id,u,v) / unmark / goto(id) / next(±1) / setView / setImage / get / clampView / clampPos / checkImage / order / step / scopeKey / homography / applyH / localUV。

## 需要 H 的（INTERFACE，主体改动小哈未做）
发现（主体）：#stage 是 overflow:hidden，但拖放 / 聚焦时浏览器仍会把它滚几百像素，盖在画布区上的层（立体图、开始页）会跟着偏；本模块打开期间把 scrollLeft/Top 钉回 0。建议 H 在 style.css 给 .stage 用 overflow:clip 根治（一行，主体，未改）。

## PR6（14:28）
- 入口 #nexView3dBtn 在 .stage 内绝对定位（右上，#wireLegend 下方）；placeBtn() 重排；open / close 被包一层以同步入口显隐。
