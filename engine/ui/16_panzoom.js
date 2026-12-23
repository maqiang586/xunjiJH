/* 界面 · 画布平移缩放 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 画布平移缩放 ------------------------------ */
  /** 以画布坐标 (mx,my) 为锚点缩放到 next（锚点下的内容保持不动） */
  function zoomAt(mx, my, next) {
    const old = UI.scale;
    const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
    if (s === old) return;
    UI.panX = mx - (mx - UI.panX) * (s / old);
    UI.panY = my - (my - UI.panY) * (s / old);
    UI.scale = s;
    applyTransform();
  }
  /** 屏幕中心缩放（给缩放按钮用） */
  function zoomBy(factor) {
    const rect = $('stage').getBoundingClientRect();
    zoomAt(rect.width / 2, rect.height / 2, UI.scale * factor);
    persist();
  }
  /** 把所有设备统统一屏放好（加载实验、旋转屏幕、点「适应画布」都走这里） */
  function fitView() {
    const devs = E.Net.devices;
    if (!devs.length) return;
    const minX = Math.min(...devs.map((d) => d.x));
    const maxX = Math.max(...devs.map((d) => d.x + cardW(d)));
    const minY = Math.min(...devs.map((d) => d.y));
    const maxY = Math.max(...devs.map((d) => d.y)) + 180;
    const rect = $('stage').getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const s = Math.min(1.1, Math.min(rect.width / (maxX - minX + 80), rect.height / (maxY - minY + 80)));
    // 手机上屏幕窄，自动适应容易把拓扑压得看不清端口；给一个不要太小的下限
    UI.scale = Math.min(1.1, Math.max(narrow() ? 0.45 : 0.35, s));
    UI.panX = (rect.width - (maxX - minX) * UI.scale) / 2 - minX * UI.scale;
    UI.panY = (rect.height - (maxY - minY) * UI.scale) / 2 - minY * UI.scale;
    viewEpoch++;
    applyTransform();
  }

  /** 一台设备都看不见就自动适应画布。
      典型场景：存档是在宽屏上存的，换到窄屏 / 小窗打开，pan 还是上次的值 → 画布一片空白，
      看起来就像「设备丢了 / 加不进去」。只在初始化时调一次，不干扰用户主动平移。 */
  function ensureVisible() {
    const devs = E.Net.devices;
    if (!devs.length) return;
    const rect = $('stage').getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const s = UI.scale;
    const hit = devs.some((d) => {
      const x = d.x * s + UI.panX;
      const y = d.y * s + UI.panY;
      const w = cardW(d) * s;
      const h = cardHeight(d) * s;
      return x + w > 0 && y + h > 0 && x < rect.width && y < rect.height;
    });
    if (!hit) fitView();
  }

  /** 把某台设备拉回视口中央（保持当前缩放）。
      用在「点设备库加了一台，但落点算到视口外」的时候 —— 否则用户看到的是「点了没反应」。 */
  function bringIntoView(d) {
    const rect = $('stage').getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const s = UI.scale;
    const x = d.x * s + UI.panX;
    const y = d.y * s + UI.panY;
    const w = cardW(d) * s;
    const h = cardHeight(d) * s;
    const seen = x + w > 20 && y + h > 20 && x < rect.width - 20 && y < rect.height - 20;
    if (seen) return;
    UI.panX = rect.width / 2 - (d.x + cardW(d) / 2) * s;
    UI.panY = rect.height / 2 - (d.y + cardHeight(d) / 2) * s;
    applyTransform();
  }

  /** 当前是不是窄屏 / 手机 —— 和 index.html 的媒体查询用同一套条件，避免两处不一致。
      条件：宽度 <=760px，或者是「矮视口 + 触摸」（横屏手机 844×390 这种）。 */
  const NARROW_MQ = '(max-width: 760px), (max-width: 1024px) and (max-height: 520px)';
  function narrow() {
    return window.matchMedia(NARROW_MQ).matches;
  }

  const MIN_SCALE = 0.2;
  const MAX_SCALE = 2.6;

  function setupStage() {
    const stage = $('stage');

    /* 单指 / 左键按住空白处 = 平移画布；两指捏合 = 缩放。
       触摸端以前完全没有处理：手指拖动既不会平移也不会滚动，看着就像"卡住了"。 */
    const live = new Map(); // pointerId -> 最新坐标
    let mode = null;
    let g = null;

    /* ❗只认「画布自己」的空白：stage / stageInner / stageInner 里的 svg 根。
       不能写成「只要 tagName 是 svg 就算空白」—— 界面里到处是内联 svg 图标，
       点在图标上就变成拖画布了（HUD 的主题按钮踩过）。 */
    const blank = (t) => {
      if (t === stage || t.id === 'stageInner') return true;
      if (t.tagName && t.tagName.toLowerCase() === 'svg') return !!t.closest('#stageInner');
      return false;
    };

    const beginPan = (ev) => {
      const rect = stage.getBoundingClientRect();
      mode = 'pan';
      g = { x: ev.clientX, y: ev.clientY, panX: UI.panX, panY: UI.panY, rect };
    };
    const beginPinch = () => {
      const rect = stage.getBoundingClientRect();
      const [p1, p2] = [...live.values()];
      const mx = (p1.x + p2.x) / 2 - rect.left;
      const my = (p1.y + p2.y) / 2 - rect.top;
      // 两指中点对应的世界坐标，缩放过程中保持它不动
      const wx = (mx - UI.panX) / UI.scale;
      const wy = (my - UI.panY) / UI.scale;
      mode = 'pinch';
      /* ❗scale0 是手势**开始时**的缩放，必须单独记。
         原来这里没记，move 里写的是 UI.scale * (dist / g.dist) —— 而 UI.scale 每一帧都被改过，
         等于「当前倍率 × 相对于起始距离的比例」反复相乘，是**指数累积**：
         手指只张开 30%，画面可能放大 70%，稍微一缩又缩过头。改成以 scale0 为基准的线性关系。 */
      g = { dist: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)), wx, wy, rect, scale0: UI.scale };
    };

    stage.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType !== 'touch' && ev.button !== 0 && ev.button !== 1) return;
      /* ❗必须先判断「按的是不是画布空白」，再决定要不要接管指针。
         一旦 stage.setPointerCapture()，后续 pointermove 全被 stage 收走：
           · 画布里的按钮（T 文字 / 缩放）收不到 click —— 真实鼠标点它们毫无反应；
           · 文字标签收不到 pointermove —— 拖不动。
         两根手指时 live.size 已经是 1，所以第二根手指不管按在哪都允许（捏合缩放要用）。 */
      if (live.size === 0 && !blank(ev.target)) return;
      live.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      try { stage.setPointerCapture(ev.pointerId); } catch (e) { /* 忽略 */ }

      if (live.size === 1) {
        UI.pend = null;
        UI.selDev = null;
        UI.selCable = null;
        UI.selNote = null;
        render();
        beginPan(ev);
      } else if (live.size === 2) {
        UI.pend = null;
        UI.selDev = null;
        UI.selCable = null;
        UI.selNote = null;
        render();
        beginPinch();
      }
    });

    stage.addEventListener('pointermove', (ev) => {
      if (!live.has(ev.pointerId)) return;
      live.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (mode === 'pan' && live.size === 1 && g) {
        UI.panX = g.panX + (ev.clientX - g.x);
        UI.panY = g.panY + (ev.clientY - g.y);
        applyTransform();
      } else if (mode === 'pinch' && live.size >= 2 && g) {
        const [p1, p2] = [...live.values()];
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const mx = (p1.x + p2.x) / 2 - g.rect.left;
        const my = (p1.y + p2.y) / 2 - g.rect.top;
        const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, g.scale0 * (dist / g.dist)));
        UI.scale = next;
        // 锚在世界坐标 (wx,wy) 上，同时跟随中点移动（等于双指平移 + 缩放）
        UI.panX = mx - g.wx * next;
        UI.panY = my - g.wy * next;
        applyTransform();
      }
    });

    const lift = (ev) => {
      live.delete(ev.pointerId);
      try { stage.releasePointerCapture(ev.pointerId); } catch (e) { /* 忽略 */ }
      if (live.size === 0) {
        mode = null;
        g = null;
        persist();
      } else if (live.size === 1) {
        // 从双指变单指：接着平移，不要跳
        const [only] = [...live.values()];
        mode = 'pan';
        g = { x: only.x, y: only.y, panX: UI.panX, panY: UI.panY, rect: stage.getBoundingClientRect() };
      }
    };
    stage.addEventListener('pointerup', lift);
    stage.addEventListener('pointercancel', lift);

    stage.addEventListener('wheel', (ev) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      const rect = stage.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      zoomAt(mx, my, UI.scale * (ev.deltaY < 0 ? 1.12 : 0.89));
    }, { passive: false });
    document.addEventListener('keydown', (ev) => {
      // 正在命令行里打字时不要抢 Delete / Backspace（否则按退格会把选中的设备或连线删掉）
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (ev.key === 'Escape') {
        UI.pend = null;
        UI.replug = null;
        UI.selCable = null;
        UI.selNote = null;
        render();
      }
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        if (UI.selNote) {
          const n = E.Net.getLabel(UI.selNote);
          if (n) {
            ev.preventDefault();
            removeNote(n);
            return;
          }
        }
        if (UI.selCable) {
          ev.preventDefault();
          removeCable(UI.selCable);
          return;
        }
        if (UI.selDev) {
          const d = E.Net.getDevice(UI.selDev);
          if (d) removeDevice(d);
        }
      }
    });
  }
