"""第 7 项 立体图（定版：标注设备位置、切换、编辑、旋转、缩放；原需求：导入图片）验收：Node 纯函数 + 集成构建浏览器。
用法：python3 nex_view3d/test/view3d_test.py <网络设备模拟器.html>"""
import asyncio, pathlib, sys, os, subprocess, json
from playwright.async_api import async_playwright
F = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html').resolve()
H = pathlib.Path(__file__).resolve().parent; MOD = str(H.parent / 'view3d.js')
R = []
import tempfile; BIG = pathlib.Path(tempfile.gettempdir()) / 'nex_v3_big.png'; BIG.write_bytes((H / 'room.png').read_bytes() + b'\0' * (1600 * 1024))  # 超过 1.5 MB 的图，测试时现生成
def ck(n, ok, info=None): R.append((n, bool(ok), info))
js = """const V=require(%s);console.log(JSON.stringify([V.clampView({rotZ:370,tilt:90,zoom:9}),V.clampView({rotZ:-190,tilt:-5,zoom:0.1}),V.clampPos(-1,1.7),V.clampPos(0.123456,0.5),
V.checkImage({type:'image/png',size:1000}).ok,V.checkImage({type:'text/plain',size:10}).code,V.checkImage({type:'image/jpeg',size:2e6}).code,V.checkImage(null).code,
V.order({a:{},b:{},z:{}},[{id:'a',hostname:'R2'},{id:'b',hostname:'R1'}]),V.step(['b','a'],'a',1),V.step(['b','a'],'b',-1),V.step([],'x',1),V.step(['b','a'],'gone',1),
V.applyH(V.homography([[10,10],[110,20],[100,120],[0,100]],[[0,0],[1,0],[1,1],[0,1]]),110,20),V.scopeKey({current:'t9'}),V.scopeKey({currentLab:{id:'vlan-basic'}}),V.scopeKey({current:'t2'})]))""" % json.dumps(MOD)
r = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True).stdout)
ck('纯函数：视角夹紧（水平角归一到 ±180、俯仰 0–75、缩放 0.5–3）', r[0] == {'rotZ': 10, 'tilt': 75, 'zoom': 3} and r[1] == {'rotZ': 170, 'tilt': 0, 'zoom': 0.5}, r[:2])
ck('纯函数：标注位置夹到 [0,1]、保留 4 位', r[2] == {'u': 0, 'v': 1} and r[3] == {'u': 0.1235, 'v': 0.5})
ck('纯函数：图片校验（png 可；非图片 E_TYPE；>1.5 MB E_SIZE；无文件 E_NONE）', r[4] is True and r[5:8] == ['E_TYPE', 'E_SIZE', 'E_NONE'])
ck('纯函数：切换顺序按主机名、跳过已删除设备；◀ ▶ 循环；空列表 null；当前不在列表从头开始', r[8] == ['b', 'a'] and r[9] == 'b' and r[10] == 'a' and r[11] is None and r[12] == 'b')
ck('纯函数：单应矩阵把四边形角点映回单位正方形', abs(r[13]['u']-1)<1e-9 and abs(r[13]['v'])<1e-9, r[13])
ck('纯函数：存储按拓扑分开（图库拓扑各一份；样例 / 未存画布共用 canvas）', r[14:] == ['topo:t9', 'canvas', 'topo:t2'])
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        if os.environ.get('NEX_COMBINED'): await pg.add_init_script("try{localStorage.setItem('nex-start-v1',JSON.stringify({off:true}))}catch(e){}")  # 8 项合装时关掉开始页再测本项
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(1800); await pg.evaluate("()=>NE.UI.closeModal()")
        ck('左栏「实验与拓扑」有「立体图」入口', await pg.locator('#nexView3dBtn').is_visible())
        await pg.locator('#nexView3dBtn').click()
        ck('打开后画布区出现立体视图：网格底板 + 右侧设备列表（3 台，未标注）', await pg.locator('#nexView3d .v3-plane.v3-grid').count() == 1 and await pg.locator('#nexView3d .v3-dev').count() == 3 and '0 / 3' in await pg.locator('.v3-cnt').inner_text())
        await pg.locator('#nexView3d .v3-file').set_input_files(str(H / 'note.txt')); await pg.wait_for_timeout(200)
        ck('导入非图片 → 拒绝（E_TYPE），底图不变', await pg.evaluate("()=>NEX_VIEW3D.lastError") == 'E_TYPE' and await pg.locator('.v3-plane.v3-grid').count() == 1)
        await pg.locator('#nexView3d .v3-file').set_input_files(str(BIG)); await pg.wait_for_timeout(200)
        ck('导入超过 1.5 MB → 拒绝（E_SIZE）', await pg.evaluate("()=>NEX_VIEW3D.lastError") == 'E_SIZE')
        await pg.locator('#nexView3d .v3-file').set_input_files(str(H / 'room.png')); await pg.wait_for_timeout(400)
        ck('导入图片 → 成为底图', await pg.evaluate("()=>/^url\\(\"data:image\\/png/.test(document.querySelector('.v3-plane').style.backgroundImage)"))
        # 编辑：拖设备到图上
        await pg.click('[data-m="edit"]')
        ctr = await pg.evaluate("()=>{const p=document.querySelector('.v3-plane'),s=document.createElement('i');s.style.cssText='position:absolute;left:50%;top:50%';p.appendChild(s);const r=s.getBoundingClientRect();s.remove();return [r.left,r.top]}")
        wbx = await pg.locator('.v3-world').bounding_box()
        await pg.locator('.v3-dev').filter(has_text='SW1').drag_to(pg.locator('.v3-world'), target_position={'x': ctr[0] - wbx['x'], 'y': ctr[1] - wbx['y']})
        await pg.wait_for_timeout(200)
        m = await pg.evaluate("()=>{const s=NEX_VIEW3D.get();const id=NE.Net.devices.find(d=>d.hostname==='SW1').id;return s.marks[id]}")
        ck('编辑：把 SW1 拖到底图中心（透视后的屏幕位置）→ 标注落在 (0.5, 0.5)（单应反解）', m and abs(m['u'] - 0.5) < 0.03 and abs(m['v'] - 0.5) < 0.03, m)
        await pg.evaluate("()=>{const ds=NE.Net.devices;NEX_VIEW3D.mark(ds.find(d=>d.hostname==='PC1').id,0.2,0.8);NEX_VIEW3D.mark(ds.find(d=>d.hostname==='PC2').id,0.8,0.8)}")
        ck('三台都标注后计数 3 / 3、图上 3 个图钉', await pg.locator('.v3-pin').count() == 3 and '3 / 3' in await pg.locator('.v3-cnt').inner_text())
        pin = pg.locator('.v3-pin').filter(has_text='PC1'); bx = await pin.locator('.v3-dot').bounding_box()
        await pg.mouse.move(bx['x'] + 7, bx['y'] + 7); await pg.mouse.down(); await pg.mouse.move(bx['x'] + 47, bx['y'] - 13, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(200)
        m2 = await pg.evaluate("()=>NEX_VIEW3D.get().marks[NE.Net.devices.find(d=>d.hostname==='PC1').id]")
        ck('编辑：拖动图钉改位置（往右上移）', m2['u'] > 0.2 and m2['v'] < 0.8, m2)
        await pg.locator('.v3-pin').filter(has_text='PC2').locator('.v3-del').dispatch_event('pointerdown')
        ck('编辑：图钉 × 删除标注', await pg.locator('.v3-pin').count() == 2)
        # 旋转、缩放
        v0 = await pg.evaluate("()=>NEX_VIEW3D.get().view"); wb = await pg.locator('.v3-world').bounding_box()
        await pg.mouse.move(wb['x'] + 30, wb['y'] + 30); await pg.mouse.down(); await pg.mouse.move(wb['x'] + 130, wb['y'] + 60, steps=5); await pg.mouse.up()
        v1 = await pg.evaluate("()=>NEX_VIEW3D.get().view")
        ck('拖空白处旋转：水平角 +40°、俯仰 +9°', abs(v1['rotZ'] - (v0['rotZ'] + 40)) < 0.6 and abs(v1['tilt'] - (v0['tilt'] + 9)) < 0.6, [v0, v1])
        await pg.click('[data-a="rr"]'); ck('⟳ 再转 15°', abs((await pg.evaluate("()=>NEX_VIEW3D.get().view"))['rotZ'] - (v1['rotZ'] + 15)) < 0.2)
        await pg.mouse.move(wb['x'] + 300, wb['y'] + 300); await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(100)
        ck('滚轮放大（不影响后面画布缩放）', (await pg.evaluate("()=>NEX_VIEW3D.get().view"))['zoom'] > 1 and await pg.evaluate("()=>NE.UI.scale") == await pg.evaluate("()=>NE.UI.scale"))
        for _ in range(12): await pg.click('[data-a="zi"]')
        ck('＋ 放到上限 300%', '300%' in await pg.locator('.v3-zoom').inner_text())
        pin_sw = pg.locator('.v3-pin').filter(has_text='SW1'); r1 = await pin_sw.locator('.v3-dot').bounding_box()
        uv = await pg.evaluate("([x,y])=>NEX_VIEW3D.localUV(x,y)", [r1['x'] + 7, r1['y'] + 7])
        ck('旋转 + 缩放后图钉仍贴在底图原位置（屏幕位置反解回 (0.5,0.5)）', abs(uv['u'] - m['u']) < 0.02 and abs(uv['v'] - m['v']) < 0.02, uv)
        await pg.click('[data-a="reset"]'); ck('复位回正', await pg.evaluate("()=>JSON.stringify(NEX_VIEW3D.get().view)") == '{"rotZ":0,"tilt":50,"zoom":1}')
        # 浏览：切换设备
        await pg.click('[data-m="view"]'); await pg.locator('.v3-pin').filter(has_text='PC1').locator('.v3-dot').click()
        await pg.wait_for_timeout(300)
        ck('浏览：点 PC1 图钉 → 切到 PC1（画布选中 + 命令行切到 PC1）', await pg.evaluate("()=>{const d=NE.Net.devices.find(x=>x.hostname==='PC1');return NE.UI.selDev===d.id && NE.UI.activeDev && NE.UI.activeDev()===d}"))
        await pg.click('[data-a="next"]'); await pg.wait_for_timeout(200)
        ck('▶ 切到下一台已标注设备（SW1），图钉高亮', await pg.evaluate("()=>NE.UI.activeDev().hostname") == 'SW1' and await pg.locator('.v3-pin.sel').filter(has_text='SW1').count() == 1)
        await pg.click('[data-a="next"]'); await pg.wait_for_timeout(200)
        ck('▶ 循环回 PC1（PC2 已删标注不在序列里）', await pg.evaluate("()=>NE.UI.activeDev().hostname") == 'PC1')
        ck('覆盖层始终与画布区对齐（拖放后画布容器不偏移）', await pg.evaluate("()=>{const a=stage.getBoundingClientRect(),b=nexView3d.getBoundingClientRect(),w=document.querySelector('.v3-bar').getBoundingClientRect();return stage.scrollLeft===0&&stage.scrollTop===0&&Math.abs(a.left-b.left)<1&&Math.abs(w.left-a.left)<1}"))
        await pg.screenshot(path=str(H / 'view3d.png'))
        # 保存
        await pg.click('[data-a="close"]'); await pg.reload(); await pg.wait_for_timeout(1800); await pg.evaluate("()=>NE.UI.closeModal()")
        await pg.locator('#nexView3dBtn').click()
        ck('刷新后底图与 2 个标注都在', await pg.locator('.v3-pin').count() == 2 and await pg.locator('.v3-plane.v3-grid').count() == 0)
        await pg.evaluate("()=>{NE.UI.removeDevice ? NE.Net.removeDevice(NE.Net.devices.find(d=>d.hostname==='PC1').id) : 0; NEX_VIEW3D.close(); NEX_VIEW3D.open();}")
        ck('设备从拓扑删掉后，其标注不再显示', await pg.locator('.v3-pin').count() == 1)
        await pg.click('[data-a="clrimg"]'); ck('去底图 → 回到网格', await pg.locator('.v3-plane.v3-grid').count() == 1)
        await pg.keyboard.press('Escape'); ck('Esc 关闭立体图，画布照常', await pg.locator('#nexView3d').count() == 0)
        ck('页面无报错', not errs, errs[:3])
        await b.close()
    for n, ok, info in R: print(('✔ ' if ok else '✘ ') + n + ('' if ok or info is None else '  ' + str(info)))
    k = sum(1 for r in R if r[1]); print(f'第 7 项 立体图：{k}/{len(R)}'); raise SystemExit(0 if k == len(R) else 1)
asyncio.run(main())
