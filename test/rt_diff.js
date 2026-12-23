const { JSDOM, VirtualConsole } = require('jsdom'); const fs=require('fs');
const vc=new VirtualConsole();
const dom=new JSDOM(fs.readFileSync('/workspace/work/netsim/dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,url:'https://x.test/'});
const w=dom.window;
setTimeout(()=>{const NE=w.NE;
for(const id of ['ospf-multi','srv-dns','linux-srv','fault-arp','fault-acl','fault-nat','c-vlan','c-roas','c-ospf','c-nat-dhcp','c-asa','c-ssh']){
 NE.UI.loadLab(id);NE.UI.closeModal(); if(w.NEX.hasAnswer(id)) w.NEX.applyAnswer(id);
 const t1=NE.Import.buildText({time:'T'}); NE.UI.clearAll(); const r=NE.Import.applyConfigText(t1,{}); const t2=NE.Import.buildText({time:'T'});
 const a=t1.split('\n'),b=t2.split('\n'); const d=[];
 const sa=new Set(b), sb=new Set(a);
 a.forEach(l=>{if(!sa.has(l))d.push('- '+l)}); b.forEach(l=>{if(!sb.has(l))d.push('+ '+l)});
 const failed=(r.results||[]).reduce((x,y)=>x.concat(y.failed.map(f=>y.host+': '+f.cmd+' => '+(f.lines.filter(x=>/%|Error/.test(x)).join(' ')))),[]);
 console.log('=== '+id+'\n'+d.slice(0,14).join('\n')+'\nFAILED:'+failed.join('\n  '));
}process.exit(0)},1200);
