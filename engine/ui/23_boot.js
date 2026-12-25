/* 界面 · 启动 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 启动 ------------------------------ */
  function boot() {
    renderPalette();
    setupStage();
    setupInput();
    setupTheme();

    const acts = {
      lab: showLabs,
      help: showHelp,
      about: showAbout,
      save: exportConfig,
      import: () => $('fileImport').click(),
      clear: () => {
        (window.NEX_ASK || ((m, b, cb) => { if (confirm(m)) cb(); }))('确定清空当前拓扑吗？此操作不可撤销。', '清空', () => {
          clearAll();
          toast('拓扑已清空');
        });
      }
    };
    $('btnLab').onclick = acts.lab;
    $('btnHelp').onclick = acts.help;
    if ($('btnAbout')) $('btnAbout').onclick = acts.about;
    $('btnSave').onclick = acts.save;
    $('btnImport').onclick = acts.import;
    $('fileImport').onchange = (ev) => {
      const f = ev.target.files && ev.target.files[0];
      // 清空 value，这样连续导入同一个文件也能触发 change
      ev.target.value = '';
      importConfigFile(f);
    };
    /* 左侧「命令行」入口（2026-12-24 修复）：原来没有已打开的会话时只提示「先双击一台设备」，
       而双击又坏了，于是命令行完全进不去。现在没有会话就直接给一台设备开命令行：
       优先当前选中的设备，其次第一台交换机 / 路由器 / 防火墙，再其次第一台设备。 */
    $('btnTerm').onclick = () => {
      if (!UI.tabs.length) {
        const ds = E.Net.devices;
        const dev = (UI.selDev && E.Net.getDevice(UI.selDev)) || ds.find((x) => x.type === 'switch' || x.type === 'router' || x.type === 'firewall') || ds[0];
        if (!dev) {
          toast('拓扑里还没有设备：先从左侧设备库拖一台进来');
          return;
        }
        openConsole(dev);
        return;
      }
      setTermOpen(!termIsOpen());
    };
    $('btnClear').onclick = acts.clear;
    const noteBtn = $('btnNote');
    if (noteBtn) {
      noteBtn.onclick = () => {
        addNote();
        toast('输入注释文字，点空白处完成；长按/右键可删除', 'good');
      };
    }

    // 窄屏下顶栏放不下 7 个按钮，收进「更多」菜单
    const more = $('btnMore');
    const moreMenu = $('moreMenu');
    const closeMore = () => {
      moreMenu.classList.remove('on');
      more.setAttribute('aria-expanded', 'false');
    };
    if (more && moreMenu) {
      more.onclick = (ev) => {
        ev.stopPropagation();
        const on = !moreMenu.classList.contains('on');
        moreMenu.classList.toggle('on', on);
        more.setAttribute('aria-expanded', on ? 'true' : 'false');
      };
      moreMenu.querySelectorAll('button[data-act]').forEach((b) => {
        b.onclick = () => {
          closeMore();
          const fn = acts[b.dataset.act];
          if (fn) fn();
        };
      });
      document.addEventListener('pointerdown', (ev) => {
        if (!moreMenu.classList.contains('on')) return;
        if (moreMenu.contains(ev.target) || more.contains(ev.target)) return;
        closeMore();
      });
    }

    // 画布右下角的缩放按钮（触摸端没有滚轮，也能精细放大到某个端口）
    const zb = { in: $('btnZoomIn'), out: $('btnZoomOut'), fit: $('btnZoomFit') };
    if (zb.in) zb.in.onclick = () => zoomBy(1.25);
    if (zb.out) zb.out.onclick = () => zoomBy(0.8);
    if (zb.fit) zb.fit.onclick = () => { fitView(); persist(); };

    $('mask').onclick = (ev) => {
      if (ev.target.id === 'mask') closeModal();
    };
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (moreMenu && moreMenu.classList.contains('on')) return closeMore();
        closeModal();
      }
      // Ctrl+` 展开 / 收起命令行面板
      if (ev.ctrlKey && ev.key === '`') {
        ev.preventDefault();
        if (UI.tabs.length) setTermOpen(!termIsOpen());
      }
    });

    // 旋屏 / 窗口尺寸变化：媒体查询可能换了卡片尺寸，尺寸缓存要丢掉重算，
    // 否则连线端点会和新卡片错位。宽度变化较大时顺手重新适应画布。
    let lastW = window.innerWidth;
    const onResize = () => {
      invalidateMetrics();
      render();
      if (Math.abs(window.innerWidth - lastW) > 60) {
        lastW = window.innerWidth;
        fitView();
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 220));

    const restored = restore();
    applyTransform();
    E.recomputeOspf();
    E.recomputeRip();
    E.recomputeStp();
    render();
    renderConsole();

    if (restored && E.Net.devices.length) {
      // 换了屏幕尺寸后，上次的 pan 可能把整张拓扑甩到视口外 —— 先确认还看得见
      ensureVisible();
      // 恢复上次的拓扑：自动打开第一台网络设备的命令行，学生可直接开始输入
      const first = E.Net.devices.find((d) => d.type !== 'pc') || E.Net.devices[0];
      openConsole(first);
      toast('已恢复上次的拓扑');
    } else {
      // 首次打开：直接加载第一个实验，让学生立刻有东西可玩
      loadLab('vlan-basic');
      const firstLab = LABS.find((l) => l.id === 'vlan-basic');
      toast(`已加载「${firstLab ? firstLab.name : '第一个实验'}」，点击「开始配置」即可`);
    }
    syncTermBtn();
  }

  // 对外可编程接口：便于自动化测试与二次集成（NE.UI.openConsole(dev) 等）
  UI.openConsole = openConsole;
  UI.closeConsole = closeConsole;
  UI.runCommand = runCommand;
  UI.loadLab = loadLab;
  UI.render = render;
  UI.setView = setView;
  UI.toggleOpen = toggleOpen;
  UI.removeCable = removeCable; // R19：fault_ui.js 右键菜单「删除连线」用
  UI.removeDevice = removeDevice; // 删除设备（带确认），给 topo_edit.js 的右键菜单 / 工具条用
  UI.selectDevice = selectDevice;
  UI.portClick = onPortClick;
  UI.screenToWorld = screenToWorld;
  UI.persist = persist;
  UI.activeDev = activeDev;
  UI.openModal = openModal;
  UI.closeModal = closeModal;
  UI.LOGO_TAG = LOGO_TAG;
  UI.restore = restore;
  UI.LS_KEY = LS_KEY;
  UI.clearAll = clearAll;
  UI.toast = toast;
  UI.setTermOpen = setTermOpen;
  UI.termIsOpen = termIsOpen;
  UI.importConfigText = importConfigText;
  UI.cardW = cardW;
  UI.portCenter = portCenter;
  UI.cardHeight = cardHeight;
  UI.fitView = fitView;
  UI.ensureVisible = ensureVisible;
  UI.bringIntoView = bringIntoView;
  UI.showAbout = showAbout;
  UI.version = APP_VERSION;
  UI.zoomBy = zoomBy;
  UI.zoomAt = zoomAt;
  UI.narrow = narrow;
  UI.metrics = metrics;
  /** 视口尺寸变了（旋屏、切设备模拟）后重算几何并重绘 —— 卡片尺寸来自 CSS 变量，要重新读 */
  UI.refreshLayout = () => {
    invalidateMetrics();
    render();
  };
  UI.info = APP_INFO;

  global.NE = global.NE || {};
  global.NE.UI = UI;
  global.NE.LABS = LABS;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
