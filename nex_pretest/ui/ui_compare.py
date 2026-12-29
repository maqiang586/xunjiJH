"""NEX_PRETEST · 启动页 / 诊断 / 顶栏 对照测试（小哈 2026-12-29，集成前对照测试第一批）· Copyright (c) 2026 MQ

用法：python3 ui/ui_compare.py <集成后的 网络设备模拟器.html> [--base <基线 82c68a8 的 网络设备模拟器.html>] [--out out] [--repeat 2] [--name ui_report]
  需要 playwright（pip install playwright && python3 -m playwright install chromium）。
预期：按此前交付的预期行为（nb_ui_startpage / nb_ui_diagfold / nb_ui_topbar / nb_ui_view3d 的 HANDOFF，含 2026-12-28 14:28 PR6 验收四处改）。
基线：同一组探针在 82c68a8 页面上的实际结果（给了 --base 才测），写进「基线」列；与基线的差异 = 集成页实际 vs 基线页实际。
只测试和记录，不改 UI、不改任何文件（报告写到 --out）。每组用新浏览器上下文，可重复运行（--repeat N 比较 N 次结果是否一致）。
"""
import asyncio, json, os, pathlib, sys, time

ARGS = sys.argv[1:]
def opt(k, d=None):
    return ARGS[ARGS.index('--' + k) + 1] if '--' + k in ARGS else d
POS = [a for i, a in enumerate(ARGS) if not a.startswith('--') and not (i > 0 and ARGS[i - 1].startswith('--'))]
TARGET = pathlib.Path(POS[0] if POS else 'dist/网络设备模拟器.html').resolve()
BASE = pathlib.Path(opt('base')).resolve() if opt('base') else None
OUT = pathlib.Path(opt('out', str(pathlib.Path(__file__).resolve().parent.parent / 'out'))).resolve()
REPEAT = max(1, int(opt('repeat', '1')))
NAME = opt('name', 'ui_report')
W, H = 1440, 900
START_OFF = "try{localStorage.setItem('nex-start-v1',JSON.stringify({off:true}))}catch(e){}"

# 已知差异登记：编号 → 归因（失败且登记在这里 = 已知差异，不算新失败）
KNOWN = {}
# 本批新发现的失败：编号 → 归因（仍算新失败，只把归因写进报告）
CAUSE = {
    'UI-08': '本批新发现。再次启动时页面恢复的是上次自动存档的画布（仍是那套样例的设备），但 NE.UI.currentLab 为空；lib_hide.js 的规则是「currentLab 有值且没打开自己的拓扑才隐藏」，所以判为非样例、图库与设备库都显示。此前 startlib_test 在刷新前清空了 localStorage（没有自动存档、启动加载内置样例），没覆盖到这条真实路径。UI-08B 佐证：清空存储后再启动则按规则隐藏。修法待定：主体在自动存档里带上 currentLab，或 lib_hide 改判「画布内容 = 某个内置样例」；本批只记录不改'
}

def cell(s):
    return str('' if s is None else s).replace('|', '\\|').replace('\n', '<br>')

def status(r):
    return '通过' if r['pass'] else ('失败（已知差异）' if r.get('known') else '失败')

def summarize(rows):
    s = {'total': len(rows), 'pass': 0, 'fail': 0, 'knownFail': 0, 'newFail': 0}
    for r in rows:
        if r['pass']: s['pass'] += 1
        else:
            s['fail'] += 1
            s['knownFail' if r.get('known') else 'newFail'] += 1
    return s

def to_md(title, meta, rows):
    s = summarize(rows)
    out = [f'# {title}', '', f"- 运行时间：{meta['time']}", f"- 被测页面：{meta['target']}", f"- 基线：{meta['baseline']}",
           f"- 结果：共 {s['total']} 项，通过 {s['pass']}，失败 {s['fail']}（其中已知差异 {s['knownFail']}，新失败 {s['newFail']}）"]
    if meta.get('repeat'): out.append(f"- 重复运行：{meta['repeat']} 次，结果{'每次一致' if meta.get('stable') else '不一致（见 JSON 的 runs）'}")
    out += ['', '| 编号 | 项目 | 基线 | 输入 / 前置 | 预期 | 实际 | 结果 | 与基线差异及归因 |', '|---|---|---|---|---|---|---|---|']
    for r in rows:
        io = ('前置：' + r['pre'] + '\n' if r.get('pre') else '') + '输入：' + r['input']
        out.append(f"| {cell(r['id'])} | {cell(r['title'])} | {cell(r.get('baseline'))} | {cell(io)} | {cell(r['expect'])} | {cell(r['actual'])} | {status(r)} | {cell('；归因：'.join([x for x in [r.get('diff'), r.get('cause')] if x]))} |")
    return '\n'.join(out) + '\n'

# ---------------------------------------------------------------- 探针
# 每个探针：async fn(page) -> (actual_str, ok_bool)。同一探针在基线页与集成页都跑，基线页结果进「基线」列。
VIS = "(s)=>{const e=document.querySelector(s);return !!e&&e.offsetParent!==null&&getComputedStyle(e).display!=='none'}"

async def open_page(b, file, start_off=False, viewport=(W, H)):
    ctx = await b.new_context(viewport={'width': viewport[0], 'height': viewport[1]})
    if start_off: await ctx.add_init_script(START_OFF)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(file.as_uri()); await pg.wait_for_timeout(1800)
    return ctx, pg, errs

async def close_modal(pg):
    await pg.evaluate("()=>{try{NE.UI.closeModal()}catch(e){}}")

async def g_start(b, file):
    """启动页组：首次启动（不关开始页）"""
    ctx, pg, errs = await open_page(b, file)
    R = {}
    has = await pg.locator('#nexStart').count() > 0
    R['UI-01'] = ((f"开始页显示，{await pg.locator('#nexStart h4').count()} 栏" if has else '无开始页'), has and await pg.locator('#nexStart').is_visible() and await pg.locator('#nexStart h4').count() == 3)
    mask = await pg.evaluate("()=>{const m=document.getElementById('mask');return !!m&&m.classList.contains('on')}")
    R['UI-02'] = ('实验说明弹窗' + ('打开着' if mask else '未打开'), has and not mask)
    lib = await pg.evaluate("()=>{const g=document.getElementById('nexLib');return g?getComputedStyle(g).display:'(无图库组)'}")
    R['UI-03'] = (f'拓扑图库 display = {lib}', lib == 'none')
    pal = await pg.evaluate("()=>{const p=document.getElementById('palette'),h=document.querySelector('.side h3');return {p:p?p.offsetParent!==null:null,h:h?h.offsetParent!==null:null}}")
    R['UI-04'] = (f"设备库{'可见' if pal['p'] else '隐藏'}（标题{'可见' if pal['h'] else '隐藏'}）", pal['p'] is False and pal['h'] is not True)
    n_lab = await pg.evaluate("()=>NE.LABS.length"); n_li = await pg.locator('#nexStart [data-lab]').count()
    R['UI-05'] = (f'样例 {n_li} 个 / 内置实验 {n_lab} 个', has and n_li == n_lab and n_lab > 0)
    R['UI-09'] = ('左栏「开始页」入口' + ('有' if await pg.evaluate(VIS, '#nexStartBtn') else '无'), await pg.evaluate(VIS, '#nexStartBtn'))
    if has:
        lab = await pg.evaluate("()=>NE.LABS[2].id"); await pg.locator(f'#nexStart [data-lab="{lab}"]').click(); await pg.wait_for_timeout(600)
        st = await pg.evaluate("(id)=>({start:!!document.getElementById('nexStart'),devs:NE.Net.devices.length,lab:(NE.UI.currentLab&&(NE.UI.currentLab.id||NE.UI.currentLab))===id,lib:getComputedStyle(document.getElementById('nexLib')).display,pal:document.getElementById('palette').offsetParent!==null})", lab)
        R['UI-06'] = (json.dumps(st, ensure_ascii=False), (not st['start']) and st['devs'] > 0 and st['lab'] and st['lib'] == 'none' and not st['pal'])
        await close_modal(pg)
        await pg.locator('#nexStartBtn').click(); await pg.locator('#nexStart [data-a="new"]').click(); await pg.wait_for_timeout(300)
        for _ in range(3):
            btn = pg.locator('#mask.on button.primary, #mask.on .btn.primary')
            if await btn.count(): await btn.first.click(); await pg.wait_for_timeout(300)
        st2 = await pg.evaluate("()=>({devs:NE.Net.devices.length,cur:!!NE.UI.current,lib:getComputedStyle(document.getElementById('nexLib')).display,pal:document.getElementById('palette').offsetParent!==null,palBtns:document.querySelectorAll('#palette button').length})")
        R['UI-07'] = (json.dumps(st2, ensure_ascii=False), st2['devs'] == 0 and st2['cur'] and st2['lib'] != 'none' and st2['pal'] and st2['palBtns'] > 0)
    else:
        R['UI-06'] = ('无开始页，无法点样例', False); R['UI-07'] = ('无开始页，无法新建', False)
    R['_errs'] = errs
    await ctx.close(); return R

async def g_start_off(b, file):
    """取消「启动时显示开始页」后再次启动（file:// 刷新偶发丢 localStorage：用探针键识别并重试一次）"""
    tries = []
    for _ in range(2):
        ctx = await b.new_context(viewport={'width': W, 'height': H}); pg = await ctx.new_page()
        await pg.goto(file.as_uri()); await pg.wait_for_timeout(1500)
        if not await pg.locator('#nexStart').count():
            await ctx.close(); return {'UI-08': ('无开始页', False)}
        cb = pg.locator('#nexStart input[type=checkbox]')
        if await cb.count():
            if await cb.first.is_checked(): await cb.first.click()
        await pg.evaluate("()=>localStorage.setItem('nex-pretest-probe','1')")
        await pg.reload(); await pg.wait_for_timeout(1500)
        probe = await pg.evaluate("()=>localStorage.getItem('nex-pretest-probe')")
        shown = await pg.locator('#nexStart').count() > 0
        lib = await pg.evaluate("()=>getComputedStyle(document.getElementById('nexLib')).display")
        await ctx.close(); tries.append((probe, shown, lib))
        if probe == '1': break
    probe, shown, lib = tries[-1]
    note = '' if probe == '1' else '（两次刷新后 localStorage 都被清空，属无头 Chromium file:// 环境问题）'
    # UI-08B：同一操作，但刷新前清空 localStorage（没有自动存档，启动加载内置样例）——此前 startlib_test 的写法
    ctx = await b.new_context(viewport={'width': W, 'height': H}); pg = await ctx.new_page()
    await pg.goto(file.as_uri()); await pg.wait_for_timeout(1500)
    await pg.evaluate("()=>{localStorage.clear();if(window.NEX_START)NEX_START.setEnabled(false)}"); await pg.reload(); await pg.wait_for_timeout(1500)
    shown_b = await pg.locator('#nexStart').count() > 0; lib_b = await pg.evaluate("()=>{const g=document.getElementById('nexLib');return g?getComputedStyle(g).display:'(无)'}")
    lab_b = await pg.evaluate("()=>!!NE.UI.currentLab"); await ctx.close()
    out_b = (f"开始页{'弹出' if shown_b else '不弹'}，currentLab {'有' if lab_b else '无'}，图库 display = {lib_b}", (not shown_b) and lib_b == 'none')
    return {'UI-08B': out_b, 'UI-08': (f"再次启动开始页{'弹出' if shown else '不弹'}，图库 display = {lib}{note}；尝试 {len(tries)} 次", probe == '1' and not shown and lib == 'none')}

async def g_diag(b, file):
    ctx, pg, errs = await open_page(b, file, start_off=True); await close_modal(pg)
    R = {}
    t = await pg.evaluate("()=>{const t=document.getElementById('nexTool-troubleshoot');return t?(t.offsetParent===null?'隐藏':'可见'):'(无)'}")
    R['UI-10'] = (f'左栏「排错模式」按钮{t}', t == '隐藏')
    order = await pg.evaluate("()=>['nexDiagBtn','nexSetBtn','nexHelpBtn'].map(id=>{const e=document.getElementById(id);return e&&e.offsetParent?Math.round(e.getBoundingClientRect().left):null})")
    names = '诊断 · 设置 · ?'
    okord = all(x is not None for x in order) and order[0] < order[1] < order[2]
    R['UI-11'] = (f'左坐标 诊断 {order[0]} / 设置 {order[1]} / ? {order[2]}', okord)
    if await pg.locator('#nexDiagBtn').count():
        bb = await pg.locator('#nexDiagBtn').bounding_box()
        await pg.click('#nexDiagBtn'); await pg.wait_for_timeout(200)
        mb = await pg.locator('#nexDiagMenu').bounding_box() if await pg.locator('#nexDiagMenu').count() else None
        items = await pg.locator('#nexDiagMenu [data-id] b').all_inner_texts() if mb else []
        below = bool(mb) and 0 <= mb['y'] - (bb['y'] + bb['height']) <= 10
        R['UI-12'] = (f"菜单{'在按钮下方' if below else '不在按钮下方'}，项：{' / '.join(items)}", below and items == ['排错模式', '配置体检', '数据包动画'])
        if mb:
            fit = bb['x'] + mb['width'] <= W - 6
            align = abs(mb['x'] - bb['x']) <= 1 if fit else abs(mb['x'] + mb['width'] - (W - 6)) <= 1
            caret = await pg.evaluate("()=>{const m=document.getElementById('nexDiagMenu'),b=document.getElementById('nexDiagBtn').getBoundingClientRect(),r=m.getBoundingClientRect(),c=parseFloat(m.style.getPropertyValue('--nex-caret'));return isNaN(c)?null:Math.round(r.left+c+6-(b.left+b.width/2))}")
            R['UI-13'] = (f"菜单 x={round(mb['x'])}、右缘={round(mb['x'] + mb['width'])}，按钮 x={round(bb['x'])}；{'左对齐按钮' if fit else '贴右 6 px'}；小三角偏差 {caret} px", align and mb['x'] + mb['width'] <= W and caret is not None and abs(caret) <= 2)
        else:
            R['UI-13'] = ('无菜单', False)
        await pg.evaluate("()=>{window.__hit=0;const o=document.getElementById('nexTool-cfgcheck');if(o)o.addEventListener('click',()=>window.__hit++,true)}")
        if mb:
            await pg.locator('#nexDiagMenu [data-id="nexTool-cfgcheck"]').click(); await pg.wait_for_timeout(400)
        hit = await pg.evaluate("()=>window.__hit"); closed = await pg.locator('#nexDiagMenu').count() == 0
        modal = await pg.evaluate("()=>{const m=document.getElementById('mask');return !!m&&m.classList.contains('on')}")
        R['UI-14'] = (f'原按钮被点 {hit} 次，菜单{"已收起" if closed else "仍开着"}，弹窗{"打开" if modal else "未打开"}', hit == 1 and closed and modal)
        await close_modal(pg)
        await pg.click('#nexDiagBtn'); await pg.keyboard.press('Escape'); esc = await pg.locator('#nexDiagMenu').count() == 0
        await pg.click('#nexDiagBtn'); await pg.mouse.click(800, 400); await pg.wait_for_timeout(100); blank = await pg.locator('#nexDiagMenu').count() == 0
        R['UI-15'] = (f"Esc {'收起' if esc else '未收起'}，点画布空白 {'收起' if blank else '未收起'}", esc and blank)
        await pg.set_viewport_size({'width': 700, 'height': 800}); await pg.wait_for_timeout(200)
        await pg.click('#nexDiagBtn'); b2 = await pg.locator('#nexDiagBtn').bounding_box(); m2 = await pg.locator('#nexDiagMenu').bounding_box()
        okn = bool(m2) and m2['y'] >= b2['y'] + b2['height'] and m2['x'] >= 0 and m2['x'] + m2['width'] <= 700 - 5
        R['UI-16'] = (f"700 px 宽：菜单 x={round(m2['x']) if m2 else '-'}、右缘={round(m2['x'] + m2['width']) if m2 else '-'}、在按钮下方={bool(m2) and m2['y'] >= b2['y'] + b2['height']}", okn)
        await pg.set_viewport_size({'width': W, 'height': H})
    else:
        for k in ['UI-12', 'UI-13', 'UI-14', 'UI-15', 'UI-16']: R[k] = ('无「诊断」按钮', False)
    R['_errs'] = errs
    await ctx.close(); return R

async def g_top(b, file):
    ctx, pg, errs = await open_page(b, file, start_off=True); await close_modal(pg)
    R = {}
    vis = await pg.evaluate("()=>[...document.querySelectorAll('#nexEditBar button')].filter(b=>b.offsetParent!==null).map(b=>b.getAttribute('data-k')||b.id)")
    gone = ['link', 'zone', 'view', 'note', 'import', 'saveas', 'manage', 'save', 'new']
    left = [k for k in gone if k in vis]
    R['UI-17'] = ('工具条仍显示：' + (' / '.join(left) if left else '（无）') + '；工具条可见按钮：' + ' / '.join(vis), not left and len(vis) > 0)
    keep = ['edit', 'del', 'fit', 'hist-undo', 'hist-redo', 'hist-box', 'btnSave', 'btnClear', 'toggle']
    miss = [k for k in keep if k not in vis]
    R['UI-18'] = ('缺少：' + (' / '.join(miss) if miss else '（无）'), not miss)
    fg = await pg.evaluate("()=>{const g=document.querySelector('#nexEditBar .eb-file');return g?g.style.display||'显示':'(无文件组)'}")
    R['UI-19'] = (f'文件组 {fg}', fg == 'none')
    sv = await pg.evaluate("()=>{const n=document.getElementById('libNew'),s=document.getElementById('nexLibSaveCur');return {n:!!n,s:!!s,next:!!n&&!!s&&n.nextElementSibling===s,t:s?s.textContent:''}}")
    R['UI-20'] = (json.dumps(sv, ensure_ascii=False), sv['next'] and sv['t'] == '保存')
    dom = await pg.evaluate("()=>['save','new','link','import','saveas','manage'].map(k=>!!document.querySelector('#nexEditBar [data-k=\"'+k+'\"]'))")
    R['UI-23'] = ('save/new/link/import/saveas/manage 在 DOM：' + json.dumps(dom), all(dom))
    if sv['s']:
        await pg.evaluate("()=>{NE.UI.clearAll();NE.Net.addDevice('S5700',200,200);NE.UI.render();window.prompt=()=>'对照测试';}")
        n0 = await pg.evaluate("()=>(NEX_TOPO.list()||[]).length"); await pg.evaluate("()=>document.getElementById('nexLibSaveCur').click()"); await pg.wait_for_timeout(500)
        n1 = await pg.evaluate("()=>(NEX_TOPO.list()||[]).length"); cur = await pg.evaluate("()=>!!NE.UI.current")
        R['UI-21'] = (f'图库条目 {n0} → {n1}，当前拓扑{"有" if cur else "无"}', n1 == n0 + 1 and cur)
        await pg.evaluate("()=>{NE.Net.addDevice('S5700',320,200);NE.UI.render();}"); await pg.locator('.stage').click(position={'x': 600, 'y': 300}); await pg.keyboard.press('Control+s'); await pg.wait_for_timeout(500)
        n2 = await pg.evaluate("()=>(NEX_TOPO.list()||[]).length"); c2 = await pg.evaluate("()=>{const s=JSON.stringify(NEX_TOPO.get(NE.UI.current));return (s.match(/S5700/g)||[]).length}")
        R['UI-22'] = (f'条目 {n2}（应仍 {n1}），存档里 S5700 出现 {c2} 次', n2 == n1 and c2 >= 2)
    else:
        R['UI-21'] = ('无左栏「保存」', False); R['UI-22'] = ('无左栏「保存」', False)
    v3 = await pg.evaluate("()=>{const b=document.getElementById('nexView3dBtn');if(!b)return null;const r=b.getBoundingClientRect(),s=document.querySelector('.stage').getBoundingClientRect(),l=document.getElementById('wireLegend');const lr=l&&l.offsetParent?l.getBoundingClientRect():null;return {inSide:!!b.closest('.side'),inStage:!!b.closest('.stage'),right:Math.round(s.right-r.right),top:Math.round(r.top-s.top),belowLegend:!lr||r.top>=lr.bottom,vis:b.offsetParent!==null}}")
    R['UI-24'] = (json.dumps(v3, ensure_ascii=False) if v3 else '无立体图入口', bool(v3) and v3['inStage'] and not v3['inSide'] and v3['right'] <= 20 and v3['belowLegend'] and v3['vis'])
    R['_errs'] = errs
    await ctx.close(); return R

SPEC = [
    # (编号, 组, 项目, 输入/前置, 预期)
    ('UI-01', 'start', '首次启动显示开始页（eNSP 式三栏）', '新浏览器上下文首次打开页面', '画布区出现开始页，三栏：快速开始 / 已保存的拓扑 / 样例'),
    ('UI-02', 'start', '开始页不与样例实验说明弹窗叠两层', '同 UI-01', '实验说明弹窗（#mask）未打开'),
    ('UI-03', 'start', '启动时隐藏「拓扑图库」', '同 UI-01（画布是内置样例、没打开自己的拓扑）', '左栏拓扑图库组 display:none'),
    ('UI-04', 'start', '启动时隐藏「设备库」（PR6 第 2 处）', '同 UI-01', '左栏「设备库」标题与 #palette 都隐藏'),
    ('UI-05', 'start', '样例列表 = 全部内置实验', '同 UI-01', '开始页样例数 = NE.LABS.length'),
    ('UI-06', 'start', '点样例：载入实验，两库保持隐藏', '开始页点第 3 个样例', '开始页关闭、画布有设备、当前实验 = 所点样例、拓扑图库与设备库仍隐藏'),
    ('UI-07', 'start', '开始页「＋ 新建拓扑」：空画布 + 两库显示', '左栏「开始页」再打开 → 点「＋ 新建拓扑」并确认', '画布空、UI.current 有值、拓扑图库显示、设备库显示且有设备按钮'),
    ('UI-08', 'start', '取消「启动时显示开始页」后再次启动（真实路径，保留自动存档）不弹，图库仍隐藏', '首次启动 → 开始页里取消勾选 → 刷新（不清存储）', '刷新后无开始页；画布仍是上次的样例，拓扑图库 display:none'),
    ('UI-08B', 'start', '同 UI-08，但刷新前清空存储（无自动存档）', '清空 localStorage、关开始页 → 刷新', '无开始页；加载内置样例，拓扑图库 display:none'),
    ('UI-09', 'start', '左栏有「开始页」入口', '同 UI-01', '#nexStartBtn 可见'),
    ('UI-10', 'diag', '左栏「诊断工具」组收起不占位', '关开始页后打开页面', '左栏排错模式按钮不可见（仍在 DOM）'),
    ('UI-11', 'diag', '顶栏顺序：诊断 · 设置 · ?', '同 UI-10', '三个按钮都可见，从左到右为 诊断、设置、?'),
    ('UI-12', 'diag', '点「诊断 ▾」在按钮下方展开三项', '点 #nexDiagBtn', '菜单顶边在按钮底边下 0–10 px；项为 排错模式 / 配置体检 / 数据包动画'),
    ('UI-13', 'diag', '菜单从按钮正下方展开（PR6 第 4 处）', '同 UI-12，窗口 1440×900', '放得下时左边与按钮左边对齐，放不下时贴视口右边 6 px；不出窗口；小三角对准按钮中线（±2 px）'),
    ('UI-14', 'diag', '菜单项 = 点原按钮，点后菜单收起', '点菜单「配置体检」', '原 #nexTool-cfgcheck 被点 1 次、菜单收起、体检弹窗打开'),
    ('UI-15', 'diag', 'Esc / 点空白收起菜单', '打开菜单后按 Esc；再打开后点画布空白', '两次都收起'),
    ('UI-16', 'diag', '窄窗口仍在按钮下方、不出窗口', '窗口 700×800 打开菜单', '菜单在按钮下方、左右都在窗口内'),
    ('UI-17', 'top', '画布工具条去掉重复按钮，含保存 / 新建（PR6 第 1 处）', '关开始页后打开页面，看 #nexEditBar 可见按钮', '不再显示：连线、分区框、面板、文字、导入、另存、管理、保存、新建'),
    ('UI-18', 'top', '别处没有的按钮保留', '同 UI-17', '保留：编辑设备、删除、适应、撤销、重做、框选、导出配置、清空、✎收起'),
    ('UI-19', 'top', '文件组整组不显示', '同 UI-17', '#nexEditBar .eb-file display:none'),
    ('UI-20', 'top', '「保存」移到左栏图库「新建」右边', '同 UI-17', '#libNew 的下一个元素是 #nexLibSaveCur，文字「保存」'),
    ('UI-21', 'top', '左栏「保存」= 原工具条保存（未入库 → 起名存入）', '清空画布加 1 台 S5700，prompt 返回「对照测试」，点左栏「保存」', '图库条目 +1，UI.current 有值'),
    ('UI-22', 'top', 'Ctrl+S 覆盖当前拓扑', '再加 1 台 S5700，点画布后按 Ctrl+S', '图库条目数不变，存档里有 2 台 S5700'),
    ('UI-23', 'top', '去掉的按钮仍在 DOM（引擎 / 脚本 / 快捷键可调）', '同 UI-17', 'save / new / link / import / saveas / manage 元素都在'),
    ('UI-24', 'top', '立体图入口在画布右上（PR6 第 3 处）', '同 UI-17', '#nexView3dBtn 在 .stage 内、不在左栏、距右边 ≤ 20 px、在线型图例下方、可见'),
]
GROUPS = {'start': g_start, 'start_off': g_start_off, 'diag': g_diag, 'top': g_top}

async def run_page(b, file):
    res, errs = {}, []
    for gname, fn in GROUPS.items():
        try:
            r = await fn(b, file)
        except Exception as e:  # 探针本身出错：该组所有项记为失败并写明原因
            r = {k: (f'探针异常：{type(e).__name__}: {str(e)[:160]}', False) for k, g, *_ in SPEC if g == gname or (gname == 'start_off' and k in ('UI-08', 'UI-08B'))}
        errs += r.pop('_errs', []) if isinstance(r, dict) else []
        res.update(r)
    return res, errs

async def main():
    from playwright.async_api import async_playwright
    runs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        base_res = None
        if BASE:
            base_res, _ = await run_page(b, BASE)
        for _ in range(REPEAT):
            runs.append(await run_page(b, TARGET))
        await b.close()
    res, errs = runs[0]
    rows = []
    for k, g, title, inp, exp in SPEC:
        act, ok = res.get(k, ('未测', False))
        row = {'id': k, 'part': {'start': '启动页', 'diag': '诊断', 'top': '顶栏'}[g], 'title': title, 'input': inp, 'expect': exp, 'actual': act, 'pass': bool(ok)}
        if base_res is not None:
            bact, bok = base_res.get(k, ('未测', False))
            row['baseline'] = bact
            row['diff'] = '与基线相同' if (bact == act) else ('新增 / 改变的行为（此前交付的 UI 项，预期内）' if ok and not bok else ('基线已满足，集成页不满足 → 回归' if bok and not ok else '实际值与基线不同'))
        else:
            row['baseline'] = '（未给 --base，未测基线）'
        if not ok and k in KNOWN: row['known'] = True; row['cause'] = KNOWN[k]
        elif not ok and k in CAUSE: row['cause'] = CAUSE[k]
        rows.append(row)
    sig = lambda r: ','.join(f"{k}:{int(bool(r[0].get(k, ('', False))[1]))}" for k, *_ in SPEC)
    stable = all(sig(r) == sig(runs[0]) for r in runs)
    if not stable:
        rows.append({'id': 'UI-RPT', 'part': '重复', 'title': '重复运行结果一致', 'baseline': '', 'input': f'--repeat {REPEAT}', 'expect': '每次相同', 'actual': ' ‖ '.join(sig(r) for r in runs), 'pass': False, 'diff': '结果不稳定'})
    errs = [e for e in errs if e]
    rows.append({'id': 'UI-ERR', 'part': '整体', 'title': '页面无脚本报错', 'baseline': '', 'input': '各组加载与操作过程', 'expect': '无 pageerror', 'actual': ' ； '.join(errs[:3]) if errs else '无', 'pass': not errs})
    meta = {'time': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'target': str(TARGET), 'baseline': (f'82c68a8 实测（{BASE}）' if BASE else '未给 --base') + '；预期按此前交付 HANDOFF（含 PR6 四处改）', 'repeat': REPEAT, 'stable': stable}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{NAME}.md').write_text(to_md('启动页 / 诊断 / 顶栏 对照测试', meta, rows))
    (OUT / f'{NAME}.json').write_text(json.dumps({'meta': meta, 'summary': summarize(rows), 'rows': rows, 'runs': [sig(r) for r in runs]}, ensure_ascii=False, indent=1))
    s = summarize(rows)
    print(f"UI 对照：共 {s['total']} 项，通过 {s['pass']}，失败 {s['fail']}（已知差异 {s['knownFail']}，新失败 {s['newFail']}）；重复 {REPEAT} 次{'一致' if stable else '不一致'}；报告 {OUT / NAME}.md")
    for r in rows:
        if not r['pass']: print(f"  ✘ {r['id']} {r['title']} —— 实际：{r['actual']}")
    sys.exit(1 if s['newFail'] else 0)

if __name__ == '__main__':
    asyncio.run(main())
