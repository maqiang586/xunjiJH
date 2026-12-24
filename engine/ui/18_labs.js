/* 界面 · 实验预设 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 实验预设 ------------------------------ */
  function mk(key, x, y, name) {
    const d = E.Net.addDevice(key, x, y);
    d.hostname = name;
    nameSeq[d.type === 'pc' ? 'PC' : d.type === 'router' ? 'R' : 'SW'] = Math.max(
      nameSeq[d.type === 'pc' ? 'PC' : d.type === 'router' ? 'R' : 'SW'] || 0,
      parseInt(String(name).replace(/\D/g, ''), 10) || 0
    );
    return d;
  }

  function link(a, ai, b, bi) {
    const res = E.Net.addCable(a, a.ports[ai], b, b.ports[bi]);
    if (!res.ok) console.warn('连线失败：' + res.message);
    return res.ok;
  }

  function setPort(dev, idx, patch) {
    Object.assign(dev.ports[idx], patch);
  }

  function setName(dev, name) {
    dev.hostname = name;
  }

  function clearAll() {
    if (typeof UI.onClearAll === 'function') try { UI.onClearAll(); } catch (e) {} // 拓扑图库：脱离当前拓扑
    E.Net.reset();
    nameSeq = {};
    UI.tabs = [];
    UI.activeTab = null;
    UI.selDev = null;
    UI.selNote = null;
    UI.editingNote = null;
    UI.pend = null;
    UI.panX = 0;
    UI.panY = 0;
    UI.scale = 1;
    applyTransform();
    persist();
    render();
    renderConsole();
    // 拓扑清空后命令行还占着半屏、里面是已经不存在设备的会话 —— 自动收起来
    setTermOpen(false);
  }

  /* 实验分组：顺序即界面顺序，和软考考纲的章节顺序对齐。
     组内仍按难度（基础 → 进阶）排，所以「先易后难」和「按考点找」两个需求同时满足。 */
  const LAB_GROUPS = [
    { key: 'lan', name: '交换与局域网', intro: '一台交换机内部怎么隔离、怎么互通' },
    { key: 'route', name: '路由与互连', intro: '跨网段怎么走、动态路由怎么收敛' },
    { key: 'svc', name: '网络服务', intro: '地址怎么发、域名怎么解析、网页怎么发布' },
    { key: 'sec', name: '安全与访问控制', intro: '谁能过、谁能看、跨公网怎么加密' },
    { key: 'ops', name: '运维与高可用', intro: '远程管设备、网关不中断' },
    { key: 'fault', name: '排错实训', intro: '拓扑里埋了错，只给现象不给答案' },
    { key: 'site', name: '现网拓扑', intro: '从真机配置还原的拓扑，可以直接查看、排错、练习' }
  ];

  const LABS = [
    {
      id: 'vlan-basic',
      group: 'lan',
      name: 'VLAN 基础与端口划分',
      level: '基础',
      desc: '1 台交换机 + 2 台 PC。把 PC 划入同一个 VLAN，验证二层互通；再隔离到不同 VLAN，观察现象。',
      build() {
        const sw = mk('S3700', 340, 90, 'SW1');
        const p1 = mk('PC', 130, 320, 'PC1');
        const p2 = mk('PC', 570, 320, 'PC2');
        setPort(p1, 0, { ip: '192.168.10.1', mask: 24 });
        setPort(p2, 0, { ip: '192.168.10.2', mask: 24 });
        link(p1, 0, sw, 0);
        link(p2, 0, sw, 1);
        return { focus: sw };
      },
      goals: [
        '在系统视图下创建 VLAN 10 和 VLAN 20（<code>vlan batch 10 20</code>）',
        '把 E0/0/1、E0/0/2 都划入 VLAN 10（<code>port link-type access</code> + <code>port default vlan 10</code>）',
        '在 PC1 上 ping 192.168.10.2，确认同 VLAN 二层互通',
        '把 E0/0/2 改到 VLAN 20，在 PC1 上再 ping 一次，观察结果变化'
      ],
      tips: [
        '交换机端口缺省都在 VLAN 1，同一个 VLAN 内可以直接二层通信，不需要配 IP。',
        'PC 的地址用 <code>ip 192.168.10.1 24</code> 命令配置（点 PC 打开终端输入）。',
        '注意视图层级：<code>vlan 10</code> 会进入 <code>[SW1-vlan10]</code>，配完要 <code>quit</code> 回 <code>[SW1]</code> 才能敲 <code>interface</code>。想省事就用 <code>vlan batch 10 20</code>，它不进视图。'
      ]
    },
    {
      id: 'trunk',
      group: 'lan',
      name: 'Trunk 跨交换机 VLAN',
      level: '基础',
      desc: '2 台交换机通过 Trunk 互联，两台 PC 同属 VLAN 10，验证跨交换机的 VLAN 内互通。',
      build() {
        const s1 = mk('S3700', 150, 70, 'SW1');
        const s2 = mk('S3700', 540, 70, 'SW2');
        const p1 = mk('PC', 90, 330, 'PC1');
        const p2 = mk('PC', 600, 330, 'PC2');
        setPort(p1, 0, { ip: '192.168.10.1', mask: 24 });
        setPort(p2, 0, { ip: '192.168.10.2', mask: 24 });
        link(p1, 0, s1, 0);
        link(p2, 0, s2, 0);
        link(s1, 23, s2, 23); // SW1 E0/0/24 ↔ SW2 E0/0/24
        // 互联口预配为 trunk，放行 VLAN 10
        setPort(s1, 23, { mode: 'trunk', allowedVlans: [10] });
        setPort(s2, 23, { mode: 'trunk', allowedVlans: [10] });
        [s1, s2].forEach((s) => {
          if (!s.vlans.includes(10)) s.vlans.push(10);
        });
        return { focus: s1 };
      },
      goals: [
        '两台交换机都创建 VLAN 10',
        '把各自的接入口 E0/0/1 配成 access 并加入 VLAN 10',
        '确认互联口 E0/0/24 为 <code>port link-type trunk</code> 且 <code>port trunk allow-pass vlan 10</code>',
        '在 PC1 上 ping 192.168.10.2，验证跨交换机互通'
      ],
      tips: [
        'Trunk 口默认只放行 VLAN 1，必须显式 allow-pass 对应 VLAN，这是最常见的故障点。',
        '可以用 <code>display vlan 10</code> 在交换机上查看各端口属于 VLAN 10 的标记（UT / TG）。'
      ]
    },
    {
      id: 'intervlan',
      group: 'lan',
      name: '三层交换实现 VLAN 间互通',
      level: '进阶',
      desc: '1 台三层交换机 + 2 台 PC，分别属于 VLAN 10 / VLAN 20，用 Vlanif 做网关实现互通。',
      build() {
        const sw = mk('S5700', 340, 80, 'SW1');
        const p1 = mk('PC', 130, 330, 'PC1');
        const p2 = mk('PC', 570, 330, 'PC2');
        setPort(p1, 0, { ip: '192.168.10.10', mask: 24, gateway: '192.168.10.1' });
        setPort(p2, 0, { ip: '192.168.20.10', mask: 24, gateway: '192.168.20.1' });
        link(p1, 0, sw, 0);
        link(p2, 0, sw, 1);
        setPort(sw, 0, { mode: 'access', vlan: 10 });
        setPort(sw, 1, { mode: 'access', vlan: 20 });
        if (!sw.vlans.includes(10)) sw.vlans.push(10);
        if (!sw.vlans.includes(20)) sw.vlans.push(20);
        return { focus: sw };
      },
      goals: [
        '确认 VLAN 10 / VLAN 20 已存在（<code>display vlan</code>）',
        '创建 Vlanif10：<code>interface Vlanif10</code> → <code>ip address 192.168.10.1 24</code>',
        '创建 Vlanif20：<code>interface Vlanif20</code> → <code>ip address 192.168.20.1 24</code>',
        '在 PC1 上 ping 192.168.20.10，验证跨 VLAN 互通',
        '执行 <code>display ip routing-table</code>，观察直连路由'
      ],
      tips: [
        'PC 的网关必须指向对应 VLAN 的 Vlanif 地址，否则跨网段不通。',
        '三层交换机上 Vlanif 就是各 VLAN 的网关，这是「一次路由多次交换」的核心。'
      ]
    },
    {
      id: 'one-arm',
      group: 'lan',
      name: '单臂路由（Router-on-a-Stick）',
      level: '进阶',
      desc: '1 台路由器 + 1 台二层交换机：只用一条链路，在路由器侧给 VLAN 10 / VLAN 20 各建一个子接口当网关。和「三层交换」那个实验对比 —— 网关从交换机搬到了路由器。',
      build() {
        const r = mk('AR6121', 340, 70, 'R1');
        const sw = mk('S3700', 340, 250, 'SW1');
        const p1 = mk('PC', 110, 425, 'PC1');
        const p2 = mk('PC', 580, 425, 'PC2');
        setPort(p1, 0, { ip: '192.168.10.10', mask: 24, gateway: '192.168.10.254' });
        setPort(p2, 0, { ip: '192.168.20.10', mask: 24, gateway: '192.168.20.254' });
        link(p1, 0, sw, 0); // PC1 — SW1 E0/0/1
        link(p2, 0, sw, 1); // PC2 — SW1 E0/0/2
        link(sw, 2, r, 0); // SW1 E0/0/3 — R1 GE0/0/0（唯一的「单臂」链路）
        setPort(sw, 0, { mode: 'access', vlan: 10 });
        setPort(sw, 1, { mode: 'access', vlan: 20 });
        if (!sw.vlans.includes(10)) sw.vlans.push(10);
        if (!sw.vlans.includes(20)) sw.vlans.push(20);
        return { focus: r };
      },
      goals: [
        '交换机侧：<code>vlan batch 10 20</code>，E0/0/1 划 access vlan 10、E0/0/2 划 access vlan 20',
        '上联口 E0/0/3 配 trunk：<code>port link-type trunk</code> → <code>port trunk allow-pass vlan 10 20</code>',
        '路由器上建子接口：<code>interface GigabitEthernet0/0/0.10</code> → <code>dot1q termination vid 10</code> → <code>ip address 192.168.10.254 24</code> → <code>arp broadcast enable</code>',
        '再配一个 <code>GigabitEthernet0/0/0.20</code>（vid 20，地址 192.168.20.254 24）',
        '用 <code>display ip interface brief</code> 看到两个子接口，然后 PC1 ping 192.168.20.10 通了就成功'
      ],
      tips: [
        '一条物理链路承载多个 VLAN，靠的是子接口上的 <code>dot1q termination vid</code> 按标签把帧分开 —— 这就是「单臂」的来历。',
        '⚠️ <b>少配 <code>arp broadcast enable</code> 就 ping 不通</b>：子接口默认不发广播 ARP，路由器找不到目的 MAC。这是单臂路由最常踩的坑，模拟器会如实报出原因。',
        '子接口编号（.10 / .20）只是名字，真正决定属于哪个 VLAN 的是 <code>dot1q termination vid</code>；习惯上让两者一致。',
        '上联口必须是 trunk 且放行这两个 VLAN；配成 access 就只通一个 VLAN。',
        '和「三层交换」对比着看：三层交换机把网关放在 Vlanif 上，路由器只能靠子接口 —— 这就是「单臂路由」和「三层交换」的区别。'
      ]
    },
    {
      id: 'static',
      group: 'route',
      name: '静态路由实现跨网段互通',
      level: '基础',
      desc: '2 台路由器 + 2 台 PC。配置物理接口 IP 与静态路由，实现两个网段互通。',
      build() {
        const r1 = mk('AR6121', 170, 90, 'R1');
        const r2 = mk('AR6121', 530, 90, 'R2');
        const p1 = mk('PC', 80, 350, 'PC1');
        const p2 = mk('PC', 620, 350, 'PC2');
        const s1 = mk('S3700', 60, 240, 'SW1');
        const s2 = mk('S3700', 640, 240, 'SW2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        setPort(p2, 0, { ip: '192.168.2.10', mask: 24, gateway: '192.168.2.1' });
        link(p1, 0, s1, 0);
        link(p2, 0, s2, 0);
        link(s1, 1, r1, 0);
        link(s2, 1, r2, 0);
        link(r1, 1, r2, 1); // R1 GE0/0/1 ↔ R2 GE0/0/1
        // 路由器与交换机之间用 access 口，缺省 VLAN 1
        setPort(r1, 0, { ip: '192.168.1.1', mask: 24 });
        setPort(r2, 0, { ip: '192.168.2.1', mask: 24 });
        return { focus: r1 };
      },
      goals: [
        '查看 R1、R2 的接口地址：R1 GE0/0/0 = 192.168.1.1/24，R2 GE0/0/0 = 192.168.2.1/24',
        '互联口配置地址：R1 GE0/0/1 = 10.0.0.1/24，R2 GE0/0/1 = 10.0.0.2/24',
        'R1 上配置：<code>ip route-static 192.168.2.0 24 10.0.0.2</code>',
        'R2 上配置：<code>ip route-static 192.168.1.0 24 10.0.0.1</code>',
        'PC1 ping 192.168.2.10，并用 <code>tracert</code> 观察路径'
      ],
      tips: [
        '两台路由器互联口必须在同一网段，否则连直连路由都建立不起来。',
        '静态路由写法：<code>ip route-static 目标网段 掩码 下一跳地址</code>，掩码可用 24 或 255.255.255.0。'
      ]
    },
    {
      id: 'ospf',
      group: 'route',
      name: 'OSPF 单区域动态路由',
      level: '基础',
      desc: '3 台路由器组成三角拓扑，配置 OSPF 单区域，观察邻居建立与动态学习路由。',
      build() {
        const r1 = mk('AR6121', 130, 80, 'R1');
        const r2 = mk('AR6121', 530, 80, 'R2');
        const r3 = mk('AR6121', 330, 330, 'R3');
        const p1 = mk('PC', 40, 300, 'PC1');
        const p2 = mk('PC', 650, 300, 'PC2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        setPort(p2, 0, { ip: '192.168.2.10', mask: 24, gateway: '192.168.2.1' });
        link(p1, 0, r1, 0);
        link(p2, 0, r2, 0);
        link(r1, 1, r2, 1); // R1-R2 骨干
        link(r1, 3, r3, 0); // R1 GE0/0/2 - R3 GE0/0/0（LAN 电口）
        link(r2, 3, r3, 1); // R2 GE0/0/2 - R3 GE0/0/1
        setPort(r1, 0, { ip: '192.168.1.1', mask: 24 });
        setPort(r2, 0, { ip: '192.168.2.1', mask: 24 });
        return { focus: r1 };
      },
      goals: [
        '为互联口配置地址：R1-R2 用 10.0.0.0/24，R1-R3 用 10.0.1.0/24，R2-R3 用 10.0.2.0/24',
        '三台路由器都配置：<code>ospf 1 router-id x.x.x.x</code> → <code>area 0</code> → <code>network 网段 反掩码</code>',
        '用 <code>display ospf peer brief</code> 确认邻居状态为 Full',
        '用 <code>display ip routing-table</code> 观察 OSPF 学到的路由（Proto 为 OSPF）',
        'PC1 ping 192.168.2.10，并用 tracert 对比路径'
      ],
      tips: [
        'network 命令用的是反掩码（通配符掩码）：/24 对应 0.0.0.255。',
        'area 0 也可以写成 area 0.0.0.0。',
        'router-id 建议用环回口或互联口地址，三台设备不能重复。',
        'OSPF 是三层嵌套视图：<code>[R1-ospf-1]</code> 里敲 <code>area 0</code> 进入 <code>[R1-ospf-1-area-0.0.0.0]</code>，配完 <code>quit</code> 只回到 <code>[R1-ospf-1]</code>，要再 <code>quit</code> 一次才回 <code>[R1]</code>。'
      ]
    },
    {
      id: 'ospf-multi',
      group: 'route',
      name: 'OSPF 多区域（ABR 与骨干区域）',
      level: '进阶',
      desc: '3 台路由器 + 2 台 PC。R2 一脚在区域 1、一脚在区域 0，做 ABR。重点是搞清「非骨干区域为什么不能直接互通」。',
      build() {
        // 三台路由器摆成折线：R2 往下错开，两条互联线才不会被卡片挡住
        const r1 = mk('AR6121', 40, 50, 'R1');
        const r2 = mk('AR6121', 350, 205, 'R2');
        const r3 = mk('AR6121', 660, 50, 'R3');
        const p1 = mk('PC', 40, 410, 'PC1');
        const p2 = mk('PC', 660, 410, 'PC2');
        // 端口号 3 = GE0/0/2（接 PC）、4 = GE0/0/3（路由器互联），都是 RJ45
        setPort(r1, 3, { ip: '192.168.10.254', mask: 24 });
        setPort(r1, 4, { ip: '10.1.12.1', mask: 24 });
        setPort(r2, 3, { ip: '10.1.12.2', mask: 24 });
        setPort(r2, 4, { ip: '10.1.23.2', mask: 24 });
        setPort(r3, 3, { ip: '10.1.23.3', mask: 24 });
        setPort(r3, 4, { ip: '192.168.20.254', mask: 24 });
        setPort(p1, 0, { ip: '192.168.10.1', mask: 24, gateway: '192.168.10.254' });
        setPort(p2, 0, { ip: '192.168.20.1', mask: 24, gateway: '192.168.20.254' });
        link(p1, 0, r1, 3);
        link(r1, 4, r2, 3);
        link(r2, 4, r3, 3);
        link(r3, 4, p2, 0);
        return { focus: r2 };
      },
      goals: [
        '三台路由器都进 <code>ospf 1</code> 并配不同的 <code>router-id</code>（用各自的互联口地址即可）',
        'R1 只属于区域 1：<code>area 1</code> → <code>network 192.168.10.0 0.0.0.255</code> 和 <code>network 10.1.12.0 0.0.0.255</code>',
        'R2 做 ABR：<code>area 1</code> 通告 10.1.12.0，再 <b><code>area 0</code> 通告 10.1.23.0</b> —— 一边必须是骨干区域',
        'R3 属于区域 0：<code>area 0</code> → <code>network 10.1.23.0 0.0.0.255</code> 和 <code>network 192.168.20.0 0.0.0.255</code>',
        '在 R2 上 <code>display ospf peer</code>：应该看到 <b>两个邻居、分属不同区域</b>',
        'R1 上 <code>display ip routing-table</code>：192.168.20.0 应该是 OSPF 学来的；PC1 ping PC2 要通',
        '反例（这题的精华）：回 R2 把区域 0 改成区域 2（<code>undo area 0</code> 再 <code>area 2</code>），再看 PC1 ping PC2 —— 不通了，想想为什么'
      ],
      tips: [
        'ABR（区域边界路由器）= 同时连两个以上区域、并且<b>至少有一个接口在骨干区域 0</b>。它把区域 1 的网段以 Type-3 LSA 注入区域 0，反之亦然。',
        '两个<b>非骨干</b>区域之间不能直接互注 —— 真实 OSPF 要求所有非骨干区域都挂在区域 0 上。所以「区域 1 + 区域 2」的 ABR 是不合法的，路由照样传不过去。',
        '邻居建立的前提：接口同网段、<b>同区域</b>、都通告了该网段、Hello/Dead 计时器一致。区域号不同，连邻居都建不起来。',
        '区域 0 可以写 <code>area 0</code>，也可以写 <code>area 0.0.0.0</code>，两者等价。',
        '视图层级同样要注意：<code>[R2-ospf-1-area-0.0.0.0]</code> 里配完要 <code>quit</code> 回 <code>[R2-ospf-1]</code> 才能敲下一个 <code>area</code>。'
      ]
    },
    {
      id: 'rip',
      group: 'route',
      name: 'RIP 动态路由',
      level: '进阶',
      desc: '沿用「两台路由器 + 两台 PC」的拓扑，把静态路由换成一个 RIP 进程，让路由器自己学路由。',
      build() {
        const r1 = mk('AR6121', 200, 90, 'R1');
        const r2 = mk('AR6121', 520, 90, 'R2');
        const p1 = mk('PC', 80, 340, 'PC1');
        const p2 = mk('PC', 640, 340, 'PC2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        setPort(p2, 0, { ip: '192.168.2.10', mask: 24, gateway: '192.168.2.1' });
        link(p1, 0, r1, 0);
        link(p2, 0, r2, 0);
        link(r1, 1, r2, 1);
        setPort(r1, 0, { ip: '192.168.1.1', mask: 24 });
        setPort(r2, 0, { ip: '192.168.2.1', mask: 24 });
        return { focus: r1 };
      },
      goals: [
        '互联口先配地址：R1 GE0/0/1 = 10.0.0.1/24，R2 GE0/0/1 = 10.0.0.2/24',
        'R1 上：<code>rip 1</code> → <code>version 2</code> → <code>network 192.168.1.0</code> → <code>network 10.0.0.0</code>',
        'R2 上同样配一遍（network 换成 192.168.2.0 和 10.0.0.0）',
        '用 <code>display rip neighbor</code> 看到邻居，用 <code>display ip routing-table</code> 看到 Proto 为 RIP 的路由',
        'PC1 ping 192.168.2.10 —— 一条静态路由都没写，照样通'
      ],
      tips: [
        'RIP 的 <code>network</code> 只写网段时按主类网络处理（192.168.x.0 是 C 类 /24，10.x 是 A 类 /8），所以 <code>network 10.0.0.0</code> 会覆盖整个 10.0.0.0/8。',
        '也可以写成 <code>network 10.0.0.0 0.0.0.255</code>（反掩码），和 OSPF 一样。',
        '⚠️ 两端的 <code>version</code> 必须一致：RIP 缺省是 version 1，只在一端配了 version 2 就永远建不起邻居（<code>display rip neighbor</code> 会直接指出）。',
        'RIP 按跳数选路，最大 15 跳；路由表里 RIP 的优先级（Pre）是 100，静态路由是 60 —— 静态路由优先。',
        '想对比：别删 RIP，再补一条静态路由，观察 <code>display ip routing-table</code> 里同一网段会选谁。'
      ]
    },
    {
      id: 'dhcp',
      group: 'svc',
      name: 'DHCP 自动分配地址',
      level: '基础',
      desc: '路由器作为 DHCP 服务器，PC 通过 DHCP 自动获取地址，体验 ipconfig /renew。',
      build() {
        const r1 = mk('AR6121', 340, 90, 'R1');
        const sw = mk('S3700', 340, 260, 'SW1');
        const p1 = mk('PC', 160, 420, 'PC1');
        const p2 = mk('PC', 520, 420, 'PC2');
        link(r1, 0, sw, 23);
        link(p1, 0, sw, 0);
        link(p2, 0, sw, 1);
        setPort(r1, 0, { ip: '192.168.10.1', mask: 24 });
        return { focus: r1 };
      },
      goals: [
        '在 R1 上开启 DHCP：<code>dhcp enable</code>',
        '创建地址池：<code>ip pool pool1</code> → <code>network 192.168.10.0 mask 255.255.255.0</code> → <code>gateway-list 192.168.10.1</code> → <code>dns-list 8.8.8.8</code>',
        '让接口使用全局地址池：<code>interface GigabitEthernet0/0/0</code> → <code>dhcp select global</code>',
        '在 PC1 上执行 <code>ipconfig /renew</code>，检查是否拿到 192.168.10.x 地址',
        '在 R1 上执行 <code>display ip pool</code> 查看地址池使用情况',
        'PC1 ping PC2，验证自动获取地址后的互通性'
      ],
      tips: [
        'PC 需要和 DHCP 服务器在同一广播域（同一 VLAN / 同一二层网络）。',
        '如果拿不到地址，按顺序检查：dhcp enable → ip pool 配置 → 接口 dhcp select global → 链路与 VLAN。'
      ]
    },
    {
      id: 'dhcp-relay',
      group: 'svc',
      name: 'DHCP 中继（跨网段分配）',
      level: '进阶',
      desc: 'DHCP 服务器在另一个网段：由网关设备做中继，把请求转给服务器。PC 一台都还没地址。',
      build() {
        const r1 = mk('AR6121', 300, 80, 'R1');
        const r2 = mk('AR6121', 660, 80, 'R2');
        const sw = mk('S3700', 260, 260, 'SW1');
        const p1 = mk('PC', 150, 420, 'PC1');
        link(p1, 0, sw, 0);
        link(sw, 1, r1, 0);
        link(r1, 1, r2, 0);
        setPort(sw, 0, { mode: 'access', vlan: 10 });
        setPort(sw, 1, { mode: 'access', vlan: 10 });
        if (!sw.vlans.includes(10)) sw.vlans.push(10);
        // 路由器接入口是三层口：直接配网关地址，不需要 VLAN / Vlanif
        setPort(r1, 0, { ip: '192.168.10.254', mask: 24, mode: 'routed' });
        setPort(r1, 1, { ip: '10.0.0.1', mask: 24, mode: 'routed' });
        setPort(r2, 0, { ip: '10.0.0.2', mask: 24, mode: 'routed' });
        return { focus: r1 };
      },
      goals: [
        'R1：<code>dhcp enable</code> → <code>interface GigabitEthernet0/0/0</code> → <code>ip address 192.168.10.254 24</code>（路由器接入口是三层口，直接当网关）',
        '同一个接口下继续：<code>dhcp select relay</code> → <code>dhcp relay server-ip 10.0.0.2</code>',
        'R2：<code>dhcp enable</code> → <code>ip pool p10</code> → <code>network 192.168.10.0 mask 255.255.255.0</code> → <code>gateway-list 192.168.10.254</code>',
        'R2 必须有回程路由：<code>ip route-static 192.168.10.0 24 10.0.0.1</code>',
        'PC1 上敲 <code>dhcp</code>，拿到 192.168.10.x、网关 192.168.10.254 就成功'
      ],
      tips: [
        'DHCP 广播出不了路由器 —— 所以跨网段必须有人做中继，把广播变成发往服务器的单播。',
        '交换机接 PC 的口是 access vlan 10；路由器这边不感知 VLAN，直接用三层口配网关地址即可（真机路由器以太口默认就是三层口）。',
        '中继设备自己也要 <code>dhcp enable</code>，这是最容易被忽略的一步。',
        '地址池要按<b>客户端所在网段</b>配（192.168.10.0/24），不是服务器自己的网段。',
        '服务器还得有回程路由，否则请求能到、回应回不来 —— 模拟器会在回显里直接提示。',
        '地址池漏了 <code>gateway-list</code>，PC 拿到地址也没有网关，跨网段照样不通。'
      ]
    },
    {
      id: 'acl',
      group: 'sec',
      name: 'ACL 访问控制',
      level: '进阶',
      desc: '1 台三层交换机 + 3 台 PC（VLAN 10 / 20 / 30）。用高级 ACL 禁止 VLAN 10 访问 VLAN 20，但仍允许访问 VLAN 30。',
      build() {
        const sw = mk('S5700', 340, 70, 'SW1');
        const p1 = mk('PC', 70, 340, 'PC1');
        const p2 = mk('PC', 340, 340, 'PC2');
        const p3 = mk('PC', 610, 340, 'PC3');
        setPort(p1, 0, { ip: '192.168.10.10', mask: 24, gateway: '192.168.10.1' });
        setPort(p2, 0, { ip: '192.168.20.10', mask: 24, gateway: '192.168.20.1' });
        setPort(p3, 0, { ip: '192.168.30.10', mask: 24, gateway: '192.168.30.1' });
        link(p1, 0, sw, 0);
        link(p2, 0, sw, 1);
        link(p3, 0, sw, 2);
        setPort(sw, 0, { mode: 'access', vlan: 10 });
        setPort(sw, 1, { mode: 'access', vlan: 20 });
        setPort(sw, 2, { mode: 'access', vlan: 30 });
        [10, 20, 30].forEach((v) => {
          if (!sw.vlans.includes(v)) sw.vlans.push(v);
        });
        // VLAN 与三层网关已经配好，本实验的重点是 ACL
        [[10, '192.168.10.1'], [20, '192.168.20.1'], [30, '192.168.30.1']].forEach(([v, ip]) => {
          sw.vlanifs.push({ vlanId: v, enabled: true, ip, mask: 24, desc: '', dhcpSelect: false });
        });
        return { focus: sw };
      },
      goals: [
        '先在 PC1 上 <code>ping 192.168.20.10</code> 和 <code>ping 192.168.30.10</code>，确认两条路现在都通',
        '创建高级 ACL：<code>acl number 3000</code> → <code>rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255</code>',
        '补一条放行规则：<code>rule 10 permit ip</code>（否则 ACL 末尾的缺省规则会把其余流量全部丢掉）',
        '在 VLAN 网关上下发：<code>interface Vlanif10</code> → <code>traffic-filter inbound acl 3000</code>',
        '回到 PC1 再 ping 一次：192.168.20.10 应该不通了，192.168.30.10 仍然通',
        '在交换机上 <code>display acl 3000</code> 查看规则与它被应用在哪个接口'
      ],
      tips: [
        'ACL 是「匹配即停」：从上往下逐条比对，命中第一条就按它的 permit / deny 处理，所以放行规则要写在拒绝规则后面。',
        'ACL 末尾有一条隐含的「拒绝所有」，只要包没命中任何 permit 就会被丢弃 —— 这就是为什么只写 deny 规则会让网络整体瘫痪。',
        '高级 ACL 用 3000-3999，可以同时匹配源和目的地址；基本 ACL 用 2000-2999，只能匹配源地址。',
        'ACL 本身只是一张规则表，必须被 traffic-filter（或 nat outbound）引用后才真正生效。',
        '绑定在 Vlanif 上过滤的是该 VLAN 主机进出三层的流量；绑定在物理口上只过滤从那个口进来的流量。'
      ]
    },
    {
      id: 'nat',
      group: 'sec',
      name: 'NAT 网络地址转换',
      level: '进阶',
      desc: '内网 PC + 出口路由器 + 模拟 ISP。用 Easy IP 让私网主机借用出口公网地址访问 Internet。',
      build() {
        const p1 = mk('PC', 70, 340, 'PC1');
        const r1 = mk('AR6121', 300, 110, 'R1');
        const r2 = mk('AR6121', 600, 110, 'R2');
        const p2 = mk('PC', 800, 340, 'PC2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        setPort(p2, 0, { ip: '8.8.8.2', mask: 24, gateway: '8.8.8.1' });
        link(p1, 0, r1, 0);
        link(r1, 1, r2, 0);
        link(r2, 1, p2, 0);
        setPort(r1, 0, { ip: '192.168.1.1', mask: 24 });
        setPort(r1, 1, { ip: '200.1.1.1', mask: 24 });
        setPort(r2, 0, { ip: '200.1.1.2', mask: 24 });
        setPort(r2, 1, { ip: '8.8.8.1', mask: 24 });
        return { focus: r1 };
      },
      goals: [
        '确认接口地址：R1 的 GE0/0/0 = 192.168.1.1/24（内网网关），GE0/0/1 = 200.1.1.1/24（公网出口）',
        '在 R1 上配置默认路由指向 ISP：<code>ip route-static 0.0.0.0 0 200.1.1.2</code>',
        '先在 PC1 上 <code>ping 8.8.8.2</code>，看提示 —— 私网地址直接出公网会被丢弃',
        '创建 ACL 指定需要转换的内网流量：<code>acl number 2000</code> → <code>rule 5 permit source 192.168.1.0 0.0.0.255</code>',
        '在出口接口启用 Easy IP：<code>interface GigabitEthernet0/0/1</code> → <code>nat outbound 2000</code>',
        '再 ping 一次 8.8.8.2，应该通了；然后在 R1 上 <code>display nat session all</code> 查看地址转换表项'
      ],
      tips: [
        '私网地址（10./172.16-31./192.168.）在公网上不可路由，所以出公网前必须做 NAT 转换 —— 转换后源地址变成出口的公网地址。',
        'Easy IP 直接借用出口接口的地址做转换，是家庭宽带和小型企业最常见的做法；也可以用 <code>nat address-group</code> 指定公网地址池。',
        'NAT 里的 ACL 和过滤用的 ACL 作用不同：它只是「挑选哪些流量需要转换」，没匹配到的流量不做转换。',
        'R2 模拟运营商设备，它上面不需要、也不应该有到 192.168.1.0/24 的路由 —— 这正是 NAT 要解决的问题。',
        '转换结果会记录在会话表里，<code>display nat session all</code> 能看到「内网地址:端口 → 公网地址:端口」。'
      ]
    },
    {
      id: 'nat-server',
      group: 'sec',
      name: 'NAT Server（内网服务器对外发布）',
      level: '进阶',
      desc: '公网用户访问一个公网地址，被 NAT 设备转到内网服务器 —— 和 NAT outbound 的方向正好相反。',
      build() {
        const pub = mk('PC', 90, 90, 'PubPC');
        const r2 = mk('AR6121', 330, 90, 'R2');
        const r1 = mk('AR6121', 600, 90, 'R1');
        const sw = mk('S3700', 620, 300, 'SW1');
        const srv = mk('PC', 620, 450, 'Server');
        link(pub, 0, r2, 0);
        link(r2, 1, r1, 1);
        link(r1, 0, sw, 0);
        link(sw, 1, srv, 0);
        setPort(pub, 0, { ip: '200.1.1.100', mask: 24, gateway: '200.1.1.1' });
        setPort(srv, 0, { ip: '192.168.10.10', mask: 24, gateway: '192.168.10.254' });
        setPort(r2, 0, { ip: '200.1.1.1', mask: 24, mode: 'routed' });
        setPort(r2, 1, { ip: '100.1.1.1', mask: 24, mode: 'routed' });
        setPort(r1, 1, { ip: '100.1.1.2', mask: 24, mode: 'routed' });
        setPort(r1, 0, { ip: '192.168.10.254', mask: 24, mode: 'routed' });
        setPort(sw, 0, { mode: 'access', vlan: 10 });
        setPort(sw, 1, { mode: 'access', vlan: 10 });
        if (!sw.vlans.includes(10)) sw.vlans.push(10);
        return { focus: r1 };
      },
      goals: [
        '先验证：PubPC 上 <code>ping 100.1.1.2</code> 通（那是 R1 的公网口地址，只能 ping 到 R1 自己）',
        'R1：<code>interface GigabitEthernet0/0/1</code> → <code>nat server global 100.1.1.2 inside 192.168.10.10</code>',
        '端口映射写法：<code>nat server protocol tcp global 100.1.1.2 8080 inside 192.168.10.10 80</code>',
        'PubPC 再 <code>ping 100.1.1.2</code> —— 这次报文被打到内网服务器 192.168.10.10',
        'R1 上 <code>display nat server</code> 看映射表，<code>display nat session all</code> 看会话（标 * 的是入向）'
      ],
      tips: [
        'NAT outbound 解决「内网出去」，NAT Server 解决「外网进来」，两个方向不要混。',
        'global 地址一般就用公网口地址；用别的地址时，外部要能路由到它。',
        '报文到了 NAT 设备后<b>目的地址被改写</b>成 inside 地址，所以 R1 要有一条到内网的路由（这里是直连）。',
        '内网服务器不需要配公网地址，也不需要默认路由指向公网 —— 这就是 NAT 的好处。',
        '真机上还要注意安全策略放行；模拟器只做地址转换这一层。'
      ]
    },
    {
      id: 'mgmt',
      group: 'ops',
      name: '设备远程管理（Telnet + AAA）',
      level: '进阶',
      desc: '开 Telnet 服务、建本地用户、VTY 认证，然后从另一台设备远程登进来。',
      build() {
        const r1 = mk('AR6121', 250, 110, 'R1');
        const r2 = mk('AR6121', 600, 110, 'R2');
        link(r2, 1, r1, 1);
        setPort(r1, 1, { ip: '10.0.0.1', mask: 24, mode: 'routed' });
        setPort(r2, 1, { ip: '10.0.0.2', mask: 24, mode: 'routed' });
        return { focus: r1 };
      },
      goals: [
        'R1：<code>telnet server enable</code>（V200 之后默认是关闭的）',
        'R1：<code>aaa</code> → <code>local-user admin password irreversible-cipher Huawei@123</code> → <code>local-user admin privilege level 15</code> → <code>local-user admin service-type telnet</code>',
        'R1：<code>user-interface vty 0 4</code> → <code>authentication-mode aaa</code>',
        'R2：<code>telnet 10.0.0.1</code>，输入用户名 admin、密码 Huawei@123',
        '登录成功后终端会切到 R1 —— 敲 <code>display ip interface brief</code> 确认自己在谁身上'
      ],
      tips: [
        '三个地方要对上：<code>authentication-mode aaa</code>、<code>local-user</code> 里配了密码、<code>service-type</code> 允许 telnet。缺一个就登不进去。',
        '只做 <code>telnet server enable</code> 而 VTY 还是缺省的 <code>none</code>，谁都能直接进 —— 生产环境不允许这样。',
        '<code>protocol inbound ssh</code> 可以把 Telnet 关掉，只留 SSH（真机上 SSH 还要生成本地密钥对）。',
        '本地用户密码建议用 <code>irreversible-cipher</code>（不可逆加密），<code>simple</code> 是明文。',
        '登录失败时模拟器会直接告诉你卡在哪一步：没开服务、协议不允许、还是用户名/密码不对。'
      ]
    },
    {
      id: 'ipv6',
      group: 'route',
      name: 'IPv6 基础',
      level: '进阶',
      desc: '两台路由器 + 两台 PC，配 IPv6 地址和静态路由，让 IPv6 网段互通。',
      build() {
        const p1 = mk('PC', 90, 400, 'PC1');
        const r1 = mk('AR6121', 250, 110, 'R1');
        const r2 = mk('AR6121', 570, 110, 'R2');
        const p2 = mk('PC', 730, 400, 'PC2');
        link(p1, 0, r1, 0);
        link(r1, 1, r2, 1);
        link(r2, 0, p2, 0);
        setPort(p1, 0, { ipv6: { addr: '2001:db8:1::10', prefix: 64, gw: '2001:db8:1::1' } });
        setPort(p2, 0, { ipv6: { addr: '2001:db8:2::10', prefix: 64, gw: '2001:db8:2::1' } });
        return { focus: r1 };
      },
      goals: [
        'R1 和 R2 都要先在系统视图执行 <code>ipv6</code>（全局开启）',
        'R1：GE0/0/0 <code>ipv6 address 2001:db8:1::1 64</code>；GE0/0/1 <code>ipv6 address 2001:db8:12::1 64</code>',
        'R2：GE0/0/0 <code>ipv6 address 2001:db8:2::1 64</code>；GE0/0/1 <code>ipv6 address 2001:db8:12::2 64</code>',
        'R1：<code>ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2</code>',
        'R2：<code>ipv6 route-static 2001:db8:1:: 64 2001:db8:12::1</code>',
        'PC1：<code>ping ipv6 2001:db8:2::10</code>，通了就成功；<code>display ipv6 neighbors</code> 看邻居'
      ],
      tips: [
        'PC 的 IPv6 地址已经预置好（网关指向路由器接口），重点在路由器和路由上。',
        '⚠️ <b>忘了 <code>ipv6</code> 全局开关就白配</b>：接口下<code>ipv6 address</code> 不会报错，但地址不生效 —— 这是 IPv6 最常见的坑。',
        'IPv6 没有 ARP，改用 ND（邻居发现），对应命令是 <code>display ipv6 neighbors</code>。',
        '静态路由写的是<b>前缀长度</b>（64），不是掩码；下一跳必须写，不能只写出接口。',
        '一台设备可以同时跑 IPv4 和 IPv6（双栈），两套地址、两套路由表互不干扰。'
      ]
    },
    {
      id: 'srv-dns',
      group: 'svc',
      name: '服务器发布（DNS + NAT Server）',
      level: '进阶',
      desc: '内网服务器开 DNS 与 HTTP：内网 PC 用域名访问，外网通过 NAT Server 从公网访问同一个网站。',
      build() {
        const sw = mk('S3700', 60, 120, 'SW1');
        const r1 = mk('AR6121', 420, 120, 'R1');
        const srv = mk('Server', 40, 400, 'SRV1');
        const p1 = mk('PC', 240, 400, 'PC1');
        const p2 = mk('PC', 580, 400, 'PC2');
        setPort(srv, 0, { ip: '192.168.1.100', mask: 24, gateway: '192.168.1.254' });
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.254' });
        setPort(p2, 0, { ip: '200.1.1.10', mask: 24, gateway: '200.1.1.1' });
        setPort(r1, 3, { ip: '192.168.1.254', mask: 24 }); // GE0/0/2 连内网交换机
        setPort(r1, 0, { ip: '200.1.1.1', mask: 24 }); // GE0/0/0 连公网 PC2
        link(srv, 0, sw, 0);
        link(p1, 0, sw, 1);
        link(sw, 24, r1, 3); // 交换机上行口 GE0/0/1（第 25 个口）
        link(r1, 0, p2, 0);
        return { focus: srv };
      },
      goals: [
        '服务器 SRV1：<code>http server enable</code>，<code>dns server enable</code>',
        '服务器加一条解析记录：<code>dns add www.lab.cn 192.168.1.100</code>',
        'PC1：<code>dns 192.168.1.100</code>，然后 <code>ping www.lab.cn</code> —— 应该能通',
        'R1：<code>nat server protocol tcp global 200.1.1.1 80 inside 192.168.1.100 80</code>',
        'PC2：<code>http get 200.1.1.1</code> —— 从公网访问内网网站，应该能看到页面'
      ],
      tips: [
        '服务器就是「带服务的 PC」：<code>ip</code> / <code>ping</code> 这些命令和 PC 完全一样，只是多了三个服务开关。',
        'DNS 解析在本模拟器里是「直接问 DNS 服务器设备」，不经过报文转发 —— 重点在<b>配了哪台 DNS、记录怎么写</b>。',
        'NAT Server 是<b>入向</b>映射：外网访问 200.1.1.1 的 80 端口，被转到内网服务器的 80。这和 <code>nat outbound</code>（出向）方向相反。',
        '外网 PC2 的网关必须指向 R1 的公网口，否则回程出不去 —— 这是「配了 NAT Server 还是访问不了」最常见的原因。'
      ]
    },
    {
      id: 'fw-policy',
      group: 'sec',
      name: '防火墙安全策略',
      level: '进阶',
      desc: '一台 USG6000V 夹在两台 PC 之间：先配接口和区域，观察「默认全部拒绝」，再加策略放行。',
      build() {
        // 两台 PC 放在防火墙下方：端口都在卡片底边，竖着的连线不会横穿卡片
        const p1 = mk('PC', 110, 330, 'PC1');
        const fw = mk('USG6000V', 360, 110, 'FW1');
        const p2 = mk('PC', 620, 330, 'PC2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.254' });
        setPort(p2, 0, { ip: '10.1.1.10', mask: 24, gateway: '10.1.1.254' });
        link(p1, 0, fw, 1); // GE1/0/1 —— 规划放进 trust
        link(p2, 0, fw, 0); // GE1/0/0 —— 规划放进 untrust
        return { focus: fw };
      },
      goals: [
        '防火墙接口配地址：<code>interface GigabitEthernet1/0/1</code> → <code>ip address 192.168.1.254 24</code>；<code>GigabitEthernet1/0/0</code> → <code>ip address 10.1.1.254 24</code>',
        '把接口加入区域：<code>firewall zone trust</code> → <code>add interface GigabitEthernet1/0/1</code>；<code>firewall zone untrust</code> → <code>add interface GigabitEthernet1/0/0</code>',
        '先别加策略，PC1 上 <code>ping 10.1.1.10</code> —— <b>不通</b>，看提示确认是被缺省策略 deny 掉的',
        '进 <code>security-policy</code> → <code>rule name allow-icmp</code> → <code>source-zone trust</code> / <code>destination-zone untrust</code> / <code>service icmp</code> / <code>action permit</code>',
        'PC1 再 ping 一次 —— 通了；在防火墙上 <code>display firewall session table</code> 看会话',
        '把 action 改成 <code>deny</code> 再试，观察会话和 ping 的变化'
      ],
      tips: [
        '防火墙和路由器最大的区别：<b>区域间默认策略是 deny</b>。交换机 / 路由器的 ACL 是「不写就放行」，防火墙反过来 —— 不写策略就什么都不通。',
        '接口<b>必须先加入安全区域</b>，否则报文直接丢弃。这一步漏了，后面配什么都没用。',
        'local 区是防火墙自己（管理地址），访问它不受安全策略限制 —— 所以 ping 防火墙接口能通，不代表业务放行。',
        '策略自上而下匹配，命中第一条就停；顺序写错会出现「明明 permit 了还是不通」。',
        '防火墙接口是三层口，和路由器一样直接配 IP，不用 <code>portswitch</code>。'
      ]
    },
    {
      id: 'vrrp',
      group: 'ops',
      name: 'VRRP 网关冗余',
      level: '进阶',
      desc: '两台路由器共用一个虚拟网关 192.168.1.254：Master 承载流量，Master 失效后 Backup 自动接管。',
      build() {
        // 端口都在卡片底边：上联设备放上方、下联设备放下方偏左，连线才不会横穿卡片
        const r1 = mk('AR6121', 450, 60, 'R1');
        const r3 = mk('AR6121', 900, 60, 'R3');
        const r2 = mk('AR6121', 450, 260, 'R2');
        const sw = mk('S3700', 60, 300, 'SW1');
        const pc1 = mk('PC', 60, 480, 'PC1');
        setPort(pc1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.254' });
        link(pc1, 0, sw, 0);
        link(sw, 1, r1, 3); // R1 的 GE0/0/2
        link(sw, 2, r2, 3); // R2 的 GE0/0/2
        link(r1, 0, r3, 0);
        link(r2, 0, r3, 1);
        return { focus: r1 };
      },
      goals: [
        'R1：<code>interface GigabitEthernet0/0/2</code> → <code>ip address 192.168.1.1 24</code>；<code>GigabitEthernet0/0/0</code> → <code>ip address 10.0.0.1 24</code>',
        'R2：<code>GigabitEthernet0/0/2</code> → <code>ip address 192.168.1.2 24</code>；<code>GigabitEthernet0/0/0</code> → <code>ip address 10.0.1.2 24</code>',
        'R3：<code>GigabitEthernet0/0/0</code> → <code>ip address 10.0.0.3 24</code>；<code>GigabitEthernet0/0/1</code> → <code>ip address 10.0.1.3 24</code>（同一台设备两个接口不能在同一网段，真机会报 address conflicts）',
        'R1 在 GE0/0/2 上配 VRRP：<code>vrrp vrid 1 virtual-ip 192.168.1.254</code>，再 <code>vrrp vrid 1 priority 120</code>',
        'R2 在 GE0/0/2 上配同一个虚拟 IP（优先级用默认 100）',
        'PC1 上 <code>ping 10.0.0.3</code> 应该能通；<code>display vrrp brief</code> 看谁是 Master',
        '把 R1 的 GE0/0/2 <code>shutdown</code>，再 <code>display vrrp brief</code>，看 R2 接管后 ping 是否还通'
      ],
      tips: [
        'VRRP 让两台（或多台）路由器<b>共用一个虚拟 IP</b> 当网关：主机网关只填这个虚拟地址，不用关心背后是谁在转发。',
        '<b>Master 选举</b>：先比优先级（默认 100，大的赢），相同再比接口 IP（大的赢）。把 R1 设成 120 就是让它稳定当 Master。',
        'Master 每 1 秒发一次 VRRP 通告；Backup 连续 3 个周期收不到就认为 Master 失效，自己接管 —— 这就是「网关秒级切换」的来源。',
        'Master 应答虚拟 IP 的 ARP，Backup <b>不应答</b>，所以主机永远只会把包发给当前 Master。',
        '真机还能用 <code>vrrp vrid 1 track interface GigabitEthernet0/0/0 reduced 30</code> 跟踪上行口：上行断了自动降优先级让 Backup 接管，否则会出现「Master 还在、但出不去」的黑洞。',
        '两台路由器的 vrid 和虚拟 IP 必须完全一致，否则它们根本不在同一个组里。'
      ]
    },
    {
      id: 'linux-srv',
      group: 'svc',
      name: 'Linux 服务器（DNS + Apache）',
      level: '进阶',
      desc: '用 Linux 的真实命令发布网站：systemctl 启服务、改 zone 文件加记录、cat 看配置文件，再用域名访问。',
      build() {
        // 端口都在卡片底边：交换机在上，两台主机分列左右下方，连线不横穿卡片
        const sw = mk('S3700', 300, 100, 'SW1');
        const srv = mk('Server', 60, 300, 'SRV1');
        const pc = mk('PC', 560, 300, 'PC1');
        srv.os = 'linux'; // 这台是 Linux 服务器
        setPort(srv, 0, { ip: '192.168.1.100', mask: 24, gateway: '192.168.1.1' });
        setPort(pc, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        link(srv, 0, sw, 0);
        link(pc, 0, sw, 1);
        return { focus: srv };
      },
      goals: [
        '先在 SRV1 上摸清文件：<code>ls /etc</code> → <code>cd /etc/httpd/conf</code> → <code>cat httpd.conf</code>（真机也是先找文件）',
        '<code>systemctl start named</code> 启动 DNS、<code>systemctl start httpd</code> 启动 Web',
        '改区域文件：<code>vi /var/named/lab.cn.zone</code>，用 <code>:a www IN A 192.168.1.100</code> 加记录（或用 <code>:%s/旧IP/新IP/</code> 改），然后 <code>:wq</code>',
        '<code>systemctl restart named</code> 让新记录生效 —— <b>改完不重启等于没改</b>',
        'PC1：<code>dns 192.168.1.100</code> 配置 DNS，然后 <code>ping www.lab.cn</code>',
        '<code>http get www.lab.cn</code> 访问网页；SRV1 上 <code>ps aux</code> / <code>netstat -tunlp</code> 确认进程与 53/80 端口',
        '进阶：<code>vi /etc/httpd/conf/httpd.conf</code> 把 DocumentRoot 改成 <code>/var/www/lab</code>，restart 后再访问，看页面变了'
      ],
      tips: [
        'Linux 下的服务用 <b>systemctl</b> 管：start / stop / restart / status / enable（enable 是开机自启，不等于立刻启动）。',
        'DNS 用 <b>bind</b>，服务名 <code>named</code>；网页用 <b>Apache</b>，服务名 <code>httpd</code>；FTP 是 <code>vsftpd</code>；Windows 共享是 <code>samba</code>。',
        'zone 文件里三样东西必须对：<b>SOA</b>（授权信息）、<b>NS</b>（谁是权威服务器）、<b>A 记录</b>（域名 → IP）。',
        '改完配置要 <code>systemctl restart named</code> 才生效 —— 只改文件不重启是新手最常犯的错。',
        'Windows 服务器是另一套：<code>net start w3svc</code>、<code>dnscmd /recordadd</code>、<code>ipconfig</code>。在这台机器上敲 <code>os windows</code> 可以切过去对比。',
        '本模拟器用 <code>echo ... &gt;&gt; zone文件</code> 代替 vi 编辑器，语法与真实 zone 文件一致，省掉编辑器操作。'
      ]
    },
    {
      id: 'ipsec',
      group: 'sec',
      name: 'IPsec VPN 站点互联',
      level: '进阶',
      desc: '两个私网隔着公网互连：用 IPsec 隧道把 192.168.1.0/24 和 192.168.2.0/24 打通，报文在公网上是加密的。',
      build() {
        // 一排横向排开（端口都在底边，同高的设备之间连线是水平直线，不会穿卡片）
        const sw1 = mk('S3700', 30, 120, 'SW1');
        const r1 = mk('AR6121', 320, 120, 'R1');
        const r2 = mk('AR6121', 620, 120, 'R2');
        const sw2 = mk('S3700', 920, 120, 'SW2');
        const pc1 = mk('PC', 30, 320, 'PC1');
        const pc2 = mk('PC', 920, 320, 'PC2');
        setPort(pc1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        setPort(pc2, 0, { ip: '192.168.2.10', mask: 24, gateway: '192.168.2.1' });
        link(pc1, 0, sw1, 0);
        link(sw1, 1, r1, 3); // R1 GE0/0/2
        link(r1, 0, r2, 0); // 公网段 200.1.1.0/24
        link(r2, 3, sw2, 0); // R2 GE0/0/2
        link(pc2, 0, sw2, 1);
        return { focus: r1 };
      },
      goals: [
        'R1：<code>GigabitEthernet0/0/2</code> → <code>ip address 192.168.1.1 24</code>；<code>GigabitEthernet0/0/0</code> → <code>ip address 200.1.1.1 24</code>',
        'R2：<code>GigabitEthernet0/0/2</code> → <code>ip address 192.168.2.1 24</code>；<code>GigabitEthernet0/0/0</code> → <code>ip address 200.1.1.2 24</code>',
        '先通路由：R1 <code>ip route-static 192.168.2.0 24 200.1.1.2</code>；R2 <code>ip route-static 192.168.1.0 24 200.1.1.1</code>',
        'R1 定义感兴趣流：<code>acl number 3000</code> → <code>rule permit ip source 192.168.1.0 0.0.0.255 destination 192.168.2.0 0.0.0.255</code>（R2 写反方向）',
        'R1 配提议与对端：<code>ipsec proposal prop1</code>（可改 <code>esp encryption-algorithm aes-256</code>）；<code>ike peer peer1 v2</code> → <code>pre-shared-key cipher Huawei@123</code> → <code>remote-address 200.1.1.2</code>',
        'R1 配策略并应用：<code>ipsec policy p1 10 isakmp</code> → <code>security acl 3000</code> / <code>ike-peer peer1</code> / <code>proposal prop1</code>；再到 <code>GigabitEthernet0/0/0</code> 执行 <code>ipsec policy p1</code>',
        'R2 用同样顺序配一遍（remote-address 指向 200.1.1.1，ACL 写 192.168.2.0 → 192.168.1.0）',
        'PC1 <code>ping 192.168.2.10</code> 通之后，在 R1 上 <code>display ipsec sa</code> 看建立的隧道'
      ],
      tips: [
        'IPsec 只负责<b>加密</b>，路由还是要单独配 —— 两端都要有到对端私网的静态路由，少一边就不通。',
        '<b>感兴趣流</b>就是 ACL 里 permit 的那几条：只有匹配的报文才进隧道，其它照常明文转发。两端 ACL 必须<b>互为反向</b>，写错了隧道建不起来。',
        '<code>remote-address</code> 填的是<b>对端公网口地址</b>，不是对端私网网关 —— 这是最常见的错误。',
        '两端 <code>pre-shared-key</code> 必须完全一致，否则 IKE 第一阶段就失败。',
        'IPsec 的加密发生在 NAT <b>之前</b>：隧道里传的是原始私网地址，被 NAT 改写就对不上了（真实网络里这叫「IPsec 与 NAT 冲突」，需要 NAT 穿越）。',
        '<b>隧道模式 vs 传输模式</b>：站点到站点用隧道模式（整个 IP 包加密后套新 IP 头）；传输模式只加密载荷，用于主机到主机。',
        '<code>display ipsec sa</code> 没有输出？先 ping 一下对端网段触发协商，再检查两端 ACL 是否对称、密钥是否一致。'
      ]
    },
    {
      id: 'fault-trunk',
      group: 'fault',
      name: 'Trunk 没放行 VLAN',
      level: '排错',
      desc: '两台交换机之间的 trunk 只放行了 VLAN 10 —— 新部门在 VLAN 20，同一个网段跨交换机就是不通。',
      build() {
        const sw1 = mk('S3700', 60, 100, 'SW1');
        const sw2 = mk('S3700', 460, 100, 'SW2');
        const p1 = mk('PC', 60, 320, 'PC1');
        const p2 = mk('PC', 460, 320, 'PC2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24 });
        setPort(p2, 0, { ip: '192.168.1.20', mask: 24 });
        link(p1, 0, sw1, 0);
        link(sw2, 0, p2, 0);
        link(sw1, 24, sw2, 24); // GE0/0/1 互联
        // 预置：VLAN 都建了、接入口也对，只有 trunk 少放行一个 VLAN
        for (const sw of [sw1, sw2]) {
          E.execute(sw, 'system-view');
          E.execute(sw, 'vlan batch 10 20');
          E.execute(sw, 'interface Ethernet0/0/1');
          E.execute(sw, 'port link-type access');
          // 两台 PC 都在 VLAN 20（同网段同 VLAN），只差 trunk 没放行 —— 否则同网段不同 VLAN 本来就不通
          E.execute(sw, 'port default vlan 20');
          E.execute(sw, 'quit');
          E.execute(sw, 'interface GigabitEthernet0/0/1');
          E.execute(sw, 'port link-type trunk');
          E.execute(sw, 'port trunk allow-pass vlan 10');
          E.execute(sw, 'quit');
          E.execute(sw, 'quit');
          E.resetCli(sw);
        }
        return { focus: sw1 };
      },
      goals: [
        'PC1 上 <code>ping 192.168.1.20</code> —— 不通。先别改配置，想想为什么两个同网段的主机不通',
        'SW1 上 <code>display vlan</code> 看 VLAN 10 / 20 的端口归属是否正确',
        'SW1 上 <code>display interface GigabitEthernet0/0/1</code>，看 trunk 放行了哪些 VLAN',
        '改好 SW1 和 SW2 两端，再 ping —— 应该通'
      ],
      tips: [
        'trunk 链路默认只放行 VLAN 1，新建的 VLAN 必须显式 <code>port trunk allow-pass vlan 20</code>。',
        '<b>两端都要放行</b>，只改一端照样不通 —— 这是最常见的漏改。',
        '排查顺序：端口是否 up → VLAN 是否存在 → 接入口归属 → trunk 放行列表。'
      ]
    },
    {
      id: 'fault-arp',
      group: 'fault',
      name: '单臂路由缺一条命令',
      level: '排错',
      desc: '路由器单臂路由配好了子接口和地址，但两台 PC 都 ping 不通网关。差的那条命令很容易漏。',
      build() {
        const sw = mk('S3700', 200, 100, 'SW1');
        const r1 = mk('AR6121', 200, 320, 'R1');
        const p1 = mk('PC', 40, 320, 'PC1');
        const p2 = mk('PC', 400, 320, 'PC2');
        setPort(p1, 0, { ip: '192.168.10.10', mask: 24, gateway: '192.168.10.254' });
        setPort(p2, 0, { ip: '192.168.20.10', mask: 24, gateway: '192.168.20.254' });
        link(p1, 0, sw, 0);
        link(p2, 0, sw, 1);
        link(sw, 24, r1, 3); // R1 GE0/0/2 接交换机
        // 预置：只差 arp broadcast enable
        E.execute(r1, 'system-view');
        E.execute(r1, 'interface GigabitEthernet0/0/2.10');
        E.execute(r1, 'dot1q termination vid 10');
        E.execute(r1, 'ip address 192.168.10.254 24');
        E.execute(r1, 'quit');
        E.execute(r1, 'interface GigabitEthernet0/0/2.20');
        E.execute(r1, 'dot1q termination vid 20');
        E.execute(r1, 'ip address 192.168.20.254 24');
        E.execute(r1, 'quit');
        E.execute(r1, 'quit');
        E.resetCli(r1);
        E.execute(sw, 'system-view');
        E.execute(sw, 'vlan batch 10 20');
        E.execute(sw, 'interface Ethernet0/0/1');
        E.execute(sw, 'port link-type access');
        E.execute(sw, 'port default vlan 10');
        E.execute(sw, 'quit');
        E.execute(sw, 'interface Ethernet0/0/2');
        E.execute(sw, 'port link-type access');
        E.execute(sw, 'port default vlan 20');
        E.execute(sw, 'quit');
        E.execute(sw, 'interface GigabitEthernet0/0/1');
        E.execute(sw, 'port link-type trunk');
        E.execute(sw, 'port trunk allow-pass vlan 10 20');
        E.execute(sw, 'quit');
        E.execute(sw, 'quit');
        E.resetCli(sw);
        return { focus: r1 };
      },
      goals: [
        'PC1 上 <code>ping 192.168.10.254</code>（网关）是<b>通</b>的 —— 别急着下结论',
        '再 <code>ping 192.168.20.10</code>（另一个网段的 PC2）—— 这次不通，提示指向子接口',
        'R1 上 <code>display ip interface brief</code> 确认两个子接口的地址与状态',
        'R1 上 <code>display current-configuration interface GigabitEthernet0/0/2.10</code>，对比「配了什么、缺了什么」',
        '补齐后两处都要通'
      ],
      tips: [
        '子接口有两个硬性前提：<code>dot1q termination vid</code> 脱 VLAN 标签，<code>arp broadcast enable</code> 才能发广播 ARP。',
        '少 <code>arp broadcast enable</code> 时，三层接口看着是 up 的、地址也在，但 ARP 发不出去 —— 这是单臂路由最经典的坑。',
        '上联交换机的 trunk 要放行对应的所有 VLAN。'
      ]
    },
    {
      id: 'fault-acl',
      group: 'fault',
      name: 'ACL 把所有人都拦了',
      level: '排错',
      desc: '本来只想禁止一台 PC 访问服务器，结果全公司都访问不了。看看那条规则到底写了什么。',
      build() {
        const sw = mk('S3700', 120, 100, 'SW1');
        const r1 = mk('AR6121', 380, 100, 'R1');
        const p1 = mk('PC', 60, 320, 'PC1');
        const p2 = mk('PC', 240, 320, 'PC2');
        const srv = mk('Server', 520, 320, 'SRV1');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        setPort(p2, 0, { ip: '192.168.1.20', mask: 24, gateway: '192.168.1.1' });
        setPort(srv, 0, { ip: '192.168.2.100', mask: 24, gateway: '192.168.2.1' });
        link(p1, 0, sw, 0);
        link(p2, 0, sw, 1);
        link(sw, 24, r1, 3);
        link(r1, 0, srv, 0);
        // 预置：ACL 3000 第一条写成了 deny ip（把所有人都拦了），并且已经绑在出接口
        E.execute(r1, 'system-view');
        E.execute(r1, 'interface GigabitEthernet0/0/2');
        E.execute(r1, 'ip address 192.168.1.1 24');
        E.execute(r1, 'quit');
        E.execute(r1, 'interface GigabitEthernet0/0/0');
        E.execute(r1, 'ip address 192.168.2.1 24');
        E.execute(r1, 'quit');
        E.execute(r1, 'acl number 3000');
        E.execute(r1, 'rule 5 deny ip');
        E.execute(r1, 'rule 10 permit ip');
        E.execute(r1, 'quit');
        E.execute(r1, 'interface GigabitEthernet0/0/0');
        E.execute(r1, 'traffic-filter outbound acl 3000');
        E.execute(r1, 'quit');
        E.execute(r1, 'quit');
        E.resetCli(r1);
        return { focus: r1 };
      },
      goals: [
        'PC1 上 <code>ping 192.168.2.100</code> —— 不通。PC2 也不通',
        'R1 上 <code>display acl all</code> 看 ACL 3000 的规则和顺序',
        '想想 <code>rule 5 deny ip</code> 到底匹配了什么（有没有 source / destination 限定）',
        '改成只拦一台主机（例如 192.168.1.10），让其它 PC 正常访问服务器'
      ],
      tips: [
        'ACL 自顶向下匹配，<b>命中第一条就停</b>；末尾还有一条隐含的 deny all。',
        '<code>deny ip</code> 不带 source/destination 等于「拒绝所有」，写在第一条就把后面的规则全废了。',
        '写规则前先想清楚：要拦谁、放谁，<b>越具体的规则越放前面</b>。',
        '改完用 <code>display acl all</code> 再确认一遍顺序 —— 序列号决定一切。'
      ]
    },
    {
      id: 'fault-nat',
      group: 'fault',
      name: 'NAT 不生效',
      level: '排错',
      desc: '内网能 ping 通网关，就是上不了公网。NAT 命令都敲了，问题在 ACL 的地址段。',
      build() {
        const sw = mk('S3700', 120, 100, 'SW1');
        const r1 = mk('AR6121', 380, 100, 'R1');
        const pc = mk('PC', 120, 320, 'PC1');
        const pub = mk('PC', 560, 320, 'PC2');
        setPort(pc, 0, { ip: '192.168.10.10', mask: 24, gateway: '192.168.10.1' });
        setPort(pub, 0, { ip: '200.1.1.10', mask: 24, gateway: '200.1.1.1' });
        link(pc, 0, sw, 0);
        link(sw, 24, r1, 3);
        link(r1, 0, pub, 0);
        // 预置：内网是 192.168.10.0/24，但 ACL 2000 写成了 192.168.1.0/24
        E.execute(r1, 'system-view');
        E.execute(r1, 'interface GigabitEthernet0/0/2');
        E.execute(r1, 'ip address 192.168.10.1 24');
        E.execute(r1, 'quit');
        E.execute(r1, 'interface GigabitEthernet0/0/0');
        E.execute(r1, 'ip address 200.1.1.1 24');
        E.execute(r1, 'quit');
        E.execute(r1, 'acl number 2000');
        E.execute(r1, 'rule permit source 192.168.1.0 0.0.0.255');
        E.execute(r1, 'quit');
        E.execute(r1, 'interface GigabitEthernet0/0/0');
        E.execute(r1, 'nat outbound 2000');
        E.execute(r1, 'quit');
        E.execute(r1, 'quit');
        E.resetCli(r1);
        return { focus: r1 };
      },
      goals: [
        'PC1 上 <code>ping 200.1.1.10</code> —— 不通；但 <code>ping 192.168.10.1</code>（网关）是通的',
        'R1 上 <code>display acl all</code> 看 ACL 2000 匹配的是哪个网段',
        '对照 <code>display ip interface brief</code> 里的内网接口地址',
        '改对网段后再 ping，并用 <code>display nat session all</code> 确认产生了转换表项'
      ],
      tips: [
        'NAT 的 ACL 只当<b>选择器</b>：匹配上才做地址转换，不匹配就原样发出去（然后被公网丢弃）。',
        '排查口诀：<b>地址段对不对 → 绑在哪个接口 → 方向对不对</b>（<code>nat outbound</code> 绑公网出口）。',
        '<code>display nat session all</code> 没有表项，说明根本没匹配上 ACL。'
      ]
    },
    {
      id: 'fault-fw',
      group: 'fault',
      name: '防火墙接口没加区域',
      level: '排错',
      desc: '防火墙接口地址都配对了、策略也写了 permit，可就是不通信。问题出在最前面一步。',
      build() {
        const p1 = mk('PC', 110, 330, 'PC1');
        const fw = mk('USG6000V', 360, 110, 'FW1');
        const p2 = mk('PC', 620, 330, 'PC2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.254' });
        setPort(p2, 0, { ip: '10.1.1.10', mask: 24, gateway: '10.1.1.254' });
        link(p1, 0, fw, 1);
        link(p2, 0, fw, 0);
        // 预置：接口地址配了、trust 加了、策略也 permit 了，唯独 untrust 侧接口没加进区域
        E.execute(fw, 'system-view');
        E.execute(fw, 'interface GigabitEthernet1/0/1');
        E.execute(fw, 'ip address 192.168.1.254 24');
        E.execute(fw, 'quit');
        E.execute(fw, 'interface GigabitEthernet1/0/0');
        E.execute(fw, 'ip address 10.1.1.254 24');
        E.execute(fw, 'quit');
        E.execute(fw, 'firewall zone trust');
        E.execute(fw, 'add interface GigabitEthernet1/0/1');
        E.execute(fw, 'quit');
        E.execute(fw, 'security-policy');
        E.execute(fw, 'rule name allow-all');
        E.execute(fw, 'source-zone trust');
        E.execute(fw, 'destination-zone untrust');
        E.execute(fw, 'service icmp');
        E.execute(fw, 'action permit');
        E.execute(fw, 'quit');
        E.execute(fw, 'quit');
        E.execute(fw, 'quit');
        E.resetCli(fw);
        return { focus: fw };
      },
      goals: [
        'PC1 上 <code>ping 10.1.1.10</code> —— 不通，而且提示指向「安全区域」',
        'FW1 上 <code>display firewall zone</code> 看两个接口分别属于哪个区域',
        '<code>display security-policy rule all</code> 确认策略本身是对的',
        '把漏掉的接口加进区域，再 ping'
      ],
      tips: [
        '防火墙第一道关不是策略，是<b>接口所属区域</b>：接口不属于任何区域时，报文直接丢弃，策略压根不会被执行。',
        '区域间缺省策略是 deny，但本次策略已经写成 permit，所以问题一定在更前面。',
        '排查顺序：接口 IP → <b>区域成员</b> → 策略顺序 → 会话表（<code>display firewall session table</code>）。'
      ]
    },
    {
      id: 'fault-ospf',
      group: 'fault',
      name: 'OSPF 邻居起不来',
      level: '排错',
      desc: '两台路由器都开了 OSPF、都通告了网段，可邻居一直是 Down。差别在一个数字上。',
      build() {
        const r1 = mk('AR6121', 100, 100, 'R1');
        const r2 = mk('AR6121', 500, 100, 'R2');
        const p1 = mk('PC', 60, 320, 'PC1');
        const p2 = mk('PC', 540, 320, 'PC2');
        setPort(p1, 0, { ip: '192.168.1.10', mask: 24, gateway: '192.168.1.1' });
        setPort(p2, 0, { ip: '192.168.2.10', mask: 24, gateway: '192.168.2.1' });
        setPort(r1, 0, { ip: '10.0.0.1', mask: 24 });
        setPort(r1, 3, { ip: '192.168.1.1', mask: 24 });
        setPort(r2, 0, { ip: '10.0.0.2', mask: 24 });
        setPort(r2, 3, { ip: '192.168.2.1', mask: 24 });
        link(r1, 0, r2, 0);
        link(p1, 0, r1, 3);
        link(p2, 0, r2, 3);
        // 预置：R1 在 area 0，R2 在 area 1 —— 区域不一致，邻居起不来
        E.execute(r1, 'system-view');
        E.execute(r1, 'ospf 1 router-id 1.1.1.1');
        E.execute(r1, 'area 0');
        E.execute(r1, 'network 10.0.0.0 0.0.0.255');
        E.execute(r1, 'network 192.168.1.0 0.0.0.255');
        E.execute(r1, 'quit');
        E.execute(r1, 'quit');
        E.execute(r1, 'quit');
        E.execute(r2, 'system-view');
        E.execute(r2, 'ospf 1 router-id 2.2.2.2');
        E.execute(r2, 'area 1');
        E.execute(r2, 'network 10.0.0.0 0.0.0.255');
        E.execute(r2, 'network 192.168.2.0 0.0.0.255');
        E.execute(r2, 'quit');
        E.execute(r2, 'quit');
        E.execute(r2, 'quit');
        E.resetCli(r1);
        E.resetCli(r2);
        return { focus: r1 };
      },
      goals: [
        'PC1 上 <code>ping 192.168.2.10</code> —— 不通',
        'R1 上 <code>display ospf peer</code> 和 <code>display ospf interface</code>，看邻居状态和区域',
        'R2 也看一遍，对比两边的 <b>Area</b> 值',
        '统一区域后等邻居 Full，再 ping'
      ],
      tips: [
        'OSPF 邻居要求：<b>同一网段、同一区域、Hello/Dead 计时器一致、认证一致</b>。缺一个都起不来。',
        '本实验两边通告的网段都没问题，差异在区域号 —— <code>area 0</code> 与 <code>area 1</code> 属于不同区域，不能直接建邻居。',
        '排查用 <code>display ospf peer</code>（邻居）+ <code>display ospf interface</code>（接口所在区域）。'
      ]
    }
  ];
