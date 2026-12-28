# NEX_SA 接口（第 5 批 R17 IKE / IPsec 协商判定与 SA · 纯判定）

全局 `window.NEX_SA`（Node：`require`）。给两端配置，判定协商停在哪一阶段、原因、协商结果；SA 计数与三家显示版式；SSH 指纹模拟值。不建 SA、不改引擎 `dev.ipsec`；不做真实密码学（SPI / 指纹为 FNV-1a 确定性哈希，标模拟值）；不读墙钟、无随机。

| 函数 | 说明 |
|---|---|
| `check(cfg)` → `{ok, errors, warnings, cfg}` | `cfg = { vendor, local, peer, version:1｜2, mode:'main'｜'aggressive', psk, ike:[{enc,hash,dh,auth,lifetime}], ipsec:{transforms:[{proto,enc,auth}], pfs, mode:'tunnel'｜'transport', lifetime}, acl:[{src,srcWild,dst,dstWild}] }`；缺省 IKE 提议按厂商补全（**inferred**）。错误码 E_LOCAL / E_PEER / E_VERSION / E_ALG / E_DH / E_LIFETIME（IKE 60–604800、IPsec 120–604800 s）/ E_NO_PSK / E_MODE / E_NO_ACL；警告 W_WEAK（des、3des、md5、sha1、group1/2/5） |
| `negotiate(initiator, responder)` | → `{stage, established, code, reason, phase1, phase2, steps, diff?}`。阶段 IDLE → PHASE1_SENT → PHASE1_AUTH → PHASE2_SENT → ESTABLISHED。code：E_CONFIG / PEER_UNREACHABLE / PEER_NOT_CONFIGURED / VERSION_MISMATCH / MODE_MISMATCH / NO_PROPOSAL_CHOSEN / AUTH_FAILED / NO_PROPOSAL_CHOSEN_P2 / PFS_MISMATCH / MODE_MISMATCH_P2 / ACL_NOT_MIRRORED / OK。提议按发起方顺序取第一个交集；生存期取两端较小 |
| `counters(res, {sent, received, bytes})` | encaps / decaps / 字节；未建立全 0、记 dropped（simulated） |
| `expiresIn(res, t0, now, 'phase1'｜'phase2')` | 生存期剩余秒 |
| `stateName(vendor, res, phase)` / `displayLines(vendor, cfg, res, ctr)` | 华为/H3C display ike sa（Flag RD\|ST）、思科 show crypto isakmp sa（MM_NO_STATE / MM_KEY_EXCH / QM_IDLE）+ show crypto ipsec sa 计数与 SPI，**inferred**，末行注明模拟值 |
| `sshFingerprint(device, 'rsa'｜'ecc'｜'dsa', bits)` | 确定性指纹（模拟值），RSA <2048 标 weak；E_KEYTYPE / E_BITS |
| `fromEngine(dev, localIp, policyName?)` | **只读**适配引擎 dev.ipsec（proposals / ikePeers / policies.peerName / proposalName）与 dev.acl → check() 输入 |
