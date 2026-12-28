"""第 6 项 画布上方去重复按钮 验收（集成构建）。用法：python3 nex_topbtn/test/topbtn_test.py <网络设备模拟器.html>"""
import asyncio, pathlib, sys, os
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        if os.environ.get('NEX_COMBINED'): await pg.add_init_script("try{localStorage.setItem('nex-start-v1',JSON.stringify({off:true}))}catch(e){}")  # 8 项合装时关掉开始页再测本项
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1800); await pg.evaluate("()=>NE.UI.closeModal()")
        ck('纯判定：别处有同功能 → 去掉；别处没有 / 在保留名单 → 留', await pg.evaluate("()=>{const r=NEX_TOPBTN.plan(['link','fit','new','hist-undo','save'],{'#nexLinkMode':true,'#btnZoomFit':true,'#zoomBar':false,'#libNew':true},['new']);return r.hide.join()==='link'&&r.keep.join()==='fit,new,hist-undo,save'}"))
        ck('纯判定（PR6）：缺省保留名单为空，新建、保存别处有就去', await pg.evaluate("()=>{const r=NEX_TOPBTN.plan(['new','save'],{'#libNew':true,'#nexLibSaveCur':true});return NEX_TOPBTN.KEEP.length===0&&r.hide.join()==='new,save'}") and await pg.evaluate("()=>NEX_TOPBTN.plan(['save'],{}).keep.join()==='save'"))
        vis = await pg.evaluate("()=>[...document.querySelectorAll('#nexEditBar button')].filter(b=>b.offsetParent!==null).map(b=>b.getAttribute('data-k')||b.id)")
        ck('去掉的：连线 / 分区框 / 面板 / 文字 / 导入配置 / 导入 / 另存 / 管理（别处都有）', not any(k in vis for k in ['link', 'zone', 'view', 'note', 'btnImport', 'import', 'saveas', 'manage']), vis)
        ck('PR6：工具条「保存」「新建」也去掉，文件组整组不显示', not any(k in vis for k in ['save', 'new']) and await pg.evaluate("()=>{const g=document.querySelector('#nexEditBar .eb-file');return !g||g.style.display==='none'}"), vis)
        ck('「保存」移到左栏图库「新建」右边；「新建」左栏图库仍在', await pg.evaluate("()=>{const n=document.getElementById('libNew'),s=document.getElementById('nexLibSaveCur');return !!n&&!!s&&n.nextElementSibling===s&&s.textContent==='保存'}"))
        ck('保留的：编辑设备、删除、适应（缩放条隐藏着）、撤销、重做、框选、导出配置、清空、✎收起', all(k in vis for k in ['edit', 'del', 'fit', 'hist-undo', 'hist-redo', 'hist-box', 'btnSave', 'btnClear', 'toggle']), vis)
        ck('去掉的每一个，别处的同功能按钮都在', await pg.evaluate("()=>NEX_TOPBTN.PAIRS.filter(p=>NEX_TOPBTN.last.hide.includes(p.k)).every(p=>!!document.querySelector(p.other))"))
        ck('去掉的按钮仍在 DOM，可被引擎 / 脚本调用（btnImport 仍是导入配置入口）', await pg.evaluate("()=>!!document.getElementById('btnImport') && document.getElementById('btnImport').getAttribute('data-nex-dup')==='1'"))
        await pg.locator('#nexLinkMode').click(); ck('左栏「连线模式」照常切换', await pg.evaluate("()=>!!NE.UI.linkMode")); await pg.locator('#nexLinkMode').click()
        n0 = await pg.evaluate("()=>document.querySelectorAll('#notes > *').length"); await pg.locator('#btnNote').click(); await pg.wait_for_timeout(200)
        ck('画布「T 文字」照常加标签', await pg.evaluate("()=>document.querySelectorAll('#notes > *').length") > n0)
        await pg.locator('#nexEditBar [data-k="hist-undo"]').click(); await pg.wait_for_timeout(200)
        ck('工具条保留的「撤销」照常可用（撤掉刚加的标签）', await pg.evaluate("()=>document.querySelectorAll('#notes > *').length") == n0)
        ck('工具条只剩一行、没有空分组', await pg.evaluate("()=>[...document.querySelectorAll('#nexEditBar .eb-grp')].every(g=>g.style.display==='none'||[...g.querySelectorAll('button')].some(b=>b.offsetParent!==null))"))
        await pg.evaluate("()=>{NE.UI.clearAll();NE.Net.addDevice('S5700',200,200);NE.UI.render();window.__p=window.prompt;window.prompt=()=>'PR6验收';}")
        pg.once('dialog', lambda d: asyncio.ensure_future(d.accept('PR6验收')))
        n0 = await pg.evaluate("()=>(NEX_TOPO.list()||[]).length"); await pg.evaluate("()=>document.getElementById('nexLibSaveCur').click()"); await pg.wait_for_timeout(500)
        await pg.evaluate("()=>{const b=[...document.querySelectorAll('.modal button,#mask button')].find(x=>/确定|保存|存入/.test(x.textContent)&&x.offsetParent);if(b)b.click()}"); await pg.wait_for_timeout(400)
        n1 = await pg.evaluate("()=>(NEX_TOPO.list()||[]).length")
        ck('左栏「保存」= 原工具条保存（未入库 → 起名存进图库）', n1 == n0 + 1 and await pg.evaluate("()=>!!NE.UI.current"), [n0, n1])
        await pg.evaluate("()=>{NE.Net.addDevice('S5700',320,200);NE.UI.render();}"); await pg.keyboard.press('Control+s'); await pg.wait_for_timeout(500)
        ck('Ctrl+S 保存（覆盖当前拓扑，设备数更新，不新增条目）', await pg.evaluate("()=>(NEX_TOPO.list()||[]).length") == n1 and await pg.evaluate("()=>{const s=JSON.stringify(NEX_TOPO.get(NE.UI.current));return (s.match(/S5700/g)||[]).length>=2}"))
        ck('页面无报错', not errs, errs[:3])
        await pg.screenshot(path=str(pathlib.Path(__file__).parent / 'topbtn_after.png'), clip={'x': 210, 'y': 50, 'width': 1230, 'height': 60})
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'第 6 项 去重复按钮：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
