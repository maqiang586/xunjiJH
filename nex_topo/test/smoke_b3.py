"""队列第 3 批 真浏览器冒烟：图库「导入」选一个有问题的拓扑文件 → 弹校验提示、导入照旧进行；当前画布往返校验通过；页面无报错。
用法：python3 nex_topo/test/smoke_b3.py <集成后的 网络设备模拟器.html>；退出码 0 = 全过。"""
import asyncio, pathlib, sys, json, tempfile, os
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
R = []
def ck(n, ok, info=None): R.append((n, bool(ok), info))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1800); await pg.evaluate("()=>{NE.UI.closeModal&&NE.UI.closeModal()}")
        ck('模块已加载', await pg.evaluate("()=>!!window.NEX_TVAL"))
        await pg.evaluate("()=>{NE.UI.loadLab(NE.LABS[0].id); NE.UI.closeModal&&NE.UI.closeModal(); NE.UI.persist();}"); await pg.wait_for_timeout(500)
        rt = await pg.evaluate("()=>{const r=NEX_TVAL.roundTrip(); return [r.ok, NEX_TVAL.summary(r)]}")
        ck('当前画布往返校验通过', rt[0], rt)
        snap = json.loads(await pg.evaluate("()=>localStorage.getItem(NE.UI.LS_KEY)"))
        snap['devices'][1]['hostname'] = snap['devices'][0]['hostname']   # 主机名重复：能导入，但应提醒
        pack = {'format': 'nex-topo', 'version': 2, 'exported': 'x', 'topologies': [{'name': '冒烟校验', 'data': snap}]}
        fp = os.path.join(tempfile.mkdtemp(), '冒烟校验.nettopo.json'); open(fp, 'w', encoding='utf-8').write(json.dumps(pack, ensure_ascii=False))
        n0 = await pg.evaluate("()=>NEX_TOPO.list().length")
        async with pg.expect_file_chooser() as fc:
            await pg.evaluate("()=>document.getElementById('libImp').click()")
        await (await fc.value).set_files(fp); await pg.wait_for_timeout(1500)
        last = await pg.evaluate("()=>NEX_TVAL.last && [NEX_TVAL.last.file, NEX_TVAL.last.report.ok, NEX_TVAL.last.report.warns.map(w=>w.code)]")
        body = await pg.evaluate("()=>document.body.innerText")
        ck('图库导入选文件时自动校验：报告主机名重复（dev-host 提醒），并弹出提示', last and last[0].endswith('.nettopo.json') and 'dev-host' in last[2] and '拓扑校验' in body, last)
        ck('校验不拦截：文件照旧导入图库', await pg.evaluate("()=>NEX_TOPO.list().length") == n0 + 1)
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'浏览器冒烟：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
