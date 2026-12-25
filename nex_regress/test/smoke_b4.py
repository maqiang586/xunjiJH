"""队列第 4 批 冒烟：真跑一次回归脚本的缩小版（1 个 node 套件 + 1 个真浏览器套件 + 头条指标来源之一），检查退出码、报告文件和内容。
用法（仓库根目录）：python3 nex_regress/test/smoke_b4.py；退出码 0 = 全过。约 1 分钟。"""
import json, os, subprocess, sys, tempfile
root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
out = tempfile.mkdtemp(prefix='regress_smoke_')
p = subprocess.run([sys.executable, os.path.join(root, 'nex_regress', 'run_regress.py'), '--root', root, '--out', out, '--only', 'r1_l2,diag_int,e2e_web'], capture_output=True, text=True, timeout=900)
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
ck('脚本退出码 0（所选套件全过）', p.returncode == 0, p.stdout[-400:] + p.stderr[-400:])
rep = json.load(open(os.path.join(out, 'report.json'), encoding='utf-8')) if os.path.exists(os.path.join(out, 'report.json')) else {}
names = [s['name'] for s in rep.get('suites', [])]
ck('只跑了指定的 3 个套件（按套件清单顺序）', sorted(names) == ['diag_int', 'e2e_web', 'r1_l2'], names)
web = [s for s in rep.get('suites', []) if s['name'] == 'e2e_web']
ck('真浏览器套件 e2e_web 跑通（19/19）', web and web[0]['exit'] == 0 and web[0]['metric'] == '19/19', web)
h = {x['key']: x for x in rep.get('headline', [])}
ck('头条指标：ping_84 = 84/84 PASS；未运行的记 N/A', h.get('ping_84', {}).get('status') == 'PASS' and h.get('mod_520', {}).get('status') == 'N/A', h)
md = open(os.path.join(out, 'report.md'), encoding='utf-8').read() if os.path.exists(os.path.join(out, 'report.md')) else ''
ck('report.md 生成，含头条表与套件表', '## 头条指标' in md and '| e2e_web |' in md)
ck('每个套件的原始输出都在（末行 exit=N）', all(open(os.path.join(out, n + '.txt'), encoding='utf-8').read().rstrip().endswith('exit=0') for n in names))
gs = subprocess.run(['git', 'status', '--short'], cwd=root, capture_output=True, text=True).stdout
ck('脚本不改仓库已跟踪文件（git diff --stat 为空）', subprocess.run(['git', 'diff', '--stat'], cwd=root, capture_output=True, text=True).stdout.strip() == '')
for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)[:300]))
k = sum(1 for r in R if r[1]); print('冒烟：%d/%d（报告在 %s）' % (k, len(R), out)); sys.exit(0 if k == len(R) else 1)
