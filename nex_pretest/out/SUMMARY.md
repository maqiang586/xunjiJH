# 集成前对照测试汇总

| 报告 | 被测页面 | 共 | 通过 | 失败 | 已知差异 | 新失败 | 重复一致 |
|---|---|---|---|---|---|---|---|
| crc_report | intg_all8/网络设备模拟器.html | 18 | 13 | 5 | 5 | 0 | 是 |
|  ↳ CRC-09 | 诊断包 troubleshoot.diagnose 判可达（与引擎一致） | 实际：reachable = false，首条结论 LINK_FAULT | | | 是 |  | |
|  ↳ CRC-10 | 排错模式（diagnoseAll）不出 LINK_FAULT | 实际：出现 LINK_FAULT | | | 是 |  | |
|  ↳ CRC-11 | 转发追踪（数据包动画用）不在 crc 线上丢包 | 实际：drop LINK_FAULT | | | 是 |  | |
|  ↳ CRC-15 | 对照组：cut 后 PC1 直接 ping PC2，经 R3 绕行 | 实际：不通（失败原因：R1 仍按旧路由走 10.0.12.2） | | | 是 |  | |
|  ↳ CRC-16 | 对照组：R1 上 display ip routing-table 后，PC1 再 ping PC2 | 实际：不通（路由表仍显示经 10.0.12.2） | | | 是 |  | |
| crc_report_base | w82/网络设备模拟器.html | 18 | 13 | 5 | 5 | 0 | 是 |
|  ↳ CRC-09 | 诊断包 troubleshoot.diagnose 判可达（与引擎一致） | 实际：reachable = false，首条结论 LINK_FAULT | | | 是 |  | |
|  ↳ CRC-10 | 排错模式（diagnoseAll）不出 LINK_FAULT | 实际：出现 LINK_FAULT | | | 是 |  | |
|  ↳ CRC-11 | 转发追踪（数据包动画用）不在 crc 线上丢包 | 实际：drop LINK_FAULT | | | 是 |  | |
|  ↳ CRC-15 | 对照组：cut 后 PC1 直接 ping PC2，经 R3 绕行 | 实际：不通（失败原因：R1 仍按旧路由走 10.0.12.2） | | | 是 |  | |
|  ↳ CRC-16 | 对照组：R1 上 display ip routing-table 后，PC1 再 ping PC2 | 实际：不通（路由表仍显示经 10.0.12.2） | | | 是 |  | |
| ui_report | intg_all8/网络设备模拟器.html | 26 | 25 | 1 | 0 | 1 | 是 |
|  ↳ UI-08 | 取消「启动时显示开始页」后再次启动（真实路径，保留自动存档）不弹，图库仍隐藏 | 实际：再次启动开始页不弹，图库 display = flex；尝试 1 次 | | |  | 是 | |

IPsec 取证（提议依据，不计通过/失败）：7 种情形，引擎与真实设备不一致 6 种。
