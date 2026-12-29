/* NEX_IOVERIFY · 用例与夹具（小哈 2026-12-29）。只是测试数据，不改导出导入行为。
 * scenarios：往返场景（载入实验 + 成品配置 + 备注 / 分区框 / 连线质量 / crc 模拟故障）
 * multi：一个文件多份拓扑
 * errors：错误用例。text 可为字符串或 (window) => 字符串；check(r) 判定「实际行为是否与预期一致」。
 *   r = { ret, threw, toasts[], modal, libDelta, devDelta, loadMsg, errs[] } */
'use strict';
const oldV1 = (w) => { w.NE.UI.loadLab('static'); w.NE.UI.persist(); return w.localStorage.getItem(w.NE.UI.LS_KEY); }; // 旧版：直接是画布存档对象（无 format / topologies）
const packWith = (w, patch) => { w.NE.UI.loadLab('static'); w.NE.UI.persist(); const o = { format: 'nex-topo', version: 2, exported: '2026-12-29 16:00', topologies: [{ name: 'V', note: '', time: '2026-12-29 16:00', data: JSON.parse(w.localStorage.getItem(w.NE.UI.LS_KEY)) }] }; patch(o); return JSON.stringify(o); };
const cfgHead = '@topology v1\n@device 0 AR2220 100 100 RA\n@device 1 AR2220 400 100 RB\n@cable 0 GigabitEthernet0/0/0 1 GigabitEthernet0/0/0\n@end\n';
const blk = (h, m, lines) => '==========\n设备：' + h + '（' + m + '）\n==========\n' + lines.join('\n') + '\n';
module.exports = {
  scenarios: [
    { id: 'HW', lab: 'ospf', name: '往返-华为OSPF', extras: true, ping: ['PC1', '192.168.2.10'] },
    { id: 'CS', lab: 'c-ospf', name: '往返-思科OSPF', extras: true, ping: ['PC1', '192.168.2.10'] }
  ],
  multi: [{ lab: 'vlan-basic', name: '多份-1 VLAN' }, { lab: 'static', name: '多份-2 静态' }, { lab: 'acl', name: '多份-3 ACL' }],
  errors: [
    { id: 'E-A1', via: 'topo', case: '空内容', inputDesc: "importText('')", text: '', file: 'empty.nettopo.json', expect: '不进图库，给出提示，不抛异常', check: (r) => !r.threw && r.libDelta === 0 && (r.toasts.length || r.modal), note: '空文本不是 JSON，按配置文本路径处理' },
    { id: 'E-A2', via: 'topo', case: '没有选文件（内容为 undefined）', inputDesc: 'importText(undefined)', text: undefined, file: '', expect: '不进图库，不抛异常', check: (r) => !r.threw && r.libDelta === 0, note: '浏览器文件框「取消」不会调用导入；这里模拟上游传空' },
    { id: 'E-A3', via: 'topo', case: '不是 JSON 的乱码', inputDesc: "importText('%%%garbage%%%')", text: '%%%garbage%%%', file: 'bad.nettopo.json', expect: '不进图库，提示没找到能识别的内容', check: (r) => !r.threw && r.libDelta === 0 && /没找到能识别|没有.*表头|读不出/.test(r.toasts.join(' ') + ' ' + r.modal + ' ' + JSON.stringify(r.ret)) },
    { id: 'E-A4', via: 'topo', case: '截断的 JSON（导出文件只下载了一半）', inputDesc: '有效导出文本截掉后半', text: (w) => { const s = packWith(w, () => {}); return s.slice(0, Math.floor(s.length / 2)); }, file: 'half.nettopo.json', expect: '不进图库，给出提示，不抛异常', check: (r) => !r.threw && r.libDelta === 0 && (r.toasts.length || r.modal) },
    { id: 'E-A5', via: 'topo', case: 'JSON 对象但没有拓扑字段', inputDesc: "importText('{\"a\":1}')", text: '{"a":1}', file: 'x.json', expect: '不进图库，给出提示', check: (r) => !r.threw && r.libDelta === 0 && (r.toasts.length || r.modal) },
    { id: 'E-A6', via: 'topo', case: 'format 正确但 topologies 为空', inputDesc: '{"format":"nex-topo","version":2,"topologies":[]}', text: '{"format":"nex-topo","version":2,"topologies":[]}', file: 'none.nettopo.json', expect: '提示「文件里没有可用的拓扑」，图库不变', check: (r) => r.libDelta === 0 && r.toasts.some((m) => /文件里没有可用的拓扑/.test(m)) },
    { id: 'E-A7', via: 'topo', case: '拓扑里没有设备', inputDesc: 'topologies[0].data.devices = []', text: (w) => packWith(w, (o) => { o.topologies[0].data.devices = []; }), file: 'nodev.nettopo.json', expect: '跳过该份，提示「文件里没有可用的拓扑」', check: (r) => r.libDelta === 0 && r.toasts.some((m) => /文件里没有可用的拓扑/.test(m)) },
    { id: 'E-A8', via: 'topo', case: '旧版文件（直接是画布存档对象，无 format）', inputDesc: '旧版导出：{devices, cables, labels, seq, pan}', text: oldV1, file: '旧版拓扑.json', expect: '兼容：进图库，名称取文件名「旧版拓扑」并打开', check: (r) => r.libDelta === 1 && r.toasts.some((m) => /已导入 1 个拓扑/.test(m)) },
    { id: 'E-A9', via: 'topo', case: '版本号 version = 1', inputDesc: 'version 改成 1', text: (w) => packWith(w, (o) => { o.version = 1; }), file: 'v1.nettopo.json', expect: '记录：是否接受', check: (r) => !r.threw, note: '导入不检查 version 字段（记录实际：见「实际」列）' },
    { id: 'E-A10', via: 'topo', case: '未来版本 version = 99', inputDesc: 'version 改成 99', text: (w) => packWith(w, (o) => { o.version = 99; }), file: 'v99.nettopo.json', expect: '记录：是否接受、有无提示', check: (r) => !r.threw, note: '导入不检查 version；未来格式若改结构可能静默读错（风险，未修）' },
    { id: 'E-A11', via: 'topo', case: '缺 format 只有 topologies', inputDesc: '删掉 format 字段', text: (w) => packWith(w, (o) => { delete o.format; }), file: 'nofmt.nettopo.json', expect: '兼容：仍按拓扑文件导入', check: (r) => r.libDelta === 1 },
    { id: 'E-A12', via: 'topo', case: '设备记录损坏（缺 ports）', inputDesc: 'devices[0].ports 删除', text: (w) => packWith(w, (o) => { delete o.topologies[0].data.devices[0].ports; }), file: 'broken.nettopo.json', thenLoad: true, expect: '不抛异常；打开时要么恢复、要么提示读不出', check: (r) => !r.threw && !/抛异常/.test(r.loadMsg), note: '打开（图库点该拓扑）时的实际行为见「实际」列' },
    { id: 'E-A13', via: 'topo', case: 'data 是字符串形式（旧导出里的 data 字段）', inputDesc: 'topologies[0].data 为 JSON 字符串', text: (w) => packWith(w, (o) => { o.topologies[0].data = JSON.stringify(o.topologies[0].data); }), file: 'strdata.nettopo.json', expect: '兼容：进图库', check: (r) => r.libDelta === 1 },
    { id: 'E-B1', via: 'config', prep: 'empty', case: '配置文本为空', inputDesc: "importConfigText('')", text: '', file: 'empty.txt', expect: '不建设备，提示没找到能识别的配置', check: (r) => r.devDelta === 0 && r.ret && r.ret.ok === false && /没找到能识别的配置/.test(r.ret.message) },
    { id: 'E-B2', via: 'config', prep: 'empty', case: '没有表头的纯命令，且没有选中设备', inputDesc: "'sysname X\\ninterface GigabitEthernet0/0/0'", text: 'sysname X\ninterface GigabitEthernet0/0/0\n ip address 1.1.1.1 24\n', file: 'nohead.txt', expect: '不建设备，提示缺「设备：名字（型号）」表头', check: (r) => r.devDelta === 0 && r.ret && r.ret.ok === false && /表头/.test(r.ret.message) },
    { id: 'E-B3', via: 'config', prep: 'empty', case: '@device 型号认不出', inputDesc: '@device 0 NOSUCHMODEL …', text: '@topology v1\n@device 0 NOSUCHMODEL 100 100 RX\n@end\n' + blk('RX', 'NOSUCH', ['sysname RX']), file: 'badmodel.txt', expect: '跳过该设备并给出警告「型号 … 认不出，已跳过」', check: (r) => r.devDelta === 0 && JSON.stringify(r.ret).includes('认不出') },
    { id: 'E-B4', via: 'config', prep: 'empty', case: '@cable 指向不存在的设备序号', inputDesc: '@cable 0 … 9 …', text: '@topology v1\n@device 0 AR2220 100 100 RA\n@cable 0 GigabitEthernet0/0/0 9 GigabitEthernet0/0/0\n@end\n' + blk('RA', 'AR2220', ['sysname RA']), file: 'badcable.txt', expect: '设备照建，连线跳过并警告「设备缺失」', check: (r) => r.devDelta === 1 && JSON.stringify(r.ret).includes('设备缺失') },
    { id: 'E-B5', via: 'config', prep: 'empty', case: '@cable 端口不存在', inputDesc: '@cable 0 GigabitEthernet9/9/9 …', text: cfgHead.replace('@cable 0 GigabitEthernet0/0/0', '@cable 0 GigabitEthernet9/9/9') + blk('RA', 'AR2220', ['sysname RA']) + blk('RB', 'AR2220', ['sysname RB']), file: 'badport.txt', expect: '两台设备照建，连线跳过并警告「端口不存在」', check: (r) => r.devDelta === 2 && JSON.stringify(r.ret).includes('端口不存在') },
    { id: 'E-B6', via: 'config', prep: 'empty', case: '缺 @end', inputDesc: '@topology 段没有 @end', text: cfgHead.replace('@end\n', '') + blk('RA', 'AR2220', ['sysname RA']) + blk('RB', 'AR2220', ['sysname RB']), file: 'noend.txt', expect: '记录：是否仍能建出设备与连线', check: (r) => !r.threw, note: '记录实际' },
    { id: 'E-B7', via: 'config', prep: 'empty', case: '设备段里有引擎不支持的命令', inputDesc: "RA 段加 'frobnicate everything'", text: cfgHead + blk('RA', 'AR2220', ['sysname RA', 'frobnicate everything']) + blk('RB', 'AR2220', ['sysname RB']), file: 'unsupported.txt', expect: '导入完成但标「有部分命令未生效」，列出失败命令', check: (r) => r.ret && r.ret.ok && r.ret.bad && r.toasts.some((m) => /有部分命令未生效/.test(m)) },
    { id: 'E-B8', via: 'config', prep: 'empty', case: '只有 display current-configuration 文本（单台、无 @topology）', inputDesc: "'设备：RA（AR2220）' 段 + 配置", text: blk('RA', 'AR2220', ['sysname RA', 'interface GigabitEthernet0/0/0', ' ip address 10.9.9.1 255.255.255.0']), file: 'single.txt', expect: '新建 1 台设备并配置', check: (r) => r.ret && r.ret.ok && r.devDelta === 1 }
  ]
};
