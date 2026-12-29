# 提议 · IPsec 两端 PSK / 提议一致性判定（小哈 2026-12-29，集成前对照测试第一批）

> 本批只做提议：方案、接口影响、风险、待确认项。**没有改引擎、没有改 UI、没有改任何现有文件。**
> 依据：`ipsec/ipsec_evidence.js` 在基线 82c68a8 页面上的实测（报告 `out/ipsec_evidence_base.md`），以及对 `engine/core/06_ipsec.js`、`nex_diag/diag/forward.js`、`cisco_plus.js` 的阅读。

## 1. 现状

| 位置 | 现在做什么 | 缺什么 |
|---|---|---|
| 引擎 `engine/core/06_ipsec.js` `ipsecEgress()`（约 84–107 行） | 本端：策略 → ACL 感兴趣流 → IKE 对端存在 → 有 remote-address → 本端有 PSK → remote-address 有设备持有 → 对端有反向已应用策略，然后记 SA、放行 | **不比两端**：PSK 是否相同、对端 PSK 是否存在、对端 remote-address 是否指回本端、IKE 版本、两端提议（ESP 加密 / 认证算法）是否一致 |
| 诊断包 `nex_diag/diag/forward.js` `ipsecCheck()`（第五批，约 631–690 行） | 引擎的全部检查 **加上** PSK_MISMATCH、REMOTE_MISMATCH、VERSION_MISMATCH、PROPOSAL_MISSING / PROPOSAL_MISMATCH、UNDERLAY_DOWN | 已有，规则写在包里 |
| 实验「IPsec VPN」tips（`engine/ui/18_labs.js` 约 786 行） | 写着「两端 pre-shared-key 必须完全一致，否则 IKE 第一阶段就失败」 | 引擎行为与教学文字相反 |

实测（`out/ipsec_evidence_base.md`，7 种情形）：

| 编号 | 两端不一致项 | 引擎（ping） | 诊断包判定 |
|---|---|---|---|
| IPS-00 | 一致（基准） | 通，有 SA | 可达 |
| IPS-01 | PSK 不同 | **通**，有 SA | 不可达 PSK_MISMATCH |
| IPS-02 | ESP 加密算法不同 | **通** | 不可达 PROPOSAL_MISMATCH |
| IPS-03 | ESP 认证算法不同 | **通** | 不可达 PROPOSAL_MISMATCH |
| IPS-04 | IKE 版本不同 | **通** | 不可达 VERSION_MISMATCH |
| IPS-05 | 对端 remote-address 写错 | **通** | 不可达 REMOTE_MISMATCH |
| IPS-06 | 对端没配 PSK | **通** | 不可达 NO_REVERSE_POLICY |

结论：引擎与诊断包对同一拓扑给出相反结论（和 crc 的情况同类：两套规则各写一份），用户会看到「ping 通，但排错说不通」。

## 2. 方案（推荐 A）

**A. 抽一个纯判定函数，引擎与诊断包共用同一套规则（推荐）**

- 新增模块（例：`nex_ipsec_neg/ipsec_neg.js`，只新增）导出纯函数：
  `negotiate(local, remote) → { ok: true, phase: 2 } | { ok: false, phase: 1|2, code, text, detail }`
  - `local / remote` = `{ policy, peer, proposal, ownIps[] }`，全部取自现有数据模型 `dev.ipsec.{policies, ikePeers, proposals}`，不加新字段。
  - 判定顺序（与诊断包 ipsecCheck 一致，便于两边结论逐条对得上）：
    1. 对端 IKE 对端不完整（无 PSK）→ phase 1 `NO_PSK_REMOTE`
    2. PSK 不同 → phase 1 `PSK_MISMATCH`
    3. 对端 remote-address 不是本端任一地址 → phase 1 `REMOTE_MISMATCH`
    4. IKE 版本不同（缺省按 v1）→ phase 1 `VERSION_MISMATCH`
    5. 任一端策略没引用提议或提议不存在 → phase 2 `PROPOSAL_MISSING`
    6. ESP 加密或认证算法不同 → phase 2 `PROPOSAL_MISMATCH`
  - 文案沿用诊断包 `IPSEC_TEXT`，引擎提示与排错结论同字。
- 引擎接入点（**主体改动，归 H**）：`ipsecEgress()` 里拿到 `back` 之后、`recordIpsecSa()` 之前调 `negotiate()`；失败返回现有的 `{ blocked: text }`，不记 SA。`findIpsecPolicyFor()` 需要多返回对端策略引用的 peer / proposal（或在 ipsecEgress 里按 `back.pol` 再查）。
- 诊断包：`ipsecCheck()` 的第 2–6 步改为调用同一函数（**改包，归 H 决定**），或暂不改、由对照测试保证两边结论一致。

**B. 只在引擎里照抄诊断包的检查**：改动最小，但规则仍是两份，后续一边改另一边忘改（crc 就是这样分叉的）。不推荐。

**C. 只改实验 tips，不改行为**：最省事，但与真实设备不符，排错模式继续和 ping 打架。不推荐。

## 3. 接口影响

| 对象 | 影响 | 是否主体 |
|---|---|---|
| `engine/core/06_ipsec.js` ipsecEgress / findIpsecPolicyFor | 加一步协商判定；失败走现有 blocked 分支 | 是（H） |
| `display ipsec sa` / `display ike sa` | 协商失败时不再出现 SA（现在会有） | 是（H），行为随上一条自动变化 |
| ping / tracert 失败原因行 | 新增 6 种原因文案 | 随引擎 |
| 数据模型 `dev.ipsec` | 不变（psk、version、enc、auth、remoteAddress 已有） | 否 |
| 保存 / 导出配置 | 不变 | 否 |
| 诊断包 `NEX_DIAG.forward.ipsecCheck` | 可选：改调共用函数；不改也能工作 | 包（H 决定） |
| 思科命令层 `cisco_plus.js`（transform-set / isakmp key / crypto map → 共用 IPsec 对象） | **需核对**：transform-set 现在只建同名 proposal、算法用缺省值（约 550–553 行），没把 `esp-aes esp-sha-hmac` 映射到 enc / auth；接入后思科两端算法不同会被误判为一致（漏报），反之华为—思科混配可能误报 | 是（H） |
| 华三（Comware）命令层 | 本次没找到 IPsec 命令映射（推断/未验证），接入后无影响 | — |

## 4. 风险

1. **行为变化可见**：现有已保存拓扑 / 用户实验里两端 PSK 或提议不一致却「能通」的，接入后会变成不通。需要在版本说明里写明，并跑实验答案（`labs_answers.js` 的 IPsec 题）回归。
2. **思科映射不完整**（见上表）：先补 transform-set 算法映射，再接入判定，否则会出现漏报 / 误报。
3. **单向折叠模型**：引擎把隧道折叠成一步，只在发起方向判定。回程方向由对端 ipsecEgress 再判一次，两端判定须对称（同一函数、参数互换），否则可能出现单向通。
4. **缺省值差异**：IKE 版本缺省 v1、提议缺省 aes-128 / sha2-256 是引擎约定；真实设备各厂商缺省不同（推断/未验证），判定只比较模型里的值，不模拟厂商缺省协商。
5. **PSK 明文比较**：模型里本来就是明文（display 已打码），比较不新增泄露面。
6. 与诊断包规则若不同步，会重演 crc 的分叉；建议把本批的 `ipsec_evidence.js` 情形并入集成后的对照测试，作为两边一致性的守门用例。

## 5. 待确认项（请主人 / H 定）

1. 采用方案 A（共用纯函数）还是 B？
2. 诊断包 ipsecCheck 是否同时改为调用共用函数？
3. 判定范围是否只限 PSK、remote-address、IKE 版本、ESP 加密 / 认证算法？DH 组、PFS、生存时间、IKE 提议（第一阶段加密 / 认证）暂不判，是否同意？
4. 思科 transform-set 算法映射（`esp-aes` → aes-128、`esp-256-aes` → aes-256、`esp-sha-hmac` → sha1、`esp-sha256-hmac` → sha2-256 …）由谁补、按哪份命令库核对（三厂商对照需逐行标「已验证 / 推断」）？
5. 失败时 ping 的提示要不要指出「哪一端、哪一项」（例：「R2 的预共享密钥与 R1 不一致」）？诊断包已有 base 信息可复用。
6. 版本说明里怎么写行为变化。

## 6. 接入后的验收用例（建议）

把 `ipsec_evidence.js` 的 7 种情形改成断言：IPS-00 通且有 SA；IPS-01…06 不通、无 SA、失败原因与诊断包 code 一一对应；再加思科 / 华为混配各一组（确认 4 落地后）。
