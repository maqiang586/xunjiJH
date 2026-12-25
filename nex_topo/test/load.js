/* 测试共用：载入基线构建页（dist，只读），再把本批新模块注入同一页面运行；不改仓库任何文件。 */
const { JSDOM, VirtualConsole } = require(__dirname + '/../../test/node_modules/jsdom'); const fs = require('fs');
module.exports = function (mods, cb) {
  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
  const dom = new JSDOM(fs.readFileSync(__dirname + '/../../dist/网络设备模拟器.html', 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: 'https://x.test/' });
  setTimeout(() => {
    const w = dom.window;
    for (const m of mods) w.eval(fs.readFileSync(__dirname + '/../' + m, 'utf8'));
    cb(w, errs);
  }, 1500);
};
