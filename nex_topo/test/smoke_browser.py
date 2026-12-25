"""第 1 批 对齐 / 分布 真浏览器冒烟：在集成后的页面里跑（H 把 @mod 加进 shell.html 并构建后）。
用法：python3 nex_topo/test/smoke_browser.py <构建好的 网络设备模拟器.html>；退出码 0 = 全过。
核对：真鼠标 Shift 框选 → 浮动工具条出现 → 点「左对齐」→ 位置变化；Ctrl+Z 一步撤销；快捷键 Alt+Shift+H 等间距；少于 2 台时工具条收起；页面无报错。"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1500)
        await pg.evaluate("""()=>{NE.UI.closeModal&&NE.UI.closeModal(); NE.UI.setView&&NE.UI.setView('icon'); NE.UI.clearAll();
          const a=NE.Net.addDevice('S5700',200,150), b=NE.Net.addDevice('PC',520,330), c=NE.Net.addDevice('AR6121',900,220);
          a.x=200;a.y=150;b.x=520;b.y=330;c.x=900;c.y=220; NE.UI.render(); NE.UI.persist(); window.__ids=[a.id,b.id,c.id];}""")
        await pg.wait_for_timeout(600); await pg.evaluate("()=>NEX_HIST.reset()")
        ck('模块已加载', await pg.evaluate("()=>!!window.NEX_ALIGN"))
        box = await pg.evaluate("""()=>{const r=[...document.querySelectorAll('#cards .card[data-id]')].map(e=>e.getBoundingClientRect()); return [Math.min(...r.map(x=>x.left))-40, Math.min(...r.map(x=>x.top))-40, Math.max(...r.map(x=>x.right))+40, Math.max(...r.map(x=>x.bottom))+40]}""")
        await pg.keyboard.down('Shift'); await pg.mouse.move(box[0], box[1]); await pg.mouse.down(); await pg.mouse.move((box[0]+box[2])/2, (box[1]+box[3])/2, steps=5); await pg.mouse.move(box[2], box[3], steps=5); await pg.mouse.up(); await pg.keyboard.up('Shift')
        await pg.wait_for_timeout(400)
        n = await pg.evaluate("()=>NEX_HIST.selected().length")
        bar = await pg.locator('#nexAlignBar').count()
        ck('真鼠标 Shift 框选 3 台 → 浮动工具条出现（显示已选 3 台）', n == 3 and bar == 1 and '已选 3 台' in (await pg.locator('#nexAlignBar .nab-n').inner_text()), [n, bar])
        await pg.locator('#nexAlignBar [data-op="left"]').click(); await pg.wait_for_timeout(700)
        xs = await pg.evaluate("()=>__ids.map(id=>NE.Net.getDevice(id).x)")
        ck('点「左对齐」：三台 x 都变成 200', xs == [200, 200, 200], xs)
        ws = await pg.evaluate("()=>__ids.map(id=>NE.UI.cardW(NE.Net.getDevice(id)))")
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(700)
        xs2 = await pg.evaluate("()=>__ids.map(id=>NE.Net.getDevice(id).x)")
        ck('Ctrl+Z 一步撤销回原位', xs2 == [200, 520, 900], xs2)
        await pg.evaluate("()=>NEX_HIST.select(__ids)"); await pg.wait_for_timeout(200)
        await pg.mouse.click(5, 5)  # 让焦点离开输入框
        await pg.evaluate("()=>NEX_HIST.select(__ids)"); await pg.wait_for_timeout(200)
        await pg.keyboard.press('Alt+Shift+KeyH'); await pg.wait_for_timeout(600)
        gaps = await pg.evaluate("()=>{const d=__ids.map(id=>NE.Net.getDevice(id)).sort((a,b)=>a.x-b.x); return d.slice(1).map((x,i)=>x.x-(d[i].x+NE.UI.cardW(d[i])))}")
        ck('快捷键 Alt+Shift+H：水平等间距（空隙相等，卡宽 ' + str(sorted(set(ws))) + '）', len(gaps) == 2 and abs(gaps[0] - gaps[1]) <= 1, gaps)
        await pg.evaluate("()=>NEX_HIST.select([__ids[0]])"); await pg.wait_for_timeout(300)
        ck('只剩 1 台选中：工具条收起', await pg.locator('#nexAlignBar').count() == 0)
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'浏览器冒烟：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
