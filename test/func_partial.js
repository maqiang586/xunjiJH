/* 「部分支持」功能实测：ACL 端口号、ICMP、syslog、SNMP、NTP 是否真的生效 */
const { JSDOM, VirtualConsole } = require('jsdom');const fs=require('fs');
const dom = new JSDOM(fs.readFileSync(__dirname+'/../dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),url:'https://x.test/'});
const w=dom.window;
setTimeout(()=>{const NE=w.NE, N=NE.Net; const out={};
 function lab(rkey, rports, aclCmds, h3c){
  NE.UI.clearAll();
  const pc=N.addDevice('PC',0,0), sv=N.addDevice('Server',0,0), r=N.addDevice(rkey,0,0);
  if(w.NEX_CISCO&&w.NEX_CISCO.isCisco(r))w.NEX_CISCO.init(r);
  N.addCable(pc,pc.ports[0],r,r.ports[rports[0]]); N.addCable(sv,sv.ports[0],r,r.ports[rports[1]]);
  const X=(d,c)=>{const o=NE.execute(d,c);for(let k=0;k<3&&d.cisco&&d.cisco.pending;k++)NE.execute(d,'');return (o.lines||[]).join('\n');};
  X(pc,'ip 192.168.1.10 255.255.255.0 192.168.1.1'); X(sv,'ip 10.0.0.10 255.255.255.0 10.0.0.1');
  aclCmds.forEach(c=>X(r,c));
  return {pc,sv,r,X};
 }
 const cases=[
  ['华为','AR6121',[0,1],['system-view','interface GigabitEthernet0/0/0','ip address 192.168.1.1 24','quit','interface GigabitEthernet0/0/1','ip address 10.0.0.1 24','quit','acl 3000','rule 10 deny tcp destination-port eq 80','rule 20 permit ip','quit','interface GigabitEthernet0/0/0','traffic-filter inbound acl 3000','return']],
  ['H3C','S5130',[0,1],['system-view','interface GigabitEthernet1/0/1','port link-mode route','ip address 192.168.1.1 24','quit','interface GigabitEthernet1/0/2','port link-mode route','ip address 10.0.0.1 24','quit','acl advanced 3000','rule 10 deny tcp destination-port eq 80','rule 20 permit ip','quit','interface GigabitEthernet1/0/1','packet-filter 3000 inbound','return']],
  ['思科','ISR4331',[0,1],['enable','configure terminal','access-list 100 deny tcp any any eq 80','access-list 100 permit ip any any','interface GigabitEthernet0/0/0','ip address 192.168.1.1 255.255.255.0','no shutdown','ip access-group 100 in','exit','interface GigabitEthernet0/0/1','ip address 10.0.0.1 255.255.255.0','no shutdown','end']]
 ];
 for(const [v,k,p,cmds] of cases){
  const {pc,sv,r,X}=lab(k,p,cmds);
  const ping=X(pc,'ping 10.0.0.10'); const http=X(pc,'http get 10.0.0.10');
  out[v+' ACL 端口号']={ping通:/Reply|bytes from|来自|TTL|ttl/i.test(ping)&&!/timeout|超时|unreachable|不可达/i.test(ping), http被拒:!/200|OK/.test(http)||/拒绝|denied|deny|blocked|超时|失败/i.test(http), http回显:http.split('\n').slice(0,2).join(' | ')};
 }
 const mg=[
  ['华为','AR6121',[0,1],['system-view','interface GigabitEthernet0/0/1','ip address 10.0.0.1 24','quit','info-center loghost 10.0.0.10','snmp-agent','snmp-agent community read public','snmp-agent sys-info version v2c','ntp-service unicast-server 10.0.0.10','sysname R1','return'],'display ntp-service status'],
  ['H3C','S5130',[0,1],['system-view','interface GigabitEthernet1/0/2','port link-mode route','ip address 10.0.0.1 24','quit','info-center loghost 10.0.0.10','snmp-agent','snmp-agent community read public','snmp-agent sys-info version v2c','ntp-service enable','ntp-service unicast-server 10.0.0.10','sysname R1','return'],'display ntp-service status'],
  ['思科','ISR4331',[0,1],['enable','configure terminal','interface GigabitEthernet0/0/1','ip address 10.0.0.1 255.255.255.0','no shutdown','exit','logging host 10.0.0.10','snmp-server community public RO','ntp server 10.0.0.10','hostname R1','end'],'show ntp status']
 ];
 for(const [v,k,p,cmds,ntpc] of mg){
  const {pc,sv,r,X}=lab(k,p,cmds);
  const sl=X(sv,'display syslog'), sn=X(sv,'snmpwalk -v 2c -c public 10.0.0.1'), nt=X(r,ntpc);
  out[v+' 网管']={syslog收到:!/还没收到/.test(sl), syslog首行:sl.split('\n')[0].slice(0,80), snmp通:/sysDescr|STRING/.test(sn), snmp首行:sn.split('\n')[0].slice(0,80), ntp:nt.split('\n').slice(0,2).join(' | ').slice(0,100)};
 }
 // LACP / PAgP 协商：两台思科交换机两根线，按模式组合看能不能 ping 通、show etherchannel 标志
 const combos=[['active','active',true],['active','passive',true],['passive','passive',false],['desirable','auto',true],['auto','auto',false],['on','on',true],['on','active',false]];
 const lacp={};
 for(const [ma,mb,exp] of combos){
  NE.UI.clearAll(); const A=N.addDevice('C9300',0,0), B=N.addDevice('C9300',0,0); w.NEX_CISCO.init(A); w.NEX_CISCO.init(B);
  N.addCable(A,A.ports[0],B,B.ports[0]); N.addCable(A,A.ports[1],B,B.ports[1]);
  const X=(d,c)=>{const o=NE.execute(d,c);for(let k=0;k<3&&d.cisco&&d.cisco.pending;k++)NE.execute(d,'');return (o.lines||[]).join('\n');};
  [[A,ma,'10.9.9.1'],[B,mb,'10.9.9.2']].forEach(([d,m,ip])=>{['enable','configure terminal','vlan 10','exit','interface range GigabitEthernet1/0/1 - 2','switchport mode access','switchport access vlan 10','channel-group 1 mode '+m,'exit','interface Vlan10','ip address '+ip+' 255.255.255.0','no shutdown','end'].forEach(c=>X(d,c));});
  const pg=X(A,'ping 10.9.9.2'), ec=X(A,'show etherchannel summary').split('\n').filter(l=>/Po1/.test(l))[0]||'';
  const okp=/!!!|Success rate is [1-9]/.test(pg);
  lacp[ma+'/'+mb]={预期通:exp,实际通:okp,一致:exp===okp,ec:ec.trim()};
 }
 out['LACP/PAgP 协商']=lacp;
 console.log(JSON.stringify(out,null,1)); process.exit(0);
},1200);
