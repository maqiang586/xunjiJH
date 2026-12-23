/* 扩展命令：配置记进 running-config，并能导出→导入还原 */
const { JSDOM, VirtualConsole } = require('jsdom');const fs=require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname+'/../dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),url:'https://x.test/'});
const w=dom.window;
setTimeout(()=>{const NE=w.NE,N=NE.Net;NE.UI.clearAll();
 const hw=N.addDevice('AR6121',0,0), h3=N.addDevice('S5130',200,0), ci=N.addDevice('ISR4331',400,0); w.NEX_CISCO.init(ci);
 const X=(d,c)=>{const o=NE.execute(d,c);for(let k=0;k<3&&d.cisco&&d.cisco.pending;k++)NE.execute(d,'');return (o.lines||[]).join('\n');};
 const S={hw:['system-view','sysname HW1','traffic classifier c1 operator or','if-match acl 3001','quit','traffic behavior b1','car cir 2048','quit','traffic policy p1','classifier c1 behavior b1','quit','ip vpn-instance A','ipv4-family','route-distinguisher 100:1','quit','quit','interface GigabitEthernet0/0/1','traffic-policy p1 inbound','qos car inbound cir 4096','quit','ssh server port 2222','return'],
  h3:['system-view','sysname H3C1','qos policy p1','classifier c1 behavior b1','quit','interface GigabitEthernet1/0/1','mac-address max-mac-count 10','qos apply policy p1 inbound','quit','ssh server port 2222','return'],
  ci:['enable','configure terminal','hostname CI1','class-map match-any CM','match protocol http','exit','policy-map PM','class CM','police 1000000','exit','exit','interface GigabitEthernet0/0/1','service-policy output PM','ip tcp adjust-mss 1360','exit','ip name-server 8.8.8.8','key chain K1','key 1','key-string abc','end']};
 const devs={hw,h3,ci}; const before={};
 for(const k in S){S[k].forEach(c=>{const o=X(devs[k],c); if(/Error|% (Unrecog|Invalid|Incomp)/.test(o)) console.log('FAIL',k,c,o)});}
 const rc=d=>(w.NEX_CISCO.isCisco(d)?w.NEX_CISCO.runningConfig(d):NE.runningConfig(d)).join('\n');
 for(const k in devs) before[k]=rc(devs[k]);
 const T=NE.Import.buildText(); NE.UI.clearAll(); const r=NE.Import.applyConfigText(T);
 const by=h=>N.devices.find(d=>d.hostname===h);
 let same=0; for(const k in devs){const d=by(devs[k].hostname); const a=rc(d); const eq=a===before[k]; same+=eq; if(!eq){console.log('DIFF',k); const A=before[k].split('\n'),B=a.split('\n'); console.log(' 少了:',A.filter(l=>!B.includes(l)).slice(0,8)); console.log(' 多了:',B.filter(l=>!A.includes(l)).slice(0,8));}}
 console.log('导入消息:',r.message); console.log('往返一致',same+'/3');
 console.log(before.hw.split('\n').filter(l=>/traffic|vpn|qos|ssh|classifier|car/.test(l)).join(' | '));
 console.log(before.ci.split('\n').filter(l=>/class|policy|police|mss|name-server|key/.test(l)).join(' | '));
 process.exit(0)},1200);
