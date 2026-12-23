const { JSDOM, VirtualConsole } = require('jsdom'); const fs=require('fs');
const dom=new JSDOM(fs.readFileSync(__dirname+'/../dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),url:'https://x.test/'});
const w=dom.window; const key=process.argv[2]; const cmds=process.argv.slice(3);
setTimeout(()=>{const NE=w.NE; NE.UI.clearAll(); const d=NE.Net.addDevice(key,0,0);
 for(const c of cmds){const r=NE.execute(d,c); console.log((NE.promptOf?NE.promptOf(d):'')+' '+c+'\n   '+(r.lines||[]).join('\n   '));}
process.exit(0)},1200);
