"""NEX_TRIALPATH · 由 checklist.json 生成可勾选清单与试用记录表（小哈 2026-12-29，第二批）
用法：python3 render.py [checklist.json] [输出目录]
生成：CHECKLIST.md（可勾选，Markdown 复选框）、checklist.html（单文件，浏览器里勾选，勾选状态存本机）、
      records/试用记录表.csv（Excel 可直接打开）、records/试用记录表.md。
只新增，不依赖模拟器本身；清单内容只在 checklist.json 里改，改完重跑本脚本。
"""
import csv, html, json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'checklist.json'
OUT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else HERE


def load(p=SRC):
    return json.loads(pathlib.Path(p).read_text(encoding='utf-8'))


def to_md(d):
    L = [f"# {d['name']}（v{d['version']}）", '', f"- 对象：{d['target']}", f"- 说明：{d['baseline_note']}",
         '- 顺序：' + ' → '.join(s['name'] for s in d['steps']), '- 用法：逐步做「操作」，逐个核对「检查点」并勾选；不通过时按「失败时记录」填试用记录表，再试「回退 / 重试」。', '']
    for s in d['steps']:
        L += [f"## 第 {s['no']} 步 · {s['name']}", '']
        if s['requires']: L.append('**承接上一步的产物**：' + '；'.join(s['requires']))
        L.append('**本步产出**：' + '；'.join(s['produces']))
        L += ['', '**前置条件**'] + [f'- [ ] {x}' for x in s['pre']]
        L += ['', '**操作**'] + [f'{i + 1}. {x}' for i, x in enumerate(s['actions'])]
        L += ['', f"**预期结果**：{s['expect']}", '', '**检查点（看什么算通过）**']
        L += [f"- [ ] **{c['id']} {c['what']}** —— 怎么看：{c['how']}；通过标准：{c['pass_rule']}" for c in s['checkpoints']]
        L += ['', '**失败时记录**'] + [f'- {x}' for x in s['on_fail_record']]
        L += ['', '**回退 / 重试**'] + [f'- {x}' for x in s['fallback']] + ['']
    L += ['## 整条路径走通的判定标准', ''] + [f'- [ ] {x}' for x in d['path_pass_criteria']]
    L += ['', '## 严重程度', ''] + [f'- **{k}**：{v}' for k, v in d['severity'].items()]
    L += ['', '## 结果取值', '', '、'.join(d['result_values']), '']
    return '\n'.join(L)


def record_rows(d):
    rows = []
    for s in d['steps']:
        for c in s['checkpoints']:
            rows.append([f"{s['no']}. {s['name']} / {c['id']} {c['what']}", '', '', '', '', '', '', ''])
    rows.append(['整条路径判定（按判定标准逐条）', '', '', '', '', '', '', ''])
    return rows


def to_record_md(d):
    cols = d['record_columns']
    L = ['# 试用记录表', '', '- 结果填：' + ' / '.join(d['result_values']), '- 严重程度填：' + ' / '.join(d['severity'].keys()) + '（定义见 CHECKLIST.md 末尾）', '- 截图 / 日志位置：写文件名或路径，例如 shots/03-N1.png、logs/console-02.txt', '',
         '| ' + ' | '.join(cols) + ' |', '|' + '---|' * len(cols)]
    L += ['| ' + ' | '.join(r) + ' |' for r in record_rows(d)]
    return '\n'.join(L) + '\n'


def to_html(d):
    e = html.escape
    parts = [f"<!doctype html><html lang='zh-CN'><meta charset='utf-8'><title>{e(d['name'])}</title><meta name='viewport' content='width=device-width,initial-scale=1'>",
             "<style>body{font:15px/1.6 system-ui,'Microsoft YaHei',sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#1d1d1f}h1{font-size:22px}h2{font-size:18px;margin-top:28px;border-top:1px solid #ddd;padding-top:16px}"
             ".cp{margin:6px 0}.cp label{cursor:pointer}.muted{color:#666}.bar{position:sticky;top:0;background:#fff;padding:8px 0;border-bottom:1px solid #eee}"
             "button{font:inherit;padding:4px 10px;margin-right:6px}.done{color:#1a7f37;font-weight:600}</style>",
             f"<h1>{e(d['name'])}（v{e(d['version'])}）</h1><p class='muted'>{e(d['target'])}<br>{e(d['baseline_note'])}</p>",
             "<div class='bar'><span id='prog'></span> <button id='reset'>清空勾选</button><button onclick='window.print()'>打印</button></div>"]
    for s in d['steps']:
        parts.append(f"<h2>第 {s['no']} 步 · {e(s['name'])} <span class='muted' id='p-{e(s['id'])}'></span></h2>")
        if s['requires']: parts.append(f"<p class='muted'>承接：{e('；'.join(s['requires']))}</p>")
        parts.append('<b>前置条件</b>' + ''.join(f"<div class='cp'><label><input type='checkbox' data-k='{e(s['id'])}-pre-{i}'> {e(x)}</label></div>" for i, x in enumerate(s['pre'])))
        parts.append('<b>操作</b><ol>' + ''.join(f'<li>{e(x)}</li>' for x in s['actions']) + '</ol>')
        parts.append(f"<p><b>预期结果</b>：{e(s['expect'])}</p><b>检查点</b>")
        parts.append(''.join(f"<div class='cp'><label><input type='checkbox' data-k='{e(s['id'])}-{e(c['id'])}' data-step='{e(s['id'])}'> <b>{e(c['id'])} {e(c['what'])}</b> —— 怎么看：{e(c['how'])}；通过标准：{e(c['pass_rule'])}</label></div>" for c in s['checkpoints']))
        parts.append('<details><summary>失败时记录 / 回退重试</summary><b>记录</b><ul>' + ''.join(f'<li>{e(x)}</li>' for x in s['on_fail_record']) + '</ul><b>回退 / 重试</b><ul>' + ''.join(f'<li>{e(x)}</li>' for x in s['fallback']) + '</ul></details>')
    parts.append('<h2>整条路径走通的判定标准</h2>' + ''.join(f"<div class='cp'><label><input type='checkbox' data-k='crit-{i}'> {e(x)}</label></div>" for i, x in enumerate(d['path_pass_criteria'])))
    parts.append('<h2>严重程度</h2><ul>' + ''.join(f'<li><b>{e(k)}</b>：{e(v)}</li>' for k, v in d['severity'].items()) + '</ul>')
    parts.append("""<script>
var KEY='nex-trialpath-v1',st={};try{st=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
var bx=[].slice.call(document.querySelectorAll('input[type=checkbox]'));
function upd(){var cps=bx.filter(function(b){return b.dataset.step}),ok=cps.filter(function(b){return b.checked}).length;
document.getElementById('prog').textContent='检查点 '+ok+' / '+cps.length;
var steps={};cps.forEach(function(b){var s=steps[b.dataset.step]=steps[b.dataset.step]||[0,0];s[1]++;if(b.checked)s[0]++});
Object.keys(steps).forEach(function(k){var el=document.getElementById('p-'+k);el.textContent=steps[k][0]+' / '+steps[k][1];el.className=steps[k][0]===steps[k][1]?'done':'muted'});}
bx.forEach(function(b){b.checked=!!st[b.dataset.k];b.onchange=function(){st[b.dataset.k]=b.checked;try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}upd()}});
document.getElementById('reset').onclick=function(){st={};try{localStorage.removeItem(KEY)}catch(e){}bx.forEach(function(b){b.checked=false});upd()};upd();
</script></html>""")
    return ''.join(parts)


def render(d, out=OUT):
    out = pathlib.Path(out); (out / 'records').mkdir(parents=True, exist_ok=True)
    (out / 'CHECKLIST.md').write_text(to_md(d), encoding='utf-8')
    (out / 'checklist.html').write_text(to_html(d), encoding='utf-8')
    (out / 'records' / '试用记录表.md').write_text(to_record_md(d), encoding='utf-8')
    with open(out / 'records' / '试用记录表.csv', 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f); w.writerow(d['record_columns']); w.writerows(record_rows(d))


if __name__ == '__main__':
    render(load())
    print('已生成 CHECKLIST.md、checklist.html、records/试用记录表.csv、records/试用记录表.md')
