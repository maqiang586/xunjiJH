/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：PC 桌面 —— 双击 PC 打开 Windows 风格桌面：图形化设置 IP / DHCP / DNS、浏览器、命令提示符。
 */
(function (root) {
  var NE = root.NE, UI = NE && NE.UI;
  if (!UI) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* ===================== PC 桌面：像真电脑一样点开设置 IP ===================== */
  function pcRun(dev, cmd) {
    dev.logs.push({ t: NE.promptOf(dev) + ' ' + cmd, c: 'cmd' });
    var r; try { r = NE.execute(dev, cmd); } catch (e) { r = { lines: ['内部错误：' + e.message] }; }
    (r.lines || []).forEach(function (l) { dev.logs.push({ t: l, c: /^\/\/|提示/.test(l) ? 'hint' : 'out' }); });
    if (UI.persist) UI.persist();
    if (UI.render) UI.render();
    return (r.lines || []).filter(function (l) { return !/^# 备注/.test(l); });
  }
  function m2d(p) { return p == null ? '' : (NE.prefixToMask ? NE.prefixToMask(p) : p); }
  function openPcDesktop(dev, tab) {
    tab = tab || 'net';
    var p = dev.ports[0] || {};
    var dhcp = !!p.dhcp;
    var linked = p.cableId != null;
    var head = '<div class="pcw-title"><span class="pcw-ico">🖥</span><b>' + esc(dev.hostname) + '</b><span class="pcw-sub">Windows 桌面（模拟）</span><button class="pcw-x" id="pcwClose" title="关闭">×</button></div>';
    var dock = '<div class="pcw-dock">' +
      '<button data-t="net" class="' + (tab === 'net' ? 'on' : '') + '"><i>🌐</i>网络设置</button>' +
      '<button data-t="cmd"><i>⌨</i>命令提示符</button>' +
      '<button data-t="web" class="' + (tab === 'web' ? 'on' : '') + '"><i>🧭</i>浏览器</button></div>';
    var body;
    if (tab === 'net') {
      body = '<div class="pcw-dlg"><div class="pcw-dlg-t">Internet 协议版本 4 (TCP/IPv4) 属性</div>' +
        '<div class="pcw-row"><label>计算机名</label><input id="pcwName" value="' + esc(dev.hostname) + '"></div>' +
        '<label class="pcw-radio"><input type="radio" name="pcwMode" value="dhcp"' + (dhcp ? ' checked' : '') + '> 自动获得 IP 地址（DHCP）</label>' +
        '<label class="pcw-radio"><input type="radio" name="pcwMode" value="static"' + (dhcp ? '' : ' checked') + '> 使用下面的 IP 地址：</label>' +
        '<div class="pcw-grp" id="pcwStatic">' +
        '<div class="pcw-row"><label>IP 地址</label><input id="pcwIp" placeholder="192.168.1.10" value="' + esc(dhcp ? '' : (p.ip || '')) + '"></div>' +
        '<div class="pcw-row"><label>子网掩码</label><input id="pcwMask" placeholder="255.255.255.0" value="' + esc(dhcp ? '' : m2d(p.mask)) + '"></div>' +
        '<div class="pcw-row"><label>默认网关</label><input id="pcwGw" placeholder="192.168.1.1" value="' + esc(dhcp ? '' : (p.gateway || '')) + '"></div></div>' +
        '<div class="pcw-row"><label>首选 DNS 服务器</label><input id="pcwDns" placeholder="可不填" value="' + esc(p.dns || '') + '"></div>' +
        '<div class="pcw-btns"><button class="pcw-b pri" id="pcwOk">确定</button><button class="pcw-b" id="pcwCancel">取消</button></div>' +
        '<div class="pcw-out" id="pcwOut"></div></div>' +
        '<div class="pcw-stat"><div class="pcw-stat-t">当前网络状态</div>' +
        '<div>网线：' + (linked ? '<span class="g">已连接</span>' : '<span class="r">未连接（先在画布上连线）</span>') + '</div>' +
        '<div>方式：' + (dhcp ? '自动（DHCP）' : '手动') + '</div>' +
        '<div>IP 地址：' + esc(p.ip || '—') + '</div><div>子网掩码：' + esc(m2d(p.mask) || '—') + '</div>' +
        '<div>默认网关：' + esc(p.gateway || '—') + '</div><div>DNS：' + esc(p.dns || '—') + '</div>' +
        '<div>MAC：' + esc(p.mac || (NE.macOf ? NE.macOf(dev) : '') || '—') + '</div></div>';
    } else {
      body = '<div class="pcw-web"><div class="pcw-addr"><input id="pcwUrl" placeholder="输入网址或 IP，例如 192.168.1.100 或 www.lab.cn"><button class="pcw-b pri" id="pcwGo">转到</button></div>' +
        '<div class="pcw-page" id="pcwPage"><div class="pcw-empty">输入地址后点「转到」。服务器上要先开 http server enable。</div></div></div>';
    }
    UI.openModal('<div class="pcw">' + head + '<div class="pcw-main">' + body + '</div>' + dock + '</div>');
    var M = document.getElementById('modal');
    M.classList.add('pcw-host');
    M.querySelector('#pcwClose').onclick = closePc;
    M.querySelectorAll('.pcw-dock button').forEach(function (b) {
      b.onclick = function () {
        var t = b.dataset.t;
        if (t === 'cmd') { closePc(); UI.openConsole(dev); return; }
        openPcDesktop(dev, t);
      };
    });
    function closePc() { M.classList.remove('pcw-host'); UI.closeModal(); }
    if (tab === 'net') {
      var grp = M.querySelector('#pcwStatic');
      function sync() { var st = M.querySelector('input[name=pcwMode]:checked').value === 'static'; grp.classList.toggle('dis', !st); grp.querySelectorAll('input').forEach(function (i) { i.disabled = !st; }); }
      M.querySelectorAll('input[name=pcwMode]').forEach(function (r) { r.onchange = sync; }); sync();
      M.querySelector('#pcwCancel').onclick = closePc;
      M.querySelector('#pcwOk').onclick = function () {
        var out = [], g = function (id) { return M.querySelector(id).value.trim(); };
        var nm = g('#pcwName');
        if (nm && nm !== dev.hostname) out = out.concat(pcRun(dev, 'sysname ' + nm));
        if (M.querySelector('input[name=pcwMode]:checked').value === 'dhcp') {
          out = out.concat(pcRun(dev, 'ipconfig /renew'));
          var dm = out.join(' ').match(/DNS：(\d+\.\d+\.\d+\.\d+)/);
          if (dm && !dev.ports[0].dns) dev.ports[0].dns = dm[1];
        } else {
          var ip = g('#pcwIp'), mk = g('#pcwMask'), gw = g('#pcwGw');
          var isIp = function (x) { return /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(x) && x.split('.').every(function (n) { return +n <= 255; }); };
          var isMask = function (x) { if (!isIp(x)) return false; var b = x.split('.').map(function (n) { return ('00000000' + (+n).toString(2)).slice(-8); }).join(''); return /^1+0*$/.test(b); };
          var err = !ip || !mk ? 'IP 地址和子网掩码要填。' : !isIp(ip) ? 'IP 地址格式不对，应该像 192.168.1.10。' : !isMask(mk) ? '子网掩码不对，常用的是 255.255.255.0。' : (gw && !isIp(gw)) ? '默认网关格式不对，应该像 192.168.1.1。' : '';
          if (!err && g('#pcwDns') && !isIp(g('#pcwDns'))) err = 'DNS 服务器地址格式不对。';
          if (err) { M.querySelector('#pcwOut').innerHTML = '<span class="r">' + err + '</span>'; return; }
          out = out.concat(pcRun(dev, 'ip ' + ip + ' ' + mk + (gw ? ' ' + gw : '')));
        }
        var dns = g('#pcwDns');
        if (dns && dns !== (dev.ports[0].dns || '')) out = out.concat(pcRun(dev, 'dns ' + dns));
        var bad = out.some(function (l) { return /Error|错误|\^/.test(l); });
        if (bad) { M.querySelector('#pcwOut').innerHTML = out.map(function (l) { return '<div class="' + (/^\/\//.test(l) ? 'y' : 'r') + '">' + esc(l) + '</div>'; }).join(''); return; }
        if (UI.toast) UI.toast(dev.hostname + ' 网络设置已保存', 'good');
        openPcDesktop(dev, 'net');
        var o = document.getElementById('pcwOut');
        if (o) o.innerHTML = out.map(function (l) { return '<div class="' + (/^\/\//.test(l) ? 'y' : '') + '">' + esc(l) + '</div>'; }).join('');
      };
    } else {
      var go = function () {
        var u = M.querySelector('#pcwUrl').value.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
        if (!u) return;
        var lines = pcRun(dev, 'http get ' + u), pg = M.querySelector('#pcwPage');
        var html = lines.join('\n'), m = html.match(/<html[\s\S]*<\/html>/i);
        if (m) {
          var t = (m[0].match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || u;
          var h1 = (m[0].match(/<h1>([\s\S]*?)<\/h1>/i) || [])[1] || '';
          var ps = (m[0].match(/<p>([\s\S]*?)<\/p>/gi) || []).map(function (x) { return x.replace(/<\/?p>/gi, ''); });
          pg.innerHTML = '<div class="pcw-tabt">' + esc(t) + '</div><h1>' + esc(h1) + '</h1>' + ps.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
        } else {
          pg.innerHTML = '<div class="pcw-err"><b>无法访问此网站</b>' + lines.map(function (l) { return '<div>' + esc(l.replace(/^\/\/\s*/, '')) + '</div>'; }).join('') + '</div>';
        }
      };
      M.querySelector('#pcwGo').onclick = go;
      M.querySelector('#pcwUrl').onkeydown = function (e) { if (e.key === 'Enter') go(); };
    }
  }
  root.NEX_PC = { open: openPcDesktop };
  (function () {
    var M = document.getElementById('modal');
    if (M && root.MutationObserver) new MutationObserver(function () { if (!M.querySelector('.pcw')) M.classList.remove('pcw-host'); }).observe(M, { childList: true });
    var mk = document.getElementById('mask');
    if (mk && root.MutationObserver) new MutationObserver(function () { if (!mk.classList.contains('on') && M) M.classList.remove('pcw-host'); }).observe(mk, { attributes: true, attributeFilter: ['class'] });
  })();
  (function () {
    var css = [
      '#modal.pcw-host{padding:0;overflow:hidden;max-width:760px;width:calc(100vw - 24px);border-radius:10px;background:#0a5fb4}',
      '.pcw{display:flex;flex-direction:column;min-height:min(560px,calc(100vh - 60px));background:linear-gradient(135deg,#0a5fb4,#1e88e5 55%,#4fc3f7);color:#111;font-family:"Segoe UI","Microsoft YaHei",sans-serif}',
      '.pcw-title{display:flex;align-items:center;gap:8px;padding:8px 10px;background:rgba(255,255,255,.92);border-bottom:1px solid #cfd8e3}',
      '.pcw-title b{font-size:14px}.pcw-sub{font-size:12px;color:#5b6675}.pcw-ico{font-size:16px}',
      '.pcw-x{margin-left:auto;border:0;background:transparent;font-size:20px;line-height:1;width:34px;height:28px;border-radius:4px;cursor:pointer;color:#333}.pcw-x:hover{background:#e81123;color:#fff}',
      '.pcw-main{flex:1;display:flex;gap:12px;padding:14px;flex-wrap:wrap;align-items:flex-start;overflow:auto}',
      '.pcw-dlg{flex:1 1 330px;background:#f3f3f3;border:1px solid #9aa4b1;border-radius:6px;padding:12px 14px;box-shadow:0 8px 24px rgba(0,0,0,.25);font-size:13px}',
      '.pcw-dlg-t{font-weight:600;margin:-2px 0 10px;padding-bottom:8px;border-bottom:1px solid #d5d9df}',
      '.pcw-row{display:flex;align-items:center;gap:8px;margin:7px 0}.pcw-row label{width:110px;flex:0 0 110px;color:#222}',
      '.pcw-row input{flex:1;min-width:0;height:28px;border:1px solid #8a94a3;border-radius:3px;padding:0 7px;font:13px Consolas,monospace;background:#fff;color:#111}',
      '.pcw-row input:focus{outline:2px solid #0a64d6;outline-offset:-1px}',
      '.pcw-radio{display:flex;align-items:center;gap:6px;margin:8px 0 2px;cursor:pointer}',
      '.pcw-grp{margin-left:22px;padding:2px 0 4px}.pcw-grp.dis{opacity:.45}',
      '.pcw-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}',
      '.pcw-b{min-width:76px;height:30px;border:1px solid #8a94a3;border-radius:4px;background:#fdfdfd;color:#111;cursor:pointer;font-size:13px}.pcw-b:hover{background:#e5f1fb;border-color:#0a64d6}',
      '.pcw-b.pri{background:#0a64d6;border-color:#0a64d6;color:#fff}.pcw-b.pri:hover{background:#0b57b8}',
      '.pcw-out{margin-top:10px;font:12px/1.6 Consolas,"Microsoft YaHei",monospace;color:#1d5e2a}.pcw-out .r{color:#c62828}.pcw-out .y{color:#8a5a00}',
      '.pcw-stat{flex:1 1 220px;background:rgba(255,255,255,.9);border-radius:6px;padding:12px 14px;font-size:13px;line-height:1.9;box-shadow:0 8px 24px rgba(0,0,0,.2)}',
      '.pcw-stat-t{font-weight:600;margin-bottom:4px}.pcw-stat .g{color:#1b7f35;font-weight:600}.pcw-stat .r{color:#c62828}',
      '.pcw-dock{display:flex;justify-content:center;gap:8px;padding:8px;background:rgba(20,28,40,.78)}',
      '.pcw-dock button{display:flex;align-items:center;gap:6px;border:0;border-radius:6px;padding:7px 14px;background:transparent;color:#fff;font-size:13px;cursor:pointer}',
      '.pcw-dock button i{font-style:normal;font-size:17px}.pcw-dock button:hover{background:rgba(255,255,255,.14)}.pcw-dock button.on{background:rgba(255,255,255,.22)}',
      '.pcw-web{flex:1;display:flex;flex-direction:column;background:#fff;border-radius:6px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.25);min-height:360px}',
      '.pcw-addr{display:flex;gap:8px;padding:8px;background:#eef1f5;border-bottom:1px solid #d5d9df}.pcw-addr input{flex:1;min-width:0;height:30px;border:1px solid #b8c0cb;border-radius:15px;padding:0 12px;font-size:13px;color:#111;background:#fff}',
      '.pcw-page{flex:1;padding:18px;color:#111;font-size:14px;line-height:1.7}.pcw-page h1{font-size:26px;margin:6px 0 8px}',
      '.pcw-tabt{display:inline-block;font-size:12px;color:#555;background:#eef1f5;border-radius:6px 6px 0 0;padding:3px 10px;margin-bottom:6px}',
      '.pcw-empty{color:#777}.pcw-err{color:#333}.pcw-err b{display:block;font-size:20px;margin-bottom:8px}.pcw-err div{color:#666;font-size:13px}',
      '@media (max-width:600px){.pcw-row label{width:84px;flex-basis:84px}.pcw-main{padding:10px}#modal.pcw-host{width:calc(100vw - 12px)}}'
    ].join('\n');
    var st = document.createElement('style'); st.id = 'nexPcStyle'; st.textContent = css; (document.head || document.documentElement).appendChild(st);
  })();
})(window);
