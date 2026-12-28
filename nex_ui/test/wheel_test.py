"""第 2 项 画布滚轮缩放 验收（集成构建）：Node 纯函数核对 + 浏览器里真滚轮。
用法：python3 nex_wheel/test/wheel_test.py <构建好的 网络设备模拟器.html>"""
import asyncio, pathlib, sys, os, subprocess, json
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
MOD = str(pathlib.Path(__file__).resolve().parent.parent / 'wheel_zoom.js')
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
js = "const W=require(%s);console.log(JSON.stringify([W.factor(-100,0),W.factor(100,0),W.factor(-3,1),W.factor(-1,2),W.factor(0,0),W.anchorZoom({scale:1,panX:10,panY:20},300,200,1.5)]))" % json.dumps(MOD)
f = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True).stdout)
ck('纯函数：滚轮上一格（-100 px）放大约 1.16，下一格缩小约 0.86', abs(f[0] - 1.1618) < 0.001 and abs(f[1] - 0.8607) < 0.001, f[:2])
ck('纯函数：按行（deltaMode 1）换算 16 px；按页（2）单次封顶 1.25；0 不变', abs(f[2] - 1.0747) < 0.001 and f[3] == 1.25 and f[4] == 1, f[2:5])
a = f[5]; wx = (300 - 10) / 1; ck('纯函数：锚点不动（缩放前后鼠标下的画布坐标相同）', abs((300 - a['panX']) / a['scale'] - wx) < 1e-9 and a['scale'] == 1.5)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        if os.environ.get('NEX_COMBINED'): await pg.add_init_script("try{localStorage.setItem('nex-start-v1',JSON.stringify({off:true}))}catch(e){}")  # 8 项合装时关掉开始页再测本项
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1500); await pg.evaluate("()=>{NE.UI.closeModal();NE.UI.setTermOpen&&NE.UI.setTermOpen(false)}"); await pg.wait_for_timeout(300)
        v = lambda: pg.evaluate("()=>({s:NE.UI.scale,x:NE.UI.panX,y:NE.UI.panY,hud:document.getElementById('hudZoom').textContent})")
        await pg.mouse.move(700, 400); before = await v(); wb = await pg.evaluate("()=>NE.UI.screenToWorld(700,400)")
        await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(150); after = await v(); wa = await pg.evaluate("()=>NE.UI.screenToWorld(700,400)")
        ck('直接滚轮向上 → 放大（无需 Ctrl），HUD 百分比跟着变', after['s'] > before['s'] and after['hud'] != before['hud'], [before, after])
        ck('以鼠标为锚点：鼠标下的画布坐标不变', abs(wa['x'] - wb['x']) < 0.5 and abs(wa['y'] - wb['y']) < 0.5, [wb, wa])
        for _ in range(40): await pg.mouse.wheel(0, 300)
        await pg.wait_for_timeout(150); ck('一直往下滚 → 停在主体下限 20%', abs((await v())['s'] - 0.2) < 1e-9)
        for _ in range(60): await pg.mouse.wheel(0, -300)
        await pg.wait_for_timeout(150); ck('一直往上滚 → 停在主体上限 260%', abs((await v())['s'] - 2.6) < 1e-9)
        s0 = await v(); await pg.keyboard.down('Shift'); await pg.mouse.wheel(0, 120); await pg.keyboard.up('Shift'); await pg.wait_for_timeout(100); s1 = await v()
        ck('Shift + 滚轮 → 横向平移、不缩放', s1['s'] == s0['s'] and s1['x'] != s0['x'] and s1['y'] == s0['y'], [s0, s1])
        s0 = await v(); await pg.keyboard.down('Control'); await pg.mouse.wheel(0, -100); await pg.keyboard.up('Control'); await pg.wait_for_timeout(100); s1 = await v()
        ck('Ctrl + 滚轮仍由主体处理（每格 ×1.12 / ×0.89，这里到顶不变）', s1['s'] == s0['s'] == 2.6)
        await pg.keyboard.down('Control'); await pg.mouse.wheel(0, 100); await pg.keyboard.up('Control'); await pg.wait_for_timeout(100)
        ck('Ctrl + 滚轮向下：主体 ×0.89 → 231.4%', abs((await v())['s'] - 2.6 * 0.89) < 1e-9)
        bar = await pg.locator('#nexEditBar').bounding_box(); s0 = await v()
        await pg.mouse.move(bar['x'] + 20, bar['y'] + bar['height'] / 2); await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(100)
        ck('鼠标在编辑工具条上滚 → 不缩放', (await v())['s'] == s0['s'])
        await pg.evaluate("()=>NEX_WHEEL.setMode('off')"); await pg.mouse.move(700, 400); s0 = await v(); await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(100)
        ck('关掉（setMode off）后直接滚轮不缩放', (await v())['s'] == s0['s'])
        await pg.evaluate("()=>NEX_WHEEL.setMode('on')==false && NEX_WHEEL.setMode('zoom')")
        await pg.mouse.wheel(0, 100); await pg.wait_for_timeout(600)
        await pg.evaluate("()=>NE.UI.fitView()"); sb = await pg.locator('#stage').bounding_box()
        await pg.mouse.move(sb['x'] + sb['width'] / 2, sb['y'] + sb['height'] / 2); await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(600)  # 设备都在视口内，免得刷新时主体 ensureVisible 自动适应
        keep = (await v())['s']; await pg.reload(); await pg.wait_for_timeout(1500)
        ck('滚轮缩放后 300 ms 写存档，刷新后缩放比例保持', abs((await v())['s'] - keep) < 1e-6, [keep, await v()])
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'第 2 项 滚轮缩放：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
