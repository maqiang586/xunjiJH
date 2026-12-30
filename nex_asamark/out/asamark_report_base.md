# 配置保存 / 版本标记清单（实测）

- 运行时间：2026-12-30T01:16:13.146Z
- 被测页面：/workspace/work/w82/dist/网络设备模拟器.html
- write memory 回显与之后 show running-config 的 Cryptochecksum：3f1c9a2b7d04e5c19a6b2f8011d3c7e4 / 3f1c9a2b7d04e5c19a6b2f8011d3c7e4，一致

## ASA5506 show running-config（新设备）

家族 asa；状态 warn；版本 ok 9.16(4)；保存行 present；校验和 present

| 顺序 | 行号 | 类型 | 规范化值 | 原始行 |
|---|---|---|---|---|
| 1 | 1 | asa.saved | Saved | : Saved |
| 2 | 3 | asa.serial | JAD2147ABCD（模拟） | : Serial Number: JAD2147ABCD（模拟） |
| 3 | 4 | asa.hardware | ASA5506, 4096 MB RAM, CPU Atom C2000 series 1250 MHz, 1 CPU (4 cores) | : Hardware:   ASA5506, 4096 MB RAM, CPU Atom C2000 series 1250 MHz, 1 CPU (4 cores) |
| 4 | 6 | asa.version | 9.16(4) | ASA Version 9.16(4) |
| 5 | 84 | asa.checksum | 3f1c9a2b7d04e5c19a6b2f8011d3c7e4 | Cryptochecksum:3f1c9a2b7d04e5c19a6b2f8011d3c7e4 |
| 6 | 85 | asa.end | end | : end |

问题：POSITION（asa.end 应在最后一行（现在第 85 行，之后还有内容））；SIMULATED（序列号标注为模拟值：JAD2147ABCD（模拟））

## ASA5506 write memory 回显

家族 asa；状态 warn；版本 missing；保存行 missing；校验和 present

| 顺序 | 行号 | 类型 | 规范化值 | 原始行 |
|---|---|---|---|---|
| 1 | 1 | ios.building | Building configuration | Building configuration... |
| 2 | 2 | asa.checksum | 3f1c9a2b7d04e5c19a6b2f8011d3c7e4 | Cryptochecksum: 3f1c9a2b 7d04e5c1 9a6b2f80 11d3c7e4 |

问题：MISSING（缺少 asa.saved）；MISSING（缺少 asa.version（版本记为 missing，不推断））；MISSING（缺少 asa.end）

## ASA5506 show running-config（改名并保存后）

家族 asa；状态 warn；版本 ok 9.16(4)；保存行 present；校验和 present

| 顺序 | 行号 | 类型 | 规范化值 | 原始行 |
|---|---|---|---|---|
| 1 | 1 | asa.saved | Saved | : Saved |
| 2 | 3 | asa.serial | JAD2147ABCD（模拟） | : Serial Number: JAD2147ABCD（模拟） |
| 3 | 4 | asa.hardware | ASA5506, 4096 MB RAM, CPU Atom C2000 series 1250 MHz, 1 CPU (4 cores) | : Hardware:   ASA5506, 4096 MB RAM, CPU Atom C2000 series 1250 MHz, 1 CPU (4 cores) |
| 4 | 6 | asa.version | 9.16(4) | ASA Version 9.16(4) |
| 5 | 84 | asa.checksum | 3f1c9a2b7d04e5c19a6b2f8011d3c7e4 | Cryptochecksum:3f1c9a2b7d04e5c19a6b2f8011d3c7e4 |
| 6 | 85 | asa.end | end | : end |

问题：POSITION（asa.end 应在最后一行（现在第 85 行，之后还有内容））；SIMULATED（序列号标注为模拟值：JAD2147ABCD（模拟））

## ISR4331 show running-config

家族 ios；状态 warn；版本 ok 17.9；保存行 n/a；校验和 n/a

| 顺序 | 行号 | 类型 | 规范化值 | 原始行 |
|---|---|---|---|---|
| 1 | 1 | ios.building | Building configuration | Building configuration... |
| 2 | 3 | ios.current | 736 bytes | Current configuration : 736 bytes |
| 3 | 5 | ios.version | 17.9 | version 17.9 |
| 4 | 12 | boot.start | start | boot-start-marker |
| 5 | 13 | boot.end | end | boot-end-marker |
| 6 | 56 | ios.end | end | end |

问题：POSITION（ios.end 应在最后一行（现在第 56 行，之后还有内容））

## C9300 show running-config

家族 ios；状态 warn；版本 ok 17.9；保存行 n/a；校验和 n/a

| 顺序 | 行号 | 类型 | 规范化值 | 原始行 |
|---|---|---|---|---|
| 1 | 1 | ios.building | Building configuration | Building configuration... |
| 2 | 3 | ios.current | 1371 bytes | Current configuration : 1371 bytes |
| 3 | 5 | ios.version | 17.9 | version 17.9 |
| 4 | 11 | boot.start | start | boot-start-marker |
| 5 | 12 | boot.end | end | boot-end-marker |
| 6 | 94 | ios.end | end | end |

问题：POSITION（ios.end 应在最后一行（现在第 94 行，之后还有内容））

## AR6121（华为）display current-configuration（不在 ASA / IOS 范围，看是否误判）

家族 unknown；状态 unknown；版本 unknown；保存行 unknown；校验和 unknown

| 顺序 | 行号 | 类型 | 规范化值 | 原始行 |
|---|---|---|---|---|
| — | — | 无标记 | unknown | — |

问题：NO_MARKERS（没有任何保存 / 版本标记；家族与版本 unknown，不推断）

## 导出文件（多设备）

```
[
 {
  "name": null,
  "model": null,
  "family": "unknown",
  "status": "unknown",
  "version": {
   "status": "unknown",
   "value": null
  },
  "markers": 0,
  "issues": [
   "NO_MARKERS"
  ]
 },
 {
  "name": "FW1",
  "model": "ASA5506-X",
  "family": "asa",
  "status": "ok",
  "version": {
   "status": "ok",
   "value": "9.16(4)",
   "parts": {
    "major": 9,
    "minor": 16,
    "maint": 4,
    "suffix": "",
    "mode": ""
   }
  },
  "markers": 6,
  "issues": [
   "SIMULATED"
  ]
 },
 {
  "name": "Router",
  "model": "ISR4331/K9",
  "family": "ios",
  "status": "ok",
  "version": {
   "status": "ok",
   "value": "17.9"
  },
  "markers": 6,
  "issues": []
 },
 {
  "name": "Switch",
  "model": "C9300-24T",
  "family": "ios",
  "status": "ok",
  "version": {
   "status": "ok",
   "value": "17.9"
  },
  "markers": 6,
  "issues": []
 },
 {
  "name": "Router",
  "model": "AR6121E",
  "family": "unknown",
  "status": "unknown",
  "version": {
   "status": "unknown",
   "value": null
  },
  "markers": 0,
  "issues": [
   "NO_MARKERS"
  ]
 }
]
```

## 已有覆盖（R8 自检 NE.CfgCheck「结构」规则）与本批新增对照

| 样例 | 说明 | R8 判的家族 | R8 结构类提示 | 本批问题代码 | 本批版本 |
|---|---|---|---|---|---|
| A1 | ASA 齐全（模拟器写法） | asa | 无 | SIMULATED | ok 9.16(4) |
| A2 | 没有任何标记（只有配置行） | vrp | 开头应为 #；最后一行应为 return；缺 sysname | NO_MARKERS | unknown |
| A3 | 缺 ASA Version 行 | asa | 无 | MISSING、SIMULATED | missing |
| A4 | 缺 : Saved 与 Cryptochecksum | asa | 开头应为 : Saved | MISSING、SIMULATED | ok 9.16(4) |
| A5 | ASA Version 重复两次（值相同） | asa | 无 | DUPLICATE、SIMULATED | ok 9.16(4) |
| A6 | ASA Version 两次且不同（冲突） | asa | 无 | CONFLICT、SIMULATED | conflict |
| A7 | 两个不同的 Cryptochecksum | asa | 无 | CONFLICT、SIMULATED | ok 9.16(4) |
| A8 | 畸形：版本号没数字、校验和位数不对、:Saved 少空格 | asa | 开头应为 : Saved | MISSING、MALFORMED | malformed |
| A9 | 畸形：版本号写成 9.16.4（不是 9.16(4)） | asa | 无 | MISSING、MALFORMED | malformed |
| A10 | 顺序：Cryptochecksum 跑到 ASA Version 前面；: Saved 不在第一行 | asa | 开头应为 : Saved | ORDER、POSITION | ok 9.16(4) |
| A11 | : end 后面还有内容 | asa | 最后一行应为 : end | POSITION、SIMULATED | ok 9.16(4) |
| A12 | write memory 回显（校验和 4 组带空格） | ios | 最后一行应为 end | MISSING | missing |
| A13 | 上下文没出现过的标记：PIX / FWSM 版本、asdm image、: Written | asa | 无 | MISSING、UNRECOGNIZED | missing |
| A14 | 家族冲突：ASA 标记里混进 IOS 的 version / Building configuration | asa | 无 | FAMILY_CONFLICT、MISSING、SIMULATED | unknown |
| I1 | IOS 齐全（含 boot 标记；router rip 下的缩进 version 2 不算） | ios | 无 | 无 | ok 17.9 |
| I2 | boot-start-marker 没有 boot-end-marker | ios | 无 | UNPAIRED | ok 17.9 |
| I3 | boot system 写在 boot 标记块外（upgrade_judge 的写法） | ios | 无 | ORDER、OUTSIDE_BOOT_BLOCK | ok 17.9 |
| I4 | IOS 两个不同的 version 行 | ios | 无 | CONFLICT | conflict |
| I5 | 只有 boot 标记和 end（判断不出家族） | vrp | 开头应为 #；最后一行应为 return；缺 sysname | NO_MARKERS | unknown |
| I6 | Last configuration change / NVRAM 行原样保留 | ios | 无 | 无 | ok 17.9 |
