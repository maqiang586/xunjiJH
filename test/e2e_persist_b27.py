"""第二十七批（真浏览器）：连线质量参数随导出文本 / 本地存档 / 拓扑图库带走并在导入恢复；下次启动文件随存档与图库保留。"""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
R, bad = {}, []
def chk(k, ok, info=None):
    R[k] = ok; print(('✔ ' if ok else '✘ ') + k + ('' if ok else ' ' + json.dumps(info, ensure_ascii=False)[:300]))
    if not ok: bad.append(k)
SETUP = """()=>{NE.UI.closeModal&&NE.UI.closeModal(); NE.UI.clearAll();
 const a=NE.Net.addDevice('AR6121',200,200), b=NE.Net.addDevice('AR6121',500,200), p=NE.Net.addDevice('PC',200,400);
 NE.Net.addCable(a,a.ports[0],b,b.ports[0]); NE.Net.addCable(a,a.ports[1],p,p.ports[0]);
 const X=(d,c)=>NE.execute(d,c);
 ['system-view','sysname RA','interface GigabitEthernet0/0/0','ip address 10.0.0.1 24','quit','return','save a.cfg'].forEach(c=>X(a,c));
 ['system-view','sysname RB','interface GigabitEthernet0/0/0','ip address 10.0.0.2 24','quit','return'].forEach(c=>X(b,c));
 const c1=NE.Net.cables[0].id; NEX_NETQ.setLink(c1,{delay:40,jitter:5,loss:10}); NE.UI.persist(); NE.UI.render(); return c1}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(900)
        await pg.evaluate(SETUP)
        txt = await pg.evaluate("()=>NE.Import.buildText()")
        chk('导出文本带 @netq 行（时延 40 抖动 5 丢包 10）', '@netq ' in txt and ' 40 5 10' in txt, [l for l in txt.split('\n') if l.startswith('@')])
        chk('只有设了质量的连线写 @netq（1 行）', sum(1 for l in txt.split('\n') if l.startswith('@netq ')) == 1)
        ck = await pg.evaluate("(t)=>{const f=(x)=>{const r=NE.CfgCheck.checkText(x); return JSON.stringify(r.devices.map(d=>d.issues))}; return [f(t), f(t.split('\\n').filter(l=>!l.startsWith('@netq ')).join('\\n'))]}", txt)
        chk('导出自检（R8）结果不因 @netq 改变', ck[0] == ck[1], ck)
        r = await pg.evaluate("(t)=>{NE.UI.clearAll(); const r=NE.Import.applyConfigText(t); NE.UI.render(); return {ok:r.ok, n:NE.Net.cables.length, q:NE.Net.cables.map(c=>c.netq||null)}}", txt)
        chk('导入后连线恢复 2 条', r['n'] == 2, r)
        chk('导入后连线质量恢复（40/5/10）', any(q and q.get('delay') == 40 and q.get('jitter') == 5 and q.get('loss') == 10 for q in r['q']), r)
        chk('未设质量的连线导入后仍无质量', sum(1 for q in r['q'] if q) == 1, r)
        old = '\n'.join(l for l in txt.split('\n') if not l.startswith('@netq '))
        r2 = await pg.evaluate("(t)=>{NE.UI.clearAll(); NE.Import.applyConfigText(t); return NE.Net.cables.length+':'+NE.Net.cables.filter(c=>c.netq).length}", old)
        chk('旧格式（无 @netq）照常导入、无质量', r2 == '2:0', r2)
        bad_line = txt.replace('@netq 1 ', '@netq 9 ')
        r3 = await pg.evaluate("(t)=>{NE.UI.clearAll(); const r=NE.Import.applyConfigText(t); return {n:NE.Net.cables.length, w:(r.warnings||[]).join('|')}}", bad_line)
        chk('@netq 指向不存在的连线：跳过不报错、连线照常', r3['n'] == 2, r3)
        # 本地存档 / 图库
        await pg.evaluate(SETUP)
        ls = await pg.evaluate("()=>{const d=JSON.parse(localStorage.getItem(NE.UI.LS_KEY)); return {q:d.cables.map(c=>c.netq||null), f:d.devices.map(x=>Object.keys(x.cfgFiles||{})), n:d.devices.map(x=>x.nextStartup||null)}}")
        chk('本地存档带连线质量', any(q for q in ls['q']), ls)
        chk('本地存档带下次启动文件与文件表', 'a.cfg' in sum(ls['f'], []) and 'a.cfg' in ls['n'], ls)
        r4 = await pg.evaluate("()=>{const raw=localStorage.getItem(NE.UI.LS_KEY); NE.UI.clearAll(); localStorage.setItem(NE.UI.LS_KEY, raw); NE.UI.restore(); NE.UI.render(); return NE.Net.cables.filter(c=>c.netq&&c.netq.delay===40).length}")
        chk('刷新恢复（restore）后连线质量仍在', r4 == 1, r4)
        await pg.evaluate(SETUP)
        tid = await pg.evaluate("async()=>{const t=NEX_TOPO.saveCurrent('质量测试'); await new Promise(r=>setTimeout(r,400)); return t&&t.id}")
        chk('图库保存成功', bool(tid))
        await pg.evaluate("()=>{NE.UI.clearAll(); NE.UI.persist()}")
        await pg.evaluate("(id)=>NEX_TOPO.load(id)", tid); await pg.wait_for_timeout(500)
        g = await pg.evaluate("()=>({q:NE.Net.cables.filter(c=>c.netq&&c.netq.delay===40&&c.netq.loss===10).length, f:NE.Net.devices.filter(d=>d.cfgFiles&&d.cfgFiles['a.cfg']&&d.nextStartup==='a.cfg').length})")
        chk('图库打开后连线质量恢复', g['q'] == 1, g)
        chk('图库打开后下次启动文件 a.cfg 仍在', g['f'] == 1, g)
        o = await pg.evaluate("()=>{const d=NE.Net.devices.find(x=>x.hostname==='RA'); return (NE.execute(d,'display startup').lines||[]).join('\\n')}")
        chk('图库打开后 display startup 显示 flash:/a.cfg', 'flash:/a.cfg' in o, o)
        await pg.evaluate("()=>{const c=NE.Net.cables.find(x=>x.netq); NE.UI.selCable=c.id; NE.UI.selDev=null}"); await pg.wait_for_timeout(500)
        v = await pg.evaluate("()=>{const i=[...document.querySelectorAll('#netqBox input')].map(x=>x.value); return i}")
        chk('连线质量面板读出恢复后的数值', '40' in v and '10' in v, v)
        chk('无页面错误', not errs, errs[:2])
        await b.close()
    print(f'连线质量与启动文件持久化：{len(R)-len(bad)}/{len(R)}'); raise SystemExit(1 if bad else 0)
asyncio.run(main())
