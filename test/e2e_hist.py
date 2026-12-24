"""画布撤销 / 重做 + 框选多台设备 验收（真浏览器）：topo_history.js（NEX_HIST）。
用法：python3 e2e_hist.py；退出码 0 = 全过。每项标 [正常] / [边界] / [异常]。"""
import asyncio, json, pathlib, tempfile
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
SHOT = pathlib.Path(tempfile.mkdtemp())
R, bad, cats = {}, [], {}
def chk(cat, k, ok, info=None):
    key = f'[{cat}] {k}'
    R[key] = ('✔ ' if ok else '✘ ') + (json.dumps(info, ensure_ascii=False) if info is not None else '')
    c = cats.setdefault(cat, [0, 0]); c[1] += 1
    if ok: c[0] += 1
    else: bad.append(key)
POS = "()=>NE.Net.devices.map(d=>d.hostname+'@'+d.x+','+d.y).sort().join('|')"
async def ask_ok(pg):
    if await pg.locator('#nexAsk [data-k=ok]').count(): await pg.locator('#nexAsk [data-k=ok]').click(); await pg.wait_for_timeout(250)
async def settle(pg): await pg.wait_for_timeout(450)
async def lab(pg):
    await pg.evaluate("()=>{NE.UI.setView('icon'); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NE.UI.selDev=null; NE.UI.render(); NE.UI.fitView&&NE.UI.fitView();}")
    await pg.wait_for_timeout(500); await pg.evaluate("()=>NEX_HIST.reset()")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page(); pg.set_default_timeout(5000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1500)
        await lab(pg)
        btn = await pg.evaluate("()=>[...document.querySelectorAll('#nexEditBar .eb-hist button')].map(b=>b.textContent.trim())")
        chk('正常', '工具条有 撤销 / 重做 / 框选', btn == ['↶ 撤销', '↷ 重做', '框选'], btn)
        chk('边界', '刚载入：没有可撤销的步骤，撤销按钮置灰', await pg.evaluate("()=>!NEX_HIST.canUndo() && document.querySelector('#nexEditBar [data-k=hist-undo]').disabled"))
        # ---- 撤销 / 重做：移动 ----
        p0 = await pg.evaluate(POS)
        card = pg.locator('#cards .card').first; bb = await card.bounding_box()
        await pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + 12); await pg.mouse.down(); await pg.mouse.move(bb['x'] + bb['width'] / 2 + 120, bb['y'] + 70, steps=8); await pg.mouse.up(); await settle(pg)
        p1 = await pg.evaluate(POS)
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300); p2 = await pg.evaluate(POS)
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(300); p3 = await pg.evaluate(POS)
        chk('正常', '撤销 / 重做：拖动设备（Ctrl+Z / Ctrl+Y）', p1 != p0 and p2 == p0 and p3 == p1, None)
        # ---- 删除设备 → 撤销还原（含连线） ----
        c0 = await pg.evaluate("()=>[NE.Net.devices.length, NE.Net.cables.length]")
        await pg.evaluate("()=>{const d=NE.Net.devices.find(x=>x.type!=='switch'); d.__ok=true; NE.UI.removeDevice(d);}"); await settle(pg)
        c1 = await pg.evaluate("()=>[NE.Net.devices.length, NE.Net.cables.length]")
        await pg.locator('#nexEditBar [data-k=hist-undo]').click(); await pg.wait_for_timeout(300)
        c2 = await pg.evaluate("()=>[NE.Net.devices.length, NE.Net.cables.length]")
        chk('正常', '撤销：删设备后点「撤销」，设备和连线都回来', c1[0] == c0[0] - 1 and c1[1] < c0[1] and c2 == c0, [c0, c1, c2])
        await pg.locator('#nexEditBar [data-k=hist-redo]').click(); await pg.wait_for_timeout(300)
        chk('正常', '重做：点「重做」再删掉', await pg.evaluate("()=>NE.Net.devices.length") == c0[0] - 1)
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        # ---- 配置改动可撤销 ----
        sw = await pg.evaluate("()=>NE.Net.devices.find(d=>d.type==='switch').id")
        h0 = await pg.evaluate("(id)=>NE.Net.getDevice(id).hostname", sw)
        await pg.evaluate("(id)=>{const d=NE.Net.getDevice(id); NE.execute(d,'system-view'); NE.execute(d,'sysname CORE-X'); NE.execute(d,'quit'); NE.UI.render(); NE.UI.persist();}", sw); await settle(pg)
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        chk('正常', '撤销：命令行改的配置（sysname）也能撤销', await pg.evaluate("(id)=>NE.Net.getDevice(id).hostname", sw) == h0, h0)
        # ---- 平移缩放不算一步；撤销保持视图 ----
        d0 = await pg.evaluate("()=>NEX_HIST.depth().undo")
        await pg.evaluate("()=>{NE.UI.panX+=200; NE.UI.scale=0.8; NE.UI.render(); NE.UI.persist();}"); await settle(pg)
        d1 = await pg.evaluate("()=>NEX_HIST.depth().undo")
        chk('边界', '只平移 / 缩放不记成一步', d1 == d0, [d0, d1])
        await pg.evaluate("()=>{NE.Net.devices[0].x+=50; NE.UI.render(); NE.UI.persist();}"); await settle(pg)
        view = await pg.evaluate("()=>[NE.UI.panX, NE.UI.scale]"); await pg.evaluate("()=>NEX_HIST.undo()")
        chk('边界', '撤销不改当前视图（平移、缩放保持）', await pg.evaluate("()=>[NE.UI.panX, NE.UI.scale]") == view, view)
        # ---- 连续改动 300ms 内合成一步 ----
        await pg.evaluate("()=>NEX_HIST.reset()")
        await pg.evaluate("()=>{for(let i=0;i<5;i++){NE.Net.devices[0].x+=10; NE.UI.persist();}}"); await settle(pg)
        chk('边界', '300ms 内连续 5 次改动合成 1 步', await pg.evaluate("()=>NEX_HIST.depth().undo") == 1)
        # ---- 新改动清空重做栈 ----
        await pg.evaluate("()=>NEX_HIST.undo()")
        await pg.evaluate("()=>{NE.Net.devices[0].y+=30; NE.UI.render(); NE.UI.persist();}"); await settle(pg)
        chk('边界', '撤销后做新改动：重做栈清空', not await pg.evaluate("()=>NEX_HIST.canRedo()"))
        # ---- 命令行打开时撤销：标签保留 ----
        await pg.evaluate("(id)=>NE.UI.openConsole(NE.Net.getDevice(id))", sw); await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{NE.Net.devices[1].x+=40; NE.UI.render(); NE.UI.persist();}"); await settle(pg)
        await pg.evaluate("()=>NEX_HIST.undo()")
        chk('边界', '撤销时已打开的命令行标签保留', await pg.evaluate("(id)=>NE.UI.tabs.includes(id)", sw))
        # ---- 输入框里 Ctrl+Z 不拦截 ----
        await pg.evaluate("()=>{NE.Net.devices[0].x+=33; NE.UI.render(); NE.UI.persist();}"); await settle(pg)
        before = await pg.evaluate(POS)
        inp = pg.locator('#cmdIn, #termInput, .term input, input.cmd').first
        if await inp.count():
            await inp.click(); await pg.keyboard.type('dis'); await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(250)
            chk('边界', '光标在命令行输入框里时 Ctrl+Z 不撤销画布', await pg.evaluate(POS) == before)
        else:
            chk('边界', '光标在命令行输入框里时 Ctrl+Z 不撤销画布', False, '没找到命令输入框')
        await pg.mouse.click(5, 880)
        # ---- 撤销到头 / 空栈 ----
        res = await pg.evaluate("()=>{let n=0; while(NEX_HIST.undo()) n++; return [n, NEX_HIST.undo(), NEX_HIST.canUndo()]}")
        chk('异常', '撤销到底后再撤销：返回 false、不报错', res[1] is False and res[2] is False, res)
        chk('异常', '没有可重做时 redo 返回 false', await pg.evaluate("()=>{while(NEX_HIST.redo()); return NEX_HIST.redo()}") is False)
        # ---- 清空画布可撤销 ----
        await lab(pg); n0 = await pg.evaluate("()=>NE.Net.devices.length")
        await pg.evaluate("()=>{NE.Net.devices=[];NE.Net.cables=[];NE.UI.render();NE.UI.persist();}"); await settle(pg)
        await pg.evaluate("()=>NEX_HIST.undo()")
        chk('边界', '清空画布后撤销：拓扑回来', await pg.evaluate("()=>NE.Net.devices.length") == n0, n0)

        # ================= 框选 =================
        await lab(pg)
        st = await pg.locator('#stage').bounding_box()
        boxes = await pg.evaluate("()=>[...document.querySelectorAll('#cards .card')].map(c=>{const r=c.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]})")
        x0 = min(b_[0] for b_ in boxes) - 20; y0 = min(b_[1] for b_ in boxes) - 20; x1 = max(b_[2] for b_ in boxes) + 20; y1 = max(b_[3] for b_ in boxes) + 20
        await pg.keyboard.down('Shift'); await pg.mouse.move(x1, y1); await pg.mouse.down(); await pg.mouse.move(x0, y0, steps=6)
        await pg.screenshot(path=str(SHOT / 'boxselect.png'))
        await pg.mouse.up(); await pg.keyboard.up('Shift'); await pg.wait_for_timeout(200)
        s = await pg.evaluate("()=>({sel:NEX_HIST.selected().length, n:NE.Net.devices.length, cls:document.querySelectorAll('#cards .card.nex-msel').length, pan:NE.UI.panX})")
        chk('正常', '框选：Shift 拖矩形选中框内全部设备并高亮', s['sel'] == s['n'] and s['cls'] == s['n'], s)
        # 拖其中一台，其它一起移动
        p0 = await pg.evaluate("()=>NE.Net.devices.map(d=>[d.id,d.x,d.y])")
        bb = await pg.locator('#cards .card').first.bounding_box()
        await pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + 12); await pg.mouse.down(); await pg.mouse.move(bb['x'] + bb['width'] / 2 + 60, bb['y'] + 52, steps=8); await pg.mouse.up(); await settle(pg)
        p1 = await pg.evaluate("()=>NE.Net.devices.map(d=>[d.id,d.x,d.y])")
        deltas = {(round(b_[1] - a[1]), round(b_[2] - a[2])) for a, b_ in zip(p0, p1)}
        chk('正常', '框选后拖一台：选中的全部按同样位移移动', len(deltas) == 1 and list(deltas)[0] != (0, 0), list(deltas))
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        chk('正常', '整组移动一次撤销回原位', await pg.evaluate("()=>NE.Net.devices.map(d=>[d.id,d.x,d.y])") == p0)
        # Esc 取消；点空白取消
        await pg.keyboard.press('Escape'); chk('正常', 'Esc 取消选择', await pg.evaluate("()=>NEX_HIST.selected().length") == 0)
        await pg.keyboard.press('Control+a'); n_all = await pg.evaluate("()=>NEX_HIST.selected().length")
        await pg.mouse.click(st['x'] + 15, st['y'] + st['height'] - 120); await pg.wait_for_timeout(100)
        chk('正常', 'Ctrl+A 全选；点画布空白取消', n_all == await pg.evaluate("()=>NE.Net.devices.length") and await pg.evaluate("()=>NEX_HIST.selected().length") == 0, n_all)
        # 框选按钮模式（不按 Shift）
        await pg.locator('#nexEditBar [data-k=hist-box]').click()
        await pg.mouse.move(x1, y1); await pg.mouse.down(); await pg.mouse.move(x0, y0, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(150)
        bm = await pg.evaluate("()=>NEX_HIST.selected().length"); await pg.locator('#nexEditBar [data-k=hist-box]').click()
        chk('正常', '工具条「框选」模式：不按 Shift 直接拖也能框选', bm == await pg.evaluate("()=>NE.Net.devices.length"), bm)
        # 不按 Shift 拖空白 = 平移，不框选
        await pg.evaluate("()=>NEX_HIST.clearSelection()"); px = await pg.evaluate("()=>NE.UI.panX")
        await pg.mouse.move(st['x'] + 20, st['y'] + st['height'] - 140); await pg.mouse.down(); await pg.mouse.move(st['x'] + 120, st['y'] + st['height'] - 100, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(150)
        chk('边界', '不按 Shift 拖空白仍是平移画布，不框选', await pg.evaluate("()=>NEX_HIST.selected().length") == 0 and await pg.evaluate("()=>NE.UI.panX") != px)
        # 框里没设备
        got = await pg.evaluate("()=>NEX_HIST.selectRect(-99999,-99999,-99990,-99990)")
        chk('边界', '框里没设备：选中 0 台', got == [], got)
        # Delete 删除选中（先确认，取消不删）
        await pg.keyboard.press('Control+a'); n0 = await pg.evaluate("()=>NE.Net.devices.length")
        await pg.keyboard.press('Delete'); await pg.wait_for_timeout(150)
        if await pg.locator('#nexAsk [data-k=no]').count(): await pg.locator('#nexAsk [data-k=no]').click(); await pg.wait_for_timeout(150)
        n1 = await pg.evaluate("()=>NE.Net.devices.length")
        await pg.keyboard.press('Delete'); await ask_ok(pg); await settle(pg)
        n2 = await pg.evaluate("()=>NE.Net.devices.length")
        chk('正常', '选中多台按 Delete：一次确认全删，取消不删', n1 == n0 and n2 == 0, [n0, n1, n2])
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(300)
        chk('正常', '批量删除一次撤销全部回来', await pg.evaluate("()=>NE.Net.devices.length") == n0)
        # 双击选中的设备仍能打开命令行
        await pg.keyboard.press('Control+a'); await pg.evaluate("()=>{NE.UI.tabs=[];NE.UI.render()}")
        await pg.locator('#cards .card').first.dblclick(); await pg.wait_for_timeout(300)
        chk('边界', '选中状态下双击设备仍打开命令行', await pg.evaluate("()=>NE.UI.tabs.length") >= 1)
        await pg.keyboard.press('Escape')
        ex = await pg.evaluate("()=>{try{return [NEX_HIST.select(['不存在','也不存在']), NEX_HIST.removeSelected(true)]}catch(e){return String(e)}}")
        chk('异常', '选不存在的 id / 空选删除：不报错，返回空', ex == [[], 0], ex)
        # 换拓扑后历史重置
        await pg.evaluate("()=>{NE.Net.devices[0].x+=20; NE.UI.persist();}"); await settle(pg)
        t = await pg.evaluate("()=>NEX_TOPO.saveCurrent('历史E2E')"); await pg.wait_for_timeout(300)
        await pg.evaluate("()=>NEX_TOPO.create('历史E2E-新')"); await pg.wait_for_timeout(900)
        chk('边界', '新建 / 切换拓扑后历史从头开始，不会撤销到别的拓扑', not await pg.evaluate("()=>NEX_HIST.canUndo()"))
        await pg.evaluate("()=>NEX_TOPO.list().filter(t=>t.name.startsWith('历史E2E')).forEach(t=>NEX_TOPO.remove(t.id))")
        chk('正常', '页面无报错', not errs, errs[:3])
        await b.close()
    for k, v in R.items(): print(k, v)
    print('截图目录', SHOT)
    tot = sum(c[1] for c in cats.values()); ok = sum(c[0] for c in cats.values())
    print('分类：' + '，'.join(f'{k} {v[0]}/{v[1]}' for k, v in cats.items()))
    print(f'撤销重做框选验收：{ok}/{tot}')
    raise SystemExit(1 if bad else 0)
asyncio.run(main())
