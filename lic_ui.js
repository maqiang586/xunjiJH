/* License 演示开关（R10 界面入口，H）· Copyright (c) 2026 MQ
 * 选中一台网络设备时，右上角出「License（演示用）」面板：列出各项、当前状态，勾选即激活 / 取消，
 * 调小哈 NEX_VER.setLicense（模块本身不改）。只影响 display license / show license 等回显和受限提示，不做真实校验。 */
(function (root) {
  var NE = root.NE; if (!NE || !NE.UI || !root.NEX_VER) return;
  var UI = NE.UI, V = root.NEX_VER, box = null, shownFor = null, sig = '';
  var ZH = { active: '已激活', trial: '试用中', expired: '已过期', inactive: '未激活' };
  function el() {
    if (box) return box;
    box = document.createElement('div'); box.id = 'licBox';
    box.style.cssText = 'position:fixed;right:16px;top:64px;z-index:60;background:var(--panel,#fff);color:inherit;border:1px solid rgba(0,0,0,.15);border-radius:10px;padding:10px 12px;font-size:12px;box-shadow:0 6px 18px rgba(0,0,0,.12);display:none;min-width:240px;max-width:320px';
    box.addEventListener('change', function (e) {
      var id = e.target.getAttribute('data-lic'); if (!id || !shownFor) return;
      var dev = NE.Net.devices.find(function (d) { return d.id === shownFor; }); if (!dev) return;
      V.setLicense(dev, id, { active: e.target.checked, expire: null }); draw(dev);
    });
    box.addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-exp'); if (!id || !shownFor) return;
      var dev = NE.Net.devices.find(function (d) { return d.id === shownFor; }); if (!dev) return;
      V.setLicense(dev, id, { active: true, expire: Date.now() - 1000 }); draw(dev);
    });
    document.body.appendChild(box); return box;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function draw(dev) {
    var L = V.licenses(dev) || [];
    sig = JSON.stringify(L);
    box.innerHTML = '<div style="font-weight:600;margin-bottom:6px">License（演示用）· ' + esc(dev.hostname) + '</div>' +
      L.map(function (l) {
        var st = l.state || (l.active ? 'active' : 'inactive');
        return '<div style="display:flex;align-items:center;gap:6px;margin:4px 0"><label style="flex:1;display:flex;gap:6px;align-items:center"><input type="checkbox" data-lic="' + esc(l.id) + '"' + (st === 'active' || st === 'trial' ? ' checked' : '') + '>' + esc(l.name) + '</label>' +
          '<span data-state="' + esc(l.id) + '" style="opacity:.8">' + (ZH[st] || st) + '</span>' +
          (l.id !== 'base' && st !== 'expired' ? '<button data-exp="' + esc(l.id) + '" title="演示：把这项设成已过期" style="font-size:11px">过期</button>' : '') + '</div>';
      }).join('') +
      '<div style="opacity:.65;margin-top:6px;line-height:1.4">演示用：只改 display license / show license 的回显和受限提示，不做真实 License 校验。</div>';
  }
  function sync() {
    var id = UI.selDev, b = el();
    var dev = id && NE.Net.devices.find(function (d) { return d.id === id; });
    if (!dev || dev.type === 'pc' || dev.type === 'server' || UI.selCable) { b.style.display = 'none'; shownFor = null; return; }
    if (shownFor !== id || JSON.stringify(V.licenses(dev) || []) !== sig) { shownFor = id; draw(dev); }
    b.style.display = 'block';
  }
  setInterval(function () { try { sync(); } catch (e) {} }, 300);
  NE.LicUI = { sync: sync };
})(typeof window !== 'undefined' ? window : this);
