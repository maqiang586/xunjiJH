/* 界面 · 布局尺寸 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 布局尺寸 ------------------------------ */
  /* 尺寸的唯一来源是 index.html 里的 CSS 变量（--card-w / --port-h / --head-h ...）。
     移动端的媒体查询只改那几个变量，JS 这边跟着变，两边不会各写一套导致连线端点错位。
     （过去 JS 和 CSS 各写一份，改一处就会让连线偏离端口中心。） */
  const COLS = 14;
  const PC_COLS = 4; // PC / 服务器只有一个网口、防火墙只有 4 个口：列数少一点，端口才不至于挤成小方块
  /** 用「窄卡片」的设备：PC / 服务器 / 防火墙（端口少，宽卡片会显得空） */
  const isCompactCard = (d) => !!d && (d.type === 'pc' || d.type === 'server' || d.type === 'firewall');
  /* 混合式拓扑（MQ 2026-12-23）：图标模式下没点开的设备画成小图标，所有端口的连线都汇到图标中心；
     点开（UI.open[id]）的设备按真机面板画，端口可点、可接线。 */
  const ICON_W = 92, ICON_H = 78;
  const isIconCard = (d) => !!d && typeof UI !== 'undefined' && UI.view === 'icon' && !(UI.open && UI.open[d.id]);
  const BORDER = 1; // .card 的 border 宽度。box-sizing 是 border-box，算端口坐标时必须减掉

  const M_FALLBACK = {
    cardW: 260, pcW: 126, padX: 13, gap: 3, portH: 14,
    headH: 46, headHPc: 30, portsPadTop: 6, portsPadTopPc: 4, cardBottomPad: 12, cardBottomPadPc: 7
  };
  let M = null; // 缓存的尺寸表
  function metrics() {
    if (M) return M;
    const cs = getComputedStyle(document.documentElement);
    const px = (name, dft) => {
      const v = parseFloat(cs.getPropertyValue(name));
      return Number.isFinite(v) ? v : dft;
    };
    M = {
      cardW: px('--card-w', M_FALLBACK.cardW),
      pcW: px('--card-w-pc', M_FALLBACK.pcW),
      padX: px('--pad-x', M_FALLBACK.padX),
      gap: px('--gap', M_FALLBACK.gap),
      portH: px('--port-h', M_FALLBACK.portH),
      headH: px('--head-h', M_FALLBACK.headH),
      headHPc: px('--head-h-pc', M_FALLBACK.headHPc),
      portsPadTop: px('--ports-pt', M_FALLBACK.portsPadTop),
      portsPadTopPc: px('--ports-pt-pc', M_FALLBACK.portsPadTopPc),
      cardBottomPad: px('--ports-pb', M_FALLBACK.cardBottomPad),
      cardBottomPadPc: px('--ports-pb-pc', M_FALLBACK.cardBottomPadPc)
    };
    return M;
  }
  /** 尺寸可能随窗口/旋屏/媒体查询变化，这些时机要丢掉缓存重新读 */
  function invalidateMetrics() {
    M = null;
  }
