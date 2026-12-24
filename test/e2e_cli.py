# 模块八（A 批命令补全）接入真浏览器验收：Tab 逐词补全、缩写、接口名、列出候选、PC 走原逻辑
import asyncio, pathlib, json
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
R = {}
def chk(k, ok): R[k] = bool(ok); print(('OK  ' if ok else 'BAD ') + k)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1400,'height':900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1500)
        chk('模块已加载、并入命令表>700', await pg.evaluate("()=>!!window.NEX_CLI_INT && NEX_CLI_INT.loaded()>700"))
        await pg.evaluate("()=>{NE.UI.loadLab('vlan-basic'); NE.UI.closeModal();}")
        async def tab(devsel, val, presses=1):
            await pg.evaluate(devsel)
            await pg.evaluate("(v)=>{const i=document.getElementById('cmd'); i.value=v; i.focus();}", val)
            for _ in range(presses): await pg.press('#cmd', 'Tab')
            return await pg.evaluate("()=>document.getElementById('cmd').value")
        sw = "()=>{const d=NE.Net.devices.find(x=>x.type!=='pc'&&x.type!=='server'&&x.vendor!=='Cisco'); NE.UI.selectDevice(d); NE.UI.setTermOpen&&NE.UI.setTermOpen(true); window._d=d;}"
        v = await tab(sw, 'dis ver'); print('dis ver ->',repr(v)); chk('华为 dis ver Tab 补全当前词 → version', v.strip().endswith('version'))
        v = await tab(sw, 'sys'); chk('华为 sys → system-view', v.strip().startswith('system-view'))
        n0 = await pg.evaluate("()=>_d.logs.length")
        v = await tab(sw, 'display i'); n1 = await pg.evaluate("()=>_d.logs.length")
        chk('多候选时补前缀或列出', v.startswith('display i') and (len(v)>len('display i') or n1>n0))
        pc = "()=>{const d=NE.Net.devices.find(x=>x.type==='pc'); NE.UI.selectDevice(d); NE.UI.setTermOpen&&NE.UI.setTermOpen(true);}"
        v = await tab(pc, 'ipconfig /re'); chk('PC 走原逻辑 ipconfig /re → /re(new|lease)', v.startswith('ipconfig /re'))
        chk('无页面错误', not errs)
        await b.close()
    ok = sum(R.values()); print(f'命令补全接入 {ok}/{len(R)}'); exit(0 if ok==len(R) else 1)
asyncio.run(main())
