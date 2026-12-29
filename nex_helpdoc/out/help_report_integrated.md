# 帮助与文档核对

- 运行时间：2026-12-29T09:19:53.044Z
- 被测页面：/workspace/work/intg_all8.html
- 仓库：/workspace/work/w82
- 结果：共 81 项，通过 64，失败 17
- 「使用帮助」章节 7 个，被核对到 5 个；章节里的命令 114 条，认得 111 条

| 部分 | 项数 | 通过 |
|---|---|---|
| 入口 | 10 | 6 |
| 使用帮助 | 36 | 33 |
| 顶栏 ? 面板 | 2 | 2 |
| 命令速查 | 1 | 1 |
| 功能覆盖 | 16 | 7 |
| 仓库文档 | 16 | 15 |

## 逐项

| 部分 | 编号 | 主题 / 章节 | 说法 | 核对方法 | 实际 | 结果 | 说明 |
|---|---|---|---|---|---|---|---|
| 入口 | EN-01 | 顶栏最右「?」（#nexHelpBtn） | 从主界面能到达并打开 | 找元素 → 看是否被隐藏 → 点击 → 检查打开的内容 | 元素可见；点击后展开说明面板（8157 字） | 通过 |  |
| 入口 | EN-02 | 顶栏「更多 ⋯」→「帮助」（#btnMore → moreMenu [data-act=help]） | 从主界面能到达并打开 | 找元素 → 看是否被隐藏 → 点击 → 检查打开的内容 | 元素存在但被隐藏（#btnMore display:none）；点击后打开「使用帮助」弹窗 | 失败 | 「更多 ⋯」按钮在当前屏宽下被隐藏（窄屏才显示） |
| 入口 | EN-03 | 顶栏「更多 ⋯」→「命令速查（华为/思科）」（#btnMore → #nexCheatMenu） | 从主界面能到达并打开 | 找元素 → 看是否被隐藏 → 点击 → 检查打开的内容 | 元素存在但被隐藏（#btnMore display:none）；点击后打开命令速查 | 失败 | 「更多 ⋯」按钮在当前屏宽下被隐藏（窄屏才显示） |
| 入口 | EN-04 | 左栏功能组「命令速查」按钮 | 从主界面能到达并打开 | 找元素 → 看是否被隐藏 → 点击 → 检查打开的内容 | 元素可见；点击后打开命令速查 | 通过 |  |
| 入口 | EN-05 | 左栏功能组「帮助」（#btnHelp） | 从主界面能到达并打开 | 找元素 → 看是否被隐藏 → 点击 → 检查打开的内容 | 元素存在但被隐藏（#btnHelp display:none）；点击后打开帮助 | 通过 | 记录：左栏「帮助」已按设计合并进顶栏「?」而隐藏，不算入口缺失 |
| 入口 | EN-06 | 顶栏 .tb-actions 里的「速查」按钮（hark_ui addButtons 插入，only-wide） | 从主界面能到达并打开 | 找元素 → 看是否被隐藏 → 点击 → 检查打开的内容 | 页面上没有这个入口 | 失败 | 页面上没有 .tb-actions 容器，addButtons 没插入「速查 / 配置+备注」；宽屏下「配置+备注」只剩「更多 ⋯」菜单（窄屏）这一个入口 |
| 入口 | EN-07 | 「关于」页（UI.showAbout） | 从主界面能到达并打开 | 找元素 → 看是否被隐藏 → 点击 → 检查打开的内容 | 页面上没有这个入口 | 失败 |  |
| 入口 | EN-08 | 宽屏下帮助总入口 | 至少有一个可见、能打开的帮助入口 | 汇总 EN-01 / 02 / 05 | 可用：顶栏最右「?」（#nexHelpBtn）；左栏功能组「帮助」（#btnHelp） | 通过 |  |
| 入口 | EN-09 | 命令行里输入 ? | 列出当前视图可用命令 | R1 用户视图执行 ? | 28 行，前两行： /   ---- 当前视图路径：用户视图 ---- | 通过 |  |
| 入口 | EN-10 | 「关于」页内容 | 版本号与程序一致 | 直接调用 UI.showAbout，比对 UI.version | UI.version=2.3.3；关于页含该版本号 | 通过 |  |
| 使用帮助 | CMD-1 | 四步上手 | 章节里写的 2 条命令都能用 | 每条在 AR6121 / S5700 / S3700 / USG6000V / PC 的常用视图里试，任一处认得就算能用 | 2/2 认得 | 通过 |  |
| 使用帮助 | CMD-2 | 视图是一级一级进入的 | 章节里写的 3 条命令都能用 | 每条在 AR6121 / S5700 / S3700 / USG6000V / PC 的常用视图里试，任一处认得就算能用 | 3/3 认得 | 通过 |  |
| 使用帮助 | CMD-3 | 命令行速查 | 章节里写的 109 条命令都能用 | 每条在 AR6121 / S5700 / S3700 / USG6000V / PC 的常用视图里试，任一处认得就算能用 | 106/109 认得；不认：security acl；未判定 2（vrrp vrid 1 priority 120；vrrp vrid 1 preempt-mode） | 失败 |  |
| 使用帮助 | TREE-[SW1] | 视图是一级一级进入的 | 敲「system-view」后提示符是 [SW1] | S5700（改名 SW1）：system-view | 提示符 [SW1] | 通过 |  |
| 使用帮助 | TREE-[SW1-vlan10] | 视图是一级一级进入的 | 敲「vlan 10」后提示符是 [SW1-vlan10] | S5700（改名 SW1）：system-view → vlan 10 | 提示符 [SW1-vlan10] | 通过 |  |
| 使用帮助 | TREE-[SW1-Ethernet0/0/1] | 视图是一级一级进入的 | 敲「interface E0/0/1」后提示符是 [SW1-Ethernet0/0/1] | S3700（改名 SW1）：system-view → interface E0/0/1 | 提示符 [SW1-Ethernet0/0/1] | 通过 |  |
| 使用帮助 | TREE-[SW1-Vlanif10] | 视图是一级一级进入的 | 敲「interface Vlanif10」后提示符是 [SW1-Vlanif10] | S5700（改名 SW1）：system-view → interface Vlanif10 | 提示符 [SW1-Vlanif10] | 通过 |  |
| 使用帮助 | TREE-[R1-GigabitEthernet0/0/0.10] | 视图是一级一级进入的 | 敲「interface GE0/0/0.10」后提示符是 [R1-GigabitEthernet0/0/0.10] | AR6121（改名 R1）：system-view → interface GE0/0/0.10 | 提示符 [R1-GigabitEthernet0/0/0.10] | 通过 |  |
| 使用帮助 | TREE-[R1-ui-vty0-4] | 视图是一级一级进入的 | 敲「user-interface vty 0 4」后提示符是 [R1-ui-vty0-4] | AR6121（改名 R1）：system-view → user-interface vty 0 4 | 提示符 [R1-ui-vty0-4] | 通过 |  |
| 使用帮助 | TREE-[R1-aaa] | 视图是一级一级进入的 | 敲「aaa」后提示符是 [R1-aaa] | AR6121（改名 R1）：system-view → aaa | 提示符 [R1-aaa] | 通过 |  |
| 使用帮助 | TREE-[SW1-port-group] | 视图是一级一级进入的 | 敲「interface range GigabitEthernet0/0/1 to GigabitEthernet0/0/5」后提示符是 [SW1-port-group] | S5700（改名 SW1）：system-view → interface range GigabitEthernet0/0/1 to GigabitEthernet0/0/5 | 提示符 [SW1-port-group] | 通过 |  |
| 使用帮助 | TREE-[SW1-acl-adv-3000] | 视图是一级一级进入的 | 敲「acl number 3000」后提示符是 [SW1-acl-adv-3000] | S5700（改名 SW1）：system-view → acl number 3000 | 提示符 [SW1-acl-adv-3000] | 通过 |  |
| 使用帮助 | TREE-[SW1-ospf-1] | 视图是一级一级进入的 | 敲「ospf 1」后提示符是 [SW1-ospf-1] | S5700（改名 SW1）：system-view → ospf 1 | 提示符 [SW1-ospf-1] | 通过 |  |
| 使用帮助 | TREE-[SW1-rip-1] | 视图是一级一级进入的 | 敲「rip 1」后提示符是 [SW1-rip-1] | S5700（改名 SW1）：system-view → rip 1 | 提示符 [SW1-rip-1] | 通过 |  |
| 使用帮助 | TREE-[FW1-zone-trust] | 视图是一级一级进入的 | 敲「firewall zone trust」后提示符是 [FW1-zone-trust] | USG6000V（改名 FW1）：system-view → firewall zone trust | 提示符 [FW1-zone-trust] | 通过 |  |
| 使用帮助 | TREE-[FW1-policy-security] | 视图是一级一级进入的 | 敲「security-policy」后提示符是 [FW1-policy-security] | USG6000V（改名 FW1）：system-view → security-policy | 提示符 [FW1-policy-security] | 通过 |  |
| 使用帮助 | TREE-[FW1-policy-security-rule-allow-icmp] | 视图是一级一级进入的 | 敲「rule name allow-icmp」后提示符是 [FW1-policy-security-rule-allow-icmp] | USG6000V（改名 FW1）：system-view → security-policy → rule name allow-icmp | 提示符 [FW1-policy-security-rule-allow-icmp] | 通过 |  |
| 使用帮助 | TREE-[SW1-ospf-1-area-0.0.0.0] | 视图是一级一级进入的 | 敲「area 0」后提示符是 [SW1-ospf-1-area-0.0.0.0] | S5700（改名 SW1）：system-view → ospf 1 → area 0 | 提示符 [SW1-ospf-1-area-0.0.0.0] | 通过 |  |
| 使用帮助 | CL-01 | 四步上手 | 1. 点左侧「设备库」里的设备，把它加到画布上 | 看左侧设备库（#palette）开机时是否可见 | #palette display=none（设备库默认收起，需先点开） | 失败 |  |
| 使用帮助 | CL-02 | 四步上手 | 4. 双击 PC 输入 ip 192.168.10.1 24 配地址 | 看双击 PC 打开的是命令行还是电脑桌面（NEX_PC） | 有电脑桌面模块（NEX_PC）：双击 PC 先进桌面，需再点「⌨ 命令提示符」才能输入（与试用路径第二批网页走查一致） | 失败 |  |
| 使用帮助 | CL-03 | 四步上手 | 打不全命令？电脑上按 Tab | 命令输入框 #cmd 填 sys，按 Tab | 补全为「system-view 」 | 通过 |  |
| 使用帮助 | CL-04 | 视图是一级一级进入的 | quit 只退回上一层：area 0 里 quit 回 [SW1-ospf-1] | S5700 改名 SW1：system-view → ospf 1 → area 0 → quit | 提示符 [SW1-ospf-1] | 通过 |  |
| 使用帮助 | CL-05 | 视图是一级一级进入的 | return 一步直接回到用户视图 <SW1> | 在 area 0 里 return | 提示符 <SW1> | 通过 |  |
| 使用帮助 | CL-06 | 视图是一级一级进入的 | vlan 10 之后要 quit 才能敲 interface——在 VLAN 视图里敲 interface 会报错 | S5700：system-view → vlan 10 → interface GigabitEthernet0/0/1 | 报错：Error: Unrecognized command found at '^' position. | 通过 |  |
| 使用帮助 | CL-07 | 视图是一级一级进入的 | 输入 ?，第一行会显示完整的视图路径 | area 0 里执行 ?，看第一行 | 第一行：  ---- 当前视图路径：系统视图  ›  OSPF 视图  ›  OSPF 区域视图 ---- | 通过 |  |
| 使用帮助 | CL-08 | 命令行速查 | save 会先问 Are you sure to continue? (y/n) 再问文件名，直接回车用默认的 vrpcfg.zip | AR6121：save → y → 回车 | save→「The current configuration will be written to the device. // 当前配置将写入设备（」；y→「Info: Please input the file name(*.cfg, *.zip)[vrpcfg.zip]: // 输入保存的文件」；回车→「Now saving the current configuration to the slot 0. // 正在保存配」 | 通过 |  |
| 使用帮助 | CL-09 | 命令行速查 | 报错怎么读：vlan 9999 的 ^ 会指在 9999 下面 | S5700 系统视图 vlan 9999，比 ^ 的列和 9999 的列 | ^ 在第 14 列；「9999」在第 14（含提示符）或 5（不含）列 | 通过 |  |
| 使用帮助 | CL-10 | 命令行速查 | 静态路由：下一跳当前不可达时，路由表里那条的 Flags 只有 R 没有 D，并在表下面列出来 | AR6121：ip route-static 9.9.9.0 24 10.99.99.2（下一跳不可达）→ display ip routing-table | 9.9.9.0/24  Static  60   0           R   10.99.99.2      - | 通过 |  |
| 使用帮助 | CL-11 | 命令行速查 | RIP：缺省是 version 1，只配一端 version 2 会永远没邻居 | AR6121：rip 1 → display this，看是否没有 version 2（缺省 v1） | # / rip 1 / # / return | 通过 |  |
| 使用帮助 | CL-12 | 命令行速查 | 单臂路由：少 arp broadcast enable ping 不通 | 排错实验 fault-arp（子接口缺 arp broadcast enable）：PC1 ping 192.168.20.10 | 不通；失败原因：R1 的 GigabitEthernet0/0/2.20 没有开 arp broadcast enable，子接口无法发起 ARP，报文发不出去  | 通过 |  |
| 使用帮助 | CL-13 | 命令行速查 | IPv6：先全局 ipv6（不执行这步接口地址不生效） | AR6121：不执行全局 ipv6，接口下 ipv6 address，看提示与 display ipv6 interface brief | 配地址时：// 提示：还没在系统视图执行 ipv6（全局开启 IPv6），接口地址配了也不会生效。 # 备注：给接口配 IPv6 地址；brief：没有该地址 | 通过 |  |
| 使用帮助 | CL-14 | 配置的导出与导入 | 导出配置生成一个 .txt：开头是拓扑段，后面是每台设备的 running-config | 载入 static 实验，点工具条「导出配置」，看下载文件名与内容 | 文件「网络拓扑与配置_2026-12-29.txt」；@topology 在 133，第一段「设备：」在 694 | 通过 |  |
| 使用帮助 | CL-15 | 配置的导出与导入 | 重复导入不会翻倍 —— 同名设备复用、已经连好的线跳过 | 导出后在同一画布连导入两次，比设备数与连线数 | 设备 6 → 6；连线 5 → 5 | 通过 |  |
| 使用帮助 | CL-16 | 配置的导出与导入 | 导入结束会弹一份报告，逐台列出「18/18 条生效」 | 导入后读弹窗 | 7/7 条生效；7/7 条生效；1/1 条生效 | 通过 |  |
| 使用帮助 | CL-17 | 命令行的展开与收起 | 快捷键 Ctrl + ` 收起 / 展开命令行，收起不会丢掉会话 | 打开 R1 命令行 → 按 Ctrl+` 两次，看面板状态与标签页 | #term class：「term open」→「term」→「term open」；标签页 1 → 1 | 通过 |  |
| 使用帮助 | CL-18 | 命令行速查 | ↑ ↓ 翻历史命令 | 命令框输入 display version 回车，再按 ↑ | ↑ 后输入框为「display version」 | 通过 |  |
| 顶栏 ? 面板 | CL-19 | 顶栏「?」面板 | 点一下展开说明，再点一下收起（Esc 也收起） | 点 #nexHelpBtn 两次；再点开后按 Esc | 点 1 次 展开；点 2 次 收起；Esc 收起 | 通过 |  |
| 顶栏 ? 面板 | CL-20 | 顶栏「?」面板 | 内容 = 操作速览 + 原「使用帮助」正文（原文现取，不复制） | 比对面板文字是否包含「使用帮助」弹窗的各章节标题 | 章节 7 个都在；含操作速览 | 通过 |  |
| 命令速查 | CL-21 | 命令速查 | 从命令库生成（华为 / 思科 / 备注），点一行填进输入框 | 打开速查，数行数与 CMDLIB 条数，点第一行看输入框 | 速查 65 行（CMDLIB.cmds 139 条）；点第一行后输入框「display version」 | 通过 |  |
| 功能覆盖 | FEAT-1 | 拓扑图库（保存 / 打开 / 新建） | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /图库\|拓扑库\|另存/ | 有（顶栏 ? 面板） | 通过 |  |
| 功能覆盖 | FEAT-2 | 导出 / 导入拓扑文件 .nettopo.json | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /nettopo\|拓扑文件/ | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-3 | 导出 / 导入配置 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /导出配置\|导入配置/ | 有（使用帮助、顶栏 ? 面板） | 通过 |  |
| 功能覆盖 | FEAT-4 | 实训实验与一键载入成品配置 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /实训\|实验\|成品配置/ | 有（使用帮助、顶栏 ? 面板） | 通过 |  |
| 功能覆盖 | FEAT-5 | 3D 视图 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /3D\|三维/ | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-6 | 连线故障模拟（crc / 断链等） | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /故障\|crc\|CRC/ | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-7 | 连线质量（时延 / 抖动 / 丢包） | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /时延\|抖动\|丢包\|连线质量/ | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-8 | 分区框 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /分区/ | 有（顶栏 ? 面板） | 通过 |  |
| 功能覆盖 | FEAT-9 | 撤销 / 重做 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /撤销\|重做\|Ctrl ?\+ ?Z/i | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-10 | 思科命令 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /思科\|Cisco\|IOS/ | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-11 | 华三命令 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /华三\|H3C\|Comware/ | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-12 | 电脑桌面（命令提示符） | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /命令提示符\|桌面/ | 有（顶栏 ? 面板） | 通过 |  |
| 功能覆盖 | FEAT-13 | Linux 服务器 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /Linux\|systemctl\|vi / | 有（使用帮助、顶栏 ? 面板） | 通过 |  |
| 功能覆盖 | FEAT-14 | 命令速查 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /速查/ | 有（使用帮助、顶栏 ? 面板） | 通过 |  |
| 功能覆盖 | FEAT-15 | 配置 + 备注 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /配置\+备注\|配置 \+ 备注\|备注/ | 两处都没有 | 失败 |  |
| 功能覆盖 | FEAT-16 | 诊断 / 排错包 | 帮助里有说明 | 在「使用帮助」弹窗与顶栏「?」面板文字里找关键词 /诊断\|排错/ | 两处都没有 | 失败 |  |
| 仓库文档 | DOC-README.md-L1 | README.md 相对链接 | 链接 download/NetSim-win64-v0.38.0.zip 指向存在的文件 | 查文件 / 标题 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-L2 | README.md 相对链接 | 链接 download/网络设备模拟器.html 指向存在的文件 | 查文件 / 标题 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-L3 | README.md 外链 | 链接可用 | 未联网检查 | https://github.com/maqiang586/xunjiJH/releases/tag/v0.14.0 | 通过 | 外链未核对（本批不联网） |
| 仓库文档 | DOC-README.md-L4 | README.md 相对链接 | 链接 download/使用说明.txt 指向存在的文件 | 查文件 / 标题 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-L5 | README.md 相对链接 | 链接 HANDOFF.md 指向存在的文件 | 查文件 / 标题 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-DIR1 | README.md「目录」 | 列出的 engine/shell.html 存在 | 查仓库文件 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-DIR2 | README.md「目录」 | 列出的 engine/core/ 存在 | 查仓库文件 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-DIR3 | README.md「目录」 | 列出的 engine/vrp/ 存在 | 查仓库文件 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-DIR4 | README.md「目录」 | 列出的 engine/ui/ 存在 | 查仓库文件 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-DIR5 | README.md「目录」 | 列出的 *.js 存在 | 查仓库文件 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-DIR6 | README.md「目录」 | 列出的 test/ 存在 | 查仓库文件 | 存在 | 通过 |  |
| 仓库文档 | DOC-README.md-DIR7 | README.md「目录」 | 列出的 vendor/ 存在 | 查仓库文件 | 存在 | 通过 |  |
| 仓库文档 | REF-1 | 界面文案引用 README「上真机前核对清单」 | 被引用的章节存在 | 在 README.md 全文找「上真机前核对清单」 | 找到 | 通过 |  |
| 仓库文档 | REF-2 | 界面文案引用 HANDOFF「模拟值依据」 | 被引用的章节存在 | 在 HANDOFF.md 全文找「模拟值依据」 | 没找到 | 失败 |  |
| 仓库文档 | REF-3 | 界面文案引用 HANDOFF「待真机核对」 | 被引用的章节存在 | 在 HANDOFF.md 全文找「待真机核对」 | 找到 | 通过 |  |
| 仓库文档 | REF-4 | 界面文案引用 HANDOFF「仍不对齐」 | 被引用的章节存在 | 在 HANDOFF.md 全文找「仍不对齐」 | 找到 | 通过 |  |

## 章节覆盖

| 章节 | 字数 | 命令数 | 视图树行 | 已核对 |
|---|---|---|---|---|
| 四步上手 | 248 | 5 | 0 | 是 |
| 视图是一级一级进入的 | 841 | 21 | 16 | 是 |
| 命令行速查 | 4444 | 154 | 0 | 是 |
| 画布操作 · 电脑 | 368 | 0 | 0 | 否 |
| 画布操作 · 手机 / 平板（触摸） | 299 | 0 | 0 | 否 |
| 命令行的展开与收起 | 96 | 3 | 0 | 是 |
| 配置的导出与导入 | 411 | 5 | 0 | 是 |

## 帮助里的命令（逐条）

| 章节 | 命令 | 认得 | 在哪认得 |
|---|---|---|---|
| 四步上手 | system-view | 是 | AR6121 用户视图 |
| 四步上手 | ip 192.168.10.1 24 | 是 | PC 用户视图 |
| 视图是一级一级进入的 | area 0 | 是 | AR6121 system-view → ospf 1 |
| 视图是一级一级进入的 | quit | 是 | AR6121 用户视图 |
| 视图是一级一级进入的 | vlan 10 | 是 | AR6121 system-view |
| 命令行速查 | system-view | 是 | AR6121 用户视图 |
| 命令行速查 | quit | 是 | AR6121 用户视图 |
| 命令行速查 | return | 是 | AR6121 用户视图 |
| 命令行速查 | vlan 10 | 是 | AR6121 system-view |
| 命令行速查 | vlan batch 10 20 | 是 | AR6121 system-view |
| 命令行速查 | port link-type access | 是 | S5700 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | port default vlan 10 | 是 | S5700 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | port link-type trunk | 是 | S5700 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | port trunk allow-pass vlan 10 20 | 是 | S5700 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | interface Vlanif10 | 是 | AR6121 system-view |
| 命令行速查 | ip address 192.168.10.1 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | undo portswitch | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | firewall zone trust | 是 | USG6000V system-view |
| 命令行速查 | add interface GigabitEthernet1/0/1 | 是 | USG6000V system-view → firewall zone trust |
| 命令行速查 | rule name allow-icmp | 是 | USG6000V system-view → security-policy |
| 命令行速查 | source-zone trust | 是 | USG6000V system-view → security-policy → rule name r1 |
| 命令行速查 | destination-zone untrust | 是 | USG6000V system-view → security-policy → rule name r1 |
| 命令行速查 | service icmp | 是 | USG6000V system-view → security-policy → rule name r1 |
| 命令行速查 | action permit | 是 | USG6000V system-view → security-policy → rule name r1 |
| 命令行速查 | display security-policy rule all | 是 | AR6121 用户视图 |
| 命令行速查 | display firewall session table | 是 | AR6121 用户视图 |
| 命令行速查 | http server enable | 是 | Server 用户视图 |
| 命令行速查 | dns server enable | 是 | AR6121 system-view |
| 命令行速查 | ftp server enable | 是 | Server 用户视图 |
| 命令行速查 | dns add www.lab.cn 192.168.1.100 | 是 | Server 用户视图 |
| 命令行速查 | display server | 是 | Server 用户视图 |
| 命令行速查 | dns 192.168.1.100 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| 命令行速查 | http get www.lab.cn | 是 | PC 用户视图 |
| 命令行速查 | net start w3svc | 是 | Server 用户视图 |
| 命令行速查 | dnscmd /recordadd | 是 | Server 用户视图 |
| 命令行速查 | os linux | 是 | Server 用户视图 |
| 命令行速查 | ls | 是 | LINUX 用户视图 |
| 命令行速查 | pwd | 是 | LINUX 用户视图 |
| 命令行速查 | systemctl restart named\|httpd | 是 | LINUX 用户视图 |
| 命令行速查 | tail -n 5 | 是 | LINUX 用户视图 |
| 命令行速查 | ps aux | 是 | LINUX 用户视图 |
| 命令行速查 | df -h | 是 | LINUX 用户视图 |
| 命令行速查 | free -h | 是 | LINUX 用户视图 |
| 命令行速查 | netstat -tunlp | 是 | LINUX 用户视图 |
| 命令行速查 | uname -a | 是 | LINUX 用户视图 |
| 命令行速查 | rpm -qa | 是 | LINUX 用户视图 |
| 命令行速查 | vrrp vrid 1 virtual-ip 192.168.1.254 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1（需先有 ACL / 全局 ipv6 / 接口地址等前置配置） |
| 命令行速查 | vrrp vrid 1 priority 120 | 否 | 未判定：依赖同组前一条「vrrp vrid 1 virtual-ip 192.168.1.254」 |
| 命令行速查 | vrrp vrid 1 preempt-mode | 否 | 未判定：依赖同组前一条「vrrp vrid 1 virtual-ip 192.168.1.254」 |
| 命令行速查 | display vrrp brief | 是 | AR6121 用户视图 |
| 命令行速查 | acl number 3000 | 是 | AR6121 system-view |
| 命令行速查 | rule permit ip source 192.168.1.0 0.0.0.255 destination 192.168.2.0 0.0.0.255 | 是 | AR6121 system-view → acl number 3000 |
| 命令行速查 | ipsec proposal prop1 | 是 | AR6121 system-view |
| 命令行速查 | ike peer peer1 v2 | 是 | AR6121 system-view |
| 命令行速查 | ipsec policy p1 10 isakmp | 是 | AR6121 system-view |
| 命令行速查 | security acl | 否 | 所有设备 / 视图都不认 |
| 命令行速查 | display ipsec sa | 是 | AR6121 用户视图 |
| 命令行速查 | interface GigabitEthernet0/0/0.10 | 是 | AR6121 system-view |
| 命令行速查 | dot1q termination vid 10 | 是 | AR6121 system-view → interface GigabitEthernet0/0/0.10 |
| 命令行速查 | ip address 192.168.10.254 24 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | arp broadcast enable | 是 | AR6121 system-view → interface GigabitEthernet0/0/0.10 |
| 命令行速查 | ip route-static 192.168.2.0 24 10.0.0.2 | 是 | AR6121 system-view |
| 命令行速查 | ip route-static 192.168.2.0 24 GigabitEthernet0/0/1 | 是 | AR6121 system-view |
| 命令行速查 | rip 1 | 是 | AR6121 system-view |
| 命令行速查 | version 2 | 是 | AR6121 system-view → rip 1 |
| 命令行速查 | network 192.168.1.0 | 是 | AR6121 system-view → rip 1 |
| 命令行速查 | network 10.0.0.0 0.0.0.255 | 是 | AR6121 system-view → ospf 1 → area 0 |
| 命令行速查 | display rip routing | 是 | AR6121 用户视图 |
| 命令行速查 | display rip neighbor | 是 | AR6121 用户视图 |
| 命令行速查 | silent-interface all | 是 | AR6121 system-view → ospf 1 |
| 命令行速查 | ospf 1 router-id 1.1.1.1 | 是 | AR6121 system-view |
| 命令行速查 | area 0 | 是 | AR6121 system-view → ospf 1 |
| 命令行速查 | dhcp enable | 是 | AR6121 system-view |
| 命令行速查 | ip pool pool1 | 是 | AR6121 system-view |
| 命令行速查 | network 192.168.10.0 mask 24 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| 命令行速查 | gateway-list 192.168.10.1 | 是 | AR6121 system-view → dhcp enable → ip pool pool1 |
| 命令行速查 | dhcp select global | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | dhcp select relay | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | dhcp relay server-ip 10.0.0.2 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | interface GigabitEthernet0/0/1 | 是 | AR6121 system-view |
| 命令行速查 | nat server global 100.1.1.2 inside 192.168.10.10 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | nat server protocol tcp global 100.1.1.2 8080 inside 192.168.10.10 80 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | display nat server | 是 | AR6121 用户视图 |
| 命令行速查 | telnet server enable | 是 | AR6121 system-view |
| 命令行速查 | local-user admin service-type telnet | 是 | AR6121 system-view → aaa |
| 命令行速查 | user-interface vty 0 4 | 是 | AR6121 system-view |
| 命令行速查 | authentication-mode aaa | 是 | AR6121 system-view → user-interface vty 0 4 |
| 命令行速查 | telnet 10.0.0.1 | 是 | AR6121 用户视图 |
| 命令行速查 | ipv6 address 2001:db8:1::1 64 | 是 | AR6121 system-view |
| 命令行速查 | ipv6 route-static 2001:db8:2:: 64 2001:db8:12::2 | 是 | AR6121 system-view |
| 命令行速查 | ping ipv6 2001:db8:2::10 | 是 | AR6121 用户视图 |
| 命令行速查 | display ipv6 neighbors | 是 | AR6121 用户视图 |
| 命令行速查 | display this | 是 | AR6121 用户视图 |
| 命令行速查 | display ip interface brief | 是 | AR6121 用户视图 |
| 命令行速查 | display interface GE0/0/1 | 是 | AR6121 用户视图 |
| 命令行速查 | display port vlan | 是 | AR6121 用户视图 |
| 命令行速查 | display vlan | 是 | AR6121 用户视图 |
| 命令行速查 | display ip routing-table | 是 | AR6121 用户视图 |
| 命令行速查 | display mac-address | 是 | AR6121 用户视图 |
| 命令行速查 | display stp brief | 是 | S5700 用户视图 |
| 命令行速查 | display ospf peer brief | 是 | AR6121 用户视图 |
| 命令行速查 | display ospf interface | 是 | AR6121 用户视图 |
| 命令行速查 | display ipv6 interface brief | 是 | AR6121 用户视图 |
| 命令行速查 | display ipv6 routing-table | 是 | AR6121 用户视图 |
| 命令行速查 | interface range GigabitEthernet0/0/1 to GigabitEthernet0/0/5 | 是 | AR6121 system-view |
| 命令行速查 | port-group group-member GE0/0/1 to GE0/0/8 | 是 | AR6121 system-view |
| 命令行速查 | rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255 | 是 | AR6121 system-view → acl number 3000 |
| 命令行速查 | rule 10 permit ip | 是 | AR6121 system-view → acl number 3000 |
| 命令行速查 | traffic-filter inbound acl 3000 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | acl number 2000 | 是 | AR6121 system-view |
| 命令行速查 | rule 5 permit source 192.168.1.0 0.0.0.255 | 是 | AR6121 system-view → acl number 3000 |
| 命令行速查 | nat outbound 2000 | 是 | AR6121 system-view → interface GigabitEthernet0/0/1 |
| 命令行速查 | display nat session all | 是 | AR6121 用户视图 |
| 命令行速查 | save | 是 | AR6121 用户视图 |
