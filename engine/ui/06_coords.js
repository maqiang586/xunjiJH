/* 界面 · 坐标换算 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 坐标换算 ------------------------------ */
  /* PC 只有一个网口：卡片既矮又窄，端口网格的列数也跟着少 */
  function cardW(dev) {
    if (isIconCard(dev)) return ICON_W;
    const m = metrics();
    return isCompactCard(dev) ? m.pcW : m.cardW;
  }
  function colsOf(dev) {
    return isCompactCard(dev) ? PC_COLS : COLS;
  }
  function colW(dev) {
    const m = metrics();
    const n = colsOf(dev);
    return (cardW(dev) - 2 * BORDER - 2 * m.padX - (n - 1) * m.gap) / n;
  }
  /* ❗这三处必须和 CSS 的 .card.compact 用同一个判定（isCompactCard）。
     之前只改了卡片的 class 和宽度，忘了这里 —— 结果服务器 / 防火墙的端口中心
     比实际位置低了 16px，连线看着像从"设备外侧下方"出发。 */
  function headH(dev) {
    const m = metrics();
    return isCompactCard(dev) ? m.headHPc : m.headH;
  }
  function portsPadTop(dev) {
    const m = metrics();
    return isCompactCard(dev) ? m.portsPadTopPc : m.portsPadTop;
  }
  function cardBottomPad(dev) {
    const m = metrics();
    return isCompactCard(dev) ? m.cardBottomPadPc : m.cardBottomPad;
  }

  function portCenter(dev, idx) {
    if (isIconCard(dev)) return { x: dev.x + ICON_W / 2, y: dev.y + ICON_H / 2 };
    const m = metrics();
    const cols = colsOf(dev);
    const w = colW(dev);
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
      x: dev.x + BORDER + m.padX + col * (w + m.gap) + w / 2,
      y: dev.y + BORDER + headH(dev) + portsPadTop(dev) + row * (m.portH + m.gap) + m.portH / 2
    };
  }

  function cardHeight(dev) {
    if (isIconCard(dev)) return ICON_H;
    const m = metrics();
    const cols = colsOf(dev);
    const rows = Math.ceil(dev.ports.filter((p) => !p.virtual).length / cols) || 1;
    return 2 * BORDER + headH(dev) + portsPadTop(dev) + rows * m.portH + (rows - 1) * m.gap + cardBottomPad(dev);
  }

  function screenToWorld(sx, sy) {
    const rect = $('stage').getBoundingClientRect();
    return {
      x: (sx - rect.left - UI.panX) / UI.scale,
      y: (sy - rect.top - UI.panY) / UI.scale
    };
  }

  function applyTransform() {
    $('stageInner').style.transform = `translate(${UI.panX}px, ${UI.panY}px) scale(${UI.scale})`;
    updateHud();
  }
