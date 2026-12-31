/* 界面 · 画布渲染 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 画布渲染 ------------------------------ */
  function render() {
    const cards = $('cards');
    cards.innerHTML = '';

    /* 存档或导入的 txt 里坐标可能缺失 / 不是数字（老文件、手改过的导出文件）。
       不修的话 `left:NaNpx` 会被浏览器整条忽略 —— 表现就是「设备加了但画布上找不到」，
       而且它上面的连线也会跟着算不出坐标、一起消失。这里按序号给个不重叠的兜底位置。 */
    E.Net.devices.forEach((d, i) => {
      if (!Number.isFinite(d.x)) d.x = 40 + (i % 4) * 60;
      if (!Number.isFinite(d.y)) d.y = 40 + Math.floor(i / 4) * 60;
    });

    for (const d of E.Net.devices) {
      const el = document.createElement('div');
      const icon = isIconCard(d);
      el.className = 'card' + (UI.selDev === d.id ? ' sel' : '') + (icon ? ' icon' : isCompactCard(d) ? ' compact' : '') + (UI.view === 'icon' && !icon ? ' opened' : '') + (icon && UI.pend ? ' pend-target' : '');
      el.style.left = d.x + 'px';
      el.style.top = d.y + 'px';
      el.style.width = cardW(d) + 'px';
      el.dataset.id = d.id;
      // 类型色条用（纯视觉）：卡片顶部那道 2px 渐变的配色靠这两个属性区分
      el.dataset.type = d.type;
      el.dataset.vendor = d.vendor === 'Cisco' ? 'cisco' : d.vendor === 'H3C' ? 'h3c' : 'huawei';
      if (d.key === 'S3700') el.dataset.l2 = '1';

      const tagTxt =
        d.type === 'pc' ? 'PC' :
        d.type === 'server' ? (d.os === 'linux' ? 'Linux' : 'Windows') :
        d.type === 'firewall' ? 'Firewall' :
        d.type === 'router' ? 'Router' :
        d.key === 'S3700' ? 'L2 Switch' : 'L3 Switch';
      if (icon) {
        const icId = d.type === 'pc' ? 'ic-pc' : d.type === 'server' ? 'ic-server' : d.type === 'firewall' ? 'ic-fw' : d.type === 'router' ? 'ic-router' : d.key === 'S3700' ? 'ic-sw2' : 'ic-sw3';
        const used = d.ports.filter((p) => !p.virtual && p.cableId).length, all = d.ports.filter((p) => !p.virtual).length;
        el.style.height = ICON_H + 'px';
        el.innerHTML = `
        <div class="head ihead" title="${esc(d.hostname)} · ${esc(d.model)}\n单击：展开真机面板（看端口 / 接线）  双击：命令行">
          <svg class="ico" viewBox="0 0 16 16"><use href="#${icId}" /></svg>
          <div class="nm">${esc(d.hostname)}</div>
          <div class="md">${esc(d.model)} · ${used}/${all}</div>
          <span class="x" title="删除设备">×</span>
        </div>`;
      } else el.innerHTML = `
        <div class="head">
          <div style="min-width:0">
            <div class="nm">${esc(d.hostname)}</div>
            <div class="md">${esc(d.model)}</div>
          </div>
          <span class="tag">${tagTxt}</span>
          <span class="x" title="删除设备">×</span>
        </div>
        <div class="ports" style="grid-template-columns:repeat(${colsOf(d)},1fr)"></div>`;

      /* 图标模式下第一下单击会把图标展开成真机面板，卡片变大，第二下往往落在面板的端口区而不是标题栏上。
         所以第一下之后的双击窗口内，整张新卡片都接第二下（捕获阶段先拦下，端口 / 标题栏不再各自处理）。 */
      const lt = UI.lastTapToggle;
      if (UI.view === 'icon' && lt && lt.id === d.id && Date.now() - lt.at < DOUBLE_TAP_MS) {
        const grab = (ev) => {
          el.removeEventListener('pointerdown', grab, true);
          if (Date.now() - lt.at >= DOUBLE_TAP_MS || (ev.button != null && ev.button !== 0)) return;
          if (ev.target && ev.target.classList && ev.target.classList.contains('x')) return;
          ev.stopPropagation();
          ev.preventDefault();
          devDoubleTap(d);
        };
        el.addEventListener('pointerdown', grab, true);
      }

      const portsEl = el.querySelector('.ports');
      if (portsEl) d.ports.forEach((p, i) => {
        if (p.virtual) return; // LoopBack 这类逻辑接口不画在面板上
        const pe = document.createElement('div');
        pe.className = 'port ' + portClass(d, p);
        if (p.cableId) pe.dataset.cable = p.cableId; // 悬停端口 → 高亮这条线并显示端口名
        pe.title = `${p.name}\n${portTitle(d, p)}`;
        const lab = document.createElement('span');
        lab.className = 'lab';
        lab.textContent = String(p.name || '').replace('GigabitEthernet', 'GE').replace('Ethernet', 'E');
        pe.appendChild(lab);
        // 端口不参与卡片拖动，事件也不往卡片冒泡（否则点端口会顺手把卡片拖走）
        pe.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        bindGestures(pe, {
          slop: 6,
          /* 从「已连线的端口」按下并拖动 = 把这一端改接到别处。
             为什么要有这条入口：两台设备并排、端口在同一水平线上时，连线正好贴着端口行，
             整条线都被端口方块盖住，`.wire-hit` 根本按不到 —— 只能从端口抓起。
             没拖动的单击仍然走 onTap（接线 / 选中），行为不变。 */
          onDown: (ev, ctx) => {
            if (!p.cableId || UI.pend) return;
            const c = E.Net.getCable(p.cableId);
            if (!c) return;
            ctx.cable = c;
            ctx.end = c.aPortId === p.id ? 'a' : 'b';
            ctx.lastX = ev.clientX;
            ctx.lastY = ev.clientY;
          },
          onMove: (ev, ctx) => {
            if (!ctx.cable || !ctx.moved) return;
            ctx.lastX = ev.clientX;
            ctx.lastY = ev.clientY;
            moveCableDrag(ctx);
          },
          onUp: (ev, ctx) => {
            if (!ctx.cable || !ctx.moved) return;
            ctx.lastX = ev.clientX;
            ctx.lastY = ev.clientY;
            endCableDrag(ctx);
          },
          onCancel: (ev, ctx) => {
            if (!ctx.cable) return;
            UI.replug = null;
            render();
          },
          tapKey: 'port:' + p.id, // 单击端口会重绘，双击断线要跨重绘接上（见 10_gestures 的 TAP_LAST）
          onTap: (ev) => {
            ev.stopPropagation();
            onPortClick(d, p);
          },
          // 双击已连线的端口 = 快速断开（比"选中连线再删"顺手）；触摸端同样支持双击
          onDoubleTap: (ev) => {
            ev.stopPropagation();
            UI.pend = null;
            if (p.cableId) removeCable(p.cableId);
            else toast(`${p.name}：${portTitle(d, p)}`);
          },
          // 长按端口：触摸端没有鼠标悬停，用长按把端口详情说出来
          onLongPress: () => toast(`${p.name} · ${portTitle(d, p)}`, '')
        });
        portsEl.appendChild(pe);
      });

      const head = el.querySelector('.head');
      // 卡片头：拖动移动设备；单击选中；双击开命令行；长按删除（触摸端没有右键）
      bindGestures(head, {
        onDown: (ev, ctx) => {
          // 点右上角 × 时不启动拖动，交给那个按钮自己处理
          if (ev.target && ev.target.classList && ev.target.classList.contains('x')) return;
          ev.stopPropagation();
          startDrag(ev, d, el, ctx);
        },
        onMove: (ev, ctx) => {
          if (!ctx.ox && !ctx.oy && !ctx.moved) return;
          moveDrag(d, el, ctx);
        },
        onUp: (ev, ctx) => endDrag(d, ctx),
        /* 单击会 render() 重建卡片，双击靠 tapKey 跨重绘接上第二下（2026-12-24 修复：之前双击永远打不开命令行）。 */
        tapKey: 'dev:' + d.id,
        onTap: (ev) => {
          if (UI.view === 'icon' && !(UI.linkMode && isIconCard(d) && global.NEX_SIDE)) {
            UI.lastTapToggle = { id: d.id, at: Date.now(), wasOpen: !!(UI.open && UI.open[d.id]) };
            return toggleOpen(d);
          }
          return UI.view === 'icon' ? global.NEX_SIDE.pickPort(d, ev, el) : selectDevice(d);
        },
        onDoubleTap: () => devDoubleTap(d),
        /* 右键 / 长按：弹「查看 / 编辑」菜单（topo_edit.js 的 NEX_EDIT，2026-12-24）；删除改走 × 或菜单里的「删除设备…」，都会先确认。
           没装 NEX_EDIT 时保持原来的行为（删除，带确认）。 */
        onLongPress: (ev) => (window.NEX_EDIT ? window.NEX_EDIT.menu(d, ev) : removeDevice(d)),
        onContextMenu: (ev) => (window.NEX_EDIT ? window.NEX_EDIT.menu(d, ev) : removeDevice(d))
      });
      // ❗× 在 .head 里面，必须自己拦下 pointerdown：
      // bindGestures(head) 会无条件 setPointerCapture(head)，pointerup 就被抢到头部，
      // 浏览器随后把 click 派给 head（pointerdown/pointerup 的公共祖先），× 的 onclick 永远收不到。
      // 右键删除走的是 contextmenu，不经过 capture，所以这个 bug 只在左键点 × 时暴露。
      const xBtn = el.querySelector('.x');
      xBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      xBtn.onclick = (ev) => {
        ev.stopPropagation();
        removeDevice(d);
      };
      // 点卡片空白处（端口网格的缝隙）也算选中这台设备
      el.addEventListener('pointerdown', (ev) => {
        if (ev.target.closest && ev.target.closest('.head,.port')) return;
        selectDevice(d);
      });

      cards.appendChild(el);
    }

    renderWires();
    renderNotes();
    if (global.NEX_ZONES) global.NEX_ZONES.render();
    $('empty').style.display = E.Net.devices.length ? 'none' : 'flex';
    updateHud();
  }

  /** 图标模式：单击设备 = 展开 / 收起真机面板（正在接线时只展开，不收起别的） */
  /** 双击设备：PC 开桌面，其它设备进命令行。图标模式下双击的第一下已经展开 / 收起了真机面板，先还原成双击前的样子。 */
  function devDoubleTap(d) {
    const t = UI.lastTapToggle;
    UI.lastTapToggle = null;
    if (UI.view === 'icon' && t && t.id === d.id && Date.now() - t.at < 1000) {
      if (t.wasOpen) UI.open[d.id] = true; else delete UI.open[d.id];
      render();
    }
    return d.type === 'pc' && window.NEX_PC ? window.NEX_PC.open(d) : openConsole(d);
  }
  function toggleOpen(dev) {
    if (UI.open[dev.id]) {
      delete UI.open[dev.id];
      if (UI.pend && UI.pend.devId === dev.id) UI.pend = null;
    } else UI.open[dev.id] = true;
    UI.selDev = dev.id;
    UI.selCable = null;
    UI.selNote = null;
    render();
  }
  /** 切换显示方式：icon 清爽图标 / panel 全部真机面板 */
  function setView(v) {
    UI.view = v === 'panel' ? 'panel' : 'icon';
    UI.open = {};
    try { localStorage.setItem('nex-view', UI.view); } catch (e) {}
    render();
  }

  function selectDevice(dev) {
    const changed = UI.selDev !== dev.id;
    UI.selDev = dev.id;
    UI.selCable = null;
    UI.selNote = null;
    if (changed) render();
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function portClass(dev, p) {
    const cls = [];
    if (p.cableId && !p.shutdown) cls.push('up');
    if (p.shutdown) cls.push('shut');
    if (p.mode === 'trunk') cls.push('trunk');
    if (UI.pend && UI.pend.devId === dev.id && UI.pend.portId === p.id) cls.push('pend');
    if (p.kind === 'SFP') cls.push('sfp'); // 光口画成圆形，和电口区分开
    if (p.kind === 'COMBO') cls.push('combo'); // 光电复用：圆角介于两者之间
    return cls.join(' ');
  }

  function portTitle(dev, p) {
    const rows = [];
    rows.push(p.shutdown ? '状态：已关闭（shutdown）' : p.cableId ? '状态：已连线 Up' : '状态：未连线 Down');
    if (p.cableId) { const pr = E.Net.peerOf(dev, p); if (pr && pr.device && pr.port) rows.push('对端：' + pr.device.hostname + ' ' + pr.port.name); }
    rows.push('介质：' + (p.kind === 'SFP' ? '光口（SFP）' : p.kind === 'COMBO' ? '光电复用（可接电口或光口）' : '电口（RJ45）'));
    rows.push('类型：' + (p.mode === 'routed' ? '路由口' : p.mode === 'trunk' ? 'Trunk' : p.mode === 'hybrid' ? 'Hybrid' : 'Access') + (p.role ? '（' + p.role + ' 口）' : ''));
    if (p.mode === 'access') rows.push('VLAN：' + p.vlan);
    if (p.mode === 'trunk') rows.push('放行 VLAN：' + (p.allowedVlans === 'all' ? 'all' : (p.allowedVlans || []).join(',')));
    if (p.ip) rows.push('IP：' + p.ip + '/' + p.mask);
    if (p.trunkId != null) rows.push('Eth-Trunk' + p.trunkId);
    return rows.join('  |  ');
  }

  function buildWireEndpointIndex(devices) {
    const devicesById = new Map();
    const portsByDevice = new Map();
    for (const d of devices) {
      if (!devicesById.has(d.id)) devicesById.set(d.id, d);
      const byId = new Map();
      d.ports.forEach((p, i) => { if (!byId.has(p.id)) byId.set(p.id, i); });
      portsByDevice.set(d, byId);
    }
    return { devicesById, portsByDevice };
  }

  /**
   * 画连线。每条线由三层组成：
   *   .wire      看得见的线（本身不可点，避免挡住设备卡片）
   *   .wire-hit  加粗的透明命中区 —— 唯一可点的部分
   *   .wire-x    悬停 / 选中时浮现的删除按钮
   * 父级 <svg class="wires"> 是 pointer-events:none，靠子元素自己把事件要回来，
   * 这样画布空白处仍然能拖动平移。
   */
  function renderWires() {
    const svg = $('wires');
    let html = '';
    const pairCount = {}, pairSeen = {};
    let topHtml = '';
    labBoxes = [];
    // 本轮渲染只建一次索引；保留 find()/findIndex() 对重复 ID 返回首个对象的语义。
    const { devicesById, portsByDevice } = buildWireEndpointIndex(E.Net.devices);
    for (const c of E.Net.cables) {
      const key = c.aDeviceId < c.bDeviceId ? c.aDeviceId + '|' + c.bDeviceId : c.bDeviceId + '|' + c.aDeviceId;
      pairCount[key] = (pairCount[key] || 0) + 1;
    }
    for (const c of E.Net.cables) {
      const a = devicesById.get(c.aDeviceId);
      const b = devicesById.get(c.bDeviceId);
      if (!a || !b) continue;
      const ia = portsByDevice.get(a).get(c.aPortId);
      const ib = portsByDevice.get(b).get(c.bPortId);
      if (ia == null || ib == null) continue;
      let pa = portCenter(a, ia);
      let pb = portCenter(b, ib);
      let stag = 0;
      // 图标模式：同一对设备间的多条线左右错开；线头落在图标边框上，不从图标中心穿出来（像 GNS3 / eNSP）
      if (isIconCard(a) || isIconCard(b)) {
        const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
        const grp = pairCount[key] || 1, k = (pairSeen[key] = (pairSeen[key] || 0) + 1) - 1;
        stag = k;
        const dx0 = pb.x - pa.x, dy0 = pb.y - pa.y, L0 = Math.hypot(dx0, dy0) || 1, ux = dx0 / L0, uy = dy0 / L0;
        const sh = (k - (grp - 1) / 2) * 9 * (a.id < b.id ? 1 : -1);
        const clip = (d, p, s) => {
          if (!isIconCard(d)) return p;
          const q = { x: p.x - uy * sh, y: p.y + ux * sh };
          const t = Math.min(Math.abs((ICON_W / 2) / (ux || 1e-6)), Math.abs((ICON_H / 2) / (uy || 1e-6)));
          return { x: q.x + ux * t * s, y: q.y + uy * t * s };
        };
        pa = clip(a, pa, 1);
        pb = clip(b, pb, -1);
      }
      /* 坐标不是有限数就别画了：`x1="NaN"` 会让浏览器丢掉整条线，
         表现成「线不见了」却不报任何错，很难查。 */
      if (![pa.x, pa.y, pb.x, pb.y].every(Number.isFinite)) continue;

      // 光纤 / 网线：任一端是光口（SFP）就是光纤（黄），否则网线（绿）；光电复用口跟着对端走
      const fiber = a.ports[ia].kind === 'SFP' || b.ports[ib].kind === 'SFP';
      const media = fiber ? ' fiber' : ' copper';
      // 真机面板那一端：线从端口插出、垂到面板下方再走（像机房里真实接线），这段“跳线”画在卡片上层
      const portA = pa, portB = pb;
      let exA = null, exB = null;
      if (!isIconCard(a)) { exA = plugOut(a, ia, pa); pa = exA.out; }
      if (!isIconCard(b)) { exB = plugOut(b, ib, pb); pb = exB.out; }
      if (exA) topHtml += stub(exA, fiber, !a.ports[ia].shutdown && !b.ports[ib].shutdown);
      if (exB) topHtml += stub(exB, fiber, !a.ports[ia].shutdown && !b.ports[ib].shutdown);

      // 正在拖拽改接的这一条：不画原线，改画一条跟随鼠标的示意线
      if (UI.replug && UI.replug.id === c.id) {
        const fixedIdx = UI.replug.end === 'a' ? ib : ia;
        const fixedDev = UI.replug.end === 'a' ? b : a;
        const fp = portCenter(fixedDev, fixedIdx);
        html += `<line class="wire-rubber" x1="${fp.x}" y1="${fp.y}"
          x2="${UI.replug.x}" y2="${UI.replug.y}" vector-effect="non-scaling-stroke"/>`;
        continue;
      }

      const broken = E.Net.cableBroken ? E.Net.cableBroken(c) : false; // R19：连线故障
      const alive = !a.ports[ia].shutdown && !b.ports[ib].shutdown && !broken;
      const sel = (UI.selCable === c.id ? ' sel' : '') + (broken ? ' fault' : '');
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2;
      const label = `${a.hostname} ${a.ports[ia].name} ↔ ${b.hostname} ${b.ports[ib].name}`;
      html += `<g class="wire-g${sel}" data-cable="${c.id}">
        <line class="wire ${alive ? 'alive' : 'dead'}${media}" x1="${pa.x}" y1="${pa.y}" x2="${pb.x}" y2="${pb.y}"
          vector-effect="non-scaling-stroke"/>
        <circle class="wire-dot ${alive ? 'alive' : 'dead'}${media}" cx="${pa.x}" cy="${pa.y}" r="2.4"/>
        <circle class="wire-dot ${alive ? 'alive' : 'dead'}${media}" cx="${pb.x}" cy="${pb.y}" r="2.4"/>
        <line class="wire-hit" x1="${pa.x}" y1="${pa.y}" x2="${pb.x}" y2="${pb.y}"
          vector-effect="non-scaling-stroke"><title>${esc(label)} —— 点击选中 / 拖动改接 / 右键：模拟故障、恢复或删除</title></line>
        <g class="wire-x" data-del="${c.id}" transform="translate(${mx},${my})">
          <g class="wire-x-in">
            <circle r="7.5" vector-effect="non-scaling-stroke"/>
            <path d="M-2.7 -2.7 L2.7 2.7" vector-effect="non-scaling-stroke"/>
            <path d="M2.7 -2.7 L-2.7 2.7" vector-effect="non-scaling-stroke"/>
          </g>
          <title>删除这条连线</title>
        </g>${broken ? `
        <g class="wire-fault-mark" transform="translate(${mx},${my - 16})"><circle r="7" vector-effect="non-scaling-stroke"/><text y="3.5" text-anchor="middle">⚡</text><title>链路故障：${esc((window.NEX_FAULT && window.NEX_FAULT.TEXT[E.Net.cableFault(c)]) || E.Net.cableFault(c))}（右键可恢复）</title></g>` : ''}
      </g>`;
      // 端口名：默认「悬停显示」（平时不画满屏标签，鼠标停在线 / 端口上才显示这条线的 本端口 → 对端）；可切成「全部显示」或「关」
      if (UI.portLabels !== false && UI.portLabels !== true) labBoxes = []; // 悬停模式一次只显示一条线，不用互相避让
      if (UI.portLabels !== false) topHtml += `<g class="wlab-set" data-cable="${c.id}">` + wireLabels(a, a.ports[ia], pa, b, b.ports[ib], pb, stag, exA, exB) + '</g>';
    }
    svg.innerHTML = html;
    const top = $('wiresTop'); if (top) { top.innerHTML = topHtml; top.classList.toggle('lab-hover', UI.portLabels !== true && UI.portLabels !== false); }
    if (UI.hoverCable) hoverCable(UI.hoverCable, true);
    bindWires();
  }

  /** 图标模式：连线两端标端口名（像 GNS3 / eNSP 那样），标签放在离端点约 46px 处 */
  function shortPort(n) {
    return String(n).replace(/^GigabitEthernet/, 'GE').replace(/^Ten-GigabitEthernet|^TenGigabitEthernet/, 'XGE').replace(/^Ethernet/, 'E').replace(/^FastEthernet/, 'FE').replace(/^Eth-Trunk/, 'Eth-T');
  }
  let labBoxes = []; // 本次重绘已放下的端口标签（用来避让重叠）
  /** 真机面板端口的出线：下排口直接往下出卡片；上排口先挪到两口之间的缝里再往下，免得压住下排口 */
  function plugOut(d, idx, p) {
    const m = metrics(), bottom = d.y + cardHeight(d), cols = colsOf(d);
    const w = cardW(d), pw = (w - 2 * m.padX - 2 * BORDER - (cols - 1) * m.gap) / cols;
    const lower = p.y > bottom - m.portH * 1.6 - (isCompactCard(d) ? m.cardBottomPadPc : m.cardBottomPad);
    const sx = lower ? p.x : p.x + (pw + m.gap) / 2;
    return { port: p, sx, bottom, out: { x: sx, y: bottom + 14 } };
  }
  function stub(ex, fiber, alive) {
    const p = ex.port, pts = [[p.x, p.y], [ex.sx, p.y + 1], [ex.sx, ex.out.y]];
    if (ex.sx === p.x) pts.splice(1, 1);
    return `<polyline class="wire-stub ${alive ? 'alive' : 'dead'} ${fiber ? 'fiber' : 'copper'}" points="${pts.map((q) => q.join(',')).join(' ')}" vector-effect="non-scaling-stroke"/>` +
      `<circle class="wire-plug ${fiber ? 'fiber' : 'copper'}" cx="${p.x}" cy="${p.y}" r="3.2"/>`;
  }
  function wireLabels(a, pa0, pa, b, pb0, pb, stag, exA, exB) {
    const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const one = (pt, txt, cls, down) => {
      // 和已放下的标签重叠：面板端往下叠一档，图标端上下错开
      const w = txt.length * 6.3 + 10, h = 15;
      for (let i = 0; i < 6; i++) {
        const hit = labBoxes.some((r) => Math.abs(r.x - pt.x) < (r.w + w) / 2 + 2 && Math.abs(r.y - pt.y) < (r.h + h) / 2 + 1);
        if (!hit) break;
        pt = { x: pt.x, y: pt.y + (down ? 17 : (i % 2 ? -1 : 1) * 17 * (i + 1)) };
      }
      labBoxes.push({ x: pt.x, y: pt.y, w, h });
      return `<g class="wire-lab${cls || ''}" transform="translate(${pt.x},${pt.y})"><rect x="${-w / 2}" y="-7.5" width="${w}" height="15" rx="4"/><text text-anchor="middle" dy="3.6">${esc(txt)}</text></g>`;
    };
    // 面板端：标签挂在跳线下端，写「本端口 → 对端设备 对端口」
    const panelEnd = (ex, p0, peer, pp0) => one({ x: ex.out.x, y: ex.out.y + 11 }, shortPort(p0.name) + ' → ' + peer.hostname + ' ' + shortPort(pp0.name), ' long', true);
    const iconEnd = (p, s, p0) => { const off = Math.min(24 + (stag || 0) * 26, len * 0.42); return one({ x: p.x + ux * off * s, y: p.y + uy * off * s }, shortPort(p0.name), ''); };
    return (exA ? panelEnd(exA, pa0, b, pb0) : iconEnd(pa, 1, pa0)) + (exB ? panelEnd(exB, pb0, a, pa0) : iconEnd(pb, -1, pb0));
  }

  /** 悬停某条线：线加粗高亮 + 显示它两端的端口名 */
  function hoverCable(id, on) {
    UI.hoverCable = on ? id : (UI.hoverCable === id ? null : UI.hoverCable);
    for (const g of document.querySelectorAll('#wiresTop .wlab-set.on, #wires .wire-g.hov')) g.classList.remove('on', 'hov');
    if (!UI.hoverCable) return;
    const sets = document.querySelectorAll(`#wiresTop .wlab-set[data-cable="${UI.hoverCable}"], #wires .wire-g[data-cable="${UI.hoverCable}"]`);
    for (const g of sets) g.classList.add(g.classList.contains('wire-g') ? 'hov' : 'on');
  }
  UI.hoverCable = null;
  UI.hoverCableOn = hoverCable;
  if (!UI.__hoverBound) {
    UI.__hoverBound = true;
    document.addEventListener('pointerover', (ev) => {
      if (window.NEX_HOVER) return; // 悬停已模块化（topo_hover.js，2026-12-24 B 批）；没装模块时走这里的原逻辑
      const t = ev.target && ev.target.closest && ev.target.closest('#wires .wire-g[data-cable], #cards .port[data-cable]');
      if (t) hoverCable(t.dataset.cable, true);
      else if (UI.hoverCable) hoverCable(UI.hoverCable, false);
    });
  }

  /** 连线是 innerHTML 重建的，事件得每次重新绑 */
  function bindWires() {
    const svg = $('wires');
    for (const hit of svg.querySelectorAll('.wire-hit')) {
      const id = hit.parentNode.dataset.cable;
      bindGestures(hit, {
        slop: 6,
        onDown: (ev, ctx) => {
          ev.stopPropagation();
          startCableDrag(ev, id, ctx);
        },
        onMove: (ev, ctx) => {
          if (!ctx.moved) return;
          ctx.lastX = ev.clientX;
          ctx.lastY = ev.clientY;
          moveCableDrag(ctx);
        },
        onUp: (ev, ctx) => {
          ctx.lastX = ev.clientX;
          ctx.lastY = ev.clientY;
          endCableDrag(ctx);
        },
        onCancel: () => {
          UI.replug = null;
          paintReplug();
          render();
        },
        onTap: () => selectCable(id),
        onLongPress: () => removeCable(id),
        onContextMenu: (ev) => (window.NEX_FAULT ? window.NEX_FAULT.menu(id, ev) : removeCable(id))
      });
    }
    for (const x of svg.querySelectorAll('.wire-x')) {
      // × 按钮：用 pointerdown 拦下来，别让它触发下面连线的拖拽
      x.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      x.onclick = (ev) => {
        ev.stopPropagation();
        removeCable(x.dataset.del);
      };
    }
  }
