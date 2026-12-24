"""拓扑编辑界面验收（真浏览器）：topo_edit.js 五项。
用法：python3 e2e_edit.py   （需 playwright + chromium-headless-shell）
1 设备库可收缩  2 画布编辑工具条 + 保存/新建/导入/另存/管理  3 收缩 UI（工具条、左栏分组、全部收起/展开，刷新保持）
4 右键查看/编辑设备（改名、备注、端口描述/开关）  5 点 × 删除前确认（取消不删、确认才删）；另验右键不再直接删、长按出菜单。"""
import asyncio, json, pathlib, sys, tempfile
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
SHOT = pathlib.Path(tempfile.mkdtemp())
R, bad = {}, []
def chk(k, ok, info=None):
    R[k] = ('✔ ' if ok else '✘ ') + (json.dumps(info, ensure_ascii=False) if info is not None else '')
    if not ok: bad.append(k)

async def lab(pg, view='icon'):
    await pg.evaluate("(v)=>{NE.UI.setView(v); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NE.UI.selDev=null; NE.UI.render();}", view)
    await pg.wait_for_timeout(300)
    return await pg.evaluate("()=>NE.Net.devices.filter(d=>d.type==='switch').map(d=>d.id)")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page(); pg.set_default_timeout(5000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept('拓扑E2E')))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1200)
        await pg.evaluate("()=>{try{NEX_TOPO.list().forEach(t=>NEX_TOPO.remove(t.id))}catch(e){}; Object.keys(localStorage).filter(k=>k.startsWith('nex-edit-')).forEach(k=>localStorage.removeItem(k));}")
        await pg.reload(); await pg.wait_for_timeout(1500)
        sw = await lab(pg)
        # ---------- 1 设备库可收缩 ----------
        chk('1·设备库标题可点', await pg.locator('.side h3.nex-colh').count() == 1)
        await pg.locator('.side h3.nex-colh').click(); await pg.wait_for_timeout(200)
        hid = await pg.evaluate("()=>getComputedStyle(document.getElementById('palette')).display==='none'")
        await pg.locator('.side h3.nex-colh').click(); await pg.wait_for_timeout(200)
        shown = await pg.evaluate("()=>getComputedStyle(document.getElementById('palette')).display!=='none'")
        chk('1·设备库收起再展开', hid and shown, [hid, shown])
        # ---------- 2 画布编辑工具条 ----------
        names = await pg.evaluate("()=>[...document.querySelectorAll('#nexEditBar button')].map(b=>b.textContent.trim())")
        need = ['连线', '文字', '分区框', '编辑设备', '删除', '适应', '保存', '新建', '导入', '另存', '管理']
        chk('2·工具条按钮齐全', all(any(n.startswith(x) for n in names) for x in need), names)
        await pg.locator('#nexEditBar [data-k="link"]').click(); lm = await pg.evaluate("()=>NE.UI.linkMode")
        await pg.locator('#nexEditBar [data-k="link"]').click(); lm2 = await pg.evaluate("()=>NE.UI.linkMode")
        chk('2·连线模式开关', lm is True and lm2 is False, [lm, lm2])
        z0 = await pg.evaluate("()=>NE.Net.zones?NE.Net.zones.length:0"); await pg.locator('#nexEditBar [data-k="zone"]').click(); await pg.wait_for_timeout(200)
        z1 = await pg.evaluate("()=>NE.Net.zones?NE.Net.zones.length:0"); chk('2·加分区框', z1 == z0 + 1, [z0, z1])
        n0 = await pg.evaluate("()=>(NE.Net.labels||[]).length"); await pg.locator('#nexEditBar [data-k="note"]').click(); await pg.wait_for_timeout(200)
        n1 = await pg.evaluate("()=>(NE.Net.labels||[]).length"); chk('2·加文字', n1 == n0 + 1, [n0, n1])
        await pg.keyboard.type('核心机房'); await pg.mouse.click(700, 160); await pg.wait_for_timeout(200)
        v0 = await pg.evaluate("()=>NE.UI.view"); await pg.locator('#nexEditBar [data-k="view"]').click(); v1 = await pg.evaluate("()=>NE.UI.view")
        await pg.locator('#nexEditBar [data-k="view"]').click(); chk('2·图标/面板切换', v0 != v1, [v0, v1])
        # 保存：当前画布不在图库 → 起名存进图库；再保存 → 覆盖当前
        await pg.locator('#nexEditBar [data-k="save"]').click(); await pg.wait_for_timeout(400)
        s1 = await pg.evaluate("()=>({n:NEX_TOPO.list().length, cur:NE.UI.current||null, name:(NEX_TOPO.list()[0]||{}).name})")
        await pg.evaluate("()=>{NE.Net.devices[0].x+=40; NE.UI.render();}")
        await pg.locator('#nexEditBar [data-k="save"]').click(); await pg.wait_for_timeout(400)
        s2 = await pg.evaluate("()=>({n:NEX_TOPO.list().length, cur:NE.UI.current||null})")
        chk('2·保存（首次起名，再次覆盖）', s1['n'] == 1 and s1['cur'] and s2['n'] == 1 and s2['cur'] == s1['cur'], [s1, s2])
        await pg.locator('#nexEditBar [data-k="saveas"]').click(); await pg.wait_for_timeout(400)
        s3 = await pg.evaluate("()=>NEX_TOPO.list().length"); chk('2·另存', s3 == 2, s3)
        await pg.locator('#nexEditBar [data-k="manage"]').click(); await pg.wait_for_timeout(300)
        mg = await pg.evaluate("()=>document.getElementById('mask').classList.contains('on') && !!document.getElementById('tpsCreate')")
        chk('2·管理弹窗', mg, mg); await pg.evaluate("()=>NE.UI.closeModal()")
        async with pg.expect_file_chooser() as fc:
            await pg.locator('#nexEditBar [data-k="import"]').click()
        chk('2·导入弹出选文件', (await fc.value) is not None)
        await pg.locator('#nexEditBar [data-k="new"]').click(); await pg.wait_for_timeout(400)
        ask = await pg.locator('#nexAsk [data-k="ok"]').count()
        if ask: await pg.locator('#nexAsk [data-k="ok"]').click(); await pg.wait_for_timeout(400)
        nw = await pg.evaluate("()=>({dev:NE.Net.devices.length, n:NEX_TOPO.list().length})"); chk('2·新建空白', nw['dev'] == 0 and nw['n'] == 3, nw)
        # ---------- 3 收缩 UI ----------
        sw = await lab(pg)
        await pg.locator('#nexEditBar [data-k="toggle"]').click(); await pg.wait_for_timeout(150)
        col = await pg.evaluate("()=>document.getElementById('nexEditBar').classList.contains('collapsed') && getComputedStyle(document.querySelector('#nexEditBar .eb-body')).display==='none'")
        chk('3·工具条收起', col, col)
        grp = await pg.evaluate("()=>[...document.querySelectorAll('.side .nex-colh')].map(h=>h.getAttribute('data-name'))")
        chk('3·左栏分组可收起', len(grp) >= 5 and '设备库' in grp, grp)
        await pg.locator('#nexColAll').click(); await pg.wait_for_timeout(150)
        allc = await pg.evaluate("()=>NEX_EDIT.state()")
        chk('3·全部收起', all(allc['groups'].values()), allc['groups'])
        await pg.reload(); await pg.wait_for_timeout(2600)
        st = await pg.evaluate("()=>NEX_EDIT.state()")
        chk('3·刷新后保持收起', st['bar'] is False and all(st['groups'].values()), st)
        await pg.locator('#nexExpAll').click(); await pg.locator('#nexEditBar [data-k="toggle"]').click(); await pg.wait_for_timeout(150)
        st = await pg.evaluate("()=>NEX_EDIT.state()"); chk('3·全部展开', st['bar'] is True and not any(st['groups'].values()), st)
        # ---------- 4 右键查看 / 编辑 ----------
        sw = await lab(pg)
        d = sw[0]; hd = pg.locator(f'#cards .card[data-id="{d}"] .head')
        n0 = await pg.evaluate("()=>NE.Net.devices.length")
        await hd.click(button='right'); await pg.wait_for_timeout(250)
        items = await pg.evaluate("()=>[...document.querySelectorAll('#nexCtx button')].map(b=>b.textContent)")
        chk('4·右键出菜单且不删除', len(items) >= 3 and (await pg.evaluate("()=>NE.Net.devices.length")) == n0, items)
        await pg.locator('#nexCtx [data-k="view"]').click(); await pg.wait_for_timeout(250)
        chk('4·编辑弹窗', await pg.locator('#ndName').count() == 1)
        await pg.fill('#ndName', 'CORE-SW1'); await pg.fill('#ndNote', '核心交换机')
        pn = await pg.evaluate("()=>document.querySelector('.nex-dev tbody tr .pn').textContent")
        await pg.locator('.nex-dev tbody tr').first.locator('.pd').fill('to-PC1'); await pg.locator('.nex-dev tbody tr').first.locator('.ps').uncheck()
        await pg.locator('#ndSave').click(); await pg.wait_for_timeout(300)
        ed = await pg.evaluate("(id)=>{const d=NE.Net.getDevice(id); const p=d.ports.filter(p=>!p.virtual)[0]; return {h:d.hostname,note:d.note,desc:p.desc,shut:p.shutdown,card:document.querySelector(`#cards .card[data-id='${id}'] .nm`).textContent}}", d)
        chk('4·保存改名/备注/端口', ed['h'] == 'CORE-SW1' and ed['note'] == '核心交换机' and ed['desc'] == 'to-PC1' and ed['shut'] is True and ed['card'] == 'CORE-SW1', ed)
        # 改名后命令行提示符跟着变
        await pg.evaluate("(id)=>NE.UI.openConsole(NE.Net.getDevice(id))", d); await pg.wait_for_timeout(200)
        pr = await pg.evaluate("()=>document.getElementById('screen').innerText+'|'+(document.querySelector('.prompt, #prompt')||{}).textContent")
        chk('4·改名后提示符', 'CORE-SW1' in pr, pr[-60:])
        await pg.evaluate("()=>NE.UI.setTermOpen(false)")
        # 空名字 / 带空格拒绝
        await hd.click(button='right'); await pg.locator('#nexCtx [data-k="view"]').click(); await pg.fill('#ndName', 'A B'); await pg.locator('#ndSave').click(); await pg.wait_for_timeout(200)
        still = await pg.locator('#ndName').count(); hn = await pg.evaluate("(id)=>NE.Net.getDevice(id).hostname", d)
        chk('4·非法设备名拒绝', still == 1 and hn == 'CORE-SW1', [still, hn]); await pg.locator('#ndCancel').click()
        # 菜单「打开命令行」「展开真机面板」
        await hd.click(button='right'); await pg.locator('#nexCtx [data-k="cli"]').click(); await pg.wait_for_timeout(250)
        chk('4·菜单打开命令行', await pg.evaluate("(id)=>document.getElementById('term').classList.contains('open')&&NE.UI.activeTab===id", d))
        await pg.evaluate("()=>NE.UI.setTermOpen(false)")
        await hd.click(button='right'); await pg.locator('#nexCtx [data-k="panel"]').click(); await pg.wait_for_timeout(250)
        chk('4·菜单展开面板', await pg.evaluate("(id)=>!!NE.UI.open[id]", d))
        await pg.evaluate("()=>{NE.UI.open={}; NE.UI.render();}")
        # Esc / 点空白关闭菜单
        await hd.click(button='right'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        chk('4·Esc 关菜单', await pg.locator('#nexCtx').count() == 0)
        # 触摸长按出菜单
        await pg.evaluate("""(id)=>{const h=document.querySelector(`#cards .card[data-id="${id}"] .head`); const r=h.getBoundingClientRect();
          h.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:9,pointerType:'touch',isPrimary:true,clientX:r.left+20,clientY:r.top+12,button:0}));}""", d)
        await pg.wait_for_timeout(700)
        lp = await pg.locator('#nexCtx').count(); n1 = await pg.evaluate("()=>NE.Net.devices.length")
        chk('4·长按出菜单不删除', lp == 1 and n1 == n0, [lp, n1]); await pg.keyboard.press('Escape')
        # 工具条「编辑设备」用选中设备
        await pg.evaluate("(id)=>{NE.UI.selDev=id; NE.UI.render();}", sw[1] if len(sw) > 1 else d)
        await pg.locator('#nexEditBar [data-k="edit"]').click(); await pg.wait_for_timeout(200)
        chk('4·工具条编辑选中设备', await pg.locator('#ndName').count() == 1); await pg.evaluate("()=>NE.UI.closeModal()")
        # ---------- 5 × 删除前确认 ----------
        sw = await lab(pg); d = sw[0]
        n0 = await pg.evaluate("()=>NE.Net.devices.length")
        await pg.locator(f'#cards .card[data-id="{d}"] .x').click(); await pg.wait_for_timeout(200)
        a1 = await pg.locator('#nexAsk').count()
        await pg.locator('#nexAsk [data-k="no"]').click(); await pg.wait_for_timeout(200)
        n1 = await pg.evaluate("()=>NE.Net.devices.length")
        chk('5·点×先确认，取消不删', a1 == 1 and n1 == n0, [a1, n0, n1])
        msg = None
        await pg.locator(f'#cards .card[data-id="{d}"] .x').click(); await pg.wait_for_timeout(200)
        msg = await pg.evaluate("()=>document.querySelector('#nexAsk p').textContent")
        await pg.locator('#nexAsk [data-k="ok"]').click(); await pg.wait_for_timeout(300)
        n2 = await pg.evaluate("(id)=>({n:NE.Net.devices.length, gone:!NE.Net.getDevice(id), cables:NE.Net.cables.filter(c=>c.aDeviceId===id||c.bDeviceId===id).length})", d)
        chk('5·确认后删除并删连线', n2['n'] == n0 - 1 and n2['gone'] and n2['cables'] == 0, [msg, n2])
        # 菜单「删除设备…」与工具条「删除」也先确认
        sw = await lab(pg); d = sw[0]
        await pg.locator(f'#cards .card[data-id="{d}"] .head').click(button='right'); await pg.locator('#nexCtx [data-k="del"]').click(); await pg.wait_for_timeout(200)
        chk('5·菜单删除先确认', await pg.locator('#nexAsk').count() == 1); await pg.locator('#nexAsk [data-k="no"]').click()
        await pg.evaluate("(id)=>{NE.UI.selDev=id; NE.UI.render();}", d)
        await pg.locator('#nexEditBar [data-k="del"]').click(); await pg.wait_for_timeout(200)
        chk('5·工具条删除先确认', await pg.locator('#nexAsk').count() == 1); await pg.locator('#nexAsk [data-k="no"]').click()
        # ---------- 6 说明合并成顶栏「?」 ----------
        hb = await pg.evaluate("()=>{const b=document.getElementById('nexHelpBtn'); const tb=document.querySelector('.topbar'); const vis=[...tb.children].filter(e=>getComputedStyle(e).display!=='none'); return {has:!!b, last:vis[vis.length-1]===b, oldHelp:getComputedStyle(document.getElementById('btnHelp')).display}}")
        chk('6·顶栏最后是?按钮，左栏帮助已合并', hb['has'] and hb['last'] and hb['oldHelp'] == 'none', hb)
        await pg.locator('#nexHelpBtn').click(); await pg.wait_for_timeout(250)
        hp = await pg.evaluate("()=>{const p=document.getElementById('nexHelp'); if(!p) return null; const r=p.getBoundingClientRect(), b=document.getElementById('nexHelpBtn').getBoundingClientRect(); return {txt:p.innerText.length, quick:p.innerText.includes('操作速览'), cli:p.innerText.includes('视图'), below:r.top>=b.bottom-1, modal:document.getElementById('mask').classList.contains('on'), oldDel:p.innerHTML.includes('或右键设备；')}}")
        chk('6·点?原位展开说明', hp and hp['quick'] and hp['cli'] and hp['below'] and not hp['modal'] and not hp['oldDel'] and hp['txt'] > 400, hp)
        await pg.screenshot(path=str(SHOT / 'help.png'))
        await pg.locator('#nexHelpBtn').click(); await pg.wait_for_timeout(200)
        chk('6·再点收起', await pg.locator('#nexHelp').count() == 0)
        await pg.locator('#nexHelpBtn').click(); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        chk('6·Esc 收起', await pg.locator('#nexHelp').count() == 0)
        # ---------- 7 配置文件合入工具条 ----------
        cfg = await pg.evaluate("()=>({btns:[...document.querySelectorAll('#nexEbCfg button')].map(b=>b.id+':'+b.textContent), sideGrp:[...document.querySelectorAll('.side .fn-grp .fn-h')].map(h=>h.textContent).filter(t=>t.startsWith('配置文件')).length})")
        chk('7·导入/导出配置在工具条，左栏配置文件组已去掉', cfg['btns'] == ['btnImport:导入配置', 'btnSave:导出配置', 'btnClear:清空'] and cfg['sideGrp'] == 0, cfg)
        async with pg.expect_download() as dl:
            await pg.locator('#nexEditBar #btnSave').click()
        fn = (await dl.value).suggested_filename
        chk('7·工具条导出配置真下载', fn.endswith('.txt') or fn.endswith('.cfg'), fn)
        tmpf = SHOT / 'exp.txt'; await (await dl.value).save_as(str(tmpf))
        n0 = await pg.evaluate("()=>NE.Net.devices.length")
        await pg.locator('#nexEditBar #btnClear').click(); await pg.wait_for_timeout(200)
        if await pg.locator('#nexAsk [data-k=ok]').count(): await pg.locator('#nexAsk [data-k=ok]').click(); await pg.wait_for_timeout(300)
        n1 = await pg.evaluate("()=>NE.Net.devices.length")
        async with pg.expect_file_chooser() as fc:
            await pg.locator('#nexEditBar #btnImport').click()
        await (await fc.value).set_files(str(tmpf)); await pg.wait_for_timeout(1200)
        if await pg.locator('#nexAsk [data-k=ok]').count(): await pg.locator('#nexAsk [data-k=ok]').click(); await pg.wait_for_timeout(800)
        await pg.evaluate("()=>NE.UI.closeModal&&NE.UI.closeModal()")
        n2 = await pg.evaluate("()=>NE.Net.devices.length")
        chk('7·工具条 清空→导入配置 还原', n1 == 0 and n2 == n0, [n0, n1, n2])
        sw = await lab(pg); d = sw[0]
        # 截图看布局
        await pg.screenshot(path=str(SHOT / 'edit.png'))
        await pg.locator(f'#cards .card[data-id="{d}"] .head').click(button='right'); await pg.locator('#nexCtx [data-k="view"]').click(); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(SHOT / 'edit_dialog.png')); await pg.evaluate("()=>NE.UI.closeModal()")
        # 手机宽度：工具条不挡、能收起
        await pg.set_viewport_size({'width': 390, 'height': 800}); await pg.wait_for_timeout(300)
        bb = await pg.locator('#nexEditBar').bounding_box()
        chk('手机宽度工具条在画布内', bb and bb['x'] >= 0 and bb['x'] + bb['width'] <= 392, bb)
        await pg.screenshot(path=str(SHOT / 'edit_mobile.png'))
        # 手机首次打开（没设过偏好）工具条默认收起
        mp = await (await b.new_context(viewport={'width': 390, 'height': 800})).new_page(); await mp.goto(F.as_uri()); await mp.wait_for_timeout(1500)
        chk('手机首次打开工具条默认收起', await mp.evaluate("()=>document.getElementById('nexEditBar').classList.contains('collapsed')"))
        chk('无页面报错', not errs, errs[:3])
        await b.close()
    for k, v in R.items(): print(k, v)
    print('截图目录', SHOT)
    print(f'拓扑编辑验收：{len(R) - len(bad)}/{len(R)}' + ('' if not bad else '  失败：' + '、'.join(bad)))
    sys.exit(1 if bad else 0)
asyncio.run(main())
