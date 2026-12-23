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
    if (i >= 0) dev.vrrp.splice(i, 1);
    return { lines: [] };
  }

  /** display vrrp [brief] 的输出 */
  function vrrpDisplayLines(dev, brief) {
    const st = E.vrrpStatus(dev);
    if (!st.length) {
      return ['// 本设备没有配置 VRRP（在接口视图执行 vrrp vrid <组号> virtual-ip <虚拟IP>）'];
    }
    if (brief) {
      const lines = [' VRID  State      Interface               Virtual IP        Priority  Preempt'];
      for (const s of st) {
        const name = s.iface
          ? s.iface.kind === 'vlanif'
            ? `Vlanif${s.iface.vlanId}`
            : s.iface.name
          : '-';
        lines.push(
          ' ' + padEnd(String(s.group.vrid), 6) + padEnd(s.role, 11) + padEnd(name, 24) +
          padEnd(s.group.virtualIp, 18) + padEnd(String(s.priority), 10) + (s.group.preempt ? 'YES' : 'NO')
        );
      }
      return lines;
    }
    const lines = [];
    for (const s of st) {
      lines.push(`VRID ${s.group.vrid}`);
      lines.push(`  State          : ${s.role}`);
      lines.push(`  Virtual IP     : ${s.group.virtualIp}`);
      lines.push(`  Priority       : ${s.priority}`);
      lines.push(
        `  Preempt        : ${s.group.preempt ? 'YES' : 'NO'}` +
        (s.group.preemptDelay ? ` (delay ${s.group.preemptDelay}s)` : '')
      );
      lines.push(`  Adver interval : ${s.group.adverInterval || 1}s`);
      if (s.master && s.master !== dev) lines.push(`  Master         : ${s.master.hostname}`);
      if (!s.up) lines.push('  // 接口没有 IP 或已 down，本组处于 Initialize');
      lines.push('');
    }
    return lines;
  }
