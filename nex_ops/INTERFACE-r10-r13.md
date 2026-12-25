# 接口说明：NEX_VER（R10）/ NEX_NETQ（R13）

两个模块都在 `NE.execute` 外面再包一层，只处理自己负责的命令，其余命令原样交给内层的命令层。
- PC 和服务器只受 R13 影响，而且只影响 ping 和 tracert 的回显。
- R10 的状态（License、开机时间）保存在模块内部，按设备 id 区分，不写进设备对象。
- R13 只有在用户主动调用 `setLink` 时，才会往连线对象上写可选字段 `netq`。

## NEX_VER（nex_ops/nex_ver.js）

| 接口 | 说明 |
|---|---|
| `info(dev)` | 返回该型号的版本信息（模拟值）。 |
| `licenses(dev)` | 返回 License 项数组：`[{ id, name, desc, active, expire, trial, state }]`。`state` 取值为 active / trial / expired / inactive。 |
| `setLicense(dev, id, { active?, expire? })` | 修改一项 License。`expire` 可传 Date、时间戳或 null（null 表示永久）。返回修改后的项；`id` 不存在时返回 null。 |
| `licensed(dev, id)` | 该项当前是否可用：已激活且未过期。 |
| `uptimeSec(dev)` / `reboot(dev)` | 查询运行秒数 / 把运行时间归零。华为执行 reboot 并确认后会自动归零。 |
| `simNote` | 模拟值说明行。 |

**命令**

| 厂商 | 命令 | 说明 |
|---|---|---|
| 华为 | `display version` | 按型号输出：S5700 / S3700 / CloudEngine S16700 / AR6121E / USG6000V 各一种版式 |
| 华为 | `display license`、`display license esn` | |
| H3C | `display version` | Comware 7 版式 |
| H3C | `display license` | |
| 思科 | `show version` | 保留原输出，在里面补上 License 段 |
| 思科 | `show license [summary\|usage\|feature]` | 不带子命令时等同于 `summary` |
| 思科 ASA | `show activation-key` | |

**License 缺省状态**
- 33 个实验用到的功能，License 一律缺省可用，例如 ISR 的 securityk9。
- 增值功能缺省为未激活：USG 的 IPS / AV / URL，AR 的增值安全包和语音包。
- 有试用期的项：USG 的 SSL VPN（60 天）、C9300 的 dna-advantage（90 天），从模块第一次见到这台设备时开始计时。

**受限提示（GATES）**

| 设备 | 触发命令 | 对应 License | 提示内容 |
|---|---|---|---|
| USG | `profile type ips\|av\|url-filter name X` | ips / av / url | `Error: The XXX function is unavailable because the license is not activated / has expired.` |
| AR | 同上 | sec | value-added security service 提示 |
| ISR | `crypto isakmp\|ipsec\|map\|ikev2\|dynamic-map …` | securityk9 | `% Invalid input detected at '^' marker.`，`^` 对齐到命令开头 |

三种提示后面都会附一行中文 `// 提示`。

## NEX_NETQ（nex_ops/nex_netq.js）

| 接口 | 说明 |
|---|---|
| `setLink(cableId, { delay?, jitter?, loss? })` | 设置连线参数：`delay` 为单程毫秒（0–10000），`jitter` 为毫秒，`loss` 为百分比（0–100）。越界的值会被夹到范围内。传 `null` 清除设置。 |
| `getLink(cableId)` | 返回当前设置，没设过返回 null。 |
| `model(src, dstIp)` | 返回 `{ ok, rttMs, lossP, hops, links }`。`rttMs` 是不含抖动的期望往返时延，`lossP` 是单包丢失概率（0–1）。引擎判定不通时返回 null。 |
| `seed(n)` | 固定随机数种子，测试和演示时结果可以复现；`seed(null)` 恢复使用 Math.random。 |
| `simNote` | 模拟值说明行。 |

**处理哪些命令**
- 各家的 ping / tracert / traceroute。
- 思科只在用户模式和特权模式下处理；配置模式下要加 `do` 才处理。
- 引擎判定不通（0 回包）的 ping 不做任何修改。

**统计行的计算**：一律按回显里显示出来的数值来算。
- 华为、思科显示整数毫秒，平均值向下取整。
- H3C 保留三位小数，并输出标准差（std-dev）。
- PC：不足 1 ms 的显示为 `<1ms`，统计时按 0 计算；有回包时，按 Windows 的版式补上 `Approximate round trip times` 两行。
