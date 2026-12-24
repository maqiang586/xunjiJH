/* 华为命令行 · IPsec VPN —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ======================= IPsec VPN ======================= */

  const IPSEC_ENC = ['des', '3des', 'aes-128', 'aes-192', 'aes-256'];
  const IPSEC_AUTH = ['md5', 'sha1', 'sha2-256', 'sha2-384', 'sha2-512'];

  const ipsecProposalOf = (dev, name) => (dev.ipsec.proposals || []).find((p) => p.name === name);
  const ikePeerOf = (dev, name) => (dev.ipsec.ikePeers || []).find((p) => p.name === name);
  const ipsecPolicyOf = (dev, name) => (dev.ipsec.policies || []).find((p) => p.name === name);

  /** 系统视图：ipsec proposal / ipsec policy / ike peer */
  function ipsecSystemCommands(dev, cmd, args) {
    if (cmd === 'ipsec' && String(args[1] || '').toLowerCase() === 'proposal') {
      const name = args[2];
      if (!name) return errIncomplete('proposal');
      if (!ipsecProposalOf(dev, name)) {
        dev.ipsec.proposals.push({ name, enc: 'aes-128', auth: 'sha2-256' });
      }
      enterView(dev, 'ipsec-proposal-view', { ipsecName: name });
      return { lines: [] };
    }
    if (cmd === 'ipsec' && String(args[1] || '').toLowerCase() === 'policy') {
      const name = args[2];
      if (!name) return errIncomplete('policy');
      const seq = parseInt(args[3], 10);
      if (isNaN(seq)) return errIncomplete('seq-number');
      if (String(args[4] || '').toLowerCase() !== 'isakmp') {
        return [
          ...errWrong(args[4] || 'isakmp'),
          '// 提示：写法为 ipsec policy <策略名> <序号> isakmp（isakmp 表示用 IKE 自动协商）。'
        ];
      }
      if (!ipsecPolicyOf(dev, name)) {
        dev.ipsec.policies.push({
          name, seq, aclId: null, peerName: null, proposalName: null, ifaceName: null, applied: false
        });
      }
      enterView(dev, 'ipsec-policy-view', { ipsecName: name, ipsecSeq: seq });
      return { lines: [] };
    }
    if (cmd === 'ike' && String(args[1] || '').toLowerCase() === 'peer') {
      const name = args[2];
      if (!name) return errIncomplete('peer');
      const ver = String(args[3] || 'v1').toLowerCase();
      if (!ikePeerOf(dev, name)) {
        dev.ipsec.ikePeers.push({ name, remoteAddress: null, psk: null, version: ver === 'v2' ? 2 : 1 });
      }
      enterView(dev, 'ike-peer-view', { ikePeerName: name });
      return { lines: [] };
    }
    return null;
  }

  function ipsecProposalCommands(dev, cmd, args) {
    const p = ipsecProposalOf(dev, dev.cli.ipsecName);
    if (!p) return null;
    if (cmd === 'esp') {
      const sub = String(args[1] || '').toLowerCase();
      if (sub === 'encryption-algorithm') {
        const a = String(args[2] || '').toLowerCase();
        if (IPSEC_ENC.indexOf(a) < 0) {
          return [...errWrong(args[2] || 'algorithm'), `// 提示：可选 ${IPSEC_ENC.join(' / ')}`];
        }
        p.enc = a;
        return { lines: [] };
      }
      if (sub === 'authentication-algorithm') {
        const a = String(args[2] || '').toLowerCase();
        if (IPSEC_AUTH.indexOf(a) < 0) {
          return [...errWrong(args[2] || 'algorithm'), `// 提示：可选 ${IPSEC_AUTH.join(' / ')}`];
        }
        p.auth = a;
        return { lines: [] };
      }
    }
    if (cmd === 'display' && args[1] === 'this') {
      return {
        lines: [
          `ipsec proposal ${p.name}`,
          ` esp encryption-algorithm ${p.enc}`,
          ` esp authentication-algorithm ${p.auth}`
        ]
      };
    }
    return null;
  }

  function ikePeerCommands(dev, cmd, args) {
    const p = ikePeerOf(dev, dev.cli.ikePeerName);
    if (!p) return null;
    if (cmd === 'pre-shared-key') {
      const kw = String(args[1] || '').toLowerCase();
      const key = kw === 'cipher' || kw === 'simple' ? args[2] : args[1];
      if (!key) return errIncomplete('pre-shared-key');
      p.psk = key;
      return { lines: [] };
    }
    if (cmd === 'remote-address') {
      const ip = args[args.length - 1];
      if (!E.isValidIp(ip)) return errWrong(ip || 'remote-address');
      p.remoteAddress = ip;
      return { lines: [] };
    }
    if (cmd === 'display' && args[1] === 'this') {
      const lines = [`ike peer ${p.name} v${p.version}`];
      if (p.remoteAddress) lines.push(` remote-address ${p.remoteAddress}`);
      if (p.psk) lines.push(' pre-shared-key cipher %^%#******%^%#');
      return { lines };
    }
    return null;
  }

  function ipsecPolicyCommands(dev, cmd, args) {
    const pol = ipsecPolicyOf(dev, dev.cli.ipsecName);
    if (!pol) return null;
    if (cmd === 'security' && String(args[1] || '').toLowerCase() === 'acl') {
      const id = parseInt(args[2], 10);
      if (isNaN(id)) return errWrong(args[2] || 'acl');
      if (!(dev.acl || []).some((a) => a.id === id)) {
        return [`Error: ACL ${id} does not exist.`, `// 提示：先 acl number ${id} 建好规则，再回来引用。`];
      }
      pol.aclId = id;
      return { lines: [] };
    }
    if (cmd === 'ike-peer') {
      const name = args[1];
      if (!name) return errIncomplete('ike-peer');
      if (!ikePeerOf(dev, name)) return [`Error: IKE peer ${name} does not exist.`];
      pol.peerName = name;
      return { lines: [] };
    }
    if (cmd === 'proposal') {
      const name = args[1];
      if (!name) return errIncomplete('proposal');
      if (!ipsecProposalOf(dev, name)) return [`Error: IPsec proposal ${name} does not exist.`];
      pol.proposalName = name;
      return { lines: [] };
    }
    if (cmd === 'display' && args[1] === 'this') {
      const lines = [`ipsec policy ${pol.name} ${pol.seq} isakmp`];
      if (pol.aclId != null) lines.push(` security acl ${pol.aclId}`);
      if (pol.peerName) lines.push(` ike-peer ${pol.peerName}`);
      if (pol.proposalName) lines.push(` proposal ${pol.proposalName}`);
      return { lines };
    }
    return null;
  }

  /** display ipsec / display ike 的各种表（a 是完整参数数组，a[1]=ipsec|ike，a[2]=子项） */
  function ipsecDisplay(dev, a) {
    const kind = String(a[2] || '').toLowerCase();

    if (kind === 'proposal') {
      const list = dev.ipsec.proposals || [];
      if (!list.length) return ['// 没有 IPsec 提议（系统视图：ipsec proposal <名字>）'];
      const lines = [' IPSec proposal name:'];
      for (const p of list) {
        lines.push(`   ${p.name}: ESP, ${p.enc}, ${p.auth}`);
      }
      return lines;
    }

    if (kind === 'policy') {
      const list = dev.ipsec.policies || [];
      if (!list.length) return ['// 没有 IPsec 策略（系统视图：ipsec policy <名字> <序号> isakmp）'];
      const lines = [' IPSec policy name:', `   ${padEnd('name', 14)}${padEnd('seq', 6)}${padEnd('ACL', 8)}${padEnd('IKE peer', 14)}${padEnd('Proposal', 14)}Applied`];
      for (const p of list) {
        lines.push(
          `   ${padEnd(p.name, 14)}${padEnd(String(p.seq), 6)}${padEnd(String(p.aclId == null ? '-' : p.aclId), 8)}` +
          `${padEnd(p.peerName || '-', 14)}${padEnd(p.proposalName || '-', 14)}` +
          (p.applied ? `yes (${p.ifaceName})` : 'no')
        );
      }
      return lines;
    }

    if (kind === 'sa') {
      const list = dev.ipsec.sas || [];
      if (!list.length) {
        return [
          '// 当前没有已建立的 IPsec SA',
          '// 常见原因：没有流量触发（先 ping 一下对端网段）、两端 ACL 不对称、预共享密钥不一致'
        ];
      }
      const lines = ['Number of SAs: ' + list.length];
      for (const s of list) {
        lines.push(`  SPI: ${s.spi}  Mode: ${s.mode}  Protocol: ${s.proto}`);
        lines.push(`    Source     : ${s.src}`);
        lines.push(`    Destination: ${s.dst}`);
        lines.push(`    Policy     : ${s.policy}  (peer ${s.peerName})  Packets: ${s.count || 1}`);
      }
      return lines;
    }

    if (kind === 'peer') {
      const list = dev.ipsec.ikePeers || [];
      if (!list.length) return ['// 没有 IKE 对端（系统视图：ike peer <名字> v2）'];
      const lines = [];
      for (const p of list) {
        lines.push(` IKE Peer: ${p.name}  version: v${p.version}`);
        lines.push(`   remote address   : ${p.remoteAddress || '(未配置)'}`);
        lines.push(`   pre-shared-key   : ${p.psk ? '******' : '(未配置)'}`);
      }
      return lines;
    }

    return ['// 用法：display ipsec proposal | policy | sa ；display ike peer | sa'];
  }

  function dispatchDisplay(dev, args) {
    const a = args.map((x) => x.toLowerCase());
    const rest = args.slice(1);

    if (!a[1]) return cmdDisplayVersion(dev);
    switch (a[1]) {
      case 'version':
        return cmdDisplayVersion(dev);
      case 'security-policy':
        return fwPolicyTable(dev);
      case 'vrrp':
        return vrrpDisplayLines(dev, String(a[2] || '').toLowerCase() === 'brief');
      case 'ipsec':
        return ipsecDisplay(dev, a);
      case 'ike':
        return ipsecDisplay(dev, a);
      case 'firewall':
        // display firewall session table / display firewall zone
        if (a[2] === 'session') return fwSessionTable(dev);
        if (a[2] === 'zone') return fwZoneTable(dev);
        return errUnrecognized(a[1]);
      case 'current-configuration':
        return cmdDisplayCurrentConfig(dev);
      case 'this':
        return cmdDisplayThis(dev);
      case 'ip':
        if (a[2] === 'interface' && a[3] === 'brief') return cmdDisplayIpInterfaceBrief(dev);
        if (a[2] === 'routing-table') return cmdDisplayIpRoutingTable(dev);
        if (a[2] === 'pool') return cmdDisplayIpPool(dev, String(rest[2] || '').toLowerCase() === 'name' ? rest[3] : rest[2]);
        return errUnrecognized('display ip');
      case 'interface':
        if (a[2] === 'brief') return cmdDisplayInterfaceBrief(dev);
        return cmdDisplayInterface(dev, rest.slice(1).join(''));
      case 'port':
        if (a[2] === 'vlan') return cmdDisplayPortVlan(dev);
        return errUnrecognized('display port');
      case 'vlan':
        return cmdDisplayVlan(dev, rest[1]);
      case 'mac-address':
        return cmdDisplayMacAddress(dev);
      case 'arp':
        return cmdDisplayArp(dev);
      case 'stp':
        if (a[2] === 'brief') return cmdDisplayStpBrief(dev);
        return cmdDisplayStp(dev);
      case 'eth-trunk':
        return cmdDisplayEthTrunk(dev, a[2] != null && /^\d+$/.test(a[2]) ? a[2] : null);
      case 'ospf':
        if (a[2] === 'peer') return cmdDisplayOspfPeer(dev, a[3] === 'brief');
        if (a[2] === 'routing') return cmdDisplayOspfRouting(dev);
        if (a[2] === 'interface') return cmdDisplayOspfInterface(dev);
        if (a[2] === 'brief') return cmdDisplayOspfBrief(dev);
        return errUnrecognized('display ospf');
      case 'rip':
        // display rip [进程号] route / neighbor：真机进程号可写可不写
        if (/^\d+$/.test(a[2] || '')) a.splice(2, 1);
        if (a[2] === 'route') return cmdDisplayRipRoute(dev);
        if (a[2] === 'routing') return cmdDisplayRipRouting(dev);
        if (a[2] === 'neighbor' || a[2] === 'peer') return cmdDisplayRipNeighbor(dev);
        return cmdDisplayRip(dev);
      case 'port-security':
        return cmdDisplayPortSecurity(dev);
      case 'acl':
        return cmdDisplayAcl(dev, rest[1]);
      case 'nat':
        if (a[2] === 'session') return cmdDisplayNatSession(dev);
        if (a[2] === 'outbound') return cmdDisplayNatOutbound(dev);
        if (a[2] === 'server') return cmdDisplayNatServer(dev);
        return errUnrecognized('display nat');
      case 'ipv6':
        if (a[2] === 'interface') return cmdDisplayIpv6Interface(dev, a[3] === 'brief');
        if (a[2] === 'routing-table') return cmdDisplayIpv6Routing(dev);
        if (a[2] === 'neighbors' || a[2] === 'neighbor') return cmdDisplayIpv6Neighbors(dev);
        return errUnrecognized('display ipv6');
      case 'port-group':
        return cmdDisplayPortGroup(dev, rest[1]);
      case 'saved-configuration':
        return dev.savedConfig ? ['#', ...dev.savedConfig, 'return'] : ['Error: The saved configuration file does not exist.'];
      default:
        return errUnrecognized('display');
    }
  }
