import asyncio, json, pathlib
from playwright.async_api import async_playwright
url=(pathlib.Path(__file__).resolve().parent.parent / 'dist' / '网络设备模拟器.html').as_uri()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(accept_downloads=True); errs=[]; R={}
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(url); await pg.wait_for_timeout(1500)
        await pg.evaluate("()=>{NE.UI.closeModal(); NE.UI.loadLab('ospf-multi'); NE.UI.closeModal(); NEX_ZONES.add('核心区'); document.activeElement&&document.activeElement.blur(); NE.UI.persist();}")
        await pg.wait_for_timeout(300)
        # 1 刷新
        await pg.reload(); await pg.wait_for_timeout(1500)
        R['刷新后']=await pg.evaluate("()=>[(NE.Net.zones||[]).map(z=>z.name).join(','), document.querySelectorAll('#zones .zone').length]")
        # 2 命名保存 → 载入别的 → 载回
        R['命名保存']=await pg.evaluate("""()=>{NE.UI.closeModal(); const t=NEX_TOPO.saveCurrent('带分区框'); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); const mid=(NE.Net.zones||[]).length; NEX_TOPO.load(t.id); return [mid,(NE.Net.zones||[]).map(z=>z.name).join(',')];}""")
        await pg.wait_for_timeout(300)
        R['载入后画出']=await pg.evaluate("()=>document.querySelectorAll('#zones .zone').length")
        # 3 nettopo.json 导出/导入
        R['json']=await pg.evaluate("""()=>{const a=NEX_TOPO.list(); const txt=NEX_TOPO.pack(a.filter(x=>x.name==='带分区框')); NEX_TOPO.remove(a[0].id); const r=NEX_TOPO.importText(txt); const t=NEX_TOPO.list().find(x=>x.name.startsWith('带分区框')); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NEX_TOPO.load(t.id); return (NE.Net.zones||[]).map(z=>z.name).join(',');}""")
        # 4 配置 txt
        R['txt']=await pg.evaluate("""()=>{const T=NE.Import.buildText(); NE.UI.clearAll(); const z0=(NE.Net.zones||[]).length; NE.Import.applyConfigText(T); NE.UI.render(); return [z0,(NE.Net.zones||[]).map(z=>z.name).join(','), document.querySelectorAll('#zones .zone').length];}""")
        # 5 清空后刷新
        R['清空']=await pg.evaluate("()=>{NE.UI.clearAll(); NE.UI.persist&&NE.UI.persist(); return (NE.Net.zones||[]).length}")
        print(json.dumps(R,ensure_ascii=False), errs)
        await b.close()
asyncio.run(main())
