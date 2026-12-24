"""紧急修复验收（真浏览器）：双击交换机进命令行、单击看面板、左侧命令行入口。
用法：python3 e2e_dblclick.py   （需 playwright + chromium-headless-shell）
三条路径 × 两种显示方式（图标 / 真机面板），另测：双击路由器 / 防火墙、双击 PC 仍开 PC 桌面、单击后不误开命令行、端口双击断线、没有设备时左侧入口给提示。"""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
R, bad = {}, []
def chk(k, ok, info=None):
    R[k] = ('✔ ' if ok else '✘ ') + (json.dumps(info, ensure_ascii=False) if info is not None else '')
    if not ok: bad.append(k)

ST = "(id)=>({term:document.getElementById('term').classList.contains('open'), tab:NE.UI.activeTab||null, tabs:(NE.UI.tabs||[]).slice(), open:!!(NE.UI.open&&NE.UI.open[id]), sel:NE.UI.selDev||null, view:NE.UI.view})"

async def fresh(pg, view):
    await pg.evaluate("(v)=>{NE.UI.setView(v); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NE.UI.tabs.splice(0); NE.UI.activeTab=null; NE.UI.setTermOpen&&NE.UI.setTermOpen(false); NE.UI.open={}; NE.UI.render();}", view)
    await pg.wait_for_timeout(350)
    return await pg.evaluate("()=>({sw:NE.Net.devices.filter(d=>d.type==='switch').map(d=>d.id), pc:(NE.Net.devices.find(d=>d.type==='pc')||{}).id||null})")

async def head(pg, did):
    return pg.locator(f'#cards .card[data-id="{did}"] .head')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page(); pg.set_default_timeout(5000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(900)
        for view in ['icon', 'panel']:
            # —— 路径 1：单击看面板（图标模式展开真机面板；面板模式选中），不开命令行 ——
            ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
            await (await head(pg, d)).click(); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, d)
            chk(f'{view}·单击看面板', (s['open'] if view == 'icon' else s['sel'] == d) and not s['term'], s)
            # 单击后再单击（间隔超过双击时间）= 收起面板，仍不开命令行
            await (await head(pg, d)).click(); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, d)
            chk(f'{view}·再单击收起', (not s['open'] if view == 'icon' else True) and not s['term'], s)
            # —— 路径 2：双击进命令行（鼠标双击）——
            ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
            await (await head(pg, d)).dblclick(); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, d)
            chk(f'{view}·双击交换机进命令行', s['term'] and s['tab'] == d and (not s['open'] if view == 'icon' else True), s)
            # 命令行能用：敲一条命令有回显
            out = await pg.evaluate("()=>{const i=document.getElementById('cmd'); i.value='display version'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); return document.getElementById('screen').innerText.slice(-400)}")
            chk(f'{view}·命令行可输入', 'VRP' in out or 'Version' in out or 'version' in out, out[-80:])
            # 双击第二台交换机：开第二个标签
            if len(sw) > 1:
                await (await head(pg, sw[1])).dblclick(); await pg.wait_for_timeout(450)
                s = await pg.evaluate(ST, sw[1]); chk(f'{view}·双击第二台交换机', s['term'] and s['tab'] == sw[1] and len(s['tabs']) == 2, s)
            # 两次单击间隔 150ms（慢一点的双击）也算双击
            ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
            bb = await (await head(pg, d)).bounding_box(); x, y = bb['x'] + 20, bb['y'] + 12
            await pg.mouse.click(x, y); await pg.wait_for_timeout(150); await pg.mouse.click(x, y); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, d); chk(f'{view}·慢双击（间隔150ms）', s['term'] and s['tab'] == d, s)
            # 双击图标下半部（第一下展开面板后，第二下落在面板端口区也要算双击）
            ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
            bb = await (await head(pg, d)).bounding_box(); x, y = bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] - 6
            await pg.mouse.dblclick(x, y); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, d); chk(f'{view}·双击卡片下半部', s['term'] and s['tab'] == d and (not s['open'] if view == 'icon' else True), s)
            # 触摸双击（tap tap）
            ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
            await pg.evaluate("""(id)=>{const h=document.querySelector(`#cards .card[data-id="${id}"] .head`); const r=h.getBoundingClientRect();
              const fire=(el,t)=>el.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:r.left+20,clientY:r.top+12,button:0}));
              fire(h,'pointerdown'); fire(h,'pointerup');
              const h2=document.querySelector(`#cards .card[data-id="${id}"] .head`); fire(h2,'pointerdown'); fire(h2,'pointerup');}""", d)
            await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, d); chk(f'{view}·触摸双击', s['term'] and s['tab'] == d, s)
            # 双击 PC：仍开 PC 桌面（不是命令行）
            if pc:
                ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
                await (await head(pg, pc)).dblclick(); await pg.wait_for_timeout(450)
                pd = await pg.evaluate("()=>!!document.querySelector('.pcw-host #pcwClose')")
                chk(f'{view}·双击PC开桌面', pd, {'pcDesk': pd})
                await pg.evaluate("()=>{const c=document.getElementById('pcwClose'); c&&c.click();}")
            # —— 路径 3：左侧命令行入口（没开过任何命令行时）——
            ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
            await pg.evaluate("()=>document.getElementById('btnTerm').click()"); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, None)
            chk(f'{view}·左侧入口直接进命令行', s['term'] and s['tab'] is not None, s)
            # 先选中一台再点左侧入口：进选中的那台
            ids = await fresh(pg, view); sw, pc = ids['sw'], ids['pc']; d = sw[0]
            await pg.evaluate("(id)=>{NE.UI.selDev=id; NE.UI.render();}", sw[-1])
            await pg.evaluate("()=>document.getElementById('btnTerm').click()"); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, sw[-1]); chk(f'{view}·左侧入口进选中设备', s['term'] and s['tab'] == sw[-1], s)
            # 再点一次 = 收起
            await pg.evaluate("()=>document.getElementById('btnTerm').click()"); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, None); chk(f'{view}·左侧入口再点收起', not s['term'], s)
        # 左侧入口真点（打开左侧功能栏后点「命令行」按钮）
        ids = await fresh(pg, 'icon')
        vis = await pg.evaluate("()=>{const b=document.getElementById('btnTerm'); const r=b.getBoundingClientRect(); return r.width>0&&r.height>0&&getComputedStyle(b).visibility!=='hidden'}")
        if not vis:
            t = pg.locator('#btnSide')
            if await t.count(): await t.click(); await pg.wait_for_timeout(300)
        await pg.locator('#btnTerm').click(); await pg.wait_for_timeout(450)
        s = await pg.evaluate(ST, None); chk('左侧入口·真实点击', s['term'] and s['tab'] is not None, s)
        # 路由器 / 防火墙双击（换实验）
        for lab, ty in [('static', 'router'), ('fw-policy', 'firewall'), ('c-vlan', 'switch'), ('c-asa', 'firewall')]:
            ok = await pg.evaluate("(l)=>{try{NE.UI.loadLab(l); NE.UI.closeModal(); return true}catch(e){return false}}", lab)
            dd = await pg.evaluate("(t)=>(NE.Net.devices.find(d=>d.type===t)||{}).id||null", ty)
            if not ok or not dd: chk(f'{lab}·找到{ty}', False, [ok, dd]); continue
            await pg.evaluate("()=>{NE.UI.setView('icon'); NE.UI.tabs.splice(0); NE.UI.activeTab=null; NE.UI.setTermOpen(false); NE.UI.render();}")
            await pg.wait_for_timeout(300)
            await (await head(pg, dd)).dblclick(); await pg.wait_for_timeout(450)
            s = await pg.evaluate(ST, dd); chk(f'{lab}·双击{ty}进命令行', s['term'] and s['tab'] == dd, s)
        # 端口双击断线（同一个手势修复也覆盖端口）
        await pg.evaluate("()=>{NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NE.UI.setView('panel'); NE.UI.render();}")
        await pg.wait_for_timeout(300)
        cid = await pg.evaluate("()=>{const p=document.querySelector('#cards .port[data-cable]'); return p? p.dataset.cable : null}")
        if cid:
            n0 = await pg.evaluate("()=>NE.Net.cables.length")
            await pg.locator(f'#cards .port[data-cable="{cid}"]').first.dblclick(); await pg.wait_for_timeout(400)
            n1 = await pg.evaluate("()=>NE.Net.cables.length"); chk('端口双击断线', n1 == n0 - 1, [n0, n1])
        # 没有设备时，左侧入口给提示不报错
        await pg.evaluate("()=>{NE.Net.devices.splice(0); NE.Net.cables.splice(0); NE.UI.tabs.splice(0); NE.UI.activeTab=null; NE.UI.setTermOpen(false); NE.UI.render();}")
        await pg.evaluate("()=>document.getElementById('btnTerm').click()"); await pg.wait_for_timeout(300)
        s = await pg.evaluate(ST, None); chk('无设备时左侧入口只提示', not s['term'], s)
        chk('无页面报错', not errs, errs[:3])
        await b.close()
    for k, v in R.items(): print(k, v)
    print(f'双击修复验收：{len(R) - len(bad)}/{len(R)}' + ('' if not bad else '  失败：' + '、'.join(bad)))
    sys.exit(1 if bad else 0)
asyncio.run(main())
