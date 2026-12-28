"""环境探针：无头 Chromium + file:// 刷新后 localStorage 偶发整批丢失。用法：python3 env_storage_probe.py <任意构建的 网络设备模拟器.html>；基线 82c68a8 实测 1/6。"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
async def main(f):
    lost=0
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for i in range(6):
            ctx=await b.new_context(); pg=await ctx.new_page()
            await pg.add_init_script("try{localStorage.setItem('nex-start-v1',JSON.stringify({off:true}))}catch(e){}")
            await pg.goto(pathlib.Path(f).resolve().as_uri()); await pg.wait_for_timeout(1500); await pg.evaluate("()=>NE.UI.closeModal()")
            await pg.evaluate("()=>{NE.UI.openConsole(NE.Net.devices[0])}")
            await pg.wait_for_timeout(500)
            await pg.evaluate("()=>localStorage.setItem('zz-probe','1')"); await pg.click('#themeBtn'); await pg.wait_for_timeout(3000)
            await pg.reload(); await pg.wait_for_timeout(1500)
            v=await pg.evaluate("()=>[localStorage.getItem('zz-probe'),localStorage.getItem('ne-hwsim-theme')]")
            if v[0] is None: lost+=1
            await ctx.close()
        await b.close()
    print(f.split('/')[-3], 'lost', lost, '/6')
asyncio.run(main(sys.argv[1]))
