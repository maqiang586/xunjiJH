"""R9 真浏览器用户路径：双击设备进命令行 → 改配置 → save → 再改 → reboot（不保存）→ 未保存改动丢失；
重启后再编辑并保存 → 再 reboot 保留；连线不断；导出含保存后的配置；左侧命令行入口仍可用；无页面错误。
用法：python3 e2e_reboot.py"""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
F = pathlib.Path(__file__).parent.parent / 'dist' / '网络设备模拟器.html'
R, bad = {}, []
def chk(k, ok, info=None):
    R[k] = ('✔ ' if ok else '✘ ') + (json.dumps(info, ensure_ascii=False)[:160] if info is not None else '')
    if not ok: bad.append(k)
TYPE = "(c)=>{const i=document.getElementById('cmd'); i.value=c; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); return document.getElementById('screen').innerText.slice(-700)}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page(); pg.set_default_timeout(5000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(F.as_uri()); await pg.wait_for_timeout(900)
        await pg.evaluate("()=>{NE.UI.setView('icon'); NE.UI.loadLab('vlan-basic'); NE.UI.closeModal(); NE.UI.render();}"); await pg.wait_for_timeout(400)
        d = await pg.evaluate("()=>NE.Net.devices.find(d=>d.type==='switch').id")
        cables0 = await pg.evaluate("()=>NE.Net.cables.length")
        await pg.locator(f'#cards .card[data-id="{d}"] .head').dblclick(); await pg.wait_for_timeout(450)
        chk('双击交换机进命令行', await pg.evaluate("()=>document.getElementById('term').classList.contains('open')"))
        T = lambda c: pg.evaluate(TYPE, c)
        for c in ['system-view', 'vlan 99', 'quit', 'return']: await T(c)
        await T('save'); out = await T('y'); out = await T('')
        chk('save 落盘（回显成功）', 'successfully' in out.lower() or 'Save the configuration' in out, out[-120:])
        for c in ['system-view', 'vlan 77', 'quit', 'return']: await T(c)
        out = await T('reboot'); chk('有未保存改动 → 屏上出保存提示', 'Warning: All the configuration will be saved' in out, out[-160:])
        out = await T('n'); chk('答 n → 屏上出 System will reboot', 'System will reboot! Continue ? [y/n]:' in out, out[-100:])
        out = await T('y'); chk('答 y → 重启回显', 'rebooting' in out, out[-120:])
        cfg = await pg.evaluate("(id)=>NE.runningConfig(NE.Net.devices.find(x=>x.id===id)).join('\\n')", d)
        vl = ' '.join(l for l in cfg.split('\n') if l.startswith('vlan'))
        chk('重启后 vlan 99 保留、未保存的 vlan 77 丢失', '99' in vl and '77' not in vl, vl)
        chk('重启后连线不断', await pg.evaluate("()=>NE.Net.cables.length") == cables0)
        out = await T('display current-configuration'); chk('重启后命令行照常可用', 'sysname' in out, out[-80:])
        # 重启后再编辑并保存 → 再重启保留
        for c in ['system-view', 'vlan 55', 'quit', 'return']: await T(c)
        await T('save'); await T('y'); await T('')
        out = await T('reboot'); chk('已保存后 reboot 直接确认（无保存提示）', 'System will reboot' in out and 'Warning' not in out.split('reboot')[-1], out[-120:])
        await T('y')
        cfg = await pg.evaluate("(id)=>NE.runningConfig(NE.Net.devices.find(x=>x.id===id)).join('\\n')", d)
        vl = ' '.join(l for l in cfg.split('\n') if l.startswith('vlan'))
        chk('重启后编辑并保存 → 再重启 vlan 55 保留', '55' in vl and '99' in vl, vl)
        out = await T('display saved-configuration'); chk('display saved-configuration 含 vlan 55', '55' in out, out[-120:])
        exp = await pg.evaluate("()=>NE.Import.buildText({time:'T'})")
        chk('导出含保存后的配置', 'vlan batch' in exp and '55' in exp)
        # 左侧命令行入口仍可用
        ok = await pg.evaluate("()=>{NE.UI.setTermOpen&&NE.UI.setTermOpen(false); const b=document.getElementById('btnTerm'); if(!b) return 'noentry'; b.click(); return document.getElementById('term').classList.contains('open')}")
        chk('左侧命令行入口仍可用', ok is True, ok)
        chk('无页面错误', not errs, errs[:2])
        await b.close()
    for k, v in R.items(): print(v[:2], k, v[2:] if v.startswith('✘') else '')
    print(f'重启与保存浏览器路径：{len(R) - len(bad)}/{len(R)}')
    raise SystemExit(1 if bad else 0)
asyncio.run(main())
