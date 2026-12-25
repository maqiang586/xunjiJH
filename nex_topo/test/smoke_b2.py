"""队列第 2 批 真浏览器冒烟（短）：改 2 步 → 刷新 → 还能撤销；触屏长按空白拖出框 → 选中；页面无报错。
用法：python3 nex_topo/test/smoke_b2.py <集成后的 网络设备模拟器.html>；退出码 0 = 全过。"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1280, 'height': 860}, has_touch=True); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1800); await pg.evaluate("()=>{NE.UI.closeModal&&NE.UI.closeModal()}")
        ck('模块已加载', await pg.evaluate("()=>!!(window.NEX_HISTP&&window.NEX_TOUCHSEL)"))
        n0 = await pg.evaluate("()=>NE.Net.devices.length")
        for i in range(2):
            await pg.evaluate("(i)=>{const d=NE.Net.addDevice('PC',300+i*300,600); NE.UI.render(); NE.UI.persist();}", i); await pg.wait_for_timeout(500)
        await pg.reload(); await pg.wait_for_timeout(1900); await pg.evaluate("()=>{NE.UI.closeModal&&NE.UI.closeModal()}")
        await pg.evaluate("()=>NEX_HIST.undo()"); await pg.wait_for_timeout(300)
        ck('改 2 步后刷新，撤销仍可用（设备数 n0+2 → n0+1）', await pg.evaluate("()=>NE.Net.devices.length") == n0 + 1)
        await pg.evaluate("()=>{NE.UI.clearAll(); [[200,200],[420,260]].forEach(([x,y])=>{const d=NE.Net.addDevice('S5700',x,y); d.x=x; d.y=y;}); NE.UI.panX=0;NE.UI.panY=0;NE.UI.scale=1;NE.UI.applyTransform&&NE.UI.applyTransform(); NE.UI.render(); NEX_HIST.clearSelection();}")
        await pg.wait_for_timeout(400)
        rc = await pg.evaluate("()=>{const c=[...document.querySelectorAll('#cards .card[data-id]')].map(e=>e.getBoundingClientRect()); return [Math.min(...c.map(r=>r.left))-30, Math.min(...c.map(r=>r.top))-30, Math.max(...c.map(r=>r.right))+30, Math.max(...c.map(r=>r.bottom))+30]}")
        cdp = await ctx.new_cdp_session(pg)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': rc[0], 'y': rc[1], 'id': 0}]}); await pg.wait_for_timeout(600)
        for s in range(1, 6): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': rc[0] + (rc[2] - rc[0]) * s / 5, 'y': rc[1] + (rc[3] - rc[1]) * s / 5, 'id': 0}]}); await pg.wait_for_timeout(30)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await pg.wait_for_timeout(300)
        ck('触屏长按空白后拖：框选 2 台', await pg.evaluate("()=>NEX_HIST.selected().length") == 2)
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'浏览器冒烟：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
