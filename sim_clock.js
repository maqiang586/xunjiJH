/* 虚拟时钟（R14 起，H）· Copyright (c) 2026 MQ
 * 协议定时器、表项老化等「随时间变化」的行为都按这个时钟走，不做真实长时间计时。
 * NEX_CLOCK = { now() 虚拟毫秒, sec() 虚拟秒, advance(秒) 快进并触发重算, setSpeed(倍速) 1/10/60, speed, pause(), resume(), paused, onTick(fn) } */
(function (root) {
  var base = Date.now(), realBase = Date.now(), speed = 1, offset = 0, paused = false, pausedAt = 0, subs = [];
  function now() { var r = paused ? pausedAt : Date.now(); return base + (r - realBase) * speed + offset; }
  function rebase() { var n = now(); base = n; offset = 0; realBase = paused ? pausedAt : Date.now(); }
  function fire() { subs.forEach(function (f) { try { f(); } catch (e) {} }); }
  var C = {
    now: now,
    sec: function () { return now() / 1000; },
    advance: function (s) { offset += Math.max(0, +s || 0) * 1000; fire(); return now(); },
    setSpeed: function (x) { rebase(); speed = Math.max(0, +x || 1); C.speed = speed; return speed; },
    pause: function () { if (!paused) { pausedAt = Date.now(); paused = true; C.paused = true; } },
    resume: function () { if (paused) { var d = Date.now() - pausedAt; realBase += d; paused = false; C.paused = false; } },
    onTick: function (f) { subs.push(f); },
    speed: 1, paused: false
  };
  root.NEX_CLOCK = C;
  // 倍速时定期触发重算（邻居超时、老化）
  if (typeof setInterval === 'function') setInterval(function () { if (!paused) fire(); }, 2000);
})(typeof window !== 'undefined' ? window : this);
