# Copyright (c) 2026 MQ. All rights reserved.
"""一键全量回归：套件清单、指标解析、目标判定、报告生成（小哈 2026-12-25，队列第 4 批）。
只读仓库，不改任何已有文件；run_regress.py 调用这里的函数。"""
import json, re

# 套件：名称、类型（node / py / pyweb）、相对仓库根的工作目录、命令、预期退出码（基线即非 0 的照实记）
SUITES = [
    *[(n, 'node', 'test', ['node', n + '.js'], 0) for n in
      ['a6_check', 'acl_default', 'bgp_t', 'cmd_ext', 'cw_err', 'dbg_t', 'diag_int', 'ext_rt', 'func_partial', 'ping_ok',
       'r1_l2', 'r2_l2', 'r3_l3', 'r4_acl_nat', 'r5_dhcp_vrrp_lag', 'r6_cisco', 'r7_errors', 'r8_selfcheck', 'ui_check']],
    ('rt_cisco', 'node', 'test', ['node', 'rt_cisco.js'], 1),      # 基线 80b80c7 上即退出码 1（工具脚本，非验收用例）
    ('rt_diff', 'node', 'test', ['node', 'rt_diff.js'], 1),        # 同上
    ('cmd_gap', 'node', 'test', ['node', 'cmd_gap.js'], 0),
    ('gap_table', 'py', 'test', ['python3', 'gap_table.py'], 0),   # 依赖 cmd_gap 先跑（读 cmd_gap.json）
    ('nex_diag', 'node', 'nex_diag', ['node', 'test/run_all.js'], 0),
    ('nex_cli', 'node', 'nex_cli', ['node', 'test/run_all.js'], 0),
    *[(n, 'pyweb', 'test', ['python3', n + '.py'], 0) for n in
      ['e2e_web', 'e2e_cli', 'e2e_edit', 'e2e_dblclick', 'e2e_hist', 'e2e_lib', 'e2e_topo_mod', 'zone_persist']],
]
# 不在公开仓库的私有套件（主人工作目录）：存在才跑，否则报告记「未运行」
PRIVATE = [('run', ['node', 'run.js']), ('scenes', ['node', 'scenes.js'])]

# 已知偶发（基线 80b80c7 上也会出现）：套件失败且失败项全部在这里列出的用例里 → 记「已知偶发」，不计入结论，但在报告里单独列出。
# 依据：e2e_hist 这一条在基线上就偶发 28/29（切换拓扑后 400ms 轮询与测试等待时间的竞争），已在前面批次的交接里记录。
KNOWN_FLAKY = {
    'e2e_hist': ['新建 / 切换拓扑后历史从头开始，不会撤销到别的拓扑'],
}

def failed_cases(text):
    """取出输出里标 ✘ 的用例名（e2e 套件的格式：[类别] 用例名 ✘ … 或 ✘ [类别] 用例名）。"""
    out = []
    for l in (text or '').splitlines():
        if '✘' not in l: continue
        t = re.sub(r'^\s*✘\s*', '', l); t = re.sub(r'\s*✘.*$', '', t); t = re.sub(r'^\[[^\]]*\]\s*', '', t).strip()
        if t: out.append(t)
    return out

def only_known_flaky(suite, text):
    fc = failed_cases(text)
    return bool(fc) and suite in KNOWN_FLAKY and all(any(k in c for k in KNOWN_FLAKY[suite]) for c in fc)

# 六项头条指标：名称、来源套件、目标值、说明
HEADLINE = [
    ('cmd_743', 'gap_table', '742/743', '743 条基线命令支持数（思科 ASA 一条不支持）'),
    ('ext_382', 'cmd_ext', '382/382', '扩展常用命令已支持数'),
    ('rt_33', 'run', '33/33', '往返一致（run.js，私有）'),
    ('scene_10', 'scenes', '10/10', '场景（scenes.js，私有）'),
    ('mod_520', 'nex_diag', '520/520', '三模块（排错 / 转发 / 自检）合计'),
    ('ping_84', 'diag_int', '84/84', '排错与真 ping 一致'),
]

def last_ratio(text):
    """取输出里最后一个 N/M（跳过日期、路径里的斜杠）。"""
    m = re.findall(r'(?<![\d/.:-])(\d+)\s*/\s*(\d+)(?![\d/.:-])', text or '')
    return (int(m[-1][0]), int(m[-1][1])) if m else None

def parse_metric(suite, text):
    """按套件解析出 (通过, 总数)；解析不出返回 None。"""
    t = text or ''
    if suite == 'gap_table':
        m = re.search(r'合计\s*(\d+)\s*支持\s*(\d+)', t)
        return (int(m.group(2)), int(m.group(1))) if m else None
    if suite == 'cmd_ext':
        # 输出最后一个 JSON：{"华为":{"支持":123},"H3C":{"支持":81,"支持（需先配前置）":3},...}；状态以「支持」开头的都算支持
        js = [l for l in t.splitlines() if l.strip().startswith('{') and '支持' in l]
        if not js: return None
        try: o = json.loads(js[-1])
        except Exception: return None
        ok = tot = 0
        for v in o.values():
            if not isinstance(v, dict): return None
            for k, n in v.items():
                tot += int(n); ok += int(n) if str(k).startswith('支持') else 0
        return (ok, tot)
    if suite == 'nex_diag':
        m = re.search(r'合计\s*(\d+)\s*/\s*(\d+)', t)
        return (int(m.group(1)), int(m.group(2))) if m else None
    if suite == 'diag_int':
        m = re.search(r'"排错与真ping一致"\s*:\s*"(\d+)/(\d+)"', t)
        return (int(m.group(1)), int(m.group(2))) if m else None
    if suite == 'nex_cli':
        m = re.search(r'合计\s*(\d+)\s*/\s*(\d+)', t)
        return (int(m.group(1)), int(m.group(2))) if m else None
    return last_ratio(t)

def fmt(r): return '%d/%d' % r if r else '—'

def judge_headline(results):
    """results: {suite: {'metric': (a,b)|None, 'ran': bool, 'exit': int}} → 头条指标判定列表。"""
    out = []
    for key, suite, target, desc in HEADLINE:
        r = results.get(suite)
        if not r or not r.get('ran'):
            out.append({'key': key, 'suite': suite, 'target': target, 'actual': '未运行', 'status': 'N/A', 'desc': desc}); continue
        act = fmt(r.get('metric'))
        out.append({'key': key, 'suite': suite, 'target': target, 'actual': act, 'status': 'PASS' if act == target else 'FAIL', 'desc': desc})
    return out

_NORM = [(re.compile(r'\d{2}:\d{2}:\d{2}(?::\d{3}|\.\d{3})?'), 'T'), (re.compile(r'\b(?:d|p|cable|z|n|lbl|note|zone)-[0-9a-z]{3,}\b'), 'ID'),
         (re.compile(r'\btmy[0-9a-z]{8,}\b'), 'TOPO'), (re.compile(r'<ROOT>/'), ''),
         (re.compile(r'((?:id|Id)":")[^"]+"'), r'\1X"'), (re.compile(r'/tmp/[^\s:)]+'), '/TMP'), (re.compile(r'\(/[^\s)]*?/test/'), '(test/')]

def normalize(text, root=None):
    """去掉每次都会变的东西（时间、随机设备 id、临时路径、仓库路径），用于和基线逐行比对。"""
    t = text or ''
    if root: t = t.replace(root, '<ROOT>')
    for rx, rep in _NORM: t = rx.sub(rep, t)
    return t

def compare(base_text, cur_text, root_a=None, root_b=None):
    # 空行与行尾空白不计（不同的运行方式对末尾换行处理不同）
    a = [l.rstrip() for l in normalize(base_text, root_a).splitlines() if l.strip()]
    b = [l.rstrip() for l in normalize(cur_text, root_b).splitlines() if l.strip()]
    if a == b: return {'same': True, 'diff': []}
    import difflib
    d = [l for l in difflib.unified_diff(a, b, 'baseline', 'current', n=0, lineterm='') if not l.startswith(('---', '+++', '@@'))]
    return {'same': False, 'diff': d[:20]}

def render_md(rep):
    L = ['# 全量回归报告', '', '- 仓库：`%s`' % rep['root'], '- 提交：`%s`（基线 %s）' % (rep.get('commit', '?'), rep.get('base', '?')),
         '- git diff --stat 对基线：%s' % ('空（已跟踪文件无改动）' if not rep.get('git_diff') else '有改动，见 report.json'),
         '- 时间：%s，耗时 %.0f 秒' % (rep['started'], rep['seconds']), '- 结论：**%s**' % rep['verdict'], '', '## 头条指标', '',
         '| 指标 | 目标 | 实际 | 结果 | 来源 | 说明 |', '|---|---|---|---|---|---|']
    for h in rep['headline']: L.append('| %s | %s | %s | %s | %s | %s |' % (h['key'], h['target'], h['actual'], h['status'], h['suite'], h['desc']))
    L += ['', '## 全部套件', '', '| 套件 | 退出码（预期） | 结果 | 指标 | 耗时 | 与基线 |', '|---|---|---|---|---|---|']
    for s in rep['suites']:
        cmpv = '—' if s.get('vs_base') is None else ('相同' if s['vs_base'] else '**不同**')
        L.append('| %s | %s（%s） | %s | %s | %.1fs | %s |' % (s['name'], s['exit'], s['expect'], s['status'], s['metric'], s['seconds'], cmpv))
    if rep.get('notes'): L += ['', '## 说明', ''] + ['- ' + n for n in rep['notes']]
    return '\n'.join(L) + '\n'
