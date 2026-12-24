/* 左侧栏 / 图标模式 / 分区框 冒烟测试（jsdom） */
const { JSDOM, VirtualConsole } = require('jsdom');const fs=require('fs');
const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{const m=String(e.message||e);if(!/matchMedia|navigation/.test(m))errs.push(m);});vc.on('error',e=>errs.push(String(e)));
const dom = new JSDOM(fs.readFileSync(__dirname+'/../dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,url:'https://x.test/'});
const w=dom.window, d=w.document; const R={};
setTimeout(()=>{const NE=w.NE, UI=NE.UI;
 const side=d.getElementById('nexSideFn');
 R['侧栏已建']=!!side;
 R['侧栏按钮']=side?[...side.querySelectorAll('button')].map(b=>b.textContent.trim().replace(/\s+/g,' ')).join(' / '):'';
 R['顶栏按钮剩余']=[...d.querySelectorAll('.tb-actions button')].filter(b=>b.offsetParent!==null||true).length+'（tb-actions 已隐藏）';
 R['三入口']=['troubleshoot','cfgcheck','packetanim'].map(id=>!!d.getElementById('nexTool-'+id)).join(',');
 // 图标模式
 UI.setView('icon'); const first=NE.Net.devices[0];
 R['默认显示']=UI.view; R['图标卡片数']=d.querySelectorAll('#cards .card.icon').length+'/'+NE.Net.devices.length;
 UI.toggleOpen(first); R['点开后面板端口数']=d.querySelectorAll('#cards .card.opened .port').length;
 UI.toggleOpen(first); R['收起后图标数']=d.querySelectorAll('#cards .card.icon').length;
 R['连线数']=d.querySelectorAll('#wires .wire').length+'/'+NE.Net.cables.length;
 UI.setView('panel'); R['面板模式端口数']=d.querySelectorAll('#cards .port').length; UI.setView('icon');
 // 分区框：加、保存、导出导入
 const z=w.NEX_ZONES.add('核心区'); R['分区框']=d.querySelectorAll('#zones .zone').length;
 const txt=w.NEX_CFGIO? '' : ''; UI.persist(); const saved=JSON.parse(w.localStorage.getItem(UI.LS_KEY)); R['自动保存含分区框']=(saved.zones||[]).length;
 const T=NE.Import.buildText(); R['导出含@zone']=/@zone .*核心区/.test(T); UI.clearAll(); NE.Import.applyConfigText(T); R['导入后分区框']=(NE.Net.zones||[]).map(z=>z.name).join(',');
 // 模块注册
 let opened=null; w.NEX_SIDE.register('cfgcheck',{title:'配置体检',open:(c)=>{opened=c;}}); d.getElementById('nexTool-cfgcheck').click();
 R['入口调用模块']=!!opened && Array.isArray(opened.devices) && typeof opened.exec==='function';
 R['页面错误']=errs.slice(0,3).join(' | ')||'无';
 console.log(JSON.stringify(R,null,1)); process.exit(0);
},1500);
