# 交接：R11 日志告警 + R12 端口 / 光模块（2026-12-25，小哈）

- 基线：xunjiJH 80b80c7（第二十二批），只读。工作区 `git status` 只多出未跟踪的 `nex_hw/` 目录；对 80b80c7 执行 `git diff`，结果为空。
- 约束执行情况：本批只新增文件，引擎和 UI 一个字都没改。具体来说：
  - `engine/`、`*_ui.js`、`style` 等都没碰。
  - `shell.html` 也没碰，接入用的两行 @mod 由 H 来加，见 INTEGRATION.txt。
- 不直接提交 GitHub。交付流程：小A → 小六 → H。

## 1. 新增文件
| 文件 | 行数 | 作用 |
|---|---|---|
| nex_hw/nex_log.js | 326 | **R11 日志与告警（NEX_LOG）**。三家厂商的真机格式日志：端口 up / down / 管理性 down、OSPF 邻居变化、STP 端口状态、配置变更、远程登录；华为另有 trapbuffer 告警。支持 display logbuffer / trapbuffer、show logging，按手册缺省值做级别过滤，并发往 Syslog 服务器（服务器收到的内容和本机完全相同）。 |
| nex_hw/nex_port.js | 167 | **R12 硬件端口与光模块（NEX_PORT）**。三家厂商的光模块信息与诊断（收发光功率、温度、电压、偏置电流），拔线或 shutdown 时自动变成 -40 dBm；另有电源、风扇、温度的查看命令。所有数值都是模拟值，回显末尾会注明。 |
| nex_hw/test/load.js | 11 | 测试共用：载入基线构建出的页面，再注入两个模块。全程不改仓库。 |
| nex_hw/test/r11_r12.js | 190 | 验收用例，共 71 项（正常 43、边界 20、异常 8）。 |
| nex_hw/test/smoke_browser.py | 30 | 集成后的浏览器冒烟测试，共 4 项。 |

另外提供 INTERFACE.md（接口说明）、INTEGRATION.txt（集成方法），以及 dist_preview/ 下的集成预览构建页。

## 2. 验证结果（都真实跑过，运行原文在 test_output/）
| 命令 | 退出码 | 结果 |
|---|---|---|
| `cd nex_hw && node test/r11_r12.js` | 0 | **71/71**（正常 43/43、边界 20/20、异常 8/8） |
| `python3 nex_hw/test/smoke_browser.py dist/网络设备模拟器.html`（集成预览） | 0 | **4/4** |

**全量回归**：在 80b80c7 的副本上加上两行 @mod 后构建，再跑全部回归，结果和基线逐项对比（在 test/ 下执行）：
| 套件 | 基线 | 集成后 |
|---|---|---|
| r1–r8 真机对齐 | 14 / 20 / 17 / 17 / 16 / 16 / 27 / 5 全过，退出码 0 | 相同 |
| a6_check / acl_default / diag_int | 8/8 / 3/3 / 通过 | 相同 |
| cmd_gap + gap_table / cmd_ext | 742/743 / 华为 123、H3C 81… | 相同 |
| bgp_t、cw_err、dbg_t、ext_rt、func_partial、ping_ok、ui_check | 退出码 0 | 退出码 0 |
| nex_diag run_all / nex_cli run_all | 520/520 / 58/58 | 相同 |
| e2e_web / e2e_cli / e2e_edit / e2e_dblclick / e2e_lib / e2e_topo_mod / e2e_hist / zone_persist | — | 19/19 / 6/6 / 41/41 / 30/30 / 21/21 / 35/35 / 29/29 / 正常，退出码均为 0 |
| rt_cisco、rt_diff | 退出码 1 | 退出码 1，报错和基线完全相同（这两个是工具脚本，基线上本来就跑不过，与本批无关） |

开发中发现并已修掉的问题：
1. **读日志服务器地址时会在设备上新建字段**。最初版本调用了 NEX_VRPX.X 来读，这会给设备新建 xcfg 字段，导致 e2e_hist「删设备后撤销」那一项失败（28/29）。现在改成只读 `dev.xcfg` / `dev.cisco`，并新增一条用例：拔插线产生日志后，设备对象不得新增任何字段。修好后 e2e_hist 连跑 3 次都是 29/29。
2. **e2e_topo_mod 偶发超时**。集成预览上有 2 次卡在分区框标题定位那一步。为此把定时比对改成在浏览器空闲时执行，之后连跑 5 次都是 35/35；基线连跑 4 次也都是 35/35。

## 3. 真机原文对照与可信度
| 内容 | 来源 | 可信度 |
|---|---|---|
| 华为 logbuffer 缺省级别 warning、loghost 缺省 informational、logbuffer 缺省 512 条 | 华为 S 系列配置指南、维护宝典 | 手册原文 |
| 华为 IFPDT/4/IF_STATE、SHELL/5/CMDRECORD、OSPF/4/NBR_CHANGE_E、MSTP/6/SET_PORT_FORWARDING | 华为常见真机日志 | 常见原文 |
| 华为 trapbuffer 里的 IFNET/1/IF_LINKDOWN 告警 | — | 典型格式，未逐个版本核对 |
| H3C IFNET/3/PHY_UPDOWN、IFNET/5/LINK_UPDOWN、OSPF/5/OSPF_NBR_CHG、STP/6/STP_FORWARDING、SHELL/6/SHELL_CMD | H3C 常见真机日志 | 常见原文 |
| H3C 缺省级别 informational | — | 按手册缺省输出规则表，凭记忆，待 H 核对 |
| 思科 %LINK-3-UPDOWN、%LINEPROTO-5-UPDOWN、%LINK-5-CHANGED、%OSPF-5-ADJCHG、%SYS-5-CONFIG_I；show logging 版式 | 思科常见真机日志 | 常见原文 |
| 华为 / H3C / 思科光模块与环境回显 | — | 按常见真机版式；字段名对齐，数值为模拟值 |

## 4. 需要 H 知道 / 决定
1. **一处引擎差异，本批没改**：华为接口 shutdown 后，`display interface` 第一行引擎显示 `current state : DOWN`，真机是 `current state : Administratively DOWN`。测试里把它列为「对照差异」，没有算作失败。
2. **Syslog 去重的做法**：vrp_plus / comware 原来就会把配置命令以旧格式（`%%01` 前缀）发给日志服务器。为了不让服务器收到两条，本模块在执行前记下服务器上的行数，执行后把旧格式那一行替换成本模块的同一行。如果 H 以后在 vrp_plus / comware 里删掉旧的发送逻辑，这段代码不删也没影响。
3. **dbg_events.js 本来就有终端调试消息**（terminal monitor / debugging），和本模块互不影响。本模块只管缓冲区和 Syslog。
4. **H3C 的时间戳**：dbg_events 用的是 `%Dec 25 2026 …`，本模块按 Comware 7 用的是 `%Dec 25 hh:mm:ss:ms 2026`。两者是否统一，请 H 决定。

## 5. TODO / 未覆盖
- 华为 `display info-center`、`display channel`，H3C `display info-center`：未做。
- 按模块单独设置级别（`info-center source <模块>`）：未做，只支持 default。
- 思科缺省不记 STP 端口状态，所以没做思科 STP 日志；思科登录日志只有配置了 login on-success 时真机才会记，所以本模块没有对思科自动产生登录日志。
- 日志缓冲区刷新页面后清空，不进存档，这一点和真机重启后的行为一致。
- 光模块回显只覆盖 1G / 10G / 25G / 40G / 100G 的 SR 多模，没有做单模（LR）型号。
- `display interface` / `show interfaces` 的格式由引擎提供，本批只核对了 up / shutdown / 拔线三种状态的变化。
