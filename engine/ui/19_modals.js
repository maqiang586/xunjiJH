/* 界面 · 弹窗 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 弹窗 ------------------------------ */
  /* 标识：真正的 <symbol> 定义在 index.html 顶部，这里只是引用，多个弹窗共用同一份，不重复占体积 */
  const LOGO_TAG = '<svg class="mh-logo" viewBox="0 0 455 232" role="img" aria-label="MQ"><use href="#neweLogo" /></svg>';

  function openModal(html) {
    $('modal').innerHTML = html;
    $('mask').classList.add('on');
  }
  function closeModal() {
    $('mask').classList.remove('on');
  }

  function showLabs() {
    // 按 LAB_GROUPS 分桶，组内维持 LABS 里的原始顺序（每组的实验本来就是由易到难排的）
    const groups = LAB_GROUPS.map((g) => ({ ...g, labs: LABS.filter((l) => l.group === g.key) })).filter(
      (g) => g.labs.length
    );
    let seq = 0;
    const sections = groups
      .map((g, gi) => {
        const cards = g.labs
          .map((l) => {
            seq += 1;
            return `<div class="labcard" data-lab="${l.id}" data-lv="${l.level}" title="${l.level}">
                <b><i class="no">${String(seq).padStart(2, '0')}</i>${l.name}</b>
                <span>${l.desc}</span>
              </div>`;
          })
          .join('');
        return `<div class="labgroup" data-group="${g.key}">
            <div class="labgroup-h">
              <i class="gi">${gi + 1}</i><b>${g.name}</b><span class="gc">${g.labs.length} 个</span><i class="chev"></i>
            </div>
            <div class="labgroup-i">${g.intro}</div>
            <div class="labbod"><div class="labgrid">${cards}</div></div>
          </div>`;
      })
      .join('');

    const html = `
      <div class="mh">${LOGO_TAG}
        <h2>实训实验</h2>
        <button class="btn" id="mClose">关闭</button>
      </div>
      <div class="mb">
        <p style="color:var(--tx2);line-height:1.8;margin-bottom:12px">
          选择一个实验，会自动搭建好拓扑（含线缆，部分实验预置了 PC 地址），你只需要完成交换机 / 路由器的配置。
          <span style="color:var(--tx3)">共 ${LABS.length} 个，按知识域分成 ${groups.length} 组。</span>
        </p>
        <div class="labfilter">
          <button class="chip on" data-lv="">全部</button>
          <button class="chip" data-lv="基础">基础</button>
          <button class="chip" data-lv="进阶">进阶</button>
          <button class="chip" data-lv="排错">排错</button>
          <button class="chip" data-lv="思科">思科</button>
          <input class="labsearch" id="labSearch" placeholder="搜索 vlan / acl / ospf …" />
        </div>
        ${sections}
        <p class="labempty" id="labEmpty" style="display:none">没有匹配的实验 —— 换个关键词，或者把难度切回「全部」（两个条件会叠加）。</p>
      </div>`;
    openModal(html);
    $('mClose').onclick = closeModal;

    // 组标题可折叠：手机上默认只展开第一组，否则 25 张卡片要滚很久
    $('modal').querySelectorAll('.labgroup-h').forEach((h) => {
      h.onclick = () => h.parentNode.classList.toggle('collapsed');
    });
    if (narrow()) {
      $('modal').querySelectorAll('.labgroup').forEach((g, i) => {
        if (i > 0) g.classList.add('collapsed');
      });
    }

    const applyFilter = () => {
      const on = $('modal').querySelector('.chip.on');
      const lv = on ? on.dataset.lv : '';
      const q = ($('labSearch').value || '').trim().toLowerCase();
      let total = 0;
      $('modal').querySelectorAll('.labgroup').forEach((g) => {
        let hit = 0;
        g.querySelectorAll('.labcard').forEach((c) => {
          const lab = LABS.find((l) => l.id === c.dataset.lab) || {};
          const okLv = !lv || c.dataset.lv === lv;
          const okQ = !q || (lab.name + ' ' + lab.desc).toLowerCase().indexOf(q) >= 0;
          const show = okLv && okQ;
          c.style.display = show ? '' : 'none';
          if (show) hit += 1;
        });
        g.style.display = hit ? '' : 'none';
        g.querySelector('.gc').textContent = hit + ' 个';
        // 筛选时把组展开，否则命中了还藏在折叠里，等于没筛
        if (lv || q) g.classList.remove('collapsed');
        total += hit;
      });
      $('labEmpty').style.display = total ? 'none' : '';
    };

    $('modal').querySelectorAll('.chip').forEach((c) => {
      c.onclick = () => {
        $('modal').querySelectorAll('.chip').forEach((x) => x.classList.remove('on'));
        c.classList.add('on');
        applyFilter();
      };
    });
    $('labSearch').oninput = applyFilter;
    $('labSearch').onkeydown = (ev) => {
      // 输入框里按回车别把弹窗里第一个实验给点了
      if (ev.key === 'Enter') ev.preventDefault();
    };

    $('modal').querySelectorAll('.labcard').forEach((c) => {
      c.onclick = () => loadLab(c.dataset.lab);
    });
  }

  function loadLab(id) {
    const lab = LABS.find((l) => l.id === id);
    if (!lab) return;
    clearAll();
    const info = lab.build() || {};
    E.recomputeOspf();
    E.recomputeRip();
    E.recomputeStp();
    // 适应画布：把所有设备一屏放好
    fitView();
    UI.currentLab = lab;
    persist();
    render();
    if (info.focus) openConsole(info.focus);
    showLabBrief(lab);
  }

  function showLabBrief(lab) {
    const html = `
      <div class="mh">${LOGO_TAG}
        <h2>${lab.name}</h2>
        <button class="btn primary" id="mStart">开始配置</button>
      </div>
      <div class="mb">
        <h4 class="sec">实验目标</h4>
        <ul class="steps">
          ${lab.goals.map((g, i) => `<li><span class="n">${i + 1}</span><span>${g}</span></li>`).join('')}
        </ul>
        <h4 class="sec">小贴士</h4>
        <ul class="steps">
          ${lab.tips.map((t) => `<li><span class="n">※</span><span>${t}</span></li>`).join('')}
        </ul>
        <h4 class="sec">常用操作</h4>
        <div class="kv">
          <div class="r"><b>切换设备</b><span>双击画布上的设备打开它的命令行；终端上方标签页可切换。</span></div>
          <div class="r"><b>查看配置</b><span>设备终端里输入 <code>display current-configuration</code></span></div>
          <div class="r"><b>验证连通</b><span>双击 PC，输入 <code>ping 目标IP</code></span></div>
          <div class="r"><b>保存拓扑</b><span>拓扑会自动保存在本机浏览器里，下次打开自动恢复。</span></div>
        </div>
      </div>`;
    openModal(html);
    $('mStart').onclick = closeModal;
    if (window.NEX_UI && window.NEX_UI.onLabBrief) window.NEX_UI.onLabBrief(lab);
  }

  function showHelp() {
    const html = `
      <div class="mh">${LOGO_TAG}
        <h2>使用帮助</h2>
        <button class="btn" id="mClose">关闭</button>
      </div>
      <div class="mb">
        <h4 class="sec">四步上手</h4>
        <ul class="steps">
          <li><span class="n">1</span><span>点左侧「设备库」里的设备，把它加到画布上；拖动标题栏可移动。</span></li>
          <li><span class="n">2</span><span>先点一个灰色端口，再点另一个灰色端口，即完成连线。按 Esc 取消当前选择。</span></li>
          <li><span class="n">3</span><span>双击设备打开命令行，输入华为 VRP 命令，例如 <code>system-view</code>。</span></li>
          <li><span class="n">4</span><span>双击 PC 输入 <code>ip 192.168.10.1 24</code> 配地址，再 <code>ping</code> 目标地址验证。</span></li>
          <li><span class="n">?</span><span>打不全命令？电脑上按 <code>Tab</code>；<b>手机上没有 Tab，打字时输入框上方会自动冒出一行候选</b>，点哪个就把哪条填进去（点完键盘不会收起）。什么都不记得时，先输 <code>?</code> 看当前视图有哪些命令。</span></li>
        </ul>
        <h4 class="sec">视图是一级一级进入的</h4>
        <p class="hint">和真机一样，命令要先进到对应视图才能敲。提示符会告诉你现在在哪一层：</p>
        <div class="tree">
          <div><code>&lt;SW1&gt;</code><span>用户视图</span></div>
          <div class="lv2"><code>[SW1]</code><span>system-view 进入系统视图</span></div>
          <div class="lv3"><code>[SW1-vlan10]</code><span>vlan 10 进入 VLAN 视图</span></div>
          <div class="lv3"><code>[SW1-Ethernet0/0/1]</code><span>interface E0/0/1 进入接口视图（二层交换机；三层交换机是 GigabitEthernet0/0/x，插卡口是 0/1/x）</span></div>
          <div class="lv3"><code>[SW1-Vlanif10]</code><span>interface Vlanif10</span></div>
          <div class="lv3"><code>[R1-GigabitEthernet0/0/0.10]</code><span>interface GE0/0/0.10（子接口，单臂路由）</span></div>
          <div class="lv3"><code>[R1-ui-vty0-4]</code><span>user-interface vty 0 4</span></div>
          <div class="lv3"><code>[R1-aaa]</code><span>aaa</span></div>
          <div class="lv3"><code>[SW1-port-group]</code><span>interface range / port-group group-member（批量配置端口）</span></div>
          <div class="lv3"><code>[SW1-acl-adv-3000]</code><span>acl number 3000</span></div>
          <div class="lv3"><code>[SW1-ospf-1]</code><span>ospf 1</span></div>
          <div class="lv3"><code>[SW1-rip-1]</code><span>rip 1</span></div>
          <div class="lv3"><code>[FW1-zone-trust]</code><span>firewall zone trust（安全区域，接口用 add interface 加进来）</span></div>
          <div class="lv3"><code>[FW1-policy-security]</code><span>security-policy（安全策略）</span></div>
          <div class="lv4"><code>[FW1-policy-security-rule-allow-icmp]</code><span>rule name allow-icmp（再深一层）</span></div>
          <div class="lv4"><code>[SW1-ospf-1-area-0.0.0.0]</code><span>area 0（再深一层）</span></div>
        </div>
        <div class="kv">
          <div class="r"><b>quit</b><span>只退回上一层。<code>area 0</code> 里 <code>quit</code> 是回 <code>[SW1-ospf-1]</code>，不是直接回 <code>[SW1]</code></span></div>
          <div class="r"><b>return</b><span>一步直接回到用户视图 <code>&lt;SW1&gt;</code></span></div>
          <div class="r"><b>常见错误</b><span><code>vlan 10</code> 之后要 <code>quit</code> 才能敲 <code>interface</code>——在 VLAN 视图里敲 <code>interface</code> 会报错，真机也是</span></div>
          <div class="r"><b>看自己在哪</b><span>输入 <code>?</code>，第一行会显示完整的视图路径</span></div>
        </div>
        <h4 class="sec">命令行速查</h4>
        <div class="kv">
          <div class="r"><b>视图切换</b><span><code>system-view</code> 进系统视图 · <code>quit</code> 退一级 · <code>return</code> 回用户视图</span></div>
          <div class="r"><b>VLAN</b><span><code>vlan 10</code>（进入 VLAN 视图，可配 <code>description</code> / <code>name</code>）· <code>vlan batch 10 20</code> · <code>port link-type access</code> · <code>port default vlan 10</code></span></div>
          <div class="r"><b>Trunk</b><span><code>port link-type trunk</code> · <code>port trunk allow-pass vlan 10 20</code> 或 <code>all</code></span></div>
          <div class="r"><b>三层</b><span><code>interface Vlanif10</code> · <code>ip address 192.168.10.1 24</code></span></div>
          <div class="r"><b>二层 / 三层口</b><span>交换机物理口默认二层：要配 IP 先 <code>undo portswitch</code>；路由器以太口默认三层：要当交换口用先 <code>portswitch</code>。两种命令不通用，用错会报错并提示。</span></div>
          <div class="r"><b>防火墙</b><span><code>firewall zone trust</code> → <code>add interface GigabitEthernet1/0/1</code>；<code>security-policy</code> → <code>rule name allow-icmp</code> → <code>source-zone trust</code> / <code>destination-zone untrust</code> / <code>service icmp</code> / <code>action permit</code>。接口没加区域 = 报文直接丢弃；区域间<b>缺省是 deny</b>，不写策略什么都不通。<code>display security-policy rule all</code> / <code>display firewall session table</code> 查看。</span></div>
          <div class="r"><b>服务器</b><span><b>在设备库点「服务器」会先问装哪个系统</b>：Windows 用 <code>http server enable</code> · <code>dns server enable</code> · <code>ftp server enable</code>；<code>dns add www.lab.cn 192.168.1.100</code>；<code>display server</code> 看状态。主机侧：<code>dns 192.168.1.100</code> 配 DNS，<code>http get www.lab.cn</code> 访问网页，<code>ping 域名</code> 也可以。Windows 服务器用 <code>net start w3svc</code> / <code>dnscmd /recordadd</code>。</span></div>
          <div class="r"><b>Linux 服务器</b><span><b>设备库里点「服务器」→ 选 Linux（CentOS 7）</b>，加出来的就是 Linux 服务器（卡片角标写着 Linux）；已经在用的 Windows 服务器也可以在终端里 <code>os linux</code> 切换。有完整的目录树与配置文件：<code>ls</code> · <code>cd</code> · <code>pwd</code> · <code>cat</code> · <code>head</code> · <code>tail</code> · <code>grep</code> 都能用；<code>vi 文件</code> 进入行模式编辑（<code>:p</code> 看全文 · <code>:3c 内容</code> 改第3行 · <code>:a 内容</code> 追加 · <code>:%s/旧/新/</code> 替换 · <code>:wq</code> 存盘）。<b>改配置文件（zone / httpd.conf）要 <code>systemctl restart named|httpd</code> 才生效；改 <code>/var/www/...</code> 下的网页文件不用重启</b>，主机上再 <code>http get</code> 一次就看到新内容。每次访问都会记进 <code>/var/log/httpd/access_log</code>（<code>tail -n 5</code> 看得到刚才那一次）。运维命令：<code>ps aux</code> · <code>top</code> · <code>df -h</code> · <code>free -h</code> · <code>netstat -tunlp</code> · <code>uname -a</code> · <code>chmod</code> · <code>rpm -qa</code> · <code>history</code>。</span></div>
          <div class="r"><b>VRRP 网关冗余</b><span>在接口视图：<code>vrrp vrid 1 virtual-ip 192.168.1.254</code> · <code>vrrp vrid 1 priority 120</code> · <code>vrrp vrid 1 preempt-mode</code>。主机网关填<b>虚拟 IP</b>。Master 选举先比优先级（默认 100）再比接口 IP；Master 失效后 Backup 自动接管。<code>display vrrp</code> / <code>display vrrp brief</code> 看角色。两台路由器的 vrid 与虚拟 IP 必须完全一致。</span></div>
          <div class="r"><b>IPsec VPN</b><span><code>acl number 3000</code> + <code>rule permit ip source 192.168.1.0 0.0.0.255 destination 192.168.2.0 0.0.0.255</code>（感兴趣流）→ <code>ipsec proposal prop1</code> → <code>ike peer peer1 v2</code>（<code>pre-shared-key cipher …</code> + <code>remote-address 对端公网口</code>）→ <code>ipsec policy p1 10 isakmp</code>（<code>security acl</code> / <code>ike-peer</code> / <code>proposal</code>）→ 接口上 <code>ipsec policy p1</code>。<b>两端都要配、ACL 要互为反向</b>，路由另配。<code>display ipsec sa</code> 看隧道。</span></div>
          <div class="r"><b>单臂路由</b><span><code>interface GigabitEthernet0/0/0.10</code> → <code>dot1q termination vid 10</code> → <code>ip address 192.168.10.254 24</code> → <b><code>arp broadcast enable</code></b>（少这条 ping 不通）。上联口要 <code>port link-type trunk</code> + <code>port trunk allow-pass vlan 10 20</code>。</span></div>
          <div class="r"><b>静态路由</b><span><code>ip route-static 192.168.2.0 24 10.0.0.2</code>；下一跳也可以写成出接口 <code>ip route-static 192.168.2.0 24 GigabitEthernet0/0/1</code>。下一跳当前不可达时，路由表里那条的 Flags 只有 <code>R</code> 没有 <code>D</code>，并在表下面列出来。</span></div>
          <div class="r"><b>RIP</b><span><code>rip 1</code> → <code>version 2</code> → <code>network 192.168.1.0</code>（只写网段按主类网络通告，也可写 <code>network 10.0.0.0 0.0.0.255</code>）；<code>display rip</code> / <code>display rip routing</code> / <code>display rip neighbor</code> 查看。<code>silent-interface all</code> 可抑制报文。<b>两端 version 必须一致</b>（缺省是 version 1，只配一端 version 2 会永远没邻居）。</span></div>
          <div class="r"><b>OSPF</b><span><code>ospf 1 router-id 1.1.1.1</code> → <code>area 0</code> → <code>network 10.0.0.0 0.0.0.255</code></span></div>
          <div class="r"><b>DHCP</b><span><code>dhcp enable</code> · <code>ip pool pool1</code> · <code>network 192.168.10.0 mask 24</code> · <code>gateway-list 192.168.10.1</code> · 接口下 <code>dhcp select global</code><br />跨网段用中继：<code>dhcp select relay</code> + <code>dhcp relay server-ip 10.0.0.2</code>（中继设备和服务器都要 <code>dhcp enable</code>）</span></div>
          <div class="r"><b>NAT Server</b><span>外网访问内网服务器：<code>interface GigabitEthernet0/0/1</code> → <code>nat server global 100.1.1.2 inside 192.168.10.10</code>（带端口：<code>nat server protocol tcp global 100.1.1.2 8080 inside 192.168.10.10 80</code>）。和 <code>nat outbound</code> 方向相反，<code>display nat server</code> 查看。</span></div>
          <div class="r"><b>设备管理</b><span><code>telnet server enable</code> · <code>aaa</code> → <code>local-user admin password irreversible-cipher 密码</code> → <code>local-user admin service-type telnet</code> · <code>user-interface vty 0 4</code> → <code>authentication-mode aaa</code>；然后在别的设备上 <code>telnet 10.0.0.1</code> 登录。</span></div>
          <div class="r"><b>IPv6</b><span>先全局 <code>ipv6</code>（不执行这步接口地址不生效），再 <code>interface X</code> → <code>ipv6 address 2001:db8:1::1 64</code>；静态路由 <code>ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2</code>；<code>ping ipv6 2001:db8:2::10</code>、<code>display ipv6 neighbors</code>。</span></div>
          <div class="r"><b>查看</b><span><code>display this</code> · <code>display ip interface brief</code> · <code>display interface GE0/0/1</code> · <code>display port vlan</code> · <code>display vlan</code> · <code>display ip routing-table</code> · <code>display mac-address</code> · <code>display stp brief</code> · <code>display ospf peer brief</code> · <code>display ospf interface</code> · <code>display rip</code> · <code>display rip routing</code> · <code>display ipv6 interface brief</code> · <code>display ipv6 routing-table</code> · <code>display ipv6 neighbors</code> · <code>display nat server</code></span></div>
          <div class="r"><b>批量配端口</b><span>端口多的时候不用一个个进：<code>interface range GigabitEthernet0/0/1 to GigabitEthernet0/0/5</code>，或者 <code>port-group group-member GE0/0/1 to GE0/0/8</code>，都会进入端口组视图 <code>[SW1-port-group]</code>，之后敲的命令会批量下发到组内每个口。</span></div>
          <div class="r"><b>ACL</b><span><code>acl number 3000</code> → <code>rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255</code> → <code>rule 10 permit ip</code>；再到 <code>interface Vlanif10</code> 下 <code>traffic-filter inbound acl 3000</code>。注意 ACL 末尾缺省是「拒绝所有」，别只写 deny。</span></div>
          <div class="r"><b>NAT</b><span><code>acl number 2000</code> → <code>rule 5 permit source 192.168.1.0 0.0.0.255</code>；再到出口接口 <code>nat outbound 2000</code>（Easy IP，借用接口公网地址）。用 <code>display nat session all</code> 看转换表项。</span></div>
          <div class="r"><b>保存</b><span><code>save</code> 会先问 <code>Are you sure to continue? (y/n)</code> 再问文件名，直接回车用默认的 <code>vrpcfg.zip</code></span></div>
          <div class="r"><b>报错怎么读</b><span>错误行上面的 <code>^</code> 指出了出错的位置，例如 <code>vlan 9999</code> 的 <code>^</code> 会指在 <code>9999</code> 下面</span></div>
          <div class="r"><b>小技巧</b><span>输入 <code>?</code> 看当前视图可用命令；按 <code>Tab</code> 自动补全；↑ ↓ 翻历史命令</span></div>
        </div>
        <h4 class="sec">画布操作 · 电脑</h4>
        <div class="kv">
          <div class="r"><b>平移</b><span>在空白处按住鼠标拖动</span></div>
          <div class="r"><b>缩放</b><span>按住 Ctrl 滚动滚轮；或用画布右下角的 ＋ / － / ⛶</span></div>
          <div class="r"><b>移动设备</b><span>按住设备卡片头部拖动</span></div>
          <div class="r"><b>连线</b><span>点一个灰口，再点另一个灰口</span></div>
          <div class="r"><b>断开连线</b><span>点连线选中后按 Delete；或点线上的 ×；或右键连线；或双击已连线的端口</span></div>
          <div class="r"><b>改接</b><span>在连线上按住拖动 → 拖到另一个空闲端口松手，就把那一端改接过去了</span></div>
          <div class="r"><b>打开命令行</b><span>双击设备卡片</span></div>
          <div class="r"><b>删除设备</b><span>点设备右上角 ×，或右键设备；选中后按 Delete 键</span></div>
          <div class="r"><b>加文字注释</b><span>点画布左下角的 <b>T 文字</b>，直接在画布上写注释；拖动可移动，双击可改字，右键或长按删除</span></div>
          <div class="r"><b>端口颜色</b><span>灰＝未连线，绿＝已连通，红＝已 shutdown，紫＝Trunk 口，黄＝当前选中待连线</span></div>
          <div class="r"><b>端口形状</b><span>方形＝电口（RJ45），圆形＝光口（SFP），<b>圆角＝光电复用 Combo</b>（接电口就用电、接光口就用光，二选一，一个口只能接一条线）</span></div>
        </div>
        <h4 class="sec">画布操作 · 手机 / 平板（触摸）</h4>
        <div class="kv">
          <div class="r"><b>移动设备</b><span>手指按住卡片头部拖动</span></div>
          <div class="r"><b>平移画布</b><span>单指拖动空白处</span></div>
          <div class="r"><b>缩放</b><span>两指捏合；或用画布右下角的 ＋ / － / ⛶（⛶ 是「适应画布」）</span></div>
          <div class="r"><b>连线</b><span>轻点一个灰口，再轻点另一个灰口</span></div>
          <div class="r"><b>断开连线</b><span>轻点连线选中 → 点中点浮现的 ×；或<b>连点两下</b>已连线的端口；或<b>长按</b>连线</span></div>
          <div class="r"><b>改接</b><span>手指按住连线拖动 → 拖到另一个空闲端口松手</span></div>
          <div class="r"><b>打开命令行</b><span><b>连点两下</b>设备卡片（点一下是选中）</span></div>
          <div class="r"><b>删除设备</b><span>点卡片右上角 ×；或<b>长按</b>卡片头部</span></div>
          <div class="r"><b>看端口详情</b><span>长按端口（手机的触摸屏没有"鼠标悬停"，用小气泡显示状态）</span></div>
          <div class="r"><b>加文字注释</b><span>点左下角 <b>T 文字</b> → 直接写；<b>连点两下</b>改字、拖动移动、<b>长按</b>删除</span></div>
          <div class="r"><b>顶部按钮</b><span>窄屏只留「实训实验 / 命令行 / 更多 ⋯」，其余在「更多」里</span></div>
        </div>
        <h4 class="sec">命令行的展开与收起</h4>
        <p class="hint">
          下方命令行面板挡着画布的时候，点顶栏的 <code>命令行</code> 按钮即可收起，再点一次展开。
          也可以在面板右上角点 <code>⌄ 收起</code>，或用快捷键 <code>Ctrl + \`</code>。
          收起不会丢掉会话，展开后还是原来的标签页和提示符。
        </p>
        <h4 class="sec">配置的导出与导入</h4>
        <div class="kv">
          <div class="r"><b>导出配置</b><span>生成一个 .txt：<b>开头是拓扑段</b>（每台设备的型号/位置、每条连线、画布注释），后面是每台设备的 <code>running-config</code>。<br />
            交作业、改完再交回来、在另一台电脑上接着做，都用它。</span></div>
          <div class="r"><b>导入配置</b><span>选一个自己导出的文件 → <b>先把设备、位置、连线、注释一并还原</b>，再把配置逐条重放回去。<br />
            也能导入任意 VRP 的 <code>current-configuration</code>：画布上有同名设备就配到那台，没有就按表头型号自动新建。</span></div>
          <div class="r"><b>报告</b><span>导入结束会弹一份报告：新建设备 / 还原连线 / 恢复注释各多少，逐台列出「18/18 条生效」，没生效的命令会带设备当时的报错原文。</span></div>
          <div class="r"><b>重复导入</b><span>不会翻倍 —— 同名设备复用、已经连好的线跳过，同一个文件导入几次都行。</span></div>
          <div class="r"><b>小技巧</b><span>只想抄某台设备的配置？把它那一段（<code>设备：xxx</code> 到下一条 <code>====</code> 之前）单独复制到命令行粘贴即可；<br />
            把文件里的 <code>@topology … @end</code> 删掉，导入时就只还原配置、不动拓扑。</span></div>
        </div>
      </div>`;
    openModal(html);
    $('mClose').onclick = closeModal;
  }
