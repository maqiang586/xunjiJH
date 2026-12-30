# ASA 端口名清单

- 运行时间：2026-12-30T01:32:46.277Z
- 被测页面：/workspace/work/w82/dist/网络设备模拟器.html
- 源码目录：/workspace/work/base82
- 端口 8 个（只列实际见到的：1、2、3、4、5、6、7、8）；上下文 12 类；出现 124 次；清单条目 111；不一致项 33
- 用户可见上下文里：两段式 1/N 出现 54 次，三段式 1/0/N 出现 41 次 → 提案规范形式：GigabitEthernet1/N（两段式）
- 对账：entriesVsOcc ✔，perCtxVsOcc ✔，perCtxForms ✔，inconsVsCells ✔，portsNotInvented ✔

## 各上下文出现次数

| 上下文 | 用户可见 | 出现 | 三段式 1/0/N | 两段式 1/N |
|---|---|---|---|---|
| 引擎模板（内部名） | 否 | 8 | 8 | 0 |
| 模板说明 desc | 是 | 2 | 0 | 2 |
| 画布真机面板 | 是 | 16 | 16 | 0 |
| 查看 / 编辑设备面板 | 是 | 8 | 8 | 0 |
| CLI show interface | 是 | 8 | 0 | 8 |
| CLI show running-config | 是 | 8 | 0 | 8 |
| CLI show nameif | 是 | 3 | 0 | 3 |
| CLI 输入接受 | 是 | 24 | 8 | 16 |
| 导出文本 | 是 | 11 | 3 | 8 |
| 导入还原 | 是 | 6 | 3 | 3 |
| 实验 c-asa | 是 | 9 | 3 | 6 |
| 仓库源码 / 测试 | 否 | 21 | 0 | 21 |

## 映射表（提案，只记录，未改任何代码 / 数据）

| 端口 | 提案规范名 | 引擎内部名 | CLI 显示 | CLI 缩写 | 画布标签 | 实际见到的写法 |
|---|---|---|---|---|---|---|
| 1 | GigabitEthernet1/1 | GigabitEthernet1/0/1 | GigabitEthernet1/1 | Gi1/1 | GE1/0/1 | GigabitEthernet1/0/1、GigabitEthernet1/1、GE1/0/1、g1/1、Gi1/1 |
| 2 | GigabitEthernet1/2 | GigabitEthernet1/0/2 | GigabitEthernet1/2 | Gi1/2 | GE1/0/2 | GigabitEthernet1/0/2、GE1/0/2、GigabitEthernet1/2、g1/2、Gi1/2 |
| 3 | GigabitEthernet1/3 | GigabitEthernet1/0/3 | GigabitEthernet1/3 | Gi1/3 | GE1/0/3 | GigabitEthernet1/0/3、GE1/0/3、GigabitEthernet1/3、g1/3、Gi1/3 |
| 4 | GigabitEthernet1/4 | GigabitEthernet1/0/4 | GigabitEthernet1/4 | Gi1/4 | GE1/0/4 | GigabitEthernet1/0/4、GE1/0/4、GigabitEthernet1/4、g1/4 |
| 5 | GigabitEthernet1/5 | GigabitEthernet1/0/5 | GigabitEthernet1/5 | Gi1/5 | GE1/0/5 | GigabitEthernet1/0/5、GE1/0/5、GigabitEthernet1/5、g1/5 |
| 6 | GigabitEthernet1/6 | GigabitEthernet1/0/6 | GigabitEthernet1/6 | Gi1/6 | GE1/0/6 | GigabitEthernet1/0/6、GE1/0/6、GigabitEthernet1/6、g1/6 |
| 7 | GigabitEthernet1/7 | GigabitEthernet1/0/7 | GigabitEthernet1/7 | Gi1/7 | GE1/0/7 | GigabitEthernet1/0/7、GE1/0/7、GigabitEthernet1/7、g1/7 |
| 8 | GigabitEthernet1/8 | GigabitEthernet1/0/8 | GigabitEthernet1/8 | Gi1/8 | GE1/0/8 | GigabitEthernet1/0/8、GigabitEthernet1/8、GE1/0/8、g1/8 |

## 不一致项

| 端口 | 上下文 | 类别 | 写法 |
|---|---|---|---|
| 1 | 画布真机面板 | 显示为非规范写法 | GE1/0/1、GigabitEthernet1/0/1 |
| 1 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/1 |
| 1 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/1 |
| 1 | 导出文本 | 显示为非规范写法 | GigabitEthernet1/0/1 |
| 1 | 导入还原 | 显示为非规范写法 | GigabitEthernet1/0/1 |
| 1 | 实验 c-asa | 显示为非规范写法 | GigabitEthernet1/0/1 |
| 2 | 画布真机面板 | 显示为非规范写法 | GE1/0/2、GigabitEthernet1/0/2 |
| 2 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/2 |
| 2 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/2 |
| 2 | 导出文本 | 显示为非规范写法 | GigabitEthernet1/0/2 |
| 2 | 导入还原 | 显示为非规范写法 | GigabitEthernet1/0/2 |
| 2 | 实验 c-asa | 显示为非规范写法 | GigabitEthernet1/0/2 |
| 3 | 画布真机面板 | 显示为非规范写法 | GE1/0/3、GigabitEthernet1/0/3 |
| 3 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/3 |
| 3 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/3 |
| 3 | 导出文本 | 显示为非规范写法 | GigabitEthernet1/0/3 |
| 3 | 导入还原 | 显示为非规范写法 | GigabitEthernet1/0/3 |
| 3 | 实验 c-asa | 显示为非规范写法 | GigabitEthernet1/0/3 |
| 4 | 画布真机面板 | 显示为非规范写法 | GE1/0/4、GigabitEthernet1/0/4 |
| 4 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/4 |
| 4 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/4 |
| 5 | 画布真机面板 | 显示为非规范写法 | GE1/0/5、GigabitEthernet1/0/5 |
| 5 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/5 |
| 5 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/5 |
| 6 | 画布真机面板 | 显示为非规范写法 | GE1/0/6、GigabitEthernet1/0/6 |
| 6 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/6 |
| 6 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/6 |
| 7 | 画布真机面板 | 显示为非规范写法 | GE1/0/7、GigabitEthernet1/0/7 |
| 7 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/7 |
| 7 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/7 |
| 8 | 画布真机面板 | 显示为非规范写法 | GE1/0/8、GigabitEthernet1/0/8 |
| 8 | 查看 / 编辑设备面板 | 显示为非规范写法 | GigabitEthernet1/0/8 |
| 8 | CLI 输入接受 | 宽松：也接受非规范写法 | GigabitEthernet1/0/8 |

## 复核 2026-12-29 设备面板核对里 ASA5506 的 5 项失败

当时失败项：P2b、P8、D8、D10、D11

| 项 | 当时检查 | 牵涉上下文 | 复核结论 | 依据 |
|---|---|---|---|---|
| P2b | 说明里点名的端口名存在 | 模板说明 desc ↔ 引擎模板（内部名） | 显示不一致 | 说明写 GigabitEthernet1/1–1/8（与 CLI 显示一致），引擎内部名 1/0/N；用户在画布 / 面板看到的是 1/0/N。不是功能错误，是两套名字 |
| P8 | 命令行接口列表 = 引擎端口 | CLI show interface ↔ 引擎模板（内部名） | 显示不一致（核对脚本按内部名比对） | show interface 列出 1/1…1/8，正是 hark_cisco.js cName() 有意把 1/0/N 显示成 1/N；8 个口一个不缺。核对脚本用内部名找，所以 0/8 |
| D8 | 新设备端口开关：面板 = 命令行 | 查看 / 编辑设备面板 ↔ CLI show interface | 无行为问题（核对脚本找不到行） | 按端口号对齐后：1一致、2一致、3一致、4一致、5一致、6一致、7一致、8一致（面板全为「关」，CLI 全为 administratively down） |
| D10 | 面板改描述 → 配置 description | 查看 / 编辑设备面板 ↔ CLI show running-config | 无行为问题（写进了 1/4 段） | 面板改 1/0/4 的描述后，show running-config 的 interface GigabitEthernet1/4 段有 description；配置里没有 1/0/4 段 |
| D11 | 面板关端口 → 配置 shutdown | 查看 / 编辑设备面板 ↔ CLI show running-config | 无行为问题（写进了 1/5 段） | 面板关 1/0/5 后，interface GigabitEthernet1/5 段有 shutdown；配置里没有 1/0/5 段 |

其他：c-asa 实验导入 @cable 三段式还原 3 / 3 条，改两段式后还原 0 条；ASA 设备段重放 65/65。


## 清单（端口 × 上下文 × 原始写法）

| 端口 | 上下文 | 原始写法 | 形式 | 次数 | nameif | 对端 / 接受 | 位置 |
|---|---|---|---|---|---|---|---|
| 1 | 引擎模板（内部名） | GigabitEthernet1/0/1 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[0] |
| 1 | 模板说明 desc | GigabitEthernet1/1 | 两段式 | 1 |  |  | desc「ASA 5506-X：8×GE（GigabitEthernet1/1–1/8）」 |
| 1 | 画布真机面板 | GE1/0/1 | 三段式缩写 | 1 |  |  | 端口标签 #1 |
| 1 | 画布真机面板 | GigabitEthernet1/0/1 | 三段式 | 1 |  |  | 端口悬停 title #1 |
| 1 | 查看 / 编辑设备面板 | GigabitEthernet1/0/1 | 三段式 | 1 |  |  | 端口表第 1 行 |
| 1 | CLI show interface | GigabitEthernet1/1 | 两段式 | 1 |  |  | show interface 第 2 行 |
| 1 | CLI show running-config | GigabitEthernet1/1 | 两段式 | 1 |  |  | show running-config 第 13 行 |
| 1 | CLI show nameif | GigabitEthernet1/1 | 两段式 | 1 | outside |  | show nameif 第 2 行 |
| 1 | CLI 输入接受 | GigabitEthernet1/1 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/1 |
| 1 | CLI 输入接受 | GigabitEthernet1/0/1 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/1 |
| 1 | CLI 输入接受 | g1/1 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/1 |
| 1 | 导出文本 | GigabitEthernet1/0/1 | 三段式 | 1 |  |  | @cable（第 14 行） |
| 1 | 导出文本 | GigabitEthernet1/1 | 两段式 | 1 |  |  | ASA 设备段 interface（第 32 行） |
| 1 | 导入还原 | GigabitEthernet1/1 | 两段式 | 1 |  |  | @cable 改成两段式后导入 |
| 1 | 导入还原 | GigabitEthernet1/0/1 | 三段式 | 1 |  |  | @cable 原样（三段式）导入 |
| 1 | 实验 c-asa | Gi1/1 | 两段式缩写 | 1 | outside |  | 步骤 1 |
| 1 | 实验 c-asa | GigabitEthernet1/0/1 | 三段式 | 1 |  | NET | 实验拓扑连线（引擎） |
| 1 | 实验 c-asa | g1/1 | 两段式缩写 | 1 | outside |  | 成品配置第 4 条 |
| 1 | 仓库源码 / 测试 | GigabitEthernet1/1 | 两段式 | 9 |  |  | cmdlib_cisco.js:285；hark_cisco.js:33；hark_cisco.js:611；nex_cli/test/repo_lib/cmdlib_cisco.js:281… |
| 1 | 仓库源码 / 测试 | Gi1/1 | 两段式缩写 | 1 |  |  | labs_cisco.js:82 |
| 1 | 仓库源码 / 测试 | g1/1 | 两段式缩写 | 1 |  |  | labs_cisco.js:129 |
| 2 | 引擎模板（内部名） | GigabitEthernet1/0/2 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[1] |
| 2 | 画布真机面板 | GE1/0/2 | 三段式缩写 | 1 |  |  | 端口标签 #2 |
| 2 | 画布真机面板 | GigabitEthernet1/0/2 | 三段式 | 1 |  |  | 端口悬停 title #2 |
| 2 | 查看 / 编辑设备面板 | GigabitEthernet1/0/2 | 三段式 | 1 |  |  | 端口表第 2 行 |
| 2 | CLI show interface | GigabitEthernet1/2 | 两段式 | 1 |  |  | show interface 第 3 行 |
| 2 | CLI show running-config | GigabitEthernet1/2 | 两段式 | 1 |  |  | show running-config 第 19 行 |
| 2 | CLI show nameif | GigabitEthernet1/2 | 两段式 | 1 | inside |  | show nameif 第 3 行 |
| 2 | CLI 输入接受 | GigabitEthernet1/2 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/2 |
| 2 | CLI 输入接受 | GigabitEthernet1/0/2 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/2 |
| 2 | CLI 输入接受 | g1/2 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/2 |
| 2 | 导出文本 | GigabitEthernet1/0/2 | 三段式 | 1 |  |  | @cable（第 12 行） |
| 2 | 导出文本 | GigabitEthernet1/2 | 两段式 | 1 |  |  | ASA 设备段 interface（第 38 行） |
| 2 | 导入还原 | GigabitEthernet1/2 | 两段式 | 1 |  |  | @cable 改成两段式后导入 |
| 2 | 导入还原 | GigabitEthernet1/0/2 | 三段式 | 1 |  |  | @cable 原样（三段式）导入 |
| 2 | 实验 c-asa | Gi1/2 | 两段式缩写 | 1 | inside |  | 步骤 1 |
| 2 | 实验 c-asa | GigabitEthernet1/0/2 | 三段式 | 1 |  | PC1 | 实验拓扑连线（引擎） |
| 2 | 实验 c-asa | g1/2 | 两段式缩写 | 1 | inside |  | 成品配置第 8 条 |
| 2 | 仓库源码 / 测试 | GigabitEthernet1/2 | 两段式 | 6 |  |  | cmdlib_cisco.js:285；nex_cli/test/repo_lib/cmdlib_cisco.js:281；test/cmd_ext.js:124；test/cmd_gap.js:164… |
| 2 | 仓库源码 / 测试 | Gi1/2 | 两段式缩写 | 1 |  |  | labs_cisco.js:82 |
| 2 | 仓库源码 / 测试 | g1/2 | 两段式缩写 | 1 |  |  | labs_cisco.js:129 |
| 3 | 引擎模板（内部名） | GigabitEthernet1/0/3 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[2] |
| 3 | 画布真机面板 | GE1/0/3 | 三段式缩写 | 1 |  |  | 端口标签 #3 |
| 3 | 画布真机面板 | GigabitEthernet1/0/3 | 三段式 | 1 |  |  | 端口悬停 title #3 |
| 3 | 查看 / 编辑设备面板 | GigabitEthernet1/0/3 | 三段式 | 1 |  |  | 端口表第 3 行 |
| 3 | CLI show interface | GigabitEthernet1/3 | 两段式 | 1 |  |  | show interface 第 4 行 |
| 3 | CLI show running-config | GigabitEthernet1/3 | 两段式 | 1 |  |  | show running-config 第 25 行 |
| 3 | CLI show nameif | GigabitEthernet1/3 | 两段式 | 1 | dmz |  | show nameif 第 4 行 |
| 3 | CLI 输入接受 | GigabitEthernet1/3 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/3 |
| 3 | CLI 输入接受 | GigabitEthernet1/0/3 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/3 |
| 3 | CLI 输入接受 | g1/3 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/3 |
| 3 | 导出文本 | GigabitEthernet1/0/3 | 三段式 | 1 |  |  | @cable（第 13 行） |
| 3 | 导出文本 | GigabitEthernet1/3 | 两段式 | 1 |  |  | ASA 设备段 interface（第 44 行） |
| 3 | 导入还原 | GigabitEthernet1/3 | 两段式 | 1 |  |  | @cable 改成两段式后导入 |
| 3 | 导入还原 | GigabitEthernet1/0/3 | 三段式 | 1 |  |  | @cable 原样（三段式）导入 |
| 3 | 实验 c-asa | Gi1/3 | 两段式缩写 | 1 | dmz |  | 步骤 1 |
| 3 | 实验 c-asa | GigabitEthernet1/0/3 | 三段式 | 1 |  | WEB | 实验拓扑连线（引擎） |
| 3 | 实验 c-asa | g1/3 | 两段式缩写 | 1 | dmz |  | 成品配置第 12 条 |
| 3 | 仓库源码 / 测试 | Gi1/3 | 两段式缩写 | 1 |  |  | labs_cisco.js:82 |
| 3 | 仓库源码 / 测试 | g1/3 | 两段式缩写 | 1 |  |  | labs_cisco.js:130 |
| 4 | 引擎模板（内部名） | GigabitEthernet1/0/4 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[3] |
| 4 | 画布真机面板 | GE1/0/4 | 三段式缩写 | 1 |  |  | 端口标签 #4 |
| 4 | 画布真机面板 | GigabitEthernet1/0/4 | 三段式 | 1 |  |  | 端口悬停 title #4 |
| 4 | 查看 / 编辑设备面板 | GigabitEthernet1/0/4 | 三段式 | 1 |  |  | 端口表第 4 行 |
| 4 | CLI show interface | GigabitEthernet1/4 | 两段式 | 1 |  |  | show interface 第 5 行 |
| 4 | CLI show running-config | GigabitEthernet1/4 | 两段式 | 1 |  |  | show running-config 第 31 行 |
| 4 | CLI 输入接受 | GigabitEthernet1/4 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/4 |
| 4 | CLI 输入接受 | GigabitEthernet1/0/4 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/4 |
| 4 | CLI 输入接受 | g1/4 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/4 |
| 4 | 导出文本 | GigabitEthernet1/4 | 两段式 | 1 |  |  | ASA 设备段 interface（第 50 行） |
| 5 | 引擎模板（内部名） | GigabitEthernet1/0/5 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[4] |
| 5 | 画布真机面板 | GE1/0/5 | 三段式缩写 | 1 |  |  | 端口标签 #5 |
| 5 | 画布真机面板 | GigabitEthernet1/0/5 | 三段式 | 1 |  |  | 端口悬停 title #5 |
| 5 | 查看 / 编辑设备面板 | GigabitEthernet1/0/5 | 三段式 | 1 |  |  | 端口表第 5 行 |
| 5 | CLI show interface | GigabitEthernet1/5 | 两段式 | 1 |  |  | show interface 第 6 行 |
| 5 | CLI show running-config | GigabitEthernet1/5 | 两段式 | 1 |  |  | show running-config 第 37 行 |
| 5 | CLI 输入接受 | GigabitEthernet1/5 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/5 |
| 5 | CLI 输入接受 | GigabitEthernet1/0/5 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/5 |
| 5 | CLI 输入接受 | g1/5 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/5 |
| 5 | 导出文本 | GigabitEthernet1/5 | 两段式 | 1 |  |  | ASA 设备段 interface（第 56 行） |
| 6 | 引擎模板（内部名） | GigabitEthernet1/0/6 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[5] |
| 6 | 画布真机面板 | GE1/0/6 | 三段式缩写 | 1 |  |  | 端口标签 #6 |
| 6 | 画布真机面板 | GigabitEthernet1/0/6 | 三段式 | 1 |  |  | 端口悬停 title #6 |
| 6 | 查看 / 编辑设备面板 | GigabitEthernet1/0/6 | 三段式 | 1 |  |  | 端口表第 6 行 |
| 6 | CLI show interface | GigabitEthernet1/6 | 两段式 | 1 |  |  | show interface 第 7 行 |
| 6 | CLI show running-config | GigabitEthernet1/6 | 两段式 | 1 |  |  | show running-config 第 43 行 |
| 6 | CLI 输入接受 | GigabitEthernet1/6 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/6 |
| 6 | CLI 输入接受 | GigabitEthernet1/0/6 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/6 |
| 6 | CLI 输入接受 | g1/6 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/6 |
| 6 | 导出文本 | GigabitEthernet1/6 | 两段式 | 1 |  |  | ASA 设备段 interface（第 62 行） |
| 7 | 引擎模板（内部名） | GigabitEthernet1/0/7 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[6] |
| 7 | 画布真机面板 | GE1/0/7 | 三段式缩写 | 1 |  |  | 端口标签 #7 |
| 7 | 画布真机面板 | GigabitEthernet1/0/7 | 三段式 | 1 |  |  | 端口悬停 title #7 |
| 7 | 查看 / 编辑设备面板 | GigabitEthernet1/0/7 | 三段式 | 1 |  |  | 端口表第 7 行 |
| 7 | CLI show interface | GigabitEthernet1/7 | 两段式 | 1 |  |  | show interface 第 8 行 |
| 7 | CLI show running-config | GigabitEthernet1/7 | 两段式 | 1 |  |  | show running-config 第 49 行 |
| 7 | CLI 输入接受 | GigabitEthernet1/7 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/7 |
| 7 | CLI 输入接受 | GigabitEthernet1/0/7 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/7 |
| 7 | CLI 输入接受 | g1/7 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/7 |
| 7 | 导出文本 | GigabitEthernet1/7 | 两段式 | 1 |  |  | ASA 设备段 interface（第 68 行） |
| 8 | 引擎模板（内部名） | GigabitEthernet1/0/8 | 三段式 | 1 |  |  | NE.TEMPLATES.ASA5506.ports[7] |
| 8 | 模板说明 desc | GigabitEthernet1/8 | 两段式 | 1 |  |  | desc「ASA 5506-X：8×GE（GigabitEthernet1/1–1/8）」 |
| 8 | 画布真机面板 | GE1/0/8 | 三段式缩写 | 1 |  |  | 端口标签 #8 |
| 8 | 画布真机面板 | GigabitEthernet1/0/8 | 三段式 | 1 |  |  | 端口悬停 title #8 |
| 8 | 查看 / 编辑设备面板 | GigabitEthernet1/0/8 | 三段式 | 1 |  |  | 端口表第 8 行 |
| 8 | CLI show interface | GigabitEthernet1/8 | 两段式 | 1 |  |  | show interface 第 9 行 |
| 8 | CLI show running-config | GigabitEthernet1/8 | 两段式 | 1 |  |  | show running-config 第 55 行 |
| 8 | CLI 输入接受 | GigabitEthernet1/8 | 两段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/8 |
| 8 | CLI 输入接受 | GigabitEthernet1/0/8 | 三段式 | 1 |  | 接受 | configure terminal → interface GigabitEthernet1/0/8 |
| 8 | CLI 输入接受 | g1/8 | 两段式缩写 | 1 |  | 接受 | configure terminal → interface g1/8 |
| 8 | 导出文本 | GigabitEthernet1/8 | 两段式 | 1 |  |  | ASA 设备段 interface（第 74 行） |
