# HANDOFF · 第 4 批 R22 QoS 分类 / CAR / 计数（NEX_QOS，纯计算）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/qos-car-20261228`（由 H 推）。
- 改动：**只新增** `nex_qos/`；引擎、UI、shell.html 未改；**不碰 R13 的 NEX_NETQ**（冒烟里确认它仍在、未被替换）。

## 做了什么
1. CAR 参数校验与换算（华为/H3C kbit/s、思科 bit/s；cbs/pbs 字节；未配突发尺寸的缺省值标 inferred）。
2. 令牌桶：srTCM（RFC 2697）与 trTCM（RFC 2698），色盲，桶初始满，确定性；绿/黄/红各自动作（pass / discard / remark dscp）。
3. 流分类：any / dscp / 802.1p / vlan / protocol / ACL（permit 命中属于该类、deny 先命中不属于），and / or。
4. 流策略：按绑定顺序第一个命中生效，每类计 matched / passed / dropped（包与字节）、绿 / 黄 / 红、remarked；未命中走缺省放行单独计。
5. 三家统计显示版式（**inferred**）+ 显示与计数自洽校验。

## 验收
- `node nex_qos/test/qos_test.js` → **34/34**。关键数字：1 Mbit/s、cbs 10000 B 的 CAR 对 2 Mbit/s × 10 s 的 1000 B 报文流：绿 1260 ≈ cir×t/8 + cbs（理论值，±2 内）；trTCM 3 倍 cir：绿+黄 ≈ 2520、绿 ≈ 1260；突发与补桶边界（0.008 s 恰好补满 1000 B）；时间倒退 / 字节 0 报错。
- 浏览器冒烟（集成构建）→ **3/3**。
- 全量回归（集成构建）对基线 82c68a8：一键回归 33 套件全部「相同」PASS；补跑新增套件与 5 个新 e2e 与基线逐项一致；33/33、场景 10/10 私有 N/A。

## 待核对
- 缺省 cbs（华为/H3C 125×cir、思科 max(cir/32,1500)）、三家统计显示字段与版式均为 inferred。
- 只算 CAR（监管）；整形 GTS / 队列调度不在本批。
