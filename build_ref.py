# 仅用于生成对照版（原版引擎 + 历史补丁）：NETSIM_REF=1 python3 build_ref.py test/ref.html
"""把 NE_HWSIM（MIT）+ 我们的模块 组装成一个 HTML。
模块：cmdlib.js / cmdlib_vrp.js（命令库）、labs_answers.js（方案库）、hark_ext.js（引擎扩展）、hark_ui.js（界面扩展）
对原文件只加 5 个很小的挂钩，其余全部在我们的模块里。"""
import re, sys
SRC = 'vendor/NE_HWSIM.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html'
s = open(SRC, encoding='utf8').read()

# 0) 替换计划：原引擎的模块逐块换成 MQ 自有模块。已替换的块在这里整块删掉。
def drop_block(tag, insert=''):
    global s
    i = s.index(tag)
    a = s.rindex('<script>', 0, i)
    b = s.index('</script>', i) + len('</script>\n')
    s = s[:a] + insert + s[b:]

def fragments(folder, title):
    """把一个目录下按编号排好的片段拼进同一个作用域（片段之间可以直接互相引用）"""
    import glob
    parts = [open(f, encoding='utf8').read() for f in sorted(glob.glob(folder + '/*.js'))]
    return '<script>\n/* ===== %s（%s/*.js） ===== */\n(function (global) {\n  \'use strict\';\n\n%s\n})(window);\n</script>\n' % (title, folder, '\n'.join(parts))
import os as _os
REF = _os.environ.get('NETSIM_REF') == '1'   # 1 = 用原引擎模块（生成对照基准用）
if not REF:
    drop_block(' * 模块：配置导入（把「导出配置」生成的 running-config 文本重放回设备）')   # → cfg_io.js
    drop_block(' * 模块：数据模型 + 转发仿真引擎', fragments('engine/core', '引擎：数据模型与转发'))   # → engine/core/
    drop_block(' * 模块：VRP 命令行引擎', fragments('engine/vrp', '引擎：华为命令行'))                 # → engine/vrp/
    drop_block(' * 模块：界面与交互（画布 / 拖拽 / 连线 / 终端 / 持久化 / 实训实验）', fragments('engine/ui', '引擎：界面与交互'))  # → engine/ui/

def rep_core(old, new, count=1):
    """只改原引擎三大块（转发 / 命令行 / 界面）的补丁：拆分后已写进 engine/ 各片段，只在生成对照版时用"""
    if REF: rep(old, new, count)

def rep(old, new, count=1):
    global s
    assert s.count(old) == count, (old, s.count(old))
    s = s.replace(old, new)

# 1) 执行挂钩：执行前记下视图，执行后交给 NEX 补中文说明和备注
rep_core("    const r = executeInner(dev, rawLine);\n",
    "    const prevView = dev && dev.cli ? dev.cli.view : null;\n    const r = executeInner(dev, rawLine);\n")
rep_core("    out.lines = expandErrors(prompt, rawLine, out.lines);\n",
    "    out.lines = expandErrors(prompt, rawLine, out.lines);\n"
    "    if (global.NEX && global.NEX.afterExec && !(dev && dev.__vrp)) out.lines = global.NEX.afterExec(dev, rawLine, out.lines, prevView);\n")
# 2) 设备库：追加扩展设备
rep_core("      { key: 'PC', ic: 'ic-pc', name: 'PC 终端', sub: 'Windows 主机' }\n    ];",
    "      { key: 'PC', ic: 'ic-pc', name: 'PC 终端', sub: 'Windows 主机' }\n    ].concat(window.NEX_PALETTE || []);")
# 3) 实验说明弹窗：给扩展一个挂点（加「一键载入成品配置」按钮）
rep_core("    openModal(html);\n    $('mStart').onclick = closeModal;\n",
    "    openModal(html);\n    $('mStart').onclick = closeModal;\n    if (window.NEX_UI && window.NEX_UI.onLabBrief) window.NEX_UI.onLabBrief(lab);\n")
# 4) 对外接口：多导出几个给界面扩展用
rep_core("  UI.loadLab = loadLab;\n",
    "  UI.loadLab = loadLab;\n  UI.render = render;\n  UI.persist = persist;\n  UI.activeDev = activeDev;\n  UI.openModal = openModal;\n  UI.closeModal = closeModal;\n  UI.LOGO_TAG = LOGO_TAG;\n  UI.restore = restore;\n  UI.LS_KEY = LS_KEY;\n")

# 6) 修正原引擎：http get 访问 NAT Server 的公网地址时，按映射找到内网服务器
rep_core("    const owner = E.Net.devices.find((d) => d.ports.some((p) => p.ip === ip));\n    if (!owner || owner.type !== 'server'",
    "    let owner = E.Net.devices.find((d) => d.ports.some((p) => p.ip === ip));\n"
    "    if (!owner || owner.type !== 'server') {\n"
    "      for (const nd of E.Net.devices) for (const p of nd.ports) for (const ns of p.natServers || []) {\n"
    "        if (ns.globalIp === ip && (!ns.globalPort || String(ns.globalPort) === '80' || ns.globalPort === 'www')) {\n"
    "          const srv = E.Net.devices.find((d) => d.ports.some((q) => q.ip === ns.insideIp));\n"
    "          if (srv) { owner = srv; }\n"
    "        }\n"
    "      }\n"
    "    }\n"
    "    if (!owner || owner.type !== 'server'")

# 7) 思科设备：命令、提示符、候选交给思科 CLI 引擎（NEX_CISCO），其余共用
rep_core("  function execute(dev, rawLine) {\n    // 出错时的 ^",
    "  function execute(dev, rawLine) {\n    if (global.NEX_CISCO && dev && dev.vendor === 'Cisco' && !dev.__vrp) return global.NEX_CISCO.execute(dev, rawLine);\n    // 出错时的 ^")
rep_core("  function promptOf(dev) {\n    const name = dev.hostname;",
    "  function promptOf(dev) {\n    if (global.NEX_CISCO && dev && dev.vendor === 'Cisco' && !dev.__vrp) return global.NEX_CISCO.promptOf(dev);\n    const name = dev.hostname;")
rep_core("  function candidatesFor(d) {\n",
    "  function candidatesFor(d) {\n    if (window.NEX_CISCO && d && d.vendor === 'Cisco') return window.NEX_CISCO.candidates(d);\n")
rep_core("      hostname:\n        t.type === 'pc' ? 'PC' :", "      hostname: t.defaultHost || (\n        t.type === 'pc' ? 'PC' :")
rep_core("        t.type === 'firewall' ? 'USG' : 'Huawei',\n", "        t.type === 'firewall' ? 'USG' : 'Huawei'),\n")
# 8) 端口名支持 TenGigabitEthernet（思科万兆口）
rep_core("match(/^(gigabitethernet|ethernet|10ge)(\\d+)", "match(/^(gigabitethernet|ethernet|10ge|tengigabitethernet)(\\d+)")
rep_core("    if (t === '10ge' || t === 'xgigabitethernet' || t === 'xge') return '10ge';", "    if (t === '10ge' || t === 'xgigabitethernet' || t === 'xge' || t === 'tengigabitethernet') return '10ge';")
rep_core("t.match(/^(gigabitethernet|ge|g|ethernet|eth|e|10ge|xgigabitethernet|xge)\\s*", "t.match(/^(tengigabitethernet|gigabitethernet|ge|g|ethernet|eth|e|10ge|xgigabitethernet|xge)\\s*", 2)

# 9) 修正原引擎：同一台三层交换机多个 Vlanif 开了 DHCP 时，按 PC 所在 VLAN 选地址池
rep_core("          ...d.vlanifs.filter((v) => v.enabled && v.ip && v.dhcpSelect).map((v) => ({ ip: v.ip, mask: v.mask })),",
    "          ...d.vlanifs.filter((v) => v.enabled && v.ip && v.dhcpSelect && (domain.type !== VLAN_DOMAIN || d !== switchDev && d.type !== 'switch' || v.vlanId === vlan)).map((v) => ({ ip: v.ip, mask: v.mask })),")
# 10) 修正原引擎：内网核心往出口路由器转发（出接口是私网地址）时不要求 NAT，由真正的出口设备做
rep_core("    return {\n      blocked: true,\n      reason: `私网源地址 ${srcIp} 无法在公网路由",
    "    if (port && port.ip && isPrivateIp(port.ip)) return {};\n    return {\n      blocked: true,\n      reason: `私网源地址 ${srcIp} 无法在公网路由")

# 11) 修正原引擎：NAT Server / 静态 NAT 的公网地址和出接口同网段时，出接口代答 ARP（真机行为）
rep_core("    if (isVrrpMasterIp(device, ip, domain, viaPortId)) return true;\n    return false;\n  }\n",
    "    if (isVrrpMasterIp(device, ip, domain, viaPortId)) return true;\n"
    "    for (const p of device.ports) {\n"
    "      if (p.shutdown || !p.ip || !(p.natServers || []).some((ns) => ns.globalIp === ip)) continue;\n"
    "      if (viaPortId == null || p.id === viaPortId) return true;\n"
    "    }\n"
    "    return false;\n  }\n")

# 12) 修正原引擎：报文跨多跳转发时带上业务类型（http/dns…），防火墙策略按服务匹配才准确
rep_core("    const ctx = { srcIp: outSrcIp, path, visitedDevices, maxHops };", "    const ctx = { srcIp: outSrcIp, path, visitedDevices, maxHops, service: options.service };")
rep_core("          visitedDevices: nv,\n          maxHops: ctx.maxHops - 1,", "          visitedDevices: nv,\n          service: ctx.service,\n          maxHops: ctx.maxHops - 1,")
rep_core("      visitedDevices: nextVisited,\n      maxHops: ctx.maxHops - 1,", "      visitedDevices: nextVisited,\n      service: ctx.service,\n      maxHops: ctx.maxHops - 1,")

# 13) telnet 目标也认子接口地址；登进思科设备时显示思科提示符
rep_core("            (d.ports.some((p) => p.ip === ip) || d.vlanifs.some((v) => v.enabled && v.ip === ip))",
    "            (d.ports.some((p) => p.ip === ip) || d.vlanifs.some((v) => v.enabled && v.ip === ip) || (d.subifs || []).some((x) => x.ip === ip))")
rep_core("          `<${target.hostname}>`,", "          target.vendor === 'Cisco' ? `${target.hostname}>` : `<${target.hostname}>`,")

# 14) 实验筛选加「思科」
rep_core('          <button class="chip" data-lv="排错">排错</button>\n', '          <button class="chip" data-lv="排错">排错</button>\n          <button class="chip" data-lv="思科">思科</button>\n')

# 15) 删除设备 / 清空拓扑不用浏览器 confirm（在内嵌预览里会被拦，点了没反应），改用页面内确认框
rep_core("    if (!confirm(`确定删除设备 ${dev.hostname} 吗？相关连线会一并删除。`)) return;\n",
    "    if (!dev.__ok) {\n"
    "      const msg = `确定删除设备 ${dev.hostname} 吗？相关连线会一并删除。`;\n"
    "      if (window.NEX_ASK) { window.NEX_ASK(msg, '删除', () => { dev.__ok = true; removeDevice(dev); }); return; }\n"
    "      if (!confirm(msg)) return;\n"
    "    }\n"
    "    delete dev.__ok;\n")
rep_core("        if (confirm('确定清空当前拓扑吗？此操作不可撤销。')) {\n          clearAll();\n          toast('拓扑已清空');\n        }\n",
    "        (window.NEX_ASK || ((m, b, cb) => { if (confirm(m)) cb(); }))('确定清空当前拓扑吗？此操作不可撤销。', '清空', () => {\n          clearAll();\n          toast('拓扑已清空');\n        });\n")

# 16) 设备卡片打上厂商标记，供「真机面板」样式用
rep_core("      el.dataset.type = d.type;\n", "      el.dataset.type = d.type;\n      el.dataset.vendor = d.vendor === 'Cisco' ? 'cisco' : 'huawei';\n")

# 17) 标识换成 MQ（矢量字形，生成于 brand/mk.py）；原作者版权声明保留在「关于」和文件头
import re as _re2, base64 as _b64, os
HERE = os.path.dirname(os.path.abspath(__file__))
_sym = open(os.path.join(HERE, 'brand', 'symbol.txt'), encoding='utf8').read()
_vb = open(os.path.join(HERE, 'brand', 'vb.txt'), encoding='utf8').read().strip()
s, _n = _re2.subn(r'<symbol id="neweLogo" viewBox="0 0 820 232">.*?</symbol>', lambda m: _sym, s, count=1, flags=_re2.S)
assert _n == 1, 'logo symbol not found'
s = s.replace('viewBox="0 0 820 232" role="img" aria-label="NewE"', 'viewBox="%s" role="img" aria-label="MQ"' % _vb)
_fav = _b64.b64encode(open(os.path.join(HERE, 'brand', 'mq_logo.svg'), 'rb').read()).decode()
s, _n = _re2.subn(r'<link rel="icon" type="image/svg\+xml" href="data:image/svg\+xml;base64,[^"]*"', '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,' + _fav + '"', s, count=1)

# 18) 用户要求：顶栏标识旁不显示文字名称
s = s.replace('      <span class="brand-name">新易网络沙盘</span>\n', '', 1)
s = s.replace('<small>华为 VRP 命令实训</small>', '<small>华为 / 思科命令实训</small>', 1)

# 19) 双击 PC 打开「电脑桌面」（图形化设置 IP / DHCP / DNS、浏览器），命令行从桌面进
rep_core("        onDoubleTap: () => openConsole(d),", "        onDoubleTap: () => (d.type === 'pc' && window.NEX_PC ? window.NEX_PC.open(d) : openConsole(d)),")

# 20) H3C：端口名支持 Ten-GigabitEthernet；接口查找带上单元号（框式设备 2/0/1 和 3/0/1 是两个口）
rep_core("match(/^(gigabitethernet|ethernet|10ge|tengigabitethernet)(\\d+)", "match(/^(ten-gigabitethernet|gigabitethernet|ethernet|10ge|tengigabitethernet)(\\d+)")
rep_core("t === 'tengigabitethernet') return '10ge';", "t === 'tengigabitethernet' || t === 'ten-gigabitethernet') return '10ge';")
rep_core("t.match(/^(tengigabitethernet|gigabitethernet|ge|g|ethernet", "t.match(/^(ten-gigabitethernet|tengigabitethernet|gigabitethernet|ge|g|ethernet", 2)
rep_core("  function findPortByName(dev, fam, slot, idx) {\n    return (\n      dev.ports.find((x) => {\n        const p = parsePortName(x.name);\n        return p && p.fam === fam && p.slot === slot && p.port === idx;",
    "  function findPortByName(dev, fam, slot, idx, unit) {\n    return (\n      dev.ports.find((x) => {\n        const p = parsePortName(x.name);\n        return p && p.fam === fam && p.slot === slot && p.port === idx && (unit == null || !dev.ports.some((y) => { const q = parsePortName(y.name); return q && q.unit !== p.unit; }) || p.unit === unit);")
rep_core("      const p = findPortByName(dev, portFamilyOf(m[1]), parseInt(m[3], 10), parseInt(m[4], 10));\n      return p ? { kind: 'eth'",
    "      const p = findPortByName(dev, portFamilyOf(m[1]), parseInt(m[3], 10), parseInt(m[4], 10), parseInt(m[2], 10));\n      return p ? { kind: 'eth'")
# 21) 实验列表加「现网拓扑」分组（从真机配置还原的拓扑）
rep_core("    { key: 'fault', name: '排错实训', intro: '拓扑里埋了错，只给现象不给答案' }\n  ];",
    "    { key: 'fault', name: '排错实训', intro: '拓扑里埋了错，只给现象不给答案' },\n    { key: 'site', name: '现网拓扑', intro: '从真机配置还原的拓扑，可以直接查看、排错、练习' }\n  ];")

# 22) 用户要求：去掉「关于」（按钮和菜单项）；MIT 版权声明仍保留在文件头
rep('      <button class="btn ghost only-wide" id="btnAbout">关于</button>\n', '')
rep('    <button data-act="about"><svg viewBox="0 0 16 16"><use href="#ic-about" /></svg>关于</button>\n', '')
rep_core("    $('btnAbout').onclick = acts.about;", "    if ($('btnAbout')) $('btnAbout').onclick = acts.about;")

# 24) 命令行面板加「导入配置」：把配置导入到当前设备（占位设备会换成真实型号并接线）
rep_core('         <button class="btn" id="btnClearLog" title="清屏">清屏</button>',
    '         <button class="btn" id="btnDevImport" title="把配置导入到这台设备">导入配置</button>\n         <button class="btn" id="btnClearLog" title="清屏">清屏</button>')
rep_core("    tabsEl.querySelector('#btnClearLog').onclick = () => {",
    "    tabsEl.querySelector('#btnDevImport').onclick = () => { if (window.NEX_DEVIMP) window.NEX_DEVIMP.open(activeDev()); };\n    tabsEl.querySelector('#btnClearLog').onclick = () => {")
# 5) 标题
rep("<title>新易网络沙盘 · 华为 VRP 命令实训（单文件离线版）", "<title>网络设备模拟器 · 华为 / 思科 / H3C 命令实训")

# 23) 用户要求：界面和代码里不再出现原作者信息；MIT 协议要求保留一份版权与许可声明，只在文件头留一份完整的
import re as _re
_lic = open('vendor/NE_HWSIM_LICENSE', encoding='utf8').read().strip()
_head_old = s[:s.index('-->') + 3]
s = s.replace(_head_old, '<!--\n  网络设备模拟器（华为 / 思科 / H3C 命令实训，单文件离线版）\n  Copyright (c) 2026 MQ. All rights reserved.\n  除下方 MIT 许可的底层引擎外，其余部分（思科 / H3C 引擎、命令库、实验与现网拓扑、拓扑管理、PC 桌面、界面扩展、MQ 标识）版权归 MQ 所有。\n\n  本文件包含以下 MIT 许可的代码，按协议保留其版权与许可声明：\n\n' + '\n'.join('  ' + l for l in _lic.splitlines()) + '\n-->', 1)
s = _re.sub(r'\n \* Copyright \(c\) 2026 新易科技工作室 NewE\n \* 作者：Liuyi  <yimr@sohu\.com>\n \* 协议：MIT License', '', s)


def script(path, title):
    return '<script>\n/* ===== %s（%s） · Copyright (c) 2026 MQ ===== */\n%s\n</script>\n' % (title, path, open(path, encoding='utf8').read())

# 命令库/方案库/引擎扩展：放在引擎模块之后、界面模块之前（界面启动时就能看到新设备）
marker = '<script>\n/* =========================================================================\n * 新易网络沙盘（NE_HWSIM）—— 华为 VRP 命令实训\n * 模块：界面与交互'
if not REF: marker = '<script>\n/* ===== 引擎：界面与交互'
assert s.count(marker) == 1
s = s.replace(marker,
    (script('cfg_io.js', '模块：配置导入导出') if not REF else '') + script('cmdlib.js', '模块一：命令库') + script('cmdlib_vrp.js', '模块一：命令库（华为 VRP 备注）') +
    script('cmdlib_cisco.js', '模块一：命令库（思科）') + script('labs_answers.js', '模块二：方案库') + script('hark_ext.js', '模块三：引擎扩展') + script('hark_cisco.js', '模块三：思科 CLI 引擎') + script('hark_h3c.js', '模块三：H3C 支持') + script('topo_infer.js', '模块三：拓扑推断') + marker)
# 界面扩展：放在最后
idx = s.rfind('</body>')
s = s[:idx] + script('labs_cisco.js', '模块二：方案库（思科实训）') + script('topo_dgfj.js', '模块二：现网拓扑（东莞FJ核心）') + script('hark_ui.js', '模块四：界面扩展') + script('pc_desktop.js', '模块四：PC 桌面') + script('dev_import.js', '模块五：关联导入') + script('topo_store.js', '模块五：拓扑管理') + s[idx:]
s = _re.sub(r"  const APP_INFO = \{.*?\n  \};", "  const APP_INFO = {\n    name: '网络设备模拟器',\n    tagline: '华为 / 思科 / H3C 命令实训 · 单文件离线版',\n    studio: '', author: '', email: '', city: '', repo: '', online: ''\n  };", s, count=1, flags=_re.S)
s = s.replace(' * 新易网络沙盘（NE_HWSIM）—— 华为 VRP 命令实训\n', ' * 网络设备模拟器 —— 界面模块\n')
s = s.replace("out.push('# NE_HWSIM 拓扑与配置导出');", "out.push('# 网络设备模拟器 拓扑与配置导出');")
s = s.replace('<!-- 站点图标：src/favicon.svg 里的字母 N（从 NewE 字标第一个字形抽出），构建时内联成 data URI。', '<!-- 站点图标：MQ 标识，内联成 data URI。')
s = s.replace(' * NE_HWSIM —— 华为 VRP 网络实训模拟器', ' * 网络设备模拟器 —— 引擎模块')
s = s.replace('/* NewE 标识：', '/* 标识：').replace('（NewE 图形本身已经是品牌）', '（标识图形本身已经是品牌）')
import os
os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'w', encoding='utf8').write(s)
print('ok', OUT, len(s.encode('utf8')))
