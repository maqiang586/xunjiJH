# NEX_QOS 接口（第 4 批 R22 QoS 分类 / CAR / 计数 · 纯计算）

全局 `window.NEX_QOS`（Node：`require`）。输入「流分类 + 流行为 + 流策略」与报文序列（t = 虚拟秒，bytes），输出命中、CAR 着色、动作与计数、三家统计显示行。不接引擎转发，**不碰 NEX_NETQ**（R13 时延丢包模型），不读墙钟、无随机。

| 函数 | 说明 |
|---|---|
| `checkCar(vendor, {cir, pir, cbs, pbs, ebs, green, yellow, red})` | 华为/H3C cir、pir 单位 kbit/s，思科 bit/s；cbs/pbs/ebs 字节。未配 cbs：华为/H3C 125×cir、思科 max(cir/32, 1500)，**inferred**。给 pir → trTCM（RFC 2698），否则 srTCM（RFC 2697）。错误码 E_MISSING / E_TYPE / E_RANGE / E_PIR_LT_CIR。动作缺省 绿 pass、黄 pass、红 discard；可写 `{remarkDscp:n}` |
| `meter(car).mark(t, bytes)` → 'green'｜'yellow'｜'red' | 色盲令牌桶，桶初始满；t 倒退抛 E_TIME_BACKWARD |
| `classify(classifier, pkt)` | 匹配类型 any / dscp / 8021p / vlan / protocol / acl（permit 命中=属于该类，deny 先命中=不属于），operator and/or |
| `checkPolicy(policy)` | 校验引用、重复绑定、取值范围（dscp 0–63、8021p 0–7、vlan 1–4094）、CAR 参数 |
| `apply(policy, packets)` → `{ok, perPacket, stats, unmatched}` | 按绑定顺序取第一个命中的分类；每类计 matched/passed/dropped（包、字节）、green/yellow/red、remarked；未命中走缺省放行，单独计 |
| `flow({rate, bytes, seconds, t0, pkt})` / `merge(a,b)` | 确定性等间隔报文流 |
| `statsLines(vendor, iface, dir, res)` | 华为 display traffic policy statistics / H3C display qos policy interface / 思科 show policy-map interface 版式，**inferred** |
| `statsConsistent(vendor, lines, res)` | 显示行反解出的数字与计数一致 |
