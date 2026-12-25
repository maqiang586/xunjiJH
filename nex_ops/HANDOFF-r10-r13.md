# 交接：R10 固件版本 / License + R13 时延 / 丢包（2026-12-25，小哈）

- **基线**：xunjiJH 80b80c7（第二十二批，已 fetch 确认 origin HEAD 仍是它），只读。
- **只新增文件**：没有改引擎、UI，也没有改 shell.html。证明见 test_output/git_diff_proof.txt：
  - `git diff --stat 80b80c7` 输出为空。
  - `git status` 里只有未跟踪的 nex_ops/（本批）和 nex_hw/（上一批 R11 / R12，不在本包内）。
- **集成方式**：由 H 在 shell.html 里加两行 @mod，见 INTEGRATION.txt。不直接提交 GitHub；交付流程：小A → 小六 → H。

## 1. 新增文件
| 文件 | 行数 | 功能 |
|---|---|---|
| nex_ops/nex_ver.js | 229 | **R10 固件版本与 License（NEX_VER）**。<br>• 华为五个型号、H3C 两个型号的 display version 按真机版式输出；纠正了基线里 H3C 输出华为 VRP 版式的问题。<br>• 运行时间随模拟时钟增长，reboot 后归零。<br>• 提供 display license / display license esn，思科 show license summary / usage / feature，ASA show activation-key。<br>• 思科 show version 里补上 License 段。<br>• License 未授权或已过期时，给真机式的受限提示。 |
| nex_ops/nex_netq.js | 170 | **R13 时延与丢包（NEX_NETQ）**。<br>• ping / tracert 的时延按链路类型（网线 / 光纤）、经过的链路数、三层跳数和连线设置计算，带随机波动。<br>• 连线可设置单程时延、抖动、丢包率（setLink）。<br>• ping 的回包行和统计行随设置变化：华为 / H3C / 思科 / PC 四种版式。<br>• 引擎判定不通的 ping 不改，所以连不连通始终由引擎决定。 |
| nex_ops/test/load.js | 11 | 测试共用：载入基线构建出的页面后注入模块，不改仓库。 |
| nex_ops/test/r10_r13.js | 135 | 验收用例 53 项：正常 37、边界 9、异常 7。 |
| nex_ops/test/smoke_browser.py | 31 | 集成后的真浏览器冒烟测试，4 项。 |

## 2. 验证结果（运行原文在 test_output/）
| 命令 | 退出码 | 结果 |
|---|---|---|
| `cd nex_ops && node test/r10_r13.js` | 0 | **53/53**（正常 37/37、边界 9/9、异常 7/7） |
| `python3 nex_ops/test/smoke_browser.py dist/网络设备模拟器.html`（集成预览） | 0 | **4/4** |

验收用例覆盖了「33 个实验在缺省设置下连通结果不变」：每个实验应用答案后，用第一台主机 ping 全部主机，引擎判通的全部能通，判不通的仍然不通。

**全量回归逐项对比**：基线 = 80b80c7 构建；集成后 = 80b80c7 副本加两行 @mod 后构建。
- **node 回归**：先把时间戳、随机设备 id 和路径归一化，再逐行比对完整输出。
  - 22 个套件结果完全相同：r1–r8、a6、acl_default、cmd_ext、cmd_gap、gap_table（742/743）、cw_err、dbg_t、diag_int、ext_rt、func_partial、nex_cli（58/58）、nex_diag（520/520）、ping_ok、ui_check。
  - bgp_t：输出里只有随机设备 id 不同，归一化后完全相同。
  - rt_cisco、rt_diff：两边都是退出码 1，报错堆栈也相同。这两个是工具脚本，在基线上本来就跑不过。
- **浏览器回归**：两边结果相同，退出码均为 0。
  - e2e_web 19/19、e2e_cli 6/6、e2e_edit 41/41、e2e_dblclick 30/30、e2e_hist 29/29、e2e_lib 21/21、e2e_topo_mod 35/35、zone_persist 正常。

**集成预览页**：dist_preview/网络设备模拟器.html，sha256 前 16 位为 5638f95a514d91e0。

## 3. 模拟值：标注、依据与可信度（不得当作真机读数）
每一条模拟回显的末尾都带一行 `// 注：…为模拟值…`，测试里有专门的用例检查这一点。

| 项目 | 取值 | 依据 | 可信度 |
|---|---|---|---|
| 版本号 / 发行版 | S5700 V200R019C10SPC500、AR6100 V300R021C10SPC100、USG6000V1 V500R005C20SPC300、S16700 V600R022C10SPC500、Comware 7.1.070 R6126P20 / 7.1.045 R7577P01；思科沿用基线的 17.09.04a | 各系列常见的发行版本号 | 版式为常见真机版式；具体版本号是模拟值 |
| 序列号 / ESN / 内存 / Flash / License 文件名 / 到期日 | 按设备 id 固定生成 | 无（模拟） | 模拟值 |
| 运行时间 | 华为 / H3C 从模块第一次见到设备时开始计时；思科沿用基线的 bootAt | 华为单复数规则（0 week … / 6 weeks …）按真机原文 | 版式可信，数值为模拟 |
| ISR 没有 securityk9 时 crypto 报 Invalid input | — | 思科 ISR / 1000 配置指南的「Unlicensed Feature」示例原文 | 手册原文 |
| 思科 show license feature 表头 | — | 思科社区帖里贴出的真机原文 | 真机原文 |
| ISR 可用的技术包（ipbasek9 / securityk9 / appxk9 / uck9） | — | 思科 ISR 4000 配置指南 | 手册 |
| 华为 USG / AR 的 License 受限提示措辞 | — | 未找到原文 | **典型格式，未经核对，待 H 用真机核对** |
| 华为 / H3C display license 表格版式 | — | — | 典型格式 |
| 时延模型 | 网线单程 0.05 ms、光纤 0.02 ms；二层转发 0.01 ms、三层 0.10 ms；网络设备回 ICMP 1.0 ms、主机 0.3 ms；发起方 0.5 / 0.1 ms；抖动 ±15% | 量级参照常见局域网 ping：网络设备之间 1–3 ms，主机之间小于 1 ms | **模拟模型，不是测量值** |
| 丢包模型 | 单包丢失概率 = 1 − Π(1 − loss)²（请求和应答各过一次每条链路） | 独立丢包假设 | 模拟模型 |

## 4. 需要 H 知道 / 决定
1. **基线 H3C 的 display version 输出的是华为 VRP 版式**，本模块接管后改为 Comware 版式。这属于回显变化（是纠正），请 H 确认接受。
2. **基线华为 ping 的统计行与回包行对不上**：例如回包 2/4/6/8/10 ms，统计行却是 min/avg/max = 2/3/6。本模块接管后，统计行按回包行重新计算，两者一致。
3. **PC 的 ping**：有回包时补上 Windows 的「Approximate round trip times」两行，基线原来没有这两行。
4. **连线参数的存储**：`setLink` 把参数写进连线对象的可选字段 `netq`，会随拓扑存档保存。不设就不会出现这个字段，旧拓扑不受影响。界面入口（连线属性面板）属于 UI，本批没做，留给 H 接。
5. **华为交换机 tracert 失败与本模块无关**：基线上华为交换机发起的 tracert 会报「无法到达下一跳」（H3C / 思科 / PC 发起都正常），这是引擎原有的问题，本模块没改。

## 5. 未覆盖 / TODO
- tracert 暂不模拟单个探测包丢失（真机显示为 `*`）；tracert 只改时延数值，原有格式不动。
- 思科 IOS-XE 和 ASA 的版本号仍沿用基线；ASA 没做 `show license all`。
- 受限提示目前只接了 USG / AR 的 IPS、AV、URL 和 ISR 的 crypto，其他付费特性没有接。
- 带宽、拥塞、按时段变化的时延都没有模拟。
