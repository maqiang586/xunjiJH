# 接口说明：NEX_LOG（R11）/ NEX_PORT（R12）

两个模块的接入方式相同：
- 都在 `NE.execute` 外面再包一层，只拦截自己负责的命令，其余命令原样交给内层处理。
- PC 和服务器的命令完全不经过这两个模块。
- 不改设备对象的结构，也不新增字段，所以存档、导出、撤销都不受影响。

## NEX_LOG（nex_hw/nex_log.js）

| 接口 | 说明 |
|---|---|
| `scan()` | 立即比对一次所有设备的状态，有变化就产生日志。命令执行后会自动调用一次；在浏览器里，空闲时还会每秒比对一次。 |
| `entries(dev, which?)` | 返回日志对象数组，每条为 `{ time, level, text, line, kind, trap }`。`which` 传 `'trap'` 时返回告警缓冲区，不传则返回日志缓冲区。 |
| `lines(dev)` | 日志缓冲区里的原文行，按时间顺序排列。 |
| `push(dev, kind, args)` | 手动产生一条日志，`kind` 可选：`link` / `ospf` / `stp` / `config` / `login`。 |
| `levels` / `levelOf(word)` | 0 到 7 级的级别表；`levelOf` 支持级别名、级别名缩写和数字。 |
| `reset(dev?)` | 清空日志状态；不传 `dev` 则清空所有设备。 |

**日志状态的存放位置**：保存在模块内部的表里，按设备 id 区分，不写进设备对象。设备删除后，下一次 `scan()` 会清掉它的状态。

**会产生日志的事件**
- 端口：up / down / 管理性 down（shutdown），拔插线和对端 shutdown 都算。
- OSPF：邻居建立 / 断开，依据是引擎计算的 `dev.ospfNeighbors`。
- STP：端口转发 / 阻塞，依据是 `dev.stpState.portRole`。
- 配置变更：
  - 华为 / H3C：系统视图及以下视图里每条执行成功的命令各记一条。
  - 思科：从配置模式退回特权模式时记一条。
- 远程登录：telnet / ssh 登录成功时，在目标设备上记一条。

**级别过滤**（缺省值按厂商手册）

| 厂商 | 日志缓冲区缺省 | 日志服务器缺省 | 配置命令 |
|---|---|---|---|
| 华为 | warning（通道 4） | informational（通道 2） | `info-center source default channel 4\|logbuffer log level X`、`channel 2\|loghost`、`info-center logbuffer size N`、`undo info-center enable`、`undo info-center logbuffer` |
| H3C | informational | informational | `info-center source default logbuffer\|loghost level X`、`info-center logbuffer size N` |
| 思科 | debugging | informational | `logging buffered [大小] [级别]`、`no logging buffered`、`logging trap X`、`no logging on` |

- 级别过滤只对设置之后产生的日志生效，和真机一样。
- 级别配置命令先交给原来的命令层处理；原命令层不认识的，本模块代为写进配置，`display current-configuration` / `show running-config` 能看到。

**查看命令**

| 厂商 | 命令 | 输出顺序 |
|---|---|---|
| 华为 | `display logbuffer [level X] [size N]`、`display trapbuffer [size N]`、`reset logbuffer`、`reset trapbuffer` | 最新的在最上面 |
| H3C | `display logbuffer [level X] [reverse]`、`reset logbuffer` | 按时间顺序；加 `reverse` 时最新的在最上面 |
| 思科 | `show logging`、`clear logging`（特权模式）；配置模式下用 `do show logging` | 按时间顺序 |

**Syslog**
- 发送对象：华为 / H3C 读 `dev.xcfg.g` 里的 `info-center loghost`，思科读 `dev.cisco.loghost`。两处都只读，不新建字段。
- 发送条件：目标服务器能 ping 通（`NE.reach`）。
- 写入位置：服务器的 `server.syslog` 数组，同时追加到服务器文件 `/var/log/messages`。
- 写入内容：与本机缓冲区里的那一行完全相同。
- vrp_plus / comware 对同一条配置命令发出的旧格式行，会被替换成这一行，服务器上不会出现重复。

## NEX_PORT（nex_hw/nex_port.js）

| 接口 | 说明 |
|---|---|
| `info(dev, port)` | 返回光模块信息 `{ present, speed, type, wavelength, distance, connector, temp, volt, bias, rx, tx, thr, sn }`；电口或未插光模块时返回 `null`。 |
| `isOptical(port, dev)` | 判断是否为光口。 |
| `findPort(dev, name)` | 按接口名查找端口，支持缩写（ge / gi / te / xge / 10ge 等）。 |
| `simNote` | 模拟值说明行。 |

**哪些口算插着光模块**
- 端口 `kind` 为 SFP / SFP+ / QSFP / XFP 的口。
- COMBO 口：对端是光口时算。
- 其他口：在 `port.transceiver` 里写了 `present: true` 才算。
- 写了 `present: false` 的口一律视为未插。

**收发光功率**
- 收光：已连线且对端发光时，为 -2 到 -7 dBm 之间的固定模拟值。以下情况收光为 -40.00 dBm：
  - 没连线
  - 对端口 shutdown 或 errDown
  - 线缆 `fault` 字段含 optic / fiber / down
- 发光：本端 shutdown 时为 -40.00 dBm。

**兼容 NEX_DIAG**：`port.transceiver` 里的 `type`、`wavelength`、`rxPower`、`txPower` 字段，写了就直接用写的值。

**命令**

| 厂商 | 命令 |
|---|---|
| 华为 | `display transceiver [interface X] [verbose]`、`display power`、`display fan`、`display temperature all` |
| H3C | `display transceiver interface X`、`display transceiver diagnosis interface X`、`display power`、`display fan`、`display environment` |
| 思科 | `show interfaces transceiver [detail]`、`show interfaces X transceiver [detail]`、`show environment power\|fan\|temperature`；配置模式下加 `do` 也可以用 |

原来已有的 `display device`、`show environment`、`show environment all`、`display interface`、`show interfaces` 不接管，仍由原命令层处理。
