/* 华为命令行 · display port vlan —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------- display port vlan ------------------------- */

  function cmdDisplayPortVlan(dev) {
    const out = [
      padEnd('Port', 24) + padEnd('Link Type', 13) + padEnd('PVID', 6) + 'Trunk VLAN List',
      '-'.repeat(79)
    ];
    for (const p of dev.ports) {
      if (p.mode === 'routed') continue;
      const type = p.mode === 'trunk' ? 'trunk' : p.mode === 'hybrid' ? 'hybrid' : 'access';
      let list = '-';
      if (p.mode === 'trunk') {
        list = p.allowedVlans === 'all' ? 'all' : (p.allowedVlans || []).join(', ') || '-';
      } else if (p.mode === 'hybrid') {
        list = String(p.vlan);
      }
      out.push(padEnd(p.name, 24) + padEnd(type, 13) + padEnd(E.portVlan(p), 6) + list);
    }
    return out;
  }
