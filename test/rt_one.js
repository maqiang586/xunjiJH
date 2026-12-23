const { JSDOM, VirtualConsole } = require('jsdom'); const fs=require('fs');
const dom=new JSDOM(fs.readFileSync(__dirname+'/../dist/网络设备模拟器.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),url:'https://x.test/'});
const w=dom.window; const id=process.argv[2];
setTimeout(()=>{const NE=w.NE;
 NE.UI.loadLab(id);NE.UI.closeModal(); if(w.NEX.hasAnswer(id)) w.NEX.applyAnswer(id);
 const t1=NE.Import.buildText({time:'T'}); NE.UI.clearAll(); const r=NE.Import.applyConfigText(t1,{}); const t2=NE.Import.buildText({time:'T'});
 fs.writeFileSync('/tmp/t1.txt',t1); fs.writeFileSync('/tmp/t2.txt',t2); console.log(r.message);
process.exit(0)},1200);
