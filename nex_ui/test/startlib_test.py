"""第 3+4 项（定版：启动 eNSP 式保存拓扑 + 样例点开或新建；隐藏库；新建显示库）验收，集成构建。
用法：python3 nex_startlib/test/startlib_test.py <网络设备模拟器.html>"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
HID = "()=>{const g=document.getElementById('nexLib');return !!g && getComputedStyle(g).display==='none'}"
DEVH = "()=>{const p=document.getElementById('palette'),h=document.querySelector('.side h3');return p.offsetParent===null&&p.getAttribute('data-nex-hidden')==='1'&&(!h||h.offsetParent===null)}"
DEVV = "()=>{const p=document.getElementById('palette'),h=document.querySelector('.side h3');return p.offsetParent!==null&&!p.hasAttribute('data-nex-hidden')&&(!h||h.offsetParent!==null)}"
VIS = "()=>{const g=document.getElementById('nexLib');const h=g&&g.querySelector('.nex-colh');return !!g && getComputedStyle(g).display!=='none' && !(h&&h.classList.contains('collapsed'))}"
async def confirm(pg):
    await pg.wait_for_timeout(300)
    btn = pg.locator('#modal button:has-text("新建")').first
    if await btn.count() and await btn.is_visible(): await btn.click(); await pg.wait_for_timeout(300)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1800)
        # ---------- 纯判定 ----------
        ck('纯判定：开始页 enabled 且无当前拓扑才弹；隐藏库：样例 + 无当前拓扑', await pg.evaluate("()=>NEX_START.shouldShow({enabled:true,current:null})&&!NEX_START.shouldShow({enabled:true,current:'t'})&&!NEX_START.shouldShow({enabled:false,current:null})&&NEX_LIBHIDE.shouldHide({currentLab:'x',current:null})&&!NEX_LIBHIDE.shouldHide({currentLab:'x',current:'t'})"))
        ck('纯整理：最近拓扑按时间新→旧取前 n；样例按分组归类保持顺序', await pg.evaluate("()=>NEX_START.recent([{id:1,time:'2026-12-01'},{id:2,time:'2026-12-28'},{id:3,time:'2026-12-10'}],2).map(x=>x.id).join()==='2,3' && NEX_START.groupLabs([{id:'a',group:'lan'},{id:'b',group:'route'},{id:'c',group:'lan'}]).map(g=>g.group+':'+g.labs.map(l=>l.id).join('')).join()==='lan:ac,route:b'"))
        # ---------- 启动 ----------
        ck('首次启动 → 画布区出现开始页（eNSP 式三栏：快速开始 / 已保存的拓扑 / 样例）', await pg.locator('#nexStart').is_visible() and await pg.locator('#nexStart h4').count() == 3)
        ck('开始页盖住样例自带的实验说明弹窗（不两层叠）', not await pg.evaluate("()=>document.getElementById('mask').classList.contains('on')"))
        ck('启动时左栏「拓扑图库」隐藏', await pg.evaluate(HID))
        ck('启动时左栏「设备库」（标题 + 设备按钮）也隐藏（14:28 PR6 验收）', await pg.evaluate(DEVH))
        n_lab = await pg.evaluate("()=>NE.LABS.length"); ck('样例列表 = 全部内置实验，并按分组', await pg.locator('#nexStart [data-lab]').count() == n_lab and await pg.locator('#nexStart .ns-g').count() >= 2, n_lab)
        ck('已保存的拓扑为空时给出提示', await pg.locator('#nexStart .ns-empty').count() == 1)
        # ---------- 点样例 ----------
        lab = await pg.evaluate("()=>NE.LABS[2].id"); await pg.locator(f'#nexStart [data-lab="{lab}"]').click(); await pg.wait_for_timeout(500)
        ck('点样例 → 开始页关、载入该实验（设备上画布）', not await pg.locator('#nexStart').count() and await pg.evaluate("()=>NE.Net.devices.length>0") and await pg.evaluate("(id)=>{const c=NE.UI.currentLab;return c===id||(c&&(c.id===id))}", lab))
        ck('点样例后图库、设备库都保持隐藏', await pg.evaluate(HID) and await pg.evaluate(DEVH))
        await pg.evaluate("()=>NE.UI.closeModal()")
        # ---------- 再开开始页 → 新建 ----------
        ck('左栏「实验与拓扑」有「开始页」入口', await pg.locator('#nexStartBtn').is_visible())
        await pg.locator('#nexStartBtn').click(); await pg.locator('#nexStart [data-a="new"]').click(); await confirm(pg)
        ck('开始页点「新建拓扑」→ 空画布 + 图库里一份新拓扑（当前）', await pg.evaluate("()=>NE.Net.devices.length===0 && !!NE.UI.current"))
        ck('新建后图库显示并展开', await pg.evaluate(VIS))
        ck('新建后设备库也显示（能往空画布上加设备）', await pg.evaluate(DEVV) and await pg.evaluate("()=>document.querySelectorAll('#palette button').length>0"))
        # ---------- 工具条新建 ----------
        await pg.evaluate("()=>{NEX_LIBHIDE.hide()}"); await pg.evaluate("()=>document.querySelector('#nexEditBar [data-k=\"new\"]').click()"); await confirm(pg)
        ck('图库、设备库隐藏时触发工具条「新建」（第 6 项装上后它在工具条上隐藏，仍可被调用）→ 两组都显示', await pg.evaluate(VIS) and await pg.evaluate(DEVV))
        await pg.locator('#libNew').click(); await confirm(pg)
        ck('点图库自己的「新建」→ 图库保持展开并闪一下提示', await pg.evaluate(VIS) and await pg.evaluate("()=>document.getElementById('nexLib').classList.contains('nex-flash')"))
        await pg.evaluate("()=>NEX_EDIT.collapseGroup('拓扑图库', true)"); await pg.locator('#nexEditBar [data-k="hist-box"]').click(); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        ck('点其他按钮（框选）不会展开图库', not await pg.evaluate(VIS))
        # ---------- 保存的拓扑 ----------
        await pg.evaluate("()=>{NE.Net.addDevice('S5700',100,100);NE.UI.render();NEX_TOPO.saveCurrent('开始页测试拓扑')}"); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_timeout(1800)
        ck('再次启动、上次开着自己的拓扑 → 不弹开始页、不隐藏图库（不打断）', not await pg.locator('#nexStart').count() and not await pg.evaluate(HID))
        await pg.locator('#nexStartBtn').click()
        ck('开始页「已保存的拓扑」列出图库里的拓扑', await pg.locator('#nexStart [data-topo]').count() >= 1 and '开始页测试拓扑' in await pg.locator('#nexStart').inner_text())
        await pg.evaluate("()=>{NE.UI.clearAll()}")
        await pg.locator('#nexStart [data-topo]').filter(has_text='开始页测试拓扑').first.click(); await pg.wait_for_timeout(500)
        ck('点已保存的拓扑 → 打开它（设备回来），图库显示', await pg.evaluate("()=>NE.Net.devices.length===1") and await pg.evaluate(VIS))
        # ---------- 关闭开关 ----------
        await pg.locator('#nexStartBtn').click(); await pg.locator('#nexStartOn').uncheck(); await pg.locator('#nexStart [data-a="close"]').click()
        await pg.evaluate("()=>{localStorage.clear(); NEX_START.setEnabled(false)}"); await pg.reload(); await pg.wait_for_timeout(1800)
        ck('取消「启动时显示开始页」→ 下次启动不弹（图库照常按样例规则隐藏）', not await pg.locator('#nexStart').count() and await pg.evaluate(HID))
        await pg.evaluate("()=>NEX_START.setEnabled(true)")
        ck('页面无报错', not errs, errs[:3])
        await pg.evaluate("()=>NE.UI.closeModal()"); await pg.locator('#nexStartBtn').click(); await pg.wait_for_timeout(200); await pg.screenshot(path=str(pathlib.Path(__file__).parent / 'start_page.png'))
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'第 3+4 项 开始页 / 隐藏库 / 新建显示库：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
