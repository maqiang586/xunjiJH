"""R13 界面入口（真浏览器）：选中连线出面板 → 设时延 50 ms → ping 显示时延变大；清除后恢复；不选连线面板隐藏。"""
import asyncio, json, pathlib, re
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
        await pg.evaluate("()=>{NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NE.UI.render();}"); await pg.wait_for_timeout(400)
        chk('未选连线时面板隐藏', await pg.evaluate("()=>{const b=document.getElementById('netqBox'); return !b || b.style.display!=='block'}"))
        cid = await pg.evaluate("()=>{const c=NE.Net.cables[0]; NE.UI.selCable=c.id; return c.id}"); await pg.wait_for_timeout(400)
        chk('选中连线出面板', await pg.evaluate("()=>document.getElementById('netqBox').style.display==='block'"))
        await pg.fill('#netqBox input[data-k=delay]', '50'); await pg.dispatch_event('#netqBox input[data-k=delay]', 'change')
        chk('面板写入 NEX_NETQ', await pg.evaluate("(id)=>(NEX_NETQ.getLink(id)||{}).delay===50", cid))
        out = await pg.evaluate("()=>{const pc=NE.Net.devices.find(d=>d.type==='pc'); const ip=NE.Net.devices.filter(d=>d.type==='pc')[1].ports[0].ip; NEX_NETQ.seed(1); return (NE.execute(pc,'ping '+ip).lines||[]).join('\\n')}")
        ms = [int(x) for x in re.findall(r'time[=<](\d+)', out)]
        chk('ping 时延随设置变大（≥40 ms）', ms and min(ms) >= 40, out[-300:])
        await pg.click('#netqBox button[data-k=clear]')
        out = await pg.evaluate("()=>{const pc=NE.Net.devices.find(d=>d.type==='pc'); const ip=NE.Net.devices.filter(d=>d.type==='pc')[1].ports[0].ip; return (NE.execute(pc,'ping '+ip).lines||[]).join('\\n')}")
        ms = [int(x) for x in re.findall(r'time[=<](\d+)', out)]
        chk('清除后恢复默认（<40 ms）', (not ms or max(ms) < 40) and await pg.evaluate("(id)=>NEX_NETQ.getLink(id)===null", cid), out[-200:])
        await pg.evaluate("()=>{NE.UI.selCable=null}"); await pg.wait_for_timeout(400)
        chk('取消选中面板隐藏', await pg.evaluate("()=>document.getElementById('netqBox').style.display!=='block'"))
        chk('无页面错误', not errs, errs[:2])
        await b.close()
    print(f'连线质量面板：{len(R)-len(bad)}/{len(R)}'); raise SystemExit(1 if bad else 0)
asyncio.run(main())
