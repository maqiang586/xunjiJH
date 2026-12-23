const { JSDOM, VirtualConsole } = require('jsdom');const fs=require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname+'/../dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),url:'https://x.test/'});
const w=dom.window; setTimeout(()=>{const NE=w.NE;NE.UI.clearAll();const d=NE.Net.addDevice('S5130',0,0);
 const X=c=>(NE.execute(d,c).lines||[]).join(' / ');
 ['system-view','undo vlan 1','display ospf peer','interface Vlan-interface99','quit','ospf 1','quit','acl number 3999','quit','interface GigabitEthernet1/0/1','packet-filter 3888 inbound'].forEach(c=>console.log(c,'=>',X(c).slice(0,120)));
 process.exit(0)},1200);
