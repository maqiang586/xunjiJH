/* 华为命令行 · 主执行入口 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* --------------------------- 主执行入口 --------------------------- */

  /**
   * 执行一条命令（对外入口，统一返回 { lines, traffic? }）
   * 错误标记在这里统一展开成 ^ 定位行 + Error 行。
   */
  function execute(dev, rawLine) {
    if (global.NEX_CISCO && dev && dev.vendor === 'Cisco' && !dev.__vrp) return global.NEX_CISCO.execute(dev, rawLine);
    // 出错时的 ^ 要对齐"敲命令那一刻"显示的提示符，所以先进场先记下来
    const prompt = promptOf(dev);
    // vi 会话中：后续每行都当编辑器命令，不走正常命令解析
    if (dev && dev.fs && dev.fs.editing) {
      return { lines: viCommand(dev, rawLine) };
    }
    const prevView = dev && dev.cli ? dev.cli.view : null;
    const r = executeInner(dev, rawLine);
    let out;
    if (Array.isArray(r)) out = { lines: r };
    else if (!r || typeof r !== 'object') out = { lines: [] };
    else out = r;
    if (!out.lines) out.lines = [];
    out.lines = expandErrors(prompt, rawLine, out.lines);
    if (global.NEX && global.NEX.afterExec && !(dev && dev.__vrp)) out.lines = global.NEX.afterExec(dev, rawLine, out.lines, prevView);
    // Linux 服务器记一份命令历史，供 cat /root/.bash_history 查看（真机也是这么来的）
    const line = String(rawLine == null ? '' : rawLine).trim();
    if (dev && dev.type === 'server' && dev.os === 'linux' && line) {
      if (!Array.isArray(dev.cmdHistory)) dev.cmdHistory = [];
      if (dev.cmdHistory[dev.cmdHistory.length - 1] !== line) dev.cmdHistory.push(line);
      if (dev.cmdHistory.length > 50) dev.cmdHistory = dev.cmdHistory.slice(-50);
    }
    return out;
  }

  /* --------------------------- 交互式确认 ---------------------------
   * save 这类命令真实设备会停下来等用户输入，这里用 dev.cli.pending 记录等待状态。
   * 下一步输入（y/n、文件名）由 handlePending 消化，不再走正常命令解析。
   * ------------------------------------------------------------------ */

  function handlePending(dev, line) {
    const p = dev.cli.pending;
    dev.cli.pending = null;
    const ans = line.trim();
    const low = ans.toLowerCase();

    if (p.kind === 'save-confirm') {
      if (low === 'y' || low === 'yes') {
        dev.cli.pending = { kind: 'save-name' };
        return { lines: ['Info: Please input the file name(*.cfg, *.zip)[' + (dev.nextStartup || 'vrpcfg.zip') + ']:'] };
      }
      // 选 n 或直接回车：真实 VRP 静默返回提示符
      return { lines: [] };
    }

    if (p.kind === 'save-name') {
      dev.savedConfig = E.runningConfig(dev);
      dev.lastSaved = Date.now();
      dev.savedFile = String(ans || dev.nextStartup || (dev.vendor === 'H3C' ? 'startup.cfg' : 'vrpcfg.zip')).replace(/^flash:\/?/i, '');
      return {
        lines: [
          'Now saving the current configuration to the slot 0.',
          'Save the configuration successfully.'
        ]
      };
    }

    if (p.kind === 'telnet-user') {
      const target = E.Net.devices.find((d) => d.id === p.hostId);
      if (!target) return { lines: ['Error: Connection lost.'] };
      dev.cli.pending = { kind: 'telnet-pass', hostId: p.hostId, targetIp: p.targetIp, user: ans };
      return { lines: ['Password:'] };
    }

    if (p.kind === 'telnet-pass') {
      const target = E.Net.devices.find((d) => d.id === p.hostId);
      if (!target) return { lines: ['Error: Connection lost.'] };
      const mode = (target.vty && target.vty.authMode) || 'none';
      let pass = false;
      if (mode === 'password') {
        pass = !!target.vty.password && ans === target.vty.password;
      } else if (mode === 'aaa') {
        const u = (target.aaa && target.aaa.users ? target.aaa.users : []).find((x) => x.name === p.user);
        pass = !!u && !!u.password && u.password === ans;
        if (pass && u.serviceType && !/telnet/i.test(u.serviceType) && /ssh/i.test(u.serviceType)) {
          return {
            lines: ['', 'Error: The user is not allowed to use telnet service.', `// 原因：${u.name} 的 service-type 只包含 ssh（service-type ${u.serviceType}）。`]
          };
        }
      }
      if (!pass) {
        return {
          lines: [
            '',
            'Error: Authentication fail.',
            '// 提示：核对 aaa 里的 local-user 用户名/密码，以及 VTY 的 authentication-mode。'
          ]
        };
      }
      return {
        lines: [
          '',
          target.vendor === 'Cisco' ? `${target.hostname}>` : `<${target.hostname}>`,
          `（模拟器：已登录 ${target.hostname}，上方标签可切回原设备）`
        ],
        remoteDevice: target.id
      };
    }

    if (p.kind === 'reset-confirm') {
      if (low === 'y' || low === 'yes') {
        dev.savedConfig = null;
        return { lines: ['Configuration file are reset successfully.'] };
      }
      return { lines: [] };
    }

    return { lines: [] };
  }

  function executeInner(dev, rawLine) {
    const line = rawLine.trim();

    // ---- 交互式等待中：这一行是给上一条命令的回答 ----
    if (dev.cli.pending) return handlePending(dev, line);

    if (!line) return { lines: [] };

    const args = line.split(/\s+/);
    const cmd = args[0].toLowerCase();
    const view = dev.cli.view;

    // ---- 帮助 ----
    if (line === '?' || cmd === 'help') {
      return { lines: helpLines(dev) };
    }

    // ---- 视图切换：quit 逐级返回，return 直接回用户视图 ----
    if (cmd === 'quit') {
      if (view === 'user-view') {
        return { lines: ['  ---- 已退出登录（模拟环境中保持连接）----'] };
      }
      quitView(dev);
      return { lines: [] };
    }
    if (cmd === 'return') {
      if (view === 'user-view') return { lines: [] };
      returnUserView(dev);
      return { lines: [] };
    }
    if (cmd === 'system-view' || line.toLowerCase() === 'sys') {
      if (view !== 'user-view') return errUnrecognized(cmd);
      // 从用户视图进系统视图，视图栈一定是干净的
      dev.cli.stack = [];
      resetCliCtx(dev);
      dev.cli.view = 'system-view';
      return { lines: ['Enter system view, return user view with Ctrl+Z.'] };
    }

    // 真实 VRP 允许在接口类视图里直接敲 interface 切到另一个接口，不必先 quit。
    // VLAN 视图里则不行 —— 那里 interface 不是合法命令，真机同样报 Unrecognized。
    if (cmd === 'interface' && ['interface-view', 'portgroup-view', 'vlanif-view', 'trunk-view'].includes(view)) {
      resetToSystemView(dev);
      return executeInner(dev, line);
    }

    // ---- display / show ----
    // PC 没有 VRP 命令行，不支持 display
    if (cmd === 'display' || cmd === 'dis') {
      if (isHost(dev)) {
        if (dev.type === 'server' && String(args[1] || '').toLowerCase() === 'server') {
          return { lines: serverStatusLines(dev) };
        }
        return errUnrecognized(cmd);
      }
      return { lines: dispatchDisplay(dev, args) };
    }

    // ---- ping / tracert ----
    if (cmd === 'ping' && String(args[1] || '').toLowerCase() === 'ipv6') {
      return cmdPing6(dev, args[2]);
    }
    if (cmd === 'ping') return cmdPing(dev, args);    if (cmd === 'ping') return cmdPing(dev, args);
    if (cmd === 'tracert' || cmd === 'traceroute') return cmdTracert(dev, args);

    // ---- save：真实设备会先问 y/n，再问文件名 ----
    if (cmd === 'save') {
      if (view !== 'user-view') return errUnrecognized(cmd);
      if (args[1]) {
        // 直接带文件名（save vrpcfg.cfg）→ 跳过交互
        dev.savedConfig = E.runningConfig(dev);
        dev.lastSaved = Date.now();
        dev.savedFile = String(args[1]).replace(/^flash:\/?/i, '');
        return {
          lines: [
            'Now saving the current configuration to the slot 0.',
            'Save the configuration successfully.'
          ]
        };
      }
      dev.cli.pending = { kind: 'save-confirm' };
      return {
        lines: [
          'The current configuration will be written to the device.',
          'Are you sure to continue? (y/n)[n]:'
        ]
      };
    }
    if (cmd === 'reset' && args[1] === 'saved-configuration') {
      dev.cli.pending = { kind: 'reset-confirm' };
      return {
        lines: [
          'The configuration file will be reset to the factory settings.',
          'Warning: All configuration will be lost, continue? (y/n)[n]:'
        ]
      };
    }

    /* ================= 用户视图以下为 PC 命令 ================= */
    /* ---- Telnet 登录：连得上、服务开着、认证通过才进入对端 ---- */
    if (cmd === 'telnet' && view === 'user-view') {
      const ip = args[1];
      if (!E.isValidIp(ip)) return errIncomplete('telnet');
      const reach = E.ping(dev, ip);
      const target =
        reach.dstDevice ||
        E.Net.devices.find(
          (d) =>
            d.id !== dev.id &&
            (d.ports.some((p) => p.ip === ip) || d.vlanifs.some((v) => v.enabled && v.ip === ip) || (d.subifs || []).some((x) => x.ip === ip))
        );
      if (!reach.ok || !target) {
        return {
          lines: [
            // AR / eNSP 实测原文：先提示退出键，再 Trying，连不上报 Can't connect（无句号）
            '  Press CTRL_] to quit telnet mode',
            `  Trying ${ip} ...`,
            "  Error: Can't connect to the remote host",
            `// 原因：${reach.reason || '该地址不属于任何设备'}`
          ]
        };
      }
      if (!target.telnetServer) {
        return {
          lines: [
            `Trying ${ip} ...`,
            'Error: Failed to connect to the remote host.',
            `// 原因：${target.hostname} 没有开启 Telnet 服务（${target.hostname} 上执行 telnet server enable）。`
          ]
        };
      }
      if (target.vty && target.vty.protocol && target.vty.protocol !== 'all' && target.vty.protocol !== 'telnet') {
        return {
          lines: [
            `Trying ${ip} ...`,
            'Error: The server does not support telnet.',
            `// 原因：${target.hostname} 的 VTY 只允许 ${target.vty.protocol}（protocol inbound ${target.vty.protocol}）。`
          ]
        };
      }
      const mode = (target.vty && target.vty.authMode) || 'none';
      if (mode === 'none') {
        dev.logs.push({ t: `[模拟器] 已登录 ${target.hostname}`, c: 'hint' });
        return {
          lines: [
            `Trying ${ip} ...`,
            `Connected to ${ip} ...`,
            '',
            'Info: The max number of VTY users is 5, and the number',
            '      of current VTY users on line is 1.',
            '',
            `（模拟器：已进入 ${target.hostname} 的用户视图，上方标签可切回原设备）`
          ],
          remoteDevice: target.id
        };
      }
      dev.cli.pending = { kind: 'telnet-user', hostId: target.id, targetIp: ip };
      return { lines: [`Trying ${ip} ...`, `Connected to ${ip} ...`, '', 'Login authentication', '', 'Username:'] };
    }

    if (isHost(dev) && view === 'user-view') {
      // 服务器的系统命令要排在 PC 的 ip/ipconfig 之前 —— 否则 Linux 的 `ip addr` 会被当成 PC 的配地址命令
      if (dev.type === 'server') {
        const osR = osCommands(dev, cmd, args);
        if (osR) return osR;
      }
      if (cmd === 'ipconfig') return cmdIpconfig(dev, args);
      if (cmd === 'ip') {
        // ip 192.168.10.2 255.255.255.0 192.168.10.1
        const ip = args[1];
        const mask = parseMask(args[2]);
        const gw = args[3] || null;
        if (!E.isValidIp(ip) || mask == null) return errWrong('ip');
        if (gw && !E.isValidIp(gw)) return errWrong('ip');
        const p = dev.ports[0];
        p.ip = ip;
        p.mask = mask;
        p.gateway = gw;
        p.dhcp = false;
        const lines = [`已设置 IP 地址：${ip}/${mask}${gw ? '  网关：' + gw : ''}`];
        // 主机没有路由表，跨网段完全靠默认网关 —— 配错或漏配要当场说清楚，别等到 ping 不通
        if (!gw) {
          lines.push('// 提示：没有配置默认网关。这样只能访问同一网段的主机，跨网段（含经路由器去别的网段）一律不通。');
          lines.push('//   写法：ip <地址> <掩码> <网关>，网关填同一网段里路由器的接口地址。');
        } else if (!E.sameSubnet(ip, mask, gw)) {
          lines.push(`// 提示：网关 ${gw} 不在 ${ip}/${mask} 这个网段内 —— 请核对两处：`);
          lines.push('//   ① 网关地址是否写错（应填本网段里的路由器接口 / 三层交换机 Vlanif）；');
          lines.push('//   ② 掩码是否写错（/24 写成 /25 这类，看起来网关就「跑出网段」了）。');
        }
        if (dev.ports[0].cableId == null) {
          lines.push('// 提示：这个网口还没有接线缆，配好地址也发不出报文。');
        }
        return { lines };
      }
      if (cmd === 'ipv6') {
        const addr = E.normIpv6(args[1]);
        const pfx = parseInt(args[2], 10);
        const gw = args[3] ? E.normIpv6(args[3]) : null;
        if (!addr || isNaN(pfx) || pfx < 1 || pfx > 128) {
          return [...errWrong(args[1] || 'ipv6'), '// 提示：写法为 ipv6 2001:db8:1::10 64 2001:db8:1::254。'];
        }
        if (args[3] && !gw) return errWrong(args[3]);
        const pt = dev.ports[0];
        pt.ipv6 = { addr, prefix: pfx, gw };
        const lines = [`已设置 IPv6 地址：${addr}/${pfx}${gw ? '  网关：' + gw : ''}`];
        if (!gw) {
          lines.push('// 提示：没有配置 IPv6 默认网关 —— 只能访问同一网段，跨网段一律不通。');
        } else if (!E.sameSubnet6(addr, pfx, gw)) {
          lines.push(`// 提示：网关 ${gw} 不在 ${addr}/${pfx} 这个网段内 —— 请核对地址、前缀长度和网关。`);
        }
        return { lines };
      }

      if (dev.type === 'server') {
        const sr = serverCommands(dev, cmd, args);
        if (sr) return sr;
      }
      const cliR = hostClientCommands(dev, cmd, args);
      if (cliR) return cliR;
      if (cmd === 'dhcp') return { lines: doDhcp(dev) };
      // PC 上没有 system-view，改名字就直接在用户视图里做（真机是在图形界面改的）
      if (cmd === 'sysname') {
        if (!args[1]) return errIncomplete('sysname');
        dev.hostname = args.slice(1).join(' ');
        return { lines: [] };
      }
      // Linux 服务器：未实现的命令用 bash 口吻报错，别套 VRP 的 ^ 格式
      if (dev.type === 'server' && dev.os === 'linux') {
        return { lines: [`bash: ${cmd}: command not found`, '// 输入 help 看这台服务器支持哪些命令'] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= 防火墙专属视图 ================= */
    if (view === 'zone-view') {
      const r = fwZoneCommands(dev, cmd, args);
      if (r) return r;
      return errUnrecognized(cmd);
    }
    if (view === 'policy-view') {
      const r = fwPolicyCommands(dev, cmd, args);
      if (r) return r;
      return errUnrecognized(cmd);
    }
    if (view === 'policy-rule-view') {
      const r = fwRuleCommands(dev, cmd, args);
      if (r) return r;
      return errUnrecognized(cmd);
    }
    if (view === 'ipsec-proposal-view') {
      const r = ipsecProposalCommands(dev, cmd, args);
      if (r) return r;
      if (cmd === 'display' && args[1] === 'this') return { lines: [] };
      return errUnrecognized(cmd);
    }
    if (view === 'ike-peer-view') {
      const r = ikePeerCommands(dev, cmd, args);
      if (r) return r;
      return errUnrecognized(cmd);
    }
    if (view === 'ipsec-policy-view') {
      const r = ipsecPolicyCommands(dev, cmd, args);
      if (r) return r;
      return errUnrecognized(cmd);
    }

    /* ================= 系统视图 ================= */
    if (view === 'system-view') {
      const ipsecR = ipsecSystemCommands(dev, cmd, args);
      if (ipsecR) return ipsecR;
      if (dev.type === 'firewall') {
        const fwR = fwSystemCommands(dev, cmd, args);
        if (fwR) return fwR;
      }
      if (cmd === 'sysname') {
        if (!args[1]) return errIncomplete('sysname');
        dev.hostname = args[1];
        return { lines: [] };
      }
      if (cmd === 'vlan') {
        if (args[1] === 'batch') {
          const list = vlanList(args.slice(2).join(' '));
          if (!list || list === 'all') return errWrong('vlan batch');
          list.forEach((v) => { if (!dev.vlans.includes(v)) dev.vlans.push(v); });
          return { lines: [] };
        }
        const n = parseInt(args[1], 10);
        if (isNaN(n) || n < 1 || n > 4094) return errWrong(args[1]);
        if (!dev.vlans.includes(n)) dev.vlans.push(n);
        // 关键：vlan <id> 会进入 VLAN 视图 [SW1-vlan10]，和真实 VRP 一致
        enterView(dev, 'vlan-view', { vlanId: n });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'vlan') {
        // 支持单个删除（undo vlan 10）与批量删除（undo vlan batch 10 20 / 10 to 20）
        const batchMode = String(args[2]).toLowerCase() === 'batch';
        const ids = batchMode ? vlanList(args.slice(3).join(' ')) : [parseInt(args[2], 10)];
        if (!ids || ids === 'all' || !ids.length || ids.some((n) => isNaN(n))) {
          return errWrong(batchMode ? 'vlan batch' : args[2]);
        }
        if (ids.includes(1)) return { lines: ['Error: The default VLAN cannot be deleted.'] };

        // 有接口还挂在上面时不允许直接删，真实 VRP 也是这个行为
        const inUse = (n) =>
          dev.ports.some(
            (p) => E.portVlan(p) === n || (p.mode === 'trunk' && Array.isArray(p.allowedVlans) && p.allowedVlans.includes(n))
          );
        const usedVlans = ids.filter(inUse);
        if (usedVlans.length) {
          const used = dev.ports.filter((p) => ids.some(inUse));
          return {
            lines: [
              `Error: VLAN ${usedVlans.join(', ')} is in use by ${used.length} port(s): ${used.map((p) => p.name).join(', ')}.`,
              `// 提示：请先把这些端口的 VLAN 配置改掉，再删除该 VLAN。`
            ]
          };
        }
        ids.forEach((n) => {
          dev.vlans = dev.vlans.filter((v) => v !== n);
          delete (dev.vlanMeta || {})[n];
        });
        return { lines: [] };
      }
      if (cmd === 'interface') {
        const toks = joinIfaceTokens(args.slice(1));
        if (!toks.length) return errIncomplete('interface');

        // interface range ge0/0/1 to ge0/0/5 —— 临时端口组，批量下发配置
        if (/^range$/i.test(toks[0])) {
          const ids = expandIfaceList(dev, toks.slice(1));
          if (!ids) {
            return [
              ...errWrong('range'),
              '// 提示：批量写法为 interface range gigabitethernet 0/0/1 to gigabitethernet 0/0/5。'
            ];
          }
          enterView(dev, 'portgroup-view', { ifaceIds: ids, ifaceId: ids[0], groupName: null });
          return { lines: [] };
        }

        const iface = resolveIface(dev, toks[0]);
        if (!iface) return errWrong('interface');
        if (iface.kind === 'subif') {
          if (dev.l2only) {
            return {
              lines: [
                'Error: The sub-interface is not supported on a layer 2 switch.',
                '// 提示：S3700 是二层交换机，没有子接口；单臂路由请用路由器（AR6121）或三层交换机（S5700）。'
              ]
            };
          }
          // 子接口（单臂路由）：不存在就创建，和真机一样「一进就有」
          if (!Array.isArray(dev.subifs)) dev.subifs = [];
          let sub = dev.subifs.find((s) => s.parentPortId === iface.port.id && s.num === iface.num);
          const fresh = !sub;
          if (!sub) {
            sub = {
              parentPortId: iface.port.id,
              num: iface.num,
              vid: null,
              ip: null,
              mask: null,
              enabled: true,
              arpBroadcast: false,
              desc: ''
            };
            dev.subifs.push(sub);
          }
          enterView(dev, 'subif-view', { subifKey: `${iface.port.id}#${iface.num}` });
          return {
            lines: fresh
              ? ['// 提示：单臂路由三件套 —— dot1q termination vid <VLAN>、ip address <网关>、arp broadcast enable（缺最后一条 ping 不通）。']
              : []
          };
        }
        if (iface.kind === 'vlanif') {
          // H1：Vlanif 编号 1–4094（VRP 命令参考 interface vlanif），越界报参数错误，且不能顺带建出 VLAN
          if (!(iface.vlanId >= 1 && iface.vlanId <= 4094)) return errWrong(args[args.length - 1]);
          // 二层交换机（S3700）也允许配 Vlanif —— 真机上它就是管理地址，
          // 用来 telnet / 网管，只是不参与路由转发（见 engine 的 routeLookup）。
          if (!dev.vlans.includes(iface.vlanId)) dev.vlans.push(iface.vlanId);
          if (!dev.vlanifs.find((v) => v.vlanId === iface.vlanId)) {
            dev.vlanifs.push({ vlanId: iface.vlanId, enabled: true, ip: null, mask: null, desc: '', dhcpSelect: false });
          }
          enterView(dev, 'vlanif-view', { vlanifId: iface.vlanId });
          return {
            lines: dev.l2only
              ? ['// 提示：二层交换机的 Vlanif 只作管理地址（ping / telnet 用），不做 VLAN 间路由、也不会当网关。']
              : []
          };
        }
        if (iface.kind === 'trunk') {
          const members = dev.ports.filter((p) => p.trunkId === iface.trunkId);
          if (!members.length) return { lines: [`Error: Eth-Trunk${iface.trunkId} does not exist.`, `// 提示：请先进入物理端口执行 eth-trunk ${iface.trunkId} 加入成员口。`] };
          enterView(dev, 'trunk-view', { trunkId: iface.trunkId });
          return { lines: [] };
        }
        enterView(dev, 'interface-view', { ifaceId: iface.port.id, ifaceIds: [iface.port.id] });
        return { lines: [] };
      }
      if (cmd === 'port-group') {
        // 临时端口组：port-group group-member ge0/0/1 to ge0/0/8
        if (args[1] && args[1].toLowerCase() === 'group-member') {
          const ids = expandIfaceList(dev, joinIfaceTokens(args.slice(2)));
          if (!ids) {
            return [
              ...errWrong('group-member'),
              '// 提示：批量写法为 port-group group-member gigabitethernet 0/0/1 to gigabitethernet 0/0/8。'
            ];
          }
          enterView(dev, 'portgroup-view', { ifaceIds: ids, ifaceId: ids[0], groupName: null });
          return { lines: [] };
        }
        // 永久端口组：port-group <组名>
        if (!args[1]) return errIncomplete('port-group');
        const gname = args[1];
        dev.portGroups = dev.portGroups || [];
        if (!dev.portGroups.find((g) => g.name === gname)) dev.portGroups.push({ name: gname, memberIds: [] });
        enterView(dev, 'portgroup-view', { groupName: gname, ifaceIds: [] });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'port-group') {
        if (!args[2]) return errIncomplete('undo port-group');
        if (args[2].toLowerCase() === 'all') {
          dev.portGroups = [];
          return { lines: [] };
        }
        dev.portGroups = (dev.portGroups || []).filter((g) => g.name !== args[2]);
        return { lines: [] };
      }
      if (cmd === 'ip' && args[1] === 'route-static') {
        const dest = args[2];
        const mask = parseMask(args[3]);
        let pre = 60;
        const pIdx = args.findIndex((a) => a.toLowerCase() === 'preference');
        if (pIdx > 0) pre = parseInt(args[pIdx + 1], 10) || 60;
        if (!E.isValidIp(dest) || mask == null) return errWrong(!E.isValidIp(dest) ? dest : args[3]);
        // 下一跳可以是 IP，也可以是出接口：ip route-static 目的 掩码 <下一跳|接口> [下一跳]
        let nextHop = null;
        let ifaceName = null;
        const nhRaw = args[4];
        if (E.isValidIp(nhRaw)) {
          nextHop = nhRaw;
        } else {
          const r = resolveIface(dev, nhRaw);
          if (!r || r.kind === 'trunk') return errWrong(nhRaw);
          ifaceName = r.kind === 'eth' ? r.port.name : r.label;
          const nh2 = args[5];
          if (nh2) {
            if (!E.isValidIp(nh2)) return errWrong(nh2);
            nextHop = nh2;
          }
        }
        if (!nextHop && !ifaceName) return errIncomplete('ip route-static');
        dev.routes = dev.routes.filter((r) => !(r.proto === 'Static' && r.dest === dest && r.mask === mask));
        dev.routes.push({ dest, mask, nextHop, ifaceName, proto: 'Static', pre, cost: 0 });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'ip' && args[2] === 'route-static') {
        const dest = args[3];
        const mask = parseMask(args[4]);
        dev.routes = dev.routes.filter((r) => !(r.proto === 'Static' && r.dest === dest && r.mask === mask));
        return { lines: [] };
      }
      if (cmd === 'ip' && args[1] === 'pool') {
        if (!args[2]) return errIncomplete('ip pool');
        if (!dev.dhcp.pools.find((p) => p.name === args[2])) {
          dev.dhcp.pools.push({ name: args[2], network: null, mask: null, gateway: null, dns: null, excluded: [], leaseDays: 1 });
        }
        enterView(dev, 'pool-view', { poolName: args[2] });
        return { lines: [] };
      }
      if (cmd === 'dhcp') {
        if (args[1] === 'enable') {
          dev.dhcp.enabled = true;
          return { lines: [] };
        }
        if (args[1] === 'disable') {
          dev.dhcp.enabled = false;
          return { lines: [] };
        }
        return errWrong('dhcp');
      }
      if (cmd === 'undo' && args[1] === 'dhcp' && args[2] === 'enable') {
        dev.dhcp.enabled = false;
        return { lines: [] };
      }
      /* ---- IPv6：全局开关与静态路由 ---- */
      if (cmd === 'ipv6') {
        if (args[1] === 'route-static') {
          const dest = E.normIpv6(args[2]);
          const pfx = parseInt(args[3], 10);
          const nh = E.normIpv6(args[4]);
          if (!dest || isNaN(pfx) || pfx < 0 || pfx > 128) {
            return [...errWrong(args[2] || 'route-static'), '// 提示：写法为 ipv6 route-static 2001:db8:2:: 64 2001:db8:1::2。'];
          }
          if (!nh) {
            return [...errWrong(args[4] || 'route-static'), '// 提示：IPv6 静态路由必须写出下一跳地址。'];
          }
          dev.routes = dev.routes.filter((r) => !(r.family === 'v6' && r.dest === dest && r.prefix === pfx));
          dev.routes.push({ family: 'v6', dest, prefix: pfx, nextHop: nh, proto: 'Static', pre: 60, cost: 0 });
          return { lines: [] };
        }
        if (args[1] === 'undo' || (args[1] || '').toLowerCase() === 'disable') {
          dev.ipv6Enabled = false;
          return { lines: [] };
        }
        dev.ipv6Enabled = true;
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'ipv6' && args[2] === 'route-static') {
        const dest = E.normIpv6(args[3]);
        const pfx = parseInt(args[4], 10);
        dev.routes = dev.routes.filter((r) => !(r.family === 'v6' && r.dest === dest && r.prefix === pfx));
        return { lines: [] };
      }

      /* ---- 设备管理：Telnet / SSH 服务、AAA 本地用户、VTY ---- */
      if (cmd === 'telnet' && args[1] === 'server') {
        dev.telnetServer = (args[2] || '').toLowerCase() !== 'disable';
        return { lines: dev.telnetServer ? [] : [] };
      }
      if (cmd === 'undo' && args[1] === 'telnet' && args[2] === 'server') {
        dev.telnetServer = false;
        return { lines: [] };
      }
      if (cmd === 'stelnet' && args[1] === 'server') {
        dev.sshServer = (args[2] || '').toLowerCase() !== 'disable';
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'stelnet') {
        dev.sshServer = false;
        return { lines: [] };
      }
      if (cmd === 'aaa') {
        if (!dev.aaa) dev.aaa = { enabled: false, users: [] };
        dev.aaa.enabled = true;
        enterView(dev, 'aaa-view');
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'aaa') {
        dev.aaa = { enabled: false, users: [] };
        return { lines: [] };
      }
      if (cmd === 'user-interface') {
        const t = (args[1] || '').toLowerCase();
        if (!['vty', 'console'].includes(t)) {
          return [...errWrong(args[1] || 'user-interface'), '// 提示：写法为 user-interface vty 0 4。'];
        }
        // H1：VTY 编号 0–14（S/AR 命令参考 user-interface：first-ui-number 0–14，last 大于 first），越界报参数错误
        if (t === 'vty' && args[2] != null && dev.vendor !== 'H3C') { const f = +args[2], l = args[3] != null ? +args[3] : f; if (!(f >= 0 && f <= 14) || !(l >= f && l <= 14)) return errWrong(args[!(f >= 0 && f <= 14) ? 2 : 3]); }
        enterView(dev, 'vty-view', { uiType: t });
        return { lines: [] };
      }

      if (cmd === 'nat') {
        if (args[1] !== 'address-group') {
          return [
            ...errWrong('nat'),
            '// 提示：nat outbound 要在接口视图下配置；nat address-group 在系统视图下配置。'
          ];
        }
        const gid = parseInt(args[2], 10);
        if (isNaN(gid)) return errWrong(args[2]);
        if (dev.type !== 'firewall' && args[3] && args[4]) {
          if (!E.isValidIp(args[3])) return errWrong(args[3]);
          if (!E.isValidIp(args[4]) || E.ipToInt(args[4]) < E.ipToInt(args[3])) return errWrong(args[4]);
          dev.natAddrGroups = (dev.natAddrGroups || []).filter((g) => g.id !== gid);
          dev.natAddrGroups.push({ id: gid, sections: [{ index: 0, start: args[3], end: args[4] }], oneLine: true });
          return { lines: [] };
        }
        dev.natAddrGroups = dev.natAddrGroups || [];
        if (!dev.natAddrGroups.find((g) => g.id === gid)) dev.natAddrGroups.push({ id: gid, sections: [] });
        enterView(dev, 'nat-group-view', { natGroupId: gid });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'nat' && args[2] === 'address-group') {
        const gid = parseInt(args[3], 10);
        if (isNaN(gid)) return errWrong(args[3]);
        dev.natAddrGroups = (dev.natAddrGroups || []).filter((g) => g.id !== gid);
        // 引用该地址池的 nat outbound 退回 Easy IP，避免留下悬空引用
        dev.ports.forEach((p) => {
          if (p.nat && p.nat.addrGroup === gid) p.nat.addrGroup = null;
        });
        return { lines: [] };
      }
      if (cmd === 'ospf') {
        const pid = parseInt(args[1], 10);
        // H1：OSPF 进程号 1–65535（VRP 命令参考 ospf）
        if (isNaN(pid) || pid < 1 || pid > 65535) return errWrong(args[1]);
        const ridIdx = args.findIndex((a) => a.toLowerCase() === 'router-id');
        dev.ospf.enabled = true;
        dev.ospf.pid = pid;
        if (ridIdx > 0 && E.isValidIp(args[ridIdx + 1])) dev.ospf.routerId = args[ridIdx + 1];
        enterView(dev, 'ospf-view', { ospfPid: pid });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'ospf') {
        dev.ospf = { enabled: false, pid: null, routerId: null, areas: [], ifaces: [], neighbors: [] };
        dev.routes = dev.routes.filter((r) => r.proto !== 'OSPF');
        return { lines: [] };
      }
      if (cmd === 'rip') {
        if (dev.l2only) {
          return {
            lines: ['Error: This is a layer 2 switch, RIP is not supported.', '// 提示：S3700 是二层交换机，路由功能请用 S5700/路由器。']
          };
        }
        const pid = args[1] == null ? 1 : parseInt(args[1], 10);
        if (isNaN(pid)) return errWrong(args[1]);
        if (!dev.rip) dev.rip = { enabled: false, pid: null, version: 1, networks: [], silent: [] };
        dev.rip.enabled = true;
        dev.rip.pid = pid;
        enterView(dev, 'rip-view', { ripPid: pid });
        // 华为 VRP 里 rip 之后默认是 version 1（广播），这是「一端配 v2、一端没配」不通的常见原因
        return {
          lines:
            (dev.rip.version || 1) === 1
              ? ['// 提示：RIP 缺省为 version 1（广播报文）。建议两端都执行 version 2，且版本必须一致，否则学不到路由。']
              : []
        };
      }
      if (cmd === 'undo' && args[1] === 'rip') {
        if (!dev.rip) dev.rip = { enabled: false, pid: null, version: 1, networks: [], silent: [] };
        dev.rip.enabled = false;
        dev.rip.pid = null;
        dev.rip.networks = [];
        dev.rip.silent = [];
        dev.routes = dev.routes.filter((r) => r.proto !== 'RIP');
        return { lines: [] };
      }
      if (cmd === 'acl') {
        let id = args[1];
        if (id && id.toLowerCase() === 'number') id = args[2];
        const n = parseInt(id, 10);
        if (isNaN(n)) return errWrong(id);
        if (!dev.acl.find((a) => a.id === n)) dev.acl.push({ id: n, rules: [] });
        enterView(dev, 'acl-view', { aclId: n });
        return { lines: [] };
      }
      if (cmd === 'stp') {
        if (args[1] === 'mode') {
          if (!['stp', 'rstp', 'mstp'].includes(args[2])) return errWrong(args[2]);
          dev.stp.mode = args[2];
          return { lines: [] };
        }
        if (args[1] === 'priority') {
          const n = parseInt(args[2], 10);
          // H1：取值 0–61440，步长 4096（VRP 命令参考 stp priority）
          if (isNaN(n) || n % 4096 !== 0 || n < 0 || n > 61440)
            return [...errWrong(args[2]), '// 提示：STP 优先级必须是 4096 的倍数（4096/8192/16384/32768）。'];
          dev.stp.priority = n;
          return { lines: [] };
        }
        return errWrong('stp');
      }
      if (cmd === 'traffic-filter') {
        return [...errWrong('traffic-filter'), '// 提示：traffic-filter 要在接口视图或 Vlanif 视图下配置。'];
      }
      return errUnrecognized(cmd);
    }

    /* ================= VLAN 视图 ================= */
    if (view === 'vlan-view') {
      const n = dev.cli.vlanId;
      if (!dev.vlans.includes(n)) { quitView(dev); return errUnrecognized(cmd); }
      dev.vlanMeta = dev.vlanMeta || {};
      const meta = dev.vlanMeta[n] || (dev.vlanMeta[n] = {});

      if (cmd === 'description') {
        meta.desc = args.slice(1).join(' ');
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'description') {
        delete meta.desc;
        return { lines: [] };
      }
      if (cmd === 'name') {
        if (!args[1]) return errIncomplete('name');
        meta.name = args[1];
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'name') {
        delete meta.name;
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= 接口视图 / 端口组视图 =================
     * 两者共用同一套命令：端口组里敲的配置会批量下发到每个成员口。
     *   [SW1] port-group group-member ge0/0/1 to ge0/0/8   → [SW1-port-group]
     *   [SW1] interface range ge0/0/1 to ge0/0/8           → [SW1-port-group]
     *   [SW1] port-group 1  →  group-member ...            → [SW1-port-group-1]
     */
    if (view === 'interface-view' || view === 'portgroup-view') {
      // group-member 要放在"成员为空"检查之前：永久端口组刚创建时成员是空的，
      // 必须允许在组视图里先把成员加进来。
      if (cmd === 'group-member') {
        const g = (dev.portGroups || []).find((x) => x.name === dev.cli.groupName);
        if (!g) return errUnrecognized(cmd);
        const ids = expandIfaceList(dev, joinIfaceTokens(args.slice(1)));
        if (!ids) {
          return [
            ...errWrong('group-member'),
            '// 提示：写法为 group-member gigabitethernet 0/0/1 to gigabitethernet 0/0/8。'
          ];
        }
        ids.forEach((id) => { if (!g.memberIds.includes(id)) g.memberIds.push(id); });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'group-member') {
        const g = (dev.portGroups || []).find((x) => x.name === dev.cli.groupName);
        if (g) {
          const ids = expandIfaceList(dev, joinIfaceTokens(args.slice(2)));
          if (ids) g.memberIds = g.memberIds.filter((id) => !ids.includes(id));
        }
        return { lines: [] };
      }

      const ports = viewPorts(dev);
      if (!ports.length) { quitView(dev); return errUnrecognized(cmd); }
      if (cmd === 'vrrp') return vrrpCommands(dev, args) || errUnrecognized(cmd);
      if (cmd === 'undo' && args[1] === 'vrrp') return vrrpRemove(dev, args) || errUnrecognized(cmd);
      if (cmd === 'ipsec' && String(args[1] || '').toLowerCase() === 'policy') {
        const polName = args[2];
        const pol = ipsecPolicyOf(dev, polName);
        if (!pol) {
          return [
            `Error: IPsec policy ${polName || ''} does not exist.`,
            '// 提示：先 ipsec policy <名字> <序号> isakmp 建策略，再在本接口应用。'
          ];
        }
        pol.ifaceName = ports[0].name;
        pol.applied = true;
        return { lines: [] };
      }
      if (cmd === 'description') {
        ports.forEach((p) => { p.desc = args.slice(1).join(' '); });
        return { lines: [] };
      }
      if (cmd === 'shutdown') {
        ports.forEach((p) => { p.shutdown = true; });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'shutdown') {
        ports.forEach((p) => { p.shutdown = false; });
        return { lines: [] };
      }
      if (cmd === 'port') {
        // 三层路由口上没有 port link-type / port default vlan 这些二层命令（真机同样报 Unrecognized）
        if (ports.some((p) => p.mode === 'routed')) {
          return {
            lines: [
              "Error: Unrecognized command found at '^' position.",
              '// 提示：这是三层路由口，`port` 开头的二层命令在这里不适用。要当交换口用，先在本接口执行 `portswitch`。'
            ]
          };
        }
        if (args[1] === 'link-type') {
          const t = args[2];
          if (!['access', 'trunk', 'hybrid'].includes(t)) return errWrong(t);
          // H1（华为 S 系列 port link-type 使用指南 + eNSP 实际回显）：端口上还有非缺省的 VLAN 配置时不能改类型，先恢复缺省
          if (dev.vendor !== 'H3C' && ports.some((p) => p.mode !== t && (((p.mode || 'access') === 'access' && p.vlan && p.vlan !== 1) || (p.mode === 'trunk' && Array.isArray(p.allowedVlans) && !(p.allowedVlans.length === 1 && p.allowedVlans[0] === 1)))))
            return { lines: ['Error: Please renew the default configurations.'] };
          ports.forEach((p) => {
            // 真机（VRP 手册 port link-type）：改成 trunk 后缺省只放行 VLAN 1，其余 VLAN 要 port trunk allow-pass vlan 追加
            if (t === 'trunk' && p.mode !== 'trunk') p.allowedVlans = [1];
            else if (t === 'access') p.allowedVlans = 'all';
            p.mode = t;
          });
          return { lines: [] };
        }
        if (args[1] === 'default' && args[2] === 'vlan') {
          const n = parseInt(args[3], 10);
          if (isNaN(n) || n < 1 || n > 4094) return errWrong(args[3]);
          if (!dev.vlans.includes(n)) dev.vlans.push(n);
          ports.forEach((p) => { p.vlan = n; });
          return { lines: [] };
        }
        if (args[1] === 'trunk' && args[2] === 'allow-pass' && args[3] === 'vlan') {
          const list = vlanList(args.slice(4).join(' '));
          if (!list) return errWrong('port trunk allow-pass vlan');
          if (list !== 'all') list.forEach((v) => { if (!dev.vlans.includes(v)) dev.vlans.push(v); });
          // 真机：allow-pass 是在已放行列表上追加，不是替换
          ports.forEach((p) => {
            if (list === 'all' || p.allowedVlans === 'all') { p.allowedVlans = 'all'; return; }
            p.allowedVlans = [...new Set([...(p.allowedVlans || []), ...list])].sort((a, b) => a - b);
          });
          return { lines: [] };
        }
        if (args[1] === 'hybrid') {
          const n = parseInt(args[3], 10);
          if (isNaN(n)) return errWrong('port hybrid');
          if (!dev.vlans.includes(n)) dev.vlans.push(n);
          ports.forEach((p) => { p.vlan = n; });
          return { lines: [] };
        }
        return errWrong('port');
      }
      if (cmd === 'undo' && args[1] === 'port') {
        if (args[2] === 'trunk' && args[3] === 'allow-pass') {
          // undo port trunk allow-pass vlan <列表> 只去掉列出的 VLAN；all 或不带列表时全部去掉
          const rm = args[4] === 'vlan' && args[5] ? vlanList(args.slice(5).join(' ')) : 'all';
          if (!rm) return errWrong('undo port trunk allow-pass vlan');
          ports.forEach((p) => {
            if (rm === 'all') { p.allowedVlans = []; return; }
            const cur = p.allowedVlans === 'all' ? Array.from({ length: 4094 }, (_, i) => i + 1) : (p.allowedVlans || []);
            p.allowedVlans = cur.filter((v) => !rm.includes(v));
          });
          return { lines: [] };
        }
        if (args[2] === 'default') {
          ports.forEach((p) => { p.vlan = 1; });
          return { lines: [] };
        }
        return errWrong('undo port');
      }
      if (cmd === 'ip' && args[1] === 'address') {
        if (ports.some((p) => p.mode !== 'routed')) {
          return { lines: ['Error: Wrong parameter found at \'^\' position.', '// 提示：只有路由口才能直接配 IP，请先 undo portswitch，或在 Vlanif 接口下配置。'] };
        }
        const ip = args[2];
        if (String(args[4] || '').toLowerCase() !== 'sub') { const ce = ipAddrCheck(dev, ip, args[3], ports[0]); if (ce) return { lines: ce }; }
        const mask = parseMask(args[3]);
        if (!E.isValidIp(ip) || mask == null) return errWrong(!E.isValidIp(ip) ? ip : args[3]);
        ports.forEach((p) => { p.ip = ip; p.mask = mask; });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'ip' && args[2] === 'address') {
        ports.forEach((p) => { p.ip = null; p.mask = null; });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'portswitch') {
        ports.forEach((p) => { p.mode = 'routed'; p.vlan = 1; p.allowedVlans = 'all'; });
        return { lines: ['Info: The port has been switched to a Layer 3 port.'] };
      }
      if (cmd === 'portswitch') {
        if (isHost(dev)) return errUnrecognized(cmd);
        ports.forEach((p) => { p.mode = 'access'; });
        return { lines: ['Info: The port has been switched to a Layer 2 port.'] };
      }
      if (cmd === 'eth-trunk') {
        const n = parseInt(args[1], 10);
        if (isNaN(n)) return errWrong(args[1]);
        ports.forEach((p) => {
          p.trunkId = n;
          // 真机 Eth-Trunk 缺省是手工负载分担（manual），配了 mode lacp 才是 LACP
          if (p.trunkMode == null) p.trunkMode = (dev.xcfg && dev.xcfg.trunks && dev.xcfg.trunks[n] && dev.xcfg.trunks[n].mode) || 'manual';
        });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'eth-trunk') {
        ports.forEach((p) => { p.trunkId = null; });
        return { lines: [] };
      }
      if (cmd === 'mode') {
        if (!['lacp-static', 'manual'].includes(args[1])) return errWrong(args[1]);
        if (args[1] === 'manual' && args[2] !== 'load-balance') return errWrong('mode');
        ports.forEach((p) => { p.trunkMode = args[1] === 'manual' ? 'manual' : 'lacp'; });
        return { lines: [] };
      }
      if (cmd === 'stp') {
        if (args[1] === 'edged-port') {
          const v = args[2] === 'enable' || args[2] === undefined;
          ports.forEach((p) => { p.stpEdged = v; });
          return { lines: [] };
        }
        return errWrong('stp');
      }
      if (cmd === 'undo' && args[1] === 'stp' && args[2] === 'edged-port') {
        ports.forEach((p) => { p.stpEdged = false; });
        return { lines: [] };
      }
      if (cmd === 'bpdu-protection' || (cmd === 'stp' && args[1] === 'bpdu-protection')) {
        ports.forEach((p) => { p.bpduProtect = true; });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'bpdu-protection') {
        ports.forEach((p) => { p.bpduProtect = false; });
        return { lines: [] };
      }
      if (cmd === 'port-security') {
        if (args[1] === 'enable') {
          ports.forEach((p) => { p.portSec.enabled = true; });
          return { lines: [] };
        }
        if (args[1] === 'max-mac-num') {
          const n = parseInt(args[2], 10);
          if (isNaN(n) || n < 1) return errWrong(args[2]);
          ports.forEach((p) => { p.portSec.maxMac = n; });
          return { lines: [] };
        }
        return errWrong('port-security');
      }
      if (cmd === 'undo' && args[1] === 'port-security') {
        if (args[2] === 'enable') ports.forEach((p) => { p.portSec.enabled = false; });
        return { lines: [] };
      }
      if (cmd === 'ipv6') {
        if (args[1] === 'address') {
          const addr = E.normIpv6(args[2]);
          const pfx = parseInt(args[3], 10);
          if (!addr || isNaN(pfx) || pfx < 1 || pfx > 128) {
            return [...errWrong(args[2] || 'address'), '// 提示：写法为 ipv6 address 2001:db8:1::1 64。'];
          }
          if (!dev.ipv6Enabled) {
            return ['// 提示：还没在系统视图执行 ipv6（全局开启 IPv6），接口地址配了也不会生效。'];
          }
          ports.forEach((p) => {
            p.ipv6 = { addr, prefix: pfx };
          });
          return { lines: [] };
        }
        if (args[1] === 'enable') {
          if (!dev.ipv6Enabled) return { lines: ['// 提示：先到系统视图执行 ipv6 全局开启。'] };
          return { lines: [] };
        }
        if (args[1] === 'undo') {
          ports.forEach((p) => {
            p.ipv6 = null;
          });
          return { lines: [] };
        }
        return errUnrecognized('ipv6');
      }
      if (cmd === 'undo' && args[1] === 'ipv6' && args[2] === 'address') {
        ports.forEach((p) => {
          p.ipv6 = null;
        });
        return { lines: [] };
      }

      if (cmd === 'dhcp' && args[1] === 'select') {
        const mode = String(args[2] || 'global').toLowerCase();
        if (!['global', 'relay'].includes(mode)) return errWrong(args[2]);
        ports.forEach((p) => {
          p.dhcpSelect = mode === 'global';
          if (!p.dhcpRelay) p.dhcpRelay = { enabled: false, servers: [] };
          p.dhcpRelay.enabled = mode === 'relay';
        });
        const lines = [];
        if (mode === 'relay') lines.push('// 提示：中继还要在本接口配 dhcp relay server-ip <服务器地址>，并且本机要 dhcp enable。');
        if (!dev.dhcp.enabled) lines.push('// 提示：本机还没执行 dhcp enable，DHCP（含中继）不会生效。');
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'dhcp' && args[2] === 'select') {
        ports.forEach((p) => {
          p.dhcpSelect = false;
          if (p.dhcpRelay) p.dhcpRelay.enabled = false;
        });
        return { lines: [] };
      }
      if (cmd === 'dhcp' && args[1] === 'relay' && args[2] === 'server-ip') {
        const sip = args[3];
        if (!E.isValidIp(sip)) return errWrong(sip || 'server-ip');
        ports.forEach((p) => {
          if (!p.dhcpRelay) p.dhcpRelay = { enabled: false, servers: [] };
          if (!p.dhcpRelay.servers.includes(sip)) p.dhcpRelay.servers.push(sip);
        });
        const lines = [];
        if (!dev.dhcp.enabled) lines.push('// 提示：本机还没执行 dhcp enable，中继不会生效。');
        if (!ports.some((p) => p.dhcpRelay.enabled)) lines.push('// 提示：本接口还没配 dhcp select relay，只填 server-ip 不会生效。');
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'dhcp' && args[2] === 'relay' && args[3] === 'server-ip') {
        const sip = args[4];
        ports.forEach((p) => {
          if (p.dhcpRelay) p.dhcpRelay.servers = p.dhcpRelay.servers.filter((s) => s !== sip);
        });
        return { lines: [] };
      }
      if (cmd === 'traffic-filter') {
        const dir = args[1];
        const aclIdx = args.findIndex((a) => a.toLowerCase() === 'acl');
        const aclId = aclIdx > 0 ? parseInt(args[aclIdx + 1], 10) : NaN;
        if (!['inbound', 'outbound'].includes(dir) || isNaN(aclId)) return errWrong(!['inbound', 'outbound'].includes(dir) ? dir : args[aclIdx + 1]);
        if (!dev.acl.find((a) => a.id === aclId)) {
          return { lines: [`Error: ACL ${aclId} does not exist.`, `// 提示：请先在系统视图执行 acl number ${aclId} 创建该 ACL。`] };
        }
        ports.forEach((p) => {
          dev.aclBindings = dev.aclBindings.filter((b) => !(b.portId === p.id && b.direction === dir));
          dev.aclBindings.push({ portId: p.id, direction: dir, aclId });
        });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'traffic-filter') {
        const dir = args[2];
        ports.forEach((p) => {
          dev.aclBindings = dev.aclBindings.filter((b) => !(b.portId === p.id && b.direction === dir));
        });
        return { lines: [] };
      }
      if (cmd === 'nat' && args[1] === 'server') {
        const parsed = parseNatServerArgs(args);
        if (!parsed) {
          return [
            ...errWrong('nat server'),
            '// 提示：写法为 nat server [protocol tcp|udp] global <公网IP> [公网端口] inside <私网IP> [私网端口]。'
          ];
        }
        ports.forEach((p) => {
          if (!Array.isArray(p.natServers)) p.natServers = [];
          // 同一「公网地址 + 端口」视为同一条，后配的覆盖前面的
          p.natServers = p.natServers.filter(
            (x) => !(x.globalIp === parsed.globalIp && (x.globalPort || 0) === (parsed.globalPort || 0))
          );
          p.natServers.push(parsed);
        });
        const lines = [];
        const first = ports[0];
        if (first && first.ip && parsed.globalIp !== first.ip) {
          lines.push(
            `// 提示：global 地址 ${parsed.globalIp} 不是本接口地址（本接口是 ${first.ip}）—— 外部报文要能走到这里，网络上必须有到它的路由。`
          );
        }
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'nat' && args[2] === 'server') {
        // undo nat server                      → 清空本接口全部映射
        // undo nat server global <ip> [port]   → 删指定一条
        const gi = args.findIndex((a) => a.toLowerCase() === 'global');
        const gip = gi > 0 ? args[gi + 1] : null;
        const gport = gi > 0 && /^\d+$/.test(args[gi + 2] || '') ? parseInt(args[gi + 2], 10) : null;
        ports.forEach((p) => {
          if (!Array.isArray(p.natServers)) return;
          if (!gip) {
            p.natServers = [];
            return;
          }
          p.natServers = p.natServers.filter(
            (x) => !(x.globalIp === gip && (gport == null || (x.globalPort || 0) === gport))
          );
        });
        return { lines: [] };
      }
      if (cmd === 'nat') {
        if (args[1] !== 'outbound') {
          return [...errWrong('nat'), '// 提示：接口下 NAT 的写法为 nat outbound <ACL编号> [address-group <编号>]。'];
        }
        const aclId = parseInt(args[2], 10);
        if (isNaN(aclId)) return errWrong(args[2]);
        if (!dev.acl.find((a) => a.id === aclId)) {
          return { lines: [`Error: ACL ${aclId} does not exist.`, '// 提示：nat outbound 要用 ACL 指定需要转换的内网流量，请先创建该 ACL。'] };
        }
        const gi = args.findIndex((a) => a.toLowerCase() === 'address-group');
        const ag = gi > 0 ? parseInt(args[gi + 1], 10) : null;
        if (ag != null && !(dev.natAddrGroups || []).find((g) => g.id === ag)) {
          return { lines: [`Error: NAT address-group ${ag} does not exist.`, `// 提示：请先在系统视图执行 nat address-group ${ag} 创建公网地址池。`] };
        }
        ports.forEach((p) => { p.nat = { aclId, addrGroup: ag }; });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'nat' && args[2] === 'outbound') {
        ports.forEach((p) => { p.nat = null; });
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= Vlanif 视图 ================= */
    /* ================= VTY 用户界面视图 ================= */
    if (view === 'vty-view') {
      if (cmd === 'authentication-mode') {
        const m = (args[1] || '').toLowerCase();
        if (!['aaa', 'password', 'none'].includes(m)) return errWrong(args[1]);
        dev.vty.authMode = m;
        const lines = [];
        if (m === 'aaa' && !(dev.aaa && dev.aaa.enabled && (dev.aaa.users || []).length)) {
          lines.push('// 提示：选了 aaa 认证，但还没有本地用户 —— 先 aaa，再 local-user <名字> password irreversible-cipher <密码>。');
        }
        if (m === 'password' && !dev.vty.password) {
          lines.push('// 提示：password 模式还要 set authentication password cipher <密码>。');
        }
        return { lines };
      }
      if (cmd === 'set' && args[1] === 'authentication' && args[2] === 'password') {
        const rest = args.slice(3);
        const pwd = rest.length ? rest[rest.length - 1] : null;
        if (!pwd) return errWrong('password');
        dev.vty.password = pwd;
        return { lines: [] };
      }
      if (cmd === 'protocol' && args[1] === 'inbound') {
        const p = (args[2] || '').toLowerCase();
        if (!['telnet', 'ssh', 'all'].includes(p)) return errWrong(args[2]);
        dev.vty.protocol = p;
        return { lines: [] };
      }
      if (cmd === 'idle-timeout') {
        const n = parseInt(args[1], 10);
        if (isNaN(n)) return errWrong(args[1]);
        dev.vty.idleTimeout = n;
        return { lines: [] };
      }
      if (cmd === 'user' && args[1] === 'privilege' && args[2] === 'level') {
        const lv = parseInt(args[3], 10);
        if (isNaN(lv) || lv < 0 || lv > 15) return errWrong(args[3]);
        dev.vty.privilege = lv;
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= AAA 视图 ================= */
    if (view === 'aaa-view') {
      if (cmd === 'local-user') {
        const name = args[1];
        if (!name) return errWrong('local-user');
        if (!dev.aaa) dev.aaa = { enabled: true, users: [] };
        const ensure = () => {
          let u = dev.aaa.users.find((x) => x.name === name);
          if (!u) {
            u = { name, password: null, level: 0, serviceType: 'telnet' };
            dev.aaa.users.push(u);
          }
          return u;
        };
        if (args[2] === 'password') {
          const rest = args.slice(3);
          const pwd = rest.length ? rest[rest.length - 1] : null;
          if (!pwd) return errWrong('password');
          ensure().password = pwd;
          return { lines: [] };
        }
        if (args[2] === 'privilege' && args[3] === 'level') {
          const lv = parseInt(args[4], 10);
          if (isNaN(lv) || lv < 0 || lv > 15) return errWrong(args[4]);
          ensure().level = lv;
          return { lines: [] };
        }
        if (args[2] === 'service-type') {
          ensure().serviceType = args.slice(3).join(' ') || 'telnet';
          return { lines: [] };
        }
        return [...errWrong(args[2] || 'local-user'), '// 提示：local-user <名字> password irreversible-cipher <密码> | privilege level 0-15 | service-type telnet。'];
      }
      if (cmd === 'undo' && args[1] === 'local-user') {
        dev.aaa.users = (dev.aaa.users || []).filter((x) => x.name !== args[2]);
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= 子接口视图（单臂路由） ================= */
    if (view === 'subif-view') {
      const s = findSubif(dev, dev.cli.subifKey);
      if (!s) { quitView(dev); return errUnrecognized(cmd); }
      const port = E.Net.getPort(dev, s.parentPortId);

      if (cmd === 'dot1q' && args[1] === 'termination' && args[2] === 'vid') {
        const v = parseInt(args[3], 10);
        if (isNaN(v) || v < 1 || v > 4094) return errWrong(args[3]);
        s.vid = v;
        if (!dev.vlans.includes(v)) dev.vlans.push(v);
        const lines = [];
        // 只有交换机做单臂路由时，上联口才必须是 trunk（路由器以太口本身就是三层口，不需要）
        if (dev.type === 'switch' && port && port.mode !== 'trunk') {
          lines.push(
            `// 提示：父端口 ${port.name} 现在是 ${port.mode} 口。单臂路由的上联口要配 port link-type trunk + port trunk allow-pass vlan ${v}，` +
              '否则带标签的报文进不了这台设备。'
          );
        }
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'dot1q') {
        s.vid = null;
        return { lines: [] };
      }
      if (cmd === 'arp' && args[1] === 'broadcast' && args[2] === 'enable') {
        s.arpBroadcast = true;
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'arp' && args[2] === 'broadcast') {
        s.arpBroadcast = false;
        return { lines: [] };
      }
      if (cmd === 'ip' && args[1] === 'address') {
        const ip = args[2];
        { const ce = ipAddrCheck(dev, ip, args[3], s); if (ce) return { lines: ce }; }
        const mask = parseMask(args[3]);
        if (!E.isValidIp(ip) || mask == null) return errWrong(!E.isValidIp(ip) ? ip : args[3]);
        s.ip = ip;
        s.mask = mask;
        const lines = [];
        if (s.vid == null) {
          lines.push('// 提示：还没配 dot1q termination vid —— 这个子接口不知道自己属于哪个 VLAN，报文发不出去。');
        }
        if (!s.arpBroadcast) lines.push('// 提示：别忘 arp broadcast enable —— 单臂路由不下发这条，三层转发做不了 ARP。');
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'ip' && args[2] === 'address') {
        s.ip = null;
        s.mask = null;
        return { lines: [] };
      }
      if (cmd === 'description') {
        s.desc = args.slice(1).join(' ');
        return { lines: [] };
      }
      if (cmd === 'shutdown') {
        s.enabled = false;
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'shutdown') {
        s.enabled = true;
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    if (view === 'vlanif-view') {
      const vi = dev.vlanifs.find((v) => v.vlanId === dev.cli.vlanifId);
      if (!vi) { quitView(dev); return errUnrecognized(cmd); }

      if (cmd === 'ip' && args[1] === 'address') {
        const ip = args[2];
        if (String(args[4] || '').toLowerCase() !== 'sub') { const ce = ipAddrCheck(dev, ip, args[3], vi); if (ce) return { lines: ce }; }
        const mask = parseMask(args[3]);
        if (!E.isValidIp(ip) || mask == null) return errWrong(!E.isValidIp(ip) ? ip : args[3]);
        vi.ip = ip;
        vi.mask = mask;
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'ip' && args[2] === 'address') {
        vi.ip = null;
        vi.mask = null;
        return { lines: [] };
      }
      if (cmd === 'description') { vi.desc = args.slice(1).join(' '); return { lines: [] }; }
      if (cmd === 'vrrp') return vrrpCommands(dev, args) || errUnrecognized(cmd);
      if (cmd === 'undo' && args[1] === 'vrrp') return vrrpRemove(dev, args) || errUnrecognized(cmd);
      if (cmd === 'shutdown') { vi.enabled = false; return { lines: [] }; }
      if (cmd === 'undo' && args[1] === 'shutdown') { vi.enabled = true; return { lines: [] }; }
      if (cmd === 'ipv6' && args[1] === 'address') {
        const addr = E.normIpv6(args[2]);
        const pfx = parseInt(args[3], 10);
        if (!addr || isNaN(pfx) || pfx < 1 || pfx > 128) {
          return [...errWrong(args[2] || 'address'), '// 提示：写法为 ipv6 address 2001:db8:1::1 64。'];
        }
        if (!dev.ipv6Enabled) return ['// 提示：还没在系统视图执行 ipv6（全局开启 IPv6），地址配了也不会生效。'];
        vi.ipv6 = { addr, prefix: pfx };
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'ipv6' && args[2] === 'address') {
        vi.ipv6 = null;
        return { lines: [] };
      }
      if (cmd === 'ipv6' && args[1] === 'enable') {
        if (!dev.ipv6Enabled) return { lines: ['// 提示：先到系统视图执行 ipv6 全局开启。'] };
        return { lines: [] };
      }

      if (cmd === 'dhcp' && args[1] === 'select') {
        const mode = String(args[2] || 'global').toLowerCase();
        if (!['global', 'relay'].includes(mode)) return errWrong(args[2]);
        vi.dhcpSelect = mode === 'global';
        if (!vi.dhcpRelay) vi.dhcpRelay = { enabled: false, servers: [] };
        vi.dhcpRelay.enabled = mode === 'relay';
        const lines = [];
        if (mode === 'relay') lines.push('// 提示：中继还要配 dhcp relay server-ip <服务器地址>，并且本机要 dhcp enable。');
        if (!dev.dhcp.enabled) lines.push('// 提示：本机还没执行 dhcp enable，DHCP（含中继）不会生效。');
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'dhcp' && args[2] === 'select') {
        vi.dhcpSelect = false;
        if (vi.dhcpRelay) vi.dhcpRelay.enabled = false;
        return { lines: [] };
      }
      if (cmd === 'dhcp' && args[1] === 'relay' && args[2] === 'server-ip') {
        const sip = args[3];
        if (!E.isValidIp(sip)) return errWrong(sip || 'server-ip');
        if (!vi.dhcpRelay) vi.dhcpRelay = { enabled: false, servers: [] };
        if (!vi.dhcpRelay.servers.includes(sip)) vi.dhcpRelay.servers.push(sip);
        const lines = [];
        if (!dev.dhcp.enabled) lines.push('// 提示：本机还没执行 dhcp enable，中继不会生效。');
        if (!vi.dhcpRelay.enabled) lines.push('// 提示：本接口还没配 dhcp select relay，只填 server-ip 不会生效。');
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'dhcp' && args[2] === 'relay' && args[3] === 'server-ip') {
        const sip = args[4];
        if (vi.dhcpRelay) vi.dhcpRelay.servers = vi.dhcpRelay.servers.filter((s) => s !== sip);
        return { lines: [] };
      }
      // Vlanif 上应用 ACL：过滤该 VLAN 内主机进出三层的流量（最常用的 ACL 应用方式）
      if (cmd === 'traffic-filter') {
        const dir = args[1];
        const aclIdx = args.findIndex((a) => a.toLowerCase() === 'acl');
        const aclId = aclIdx > 0 ? parseInt(args[aclIdx + 1], 10) : NaN;
        if (!['inbound', 'outbound'].includes(dir) || isNaN(aclId)) return errWrong(!['inbound', 'outbound'].includes(dir) ? dir : args[aclIdx + 1]);
        if (!dev.acl.find((a) => a.id === aclId)) {
          return { lines: [`Error: ACL ${aclId} does not exist.`, `// 提示：请先在系统视图执行 acl number ${aclId} 创建该 ACL。`] };
        }
        dev.aclBindings = dev.aclBindings.filter((b) => !(b.vlanifId === vi.vlanId && b.direction === dir));
        dev.aclBindings.push({ vlanifId: vi.vlanId, direction: dir, aclId });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'traffic-filter') {
        dev.aclBindings = dev.aclBindings.filter((b) => !(b.vlanifId === vi.vlanId && b.direction === args[2]));
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= NAT 公网地址池视图 ================= */
    if (view === 'nat-group-view') {
      const g = (dev.natAddrGroups || []).find((x) => x.id === dev.cli.natGroupId);
      if (!g) { quitView(dev); return errUnrecognized(cmd); }

      if (cmd === 'section') {
        const index = parseInt(args[1], 10);
        const start = args[2];
        const end = args[3];
        if (isNaN(index)) return errWrong(args[1]);
        if (!E.isValidIp(start)) return errWrong(start);
        if (!E.isValidIp(end)) return errWrong(end);
        g.sections = g.sections.filter((s) => s.index !== index);
        g.sections.push({ index, start, end });
        g.sections.sort((a, b) => a.index - b.index);
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'section') {
        const index = parseInt(args[2], 10);
        g.sections = g.sections.filter((s) => s.index !== index);
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= Eth-Trunk 视图 ================= */
    if (view === 'trunk-view') {
      const members = dev.ports.filter((p) => p.trunkId === dev.cli.trunkId);
      if (!members.length) { quitView(dev); return errUnrecognized(cmd); }

      if (cmd === 'mode') {
        // 先校验再落配置，避免参数写错时配置已被改掉
        if (!['lacp-static', 'manual'].includes(args[1])) return errWrong(args[1]);
        if (args[1] === 'manual' && args[2] !== 'load-balance') return errWrong('mode');
        members.forEach((m) => { m.trunkMode = args[1] === 'manual' ? 'manual' : 'lacp'; });
        return { lines: [] };
      }
      if (cmd === 'ip' && args[1] === 'address') {
        const ip = args[2];
        const mask = parseMask(args[3]);
        if (!E.isValidIp(ip) || mask == null) return errWrong(!E.isValidIp(ip) ? ip : args[3]);
        members.forEach((m) => { m.mode = 'routed'; m.ip = ip; m.mask = mask; });
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'ip' && args[2] === 'address') {
        members.forEach((m) => { m.ip = null; m.mask = null; });
        return { lines: [] };
      }
      if (cmd === 'description') {
        members.forEach((m) => (m.desc = args.slice(1).join(' ')));
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= 地址池视图 ================= */
    if (view === 'pool-view') {
      const pool = dev.dhcp.pools.find((p) => p.name === dev.cli.poolName);
      if (!pool) { quitView(dev); return errUnrecognized(cmd); }

      if (cmd === 'network') {
        const net = args[1];
        const mi = args.findIndex((a) => a.toLowerCase() === 'mask');
        const mask = mi > 0 ? parseMask(args[mi + 1]) : null;
        if (!E.isValidIp(net) || mask == null) return errWrong(!E.isValidIp(net) ? net : args[mi + 1]);
        pool.network = E.networkOf(net, mask);
        pool.mask = mask;
        return { lines: [] };
      }
      if (cmd === 'gateway-list') {
        if (!E.isValidIp(args[1])) return errWrong(args[1]);
        pool.gateway = args[1];
        return { lines: [] };
      }
      if (cmd === 'dns-list') {
        if (!E.isValidIp(args[1])) return errWrong(args[1]);
        pool.dns = args[1];
        return { lines: [] };
      }
      if (cmd === 'excluded-ip-address') {
        if (!E.isValidIp(args[1])) return errWrong(args[1]);
        if (args[2] && (!E.isValidIp(args[2]) || E.ipToInt(args[2]) < E.ipToInt(args[1]))) return errWrong(args[2]);
        pool.excluded = pool.excluded || [];
        // 真机写法 excluded-ip-address 起 [止]，范围整体记一条（原来只记起始地址）
        pool.excluded.push(args[2] ? `${args[1]} ${args[2]}` : args[1]);
        return { lines: [] };
      }
      if (cmd === 'lease') {
        const n = parseInt(args[2], 10) || 1;
        pool.leaseDays = n;
        return { lines: [] };
      }
      if (cmd === 'static-bind') {
        return { lines: ['（本模拟器暂不校验静态绑定，配置已记录）'] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= ACL 视图 ================= */
    if (view === 'acl-view') {
      const acl = dev.acl.find((a) => a.id === dev.cli.aclId);
      if (!acl) { quitView(dev); return errUnrecognized(cmd); }

      if (cmd === 'rule') {
        let toks = args.slice(1);
        // 真机允许省略规则序号（自动按 5、10、15… 分配）；这里补上，别让 `rule permit ip source …` 被拒
        if (toks.length && !/^\d+$/.test(toks[0])) {
          const maxId = acl.rules.reduce((m, r) => Math.max(m, r.ruleId), -1);
          const st = acl.step || 5;
          toks = [String(maxId < 0 ? st : (Math.floor(maxId / st) + 1) * st), ...toks];
        }
        const parsed = parseAclRule(toks);
        if (parsed.err) return parsed.err;
        const rule = parsed.rule;
        acl.rules = acl.rules.filter((r) => r.ruleId !== rule.ruleId);
        acl.rules.push(rule);
        acl.rules.sort((x, y) => x.ruleId - y.ruleId);
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'rule') {
        if (String(args[2]).toLowerCase() === 'all') {
          acl.rules = [];
          return { lines: [] };
        }
        const ruleId = parseInt(args[2], 10);
        if (isNaN(ruleId)) return errWrong(args[2]);
        acl.rules = acl.rules.filter((r) => r.ruleId !== ruleId);
        return { lines: [] };
      }
      if (cmd === 'description') {
        acl.desc = args.slice(1).join(' ');
        return { lines: [] };
      }
      if (cmd === 'step') {
        const n = parseInt(args[1], 10);
        if (isNaN(n)) return errWrong(args[1]);
        acl.step = n;
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= OSPF 视图 ================= */
    if (view === 'ospf-view') {
      if (cmd === 'router-id') {
        if (!E.isValidIp(args[1])) return errWrong(args[1]);
        dev.ospf.routerId = args[1];
        return { lines: [] };
      }
      if (cmd === 'area') {
        const areaId = args[1];
        if (areaId == null) return errIncomplete('area');
        const norm = areaId === '0' ? '0.0.0.0' : areaId;
        if (!dev.ospf.areas.find((a) => String(a.areaId) === String(norm))) {
          dev.ospf.areas.push({ areaId: norm, networks: [] });
        }
        enterView(dev, 'ospf-area-view', { ospfPid: dev.ospf.pid, areaId: norm });
        return { lines: [] };
      }
      // 删除一个区域（连同它里面的 network）：改区域号时真机也是先 undo area 再重建
      if (cmd === 'undo' && args[1] === 'area') {
        const areaId = args[2];
        if (areaId == null) return errIncomplete('undo area');
        const norm = areaId === '0' ? '0.0.0.0' : areaId;
        const i = dev.ospf.areas.findIndex((a) => String(a.areaId) === String(norm));
        if (i >= 0) dev.ospf.areas.splice(i, 1);
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= OSPF 区域视图 ================= */
    // quit 从这里只回上一级（OSPF 视图），不会直接跳到系统视图
    if (view === 'ospf-area-view') {
      const area = dev.ospf.areas.find((a) => String(a.areaId) === String(dev.cli.areaId));
      if (!area) { quitView(dev); return errUnrecognized(cmd); }
      if (cmd === 'network') {
        const ip = args[1];
        const wcArg = args[2];
        if (!E.isValidIp(ip) || !E.isValidIp(wcArg)) return errWrong(!E.isValidIp(ip) ? ip : wcArg);
        // network 要写反掩码（通配符掩码）。学生常把子网掩码 255.255.255.0 写进来 ——
        // 那样一个网段都不会命中、邻居永远起不来，而且原版不会有任何报错。这里自动换算并提示。
        const lines = [];
        let wc = wcArg;
        if (isSubnetMask(wcArg)) {
          wc = maskToWildcard(wcArg);
          lines.push(`// 提示：network 用的是反掩码（通配符掩码），已把 ${wcArg} 换算成 ${wc}。`);
        }
        area.networks = area.networks.filter((n) => !(n.ip === ip && n.wildcard === wc));
        area.networks.push({ ip, wildcard: wc });
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'network') {
        area.networks = area.networks.filter((n) => !(n.ip === args[2] && n.wildcard === args[3]));
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    /* ================= RIP 视图 ================= */
    if (view === 'rip-view') {
      const rip = dev.rip || (dev.rip = { enabled: false, pid: null, version: 1, networks: [], silent: [] });
      if (cmd === 'version') {
        const v = parseInt(args[1], 10);
        if (v !== 1 && v !== 2) return errWrong(args[1]);
        rip.version = v;
        return {
          lines:
            v === 2
              ? ['// 提示：本机已用 v2（组播 224.0.0.9）。对端也必须配 version 2，否则两端学不到路由。']
              : ['// 提示：v1 用广播、只按主类网络通告（不能带反掩码）。对端也必须是不配 version 的 v1。']
        };
      }
      if (cmd === 'network') {
        const ip = args[1];
        if (!E.isValidIp(ip)) return errWrong(ip);
        const lines = [];
        let wildcard = null;
        if (args[2] != null) {
          if (!E.isValidIp(args[2])) return errWrong(args[2]);
          wildcard = isSubnetMask(args[2]) ? maskToWildcard(args[2]) : args[2];
          if (isSubnetMask(args[2])) lines.push(`// 提示：反掩码写法应为 ${wildcard}（这里已自动换算）。`);
        }
        rip.networks = rip.networks.filter((n) => n.ip !== ip);
        rip.networks.push({ ip, wildcard });
        return { lines };
      }
      if (cmd === 'undo' && args[1] === 'network') {
        rip.networks = rip.networks.filter((n) => n.ip !== args[2]);
        return { lines: [] };
      }
      if (cmd === 'silent-interface') {
        const t = args[1];
        if (!t) return errIncomplete('silent-interface');
        if (t.toLowerCase() === 'all') {
          rip.silent = ['all'];
          return { lines: [] };
        }
        const r = resolveIface(dev, t);
        if (!r || r.kind === 'trunk') return errWrong(t);
        const name = r.kind === 'eth' ? r.port.name : r.label;
        if (!rip.silent.includes(name)) rip.silent.push(name);
        return { lines: [] };
      }
      if (cmd === 'undo' && args[1] === 'silent-interface') {
        const t = args[2];
        if (!t) rip.silent = [];
        else {
          const r = resolveIface(dev, t);
          const name = r ? (r.kind === 'eth' ? r.port.name : r.label) : t;
          rip.silent = rip.silent.filter((x) => x !== name);
        }
        return { lines: [] };
      }
      return errUnrecognized(cmd);
    }

    // Linux 服务器上的未实现命令：用 bash 的口吻报错，别套 VRP 的 ^ 格式
    if (dev && dev.type === 'server' && dev.os === 'linux') {
      return { lines: [`bash: ${cmd}: command not found`, '// 输入 help 看这台服务器支持哪些命令'] };
    }
    return errUnrecognized(cmd);
  }
