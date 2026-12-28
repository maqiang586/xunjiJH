# NEX_TABLES 接口（第 2 批 R16 表项老化 / 容量 / 规模 · 纯计算）

全局 `window.NEX_TABLES`（Node：`require('nex_tables/table_calc.js')`）。不接引擎、不改 MAC/ARP/路由表本体；时间由调用方传入**虚拟秒**（页面里用 `NEX_CLOCK.sec()`），本模块不读墙钟。

| 名称 | 说明 |
|---|---|
| `DEFAULTS[vendor]` | 三家 MAC / ARP 缺省老化与取值范围、命令名；basis='doc'（文档常见值，本批未取原文逐字核对） |
| `checkAging(vendor, 'mac'｜'arp', value)` → `{ok, seconds, never, error, range}` | 老化配置校验。MAC 10–1000000 s，华为/思科 0 = 不老化、H3C 'no-aging'；ARP 华为 60–86400 s、H3C 按分钟 1–1440、思科 0 = 不老化。错误码 E_TYPE / E_RANGE / E_KIND |
| `expired(lastSeen, aging, now)` / `remaining(...)` | 到期判定（满 aging 秒到期；aging=0 不到期） |
| `new Table({ capacity, aging, full:'no-learn'｜'lru', portLimit:{端口:n}, limitAction:'discard'｜'forward' })` | 通用表。`learn(key,{port,vlan,value,static},now)` → `{ok, action:'new'｜'refresh'｜'move'｜'static'｜'none'｜'discard'｜'forward-no-learn', reason:'FULL'｜'PORT_LIMIT', evicted}`；`lookup(key,now)`（惰性老化）；`age(now)`；`count()` → `{total,static,dynamic}`；`byPort(p)`；`remove(key)`；`alarms[]`（最多 1000 条） |
| `new RouteTable({capacity})` | 最长前缀匹配（二进制前缀树）：`add(pfx,len,route)` → `{ok, action:'new'｜'replace', reason:'FULL'｜'E_PREFIX'}`；`lookup(ip)` → `{len, route}`｜null；`remove(pfx,len)` |
| `genMac / genArp / genRoutes(n, seed)` | 确定性生成（MAC 单播不重复、路由 /16–/30 不重复 + 缺省） |
| `bench('mac'｜'arp'｜'route', n, {seed, samples})` | 建表 + 抽查查询，路由另用线性最长匹配逐条对照 300 次。耗时 / 内存为本环境测量值 |
| `countLines(vendor, {dynamic, static, vlan})` | 计数行版式（华为 display mac-address summary、H3C display mac-address statistics、思科 show mac address-table count），**basis='inferred'** |
| `alarmText(vendor, alarm)` | 满表 / 端口上限提示文案，**inferred** |

满表行为：缺省 `no-learn`——新地址不学（推断：交换机满表后按未知单播泛洪，待真机核对）；满表时先做一次老化再判。`lru` 仅作对照。
