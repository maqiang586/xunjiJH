# NEX_START / NEX_LIBHIDE / NEX_LIBSHOW 接口（第 3+4 项（定版合为一条）：启动 eNSP 式开始页（保存的拓扑 + 样例点开或新建）、启动隐藏图库、新建显示图库）

文件：start_page.js、lib_hide.js、lib_show.js。全局 `window.NEX_START / NEX_LIBHIDE / NEX_LIBSHOW`。只新增，不改主体 / 引擎 / UI / shell.html。

## 对外
NEX_START.open / close / shouldShow / recent / groupLabs / enabled / setEnabled；NEX_LIBHIDE.shouldHide / hide / show / isHidden（TARGET 组名）；NEX_LIBSHOW.reveal()。只用 NEX_TOPO.list / load / create / open、UI.loadLab、NE.LABS。

## 需要 H 的（INTERFACE，主体改动小哈未做）
1）启动时主体仍会先载入 vlan-basic 并弹实验说明，开始页把它关掉再盖上；如 H 希望省掉这一下，可在 23_boot 里开始页启用时不弹说明（主体改动，未做）。2）开始页启动即出现，会挡住依赖「启动后直接点画布」的老 e2e：合装回归时用 localStorage nex-start-v1={"off":true} 关掉（见 INTEGRATION），H 的测试也需要同样一行。

## PR6（14:28）
- NEX_LIBHIDE：TARGETS = [拓扑图库, 设备库]；els(name)；hide / show / isHidden 不给名字 = 全部目标（设备库 = 左栏 h3 + #palette）。
- NEX_LIBSHOW.reveal() 同时调 NEX_LIBHIDE.show()（单独装时直接显示被隐藏的 h3 / #palette）。
- 开始页「＋ 新建拓扑」也会让两组显示回来。
