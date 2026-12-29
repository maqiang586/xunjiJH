"""NEX_TRIALPATH 自测：清单完整性与顺序（八步齐全、无断链、检查点可判定），并用故意改坏的清单确认校验能抓到问题。
用法：python3 selftest/validate.py [checklist.json]   结果写 selftest/selftest_result.md
"""
import copy, json, pathlib, re, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import render  # noqa: E402

ORDER = ['download', 'open', 'new', 'add_device', 'link', 'cli', 'save', 'reopen']
NAMES = ['下载', '打开', '新建', '加设备', '连线', '命令行', '保存', '重开']
FIELDS = ['pre', 'actions', 'expect', 'checkpoints', 'on_fail_record', 'fallback', 'produces']
REC_REQ = ['步骤', '结果', '问题', '截图/日志位置', '严重程度']
# 含糊词：通过标准里只有这些词、没有可观察对象时判为「不可判定」
VAGUE = ['正常', '正确', '合适', '良好', '顺利', '没问题', '差不多', '基本', '大概', '应该可以', '看起来']
# 可观察对象：引号里的界面文字、数字 / 数量、具体字样、文件、提示符等
OBSERVABLE = re.compile(r'[「」"]|\d|<[^>]+>|字样|显示|出现|提示|列表|文件|按钮|标题|输出|行|提示符|实线|虚线|标记|选中框|大小|没有|不是|有 ')


def check(d):
    """返回 [(检查名, 是否通过, 说明)]"""
    R = []
    steps = d.get('steps') or []
    ids = [s.get('id') for s in steps]
    R.append(('八步齐全且顺序为 下载→打开→新建→加设备→连线→命令行→保存→重开', ids == ORDER and [s.get('name') for s in steps] == NAMES and d.get('order') == ORDER, ids))
    R.append(('步骤序号 1–8 连续', [s.get('no') for s in steps] == list(range(1, 9)), [s.get('no') for s in steps]))
    miss = [(s.get('id'), f) for s in steps for f in FIELDS if not s.get(f)]
    R.append(('每步都有 前置条件 / 操作 / 预期结果 / 检查点 / 失败时记录 / 回退重试 / 本步产出', not miss, miss))
    # 断链：每步 requires 必须由前面某一步 produces；第 1 步无 requires；每步（最后一步除外）的产出至少被后面一步用到
    prod_before, broken = set(), []
    for s in steps:
        for r in s.get('requires') or []:
            if r not in prod_before: broken.append((s.get('id'), r))
        prod_before |= set(s.get('produces') or [])
    R.append(('无断链：每步承接的产物都由前面的步骤产出', not broken and steps and not steps[0].get('requires'), broken))
    used = set(r for s in steps for r in (s.get('requires') or []))
    orphan = [s.get('id') for s in steps[:-1] if not set(s.get('produces') or []) & used]
    R.append(('无断链：第 1–7 步的产出都被后面的步骤承接', not orphan, orphan))
    R.append(('相邻承接：第 2–8 步都承接紧邻上一步的产出', all(set(steps[i].get('requires') or []) & set(steps[i - 1].get('produces') or []) for i in range(1, len(steps))), None))
    # 检查点可判定
    cps = [(s.get('id'), c) for s in steps for c in (s.get('checkpoints') or [])]
    bad_shape = [(sid, c.get('id')) for sid, c in cps if not (c.get('id') and c.get('what') and c.get('how') and c.get('pass_rule'))]
    R.append(('每个检查点都有 编号 / 看什么 / 怎么看 / 通过标准', not bad_shape and len(cps) >= 16, bad_shape or len(cps)))
    cid = [c.get('id') for _, c in cps]
    R.append(('检查点编号全清单唯一', len(cid) == len(set(cid)), cid))
    vague = []
    for sid, c in cps:
        rule = c.get('pass_rule') or ''
        if not OBSERVABLE.search(rule): vague.append((sid, c.get('id'), '无可观察对象'))
        elif any(w in rule for w in VAGUE) and not OBSERVABLE.search(re.sub('|'.join(VAGUE), '', rule)): vague.append((sid, c.get('id'), '只有含糊词'))
    R.append(('检查点可判定：通过标准都指向可观察的界面文字 / 数量 / 输出，不是只有「正常、合适」这类含糊词', not vague, vague))
    R.append(('每步至少 2 个检查点', all(len(s.get('checkpoints') or []) >= 2 for s in steps), [(s.get('id'), len(s.get('checkpoints') or [])) for s in steps]))
    R.append(('每步至少 2 条失败记录项与 2 条回退 / 重试办法', all(len(s.get('on_fail_record') or []) >= 2 and len(s.get('fallback') or []) >= 2 for s in steps), None))
    # 记录表与判定标准
    R.append(('试用记录表含 步骤 / 结果 / 问题 / 截图·日志位置 / 严重程度', all(c in (d.get('record_columns') or []) for c in REC_REQ), d.get('record_columns')))
    R.append(('严重程度有定义（P0–P3）、结果取值有定义', list((d.get('severity') or {}).keys()) == ['P0', 'P1', 'P2', 'P3'] and {'通过', '失败'} <= set(d.get('result_values') or []), None))
    crit = d.get('path_pass_criteria') or []
    last = steps[-1] if steps else {}
    R.append(('整条路径判定标准：写明八步顺序、检查点全过 / 不适用的边界、问题级别上限、重开四项', len(crit) >= 4 and any('下载' in x and '重开' in x for x in crit) and any('P0' in x for x in crit) and all(c.get('id') in ' '.join(crit) for c in (last.get('checkpoints') or [])), crit))
    # 生成物与源一致
    with tempfile.TemporaryDirectory() as t:
        render.render(d, t); md = (pathlib.Path(t) / 'CHECKLIST.md').read_text(encoding='utf-8'); ht = (pathlib.Path(t) / 'checklist.html').read_text(encoding='utf-8')
        rec = (pathlib.Path(t) / 'records' / '试用记录表.csv').read_text(encoding='utf-8-sig').splitlines()
    heads = re.findall(r'^## 第 (\d) 步 · (\S+)', md, re.M)
    R.append(('生成的 CHECKLIST.md 八个步骤标题顺序与源一致、每个检查点都是复选框', [h[1] for h in heads] == NAMES and all(f"- [ ] **{c.get('id')} " in md for _, c in cps), heads))
    R.append(('生成的 checklist.html 每个检查点都有勾选框', all(f"data-k='{sid}-{c.get('id')}'" in ht for sid, c in cps), None))
    R.append(('生成的试用记录表每个检查点一行 + 整条路径判定一行', len(rec) == 1 + len(cps) + 1, len(rec)))
    return R


def mutate_tests(d):
    """故意改坏，校验必须报错"""
    out = []
    def fails(mut, name):
        x = copy.deepcopy(d); mut(x)
        r = check(x); out.append((f'反例能被抓到：{name}', not all(ok for _, ok, _ in r), [n for n, ok, _ in r if not ok][:2]))
    fails(lambda x: x['steps'].pop(5), '少一步（删掉命令行）')
    fails(lambda x: x['steps'].insert(3, x['steps'].pop(4)), '顺序颠倒（连线放到加设备前）')
    fails(lambda x: x['steps'][6].__setitem__('requires', ['不存在的产物']), '断链（保存承接一个没人产出的东西）')
    fails(lambda x: x['steps'][2]['checkpoints'][0].__setitem__('pass_rule', '看起来正常'), '检查点含糊（「看起来正常」）')
    fails(lambda x: x['steps'][4].__setitem__('fallback', []), '缺回退办法')
    fails(lambda x: x.__setitem__('record_columns', ['步骤', '结果']), '记录表缺列')
    fails(lambda x: x['steps'][1]['checkpoints'][1].__setitem__('id', 'O1'), '检查点编号重复')
    return out


if __name__ == '__main__':
    src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'checklist.json'
    d = json.loads(src.read_text(encoding='utf-8'))
    R = check(d) + mutate_tests(d)
    n = sum(1 for _, ok, _ in R if ok)
    for name, ok, info in R: print(('✔ ' if ok else '✘ ') + name + ('' if ok else f'  {info}'))
    md = ['# NEX_TRIALPATH 自测结果', '', f'- 清单：{src.name} v{d.get("version")}', f'- 结果：{n}/{len(R)} 通过', '', '| # | 检查 | 结果 | 说明 |', '|---|---|---|---|']
    md += [f"| {i + 1} | {name} | {'通过' if ok else '失败'} | {'' if ok else str(info).replace('|', '/')[:200]} |" for i, (name, ok, info) in enumerate(R)]
    (HERE / 'selftest' / 'selftest_result.md').write_text('\n'.join(md) + '\n', encoding='utf-8')
    print(f'NEX_TRIALPATH 自测：{n}/{len(R)}')
    sys.exit(0 if n == len(R) else 1)
