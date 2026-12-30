/* NEX_BADINPUT 样例：以 base_export.txt（模拟器导出：FW1 ASA5506-X、R1 ISR4331/K9、SW1 S5700，带 @topology）为底，做确定性变形。
 * covered：本对话既有批次已经覆盖的同类情形（写明出处），本批只作对照；其余为本批新增。
 * expect：badinput.classify 必须给出的代码 codes、不该给出的 not。 */
'use strict';
const fs = require('fs'), path = require('path');
const BASE = fs.readFileSync(path.join(__dirname, 'base_export.txt'), 'utf8');
function prng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const lines = BASE.split('\n');
const idx = (re) => lines.findIndex((l) => re.test(l));
const withLines = (f) => { const L = lines.slice(); f(L); return L.join('\n'); };
const binary = (() => { const r = prng(7); let s = ''; for (let i = 0; i < 2048; i++) s += String.fromCharCode(Math.floor(r() * 256)); return s; })();
module.exports = [
  { id: 'B0', desc: '正常导出（对照基准）', text: BASE, expect: { codes: [], not: ['EMPTY', 'BOM', 'MIXED_EOL', 'NUL', 'BINARY_LIKE', 'TRUNCATED_BLOCK', 'TRAILING_GARBAGE', 'DUP_HEADER'] } },
  { id: 'C1', covered: 'nb_ioverify E-B1、nb_errmsg UI-06（导入空配置）、asamark 空输入', desc: '空字符串', text: '', expect: { codes: ['EMPTY'] } },
  { id: 'C2', covered: 'nb_ioverify E-A2（内容为 undefined，拓扑导入）', desc: 'null', text: null, expect: { codes: ['EMPTY'] } },
  { id: 'C3', covered: 'nb_ioverify E-B2、nb_errmsg UI-07（无表头纯命令）', desc: '没有表头的纯命令', text: 'sysname X\ninterface GigabitEthernet0/0/1\n ip address 1.1.1.1 24\n', expect: { codes: [] } },
  { id: 'C4', covered: 'nb_ioverify E-B6（@topology 缺 @end）', desc: '@topology 段缺 @end', text: BASE.replace('@end\n', ''), expect: { codes: [] } },
  { id: 'N1', desc: '只有空白（空格、Tab、换行）', text: '   \n\t\n  \r\n', expect: { codes: ['WHITESPACE_ONLY'] } },
  { id: 'N2', desc: '只有一个 BOM', text: '\ufeff', expect: { codes: ['BOM', 'ONLY_BOM'] } },
  { id: 'N3', desc: '开头带 BOM 的正常导出', text: '\ufeff' + BASE, expect: { codes: ['BOM'], not: ['MIXED_EOL'] } },
  { id: 'N4', desc: '全部 CRLF 换行（Windows 记事本另存）', text: BASE.replace(/\n/g, '\r\n'), expect: { codes: [], not: ['MIXED_EOL', 'CR_ONLY'] } },
  { id: 'N5', desc: '只用 CR 换行（老 Mac）', text: BASE.replace(/\n/g, '\r'), expect: { codes: ['CR_ONLY'] } },
  { id: 'N6', desc: 'CRLF / LF / CR 混用', text: lines.map((l, i) => l + (i % 3 === 0 ? '\r\n' : i % 3 === 1 ? '\n' : '\r')).join(''), expect: { codes: ['MIXED_EOL'] } },
  { id: 'N7', desc: '命令行中间夹 NUL', text: BASE.replace('hostname R1', 'host\u0000name R1'), expect: { codes: ['NUL'] } },
  { id: 'N8', desc: '控制字符与 ANSI 颜色转义（从终端复制）', text: BASE.replace('sysname SW1', '\u001b[32msysname SW1\u001b[0m').replace('hostname FW1', 'hostname FW1\u0007'), expect: { codes: ['CONTROL'] } },
  { id: 'N9', desc: '二进制样内容（2 KB 伪随机字节）', text: binary, expect: { codes: ['BINARY_LIKE'], not: ['UNBALANCED_QUOTE', 'TRAILING_GARBAGE'] } },
  { id: 'N10', desc: '解码失败留下的替换字符 U+FFFD', text: BASE.replace('nameif inside', 'nameif ins\ufffd\ufffde'), expect: { codes: ['REPLACEMENT'] } },
  { id: 'N11', desc: '截断在行中间（文件只下载了一部分）', text: BASE.slice(0, BASE.indexOf('interface GigabitEthernet0/0/1', BASE.indexOf('R1（')) + 19), expect: { codes: ['TRUNCATED_LINE'] } },
  { id: 'N12', desc: '截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了', text: lines.slice(0, idx(/^Cryptochecksum/)).join('\n') + '\n', expect: { codes: ['TRUNCATED_BLOCK'] } },
  { id: 'N13', desc: '表头之后什么都没有（导出写到一半）', text: BASE + '\n==================================================================\n设备：SW9（S5700-28C-EI）\n==================================================================\n', expect: { codes: ['TRUNCATED_BLOCK'] } },
  { id: 'N14', desc: '超长行（description 10 万字符）', text: BASE.replace('description "uplink to FW1"', 'description ' + 'x'.repeat(100000)), expect: { codes: ['LONG_LINE'] } },
  { id: 'N15', desc: '很多行（R1 段追加 25000 行重复命令）', text: withLines((L) => { const at = idx(/^hostname R1/); const extra = []; for (let i = 0; i < 25000; i++) extra.push('ip route 10.' + (i % 250) + '.' + (i % 200) + '.0 255.255.255.0 10.0.0.2'); L.splice(at + 1, 0, ...extra); }), expect: { codes: ['MANY_LINES'] } },
  { id: 'N16', desc: '同一台设备的表头与配置段重复出现（同型号）', text: BASE + '\n' + lines.slice(idx(/^={10,}$/) , idx(/设备：R1/) - 1).join('\n') + '\n', expect: { codes: ['DUP_HEADER'] } },
  { id: 'N17', desc: '同名设备表头型号冲突（FW1 又写成 ISR4331/K9）', text: BASE + '\n==================================================================\n设备：FW1（ISR4331/K9）\n==================================================================\nhostname FW1\nend\n', expect: { codes: ['HEADER_CONFLICT'] } },
  { id: 'N18', desc: '表头格式不全（少右括号）', text: BASE.replace('设备：SW1（S5700-28C-EI）', '设备：SW1（S5700-28C-EI'), expect: { codes: ['BROKEN_HEADER'] } },
  { id: 'N19', desc: '引号不配对（description 少右引号）', text: BASE.replace('description "uplink to FW1"', 'description "uplink to FW1'), expect: { codes: ['UNBALANCED_QUOTE'] } },
  { id: 'N20', desc: '缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进）', text: BASE.replace(' nameif inside', '\t nameif inside').replace(' security-level 100', '\tsecurity-level 100'), expect: { codes: ['MIXED_INDENT'] } },
  { id: 'N21', desc: '第一条顶格命令之前就有缩进行', text: ' ip address 9.9.9.9 255.255.255.0\nsysname X\n', expect: { codes: ['ORPHAN_INDENT'] } },
  { id: 'N22', desc: 'FW1 的 : end 之后跟垃圾行', text: BASE.replace(': end\n', ': end\nasdfgh qwerty\n!!!@@@\n'), expect: { codes: ['TRAILING_GARBAGE'] } },
  { id: 'N23', desc: ': end 之后跟模拟器的「# 备注」教学行（从终端复制 show running-config 的真实样子）', text: BASE.replace(': end\n', ': end\n# 备注：查看当前运行的配置（华为 display current-configuration）\n'), expect: { codes: ['TRAILING_NOTE'], not: ['TRAILING_GARBAGE'] } },
  { id: 'N24', desc: 'BOM + CRLF + 尾部垃圾组合', text: '\ufeff' + BASE.replace(': end\n', ': end\nJUNK\n').replace(/\n/g, '\r\n'), expect: { codes: ['BOM', 'TRAILING_GARBAGE'], not: ['MIXED_EOL'] } }
];
module.exports.BASE = BASE;
