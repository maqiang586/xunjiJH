"""NEX_TRIALPATH 走查（可选）：在网页版上按清单第 2–8 步实际走一遍，核对检查点写的界面文字 / 数量 / 输出是否真的会出现。
第 1 步（下载）与 Windows 版不在此自动化范围。连线一步用接口接线（端口选择弹层不在走查范围），其余尽量按界面操作。
用法：python3 selftest/dryrun_web.py <网络设备模拟器.html>   结果写 selftest/dryrun_result.md；需要 playwright。
"""
import asyncio, pathlib, re, sys, time
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent.parent
F = pathlib.Path(sys.argv[1]).resolve()
R = []
def ck(cp, ok, info=''):
    R.append((cp, bool(ok), str(info)[:200])); print(('✔ ' if ok else '✘ ') + cp + ('' if ok else '  ' + str(info)[:200]))

STATUS = "()=>{const t=document.body.innerText;const d=t.match(/(\\d+)\\s*设备/),l=t.match(/(\\d+)\\s*连线/);return [d?+d[1]:null,l?+l[1]:null]}"
X = "([i,c])=>(NE.execute(NE.Net.devices[i],c).lines||[]).join('\\n')"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1800)
        # 第 2 步 打开
        top = await pg.evaluate("()=>document.body.innerText")
        ck('O1 主界面：有「华为 / H3C / 思科命令实训」与「?」按钮', '华为 / H3C / 思科命令实训' in top and await pg.locator('#nexHelpBtn').count() == 1)
        h4 = await pg.locator('#nexStart h4').all_inner_texts() if await pg.locator('#nexStart').count() else []
        ck('O2 首次启动开始页三栏：快速开始 / 已保存的拓扑 / 样例', [x.strip() for x in h4] == ['快速开始', '已保存的拓扑', '样例'], h4)
        ck('O3 无报错', not errs, errs[:2])
        # 第 3 步 新建
        await pg.locator('#nexStart [data-a="new"]').click(); await pg.wait_for_timeout(300)
        for _ in range(3):
            btn = pg.locator('#mask.on .btn.primary')
            if await btn.count(): await btn.first.click(); await pg.wait_for_timeout(300)
        st = await pg.evaluate(STATUS)
        ck('N1 状态条「0 设备」「0 连线」', st == [0, 0], st)
        pal = await pg.evaluate("()=>{const p=document.getElementById('palette');return p&&p.offsetParent!==null?p.innerText:''}")
        ck('N2 设备库可见，含「三层交换机」「S5700-28C-EI」「PC 终端」', '三层交换机' in pal and 'S5700-28C-EI' in pal and 'PC 终端' in pal, pal[:80])
        n3 = await pg.evaluate("()=>{const t=NE.UI.current&&NEX_TOPO.get(NE.UI.current);return t&&document.getElementById('nexLib').offsetParent!==null?t.name:''}")
        ck('N3 图库有当前拓扑，名字形如「新拓扑 1」', n3.startswith('新拓扑'), n3)
        # 第 4 步 加设备（点设备库按钮）
        await pg.locator('#palette button', has_text='S5700-28C-EI').first.click(); await pg.wait_for_timeout(200)
        pcb = pg.locator('#palette button', has_text='PC 终端').first
        await pcb.click(); await pg.wait_for_timeout(200); await pcb.click(); await pg.wait_for_timeout(300)
        st = await pg.evaluate(STATUS); models = await pg.evaluate("()=>NE.Net.devices.map(d=>d.model||d.type)")
        ck('A1 状态条「3 设备」', st[0] == 3, st)
        ck('A2 1 台 S5700、2 台 PC', sum('S5700' in str(m) for m in models) == 1 and sum(str(m).upper().startswith('PC') for m in models) == 2, models)
        # 第 5 步 连线（接口接线）
        await pg.evaluate("()=>{const [s,a,b]=[NE.Net.devices.find(d=>/S5700/.test(d.model||'')),...NE.Net.devices.filter(d=>d.type==='pc')];NE.Net.addCable(s,s.ports[1],a,a.ports[0]);NE.Net.addCable(s,s.ports[2],b,b.ports[0]);NE.UI.render();}")
        await pg.wait_for_timeout(300); st = await pg.evaluate(STATUS)
        ck('L1 状态条「2 连线」', st[1] == 2, st)
        ck('L2 两条线不是故障样式（无 .fault / ⚡）', await pg.evaluate("()=>document.querySelectorAll('#wires .wire-g').length===2&&!document.querySelector('#wires .wire-g.fault')"))
        # 第 6 步 命令行
        si = await pg.evaluate("()=>NE.Net.devices.findIndex(d=>/S5700/.test(d.model||''))"); pcs = await pg.evaluate("()=>NE.Net.devices.map((d,i)=>d.type==='pc'?i:-1).filter(i=>i>=0)")
        v = await pg.evaluate(X, [si, 'display version'])
        ck('C1 display version 有 VRP、无 Error 开头的行', 'VRP' in v and not re.search(r'^Error', v, re.M))
        for c in ['system-view', 'sysname SW-TEST', 'return']: await pg.evaluate(X, [si, c])
        await pg.evaluate("(i)=>NE.UI.openConsole(NE.Net.devices[i])", si); await pg.wait_for_timeout(300)
        prompt = await pg.evaluate("()=>{const e=document.getElementById('prompt');return e?e.textContent.trim():''}")
        ck('C2 提示符 <SW-TEST>', prompt == '<SW-TEST>', prompt)
        await pg.evaluate("(i)=>{window.NEX_PC?NEX_PC.open(NE.Net.devices[i]):0}", pcs[0]); await pg.wait_for_timeout(300)
        ck('C0 双击 PC 弹「Windows 桌面（模拟）」，有「命令提示符」按钮，点它进入命令行', await pg.locator('.pcw-dock button[data-t="cmd"]', has_text='命令提示符').count() == 1)
        if await pg.locator('.pcw-dock button[data-t="cmd"]').count(): await pg.locator('.pcw-dock button[data-t="cmd"]').click(); await pg.wait_for_timeout(300)
        pp = await pg.evaluate("()=>{const e=document.getElementById('prompt');return e?e.textContent.trim():''}")
        ck('C0b 进入后显示 PC 的命令行提示符', bool(pp) and '<SW' not in pp, pp)
        await pg.evaluate(X, [pcs[0], 'ip 192.168.1.10 255.255.255.0']); await pg.evaluate(X, [pcs[1], 'ip 192.168.1.20 255.255.255.0'])
        pv = await pg.evaluate(X, [pcs[0], 'ping 192.168.1.20'])
        m = re.search(r'Received = (\d+)', pv)
        ck('C3 Reply from 192.168.1.20 且 Received 不为 0', 'Reply from 192.168.1.20' in pv and m and int(m.group(1)) > 0, pv[:120])
        # 第 7 步 保存
        out = ''.join([await pg.evaluate(X, [si, c]) for c in ['save', 'y', '']])
        ck('S1 save → y → 回车 出现 Save the configuration successfully.', 'Save the configuration successfully.' in out, out[-160:])
        nm = await pg.evaluate("()=>{const t=NEX_TOPO.get(NE.UI.current);return t?t.name:''}")
        btn = pg.locator('#nexLibSaveCur')
        if await btn.count():
            await btn.click()
        else:
            await pg.keyboard.press('Control+s')
        await pg.wait_for_timeout(500)
        txt = await pg.evaluate("()=>document.body.innerText")
        ck('S2 提示「已保存：新拓扑 N」（名字与第 3 步一致）', bool(nm) and nm.startswith('新拓扑') and ('已保存：' + nm) in txt, nm)
        await pg.locator('.side button', has_text='拓扑图库管理').first.click(); await pg.wait_for_timeout(300)
        try:
            async with pg.expect_download(timeout=5000) as dl:
                await pg.locator('#tpsExpCur').click()
            d = await dl.value; path = HERE / 'selftest' / ('dry_' + (d.suggested_filename or 'x.nettopo.json')); await d.save_as(str(path))
            ck('S3 「导出当前画布」得到 .nettopo.json 且大小不为 0', path.name.endswith('.nettopo.json') and path.stat().st_size > 0, path.name); path.unlink()
        except Exception as e:
            ck('S3 「导出当前画布」得到 .nettopo.json 且大小不为 0', False, e)
        await pg.evaluate("()=>{try{NE.UI.closeModal()}catch(e){}}")
        await pg.wait_for_timeout(1200)  # 等自动存档
        # 第 8 步 重开（同一浏览器上下文 = 同一浏览器、同一文件路径）
        await pg.close(); pg = await ctx.new_page(); await pg.goto(F.as_uri()); await pg.wait_for_timeout(1800)
        start = await pg.locator('#nexStart').count() > 0
        if start or not await pg.evaluate("()=>{const t=NE.UI.current&&NEX_TOPO.get(NE.UI.current);return !!t&&t.name===NM}".replace('NM', repr(nm))):
            it = pg.locator('#nexStart [data-topo]', has_text=nm)
            if await it.count(): await it.first.click(); await pg.wait_for_timeout(500)
        cur = await pg.evaluate("()=>{const t=NE.UI.current&&NEX_TOPO.get(NE.UI.current);return t?t.name:null}")
        ck('R1 重开后直接是第 3 步的「新拓扑 N」（不弹开始页）或点列表后打开', cur == nm, f'开始页弹出={start} 当前={cur}')
        st = await pg.evaluate(STATUS); ck('R2 状态条「3 设备」「2 连线」', st == [3, 2], st)
        si = await pg.evaluate("()=>NE.Net.devices.findIndex(d=>/S5700/.test(d.model||''))")
        hn = await pg.evaluate("(i)=>NE.Net.devices[i]&&NE.Net.devices[i].hostname", si)
        ck('R3 交换机名为 SW-TEST（提示符 <SW-TEST>）', hn == 'SW-TEST', hn)
        pcs = await pg.evaluate("()=>NE.Net.devices.map((d,i)=>d.type==='pc'?i:-1).filter(i=>i>=0)")
        pv = await pg.evaluate(X, [pcs[0], 'ping 192.168.1.20']) if pcs else ''
        ck('R4 第一台 PC ping 192.168.1.20 有 Reply', 'Reply from 192.168.1.20' in pv, pv[:120])
        await b.close()
    n = sum(1 for r in R if r[1])
    md = ['# NEX_TRIALPATH 网页版走查结果', '', f'- 时间：{time.strftime("%Y-%m-%d %H:%M:%S")}', f'- 页面：{F}', '- 范围：第 2–8 步（第 1 步下载、Windows 版未自动化；第 5 步用接口接线）', f'- 结果：{n}/{len(R)} 个检查点按清单写法实际出现', '', '| 检查点 | 结果 | 说明 |', '|---|---|---|']
    md += [f"| {r[0]} | {'通过' if r[1] else '失败'} | {'' if r[1] else r[2].replace('|', '/')} |" for r in R]
    (HERE / 'selftest' / 'dryrun_result.md').write_text('\n'.join(md) + '\n', encoding='utf-8')
    print(f'走查：{n}/{len(R)}'); sys.exit(0 if n == len(R) else 1)

asyncio.run(main())
