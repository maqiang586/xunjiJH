/* 界面 · 连线 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 连线 ------------------------------ */
  function onPortClick(dev, port) {
    if (!UI.pend) {
      UI.pend = { devId: dev.id, portId: port.id };
      render();
      return;
    }
    if (UI.pend.devId === dev.id && UI.pend.portId === port.id) {
      UI.pend = null;
      render();
      return;
    }
    const from = E.Net.getDevice(UI.pend.devId);
    const fromPort = from && E.Net.getPort(from, UI.pend.portId);
    if (!from || !fromPort) {
      UI.pend = null;
      render();
      return;
    }
    const res = E.Net.addCable(from, fromPort, dev, port);
    UI.pend = null;
    if (!res.ok) {
      toast(res.message, 'bad');
      render();
      return;
    }
    E.recomputeOspf();
    E.recomputeRip();
    E.recomputeStp();
    persist();
    render();
    toast(`${from.hostname} ${fromPort.name} ↔ ${dev.hostname} ${port.name} 连接成功`, 'good');
  }

  /**
   * 删除一条连线。
   * 这里**故意不加二次确认**：删线只断开物理连接，两端设备的配置一条都不会丢，
   * 想恢复的话点两个端口就接回来了 —— 和设备删除（会丢配置，所以有确认）不是一回事。
   */
  function removeCable(id) {
    const c = E.Net.getCable(id);
    if (!c) return;
    const a = E.Net.getDevice(c.aDeviceId);
    const b = E.Net.getDevice(c.bDeviceId);
    const pa = a && E.Net.getPort(a, c.aPortId);
    const pb = b && E.Net.getPort(b, c.bPortId);
    const label = pa && pb ? `${a.hostname} ${pa.name} ↔ ${b.hostname} ${pb.name}` : '连线';
    E.Net.removeCable(id);
    if (UI.selCable === id) UI.selCable = null;
    UI.pend = null;
    E.recomputeOspf();
    E.recomputeRip();
    E.recomputeStp();
    persist();
    render();
    toast('已断开 ' + label, 'good');
  }

  /** 鼠标位置下面是哪个端口（拖拽改接时用来找落点） */
  function portUnderPoint(x, y) {
    /* ❗必须用 closest 往上找，不能直接判断 elementFromPoint 是不是 .port：
       端口里还套着 <span class="lab">GE0/0/1</span>，指针落在端口上几乎总是先命中那个 span，
       于是「落点不算端口」→ 改接被静默丢弃（拖了半天松手什么都没发生）。 */
    const hit = document.elementFromPoint(x, y);
    const el = hit && hit.closest ? hit.closest('.port') : null;
    if (!el) return null;
    const card = el.closest('.card');
    if (!card) return null;
    const dev = E.Net.getDevice(card.dataset.id);
    if (!dev) return null;
    const idx = [...card.querySelectorAll('.port')].indexOf(el);
    if (idx < 0 || !dev.ports[idx]) return null;
    return { dev, port: dev.ports[idx] };
  }

  /** 把一条连线的一端改接到另一个端口上（先摘下来再接，失败就原样接回去） */
  function moveCableEnd(cable, end, dev, port) {
    if (UI.replug) UI.replug = null;
    if (!cable || !dev || !port) return render();
    if (port.cableId === cable.id) return render(); // 拖回原处，等于没动
    if (port.cableId) {
      toast(`${dev.hostname} 的 ${port.name} 已被占用`, 'bad');
      return render();
    }
    const ends = {
      a: { devId: cable.aDeviceId, portId: cable.aPortId },
      b: { devId: cable.bDeviceId, portId: cable.bPortId }
    };
    const keep = end === 'a' ? ends.b : ends.a;
    const keepDev = E.Net.getDevice(keep.devId);
    const keepPort = keepDev && E.Net.getPort(keepDev, keep.portId);
    if (!keepDev || !keepPort) return render();

    E.Net.removeCable(cable.id);
    const res = E.Net.addCable(keepDev, keepPort, dev, port);
    if (!res.ok) {
      // 接不上就把原来那条恢复，不能让学生的线凭空消失
      const da = E.Net.getDevice(ends.a.devId);
      const db = E.Net.getDevice(ends.b.devId);
      if (da && db) E.Net.addCable(da, E.Net.getPort(da, ends.a.portId), db, E.Net.getPort(db, ends.b.portId));
      toast(res.message, 'bad');
      return render();
    }
    E.recomputeOspf();
    E.recomputeRip();
    E.recomputeStp();
    persist();
    UI.selCable = null;
    render();
    toast(`已改接到 ${dev.hostname} ${port.name}`, 'good');
  }

  /**
   * 在连线上按下：不动就是「选中」，拖动就是「把这一端改接到别处」。
   * 拖哪一端看指针离哪个端点近。鼠标和手指走同一套（拖动靠 pointermove）。
   */
  function startCableDrag(ev, id, ctx) {
    const c = E.Net.getCable(id);
    if (!c) return false;
    const a = E.Net.getDevice(c.aDeviceId);
    const b = E.Net.getDevice(c.bDeviceId);
    if (!a || !b) return false;
    const ia = a.ports.findIndex((p) => p.id === c.aPortId);
    const ib = b.ports.findIndex((p) => p.id === c.bPortId);
    if (ia < 0 || ib < 0) return false;

    let end = 'a';
    try {
      const ctm = $('wires').getScreenCTM();
      if (ctm) {
        const sa = new DOMPoint(portCenter(a, ia).x, portCenter(a, ia).y).matrixTransform(ctm);
        const sb = new DOMPoint(portCenter(b, ib).x, portCenter(b, ib).y).matrixTransform(ctm);
        const da = Math.hypot(ev.clientX - sa.x, ev.clientY - sa.y);
        const db = Math.hypot(ev.clientX - sb.x, ev.clientY - sb.y);
        end = da <= db ? 'a' : 'b';
      }
    } catch (e) { /* 取不到 CTM 就默认拖 a 端 */ }

    ctx.cable = c;
    ctx.end = end;
    return true;
  }

  /**
   * 拖动改接时画那条跟着指针走的示意线。
   * ❗**绝对不能在这里重建 #wires**：拖拽的 pointer capture 挂在 .wire-hit 上，
   * innerHTML 一重建元素就被换掉，capture 跟着失效 —— 之后的 pointermove / pointerup
   * 全派不到它身上，表现就是「拖了半天松手什么都没发生」（改接一直失效的真凶）。
   * 所以这里只做两件事：把原线隐藏、更新一条常驻示意线的坐标。
   */
  function paintReplug() {
    const svg = $('wires');
    if (!svg) return;
    if (!UI.replug) {
      // 没有在拖了：把所有线恢复显示（render() 之外的第二道保险）
      svg.querySelectorAll('.wire-g').forEach((g) => { g.style.display = ''; });
      const old = svg.querySelector('.wire-rubber');
      if (old) old.remove();
      return;
    }
    const c = E.Net.getCable(UI.replug.id);
    if (!c) return;
    const a = E.Net.getDevice(c.aDeviceId);
    const b = E.Net.getDevice(c.bDeviceId);
    if (!a || !b) return;
    const fixedDev = UI.replug.end === 'a' ? b : a;
    const fixedPortId = UI.replug.end === 'a' ? c.bPortId : c.aPortId;
    const fi = fixedDev.ports.findIndex((p) => p.id === fixedPortId);
    if (fi < 0) return;
    const fp = portCenter(fixedDev, fi);

    let rubber = svg.querySelector('.wire-rubber');
    if (!rubber) {
      rubber = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      rubber.setAttribute('class', 'wire-rubber');
      rubber.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(rubber);
    }
    rubber.setAttribute('x1', fp.x);
    rubber.setAttribute('y1', fp.y);
    rubber.setAttribute('x2', UI.replug.x);
    rubber.setAttribute('y2', UI.replug.y);

    // 原线先藏起来（这一条正在被改接，不该同时显示）
    const g = svg.querySelector(`.wire-g[data-cable="${c.id}"]`);
    if (g) g.style.display = 'none';
  }

  function moveCableDrag(ctx) {
    if (!ctx.cable) return;
    UI.selCable = null;
    const w = screenToWorld(ctx.lastX, ctx.lastY);
    UI.replug = { id: ctx.cable.id, end: ctx.end, x: w.x, y: w.y };
    paintReplug();
  }

  function endCableDrag(ctx) {
    if (!ctx.cable) return;
    const target = ctx.moved ? portUnderPoint(ctx.lastX, ctx.lastY) : null;
    const c = ctx.cable;
    const end = ctx.end;
    UI.replug = null;
    if (target) moveCableEnd(c, end, target.dev, target.port);
    else render();
  }

  function selectCable(id) {
    UI.replug = null;
    UI.selCable = id;
    UI.selDev = null;
    render();
  }

  function removeDevice(dev) {
    if (!dev.__ok) {
      const msg = `确定删除设备 ${dev.hostname} 吗？相关连线会一并删除。`;
      if (window.NEX_ASK) { window.NEX_ASK(msg, '删除', () => { dev.__ok = true; removeDevice(dev); }); return; }
      if (!confirm(msg)) return;
    }
    delete dev.__ok;
    E.Net.removeDevice(dev.id);
    UI.tabs = UI.tabs.filter((t) => t !== dev.id);
    if (UI.activeTab === dev.id) UI.activeTab = UI.tabs[UI.tabs.length - 1] || null;
    if (UI.selDev === dev.id) UI.selDev = null;
    E.recomputeOspf();
    E.recomputeRip();
    E.recomputeStp();
    persist();
    render();
    renderConsole();
  }
