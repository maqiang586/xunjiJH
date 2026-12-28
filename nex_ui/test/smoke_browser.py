"""第 1 项（含 12:51 追加）设置：界面颜色 + 命令行字体 浏览器验收（集成构建）。
用法：python3 nex_color/test/smoke_browser.py <构建好的 网络设备模拟器.html>"""
import asyncio, pathlib, sys, os
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
VAR = "(v)=>getComputedStyle(document.documentElement).getPropertyValue(v).trim()"
SCR = "()=>{const s=getComputedStyle(document.querySelector('.term .screen')),i=getComputedStyle(document.querySelector('.term .inrow input'));return {c:s.color,b:s.backgroundColor,z:s.fontSize,f:s.fontFamily,ic:i.color,iz:i.fontSize}}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page(); errs = []
        if os.environ.get('NEX_COMBINED'): await pg.add_init_script("try{localStorage.setItem('nex-start-v1',JSON.stringify({off:true}))}catch(e){}")  # 8 项合装时关掉开始页再测本项
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1500); await pg.evaluate("()=>NE.UI.closeModal()")
        orig = await pg.evaluate("()=>['--cy','--tx'].map(v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim())")
        sb = await pg.locator('#nexSetBtn').bounding_box(); hb = await pg.locator('#nexHelpBtn').bounding_box()
        ck('顶栏「?」左边出现「⚙ 设置」，同一行紧挨', sb and hb and 0 <= hb['x'] - (sb['x'] + sb['width']) <= 16 and abs(sb['y'] - hb['y']) < 2, [sb, hb])
        has_diag = await pg.locator('#nexDiagBtn').count()
        if has_diag:
            db = await pg.locator('#nexDiagBtn').bounding_box()
            ck('与「诊断 ▾」并排：顺序 诊断 · 设置 · ?', db['x'] + db['width'] <= sb['x'] and sb['x'] - (db['x'] + db['width']) <= 16, [db, sb])
        ck('原 HUD 的颜色按钮不再单独出现（合并进设置）', await pg.locator('#nexColorBtn').count() == 0)
        await pg.click('#nexSetBtn'); pb = await pg.locator('#nexColorPanel').bounding_box()
        ck('点开在按钮下方，两页：界面颜色 / 命令行；界面颜色页 11 个取色 + 3 个预设', pb['y'] >= sb['y'] + sb['height'] and await pg.locator('#nexColorPanel [data-tab]').count() == 2 and await pg.locator('#nexColorPanel input[data-v]').count() == 11 and await pg.locator('#nexColorPanel [data-pre]').count() == 3)
        await pg.locator('#nexColorPanel input[data-v="--cy"]').evaluate("(e)=>{e.value='#ff8800';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        ck('界面颜色：改强调色即时生效', await pg.evaluate(VAR, '--cy') == '#ff8800')
        await pg.locator('#nexColorPanel input[data-v="--tx"]').evaluate("(e)=>{e.value='#222222';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        ck('界面颜色：主文字调到看不清 → 对比度警告', '对比度' in (await pg.locator('#nexColorWarn').inner_text()))
        await pg.click('#nexColorPanel [data-a=reset]')
        ck('界面颜色：恢复本主题默认 → 回到页面原值', [await pg.evaluate(VAR, '--cy'), await pg.evaluate(VAR, '--tx')] == orig, orig)
        await pg.click('#nexColorPanel [data-pre="高对比"]'); ck('界面颜色：预设「高对比」生效', await pg.evaluate(VAR, '--bg') == '#000000')
        # ---------- 命令行 ----------
        await pg.evaluate("()=>NE.UI.openConsole(NE.Net.devices[0])"); s0 = await pg.evaluate(SCR)
        await pg.click('#nexColorPanel [data-tab="cli"]')
        ck('命令行页：文字色 / 背景色 / 字号 / 字体四项 + 预览', await pg.locator('#nexColorPanel [data-c]').count() == 4 and await pg.locator('#nexCliDemo').count() == 1)
        await pg.locator('#nexColorPanel input[data-c="fg"]').evaluate("(e)=>{e.value='#ffcc00';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        await pg.locator('#nexColorPanel input[data-c="bg"]').evaluate("(e)=>{e.value='#101030';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        await pg.locator('#nexColorPanel input[data-c="size"]').evaluate("(e)=>{e.value='18';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        await pg.locator('#nexColorPanel select[data-c="font"]').select_option('"Courier New"')
        s1 = await pg.evaluate(SCR)
        ck('命令行：文字色、背景色即时生效（面板与输入框）', s1['c'] == 'rgb(255, 204, 0)' and s1['b'] == 'rgb(16, 16, 48)' and s1['ic'] == 'rgb(255, 204, 0)', s1)
        ck('命令行：字号 18 px、字体 Courier New 生效（面板与输入框）', s1['z'] == '18px' and s1['iz'] == '18px' and 'Courier New' in s1['f'], s1)
        ck('命令行：预览同步', await pg.evaluate("()=>{const x=document.getElementById('nexCliDemo').style;return x.fontSize==='18px'&&/Courier New/.test(x.fontFamily)}"))
        ck('命令行：只改命令行，画布与左栏字号不变', await pg.evaluate("()=>getComputedStyle(document.querySelector('.side')).fontSize") != '18px')
        await pg.locator('#nexColorPanel input[data-c="fg"]').evaluate("(e)=>{e.value='#151530';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        ck('命令行：文字色和背景太接近 → 对比度警告', '对比度' in await pg.locator('#nexColorWarn').inner_text())
        await pg.locator('#nexColorPanel input[data-c="fg"]').evaluate("(e)=>{e.value='#ffcc00';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        ck('命令行：非法值不保存（字号 30 被拒）', await pg.evaluate("()=>NEX_COLOR.cliSet({size:30}).errors[0].code") == 'E_SIZE' and (await pg.evaluate(SCR))['z'] == '18px')
        await pg.click('#themeBtn'); await pg.wait_for_timeout(200)
        ck('切浅色主题：命令行设置照样生效（两套共用）；界面颜色用浅色那套', (await pg.evaluate(SCR))['b'] == 'rgb(16, 16, 48)' and await pg.evaluate(VAR, '--bg') == '#ffffff')
        # 无头 Chromium 打开 file:// 页面时，刷新偶发整批丢掉最近的 localStorage 写入——基线 main（82c68a8，不装任何模块）同样复现 1/6，
        # 连主体自己的主题键也丢；所以刷新前写一个探针键，刷新后探针也没了 = 环境丢存储，重放设置再试（最多 3 次），不算本模块失败。
        cfg = await pg.evaluate("()=>[localStorage.getItem('nex-cli-v1'),localStorage.getItem('nex-colors-v1'),localStorage.getItem('ne-hwsim-theme')]")
        env_lost = 0
        for _ in range(3):
            await pg.evaluate("()=>localStorage.setItem('zz-probe',String(Date.now()))"); await pg.wait_for_timeout(1200)
            await pg.reload(); await pg.wait_for_timeout(1500); await pg.evaluate("()=>{NE.UI.closeModal();NE.UI.openConsole(NE.Net.devices[0])}")
            if await pg.evaluate("()=>localStorage.getItem('zz-probe')") is not None: break
            env_lost += 1
            await pg.evaluate("(c)=>{['nex-cli-v1','nex-colors-v1','ne-hwsim-theme'].forEach((k,i)=>{if(c[i]!=null)localStorage.setItem(k,c[i])})}", cfg)
        if env_lost: print(f'（环境：刷新丢存储 {env_lost} 次，已重放重试）')
        s2 = await pg.evaluate(SCR)
        ck('刷新后记住：命令行 18 px / Courier New / 黄字深蓝底，界面高对比', s2['z'] == '18px' and 'Courier New' in s2['f'] and s2['c'] == 'rgb(255, 204, 0)' and await pg.evaluate(VAR, '--tx') in ('#000000', '#ffffff'), s2)
        await pg.evaluate("()=>NE.UI.closeModal()"); await pg.click('#nexSetBtn'); await pg.click('#nexColorPanel [data-tab="cli"]'); await pg.click('#nexColorPanel [data-a="clireset"]')
        s3 = await pg.evaluate(SCR); ck('恢复命令行默认 → 字号回原值、字体不再是 Courier New、存档清掉', s3['z'] == s0['z'] and 'Courier New' not in s3['f'] and await pg.evaluate("()=>localStorage.getItem('nex-cli-v1')") is None, [s0, s3])
        await pg.mouse.click(700, 300); ck('点空白处关面板', await pg.locator('#nexColorPanel').count() == 0)
        await pg.evaluate("()=>{NEX_COLOR.reset();NEX_COLOR.cliReset()}")
        ck('其他功能不受影响：仍能加设备、敲命令', await pg.evaluate("()=>{NE.UI.clearAll();const d=NE.Net.addDevice('S5700',100,100);NE.UI.render();return /Huawei|S5700/.test((NE.execute(d,'display version').lines||[]).join(''))}"))
        await pg.click('#nexHelpBtn'); await pg.wait_for_timeout(150); ck('「?」帮助本身不受影响', await pg.locator('#nexHelp').count() == 1)
        ck('页面无报错', not errs, errs[:3])
        await pg.click('#nexHelpBtn'); await pg.evaluate("()=>NE.UI.openConsole(NE.Net.devices[0])"); await pg.click('#nexSetBtn'); await pg.click('#nexColorPanel [data-tab="cli"]'); await pg.wait_for_timeout(150)
        await pg.screenshot(path=str(pathlib.Path(__file__).parent / 'settings_cli.png'))
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'第 1 项 设置（界面颜色 + 命令行）：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
