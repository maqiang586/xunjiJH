/* 华为命令行 · VRRP（网关冗余） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ======================= VRRP（网关冗余） ======================= */

  /** 当前视图绑定的接口：物理路由口或 Vlanif */
  function vrrpBindCtx(dev) {
    const view = dev.cli.view;
    if (view === 'vlanif-view') {
      const vi = dev.vlanifs.find((v) => v.vlanId === dev.cli.vlanifId);
      if (!vi) return null;
      if (!vi.id) vi.id = 'vif-' + dev.id + '-' + vi.vlanId; // 老数据里 Vlanif 没有 id，VRRP 组靠它绑定
      return { key: { vlanifId: vi.id }, ip: vi.ip, mask: vi.mask, name: `Vlanif${vi.vlanId}` };
    }
    if (view === 'interface-view') {
      const p = E.Net.getPort(dev, dev.cli.ifaceId);
      if (!p) return null;
      return { key: { portId: p.id }, ip: p.ip, mask: p.mask, name: p.name };
    }
    return null;
  }

  function vrrpGroupOf(dev, bind, vrid) {
    const k = bind.key;
    return (dev.vrrp || []).find((g) =>
      g.vrid === vrid && (k.vlanifId ? g.vlanifId === k.vlanifId : g.portId === k.portId)
    );
  }

  function vrrpCommands(dev, args) {
    const bind = vrrpBindCtx(dev);
    if (!bind) return null;
    if (String(args[1] || '').toLowerCase() !== 'vrid') return null;
    const vrid = parseInt(args[2], 10);
    if (isNaN(vrid) || vrid < 1 || vrid > 255) return errWrong(args[2] || 'vrid');
    const act = String(args[3] || '').toLowerCase();

    if (act === 'virtual-ip') {
      const ip = args[4];
      if (!E.isValidIp(ip)) return errWrong(ip || 'virtual-ip');
      if (!bind.ip) {
        return [
          ...errIncomplete('virtual-ip'),
          '// 提示：接口还没配 IP —— VRRP 不能架在空接口上，先 ip address x.x.x.x 24。'
        ];
      }
      let g = vrrpGroupOf(dev, bind, vrid);
      if (!g) {
        g = {
          vrid,
          virtualIp: ip,
          priority: 100,
          preempt: true,
          portId: bind.key.portId || null,
          vlanifId: bind.key.vlanifId || null
        };
        dev.vrrp.push(g);
      } else {
        g.virtualIp = ip;
      }
      return { lines: [] };
    }

    const g = vrrpGroupOf(dev, bind, vrid);
    if (!g) {
      return [
        ...errIncomplete('vrid'),
        `// 提示：本接口还没有 VRID ${vrid}，先执行 vrrp vrid ${vrid} virtual-ip <虚拟IP>。`
      ];
    }
    if (act === 'priority') {
      const n = parseInt(args[4], 10);
      if (isNaN(n) || n < 1 || n > 254) return errWrong(args[4] || 'priority');
      g.priority = n;
      return { lines: [] };
    }
    if (act === 'preempt-mode') {
      g.preempt = true;
      const i = args.indexOf('delay');
      if (i > 0) {
        const d = parseInt(args[i + 1], 10);
        if (!isNaN(d)) g.preemptDelay = d;
      }
      return { lines: [] };
    }
    if (act === 'timer') {
      const i = args.indexOf('adver');
      const n = i > 0 ? parseInt(args[i + 1], 10) : NaN;
      if (!isNaN(n) && n >= 1) g.adverInterval = n;
      return { lines: [] };
    }
    return errUnrecognized(act || args[2]);
  }

  function vrrpRemove(dev, args) {
    const bind = vrrpBindCtx(dev);
    if (!bind) return null;
    if (String(args[2] || '').toLowerCase() !== 'vrid') return null;
    const vrid = parseInt(args[3], 10);
    if (isNaN(vrid)) return errWrong(args[3] || 'vrid');
    const k = bind.key;
    const i = (dev.vrrp || []).findIndex((g) =>
      g.vrid === vrid && (k.vlanifId ? g.vlanifId === k.vlanifId : g.portId === k.portId)
    );
    // R15：undo vrrp vrid N preempt-mode = 改非抢占；undo … priority = 恢复 100；undo … preempt-mode timer delay = 延时归 0（VRP 命令参考）。
    // 以前这些子命令都会把整个 VRRP 组删掉。只有 undo vrrp vrid N [virtual-ip X] 才删组。
    const sub = String(args[4] || '').toLowerCase();
    if (i >= 0 && sub === 'preempt-mode') {
      const g = dev.vrrp[i];
      if (String(args[5] || '').toLowerCase() === 'timer') { g.preempt = true; g.preemptDelay = 0; } else { g.preempt = false; g.preemptDelay = 0; }
      return { lines: [] };
    }
    if (i >= 0 && sub === 'priority') { dev.vrrp[i].priority = 100; return { lines: [] }; }
    if (i >= 0 && sub && sub !== 'virtual-ip') return { lines: [] };
    if (i >= 0) dev.vrrp.splice(i, 1);
    return { lines: [] };
  }

  /** display vrrp [brief] 的输出 */
  function vrrpDisplayLines(dev, brief) {
    const st = E.vrrpStatus(dev);
    if (!st.length) {
      return ['// 本设备没有配置 VRRP（在接口视图执行 vrrp vrid <组号> virtual-ip <虚拟IP>）'];
    }
    const ifn = (s) => (s.iface ? (s.iface.kind === 'vlanif' ? `Vlanif${s.iface.vlanId}` : s.iface.name) : '-');
    const ab = (n) => n.replace(/^GigabitEthernet/, 'GE').replace(/^XGigabitEthernet/, 'XGE');
    const role = (r) => (r === 'Initialize' ? 'Initialize' : r);
    if (brief) {
      // 真机 display vrrp brief（VRP V200R010 样例）
      const cnt = (r) => st.filter((s) => s.role === r).length;
      const lines = [`Total:${padEnd(st.length, 6)}Master:${padEnd(cnt('Master'), 6)}Backup:${padEnd(cnt('Backup'), 6)}Non-active:${cnt('Initialize')}`,
        'VRID  State        Interface                Type     Virtual IP     ', '-'.repeat(64)];
      for (const s of st) lines.push(padEnd(String(s.group.vrid), 6) + padEnd(role(s.role), 13) + padEnd(ab(ifn(s)), 25) + padEnd('Normal', 9) + s.group.virtualIp);
      return lines;
    }
    const lines = [];
    for (const s of st) {
      const mip = s.master ? (() => { const mi = E.vrrpStatus(s.master).find((x) => x.group.vrid === s.group.vrid); return mi && mi.iface ? mi.iface.ip : '0.0.0.0'; })() : '0.0.0.0';
      const mpri = s.master ? (E.vrrpStatus(s.master).find((x) => x.group.vrid === s.group.vrid) || {}).priority : s.priority;
      const vmac = '0000-5e00-01' + ('0' + Number(s.group.vrid).toString(16)).slice(-2);
      lines.push(`  ${ifn(s)} | Virtual Router ${s.group.vrid}`, `    State : ${role(s.role)}`, `    Virtual IP : ${s.group.virtualIp}`, `    Master IP : ${mip}`,
        `    PriorityRun : ${s.priority}`, `    PriorityConfig : ${s.priority}`, `    MasterPriority : ${mpri != null ? mpri : s.priority}`,
        `    Preempt : ${s.group.preempt ? 'YES' : 'NO'}   Delay Time : ${s.group.preemptDelay || 0} s`, `    TimerRun : ${s.group.adverInterval || 1} s`,
        `    TimerConfig : ${s.group.adverInterval || 1} s`, '    Auth type : NONE', `    Virtual MAC : ${vmac}`, '    Check TTL : YES', '    Config type : normal-vrrp',
        '    Backup-forward : disabled', '');
      if (!s.up) lines.push('  // 接口没有 IP 或已 down，本组处于 Initialize');
    }
    return lines;
  }
