/* R15（第二部分）STP 端口状态随 forward-delay 推进（H）· Copyright (c) 2026 MQ
 * 依据：IEEE 802.1D / 802.1w 与华为 STP/RSTP/MSTP 配置指南：
 *   STP 模式：端口当上根端口 / 指定端口后，Discarding（Listening）forward-delay → Learning forward-delay → Forwarding，缺省 15 + 15 秒；
 *   RSTP / MSTP（华为缺省 MSTP）：边缘端口立即转发；点到点链路靠 P/A 机制立即转发；对端是 STP 模式时退回慢速迁移。
 * 只影响 display stp brief 的 State 列；转发面仍按角色即时生效（简化，见 HANDOFF「仍不对齐」）。
 * forward-delay：stp timer forward-delay <厘秒>（vrp_plus 记在 dev.stp.fd，单位秒）。 */
(function (root) {
  var NE = root.NE; if (!NE) return;
  var since = {};
  function now() { return root.NEX_CLOCK ? root.NEX_CLOCK.now() : Date.now(); }
  function mode(d) { return String((d && d.stp && d.stp.mode) || 'mstp').toLowerCase(); }
  function peerDev(d, p) { try { var pr = NE.Net.peerOf(d, p); return pr && pr.device; } catch (e) { return null; } }
  function state(dev, p) {
    var k = dev.id + '|' + p.id, t = now();
    // 换了线（重新连上）或模式变了，重新计时
    var sig = p.cableId + '|' + mode(dev);
    if (!since[k] || since[k].sig !== sig) since[k] = { t: t, sig: sig };
    var pd = peerDev(dev, p);
    var slow = mode(dev) === 'stp' || (pd && pd.type === 'switch' && mode(pd) === 'stp');
    if (!slow) return 'FORWARDING';
    if (p.stpEdged) return 'FORWARDING';
    var fd = ((dev.stp && dev.stp.fd) || 15) * 1000, el = t - since[k].t;
    return el < fd ? 'DISCARDING' : el < 2 * fd ? 'LEARNING' : 'FORWARDING';
  }
  // 角色变成非转发（Alternate / 断线）时清掉计时，下次再当上转发角色重新走一遍
  var rc = NE.recomputeStp;
  if (rc) NE.recomputeStp = function () {
    var r = rc.apply(this, arguments);
    try { NE.Net.devices.forEach(function (d) { var st = d.stpState || { portRole: {} }; (d.ports || []).forEach(function (p) { var role = st.portRole[p.id]; if (!p.cableId || p.shutdown || !role || role === 'alternate' || role === 'disabled') delete since[d.id + '|' + p.id]; }); }); } catch (e) {}
    return r;
  };
  root.NEX_STPT = { state: state, reset: function () { since = {}; } };
})(typeof window !== 'undefined' ? window : this);
