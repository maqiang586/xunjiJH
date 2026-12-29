# IPsec PSK / 提议 现状取证

- 运行时间：2026-12-29T06:59:16.352Z
- 被测页面：/workspace/work/w82/dist/网络设备模拟器.html
- 基线：82c68a8 engine/core/06_ipsec.js ipsecEgress()（约 84–107 行）
- 说明：本表是提议依据，不是通过 / 失败门槛；「与真实设备一致」列记录现状。

| 编号 | 不一致项 | 真实设备上的表现（推断 / 依据） | 本引擎实际 | 诊断包 NEX_DIAG 判定 | 引擎与真实设备一致 |
|---|---|---|---|---|---|
| IPS-00 | 两端一致（基准） | 隧道建立，PC1 ping PC2 通 | PC1 ping PC2 通；R1 display ipsec sa 有 SA | 可达 | 一致 |
| IPS-01 | 两端预共享密钥不同 | IKE 第一阶段认证失败，隧道建不起来，感兴趣流不通（实验 tips 原文：「两端 pre-shared-key 必须完全一致，否则 IKE 第一阶段就失败」） | PC1 ping PC2 通；R1 display ipsec sa 有 SA | 不可达（PSK_MISMATCH） | 不一致 |
| IPS-02 | 两端 ESP 加密算法不同（aes-128 / aes-256） | IPsec SA（第二阶段）提议不匹配，协商失败，不通 | PC1 ping PC2 通；R1 display ipsec sa 有 SA | 不可达（PROPOSAL_MISMATCH） | 不一致 |
| IPS-03 | 两端 ESP 认证算法不同（sha2-256 / md5） | 第二阶段提议不匹配，协商失败，不通 | PC1 ping PC2 通；R1 display ipsec sa 有 SA | 不可达（PROPOSAL_MISMATCH） | 不一致 |
| IPS-04 | 两端 IKE 版本不同（v2 / v1） | IKE 版本不一致，协商失败，不通 | PC1 ping PC2 通；R1 display ipsec sa 有 SA | 不可达（VERSION_MISMATCH） | 不一致 |
| IPS-05 | R2 的 remote-address 写错（不指向 R1 公网口） | R2 认不出 R1 的协商请求（对端地址不符），隧道建不起来，不通 | PC1 ping PC2 通；R1 display ipsec sa 有 SA | 不可达（REMOTE_MISMATCH） | 不一致 |
| IPS-06 | R2 没有配预共享密钥 | IKE 认证失败，不通 | PC1 ping PC2 通；R1 display ipsec sa 有 SA | 不可达（NO_REVERSE_POLICY） | 不一致 |
