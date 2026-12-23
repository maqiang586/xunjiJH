/* 界面 · 设备库 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 设备库 ------------------------------ */
  function renderPalette() {
    const items = [
      { key: 'S5700', ic: 'ic-sw3', name: '三层交换机', sub: 'S5700-28C-EI' },
      { key: 'S3700', ic: 'ic-sw2', name: '二层交换机', sub: 'S3700-28TP-EI' },
      { key: 'AR6121', ic: 'ic-router', name: '路由器', sub: 'AR6121E' },
      { key: 'USG6000V', ic: 'ic-fw', name: '防火墙', sub: 'USG6000V' },
      { key: 'Server', ic: 'ic-server', name: '服务器', sub: 'Windows / Linux' },
      { key: 'PC', ic: 'ic-pc', name: 'PC 终端', sub: 'Windows 主机' }
    ].concat(window.NEX_PALETTE || []);
    $('palette').innerHTML = items
      .map(
        (it) => `<button class="pal" data-k="${it.key}">
          <span class="ic"><svg viewBox="0 0 16 16"><use href="#${it.ic}" /></svg></span>
          <span class="tx"><b>${it.name}</b><span>${it.sub}</span></span>
        </button>`
      )
      .join('');
    $('palette').querySelectorAll('.pal').forEach((b) => {
      b.onclick = () => {
        // 服务器有两种系统，命令和配置文件完全不同 —— 加之前先让用户选一次，
        // 而不是默认塞一台 Windows 让人到终端里慢慢找 os linux。
        if (b.dataset.k === 'Server') return pickServerOs(b);
        addFromPalette(b.dataset.k);
      };
    });
  }

  /** 把新设备放到「当前可见画布」的中心（设备库点击与服务器选择菜单共用） */
  function addFromPalette(key, opts) {
    const m = metrics();
    const rect = $('stage').getBoundingClientRect();
    const w = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const half = key === 'PC' ? m.pcW : m.cardW;
    // 加一点随机偏移，连续加多台不会完全重叠
    const n = E.Net.devices.length;
    const dx = (n % 3) * 34 - 34;
    const dy = (n % 4) * 30 - 30;
    const d = E.Net.addDevice(key, Math.round(w.x - half / 2 + dx), Math.round(w.y - 60 + dy), opts);
    autoName(d);
    render();
    bringIntoView(d); // 万一落点被算到视口外（画布尺寸异常），把它拉回来
    const osTxt = d.type === 'server' ? (d.os === 'linux' ? '（Linux）' : '（Windows）') : '';
    toast(`已添加 ${d.hostname}${osTxt}，拖动卡片摆放位置`, 'good');
    return d;
  }

  /* ---- 加服务器时的系统选择 ---- */
  let osMenuEl = null;

  function closeServerOsMenu() {
    if (osMenuEl && osMenuEl.parentNode) osMenuEl.parentNode.removeChild(osMenuEl);
    osMenuEl = null;
    document.removeEventListener('pointerdown', onOsMenuOutside, true);
    document.removeEventListener('keydown', onOsMenuKey, true);
  }
  function onOsMenuOutside(ev) {
    if (!osMenuEl) return;
    if (osMenuEl.contains(ev.target)) return;
    // 点的就是「服务器」那个按钮时不要在这里关 —— 交给它的 click 处理，第二次点击等于收起。
    // （pointerdown 比 click 早，在这里关掉就永远收不起来了）
    if (ev.target.closest && ev.target.closest('.pal[data-k="Server"]')) return;
    closeServerOsMenu();
  }
  function onOsMenuKey(ev) {
    if (ev.key === 'Escape') closeServerOsMenu();
  }

  function pickServerOs(anchor) {
    if (osMenuEl) { closeServerOsMenu(); return; } // 再点一次同一个按钮 = 收起
    const menu = document.createElement('div');
    menu.className = 'os-menu';
    menu.innerHTML =
      '<div class="h">这台服务器装什么系统？</div>' +
      '<button data-os="windows"><b>Windows Server</b><span>ipconfig · net start · dnscmd</span></button>' +
      '<button data-os="linux"><b>Linux（CentOS 7）</b><span>文件系统 · vi · systemctl</span></button>';
    document.body.appendChild(menu);
    osMenuEl = menu;

    // 贴着按钮摆：默认在右侧；右边放不下（窄屏设备条在底部）就翻到上方居中
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let left;
    let top;
    if (window.innerWidth >= 760 && r.right + mw + 14 <= window.innerWidth) {
      left = r.right + 10;
      top = r.top + r.height / 2 - mh / 2;
    } else {
      left = r.left + r.width / 2 - mw / 2;
      top = r.top - mh - 8;
      if (top < 8) top = Math.min(r.bottom + 8, window.innerHeight - mh - 8);
    }
    left = Math.max(8, Math.min(left, window.innerWidth - mw - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - mh - 8));
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';

    menu.querySelectorAll('button').forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const os = btn.dataset.os;
        closeServerOsMenu();
        addFromPalette('Server', { os });
      };
    });
    // 点别处 / 按 Esc 收起；这两个监听器在 closeServerOsMenu 里摘掉，不会越积越多
    document.addEventListener('pointerdown', onOsMenuOutside, true);
    document.addEventListener('keydown', onOsMenuKey, true);
  }

  let nameSeq = {};
  function autoName(dev) {
    const base =
      dev.type === 'pc' ? 'PC' :
      dev.type === 'server' ? 'SRV' :
      dev.type === 'firewall' ? 'FW' :
      dev.type === 'router' ? 'R' : 'SW';
    nameSeq[base] = (nameSeq[base] || 0) + 1;
    dev.hostname = base + nameSeq[base];
  }
