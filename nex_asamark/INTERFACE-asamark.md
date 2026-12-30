# INTERFACE · NEX_ASAMARK 配置保存 / 版本标记清单（2026-12-30 第 1 批）· 小哈

## 入口
| 入口 | 作用 |
|---|---|
| `require('nex_asamark/asamark.js')`（浏览器里是全局 `NEX_ASAMARK`） | 纯函数库，不依赖 UI、不改输入 |
| `NEX_ASAMARK.inspect(text)` | 单台配置 → `{ family, status, version, saved, checksum, markers, unrecognized, malformed, issues, summary }` |
| `NEX_ASAMARK.inspectFile(text)` | 模拟器导出的多设备文本（表头与 cfg_io.js 相同：「设备：名（型号）」）→ `{ devices:[{ name, model, result }] }` |
| `NEX_ASAMARK.scan(text)` | 只扫标记，不判问题 |
| `NEX_ASAMARK.sameChecksum(a, b)` | 两段输出的 Cryptochecksum 规范化后是否相同 |
| `NEX_ASAMARK.table(result)` | 报告用的扁平行（顺序、行号、类型、规范化值、原始行） |
| `node nex_asamark/live_inventory.js <网络设备模拟器.html> [--out 目录] [--name 名]` | 在页面里取模拟器真实输出（ASA / ISR4331 / C9300 / 华为 AR）列清单，并用既有 R8 自检 `NE.CfgCheck` 跑同一批样例做对照；退出码 0 / 2 |
| `node nex_asamark/selftest/selftest.js [网络设备模拟器.html]` | 自测；不给页面只跑离线部分 |

## 标记类型（只取既有上下文里出现过的写法，来源写在 `KNOWN[].src`）
| 类型 | 家族 | 匹配 | 规范化值 | 一份里只应一次 |
|---|---|---|---|---|
| asa.saved | ASA | `: Saved` | `Saved` | 是 |
| asa.serial | ASA | `: Serial Number: …` | 冒号后原文 | 是 |
| asa.hardware | ASA | `: Hardware: …` | 冒号后原文（空白合并） | 是 |
| asa.version | ASA | `ASA Version N.N(N)[后缀] [<context>/<system>]` | `9.16(4)`，另给 parts{major, minor, maint, suffix, mode} | 是 |
| asa.checksum | ASA | `Cryptochecksum:` 加 32 位十六进制（可分 4 组带空格） | 去空格小写 32 位 | 是 |
| asa.end | ASA | `: end` | `end` | 是 |
| ios.building | IOS | `Building configuration...` | 原文 | 是（ASA 的 write memory 回显也有，不单独判 IOS） |
| ios.current | IOS | `Current configuration : N bytes` | `N bytes` | 是 |
| ios.lastchange / ios.nvram | IOS | `! Last configuration change at …` / `! NVRAM config last updated at …` | at 后原文（时间格式既有上下文未定义，不解析） | 是 |
| ios.version | IOS | 顶格 `version N.N`（缩进的如 router rip 下 version 2 不算） | `17.9` | 是 |
| boot.start / boot.end | IOS | `boot-start-marker` / `boot-end-marker` | — | 是 |
| boot.config / boot.system | IOS | `boot config X` / `boot system X` | X | 否 |
| unrecognized.pix / fwsm / asdm / written | — | `PIX Version`、`FWSM Version`、`asdm image`、`: Written by` | **unknown**（既有上下文没出现，只原样登记，不解析） | — |

## 问题代码
`NO_MARKERS`（没有标记 / 只有通用行，家族与版本 unknown）、`MISSING`（家族必需标记缺失：ASA = saved / version / checksum / end，IOS = building / version / end；版本缺失记 missing，不推断）、`DUPLICATE`（同值重复）、`CONFLICT`（只应一次的标记出现多次且值不同）、`FAMILY_CONFLICT`（ASA 与 IOS 强标记混在一份）、`ORDER`（家族内先后不对）、`POSITION`（首行 / 末行标记不在首尾）、`UNPAIRED`（boot 标记不成对或倒序）、`OUTSIDE_BOOT_BLOCK`（boot config / system 在标记块外，info）、`MALFORMED`（像标记但格式不对）、`UNRECOGNIZED`（上述未登记的标记，info）、`SIMULATED`（序列号写明是模拟值，info）。
`version.status`：ok / missing / malformed / conflict / unknown；`status`：ok / warn / error / unknown。

## 依赖
`asamark.js` 无依赖；`live_inventory.js` 与自测实测部分需 Node ≥ 18 + jsdom。
