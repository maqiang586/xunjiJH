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
        // 真机格式：空格分隔，连续号写成 a-b（如 1 10 20 30-33），all 显示 1-4094
        const rg = (arr) => { const v = [...new Set(arr.map(Number))].sort((a, b) => a - b), o = []; for (let i = 0; i < v.length; ) { let j = i; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; o.push(j > i ? v[i] + '-' + v[j] : String(v[i])); i = j + 1; } return o.join(' '); };
        list = p.allowedVlans === 'all' ? '1-4094' : rg(p.allowedVlans || []) || '-';
      } else if (p.mode === 'hybrid') {
        list = String(p.vlan);
      }
      out.push(padEnd(p.name, 24) + padEnd(type, 13) + padEnd(E.portVlan(p), 6) + list);
    }
    return out;
  }
