/* R15（第一部分）VRRP 抢占与抢占延时（H）· Copyright (c) 2026 MQ
 * 依据：RFC 3768/5798 与华为 VRRP 命令参考 vrrp vrid preempt-mode：缺省抢占、延时 0；undo … preempt-mode 为非抢占；timer delay 秒数到了才抢回。
 * 规则（每个 VRID+虚拟 IP 记住当前 Master）：
 *   当前 Master 还在 → 优先级更高（或同优先级 IP 更大）的成员只有在它允许抢占时才接管；有延时则从发现起按虚拟时钟等满延时再接管；非抢占则一直保持现 Master。
 *   当前 Master 失效（接口 down / 删除）→ 立即由最优成员接管（真机为 3×通告间隔 + 偏移时间约 3 秒，模拟器按瞬时，见 HANDOFF「仍不对齐」）。 */
(function (root) {
  var st = {};
  function now() { return root.NEX_CLOCK ? root.NEX_CLOCK.now() : Date.now(); }
  function pick(g, ms) {
    var key = g.vrid + '|' + g.virtualIp, ideal = ms[0], S = st[key];
    var cur = S && ms.filter(function (m) { return m.dev.id === S.cur; })[0];
    if (!cur) { st[key] = { cur: ideal.dev.id, pend: null }; return ideal; }
    if (ideal.dev.id === cur.dev.id) { S.pend = null; return cur; }
    if (ideal.g.preempt === false) { S.pend = null; return cur; }
    var d = +ideal.g.preemptDelay || 0;
    if (d <= 0) { S.cur = ideal.dev.id; S.pend = null; return ideal; }
    if (!S.pend || S.pend.id !== ideal.dev.id) S.pend = { id: ideal.dev.id, at: now() + d * 1000 };
    if (now() >= S.pend.at) { S.cur = ideal.dev.id; S.pend = null; return ideal; }
    return cur;
  }
  function pending(g) { var S = st[g.vrid + '|' + g.virtualIp]; return S && S.pend ? Math.max(0, Math.ceil((S.pend.at - now()) / 1000)) : 0; }
  root.NEX_VRRPT = { pick: pick, pending: pending, reset: function () { st = {}; } };
})(typeof window !== 'undefined' ? window : this);
