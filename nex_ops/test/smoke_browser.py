"""R10 / R13 浏览器冒烟：在集成后的页面（H 把两行 @mod 加进 shell.html 并构建后）里跑。
用法：python3 nex_ops/test/smoke_browser.py <构建好的 网络设备模拟器.html>；退出码 0 = 全过。"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
async def term(pg, cmd):
    await pg.locator('#cmd').click(); await pg.locator('#cmd').fill(cmd); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(500)
    return await pg.evaluate("()=>document.body.innerText")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1500)
        ck('模块已加载（NEX_VER / NEX_NETQ）', await pg.evaluate("()=>!!(window.NEX_VER&&window.NEX_NETQ)"))
        await pg.evaluate("""()=>{NE.UI.closeModal&&NE.UI.closeModal(); NE.UI.clearAll(); window.h=NE.Net.addDevice('S5130',200,200); window.s=NE.Net.addDevice('S5700',500,200);
          window.k=NE.Net.addCable(h,h.ports[0],s,s.ports[0]).cable; NE.UI.render();
          NE.execute(h,'system-view'); NE.execute(h,'interface Vlan-interface1'); NE.execute(h,'ip address 10.0.0.1 24'); NE.execute(h,'quit'); NE.execute(h,'quit');
          NE.execute(s,'system-view'); NE.execute(s,'interface Vlanif1'); NE.execute(s,'ip address 10.0.0.2 24'); NE.execute(s,'quit'); NE.execute(s,'quit'); NE.UI.openConsole(h);}""")
        await pg.wait_for_timeout(400)
        t = await term(pg, 'display version')
        ck('真实终端 display version（H3C）：Comware 版式 + 模拟值说明', 'H3C Comware Software, Version 7.1.070' in t and '均为模拟值' in t)
        await pg.evaluate("()=>NEX_NETQ.setLink(k.id,{delay:15})")
        t = await term(pg, 'ping 10.0.0.2')
        ck('真实终端 ping：连线设 15 ms 后往返约 30 ms，带模拟值说明', '时延 / 丢包为模拟值' in t and any(25 <= float(x) <= 40 for x in __import__('re').findall(r'time=([\d.]+) ms', t)))
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'浏览器冒烟：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
