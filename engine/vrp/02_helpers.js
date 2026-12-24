/* 华为命令行 · 小工具 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 小工具 ------------------------------ */

  const padEnd = (s, n) => (String(s) + ' '.repeat(n)).slice(0, n);
  const padStart = (s, n) => (' '.repeat(n) + String(s)).slice(-n);

  /* ------------------------------ 错误回显 ------------------------------
   * 真实 VRP 报错是「在出错词正下方对齐一个 ^，再跟一行 Error」：
   *   [SW1] vlan b 10
   *               ^
   *   Error: Unrecognized command found at '^' position.
   * 各命令分支只声明"错在哪"（kind + 词），由 execute() 拿到完整命令行和当时的
   * 提示符后统一展开成这两行，省得每个分支自己算列号。
   * -------------------------------------------------------------------- */
  const ERR = '\u0001ERR\u0001';
  const ERR_SEP = '\u0002';

  function errAt(kind, word) {
    return [ERR + kind + ERR_SEP + (word == null ? '' : word)];
  }
  function errUnrecognized(word) {
    return errAt('Unrecognized', word);
  }
  function errIncomplete(word) {
    return errAt('Incomplete', word);
  }
  function errWrong(word) {
    return errAt('Wrong parameter', word);
  }

  /** 在原始命令行里找 word 首个词的出现列号（字符偏移），找不到返回 0 */
  function columnOf(rawLine, word) {
    if (!word) return 0;
    const first = String(word).split(/\s+/)[0].toLowerCase();
    if (!first) return 0;
    const toks = String(rawLine).split(/(\s+)/);
    let pos = 0;
    for (const t of toks) {
      if (!t) continue;
      if (/^\s+$/.test(t)) {
        pos += t.length;
        continue;
      }
      if (t.toLowerCase() === first) return pos;
      pos += t.length;
    }
    return 0;
  }

  /** 把错误标记展开成 ^ 定位行 + Error 行 */
  function expandErrors(prompt, rawLine, lines) {
    if (!lines.some((l) => typeof l === 'string' && l.indexOf(ERR) === 0)) return lines;
    const out = [];
    for (const l of lines) {
      if (typeof l === 'string' && l.indexOf(ERR) === 0) {
        const body = l.slice(ERR.length);
        const sep = body.indexOf(ERR_SEP);
        const kind = body.slice(0, sep);
        const word = body.slice(sep + 1);
        out.push(' '.repeat(prompt.length + 1 + columnOf(rawLine, word)) + '^');
        // 真实 VRP 措辞：Unrecognized/Incomplete/Ambiguous 后面带 "command"，
        // 而 Wrong parameter / Too many parameters 直接跟 "found at '^' position."
        const needsCommand = !/parameter/i.test(kind);
        out.push(
          `Error: ${kind}${needsCommand ? ' command' : ''} found at '^' position.`
        );
      } else {
        out.push(l);
      }
    }
    return out;
  }

  /** 把 IPv4 掩码字符串转成前缀长度；支持 "24" 与 "255.255.255.0" */
  function parseMask(v) {
    return E.maskToPrefix(v);
  }

  /**
   * 接口配 IP 前的真机检查（VRP 配置指南「接口下配置IP地址不成功」表）：
   *   · 网络号 / 广播地址 / 0.x / 127.x / 组播、或掩码不连续 → Error: The specified IP address is invalid.
   *   · 和本机另一个接口同网段（互相包含也算） → Error: The specified address conflicts with another address.
   * self：当前接口对象（自己原来的地址不算冲突）；返回报错行或 null。冲突的接口名记在 dev.__ipConflictWith 给思科 / H3C 用。
   */
  function ipAddrCheck(dev, ip, maskArg, self) {
    dev.__ipConflictWith = null;
    if (!E.isValidIp(ip)) return null;
    const plen = E.maskToPrefix(maskArg);
    if (plen == null || (E.isValidIp(maskArg) && !isSubnetMask(maskArg) && maskArg !== '255.255.255.255')) return E.isValidIp(maskArg) ? ['Error: The specified IP address is invalid.'] : null;
    const v = E.ipToInt(ip) >>> 0, o1 = v >>> 24;
    if (o1 === 0 || o1 === 127 || o1 >= 224) return ['Error: The specified IP address is invalid.'];
    if (plen <= 30) {
      const host = v & (plen === 0 ? 0xffffffff : (0xffffffff >>> plen));
      const allOnes = plen === 0 ? 0xffffffff : (0xffffffff >>> plen);
      if (host === 0 || (host >>> 0) === (allOnes >>> 0)) return ['Error: The specified IP address is invalid.'];
    }
    const others = [];
    for (const p of dev.ports || []) if (p !== self && p.ip && p.mask != null) others.push({ name: p.name, ip: p.ip, mask: p.mask });
    for (const vi of dev.vlanifs || []) if (vi !== self && vi.ip && vi.mask != null) others.push({ name: 'Vlanif' + vi.vlanId, ip: vi.ip, mask: vi.mask });
    for (const sb of dev.subifs || []) if (sb !== self && sb.ip && sb.mask != null) others.push({ name: E.subifName ? E.subifName(dev, sb) : 'sub', ip: sb.ip, mask: sb.mask });
    for (const o of others) {
      const m = Math.min(o.mask, plen);
      const mk = m === 0 ? 0 : (0xffffffff << (32 - m)) >>> 0;
      if (((E.ipToInt(o.ip) >>> 0) & mk) === (v & mk)) {
        dev.__ipConflictWith = o.name;
        return ['Error: The specified address conflicts with another address.'];
      }
    }
    return null;
  }

  /**
   * 判断一个点分十进制地址是不是「子网掩码」（左边连续 1、右边连续 0，且不是 0.0.0.0）。
   * 用来识别学生把子网掩码写进本该写反掩码的地方（network / RIP 的 network）。
   */
  function isSubnetMask(s) {
    const parts = String(s).split('.').map((x) => parseInt(x, 10));
    if (parts.length !== 4 || parts.some((x) => isNaN(x) || x < 0 || x > 255)) return false;
    const bits = parts.map((p) => p.toString(2).padStart(8, '0')).join('');
    if (!/^1+0*$/.test(bits)) return false;
    return bits !== '0'.repeat(32);
  }

  /** 子网掩码取反 = 反掩码 */
  function maskToWildcard(s) {
    return String(s)
      .split('.')
      .map((x) => 255 - parseInt(x, 10))
      .join('.');
  }

  /* --------------------------- 视图栈（核心） ---------------------------
   * 真实 VRP 的视图是「一级一级进入、quit 一级一级退出」：
   *   <SW1> --system-view--> [SW1]
   *         --interface GE0/0/1--> [SW1-GigabitEthernet0/0/1]
   *         --vlan 10-->           [SW1-vlan10]
   *         --acl number 3000-->   [SW1-acl-adv-3000]
   *         --ospf 1-->            [SW1-ospf-1] --area 0--> [SW1-ospf-1-area-0.0.0.0]
   * quit 只回上一级，return 直接回用户视图。
   * -------------------------------------------------------------------- */

  /** 各子视图的上下文键，压栈 / 出栈时统一处理 */
  const VIEW_CTX_KEYS = [
    'ifaceId',
    'ifaceIds',
    'groupName',
    'vlanifId',
    'vlanId',
    'trunkId',
    'poolName',
    'aclId',
    'natGroupId',
    'ospfPid',
    'areaId',
    'ripPid',
    'subifKey',
    'uiType',
    'zoneName',
    'ruleName',
    'ipsecName',
    'ipsecSeq',
    'ikePeerName'
  ];

  /** 接口视图 / 端口组视图下当前被配置的端口列表 */
  function viewPorts(dev) {
    const c = dev.cli;
    if (c.view === 'portgroup-view' && c.groupName) {
      const g = (dev.portGroups || []).find((x) => x.name === c.groupName);
      if (g) return g.memberIds.map((id) => E.Net.getPort(dev, id)).filter(Boolean);
    }
    const ids = Array.isArray(c.ifaceIds) && c.ifaceIds.length ? c.ifaceIds : c.ifaceId ? [c.ifaceId] : [];
    return ids.map((id) => E.Net.getPort(dev, id)).filter(Boolean);
  }

  /** 把设备拉回「刚登录」的干净状态：用户视图 + 空视图栈 + 无待确认输入 */
  function resetCli(dev) {
    returnUserView(dev);
    dev.cli.pending = null;
  }

  /** 当前视图上下文快照 */
  function snapView(dev) {
    const c = dev.cli;
    const snap = { view: c.view };
    for (const k of VIEW_CTX_KEYS) snap[k] = c[k];
    return snap;
  }

  /** 进入子视图：当前视图压栈，再切到新视图 */
  function enterView(dev, view, ctx) {
    const st = dev.cli.stack;
    if (st.length > 32) st.shift(); // 异常兜底，避免无限增长
    st.push(snapView(dev));
    for (const k of VIEW_CTX_KEYS) dev.cli[k] = null;
    if (ctx) Object.assign(dev.cli, ctx);
    dev.cli.view = view;
  }

  /** quit：退回上一级视图 */
  function quitView(dev) {
    const prev = dev.cli.stack.pop();
    if (!prev) {
      resetCliCtx(dev);
      dev.cli.view = 'user-view';
      return;
    }
    for (const k of VIEW_CTX_KEYS) dev.cli[k] = prev[k] === undefined ? null : prev[k];
    dev.cli.view = prev.view;
  }

  function resetCliCtx(dev) {
    for (const k of VIEW_CTX_KEYS) dev.cli[k] = null;
  }

  /** return：直接回用户视图，视图栈清空 */
  function returnUserView(dev) {
    dev.cli.stack = [];
    resetCliCtx(dev);
    dev.cli.view = 'user-view';
  }

  /** 直接回到系统视图（在子视图里切换目标时用，不走「逐级 quit」） */
  function resetToSystemView(dev) {
    dev.cli.stack = [];
    resetCliCtx(dev);
    dev.cli.view = 'system-view';
  }

  function viewOf(dev) {
    return dev.cli.view;
  }

  function promptOf(dev) {
    if (global.NEX_CISCO && dev && dev.vendor === 'Cisco' && !dev.__vrp) return global.NEX_CISCO.promptOf(dev);
    const name = dev.hostname;
    switch (dev.cli.view) {
      case 'user-view':
        // 服务器按操作系统给真实提示符：Windows 是 cmd 的 C:\>，Linux 是 bash 的 [root@host 路径]#
        if (dev.type === 'server') {
          // vi 会话里，真机底部是 : 命令行
          if (dev.fs && dev.fs.editing) return ':';
          if (dev.os === 'linux') {
            const cwd = (dev.fs && dev.fs.cwd) || '/';
            const shown = cwd === '/root' ? '~' : cwd;
            return `[root@${String(name).toLowerCase()} ${shown}]#`;
          }
          return 'C:\\>';
        }
        return `<${name}>`;
      case 'system-view':
        return `[${name}]`;
      case 'vlan-view':
        return `[${name}-vlan${dev.cli.vlanId != null ? dev.cli.vlanId : ''}]`;
      case 'interface-view': {
        const p = E.Net.getPort(dev, dev.cli.ifaceId);
        return `[${name}-${p ? p.name : ''}]`;
      }
      case 'portgroup-view':
        // 真实 VRP：临时端口组与 interface range 都显示 [设备名-port-group]，
        // 永久端口组显示 [设备名-port-group-组名]。
        return `[${name}-port-group${dev.cli.groupName ? '-' + dev.cli.groupName : ''}]`;
      case 'vty-view':
        return `[${name}-ui-vty0-4]`;
      case 'aaa-view':
        return `[${name}-aaa]`;
      case 'subif-view': {
        const s = findSubif(dev, dev.cli.subifKey);
        return `[${name}-${s ? E.subifName(dev, s) : ''}]`;
      }
      case 'vlanif-view': {
        const vi = dev.vlanifs.find((v) => v.vlanId === dev.cli.vlanifId);
        return `[${name}-Vlanif${vi ? vi.vlanId : ''}]`;
      }
      case 'pool-view':
        return `[${name}-ip-pool-${dev.cli.poolName || ''}]`;
      case 'acl-view': {
        const id = dev.cli.aclId;
        const kind = id >= 2000 && id <= 2999 ? 'basic' : 'adv';
        return `[${name}-acl-${kind}-${id == null ? '' : id}]`;
      }
      case 'nat-group-view':
        return `[${name}-nat-address-group-${dev.cli.natGroupId == null ? '' : dev.cli.natGroupId}]`;
      case 'ospf-view':
        return `[${name}-ospf-${dev.cli.ospfPid || ''}]`;
      case 'ospf-area-view':
        return `[${name}-ospf-${dev.cli.ospfPid || ''}-area-${dev.cli.areaId || ''}]`;
      case 'rip-view':
        return `[${name}-rip-${dev.cli.ripPid || ''}]`;
      case 'trunk-view':
        return `[${name}-Eth-Trunk${dev.cli.trunkId || ''}]`;
      case 'zone-view':
        return `[${name}-zone-${dev.cli.zoneName || ''}]`;
      case 'policy-view':
        return `[${name}-policy-security]`;
      case 'policy-rule-view':
        return `[${name}-policy-security-rule-${dev.cli.ruleName || ''}]`;
      case 'ipsec-proposal-view':
        return `[${name}-ipsec-proposal-${dev.cli.ipsecName || ''}]`;
      case 'ipsec-policy-view':
        return `[${name}-ipsec-policy-${dev.cli.ipsecName || ''}-${dev.cli.ipsecSeq != null ? dev.cli.ipsecSeq : ''}]`;
      case 'ike-peer-view':
        return `[${name}-ike-peer-${dev.cli.ikePeerName || ''}]`;
      default:
        return `[${name}]`;
    }
  }
