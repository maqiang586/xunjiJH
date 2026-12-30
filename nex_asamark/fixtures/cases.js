/* NEX_ASAMARK 样例：齐全 / 缺失 / 重复 / 冲突 / 畸形 / 顺序 / 位置 / 不成对 / 未识别 / 家族冲突。
 * ASA 齐全样例取自模拟器 hark_cisco.js 生成的头尾写法（ASA Version 9.16(4)、模拟序列号）；IOS 取 version 17.9 与 boot 标记写法。
 * expect：family、version.status、必须出现的问题代码 codes、不该出现的 not。 */
'use strict';
const ASA_OK = [': Saved', ':', ': Serial Number: JAD2147ABCD（模拟）', ': Hardware:   ASA5506, 4096 MB RAM, CPU Atom C2000 series 1250 MHz, 1 CPU (4 cores)', ':', 'ASA Version 9.16(4)', '!', 'hostname FW1', 'interface GigabitEthernet1/1', ' nameif outside', ' security-level 0', '!', 'Cryptochecksum:3f1c9a2b7d04e5c19a6b2f8011d3c7e4', ': end'];
const IOS_OK = ['Building configuration...', '', 'Current configuration : 1234 bytes', '!', 'version 17.9', 'service timestamps debug datetime msec', '!', 'hostname R1', '!', 'boot-start-marker', 'boot config flash:r1.cfg', 'boot-end-marker', '!', 'router rip', ' version 2', '!', 'end'];
const j = (a) => a.join('\n');
module.exports = [
  { id: 'A1', family: 'asa', desc: 'ASA 齐全（模拟器写法）', text: j(ASA_OK), expect: { family: 'asa', version: 'ok', value: '9.16(4)', codes: ['SIMULATED'], not: ['MISSING', 'DUPLICATE', 'CONFLICT', 'ORDER', 'POSITION', 'MALFORMED'] } },
  { id: 'A2', family: 'asa', desc: '没有任何标记（只有配置行）', text: j(['hostname FW1', 'interface GigabitEthernet1/1', ' nameif outside']), expect: { family: 'unknown', version: 'unknown', codes: ['NO_MARKERS'], not: ['MISSING'] } },
  { id: 'A3', family: 'asa', desc: '缺 ASA Version 行', text: j(ASA_OK.filter((l) => !/^ASA Version/.test(l))), expect: { family: 'asa', version: 'missing', codes: ['MISSING'] } },
  { id: 'A4', family: 'asa', desc: '缺 : Saved 与 Cryptochecksum', text: j(ASA_OK.filter((l) => l !== ': Saved' && !/^Cryptochecksum/.test(l))), expect: { family: 'asa', version: 'ok', codes: ['MISSING'] } },
  { id: 'A5', family: 'asa', desc: 'ASA Version 重复两次（值相同）', text: j(ASA_OK.slice(0, 6).concat(['ASA Version 9.16(4)'], ASA_OK.slice(6))), expect: { family: 'asa', version: 'ok', codes: ['DUPLICATE'], not: ['CONFLICT'] } },
  { id: 'A6', family: 'asa', desc: 'ASA Version 两次且不同（冲突）', text: j(ASA_OK.slice(0, 6).concat(['ASA Version 9.12(2)'], ASA_OK.slice(6))), expect: { family: 'asa', version: 'conflict', codes: ['CONFLICT'] } },
  { id: 'A7', family: 'asa', desc: '两个不同的 Cryptochecksum', text: j(ASA_OK.slice(0, -1).concat(['Cryptochecksum:00000000111111112222222233333333', ': end'])), expect: { family: 'asa', version: 'ok', codes: ['CONFLICT'] } },
  { id: 'A8', family: 'asa', desc: '畸形：版本号没数字、校验和位数不对、:Saved 少空格', text: j([':Saved', 'ASA Version', 'hostname FW1', 'Cryptochecksum:3f1c9a2b', ': end']), expect: { family: 'asa', version: 'malformed', codes: ['MALFORMED', 'MISSING'] } },
  { id: 'A9', family: 'asa', desc: '畸形：版本号写成 9.16.4（不是 9.16(4)）', text: j([': Saved', 'ASA Version 9.16.4', 'hostname FW1', ': end']), expect: { family: 'asa', version: 'malformed', codes: ['MALFORMED'] } },
  { id: 'A10', family: 'asa', desc: '顺序：Cryptochecksum 跑到 ASA Version 前面；: Saved 不在第一行', text: j(['hostname FW1', ': Saved', 'Cryptochecksum:3f1c9a2b7d04e5c19a6b2f8011d3c7e4', 'ASA Version 9.16(4)', ': end']), expect: { family: 'asa', version: 'ok', codes: ['ORDER', 'POSITION'] } },
  { id: 'A11', family: 'asa', desc: ': end 后面还有内容', text: j(ASA_OK.concat(['hostname X'])), expect: { family: 'asa', version: 'ok', codes: ['POSITION'] } },
  { id: 'A12', family: 'asa', desc: 'write memory 回显（校验和 4 组带空格）', text: j(['Building configuration...', 'Cryptochecksum: 3f1c9a2b 7d04e5c1 9a6b2f80 11d3c7e4', '', '2846 bytes copied in 0.210 secs', '[OK]']), expect: { family: 'asa', version: 'missing', value: null, codes: ['MISSING'], checksum: '3f1c9a2b7d04e5c19a6b2f8011d3c7e4' } },
  { id: 'A13', family: 'asa', desc: '上下文没出现过的标记：PIX / FWSM 版本、asdm image、: Written', text: j([': Saved', ': Written by enable_15 at 10:00:00 UTC', 'PIX Version 8.0(4)', 'FWSM Version 4.1(2)', 'asdm image disk0:/asdm.bin', 'hostname FW1', ': end']), expect: { family: 'asa', version: 'missing', codes: ['UNRECOGNIZED', 'MISSING'], unrec: 4 } },
  { id: 'A14', family: 'asa', desc: '家族冲突：ASA 标记里混进 IOS 的 version / Building configuration', text: j(ASA_OK.slice(0, 6).concat(['version 17.9'], ASA_OK.slice(6))), expect: { family: 'conflict', version: 'unknown', codes: ['FAMILY_CONFLICT'] } },
  { id: 'I1', family: 'ios', desc: 'IOS 齐全（含 boot 标记；router rip 下的缩进 version 2 不算）', text: j(IOS_OK), expect: { family: 'ios', version: 'ok', value: '17.9', not: ['MISSING', 'DUPLICATE', 'CONFLICT', 'UNPAIRED', 'MALFORMED', 'ORDER', 'POSITION'] } },
  { id: 'I2', family: 'ios', desc: 'boot-start-marker 没有 boot-end-marker', text: j(IOS_OK.filter((l) => l !== 'boot-end-marker')), expect: { family: 'ios', version: 'ok', codes: ['UNPAIRED'] } },
  { id: 'I3', family: 'ios', desc: 'boot system 写在 boot 标记块外（upgrade_judge 的写法）', text: j(IOS_OK.slice(0, 13).concat(['boot system flash:c2900-universalk9-mz.SPA.157-3.M8.bin'], IOS_OK.slice(13))), expect: { family: 'ios', version: 'ok', codes: ['OUTSIDE_BOOT_BLOCK'] } },
  { id: 'I4', family: 'ios', desc: 'IOS 两个不同的 version 行', text: j(IOS_OK.slice(0, 5).concat(['version 15.7'], IOS_OK.slice(5))), expect: { family: 'ios', version: 'conflict', codes: ['CONFLICT'] } },
  { id: 'I5', family: 'ios', desc: '只有 boot 标记和 end（判断不出家族）', text: j(['boot-start-marker', 'boot config flash:x.cfg', 'boot-end-marker', 'end']), expect: { family: 'unknown', version: 'unknown', codes: ['NO_MARKERS'] } },
  { id: 'I6', family: 'ios', desc: 'Last configuration change / NVRAM 行原样保留', text: j(['Building configuration...', '', 'Current configuration : 99 bytes', '! Last configuration change at 10:00:00 UTC Wed Dec 30 2026', '! NVRAM config last updated at 10:01:00 UTC Wed Dec 30 2026', 'version 17.9', 'end']), expect: { family: 'ios', version: 'ok', not: ['MALFORMED', 'ORDER'] } }
];
