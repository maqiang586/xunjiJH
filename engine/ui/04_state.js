/* 界面 · 运行时状态 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 运行时状态 ------------------------------ */
  const UI = {
    scale: 1,
    panX: 0,
    panY: 0,
    selDev: null,
    selCable: null, // 当前选中的连线（可 Delete 删除）
    selNote: null, // 当前选中的文字标签
    editingNote: null, // 正在编辑文字（textarea 状态）
    replug: null, // 正在拖拽改接的连线 { id, end:'a'|'b', x, y }
    pend: null, // { devId, portId }
    tabs: [],
    activeTab: null,
    hist: {},
    histIdx: -1,
    labs: [],
    currentLab: null,
    // 拓扑显示：icon = 清爽图标（点开看真机面板），panel = 全部按真机面板画
    view: (function () { try { return localStorage.getItem('nex-view') || 'icon'; } catch (e) { return 'icon'; } })(),
    open: {} // 图标模式下已点开的设备 id → true
  };
