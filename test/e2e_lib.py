"""第十一批真浏览器验收：分区框拖动、连线端口名悬停显示、拓扑图库（导入多个保留 + 备注 + 刷新不丢 + 当前标示）。
用法：python3 e2e_lib.py   （需 playwright + chromium-headless-shell）"""
import asyncio, json, pathlib, tempfile
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
TMP = pathlib.Path(tempfile.mkdtemp())
R, bad = {}, []
def chk(k, ok, info=None):
    R[k] = ('✔ ' if ok else '✘ ') + (json.dumps(info, ensure_ascii=False) if info is not None else '')
    if not ok: bad.append(k)

async def drag(pg, loc, dx, dy):
    b = await loc.bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    await pg.mouse.move(x, y); await pg.mouse.down()
    for i in range(1, 16): await pg.mouse.move(x + dx * i / 15, y + dy * i / 15); await pg.wait_for_timeout(16)
    await pg.mouse.up(); await pg.wait_for_timeout(300)

SN = """()=>({z:NE.Net.zones.map(z=>[z.x,z.y]), d:NE.Net.devices.map(d=>[d.hostname,d.x,d.y]),
  zel:[...document.querySelectorAll('#zones .zone')].map(e=>[parseFloat(e.style.left),parseFloat(e.style.top)]),
  cel:[...document.querySelectorAll('#cards .card')].map(c=>[parseFloat(c.style.left),parseFloat(c.style.top)]),
  w:[...document.querySelectorAll('#wires .wire-g line.wire')].map(l=>[+l.getAttribute('x1'),+l.getAttribute('y1'),+l.getAttribute('x2'),+l.getAttribute('y2')])})"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(900)
        await pg.evaluate("()=>{NEX_TOPO.list().forEach(t=>NEX_TOPO.remove(t.id)); NE.UI.setView('icon'); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NE.UI.setTermOpen&&NE.UI.setTermOpen(false);}")
        # ---------- 1 分区框拖动 ----------
        await pg.evaluate("""()=>{const ds=NE.Net.devices; ds.forEach(d=>{d.x+=120;d.y+=160});
          const W=d=>NE.UI.cardW(d),H=d=>NE.UI.cardHeight(d);
          const x0=Math.min(...ds.map(d=>d.x))-40,y0=Math.min(...ds.map(d=>d.y))-50,x1=Math.max(...ds.map(d=>d.x+W(d)))+40,y1=Math.max(...ds.map(d=>d.y+H(d)))+40;
          // 最后一台故意压在右边框上（中心在框外、六成在框内），也要跟着走
          const last=ds[ds.length-1]; NE.Net.zones=[{id:'zA',x:x0,y:y0,w:(last.x+W(last)*0.6)-x0,h:y1-y0,name:'核心区',color:'#2f81f7'}];
          NE.UI.render(); NE.UI.persist();}""")
        a = await pg.evaluate(SN)
        await drag(pg, pg.locator('#zones .zone .zt .zn'), 150, 90)
        b1 = await pg.evaluate(SN)
        eb = await pg.locator('#zones .zone .ze-b').bounding_box()
        print('边框处元素', await pg.evaluate("([x,y])=>{const e=document.elementFromPoint(x,y);return e.className.baseVal!==undefined?('svg:'+e.className.baseVal):e.className}", [eb['x']+eb['width']/2, eb['y']+eb['height']/2]))
        await drag(pg, pg.locator('#zones .zone .ze-b'), -80, 40)
        b2 = await pg.evaluate(SN)
        def delta(p, q): return [round(q[0] - p[0]), round(q[1] - p[1])]
        zd1, zd2 = delta(a['z'][0], b1['z'][0]), delta(b1['z'][0], b2['z'][0])
        dd1 = [delta(x[1:], y[1:]) for x, y in zip(a['d'], b1['d'])]; dd2 = [delta(x[1:], y[1:]) for x, y in zip(b1['d'], b2['d'])]
        chk('拖标题：框和设备一起走', zd1 != [0, 0] and all(x == zd1 for x in dd1), {'框': zd1, '设备': dd1})
        chk('拖边框：框和设备一起走', zd2 != [0, 0] and all(x == zd2 for x in dd2), {'框': zd2, '设备': dd2})
        chk('压边设备不丢', dd1[-1] == zd1, dd1[-1])
        chk('画面与数据一致（不错位）', b2['zel'][0] == b2['z'][0] and all(c == d[1:] for c, d in zip(b2['cel'], b2['d'])), None)
        wd = [delta(x[:2], y[:2]) for x, y in zip(a['w'], b2['w'])]
        tot = [zd1[0] + zd2[0], zd1[1] + zd2[1]]
        chk('连线跟着走', all(x == tot for x in wd), {'线端位移': wd, '应为': tot})
        await pg.reload(); await pg.wait_for_timeout(900)
        await pg.evaluate("()=>NE.UI.setTermOpen&&NE.UI.setTermOpen(false)")
        r = await pg.evaluate(SN)
        chk('拖动后刷新不变', r['z'] == b2['z'] and r['d'] == b2['d'], None)
        await pg.screenshot(path=str(TMP / 'zone_drag.png'))
        # ---------- 2 端口名悬停显示 ----------
        await pg.evaluate("()=>{localStorage.removeItem('nex-portlab'); NE.UI.portLabels='hover'; NE.UI.setView('panel'); NE.UI.render();}"); await pg.wait_for_timeout(300)
        VIS = "()=>[...document.querySelectorAll('#wiresTop .wire-lab')].filter(g=>g.getBoundingClientRect().width>0).map(g=>g.textContent)"
        v0 = await pg.evaluate(VIS)
        chk('真机面板：平时不显示端口名', len(v0) == 0, v0)
        cid = await pg.evaluate("()=>NE.Net.cables[0].id")
        hit = pg.locator(f'#wires .wire-g[data-cable="{cid}"] .wire-hit')
        bb = await hit.bounding_box()
        pt = await pg.evaluate("""(id)=>{const l=document.querySelector(`#wires .wire-g[data-cable="${id}"] .wire`);const L=l.getTotalLength?l.getTotalLength():0;const m=l.getPointAtLength(L/2);const s=l.ownerSVGElement.getScreenCTM?l.getScreenCTM():null;const q=new DOMPoint(m.x,m.y).matrixTransform(s);return [q.x,q.y]}""", cid)
        await pg.mouse.move(pt[0], pt[1]); await pg.wait_for_timeout(200)
        print('线中点元素', await pg.evaluate("([x,y])=>{const e=document.elementFromPoint(x,y);return (e.className.baseVal!==undefined?'svg:'+e.className.baseVal:e.className)+' / '+e.parentNode.getAttribute('class')}", pt))
        v1 = await pg.evaluate(VIS); hov = await pg.evaluate(f"()=>!!document.querySelector('#wires .wire-g.hov[data-cable=\"{cid}\"]')")
        await pg.screenshot(path=str(TMP / 'hover_wire.png'))
        chk('悬停连线：高亮并显示本端口→对端', hov and len(v1) == 2 and all('→' in x for x in v1), v1)
        await pg.mouse.move(5, 880); await pg.wait_for_timeout(150)
        chk('移开后隐藏', len(await pg.evaluate(VIS)) == 0, None)
        port = pg.locator(f'#cards .port[data-cable="{cid}"]').first
        await port.hover(); await pg.wait_for_timeout(200)
        v2 = await pg.evaluate(VIS)
        chk('悬停端口也显示这条线', len(v2) == 2, v2)
        await pg.click('#nexPortLab'); await pg.mouse.move(5, 880); await pg.wait_for_timeout(200)
        chk('可切成全部显示', len(await pg.evaluate(VIS)) == 2 * len(await pg.evaluate("()=>NE.Net.cables")), await pg.inner_text('#nexPortLab'))
        await pg.click('#nexPortLab'); await pg.click('#nexPortLab')
        # ---------- 3 拓扑图库 ----------
        files = []
        for i, lab in enumerate(['vlan-basic', 'ospf-single', 'acl']):
            txt = await pg.evaluate(f"""()=>{{NE.UI.loadLab('{lab}'); NE.UI.closeModal(); NE.UI.persist();
               return NEX_TOPO.pack([{{name:'E2E-库-{i+1}', note:'', time:'2026-12-24 12:00', data:localStorage.getItem(NE.UI.LS_KEY)}}]);}}""")
            f = TMP / f'E2E-库-{i+1}.nettopo.json'; f.write_text(txt, encoding='utf-8'); files.append(str(f))
        async with pg.expect_file_chooser() as fc:
            await pg.click('#libImp')
        await (await fc.value).set_files(files); await pg.wait_for_timeout(800)
        names = await pg.evaluate("()=>NEX_TOPO.list().map(t=>t.name)")
        chk('一次导入 3 个拓扑都进图库', all(f'E2E-库-{i}' in names for i in (1, 2, 3)), names)
        # 打开第 2 个（左栏点击），写备注（弹窗）
        await pg.locator('#nexLib .lib-it', has_text='E2E-库-2').click(); await pg.wait_for_timeout(300)
        if await pg.locator('#nexAsk [data-k=ok]').is_visible(): await pg.click('#nexAsk [data-k=ok]')  # 画布没存进图库时会先确认
        await pg.wait_for_timeout(500)
        cur = await pg.evaluate("()=>{const t=NEX_TOPO.get(NE.UI.current);return t&&t.name}")
        chk('左栏点开 → 成为当前并高亮', cur == 'E2E-库-2' and await pg.locator('#nexLib .lib-it.cur', has_text='E2E-库-2').count() == 1, cur)
        await pg.click('#nexTopo'); await pg.wait_for_timeout(200)
        row = pg.locator('.tps-row[data-id]').filter(has=pg.locator('input[value="E2E-库-2"]'))
        chk('弹窗里当前那份有「当前」标记', await row.locator('.tps-cur').count() == 1, None)
        await row.locator('.tps-note').fill('OSPF 单区域，给新人练手'); await row.locator('.tps-note').blur(); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(TMP / 'lib_modal.png'))
        await pg.click('#tpsClose')
        # 改动自动存回当前那份
        before = await pg.evaluate("()=>NEX_TOPO.get(NE.UI.current).devices")
        await pg.evaluate("()=>{NE.Net.addDevice('PC',900,600); NE.UI.render(); NE.UI.persist();}"); await pg.wait_for_timeout(700)
        after = await pg.evaluate("()=>NEX_TOPO.get(NE.UI.current).devices")
        chk('画布改动自动存回当前拓扑', after == before + 1, [before, after])
        # 新建 + 无限增加（再加 30 份）
        await pg.click('#libNew'); await pg.wait_for_timeout(300)
        if await pg.locator('#nexAsk [data-k=ok]').is_visible(): await pg.click('#nexAsk [data-k=ok]'); await pg.wait_for_timeout(300)
        n_new = await pg.evaluate("()=>{const t=NEX_TOPO.get(NE.UI.current);return t&&t.name}")
        await pg.evaluate("()=>{for(let i=0;i<30;i++){NE.UI.loadLab('vlan-basic');NE.UI.closeModal();NEX_TOPO.saveCurrent('E2E-批量-'+i);}}")
        total = await pg.evaluate("()=>NEX_TOPO.list().length")
        # 刷新后全在：数量、备注、当前
        cur0 = await pg.evaluate("()=>NE.UI.current")
        await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_timeout(1200)
        s = await pg.evaluate("()=>({n:NEX_TOPO.list().length, note:(NEX_TOPO.list().find(t=>t.name==='E2E-库-2')||{}).note, cur:NE.UI.current, side:document.querySelectorAll('#nexLib .lib-it').length, curSide:document.querySelectorAll('#nexLib .lib-it.cur').length})")
        chk('新建空白拓扑', bool(n_new) and n_new.startswith('新拓扑'), n_new)
        chk('刷新后图库全在（含 30+ 份）', s['n'] == total and total >= 34 and s['side'] == total, s)
        chk('刷新后备注还在', s['note'] == 'OSPF 单区域，给新人练手', s['note'])
        chk('刷新后当前拓扑仍标示', s['cur'] == cur0 and s['curSide'] == 1, s)
        # 改名、删除
        await pg.evaluate("()=>{const t=NEX_TOPO.list().find(t=>t.name==='E2E-库-1'); NEX_TOPO.rename(t.id,'E2E-库-1-改'); NEX_TOPO.remove(NEX_TOPO.list().find(t=>t.name==='E2E-库-3').id);}")
        await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_timeout(1000)
        nm = await pg.evaluate("()=>NEX_TOPO.list().map(t=>t.name)")
        chk('改名、删除刷新后生效', 'E2E-库-1-改' in nm and 'E2E-库-3' not in nm, None)
        await pg.screenshot(path=str(TMP / 'lib_side.png'))
        await pg.evaluate("()=>NEX_TOPO.list().filter(t=>/^E2E|^新拓扑/.test(t.name)).forEach(t=>NEX_TOPO.remove(t.id))")
        chk('页面无报错', not errs, errs[:3])
        await b.close()
    for k, v in R.items(): print(k.ljust(24), v)
    print('截图目录', TMP)
    print('通过 %d/%d' % (len(R) - len(bad), len(R)))
asyncio.run(main())
