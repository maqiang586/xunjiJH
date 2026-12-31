/* Synthetic display vlan summary formatting regression. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const html = path.resolve(process.argv[2] || path.join(__dirname, '../dist/网络设备模拟器.html'));
const dom = new JSDOM(fs.readFileSync(html, 'utf8'), {
  runScripts: 'dangerously', pretendToBeVisual: true,
  virtualConsole: new VirtualConsole(), url: 'https://x.test/'
});
const w = dom.window, NE = w.NE, R = {}, bad = [];
function chk(name, ok, info) {
  R[name] = !!ok;
  console.log((ok ? '✔ ' : '✘ ') + name + (ok ? '' : ' ' + JSON.stringify(info).slice(0, 600)));
  if (!ok) bad.push(name);
}
function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

(async function main() {
  await wait(200);
  const d = NE.Net.addDevice('S5700', 100, 100);
  NE.execute(d, 'system-view');
  const syntheticVlanStart = 3500, syntheticVlanEnd = 3501;
  NE.execute(d, `vlan batch ${syntheticVlanStart} ${syntheticVlanEnd}`);
  NE.execute(d, 'return');
  const summary = (NE.execute(d, 'display vlan summary').lines || []).join('\n');
  chk('summary 不再把关键字当 VLAN ID', !summary.includes('The VLAN does not exist.'), summary);
  chk('静态 VLAN 计数按官方行格式', /Static VLAN: Total \d+ static VLAN\./.test(summary), summary);
  chk('连续 VLAN 范围按官方格式压缩', summary.split('\n').some((line) => line.includes(`${syntheticVlanStart} to ${syntheticVlanEnd}`)), summary);
  chk('动态 VLAN 字段按官方格式显示', /Dynamic VLAN: Total \d+ dynamic VLAN\./.test(summary), summary);
  chk('预留 VLAN 字段明确显示未模拟计数为 0', /Reserved VLAN: Total \d+ reserved VLAN\./.test(summary), summary);
  const brief = (NE.execute(d, 'display vlan').lines || []).join('\n');
  chk('无参数 display vlan 仍输出 VLAN 列表', /The total number of VLANs is : \d+/.test(brief) && brief.includes('VID  Status'), brief);
  const detail = (NE.execute(d, `display vlan ${syntheticVlanStart}`).lines || []).join('\n');
  chk('display vlan <id> 仍能查看具体 VLAN', !detail.includes('The VLAN does not exist.') && detail.includes('VID  Status'), detail);
  console.log(`display vlan summary 对照：${Object.values(R).filter(Boolean).length}/${Object.keys(R).length}`);
  dom.window.close();
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); dom.window.close(); process.exit(1); });
