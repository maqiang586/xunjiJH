const { JSDOM, VirtualConsole } = require('jsdom');const fs=require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname+'/../dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),url:'https://x.test/'});
const w=dom.window;
setTimeout(()=>{const NE=w.NE,N=NE.Net;
 for (const [ka,kb,cfgA,cfgB,dbg] of [
  ['AR6121','AR6121',['system-view','interface GigabitEthernet0/0/0','ip address 10.1.1.1 24','quit','ospf 1 router-id 1.1.1.1','area 0','network 10.1.1.0 0.0.0.255','return'],['system-view','interface GigabitEthernet0/0/0','ip address 10.1.1.2 24','quit','ospf 1 router-id 2.2.2.2','area 0','network 10.1.1.0 0.0.0.255','return'],['debugging ospf event','terminal monitor','terminal debugging']],
  ['ISR4331','ISR4331',['enable','configure terminal','interface GigabitEthernet0/0/0','ip address 10.1.1.1 255.255.255.0','no shutdown','exit','router ospf 1','router-id 1.1.1.1','network 10.1.1.0 0.0.0.255 area 0','end'],['enable','configure terminal','interface GigabitEthernet0/0/0','ip address 10.1.1.2 255.255.255.0','no shutdown','exit','router ospf 1','router-id 2.2.2.2','network 10.1.1.0 0.0.0.255 area 0','end'],['debug ip ospf adj']],
  ['S5130','S5130',['system-view','interface GigabitEthernet1/0/1','port link-mode route','ip address 10.1.1.1 24','quit','ospf 1 router-id 1.1.1.1','area 0','network 10.1.1.0 0.0.0.255','return'],['system-view','interface GigabitEthernet1/0/1','port link-mode route','ip address 10.1.1.2 24','quit','ospf 1 router-id 2.2.2.2','area 0','network 10.1.1.0 0.0.0.255','return'],['debugging ospf event','terminal monitor','terminal debugging']]]) {
  NE.UI.clearAll(); const A=N.addDevice(ka,0,0),B=N.addDevice(kb,0,0); [A,B].forEach(d=>{if(w.NEX_CISCO.isCisco(d))w.NEX_CISCO.init(d)}); N.addCable(A,A.ports[0],B,B.ports[0]);
  const X=(d,c)=>{const o=NE.execute(d,c);for(let k=0;k<3&&d.cisco&&d.cisco.pending;k++)NE.execute(d,'');return o.lines||[];};
  cfgA.forEach(c=>X(A,c)); if(ka==='ISR4331')X(A,'enable'); dbg.forEach(c=>X(A,c)); let outB=[]; cfgB.forEach(c=>{outB=outB.concat(X(B,c))});
  const nextA=X(A, ka==='ISR4331'?'show clock':'display clock');
  console.log('==',ka,'B:', outB.filter(l=>/%OSPF|NBR_CH/.test(l)).slice(0,2).join(' || '));
  console.log('   A queued:', nextA.filter(l=>/OSPF|ADJ|NBR|RMDEBUG/.test(l)).length, nextA.slice(0,3).join(' || ').slice(0,300));
 }
 process.exit(0)},1200);
