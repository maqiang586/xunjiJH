# NEX_CLI 接口说明（A 批：命令补全扩展 + 三家报错原文对照）

全部是 UMD 小模块：浏览器里挂在 `window.NEX_CLI`，Node 里 `require` 返回同一个对象。
本模块不改 xunjiJH 的任何文件，接不接入、什么时候接入由 H 决定。

## 加载顺序（浏览器）
```
cmdlib.js → cmdlib_vrp.js → cmdlib_cisco.js      （仓库已有，可选）
cli/errors.js → cli/cmdlib_h3c.js → cli/complete.js → cli/adapter_xunji.js
```
- complete.js 第一次被调用时，会自动装入 `window.CMDLIB`（含 .vrp / .cisco / .cmds）和 `NEX_CLI.cmdlibH3C`。
- 一个都没装时，也有内置的三家常用命令基础集，可以照常用。

## NEX_CLI.complete
| 函数 | 说明 |
|---|---|
| `expand(line, ctx)` | 把缩写展开成全称。成功返回 `{ ok:true, full, words, desc, negate }`；失败返回 `{ ok:false, error:{ kind, pos, word, options?, range, noIf } }`。kind 取值：unrecognized \| ambiguous \| incomplete \| wrong \| toomany（与真机判法一致，见 HANDOFF 第 3 节）。pos 是出错词在 line 里的字符位置。 |
| `complete(line, ctx, opts?)` | Tab 补全。返回 `{ line, status, candidates:[{word,desc}], index?, error? }`，status 取值：unique（唯一，已补全并加空格）\| common（补到了公共前缀）\| list（需要列出候选）\| cycle（`opts.cycle=n` 时按第 n 个轮换，模拟 VRP 连按 Tab）\| none \| error。 |
| `help(line, ctx)` | 「?」帮助。行尾是空格时，列出下一个词能填什么（关键字带说明、参数范围如 `INTEGER<1-4094>`、本机接口和已建 VLAN、`<cr>`）；紧跟在词后面时，列出以它开头的关键字。返回 `{ ok, items:[{word,desc}], cr?, error? }`。 |
| `candidates(ctx)` | 当前视图的整条命令清单 `[{cmd, desc}]`，参数写成 `<名字>`。 |
| `ctxOf(dev)` | 从模拟器设备对象取上下文 `{ vendor, view, dev }`：vendor 按 dev.vendor（Cisco / H3C / 其它算华为）；view 取 dev.cisco.mode 或 dev.cli.view。 |
| `errorLines(res, ctx, {line, prompt, hint})` | 把 expand / help 的错误转成该厂商的原文回显行（带 ^ 指示行）。 |
| `loadLibrary(CMDLIB, h3cList?)` | 手动装入命令库。 |
| `add(vendor, view, pattern, desc)` | 加一条写法。写法规则：`<参数>`、`{a\|b}`、`[可选]`、`a\|b`、`A / B`。 |
| `addConcrete(vendor, view, cmd, desc)` | 加一条具体命令，参数类型按上下文推断：地址 → ip；地址后面的数字或掩码 → 掩码；vlan 后面的数字 → VLAN 号；接口名 → if；纯数字 → 数字；其它带符号的词 → 一个词。 |
| `normIf(tok, vendor)` | 把接口名缩写转成全称：g0/0/1 → GigabitEthernet0/0/1、fa0/1 → FastEthernet0/1、bagg1 → Bridge-Aggregation1 等，三家各按自己的写法。 |
| `viewKey(vendor, view)` / `stats()` / `reset()` | 视图名规范化 / 各视图命令数 / 清空语法树。 |

ctx 的格式为 `{ vendor: 'huawei'|'h3c'|'cisco', view, dev?, strictIf? }`：
- view 可以直接用引擎的名字，如 `system-view`、`interface-view`、`x-cwuser`，或思科的 `priv`、`config`、`if`。
- 带上 dev 时，补全会列出本机接口，并校验接口是否存在；设 `strictIf:false` 可以关掉这个校验。

## NEX_CLI.errors（三家报错原文对照）
| 函数 | 说明 |
|---|---|
| `list()` / `get(kind)` | 条目格式：`{ kind, cat: syntax\|config\|login\|file\|prompt\|output, huawei, h3c, cisco, zh, fix, src:{huawei,h3c,cisco} }`。原文模板里的变量写作 `{vid}{acl}{net}{if}{addr}{mask}{host}{word}`；某家不报这个错时，对应字段为 null。 |
| `format(kind, vendor, {line,pos,prompt,vars,hint})` | 按该厂商写法生成回显。语法类会加一行 ^ 指示行；思科的 incomplete / ambiguous 不加 ^，和真机一致；`hint:true` 时追加一行「// 提示：中文说明」。 |
| `classify(text)` | 认出一行回显：返回 `{ kind, vendor, cat, vars }`，认不出返回 null。 |
| `convert(text, toVendor)` | 换成另一家的原文，变量照搬；目标厂商不报这个错时返回 null；认不出时原样返回。 |
| `hint(text)` | 返回 `{ kind, vendor, zh, fix }`，fix 里会带入变量。 |
| `table('rows'\|'markdown')` | 生成对照表（ERRORS_TABLE.md 就是用它生成的）。 |

共 26 条：语法 5、配置 13、登录/连接 5、文件 1、提示 1、输出 1；三家合计 78 格原文，其中 sim 34、real 24、typical 20。

## NEX_CLI.adapter（接入 xunjiJH）
| 函数 | 说明 |
|---|---|
| `loadGapTable(rows)` | 把 test/cmd_gap.json 里的 743 条命令（每条都在模拟器里真敲过）并入补全，返回并入的条数（742，跳过 1 条不支持的）。可以重复调用。 |
| `candidatesFor(dev)` | 字符串数组，可以直接替换 14_input.js 里的 candidatesFor。 |
| `tab(dev, value, n)` | 返回 `{ value, list, status }`，n 是连按 Tab 的次数。 |
| `help(dev, value)` | 返回要打印的行；出错时返回该厂商的原文报错行。 |
| `expand(dev, value)` | 返回 `{ ok, full }` 或 `{ ok:false, kind, lines }`。 |
| `VIEW_MAP` | cmd_gap.json 里的中文视图名 → 规范视图名。 |

建议接法（H 选做，改动约 5 行）：
- 在 14_input.js 的 Tab 分支里，先调 `NEX_CLI.adapter.tab(d, inp.value, 连按次数)`。status 是 unique / common / cycle 时，把返回的 value 填回输入框；是 list 时，打印候选；其它情况走原来的逻辑。
- 「?」同理，用 `adapter.help`。
- 命令表要在运行时并入的话，需要 build.py 把 cmd_gap.json 打进页面，再调 `loadGapTable`；不并入也能用，只是覆盖面是命令库那部分（见 HANDOFF 的统计）。
