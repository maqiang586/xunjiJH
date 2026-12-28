# HANDOFF · 第 5 批 R17 IKE / IPsec 协商判定与 SA（NEX_SA，纯判定）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/ipsec-sa-judge-20261228`（由 H 推）。
- 改动：**只新增** `nex_sa/`；引擎、UI、shell.html 未改；`fromEngine` 只读 dev.ipsec / dev.acl，测试里核对过读前读后对象不变。

## 做了什么
1. 协商判定：按报文先后判 —— 对端地址互指 → IKE 版本 → 主 / 野蛮模式 → IKE 提议交集（发起方顺序优先）→ 预共享密钥 → IPsec 提议交集 → PFS → 封装模式 → 感兴趣流互为镜像；给出停在哪一阶段（IDLE / PHASE1_SENT / PHASE1_AUTH / PHASE2_SENT / ESTABLISHED）和原因码，IKE 提议不一致时列出差异字段。
2. 协商结果：选中的算法、DH 组、生存期（取两端较小）、SPI（确定性哈希，模拟值）；生存期倒计时。
3. SA 计数：encaps / decaps / 字节随报文数增长，未建立时为 0 并计丢弃。
4. 显示版式（**inferred**）：华为 / H3C display ike sa（RD|ST），思科 show crypto isakmp sa（MM_NO_STATE / MM_KEY_EXCH / QM_IDLE）与 show crypto ipsec sa 计数、SPI，末行注明模拟值。
5. SSH 指纹：确定性模拟值，RSA <2048 标弱。
6. 配置校验：地址、算法、DH 组、生存期范围、缺 PSK、无 ACL；弱算法只告警。

## 验收
- `node nex_sa/test/sa_test.js` → **34/34**（含在基线构建页里用真实命令配两台 AR，只读适配后判定；改 PSK → AUTH_FAILED，改 ESP 加密 → NO_PROPOSAL_CHOSEN_P2）。
- 浏览器冒烟（集成构建，真实终端敲 IPsec 配置）→ **4/4**。
- 全量回归（集成构建）对基线 82c68a8：见 test/regress_report.md，33 套件全部「相同」PASS；新增套件与 5 个新 e2e 与基线逐项一致；33/33、场景 10/10 私有 N/A。

## 发现（请 H 看，未改）
- 从代码看（engine/core/06_ipsec.js 84–107 行），引擎建隧道时只查对端存在、remote-address 与 pre-shared-key **有没有配置**、对端有反向策略，**不比两端 PSK 是否相同、ESP 提议是否一致**，所以两端密钥写得不一样 ping 也会通。本模块判 AUTH_FAILED / NO_PROPOSAL_CHOSEN_P2。H 做 R17 时可按 INTEGRATION 里一行接上（不想改行为也可以只在 display ike sa 用本模块结论）。

## 待核对
- 三家缺省 IKE 提议（华为 aes-256/sha2-256/group14、H3C aes-128/sha1/group1、思科 des/sha1/group1）随版本变化，标 inferred；显示字段与状态名为推断版式。
- 生存期协商按「两端取小」简化；IKEv2 细节（CHILD_SA、重认证）不在本批。
