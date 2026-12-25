"""R10 界面入口（真浏览器）：选中设备出 License（演示用）面板 → 勾选激活 → display license 回显变化 → 过期按钮 → 取消选中隐藏；PC 不出面板。"""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
R, bad = {}, []
def chk(k, ok, info=None):
    R[k] = ok; print(('✔ ' if ok else '✘ ') + k + ('' if ok else ' ' + json.dumps(info, ensure_ascii=False)[:200]))
    if not ok: bad.append(k)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(900)
        did = await pg.evaluate("()=>{NE.UI.closeModal&&NE.UI.closeModal(); NE.UI.clearAll(); const r=NE.Net.addDevice('AR6121',200,200); NE.Net.addDevice('PC',400,200); NE.UI.render(); return r.id}")
        chk('未选设备时面板隐藏', await pg.evaluate("()=>{const b=document.getElementById('licBox'); return !b||b.style.display!=='block'}"))
        await pg.evaluate("(id)=>{NE.UI.selDev=id}", did); await pg.wait_for_timeout(450)
        chk('选中路由器出 License（演示用）面板', await pg.evaluate("()=>{const b=document.getElementById('licBox'); return b.style.display==='block' && /演示用/.test(b.innerText)}"))
        chk('面板显示当前状态（基础包已激活、安全包未激活）', await pg.evaluate("()=>{const t=document.getElementById('licBox').innerText; return /已激活/.test(t)&&/未激活/.test(t)}"))
        await pg.check('#licBox input[data-lic=sec]'); await pg.wait_for_timeout(200)
        chk('勾选安全包 → NEX_VER.licensed 为真', await pg.evaluate("(id)=>NEX_VER.licensed(NE.Net.devices.find(d=>d.id===id),'sec')", did))
        chk('状态文字变为已激活', await pg.evaluate("()=>/已激活/.test(document.querySelector('#licBox [data-state=sec]').innerText)"))
        out = await pg.evaluate("(id)=>(NE.execute(NE.Net.devices.find(d=>d.id===id),'display license').lines||[]).join('\\n')", did)
        chk('display license 回显随之变化（LAR0SECP00 为 YES）', 'LAR0SECP00' in out and 'YES' in out.split('LAR0SECP00')[1].split('\n')[0], out[-300:])
        await pg.click('#licBox button[data-exp=sec]'); await pg.wait_for_timeout(200)
        chk('过期按钮 → 已过期、licensed 为假', await pg.evaluate("(id)=>!NEX_VER.licensed(NE.Net.devices.find(d=>d.id===id),'sec') && /已过期/.test(document.querySelector('#licBox [data-state=sec]').innerText)", did))
        pcid = await pg.evaluate("()=>NE.Net.devices.find(d=>d.type==='pc').id")
        await pg.evaluate("(id)=>{NE.UI.selDev=id}", pcid); await pg.wait_for_timeout(450)
        chk('选中 PC 不出面板', await pg.evaluate("()=>document.getElementById('licBox').style.display!=='block'"))
        await pg.evaluate("()=>{NE.UI.selDev=null}"); await pg.wait_for_timeout(450)
        chk('取消选中面板隐藏', await pg.evaluate("()=>document.getElementById('licBox').style.display!=='block'"))
        chk('无页面错误', not errs, errs[:2])
        await b.close()
    print(f'License 演示面板：{len(R)-len(bad)}/{len(R)}'); raise SystemExit(1 if bad else 0)
asyncio.run(main())
