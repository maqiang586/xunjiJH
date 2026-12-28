# HANDOFF · 第 3 批 R21 二层安全判定（NEX_L2SEC，纯判定）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/l2sec-judge-20261228`（由 H 推）。
- 改动：**只新增** `nex_l2sec/`；引擎、UI、shell.html 未改。不接转发：H 做 R21 引擎侧时在收帧处调判定即可（见 INTEGRATION）。

## 做了什么
1. 端口安全：最大 MAC 数、静态 / 粘滞安全 MAC、违规动作 protect / restrict / shutdown（华为、思科）与 blockmac / disableport / disableport-temporarily（H3C），违规计数与告警日志、err-disable 后连合法 MAC 也丢。
2. DHCP Snooping：信任口 / 非信任口，非信任口来的 OFFER / ACK / NAK 丢（伪服务器），信任口 ACK 建绑定（租期到期失效），RELEASE / DECLINE 删绑定，VLAN 范围。
3. ARP 检测（DAI）：按绑定表比 IP + MAC + VLAN + 端口，信任口不查，畸形 ARP 丢。
4. IP Source Guard：ip / ip-mac 两种模式，DHCP 报文本身放行。
5. 配置校验（取值范围、违规动作是否属于该厂商、MAC 格式与组播、静态数超上限）与 9 项功能三家命令对照（每行 basis）。

## 验收
- `node nex_l2sec/test/l2sec_test.js` → **40/40**（正常 / 边界 / 异常，含端到端：DHCP 建绑定 → DAI 与 IPSG 放行合法主机、同时拦下冒用者 → 租期满后一并拦）。
- 浏览器冒烟（集成构建）→ **4/4**（页面拓扑真实端口名、H 的 NEX_CLOCK 快进让绑定过期）。
- 全量回归（集成构建）对基线 82c68a8：一键回归 33 套件全部「相同」PASS；R9 补～R19、H1、5 个新 e2e 与基线逐项一致；33/33、场景 10/10 私有 N/A。

## 待核对
- 缺省值 basis='doc'（华为 max 1 / restrict、思科 max 1 / shutdown、H3C blockmac）为文档常见值，本批未取原文逐字核对；华为 ARP 检测信任口写法、三家违规提示原文为 **inferred**。
- H3C 未配 max-mac-count 时按不限（推断）。disableport-temporarily 的恢复时长不在本批。
