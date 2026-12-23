/* 界面 · 画布右下角 HUD（统计 + 主题） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ---------------------- 画布右下角 HUD（统计 + 主题） ---------------------- */
  /* 设备数 / 连线数 / 缩放比例。DOM 写入前先比一次缓存：平移时 applyTransform 每帧都调，
     不比对的话等于每次 pointermove 都写三次 textContent。 */
  let hudKey = '';
  function updateHud() {
    const dev = $('hudDev'), wire = $('hudWire'), zoom = $('hudZoom');
    if (!dev || !wire || !zoom) return;
    const nDev = E.Net.devices.length;
    const nWire = E.Net.cables.length;
    const pct = Math.round((UI.scale || 1) * 100);
    const key = nDev + '|' + nWire + '|' + pct;
    if (key === hudKey) return;
    hudKey = key;
    dev.textContent = nDev;
    wire.textContent = nWire;
    zoom.textContent = pct + '%';
  }

  /* 主题：只有 dark / light 两档，记在 localStorage，首屏由 index.html 里的内联脚本先定，避免闪一下 */
  const THEME_KEY = 'ne-hwsim-theme';
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }
  function applyTheme(t) {
    if (t === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    const b = $('themeBtn');
    if (b) b.title = t === 'light' ? '切换到深色主题' : '切换到浅色主题';
  }
  function setupTheme() {
    applyTheme(currentTheme());
    const b = $('themeBtn');
    if (!b) return;
    /* ❗HUD 在 .stage 里：不拦 pointerdown 的话，按下这一刻画布就会开始平移（并抢走指针），
       结果就是「点主题按钮变成拖画布」。拦在容器上，以后往里加按钮也不用逐个记得。 */
    const hud = $('hud');
    if (hud) hud.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    b.onclick = () => {
      const next = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* 隐私模式下存不了，忽略 */ }
      toast(next === 'light' ? '已切换到浅色主题' : '已切换到深色主题');
    };
  }
