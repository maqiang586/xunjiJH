"""R11 / R12 浏览器冒烟：在集成后的页面（H 把两行 @mod 加进 shell.html 并构建后）里跑。
用法：python3 test/smoke_browser.py <构建好的 网络设备模拟器.html>；退出码 0 = 全过。
核对：不经过命令行的拔插线也能被定时比对记下日志；在真实终端里敲命令能看到日志 / 光模块回显；页面无报错。"""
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
        ck('模块已加载（NEX_LOG / NEX_PORT）', await pg.evaluate("()=>!!(window.NEX_LOG&&window.NEX_PORT)"))
        await pg.evaluate("()=>{NE.UI.closeModal && NE.UI.closeModal(); NE.UI.clearAll(); window.a=NE.Net.addDevice('S5700',200,200); window.b=NE.Net.addDevice('S5700',500,200); NE.UI.render();}")
        await pg.wait_for_timeout(1600)
        await pg.evaluate("()=>{const pa=a.ports.find(p=>p.kind==='SFP'), pb=b.ports.find(p=>p.kind==='SFP'); NE.Net.addCable(a,pa,b,pb); NE.recomputeStp(); NE.UI.render();}")
        await pg.wait_for_timeout(2600)
        lb = await pg.evaluate("()=>NE.execute(a,'display logbuffer').lines.join('\\n')")
        ck('界面里连线（不经过命令行）：定时比对记下 IF_STATE UP', 'IFPDT/4/IF_STATE' in lb and 'UP state' in lb, lb.split('\n')[-1:])
        await pg.evaluate("()=>NE.UI.openConsole(a)"); await pg.wait_for_timeout(300)
        inp = pg.locator('#cmd')
        await inp.click(); await inp.type('display transceiver interface GigabitEthernet0/1/1 verbose'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        txt = await pg.evaluate("()=>document.body.innerText")
        ck('真实终端敲 display transceiver … verbose：有 RX Power 和模拟值说明', 'RX Power(dBm)' in txt and '模拟值' in txt)
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'浏览器冒烟：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
