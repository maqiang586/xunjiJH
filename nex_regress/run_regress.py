#!/usr/bin/env python3
# Copyright (c) 2026 MQ. All rights reserved.
"""一键全量回归 + 报告（小哈 2026-12-25，队列第 4 批）

用法（在仓库根目录）：
  python3 nex_regress/run_regress.py                         # 跑全部（node + 浏览器），报告写到 nex_regress/out/<时间>/
  python3 nex_regress/run_regress.py --skip-browser          # 只跑 node / python 套件
  python3 nex_regress/run_regress.py --only r1_l2,e2e_web    # 只跑指定套件
  python3 nex_regress/run_regress.py --baseline <上次的 out 目录>   # 和上次（或基线）的输出逐行比对
  python3 nex_regress/run_regress.py --private-dir <run.js / scenes.js 所在目录>   # 跑私有的往返 33/33 与场景 10/10
  python3 nex_regress/run_regress.py --base 80b80c7          # 报告里附 git diff --stat 对该提交（默认 80b80c7）

规则：
  · 只读仓库：不改任何文件；输出全部写在 --out（默认 nex_regress/out/<时间>/，已在报告里列明）。
  · 浏览器套件（e2e_*、zone_persist）失败时自动重跑 1 次（--retry 0 关闭）；重跑才过的在报告里标「重跑后通过」，不算失败但单独列出。
  · 已知偶发：失败项全部属于 regress_lib.KNOWN_FLAKY 里登记的基线偶发用例（目前只有 e2e_hist 一条）→ 记「已知偶发」，不计入结论、单独列出。
  · 套件运行时在 test/ 下新写出的未跟踪文件（cmd_ext.json、diag_int.json 等）跑完自动删除（--keep-artifacts 保留）。
  · rt_cisco / rt_diff 在基线 80b80c7 上即退出码 1（工具脚本），预期退出码记为 1；退出码与预期一致即视为「与基线一致」。
  · 私有套件 run.js / scenes.js 不在公开仓库：找不到就记「未运行（N/A）」，不算失败，结论里注明。
结论：所有已运行套件退出码符合预期、头条指标中已运行的全部达标 → PASS（退出码 0）；否则 FAIL（退出码 1）。
产物：report.md、report.json、每个套件的原始输出 <套件>.txt（末行 exit=N）。
"""
import argparse, json, os, subprocess, sys, time, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import regress_lib as L

def sh(cmd, cwd, timeout):
    t0 = time.time()
    try:
        p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
        return p.returncode, (p.stdout or '') + (p.stderr or ''), time.time() - t0
    except subprocess.TimeoutExpired as e:
        return 124, ((e.stdout or b'').decode('utf-8', 'replace') if isinstance(e.stdout, bytes) else (e.stdout or '')) + '\n[超时 %ds]' % timeout, time.time() - t0
    except FileNotFoundError as e:
        return 127, str(e), time.time() - t0

def main(argv=None):
    ap = argparse.ArgumentParser(description='一键全量回归 + 报告')
    ap.add_argument('--root', default=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')))
    ap.add_argument('--out'); ap.add_argument('--baseline'); ap.add_argument('--private-dir'); ap.add_argument('--base', default='80b80c7')
    ap.add_argument('--only'); ap.add_argument('--skip-browser', action='store_true'); ap.add_argument('--retry', type=int, default=1)
    ap.add_argument('--timeout', type=int, default=600); ap.add_argument('--keep-artifacts', action='store_true')
    a = ap.parse_args(argv)
    root = os.path.abspath(a.root)
    if not os.path.isdir(os.path.join(root, 'test')): print('找不到 %s/test，--root 指向仓库根目录' % root); return 2
    out = os.path.abspath(a.out or os.path.join(root, 'nex_regress', 'out', datetime.datetime.now().strftime('%Y%m%d-%H%M%S')))
    os.makedirs(out, exist_ok=True)
    only = set(x.strip() for x in a.only.split(',')) if a.only else None
    started, t0 = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'), time.time()
    rep = {'root': root, 'out': out, 'base': a.base, 'started': started, 'suites': [], 'notes': []}
    try:
        rep['commit'] = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=root, capture_output=True, text=True).stdout.strip() or '?'
        rep['git_diff'] = subprocess.run(['git', 'diff', '--stat', a.base], cwd=root, capture_output=True, text=True).stdout.strip()
    except Exception: rep['commit'] = '?'; rep['git_diff'] = ''
    # 构建页不在就先构建（dist 被 .gitignore 忽略，构建不算改仓库）
    if not os.path.exists(os.path.join(root, 'dist', '网络设备模拟器.html')) and os.path.exists(os.path.join(root, 'build.py')):
        c, o, _ = sh(['python3', 'build.py'], root, 300); rep['notes'].append('dist 不存在，已先运行 build.py（退出码 %d）' % c)
    def untracked():
        try: return set(l[3:] for l in subprocess.run(['git', 'status', '--porcelain', '--untracked-files=all'], cwd=root, capture_output=True, text=True).stdout.splitlines() if l.startswith('?? '))
        except Exception: return set()
    before = untracked()
    results = {}
    suites = list(L.SUITES)
    for name, cmd in L.PRIVATE:
        d = a.private_dir or os.path.join(root, 'test')
        if os.path.exists(os.path.join(d, cmd[1])): suites.append((name, 'node', d, cmd, 0))
        else: rep['notes'].append('%s 不在 %s（私有套件，不在公开仓库）：未运行，头条指标记 N/A' % (cmd[1], d))
    for name, kind, wd, cmd, expect in suites:
        if only and name not in only: continue
        if kind == 'pyweb' and a.skip_browser: continue
        cwd = wd if os.path.isabs(wd) else os.path.join(root, wd)
        code, text, secs = sh(cmd, cwd, a.timeout)
        retried = False
        if kind == 'pyweb' and code != expect and a.retry > 0:
            with open(os.path.join(out, name + '.first.txt'), 'w', encoding='utf-8') as f: f.write(text + '\nexit=%d\n' % code)
            code, text, s2 = sh(cmd, cwd, a.timeout); secs += s2; retried = True
        with open(os.path.join(out, name + '.txt'), 'w', encoding='utf-8') as f: f.write(text + '\nexit=%d\n' % code)
        met = L.parse_metric(name, text)
        ok = code == expect
        status = ('通过' if not retried else '重跑后通过') if ok else '失败'
        if not ok and kind == 'pyweb' and L.only_known_flaky(name, text): status = '已知偶发（基线同样出现）'
        if ok and expect != 0: status = '与基线一致（退出码 %d）' % expect
        vs = None
        if a.baseline:
            bf = os.path.join(a.baseline, name + '.txt')
            if os.path.exists(bf):
                with open(bf, encoding='utf-8', errors='replace') as f: btxt = f.read()
                c = L.compare(btxt, text + '\nexit=%d\n' % code, None, root); vs = c['same']
                if not c['same']: rep['notes'].append('%s 与基线输出不同（归一化后），前几行：%s' % (name, ' | '.join(c['diff'][:4])[:300]))
        results[name] = {'ran': True, 'exit': code, 'metric': met}
        rep['suites'].append({'name': name, 'kind': kind, 'exit': code, 'expect': expect, 'status': status, 'retried': retried,
                              'metric': L.fmt(met), 'seconds': secs, 'vs_base': vs})
        print('%-18s %-4s exit=%-3d %-14s %s' % (name, kind, code, status, L.fmt(met)), flush=True)
    # 有的套件会在 test/ 下写结果文件（如 cmd_ext.json、diag_int.json）：跑完删掉本次新出现的未跟踪文件，仓库保持原样（--keep-artifacts 保留）
    if not a.keep_artifacts:
        outrel = os.path.relpath(out, root)
        gone = [f for f in sorted(untracked() - before) if not f.startswith(outrel + os.sep) and not f.startswith('nex_regress/out/')]
        for f in gone:
            try: os.remove(os.path.join(root, f))
            except Exception: pass
        if gone: rep['notes'].append('已清理套件运行时新写出的未跟踪文件：' + '、'.join(gone))
    try:
        after = subprocess.run(['git', 'diff', '--stat'], cwd=root, capture_output=True, text=True).stdout.strip()
        if after: rep['notes'].append('注意：套件运行后已跟踪文件有改动（git diff --stat）：' + after.replace('\n', ' / ')[:300])
    except Exception: pass
    rep['headline'] = L.judge_headline(results)
    rep['seconds'] = time.time() - t0
    failed = [s['name'] for s in rep['suites'] if s['status'] == '失败']
    hfail = [h['key'] for h in rep['headline'] if h['status'] == 'FAIL']
    na = [h['key'] for h in rep['headline'] if h['status'] == 'N/A']
    retried = [s['name'] for s in rep['suites'] if s['status'] == '重跑后通过']
    flaky = [s['name'] for s in rep['suites'] if s['status'].startswith('已知偶发')]
    rep['verdict'] = 'PASS' if not failed and not hfail else 'FAIL'
    if na: rep['notes'].append('头条指标未运行（N/A）：' + '、'.join(na) + '（不计入结论）')
    if retried: rep['notes'].append('重跑后通过（偶发，建议排查测试时序）：' + '、'.join(retried))
    if flaky: rep['notes'].append('已知偶发、不计入结论（基线 80b80c7 上同样出现，见 regress_lib.KNOWN_FLAKY）：' + '、'.join(flaky))
    if failed: rep['notes'].append('失败套件：' + '、'.join(failed))
    if hfail: rep['notes'].append('未达标的头条指标：' + '、'.join(hfail))
    with open(os.path.join(out, 'report.json'), 'w', encoding='utf-8') as f: json.dump(rep, f, ensure_ascii=False, indent=1)
    with open(os.path.join(out, 'report.md'), 'w', encoding='utf-8') as f: f.write(L.render_md(rep))
    print('\n头条：' + '；'.join('%s %s（目标 %s）%s' % (h['key'], h['actual'], h['target'], h['status']) for h in rep['headline']))
    print('结论：%s；报告：%s' % (rep['verdict'], os.path.join(out, 'report.md')))
    return 0 if rep['verdict'] == 'PASS' else 1

if __name__ == '__main__':
    sys.exit(main())
