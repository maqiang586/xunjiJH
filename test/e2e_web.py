# 真浏览器端到端：分区框保存、命名保存载入、导出/导入配置（真点按钮、真下载、真选文件）、
# 拓扑文件导出导入、真机面板光纤黄/网线绿接线。用法：python3 e2e_web.py   （需 playwright）
import asyncio, json, pathlib, tempfile
from playwright.async_api import async_playwright
url = (pathlib.Path(__file__).resolve().parent.parent / 'dist' / '网络设备模拟器.html').as_uri()
TMP = pathlib.Path(tempfile.mkdtemp())

SNAP = """()=>{const N=NE.Net, rc=d=>d.vendor==='Cisco'&&window.NEX_CISCO?NEX_CISCO.runningConfig(d):NE.runningConfig(d);
  const nm=(d,pid)=>d.hostname+':'+d.ports.find(p=>p.id===pid).name;
  return {dev:N.devices.map(d=>d.hostname+'|'+d.model).sort(),
    cab:N.cables.map(c=>{const a=N.devices.find(d=>d.id===c.aDeviceId), b=N.devices.find(d=>d.id===c.bDeviceId);
      return [nm(a,c.aPortId),nm(b,c.bPortId)].sort().join('='); }).sort(),
    cfg:N.devices.map(d=>d.hostname+'\\n'+rc(d)).sort(),
    zones:(N.zones||[]).map(z=>z.name).sort()};}"""

WIRES = """()=>{const N=NE.Net, R=[];
  for(const c of N.cables){const a=N.devices.find(d=>d.id===c.aDeviceId), b=N.devices.find(d=>d.id===c.bDeviceId);
    const pa=a.ports.find(p=>p.id===c.aPortId), pb=b.ports.find(p=>p.id===c.bPortId);
    const fiber=pa.kind==='SFP'||pb.kind==='SFP';
    const ln=document.querySelector('.wire-g[data-cable="'+c.id+'"] line.wire');
    R.push({c:a.hostname+'-'+b.hostname, want:fiber?'fiber':'copper', got:ln?(ln.classList.contains('fiber')?'fiber':ln.classList.contains('copper')?'copper':'?'):'无线',
      dash:ln?getComputedStyle(ln).strokeDasharray:'', color:ln?getComputedStyle(ln).stroke:''});}
  // 跳线起点必须落在端口格子正中
  const top=document.getElementById('wiresTop'), plugs=[...top.querySelectorAll('.wire-plug')];
  let off=0, miss=0;
  for(const pl of plugs){const r=pl.getBoundingClientRect(), cx=r.x+r.width/2, cy=r.y+r.height/2;
    const els=document.elementsFromPoint(cx,cy), port=els.find(e=>e.classList&&e.classList.contains('port'));
    if(!port){miss++;continue;} const q=port.getBoundingClientRect(); off=Math.max(off,Math.hypot(q.x+q.width/2-cx,q.y+q.height/2-cy));}
  const labs=[...top.querySelectorAll('.wire-lab text')].map(t=>t.textContent);
  return {wires:R, plugs:plugs.length, stubs:top.querySelectorAll('.wire-stub').length, plugMiss:miss, plugOff:Math.round(off*10)/10,
    labs, legend:!!document.getElementById('wireLegend'), topAbove:getComputedStyle(top).zIndex};}"""

async def ask_ok(pg):
    # 拓扑图库：画布已在图库（当前拓扑）时打开别的不再确认，没弹框就直接过
    try: await pg.wait_for_selector('#nexAsk [data-k=ok]', timeout=1200)
    except Exception: return
    await pg.click('#nexAsk [data-k=ok]')

async def main():
    R = {}; bad = []
    def chk(name, ok, info=None):
        R[name] = ('✔ ' if ok else '✘ ') + (json.dumps(info, ensure_ascii=False) if info is not None else '')
        if not ok: bad.append(name)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(accept_downloads=True, viewport={'width': 1440, 'height': 860}); errs = []
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(url); await pg.wait_for_timeout(1500)
        await pg.evaluate("""()=>{NE.UI.closeModal(); NE.UI.clearAll(); NE.UI.setTermOpen&&NE.UI.setTermOpen(false); const N=NE.Net, X=(d,l)=>l.split('\\n').forEach(s=>NE.execute(d,s));
          const core=N.addDevice('S5700',420,60), a1=N.addDevice('S5700',120,330), a2=N.addDevice('S5130',720,330), r=N.addDevice('AR6121',420,560), c=N.addDevice('ISR4331',900,600), pc=N.addDevice('PC',140,640);
          core.hostname='CORE'; a1.hostname='ACC1'; a2.hostname='ACC2'; r.hostname='R1'; c.hostname='CR1'; pc.hostname='PC1';
          const sfp=d=>d.ports.filter(p=>p.kind==='SFP'&&!p.cableId), cu=d=>d.ports.filter(p=>p.kind!=='SFP'&&!p.virtual&&!p.cableId);
          N.addCable(core,sfp(core)[0],a1,sfp(a1)[0]); N.addCable(core,sfp(core)[0],a2,sfp(a2)[0]);
          N.addCable(core,cu(core)[0],r,cu(r)[0]); N.addCable(a1,cu(a1)[0],a2,cu(a2)[0]); N.addCable(a1,cu(a1)[0],pc,pc.ports[0]); N.addCable(r,cu(r)[0],c,cu(c)[0]);
          X(core,'system-view\\nsysname CORE\\nvlan batch 10 20\\ninterface Vlanif10\\nip address 10.0.10.1 255.255.255.0\\nquit\\nquit');
          X(a1,'system-view\\nsysname ACC1\\ninterface GigabitEthernet0/0/2\\nport link-type access\\nport default vlan 10\\nshutdown\\nquit\\nquit');
          X(a2,'system-view\\nsysname ACC2\\nvlan 30\\nquit\\nquit');
          X(c,'enable\\nconfigure terminal\\nhostname CR1\\ninterface GigabitEthernet0/0/0\\nip address 10.9.9.2 255.255.255.252\\nno shutdown\\nend');
          NEX_ZONES.add('核心区'); NE.UI.render(); NE.UI.persist&&NE.UI.persist();}""")
        # 真点左栏「真机面板」
        await pg.click('text=真机面板'); await pg.wait_for_timeout(300)
        await pg.evaluate("()=>NE.UI.fitView&&NE.UI.fitView()"); await pg.wait_for_timeout(300)
        base = await pg.evaluate(SNAP)
        w = await pg.evaluate(WIRES)
        okc = all(x['want'] == x['got'] for x in w['wires'])
        chk('分色：光口=黄 电口=绿', okc, [(x['c'], x['got']) for x in w['wires']])
        yel = [x['color'] for x in w['wires'] if x['want'] == 'fiber']; grn = [x['color'] for x in w['wires'] if x['want'] == 'copper']
        chk('分色：实际描边颜色', all(c == 'rgb(227, 179, 65)' for c in yel) and all(c == 'rgb(63, 185, 80)' for c in grn[:1]), {'光纤': yel[:1], '网线': grn[:1]})
        shut = [x for x in w['wires'] if x['c'] == 'ACC1-PC1']
        chk('端口关闭=同色虚线', bool(shut) and shut[0]['dash'] not in ('none', ''), shut[0]['dash'] if shut else None)
        chk('跳线从端口正中插出', w['plugMiss'] == 0 and w['plugOff'] <= 2.5 and w['plugs'] == w['stubs'], {'插头': w['plugs'], '偏差px': w['plugOff'], '没落在口上': w['plugMiss']})
        chk('线头标本端口→对端', any('→ ACC1 ' in t for t in w['labs']) and any('→ CORE ' in t for t in w['labs']) and any('→ CR1 ' in t for t in w['labs']), w['labs'][:4])
        chk('图例 + 跳线在卡片上层', w['legend'] and w['topAbove'] == '7', None)
        await pg.screenshot(path=str(TMP / 'panel.png'))

        # 1 刷新：分区框 + 配置 + 显示方式都在
        await pg.reload(); await pg.wait_for_timeout(1500)
        s = await pg.evaluate(SNAP); view = await pg.evaluate("()=>NE.UI.view||document.body.dataset.view||''")
        chk('刷新后全保留（含分区框）', s == base, {'分区框': s['zones'], '显示': view})
        chk('刷新后仍是真机面板 + 分色', (await pg.evaluate("()=>document.querySelectorAll('#wiresTop .wire-stub').length")) > 0, None)

        # 2 命名保存（真点「拓扑管理」→ 起名 → 保存）→ 载别的实验 → 真点「载入」
        await pg.click('#nexTopo'); await pg.fill('#tpsNew', 'E2E-分区光纤'); await pg.click('#tpsSave'); await pg.wait_for_timeout(300)
        await pg.click('#tpsClose')
        await pg.evaluate("()=>{NE.UI.loadLab('vlan-basic'); NE.UI.closeModal();}")
        mid = await pg.evaluate(SNAP)
        await pg.click('#nexTopo')
        row = pg.locator('.tps-row[data-id]').filter(has=pg.locator('input[value="E2E-分区光纤"]'))
        await row.locator('button[data-op=load]').click(); await ask_ok(pg); await pg.wait_for_timeout(500)
        s = await pg.evaluate(SNAP)
        chk('命名保存→载入还原', mid != base and s == base, {'分区框': s['zones'], '线': len(s['cab'])})
        chk('载入后分区框画出来', (await pg.evaluate("()=>document.querySelectorAll('#zones .zone').length")) == 1, None)

        # 3 导出配置（真点按钮、真下载）→ 清空 → 导入配置（真选文件）
        async with pg.expect_download() as dl:
            await pg.click('#btnSave')
        f = TMP / (await dl.value).suggested_filename; await (await dl.value).save_as(str(f))
        txt1 = f.read_text('utf-8')
        await pg.click('#btnClear'); await ask_ok(pg); await pg.wait_for_timeout(300)
        emp = await pg.evaluate("()=>NE.Net.devices.length")
        async with pg.expect_file_chooser() as fc:
            await pg.click('#btnImport')
        await (await fc.value).set_files(str(f)); await pg.wait_for_timeout(1200)
        if await pg.locator('#nexAsk [data-k=ok]').count(): await ask_ok(pg); await pg.wait_for_timeout(800)
        await pg.evaluate("()=>NE.UI.closeModal&&NE.UI.closeModal()")
        s = await pg.evaluate(SNAP)
        diff = {k: [x for x in base[k] if x not in s[k]][:2] for k in base if s[k] != base[k]}
        chk('导出配置→清空→导入配置还原', emp == 0 and s == base, diff or {'文件': f.name, '字节': len(txt1)})
        async with pg.expect_download() as dl2:
            await pg.click('#btnSave')
        f2 = TMP / 'again.txt'; await (await dl2.value).save_as(str(f2))
        strip = lambda t: '\n'.join(l for l in t.splitlines() if not l.startswith('# 时间'))
        chk('再导出与第一次一致', strip(f2.read_text('utf-8')) == strip(txt1), None)

        # 4 拓扑文件 .nettopo.json：导出当前画布 → 删掉 → 从文件导入 → 载入
        await pg.click('#nexTopo'); await pg.fill('#tpsNew', 'E2E-json')
        async with pg.expect_download() as dl3:
            await pg.click('#tpsExpCur')
        fj = TMP / (await dl3.value).suggested_filename; await (await dl3.value).save_as(str(fj))
        await pg.evaluate("()=>{NEX_TOPO.list().filter(t=>t.name.startsWith('E2E')).forEach(t=>NEX_TOPO.remove(t.id)); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal();}")
        await pg.click('#nexTopo')
        async with pg.expect_file_chooser() as fc2:
            await pg.click('#tpsImport')
        await (await fc2.value).set_files(str(fj)); await pg.wait_for_timeout(800)
        row = pg.locator('.tps-row[data-id]').first
        await row.locator('button[data-op=load]').click(); await ask_ok(pg); await pg.wait_for_timeout(500)
        s = await pg.evaluate(SNAP)
        chk('拓扑文件导出→导入→载入还原', s == base, {'文件': fj.name, '分区框': s['zones']})

        # 5 浅色主题下颜色仍可分
        await pg.evaluate("()=>document.documentElement.setAttribute('data-theme','light')"); await pg.wait_for_timeout(200)
        w = await pg.evaluate(WIRES)
        cols = sorted(set(x['color'] for x in w['wires'] if not x['dash'] or x['dash'] == 'none'))
        chk('浅色主题两种颜色', len(cols) == 2, cols)
        await pg.screenshot(path=str(TMP / 'light.png'))
        await pg.evaluate("()=>{NEX_TOPO.list().filter(t=>t.name.startsWith('E2E')).forEach(t=>NEX_TOPO.remove(t.id)); document.documentElement.removeAttribute('data-theme');}")
        # 6 诊断三入口（小哈 NEX_DIAG 集成）：真点击打开、出结果、动画在画布上播放
        await pg.evaluate("()=>{NE.UI.loadLab(NE.LABS[0].id);NE.UI.closeModal();if(NEX.hasAnswer(NE.LABS[0].id))NEX.applyAnswer(NE.LABS[0].id);}"); await pg.wait_for_timeout(300)
        pend = await pg.evaluate("()=>['troubleshoot','cfgcheck','packetanim'].map(id=>{const b=document.getElementById('nexTool-'+id);return b&&!b.classList.contains('pending')&&!(b.querySelector('.st')||{}).textContent})")
        chk('诊断三入口已集成', all(pend), pend)
        dst = await pg.evaluate("()=>{const p=NE.Net.devices.filter(d=>d.type==='pc'&&d.ports[0].ip);return p[1]?p[1].hostname:''}")
        await pg.click('#nexTool-troubleshoot'); await pg.fill('#dgDst', dst); await pg.click('#dgGo'); await pg.wait_for_timeout(300)
        t = await pg.inner_text('#dgOut'); await pg.screenshot(path=str(TMP / 'diag_troubleshoot.png'))
        chk('排错模式出结果', ('通' in t) and ('引擎实测' in t), t[:60]); await pg.click('#mClose')
        await pg.click('#nexTool-cfgcheck'); await pg.wait_for_timeout(300)
        t = await pg.inner_text('#modal'); await pg.screenshot(path=str(TMP / 'diag_cfgcheck.png'))
        chk('配置体检出结果', '分' in t and '错误' in t, t[:40]); await pg.click('#mClose')
        await pg.click('#nexTool-packetanim'); await pg.fill('#paDst', dst); await pg.click('#paGo'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=str(TMP / 'diag_anim.png'))
        a = await pg.evaluate("()=>({bar:!!document.querySelector('.dg-bar'),dots:document.querySelectorAll('#wiresTop .dg-anim circle').length,step:(document.getElementById('dgStep')||{}).textContent||''})")
        chk('数据包动画在画布播放', a['bar'] and '步' in a['step'] or '结果' in a['step'], a)
        await pg.evaluate("()=>NEX_DIAG_UI.stop()")
        chk('页面无报错', not errs, errs[:3])
        await b.close()
    for k, v in R.items(): print(k.ljust(22), v)
    print('截图目录', TMP)
    print('通过 %d/%d' % (len(R) - len(bad), len(R)))
asyncio.run(main())
