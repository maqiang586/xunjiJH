"""第 5 项 问号旁诊断收起、点击下方展开 验收（集成构建）。用法：python3 nex_diagfold/test/diagfold_test.py <网络设备模拟器.html>"""
import os, asyncio, pathlib, sys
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
        ck('左栏「诊断工具」组收起不占位', await pg.evaluate("()=>{const t=document.getElementById('nexTool-troubleshoot');return !!t && t.offsetParent===null}"))
        bb = await pg.locator('#nexDiagBtn').bounding_box(); hb = await pg.locator('#nexHelpBtn').bounding_box()
        ck('顶栏「?」紧左边出现「诊断 ▾」，同一行（装了「设置」时中间隔它：诊断 · 设置 · ?）', bb and hb and 0 <= hb['x'] - (bb['x'] + bb['width']) <= (16 if not os.environ.get('NEX_COMBINED') else 120) and abs(bb['y'] + bb['height'] / 2 - (hb['y'] + hb['height'] / 2)) < 3, [bb, hb])
        ck('收起状态下菜单不显示', await pg.locator('#nexDiagMenu').count() == 0)
        await pg.click('#nexDiagBtn'); mb = await pg.locator('#nexDiagMenu').bounding_box()
        ck('点一下在按钮下方展开，三项：排错模式 / 配置体检 / 数据包动画', mb and mb['y'] >= bb['y'] + bb['height'] and await pg.locator('#nexDiagMenu [data-id]').all_inner_texts() and [x.split('\n')[0].replace('✓', '').strip() for x in await pg.locator('#nexDiagMenu b').all_inner_texts()] == ['排错模式', '配置体检', '数据包动画'], mb)
        ck('菜单右缘不超出窗口', mb['x'] + mb['width'] <= 1440)
        ck('PR6「诊断下方展开」：菜单紧贴「诊断 ▾」正下方往下展开（左边对齐按钮；靠窗口右边放不下时贴右边 6 px），小三角指着按钮，不往上弹', (abs(mb['x'] - bb['x']) <= 1 if bb['x'] + mb['width'] <= 1440 - 6 else abs(mb['x'] + mb['width'] - (1440 - 6)) <= 1) and 0 <= mb['y'] - (bb['y'] + bb['height']) <= 10 and await pg.evaluate("()=>{const m=document.getElementById('nexDiagMenu'),b=document.getElementById('nexDiagBtn').getBoundingClientRect(),r=m.getBoundingClientRect(),c=parseFloat(m.style.getPropertyValue('--nex-caret'));return m.getAttribute('data-dir')==='down'&&Math.abs(r.left+c+6-(b.left+b.width/2))<=2}"), [bb, mb])
        await pg.click('#nexDiagBtn'); await pg.set_viewport_size({'width': 700, 'height': 800}); await pg.wait_for_timeout(200); await pg.click('#nexDiagBtn')
        b2 = await pg.locator('#nexDiagBtn').bounding_box(); m2 = await pg.locator('#nexDiagMenu').bounding_box()
        ck('窄窗口（700 px）右边放不下时整体左移、仍在按钮下方、不出窗口', m2['x'] + m2['width'] <= 700 - 5 and m2['y'] >= b2['y'] + b2['height'] and m2['x'] >= 0, [b2, m2])
        await pg.click('#nexDiagBtn'); await pg.set_viewport_size({'width': 1440, 'height': 900}); await pg.wait_for_timeout(200); await pg.click('#nexDiagBtn')
        await pg.click('#nexDiagBtn'); ck('再点一次收起', await pg.locator('#nexDiagMenu').count() == 0)
        await pg.evaluate("()=>{window.__hit=0;document.getElementById('nexTool-cfgcheck').addEventListener('click',()=>window.__hit++)}")
        await pg.click('#nexDiagBtn'); await pg.locator('#nexDiagMenu [data-id="nexTool-cfgcheck"]').click(); await pg.wait_for_timeout(400)
        ck('点菜单「配置体检」= 点原按钮（原功能照常打开），菜单随即收起', await pg.evaluate("()=>window.__hit") == 1 and await pg.locator('#nexDiagMenu').count() == 0)
        await pg.evaluate("()=>NE.UI.closeModal&&NE.UI.closeModal()"); await pg.keyboard.press('Escape')
        await pg.click('#nexDiagBtn'); await pg.mouse.click(800, 450); await pg.wait_for_timeout(100)
        ck('点画布空白处收起', await pg.locator('#nexDiagMenu').count() == 0)
        await pg.click('#nexDiagBtn'); await pg.keyboard.press('Escape'); ck('Esc 收起', await pg.locator('#nexDiagMenu').count() == 0)
        await pg.click('#nexHelpBtn'); await pg.wait_for_timeout(200); ck('「?」帮助本身不受影响', await pg.locator('#nexHelp').count() == 1)
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'第 5 项 诊断收起：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
