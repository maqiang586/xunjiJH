/* R19 第二片：连线故障注入的界面入口与拓扑标记。
 * 连线右键（触摸端长按仍是删除）弹菜单：模拟线缆断开 / 模拟光模块无光（光纤）/ 模拟大量 CRC 错包 / 恢复链路 / 删除连线。
 * 故障写在 cable.fault（与小哈 NEX_DIAG、NEX_PORT 字段一致），引擎按断链重算（见 engine/core/03_net.js physUp）；
 * 拓扑上故障线画红色虚线并在中点加 ⚡ 标记（09_render.js）。不改小哈三模块。 */
(function (root) {
  var NE = root.NE, doc = root.document;
  if (!NE || !NE.Net || !doc) return;
  var TEXT = { cut: '线缆断开', 'optic-down': '光模块无光', crc: '大量 CRC 错包', down: '链路物理中断', flapping: '链路频繁震荡', 'peer-power-off': '对端掉电' };
  function label(c) {
    var a = NE.Net.getDevice(c.aDeviceId), b = NE.Net.getDevice(c.bDeviceId), pa = a && NE.Net.getPort(a, c.aPortId), pb = b && NE.Net.getPort(b, c.bPortId);
    return pa && pb ? a.hostname + ' ' + pa.name + ' ↔ ' + b.hostname + ' ' + pb.name : '连线';
  }
  function isFiber(c) {
    var a = NE.Net.getDevice(c.aDeviceId), b = NE.Net.getDevice(c.bDeviceId), pa = a && NE.Net.getPort(a, c.aPortId), pb = b && NE.Net.getPort(b, c.bPortId);
    return /SFP|QSFP|XFP/i.test((pa && pa.kind) || '') || /SFP|QSFP|XFP/i.test((pb && pb.kind) || '');
  }
  /** 设 / 清故障并刷新：f 为 null|'none' 即恢复 */
  function set(id, f) {
    var c = NE.Net.setCableFault(id, f); if (!c) return null;
    try { NE.recomputeOspf(); NE.recomputeRip(); NE.recomputeStp(); } catch (e) { /* 重算失败不影响标记 */ }
    var u = NE.UI || {};
    if (u.persist) u.persist();
    if (u.render) u.render();
    var cur = NE.Net.cableFault(c);
    if (u.toast) u.toast(cur ? '已模拟故障：' + label(c) + '（' + (TEXT[cur] || cur) + '）' : '链路已恢复：' + label(c));
    return c;
  }
  var menuEl = null;
  function close() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function menu(id, ev) {
    close();
    var c = NE.Net.getCable(id); if (!c) return;
    var cur = NE.Net.cableFault(c), items = [];
    if (cur) items.push(['none', '恢复链路（当前：' + (TEXT[cur] || cur) + '）']);
    if (cur !== 'cut') items.push(['cut', '模拟线缆断开']);
    if (isFiber(c) && cur !== 'optic-down') items.push(['optic-down', '模拟光模块无光']);
    if (cur !== 'crc') items.push(['crc', '模拟大量 CRC 错包（不断链）']);
    items.push(['sep'], ['del', '删除连线']);
    var m = doc.createElement('div'); m.className = 'nex-ctx'; m.id = 'nexFaultCtx';
    m.innerHTML = '<div class="nc-h"></div>' + items.map(function (it) { return it[0] === 'sep' ? '<div class="nc-sep"></div>' : '<button data-k="' + it[0] + '"' + (it[0] === 'del' ? ' class="danger"' : '') + '></button>'; }).join('');
    m.querySelector('.nc-h').textContent = label(c);
    var bs = m.querySelectorAll('button'), j = 0;
    items.forEach(function (it) { if (it[0] !== 'sep') bs[j++].textContent = it[1]; });
    Array.prototype.forEach.call(bs, function (b) {
      b.onclick = function (e) {
        e.stopPropagation(); close();
        var k = b.getAttribute('data-k');
        if (k === 'del') { if (NE.UI && NE.UI.removeCable) NE.UI.removeCable(id); }
        else set(id, k);
      };
    });
    doc.body.appendChild(m); menuEl = m;
    var x = ev && ev.clientX != null ? ev.clientX : 100, y = ev && ev.clientY != null ? ev.clientY : 100;
    var w = m.offsetWidth || 200, h = m.offsetHeight || 160;
    m.style.left = Math.max(6, Math.min(x, root.innerWidth - w - 6)) + 'px';
    m.style.top = Math.max(6, Math.min(y, root.innerHeight - h - 6)) + 'px';
    setTimeout(function () {
      doc.addEventListener('pointerdown', function off(e) { if (menuEl && menuEl.contains(e.target)) return; close(); doc.removeEventListener('pointerdown', off, true); }, true);
    }, 0);
  }
  var st = doc.createElement('style');
  st.textContent = '#wires .wire-g.fault .wire{stroke:#e5484d!important;stroke-dasharray:6 4}' +
    '#wires .wire-g.fault .wire-dot{fill:#e5484d}' +
    '#wires .wire-fault-mark circle{fill:#fff;stroke:#e5484d;stroke-width:1.5}' +
    '#wires .wire-fault-mark text{font-size:9px;fill:#e5484d;pointer-events:none}' +
    '#nexFaultCtx{position:fixed;z-index:9999}';
  doc.head.appendChild(st);
  root.NEX_FAULT = { menu: menu, set: set, close: close, TEXT: TEXT };
  if (NE.UI && NE.UI.render) NE.UI.render();
})(typeof window !== 'undefined' ? window : this);
