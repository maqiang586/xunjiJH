/* 界面 · 终端 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 终端 ------------------------------ */
  /**
   * 展开 / 收起下方命令行面板。
   * 收起时不清掉标签页，所以再点一次「命令行」能回到原来的会话。
   */
  /* ---------------- 面板开合时的视角处理 ----------------
     面板一展开，画布矮掉三分之一，底部那排设备会跑到面板后面去。

     原来是「过半设备被裁就 fitView()」，有两个问题：
       ① fitView 会改**缩放级别**，用户正在放大看某台设备时被打断，而且缩得挺明显；
       ② 面板收起来后画布变高、不再有裁切，refit 自然也不会触发 ——
          于是缩放就永远停在缩小后的那一档，回不来了（这就是「收起来不会变回来」）。
     现在的做法：**只平移、绝不动缩放**；开面板前记下视角，收起时还原
     （若期间用户自己拖过 / 缩放过，就尊重用户的，不再还原）。 */
  let termView = null; // { panX, panY, scale, applied:{panX,panY,scale,epoch} }
  /* 视角代次：fitView 每调一次 +1。收起面板时要还原视角，但如果这期间又发生了
     一次 fitView（典型：在面板开着的时候加载了新实验），那"展开前的视角"早就失效了，
     再去还原只会把刚摆好的新拓扑顶歪 —— 用代次把这种情况挡掉。 */
  let viewEpoch = 0;
  const MAX_LOG_LINES = 5000;
  const MAX_RENDER_LOG_LINES = 500;

  function trimLogs(dev) {
    if (dev.logs.length > MAX_LOG_LINES) dev.logs.splice(0, dev.logs.length - MAX_LOG_LINES);
  }

  function logSignature(line) {
    return (line.c || '') + '\u0000' + String(line.t == null ? '' : line.t);
  }

  function revealClipped() {
    const devs = E.Net.devices;
    if (!devs.length) return;
    const rect = $('stage').getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    if (!Number.isFinite(UI.scale) || !Number.isFinite(UI.panX) || !Number.isFinite(UI.panY)) return;
    const s = UI.scale;
    let clipped = 0;
    for (const d of devs) {
      const left = d.x * s + UI.panX;
      const top = d.y * s + UI.panY;
      if (left + cardW(d) * s < -6 || left > rect.width + 6 || top + cardHeight(d) * s > rect.height + 6 || top < -6) {
        clipped++;
      }
    }
    /* 阈值取「过半」：用户放大看某一台设备时，其余几台本来就在屏外，
       那种情况不该被强行拉回全景；而展开面板把底部一整排挤出去时，过半数都会超标。 */
    if (clipped < Math.ceil(devs.length / 2)) return;

    /* 这里是关键取舍：**只平移，不改缩放**。
       fitView() 会重新算 scale，用户正在放大看某台设备时会被硬拽回全景；
       而且面板收起后画布变高、不再有裁切，旧代码于是永远不会调回来（「收起来不还原」）。
       现在：拓扑整体装得下这块画布，就只是把它往上挪；装不下（拓扑本身比画布高）就不动，
       由用户自己决定缩不缩 —— 绝不替用户改缩放级别。 */
    const sNow = UI.scale;
    const top = Math.min(...devs.map((d) => d.y * sNow + UI.panY));
    const bottom = Math.max(...devs.map((d) => (d.y + cardHeight(d)) * sNow + UI.panY));

    /* 装不下（拓扑本身比剩下的画布还高）：这时候只平移是救不回来的，只能重排 ——
       但阈值仍是「过半被裁」，避免用户放大看某一台时被硬拽回全景。
       重排后记下视角，收起面板时还原。 */
    if (bottom - top > rect.height - 20) {
      if (clipped >= Math.ceil(devs.length / 2)) {
        fitView();
        if (termView) termView.applied = { panX: UI.panX, panY: UI.panY, scale: UI.scale, epoch: viewEpoch };
      }
      return;
    }
    let dy = 0;
    if (bottom > rect.height - 10) dy = rect.height - 10 - bottom;
    if (top + dy < 10) dy = 10 - top;
    if (Math.abs(dy) < 1) return;
    UI.panY += dy;
    applyTransform();
    if (termView) termView.applied = { panX: UI.panX, panY: UI.panY, scale: UI.scale, epoch: viewEpoch };
  }

  /** 面板收起后把视角还给用户（前提：这期间他没自己动过）。 */
  function restoreTermView() {
    const v = termView;
    termView = null;
    if (!v || !v.applied) return;
    if (!Number.isFinite(UI.panX) || !Number.isFinite(UI.panY) || !Number.isFinite(UI.scale)) return;
    const same =
      v.applied.epoch === viewEpoch && // 期间没发生新的 fitView（比如加载了别的实验）
      Math.abs(UI.panX - v.applied.panX) < 0.6 &&
      Math.abs(UI.panY - v.applied.panY) < 0.6 &&
      Math.abs(UI.scale - v.applied.scale) < 1e-6;
    if (!same) return; // 用户自己调过视角、或换了拓扑，别抢
    UI.panX = v.panX;
    UI.panY = v.panY;
    UI.scale = v.scale;
    applyTransform();
  }

  /** 面板高度变了（开 / 收 / 最大化）：打开时记快照并让位，收起时还原。 */
  function syncTermView() {
    if (termIsOpen()) {
      if (!termView) termView = { panX: UI.panX, panY: UI.panY, scale: UI.scale, applied: null };
      setTimeout(revealClipped, 240);
    } else {
      setTimeout(restoreTermView, 260);
    }
  }

  function setTermOpen(on) {
    $('term').classList.toggle('open', !!on);
    if (!on) $('term').classList.remove('max');
    syncTermBtn();
    // 面板高度变化有 .18s 过渡，等它落定再判断拓扑有没有被挤出去
    syncTermView();
    if (on) setTimeout(() => $('cmd').focus(), 60);
  }

  function termIsOpen() {
    return $('term').classList.contains('open');
  }

  /** 让顶栏按钮的样式跟上当前展开状态 */
  function syncTermBtn() {
    const b = $('btnTerm');
    if (!b) return;
    const on = termIsOpen();
    b.classList.toggle('on', on);
    b.textContent = on ? '命令行 ⌄' : '命令行 ⌃';
    b.title = on ? '收起下方命令行面板（Ctrl+`）' : '展开下方命令行面板（Ctrl+`）';
  }

  function openConsole(dev) {
    if (!UI.tabs.includes(dev.id)) UI.tabs.push(dev.id);
    UI.activeTab = dev.id;
    $('term').classList.add('open');
    $('term').classList.remove('max');
    syncTermBtn();
    renderConsole();
    setTimeout(() => $('cmd').focus(), 60);
  }

  function closeConsole(id) {
    UI.tabs = UI.tabs.filter((t) => t !== id);
    if (UI.activeTab === id) UI.activeTab = UI.tabs[UI.tabs.length - 1] || null;
    if (!UI.tabs.length) {
      $('term').classList.remove('open');
      $('term').classList.remove('max');
      syncTermView();
    }
    syncTermBtn();
    renderConsole();
  }

  function activeDev() {
    return UI.activeTab ? E.Net.getDevice(UI.activeTab) : null;
  }

  function renderConsole() {
    const tabsEl = $('tabs');
    if (!UI.tabs.length) {
      tabsEl.innerHTML = '';
      $('screen').innerHTML = '';
      $('screen').__logDeviceId = null;
      $('screen').__logRenderedCount = 0;
      return;
    }
    tabsEl.innerHTML =
      UI.tabs
        .map((id) => {
          const d = E.Net.getDevice(id);
          if (!d) return '';
          return `<div class="tab ${id === UI.activeTab ? 'on' : ''}" data-id="${id}">
            <span style="width:7px;height:7px;border-radius:50%;background:${id === UI.activeTab ? '#3fb950' : '#484f58'}"></span>
            ${esc(d.hostname)}
            <span class="cl" data-close="${id}">×</span>
          </div>`;
        })
        .join('') +
      `<div class="sp">
         <button class="btn" id="btnDevImport" title="把配置导入到这台设备">导入配置</button>
         <button class="btn" id="btnClearLog" title="清屏">清屏</button>
         <button class="btn" id="btnMax" title="最大化 / 还原">⤢</button>
         <button class="btn" id="btnFold" title="收起命令行面板（Ctrl+\`）">⌄ 收起</button>
       </div>`;

    tabsEl.querySelectorAll('.tab').forEach((t) => {
      t.onclick = (ev) => {
        if (ev.target.dataset.close) return;
        UI.activeTab = t.dataset.id;
        renderConsole();
        $('cmd').focus();
      };
    });
    tabsEl.querySelectorAll('[data-close]').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        closeConsole(el.dataset.close);
      };
    });
    tabsEl.querySelector('#btnDevImport').onclick = () => { if (window.NEX_DEVIMP) window.NEX_DEVIMP.open(activeDev()); };
    tabsEl.querySelector('#btnClearLog').onclick = () => {
      const d = activeDev();
      if (d) {
        d.logs = [];
        renderConsole();
      }
    };
    tabsEl.querySelector('#btnMax').onclick = () => {
      $('term').classList.toggle('max');
      setTimeout(revealClipped, 240);
    };
    tabsEl.querySelector('#btnFold').onclick = () => setTermOpen(false);

    const d = activeDev();
    if (!d) return;
    const screen = $('screen');
    if (!d.logs.length) {
      d.logs.push({ t: `--- 已进入 ${d.hostname} 的命令行（${d.model}）---`, c: 'dim' });
      if (d.type === 'server') {
        if (d.os === 'linux') {
          d.logs.push({ t: '提示：这是 Linux 服务器（CentOS 风格）。先用 ls / cd / cat 摸清文件在哪，vi 改配置，systemctl 启服务。', c: 'dim' });
          d.logs.push({ t: '      systemctl start named / httpd；vi /var/named/lab.cn.zone 改完要 systemctl restart named 才生效；ps / netstat 看服务与端口。', c: 'dim' });
        } else {
          d.logs.push({ t: '提示：这是 Windows Server。net start w3svc / dns / msftpsvc 启服务，dnscmd /recordadd lab.cn www A 192.168.1.100 加记录。', c: 'dim' });
          d.logs.push({ t: '      ipconfig 看网络配置，nslookup 域名 验证解析。想切到 Linux 用 os linux。', c: 'dim' });
        }
      } else if (d.type === 'firewall') {
        d.logs.push({ t: '提示：接口默认不属于任何安全区域 —— 先 firewall zone trust 再 add interface，否则报文会被丢弃。', c: 'dim' });
        d.logs.push({ t: '      区域间缺省策略是 deny，要在 security-policy 里写 permit 规则才放行。输入 ? 查看命令。', c: 'dim' });
      } else if (d.type === 'pc') {
        d.logs.push({ t: '提示：ip 配地址、dns 配 DNS 服务器、ping 目标、http get 网址；输入 ? 查看全部命令。', c: 'dim' });
      } else {
        d.logs.push({ t: '提示：输入 ? 查看可用命令；双击其他设备可切换会话。', c: 'dim' });
      }
    }
    trimLogs(d);
    const start = Math.max(0, d.logs.length - MAX_RENDER_LOG_LINES);
    const sameSession = screen.__logDeviceId === d.id && screen.__logRenderedCount <= d.logs.length &&
      screen.__logRenderedCount >= start && screen.children.length === screen.__logRenderedCount - screen.__logStart;
    if (!sameSession) {
      screen.innerHTML = d.logs.slice(start).map((l) => `<div class="ln ${esc(l.c || '')}">${esc(l.t)}</div>`).join('');
    } else {
      const oldCount = screen.__logRenderedCount;
      if (oldCount > 0 && screen.__logLastSignature !== logSignature(d.logs[oldCount - 1])) {
        const last = screen.children[oldCount - 1 - screen.__logStart];
        if (last) { const l = d.logs[oldCount - 1]; last.className = 'ln ' + (l.c || ''); last.textContent = String(l.t == null ? '' : l.t); }
      }
      for (let i = oldCount; i < d.logs.length; i++) {
        const l = d.logs[i], row = document.createElement('div');
        row.className = 'ln ' + (l.c || ''); row.textContent = String(l.t == null ? '' : l.t); screen.appendChild(row);
      }
      while (screen.children.length > MAX_RENDER_LOG_LINES) screen.removeChild(screen.firstChild);
    }
    screen.__logDeviceId = d.id;
    screen.__logRenderedCount = d.logs.length;
    screen.__logStart = Math.max(0, d.logs.length - screen.children.length);
    screen.__logLastSignature = d.logs.length ? logSignature(d.logs[d.logs.length - 1]) : '';
    screen.scrollTop = screen.scrollHeight;
    // 等待 y/n 或文件名输入时，真实 VRP 不显示提示符
    $('prompt').textContent = d.cli.pending ? '' : E.promptOf(d);
    refreshCands();
  }

  function classify(line) {
    const s = line.trim();
    if (/^\^$/.test(s)) return 'err'; // 真实 VRP 的错误插入符行
    if (/^\/\/ /.test(s)) return 'hl'; // 模拟器附加的中文提示，区别于设备真实回显
    if (/^Error[:：]|^Error |失败原因|请求失败|无法到达|已被占用/.test(s)) return 'err';
    if (/^(Warning|警告)|失败/.test(s)) return 'warn';
    if (/成功|reply|Reply|ping statistics|Save the configuration successfully/.test(s)) return 'ok';
    if (/^#|^return$|^\(no /.test(s)) return 'dim';
    return '';
  }

  function runCommand(line) {
    const d = activeDev();
    if (!d) return;
    const waiting = !!d.cli.pending;
    // 非等待状态下空回车没有意义，直接忽略
    if (!waiting && !line.trim()) return;

    if (waiting) {
      // 真实控制台里 y / 文件名是紧跟在问题后面的，所以追加到上一行末尾
      const last = d.logs[d.logs.length - 1];
      if (last) last.t += line;
    } else {
      d.logs.push({ t: `${E.promptOf(d)} ${line}`, c: 'cmd' });
    }

    let res;
    try {
      res = E.execute(d, line);
    } catch (e) {
      d.logs.push({ t: '内部错误：' + e.message, c: 'err' });
      renderConsole();
      return;
    }
    for (const l of res.lines || []) d.logs.push({ t: l, c: classify(l) });
    // telnet 登录成功：把终端切到对端设备（对端日志里补一行，免得看着像"换了个空屏"）
    if (res.remoteDevice) {
      const target = E.Net.devices.find((x) => x.id === res.remoteDevice);
      if (target) {
        target.logs.push({ t: `（来自 ${d.hostname} 的 Telnet 登录）`, c: 'hint' });
        trimLogs(target);
        persist();
        toast(`已登录 ${target.hostname}`, 'good');
        openConsole(target);
        return;
      }
    }
    if (res.traffic) showTraffic(d, res.traffic);
    trimLogs(d);
    const readOnlyView = /^(?:display|show)\b/i.test(String(line).trim()) && !res.traffic && !res.remoteDevice;
    if (!readOnlyView) {
      E.recomputeOspf();
      E.recomputeRip();
      E.recomputeStp();
    }
    persist();
    renderConsole();
    if (!readOnlyView) render();
  }

  /** 高亮本次通信路径 */
  function showTraffic(dev, traffic) {
    const path = (traffic.path || []).filter(Boolean);
    if (!path.length) return;
    const names = path.map((id) => (E.Net.getDevice(id) || {}).hostname || '?').join(' → ');
    dev.logs.push({ t: '', c: '' });
    dev.logs.push({ t: `  通信路径：${names}`, c: 'hl' });
    dev.logs.push({ t: '', c: '' });
  }
