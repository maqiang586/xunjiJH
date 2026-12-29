"""把各报告 JSON 汇总成 SUMMARY.md（小哈 2026-12-29）。用法：python3 lib/merge.py <输出目录>"""
import json, pathlib, sys
o = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'out')
lines = ['# 集成前对照测试汇总', '', '| 报告 | 被测页面 | 共 | 通过 | 失败 | 已知差异 | 新失败 | 重复一致 |', '|---|---|---|---|---|---|---|---|']
for f in sorted(o.glob('*.json')):
    d = json.loads(f.read_text())
    if 'summary' not in d: continue
    s, m = d['summary'], d.get('meta', {})
    lines.append(f"| {f.stem} | {pathlib.Path(m.get('target', '')).parent.parent.name}/{pathlib.Path(m.get('target', '')).name} | {s['total']} | {s['pass']} | {s['fail']} | {s['knownFail']} | {s['newFail']} | {'是' if m.get('stable') else '否' if 'stable' in m else '-'} |")
    for r in d['rows']:
        if not r['pass']:
            lines.append(f"|  ↳ {r['id']} | {r['title']} | 实际：{str(r['actual'])[:80]} | | | {'是' if r.get('known') else ''} | {'' if r.get('known') else '是'} | |")
ev = o / 'ipsec_evidence.json'
if ev.exists():
    rows = json.loads(ev.read_text())['rows']
    lines += ['', f"IPsec 取证（提议依据，不计通过/失败）：{len(rows)} 种情形，引擎与真实设备不一致 {sum(1 for r in rows if not r['consistent'])} 种。"]
(o / 'SUMMARY.md').write_text('\n'.join(lines) + '\n')
