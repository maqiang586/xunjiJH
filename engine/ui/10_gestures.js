/* 界面 · 指针手势 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 指针手势 ------------------------------ */
  /**
   * 鼠标和触摸走同一套逻辑（Pointer Events）。
   *
   * 为什么必须这样：**手机上拖动不会连续触发 mousemove** —— 兼容鼠标事件只在抬手时补一次，
   * 所以原来那套 mousedown/mousemove/mouseup 在手机上表现为「按下去没反应、松手跳一下」，
   * 也就是「部件拖不动」。同时触摸端还缺两种能力：
   *   · dblclick 不可靠（双击既不触发 click 也不触发 dblclick，浏览器可能在等双击缩放）
   *   · contextmenu（右键）压根没有
   * 所以这里把它们补成双击（doubleTap）和长按（longPress）。
   *
   * opt:
   *   onDown(ev, ctx) / onMove(ev, ctx) / onUp(ev, ctx)  —— 拖动全过程（ctx 里带 dx/dy/moved）
   *   onTap(ev)        单击（没怎么移动、也没触发长按）
   *   onDoubleTap(ev)  双击 / 双击两下
   *   onLongPress(ev)  长按（代替右键）
   *   onContextMenu(ev) 鼠标右键（触摸端不会触发，触摸端用 onLongPress）
   *   slop             判定「算不算移动」的阈值（屏幕像素）
   *   tapKey           双击判定按这个键记「上次单击」（元素会被 render 重建时必须传，否则双击接不上）
   */
  const TAP_SLOP = 8;
  const DOUBLE_TAP_MS = 320;
  const LONG_PRESS_MS = 520;
  /* 双击判定用的「上次单击时间」按 tapKey 记在这里，而不是记在元素自己身上。
     原因（2026-12-24 修「双击交换机打不开命令行」）：单击设备会 render()，整个画布的卡片被重建，
     第二下点到的是一个新元素 —— 记在旧元素闭包里的 lastTapAt 跟着丢了，第二下永远被当成第一下，双击永远不触发。
     传了 opt.tapKey（如 'dev:' + id）的元素重建后仍能接上上一次单击。 */
  const TAP_LAST = new Map();

  function bindGestures(el, opt) {
    const slop = opt.slop == null ? TAP_SLOP : opt.slop;
    let pid = null;
    let sx = 0;
    let sy = 0;
    let longTimer = null;
    let lastTapAt = 0;
    let longFired = false;
    let lastType = 'mouse';
    const ctx = { dx: 0, dy: 0, moved: false };

    const clearLong = () => {
      if (longTimer) {
        clearTimeout(longTimer);
        longTimer = null;
      }
    };
    const release = (ev) => {
      clearLong();
      if (pid !== null) {
        try { el.releasePointerCapture(pid); } catch (e) { /* 已自动释放 */ }
      }
      pid = null;
      void ev;
    };

    el.addEventListener('pointerdown', (ev) => {
      lastType = ev.pointerType || 'mouse';
      if (ev.button != null && ev.button !== 0) return; // 只认左键 / 单指
      if (pid !== null) return; // 已经有一根手指在操作这个元素
      pid = ev.pointerId;
      sx = ev.clientX;
      sy = ev.clientY;
      ctx.dx = 0;
      ctx.dy = 0;
      ctx.moved = false;
      longFired = false;
      try { el.setPointerCapture(pid); } catch (e) { /* 某些环境不支持，忽略 */ }
      if (opt.onDown) opt.onDown(ev, ctx);
      /* 长按只给触摸端（笔也算）。鼠标按住不动 0.5 秒就弹「确定删除设备吗」是纯粹的误触 ——
         桌面要删设备有点 ×、右键、选中后按 Delete 三条路，不缺长按这一条。 */
      if (opt.onLongPress && lastType !== 'mouse') {
        longTimer = setTimeout(() => {
          longTimer = null;
          longFired = true;
          ctx.moved = true; // 长按之后不再当成拖动/单击
          if (opt.onUp) opt.onUp(ev, ctx);
          opt.onLongPress(ev);
        }, LONG_PRESS_MS);
      }
    });

    el.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== pid) return;
      ctx.dx = ev.clientX - sx;
      ctx.dy = ev.clientY - sy;
      if (!ctx.moved && Math.hypot(ctx.dx, ctx.dy) > slop) {
        ctx.moved = true;
        clearLong(); // 一旦开始拖动就不再触发长按
      }
      if (opt.onMove) opt.onMove(ev, ctx);
    });

    const finish = (ev) => {
      if (ev.pointerId !== pid) return;
      const moved = ctx.moved;
      const long = longFired;
      release(ev);
      if (long) return;
      if (moved) {
        if (opt.onUp) opt.onUp(ev, ctx);
        return;
      }
      if (opt.onUp) opt.onUp(ev, ctx);
      const now = Date.now();
      const key = opt.tapKey ? String(typeof opt.tapKey === 'function' ? opt.tapKey() : opt.tapKey) : null;
      const prev = key ? TAP_LAST.get(key) || 0 : lastTapAt;
      const setLast = (t) => { if (key) { if (t) TAP_LAST.set(key, t); else TAP_LAST.delete(key); } else lastTapAt = t; };
      if (opt.onDoubleTap && now - prev < DOUBLE_TAP_MS) {
        setLast(0);
        opt.onDoubleTap(ev);
      } else {
        setLast(now);
        if (opt.onTap) opt.onTap(ev);
      }
    };
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', (ev) => {
      if (ev.pointerId !== pid) return;
      ctx.moved = true; // 当作「拖动被取消」，不做单击判定
      release(ev);
      if (opt.onCancel) opt.onCancel(ev, ctx);
    });
    // 触摸长按会弹出系统的「复制 / 搜索」菜单，一律禁掉。
    // 鼠标右键则交给 onContextMenu（触摸端已经用 longPress 覆盖，不重复触发）。
    el.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (opt.onContextMenu && lastType !== 'touch') opt.onContextMenu(ev);
    });
  }
