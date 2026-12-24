/* 界面 · 拖动 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 拖动 ------------------------------ */
  /** 拖动设备卡片（鼠标左键拖 / 手指拖，走同一套 pointer 事件） */
  function startDrag(ev, dev, el, ctx) {
    ctx.ox = dev.x;
    ctx.oy = dev.y;
    void ev;
    void el;
  }

  function moveDrag(dev, el, ctx) {
    dev.x = Math.round(ctx.ox + ctx.dx / UI.scale);
    dev.y = Math.round(ctx.oy + ctx.dy / UI.scale);
    el.style.left = dev.x + 'px';
    el.style.top = dev.y + 'px';
    renderWires();
  }

  function endDrag(dev, ctx) {
    if (!ctx.moved) return;
    persist();
    UI.selDev = dev.id;
    render();
  }

  /* ------------------------------ 画布文字标签 ------------------------------
   * 用来在拓扑上写注释（"办公区 /24"、"这里是出口" 之类）。
   * 交互与设备卡片保持一致：拖动移动、双击编辑、长按（手机）/右键（桌面）删除。
   * 编辑时换成 textarea —— 手机上输入框字号 16px，否则 iOS 会自动放大整页。
   */
  function selectNote(l) {
    const next = l ? l.id : null;
    if (UI.selNote === next) return;
    UI.selNote = next;
    UI.selDev = null;
    UI.selCable = null;
    renderNotes();
  }

  function addNote() {
    const w = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
    const n = E.Net.addLabel(w.x - 40, w.y - 14, '');
    UI.selNote = n.id;
    UI.editingNote = n.id;
    persist();
    renderNotes();
    return n;
  }

  function removeNote(l) {
    E.Net.removeLabel(l.id);
    if (UI.selNote === l.id) UI.selNote = null;
    if (UI.editingNote === l.id) UI.editingNote = null;
    persist();
    renderNotes();
  }

  function commitNote(l, text) {
    if (UI.editingNote !== l.id) return;
    UI.editingNote = null;
    const v = String(text == null ? '' : text).replace(/\s+$/, '');
    // 留空就当作删除（和大部分注释工具的手感一致）
    if (!v.trim()) E.Net.removeLabel(l.id);
    else l.text = v;
    persist();
    renderNotes();
  }

  function startEditNote(l) {
    UI.selNote = l.id;
    UI.editingNote = l.id;
    renderNotes();
  }

  function autoGrowNote(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(24, ta.scrollHeight) + 'px';
    ta.style.width = 'auto';
    ta.style.width = Math.min(260, Math.max(90, ta.scrollWidth + 4)) + 'px';
  }

  function renderNotes() {
    const box = $('notes');
    if (!box) return;
    box.innerHTML = '';
    for (const l of E.Net.labels || []) {
      if (UI.editingNote === l.id) {
        const wrap = document.createElement('div');
        wrap.className = 'note editing';
        wrap.dataset.note = l.id;
        wrap.style.left = l.x + 'px';
        wrap.style.top = l.y + 'px';
        const ta = document.createElement('textarea');
        ta.className = 'note-input';
        ta.value = l.text || '';
        ta.rows = 1;
        ta.placeholder = '输入注释…';
        wrap.appendChild(ta);
        box.appendChild(wrap);
        ta.addEventListener('input', () => autoGrowNote(ta));
        ta.addEventListener('keydown', (ev) => {
          ev.stopPropagation(); // 别让 Delete/Backspace 传到画布的删除逻辑
          if (ev.key === 'Escape') {
            ev.preventDefault();
            UI.editingNote = null;
            renderNotes();
          } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
            ev.preventDefault();
            commitNote(l, ta.value);
          }
        });
        ta.addEventListener('blur', () => commitNote(l, ta.value));
        requestAnimationFrame(() => {
          autoGrowNote(ta);
          try {
            ta.focus();
            ta.setSelectionRange(ta.value.length, ta.value.length);
          } catch (e) { /* 忽略 */ }
        });
        continue;
      }

      const el = document.createElement('div');
      el.className = 'note' + (UI.selNote === l.id ? ' sel' : '') + (String(l.text || '').trim() ? '' : ' blank');
      el.dataset.note = l.id;
      el.style.left = l.x + 'px';
      el.style.top = l.y + 'px';
      el.textContent = String(l.text || '').trim() ? l.text : '双击输入注释';
      box.appendChild(el);
      bindNoteGestures(el, l);
    }
  }

  function bindNoteGestures(el, l) {
    bindGestures(el, {
      onDown: (ev, ctx) => {
        ctx.ox = l.x;
        ctx.oy = l.y;
        // ❗这里只切高亮 class，**不能调 selectNote()** —— 它会整块重绘 #notes，
        // 把正在拖的这个元素换掉，pointer capture 随之失效，表现就是「第一下拖不动」。
        if (UI.selNote !== l.id) {
          UI.selNote = l.id;
          UI.selDev = null;
          UI.selCable = null;
          const box = $('notes');
          if (box) box.querySelectorAll('.note').forEach((n) => n.classList.toggle('sel', n.dataset.note === l.id));
        }
      },
      onMove: (ev, ctx) => {
        if (!ctx.moved) return;
        l.x = Math.round(ctx.ox + ctx.dx / UI.scale);
        l.y = Math.round(ctx.oy + ctx.dy / UI.scale);
        el.style.left = l.x + 'px';
        el.style.top = l.y + 'px';
      },
      onUp: (ev, ctx) => {
        if (ctx.moved) persist();
      },
      tapKey: 'note:' + l.id, // 选中注释会重绘，双击编辑要跨重绘接上
      onTap: () => selectNote(l),
      onDoubleTap: () => startEditNote(l),
      onLongPress: () => removeNote(l),
      onContextMenu: () => removeNote(l)
    });
  }
