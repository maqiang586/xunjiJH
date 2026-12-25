"""收尾验收（真浏览器，一条连续的用户路径）：开实验 → 双击设备开命令行、键盘敲命令 → 左侧排错 / 配置体检 / 数据包动画
→ 悬停连线看端口 → 画分区框并拖动 → 左栏「另存」进图库、写备注 → 刷新页面 → 图库、备注、分区框、设备、连线都还在 → 再双击开命令行。
用法：python3 e2e_userpath.py（需 playwright）。退出码 0 = 全过。"""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
R, bad = {}, []
def chk(k, ok, info=None):
    R[k] = ok; print(('✔ ' if ok else '✘ ') + k + ('' if ok or info is None else ' ' + json.dumps(info, ensure_ascii=False)[:300]))
    if not ok: bad.append(k)
async def drag(pg, loc, dx, dy):
    b = await loc.bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    await pg.mouse.move(x, y); await pg.mouse.down()
    for i in range(1, 16): await pg.mouse.move(x + dx * i / 15, y + dy * i / 15); await pg.wait_for_timeout(16)
    await pg.mouse.up(); await pg.wait_for_timeout(300)
async def type_cmd(pg, c):
    await pg.click('#cmd'); await pg.keyboard.type(c); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(250)
    return await pg.evaluate("()=>document.getElementById('screen').innerText.slice(-1500)")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page(); pg.set_default_timeout(6000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1000)
        await pg.evaluate("()=>{NEX_TOPO.list().filter(t=>t.name.startsWith('UP-')).forEach(t=>NEX_TOPO.remove(t.id)); NE.UI.setView('icon'); NE.UI.loadLab(NE.LABS[0].id); NE.UI.closeModal(); if(NEX.hasAnswer(NE.LABS[0].id)) NEX.applyAnswer(NE.LABS[0].id); NE.UI.setTermOpen&&NE.UI.setTermOpen(false); NE.UI.render();}")
        await pg.wait_for_timeout(400)
        info = await pg.evaluate("()=>({n:NE.Net.devices.length, c:NE.Net.cables.length, sw:(NE.Net.devices.find(d=>d.type!=='pc'&&d.type!=='server')||{}).id})")
        chk('开实验：设备与连线就位', info['n'] >= 3 and info['c'] >= 2, info)
        # 1 双击设备开命令行，键盘敲命令
        await pg.locator(f'#cards .card[data-id="{info["sw"]}"] .head').dblclick(); await pg.wait_for_timeout(500)
        st = await pg.evaluate("(id)=>({term:document.getElementById('term').classList.contains('open'), tab:NE.UI.activeTab})", info['sw'])
        chk('双击设备 → 命令行打开、标签是这台', st['term'] and st['tab'] == info['sw'], st)
        out = await type_cmd(pg, 'display version')
        chk('键盘敲 display version 有回显', 'VRP' in out or 'Version' in out, out[-120:])
        out = await type_cmd(pg, 'system-view')
        out = await type_cmd(pg, 'display this')
        chk('进 system-view 后 display this 有回显', ']' in out, out[-120:])
        await type_cmd(pg, 'return')
        # 2 左侧三入口
        dst = await pg.evaluate("()=>{const p=NE.Net.devices.filter(d=>d.type==='pc'&&d.ports[0].ip);return p[1]?p[1].hostname:''}")
        await pg.click('#nexTool-troubleshoot'); await pg.fill('#dgDst', dst); await pg.click('#dgGo'); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#dgOut'); chk('左侧排错模式：能点、出结果', '引擎实测' in t, t[:80]); await pg.click('#mClose')
        await pg.click('#nexTool-cfgcheck'); await pg.wait_for_timeout(400)
        t = await pg.inner_text('#modal'); chk('左侧配置体检：能点、出评分', '分' in t, t[:60]); await pg.click('#mClose')
        await pg.click('#nexTool-packetanim'); await pg.fill('#paDst', dst); await pg.click('#paGo'); await pg.wait_for_timeout(1500)
        a = await pg.evaluate("()=>({bar:!!document.querySelector('.dg-bar'),step:(document.getElementById('dgStep')||{}).textContent||''})")
        chk('左侧数据包动画：画布上播放', a['bar'] and ('步' in a['step'] or '结果' in a['step']), a)
        await pg.evaluate("()=>NEX_DIAG_UI.stop()")
        # 3 悬停连线显示端口
        await pg.evaluate("()=>{NE.UI.setTermOpen&&NE.UI.setTermOpen(false); localStorage.removeItem('nex-portlab'); NE.UI.portLabels='hover'; NE.UI.setView('panel'); NE.UI.render();}"); await pg.wait_for_timeout(300)
        VIS = "()=>[...document.querySelectorAll('#wiresTop .wire-lab')].filter(g=>g.getBoundingClientRect().width>0).map(g=>g.textContent)"
        cid = await pg.evaluate("()=>NE.Net.cables[0].id")
        await pg.locator(f'#cards .port[data-cable="{cid}"]').first.hover(); await pg.wait_for_timeout(250)
        v = await pg.evaluate(VIS); chk('悬停端口：显示这条线两端端口', len(v) == 2 and all('→' in x for x in v), v)
        await pg.mouse.move(5, 880); await pg.wait_for_timeout(200)
        chk('移开：端口名隐藏', len(await pg.evaluate(VIS)) == 0)
        # 4 分区框拖动（框带着框里设备走）
        await pg.evaluate("""()=>{const ds=NE.Net.devices, W=d=>NE.UI.cardW(d), H=d=>NE.UI.cardHeight(d);
          const x0=Math.min(...ds.map(d=>d.x))-40,y0=Math.min(...ds.map(d=>d.y))-50,x1=Math.max(...ds.map(d=>d.x+W(d)))+40,y1=Math.max(...ds.map(d=>d.y+H(d)))+40;
          NE.Net.zones=[{id:'zU',x:x0,y:y0,w:x1-x0,h:y1-y0,name:'实验区',color:'#2f81f7'}]; NE.UI.render(); NE.UI.persist();}""")
        z0 = await pg.evaluate("()=>({z:[NE.Net.zones[0].x,NE.Net.zones[0].y], d:[NE.Net.devices[0].x,NE.Net.devices[0].y]})")
        await drag(pg, pg.locator('#zones .zone .zt .zn'), 120, 60)
        z1 = await pg.evaluate("()=>({z:[NE.Net.zones[0].x,NE.Net.zones[0].y], d:[NE.Net.devices[0].x,NE.Net.devices[0].y]})")
        moved = z1['z'][0] != z0['z'][0] and z1['d'][0] - z0['d'][0] == z1['z'][0] - z0['z'][0]
        chk('拖分区框标题：框和框里设备一起移动', moved, [z0, z1])
        # 5 左栏另存进图库 + 写备注
        pg.once('dialog', lambda d: asyncio.ensure_future(d.accept('UP-收尾验收')))
        await pg.click('#libSave'); await pg.wait_for_timeout(600)
        chk('左栏「另存」进图库', await pg.evaluate("()=>NEX_TOPO.list().some(t=>t.name==='UP-收尾验收')"))
        await pg.click('#libMgr'); await pg.wait_for_timeout(300)
        row = pg.locator('.tps-row[data-id]').filter(has=pg.locator('input[value="UP-收尾验收"]'))
        await row.locator('.tps-note').fill('收尾验收：分区框+备注'); await row.locator('.tps-note').blur(); await pg.wait_for_timeout(300)
        await pg.click('#tpsClose')
        snap = await pg.evaluate("()=>({n:NE.Net.devices.length,c:NE.Net.cables.length,z:[NE.Net.zones[0].x,NE.Net.zones[0].y]})")
        # 6 刷新页面：全都还在
        await pg.wait_for_timeout(500); await pg.reload(); await pg.wait_for_timeout(1400)
        s = await pg.evaluate("()=>{const t=NEX_TOPO.list().find(t=>t.name==='UP-收尾验收'); return {has:!!t, note:t&&t.note, cur:t&&NE.UI.current===t.id, side:[...document.querySelectorAll('#nexLib .lib-it')].some(e=>e.textContent.includes('UP-收尾验收')), n:NE.Net.devices.length,c:NE.Net.cables.length,z:(NE.Net.zones[0]?[NE.Net.zones[0].x,NE.Net.zones[0].y]:null)}}")
        chk('刷新后图库里还在、左栏可见', s['has'] and s['side'], s)
        chk('刷新后备注还在', s['note'] == '收尾验收：分区框+备注', s)
        chk('刷新后是当前拓扑', s['cur'], s)
        chk('刷新后设备、连线数不变', s['n'] == snap['n'] and s['c'] == snap['c'], [s, snap])
        chk('刷新后分区框位置不变', s['z'] == snap['z'], [s, snap])
        # 7 刷新后再双击仍能开命令行
        did = await pg.evaluate("()=>(NE.Net.devices.find(d=>d.type!=='pc'&&d.type!=='server')||{}).id")
        await pg.locator(f'#cards .card[data-id="{did}"] .head').dblclick(); await pg.wait_for_timeout(500)
        out = await type_cmd(pg, 'display version')
        chk('刷新后双击再开命令行可用', 'VRP' in out or 'Version' in out, out[-120:])
        await pg.evaluate("()=>NEX_TOPO.list().filter(t=>t.name.startsWith('UP-')).forEach(t=>NEX_TOPO.remove(t.id))")
        chk('全程无页面错误', not errs, errs[:3])
        await b.close()
    print(f'用户实际路径：{len(R)-len(bad)}/{len(R)}'); raise SystemExit(1 if bad else 0)
asyncio.run(main())
