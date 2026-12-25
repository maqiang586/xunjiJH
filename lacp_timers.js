/* R15（LACP 第三片）LACP 超时：协商通过过的成员，对端停发 LACPDU（退出聚合 / 改成手工 / 改 passive 等，物理链路仍 up）后，
 * 本端要等 3 个收包周期才把成员删掉（Unselect、停转发）。依据 IEEE 802.1AX：短超时 = 3 × 1 秒 = 3 秒，长超时 = 3 × 30 秒 = 90 秒（缺省长超时）。
 * 本端超时取值：华为 Eth-Trunk 视图 lacp timeout fast|slow；H3C 成员口 lacp period short。按虚拟时钟（NEX_CLOCK）。
 * 物理断开（拔线 / 本端或对端 shutdown）立即删成员，不等超时。手工模式（on）不收发 LACPDU，不适用。 (H) · Copyright (c) 2026 MQ */
(function (root) {
  var NE = root.NE, AG = root.NEX_AGG, VX = root.NEX_VRPX; if (!NE || !AG) return;
  var last = {};
  function now() { return root.NEX_CLOCK ? root.NEX_CLOCK.now() : Date.now(); }
  function lines(dev, name) { try { return (VX.X(dev).ifc[name] || []).map(function (e) { return e.t; }); } catch (e) { return []; } }
  function timeoutMs(dev, p) {
    var t = lines(dev, 'Eth-Trunk' + p.trunkId).concat(lines(dev, p.name)).join('\n');
    return /lacp timeout fast|lacp period short/.test(t) ? 3000 : 90000;
  }
  function lacpMode(p) { return p.lacpRole ? p.lacpRole !== 'manual' && p.lacpRole !== 'on' : p.trunkMode !== 'manual'; }
  var orig = AG.memberUp;
  AG.memberUp = function (dev, p) {
    var ok = orig.apply(this, arguments);
    if (p.trunkId == null || !lacpMode(p)) return ok;
    var k = dev.id + '|' + p.id, sig = p.cableId + '|' + p.trunkId, t = now();
    var pr = null; try { pr = NE.Net.peerOf(dev, p); } catch (e) {}
    var phys = !!(NE.Net.physUp(p) && !p.shutdown && pr && pr.port && !pr.port.shutdown);
    if (!phys) { delete last[k]; return pr && pr.port ? false : ok; }
    if (ok) { last[k] = { sig: sig, down: null }; return true; }
    var L = last[k];
    if (!phys || !L || L.sig !== sig) { delete last[k]; return false; }
    // 第一次看到对端停发的时刻起算（之前一直在收 LACPDU）
    if (L.down == null) L.down = t;
    if (t - L.down < timeoutMs(dev, p)) return true;
    delete last[k]; return false;
  };
  root.NEX_LACPT = { reset: function () { last = {}; }, timeoutMs: timeoutMs };
})(typeof window !== 'undefined' ? window : this);
