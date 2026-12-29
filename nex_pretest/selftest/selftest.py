"""NEX_PRETEST 自测（小哈 2026-12-29）：测本批新增模块本身，不测被测页面的对错。
用法：python3 selftest/selftest.py <集成后的 html> <基线 82c68a8 的 html>
需要：node + jsdom（NODE_PATH）、python3 + playwright。结果写 selftest/selftest_result.md，并打印通过/失败数。
"""
import hashlib, importlib.util, json, os, pathlib, subprocess, sys, tempfile, time

HERE = pathlib.Path(__file__).resolve().parent.parent
T = pathlib.Path(sys.argv[1]).resolve(); B = pathlib.Path(sys.argv[2]).resolve()
R = []
def ck(name, ok, info=''):
    R.append((name, bool(ok), str(info)[:300])); print(('✔ ' if ok else '✘ ') + name + ('' if ok else '  ' + str(info)[:300]))
def sh(cmd, timeout=600):
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=str(HERE)); return p.returncode, p.stdout + p.stderr
def sha(p): return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
REQ = ['id', 'title', 'baseline', 'input', 'expect', 'actual', 'pass']

# ---------- 1. lib/report.js 纯函数 ----------
js = r"""
const R = require('./lib/report.js');
const rows = [{id:'A',title:'t|1',baseline:'b',input:'i',expect:'e',actual:'a\nb',pass:true},{id:'B',title:'t',baseline:'b',input:'i',expect:'e',actual:'x',pass:false,known:true,cause:'c'},{id:'C',title:'t',baseline:'b',input:'i',expect:'e',actual:'y',pass:false}];
const s = R.summarize(rows); const md = R.toMarkdown('T',{time:'0',target:'p',baseline:'b',repeat:2,stable:true},rows);
console.log(JSON.stringify({s, st:[R.status(rows[0]),R.status(rows[1]),R.status(rows[2])], esc: md.includes('t\\|1') && md.includes('a<br>b'), hdr: md.includes('| 编号 | 项目 | 基线 | 输入 / 前置 | 预期 | 实际 | 结果 | 与基线差异及归因 |'), lines: md.split('\n').filter(l=>/^\| [ABC] /.test(l)).length, rpt: md.includes('重复运行：2 次，结果每次一致')}));
"""
rc, out = sh(['node', '-e', js])
try:
    j = json.loads(out.strip().splitlines()[-1])
    ck('report.js summarize：总 3 / 通过 1 / 失败 2 / 已知 1 / 新失败 1', j['s'] == {'total': 3, 'pass': 1, 'fail': 2, 'knownFail': 1, 'newFail': 1}, j['s'])
    ck('report.js status：通过 / 失败（已知差异）/ 失败', j['st'] == ['通过', '失败（已知差异）', '失败'], j['st'])
    ck('report.js 表格：表头 8 列、每行一条、竖线与换行转义、重复运行说明', j['hdr'] and j['lines'] == 3 and j['esc'] and j['rpt'], j)
except Exception as e:
    ck('report.js 可运行', False, out)

# ---------- 2. ui_compare.py 纯函数（与 report.js 同构） ----------
spec = importlib.util.spec_from_file_location('uic', str(HERE / 'ui' / 'ui_compare.py'))
sys_argv = sys.argv; sys.argv = ['x']; uic = importlib.util.module_from_spec(spec); spec.loader.exec_module(uic); sys.argv = sys_argv
rows = [{'id': 'A', 'title': 't|1', 'baseline': 'b', 'input': 'i', 'expect': 'e', 'actual': 'a\nb', 'pass': True}, {'id': 'B', 'title': 't', 'input': 'i', 'expect': 'e', 'actual': 'x', 'pass': False, 'known': True}, {'id': 'C', 'title': 't', 'input': 'i', 'expect': 'e', 'actual': 'y', 'pass': False}]
ck('ui_compare summarize 与 report.js 结果一致', uic.summarize(rows) == {'total': 3, 'pass': 1, 'fail': 2, 'knownFail': 1, 'newFail': 1}, uic.summarize(rows))
md = uic.to_md('T', {'time': '0', 'target': 'p', 'baseline': 'b', 'repeat': 1, 'stable': True}, rows)
ck('ui_compare 表格格式与 report.js 相同（表头、转义）', '| 编号 | 项目 | 基线 | 输入 / 前置 | 预期 | 实际 | 结果 | 与基线差异及归因 |' in md and 't\\|1' in md and 'a<br>b' in md, md[:200])
ids = [s[0] for s in uic.SPEC]
ck('UI 用例编号唯一、三部分都有（启动页 / 诊断 / 顶栏）', len(ids) == len(set(ids)) and {s[1] for s in uic.SPEC} == {'start', 'diag', 'top'}, ids)
ck('UI 用例每条都写了项目、输入 / 前置、预期', all(all(s[i] for i in (2, 3, 4)) for s in uic.SPEC))
ck('PR6 四处改都有对应用例（保存新建 / 设备库 / 立体入口 / 诊断下方）', all(any(k in s[2] for s in uic.SPEC) for k in ['PR6 第 1 处', 'PR6 第 2 处', 'PR6 第 3 处', 'PR6 第 4 处']))

# ---------- 3. crc 对照：集成页 / 基线页、可重复、只读 ----------
h0, hb0 = sha(T), sha(B)
with tempfile.TemporaryDirectory() as d:
    rc, out = sh(['node', 'crc/crc_compare.js', str(T), '--out', d, '--repeat', '2', '--name', 'c'])
    j = json.loads((pathlib.Path(d) / 'c.json').read_text())
    ck('crc 集成页：跑完、退出码 0（无新失败）', rc == 0, out[-300:])
    ck('crc 用例数 18，CRC-00…CRC-17 齐全', [r['id'] for r in j['rows']] == ['CRC-%02d' % i for i in range(18)], [r['id'] for r in j['rows']])
    ck('crc 每条都有 基线 / 输入 / 预期 / 实际 / 结果', all(all(k in r and r[k] not in (None, '') for k in REQ if k != 'pass') and isinstance(r['pass'], bool) for r in j['rows']))
    ck('crc 失败项都写了差异或归因', all(r.get('cause') or r.get('diff') for r in j['rows'] if not r['pass']), [r['id'] for r in j['rows'] if not r['pass'] and not (r.get('cause') or r.get('diff'))])
    ck('crc 重复 2 次结果一致', j['meta']['stable'] is True and len(set(j['runs'])) == 1, j['runs'])
    ck('crc 引擎侧判定（CRC-01…08、13、14）全部通过', all(r['pass'] for r in j['rows'] if r['id'] in ['CRC-%02d' % i for i in [1, 2, 3, 4, 5, 6, 7, 8, 13, 14]]))
    ck('crc 已知差异恰为 CRC-09/10/11（诊断包）与 CRC-15/16（OSPF 重算）', sorted(r['id'] for r in j['rows'] if r.get('known')) == ['CRC-09', 'CRC-10', 'CRC-11', 'CRC-15', 'CRC-16'], [r['id'] for r in j['rows'] if r.get('known')])
    rc2, _ = sh(['node', 'crc/crc_compare.js', str(B), '--out', d, '--name', 'cb'])
    jb = json.loads((pathlib.Path(d) / 'cb.json').read_text())
    ck('crc 基线页与集成页逐项结果相同（集成没有改变 crc 行为）', [(r['id'], r['pass']) for r in jb['rows']] == [(r['id'], r['pass']) for r in j['rows']], [(r['id'], r['pass']) for r in jb['rows']])
    bad = pathlib.Path(d) / 'not_sim.html'; bad.write_text('<html><body>hello</body></html>')
    rc3, out3 = sh(['node', 'crc/crc_compare.js', str(bad), '--out', d, '--name', 'cx'])
    jx = json.loads((pathlib.Path(d) / 'cx.json').read_text())
    ck('crc 对非模拟器页面：不崩溃、记 CRC-00 失败、退出码 1', rc3 == 1 and jx['rows'][0]['id'] == 'CRC-00' and not jx['rows'][0]['pass'], out3[-200:])
    rc4, out4 = sh(['node', 'crc/crc_compare.js', str(pathlib.Path(d) / 'nope.html'), '--out', d, '--name', 'cn'])
    ck('crc 页面文件不存在：退出码 2 并给出原因', rc4 == 2 and '运行失败' in out4, out4[-200:])
    # IPsec 取证
    rc5, out5 = sh(['node', 'ipsec/ipsec_evidence.js', str(B), '--out', d, '--name', 'ie'])
    je = json.loads((pathlib.Path(d) / 'ie.json').read_text())
    ck('IPsec 取证：7 种情形、基准 IPS-00 与真实设备一致', len(je['rows']) == 7 and je['rows'][0]['id'] == 'IPS-00' and je['rows'][0]['consistent'], out5[-200:])
    ck('IPsec 取证：每种情形都记录了引擎实际与诊断包判定', all(r.get('actual') and r.get('diag') for r in je['rows']))
    # UI 对照
    rc6, out6 = sh(['python3', 'ui/ui_compare.py', str(T), '--base', str(B), '--out', d, '--name', 'u'], timeout=900)
    ju = json.loads((pathlib.Path(d) / 'u.json').read_text())
    ck('UI 对照：跑完，所有 SPEC 用例都有结果，外加「页面无报错」一行', [r['id'] for r in ju['rows']][:len(uic.SPEC)] == ids and ju['rows'][-1]['id'] == 'UI-ERR', [r['id'] for r in ju['rows']])
    ck('UI 对照：每条都有 基线（实测）/ 预期 / 实际 / 差异', all(r.get('baseline') and r.get('expect') and r.get('actual') and r.get('diff') for r in ju['rows'][:len(uic.SPEC)]))
    ck('UI 对照：失败项都写了归因（新发现也写）', all(r.get('cause') or r.get('diff') for r in ju['rows'] if not r['pass']))
    rc7, out7 = sh(['python3', 'ui/ui_compare.py', str(B), '--out', d, '--name', 'ub'], timeout=900)
    jub = json.loads((pathlib.Path(d) / 'ub.json').read_text())
    ck('UI 对照对基线页（没有这些 UI 项）：不崩溃，逐项记失败（区分得出「没有该功能」）', rc7 == 1 and sum(1 for r in jub['rows'] if not r['pass']) >= 20, out7[-200:])
    # 汇总
    for f in ['c', 'u']: pass
    rc8, _ = sh(['python3', 'lib/merge.py', d]); ck('merge.py 生成 SUMMARY.md', rc8 == 0 and (pathlib.Path(d) / 'SUMMARY.md').exists())
ck('只读：被测页面跑完后 sha256 不变', sha(T) == h0 and sha(B) == hb0)

n = sum(1 for r in R if r[1])
md = ['# NEX_PRETEST 自测结果', '', f'- 时间：{time.strftime("%Y-%m-%d %H:%M:%S")}', f'- 集成页：{T}', f'- 基线页：{B}', f'- 结果：{n}/{len(R)} 通过', '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|']
md += [f"| {i + 1} | {r[0]} | {'通过' if r[1] else '失败'} | {'' if r[1] else r[2].replace('|', '/')} |" for i, r in enumerate(R)]
(HERE / 'selftest' / 'selftest_result.md').write_text('\n'.join(md) + '\n')
print(f'NEX_PRETEST 自测：{n}/{len(R)}')
sys.exit(0 if n == len(R) else 1)
