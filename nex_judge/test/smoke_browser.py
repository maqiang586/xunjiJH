"""第 7 批浏览器冒烟：集成后的页面里，NEX_UPG 判下次启动与重启版本，NEX_ROLLBACK 用真实终端改配置后做差异与一致性校验。
用法：python3 nex_upgrade/test/smoke_browser.py <构建好的 网络设备模拟器.html>；退出码 0 = 全过。"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
async def term(pg, cmd):
    await pg.locator('#cmd').click(); await pg.locator('#cmd').fill(cmd); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(120)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1500)
        ck('模块已加载（NEX_UPG、NEX_ROLLBACK），NEX_VER 仍在', await pg.evaluate("()=>!!(window.NEX_UPG&&window.NEX_ROLLBACK&&window.NEX_VER)"))
        r = await pg.evaluate("""()=>{const d={model:'S5700-28C-HI',flash:{total:2e8,files:{'S5700-V200R010C00SPC600.cc':4e7,'S5700-V200R011C10SPC100.cc':4.2e7}},boot:{current:'S5700-V200R010C00SPC600.cc'}};
            const s=NEX_UPG.setNextBoot('huawei',d,'S5700-V200R011C10SPC100.cc'); d.boot=s.newBoot; return [s.ok,NEX_UPG.afterReboot(d).version];}""")
        ck('页面里设下次启动 R011 → 重启后版本 V200R011C10SPC100', r == [True, 'V200R011C10SPC100'], r)
        await pg.evaluate("()=>{NE.UI.closeModal&&NE.UI.closeModal(); NE.UI.clearAll(); window.sw=NE.Net.addDevice('S5700',300,200); NE.UI.render(); window.ST=NEX_ROLLBACK.archive({seq:0,items:[]},NEX_ROLLBACK.checkArchive('huawei',{}).cfg,(NE.execute(sw,'display current-configuration').lines||[]).join('\\n'),NEX_CLOCK.sec()); NE.UI.openConsole(sw);}")
        await pg.wait_for_timeout(300)
        for c in ['system-view', 'sysname CORE', 'vlan batch 30', 'return']: await term(pg, c)
        r = await pg.evaluate("()=>{const cur=(NE.execute(sw,'display current-configuration').lines||[]).join('\\n'); const d=NEX_ROLLBACK.diff(cur,ST.state.items[0].text); return [d.same, d.remove.some(l=>/sysname CORE/.test(l))];}")
        ck('真实终端改 sysname / 加 VLAN 后 diff 识别改动', r == [False, True], r)
        for c in ['system-view', 'sysname Huawei', 'undo vlan batch 30', 'return']: await term(pg, c)
        r = await pg.evaluate("()=>NEX_ROLLBACK.verify((NE.execute(sw,'display current-configuration').lines||[]).join('\\n'),ST.state.items[0].text).ok")
        ck('终端撤回后 verify 与归档一致', r is True, r)
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'浏览器冒烟：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
