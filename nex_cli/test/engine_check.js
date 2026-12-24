/* 与模拟器对照：xunjiJH 的 743 条命令表（test/cmd_gap.json，每条都在模拟器里真敲过）
 * 逐条用补全模块 expand() 解析，统计三家各有多少条能被补全模块认出；再把每条缩写成「每个关键字取最短唯一前缀」，
 * 检查 expand 能还原成原命令。用法：node test/engine_check.js [cmd_gap.json 路径]
 * 退出码：识别率低于门限（华为 / H3C / 思科都要 ≥ 门限）返回 1。 */
const fs = require('fs'), path = require('path');
require('./repo_lib/cmdlib.js'); require('./repo_lib/cmdlib_vrp.js'); require('./repo_lib/cmdlib_cisco.js');
require('../cli/errors.js'); require('../cli/cmdlib_h3c.js');
const C = require('../cli/complete.js');
const A = require('../cli/adapter_xunji.js');
const file = process.argv[2] || path.join(__dirname, 'repo_lib', 'cmd_gap.json');
const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
const VMAP = {
  '用户视图': 'user', '系统视图': 'system', '接口视图(交换)': 'interface', '接口视图(路由)': 'interface', '接口视图': 'interface', 'VLAN视图': 'vlan', 'Vlanif视图': 'vlanif', 'Vlan-interface视图': 'vlanif',
  'Eth-Trunk视图': 'trunk', '聚合口视图': 'interface', '子接口视图': 'subif', 'OSPF视图': 'ospf', 'OSPF区域视图': 'ospf-area', 'RIP视图': 'rip', 'BGP视图': 'bgp',
  'ACL视图(高级)': 'acl', 'ACL视图(基本)': 'acl', '地址池视图': 'pool', 'AAA视图': 'aaa', 'VTY视图': 'vty', '安全区域视图': 'zone', '安全策略规则视图': 'policy-rule',
  'NAT策略规则视图': 'nat-policy-rule', 'IPsec提议视图': 'ipsec-proposal', 'IKE对端视图': 'ike-peer', 'MSTP域视图': 'mst-region', '端口组视图': 'portgroup', '本地用户视图': 'luser',
  '用户模式': 'user', '特权模式': 'priv', '全局配置': 'config', '接口配置(交换)': 'if', '接口配置(路由)': 'if', '子接口配置': 'subif', 'SVI配置': 'if', 'VLAN配置': 'vlan',
  'Port-channel配置': 'if', 'OSPF配置': 'router', 'RIP配置': 'router', 'EIGRP配置': 'router', 'BGP配置': 'router', 'DHCP池配置': 'dhcp', '扩展ACL配置': 'nacl', '标准ACL配置': 'nacl',
  'Line配置': 'line', 'Console配置': 'line', 'ASA全局配置': 'config', 'ASA接口配置': 'if', 'ASA对象配置': 'obj'
};
const VEND = { '华为': 'huawei', 'H3C': 'h3c', '思科': 'cisco' };
// 第一轮：只用命令库（不含 743 表）时的覆盖率，作参考
function coverage() { const s = {}; for (const r of rows) { const v = VEND[r['厂商']]; if (!v || r['状态'] === '不支持') continue; const view = VMAP[r['视图']] || r['视图']; const cmd = String(r['命令']).replace(/<[^>]*>/g, 'X').trim(); s[v] = s[v] || [0, 0]; s[v][1]++; if (C.expand(cmd, { vendor: v, view }).ok) s[v][0]++; } return s; }
const libOnly = coverage();
const loaded = A.loadGapTable(rows);
const st = {}; const miss = {};
for (const r of rows) {
  const v = VEND[r['厂商']]; if (!v || r['状态'] === '不支持') continue;
  const view = VMAP[r['视图']] || r['视图'];
  const cmd = String(r['命令']).replace(/<[^>]*>/g, 'X').trim();
  if (!cmd) continue;
  st[v] = st[v] || { 总: 0, 识别: 0, 缩写还原: 0 };
  st[v].总++;
  const ctx = { vendor: v, view };
  const e = C.expand(cmd, ctx);
  if (e.ok) {
    st[v].识别++;
    // 缩写：每个关键字取能唯一识别的最短前缀（至少 2 个字母）
    const toks = cmd.split(/\s+/); let ab = [];
    for (let i = 0; i < toks.length; i++) {
      let pick = toks[i];
      if (/^[a-z][a-z-]+$/i.test(toks[i])) for (let n = 2; n < toks[i].length; n++) { const t = ab.concat([toks[i].slice(0, n)], toks.slice(i + 1)).join(' '); const x = C.expand(t, ctx); if (x.ok && x.full === e.full) { pick = toks[i].slice(0, n); break; } }
      ab.push(pick);
    }
    const back = C.expand(ab.join(' '), ctx);
    if (back.ok && back.full === e.full) st[v].缩写还原++;
  } else { (miss[v] = miss[v] || []).push(`${r['视图']} | ${r['命令']} → ${e.error.kind}`); }
}
const out = {};
Object.keys(st).forEach((v) => { out[v] = `${st[v].识别}/${st[v].总}（${(st[v].识别 / st[v].总 * 100).toFixed(1)}%），缩写还原 ${st[v].缩写还原}/${st[v].识别}`; });
console.log(JSON.stringify({ 只用命令库时: Object.fromEntries(Object.entries(libOnly).map(([k, a]) => [k, a[0] + '/' + a[1]])), 并入命令表条数: loaded, 对照: out, 未识别示例: Object.fromEntries(Object.entries(miss).map(([k, a]) => [k, a.slice(0, 12)])) }, null, 1));
const TH = +(process.env.NEX_CLI_TH || 100);
const bad = Object.keys(st).filter((v) => st[v].识别 / st[v].总 * 100 < TH || st[v].缩写还原 !== st[v].识别);
console.log(bad.length ? `对照未达标：${bad.join('、')}（门限 ${TH}%）` : `对照达标（门限 ${TH}%，缩写全部还原）`);
process.exitCode = bad.length ? 1 : 0;
