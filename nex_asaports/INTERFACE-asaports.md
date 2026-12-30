# INTERFACE · NEX_ASAPORTS ASA 端口名清单（2026-12-30 第 3 批）· 小哈

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_asaports/asaports_inventory.js <网络设备模拟器.html> [--src 仓库目录] [--devpanel devpanel_report.json] [--out 目录] [--name 名]` | 在页面里收集 ASA5506 端口名在各上下文的写法，出清单、映射表提案、不一致项、对账，并复核 2026-12-29 设备面板核对里 ASA5506 的 5 项失败；退出码 0 / 2 |
| `require('nex_asaports/asaports_inventory.js')` | 导出 `parsePort(raw)`、`analyze({ occ, portsInEngine })`、`USER_VISIBLE`、`CTX_NAME`，可离线复用 |
| `node nex_asaports/selftest/selftest.js <页面> [仓库目录] [devpanel_report.json]` | 自测 |

## 上下文（12 类，全部来自运行中的页面或仓库源码）
| 代码 | 上下文 | 用户可见 | 取法 |
|---|---|---|---|
| ENG | 引擎模板（设备内部名） | 否 | `NE.TEMPLATES.ASA5506.ports` |
| DESC | 模板说明 | 是 | `desc` 字面出现的端口（「1/1–1/8」只记两端） |
| CARD | 画布真机面板 | 是 | 端口标签文字 + 悬停 title |
| PANEL | 查看 / 编辑设备 | 是 | 端口表第一列 |
| CLI_SHOWIF / CLI_RUN / CLI_NAMEIF | CLI 输出 | 是 | show interface、show running-config 的 interface 行、show nameif（套用 c-asa 成品配置后） |
| CLI_IN | CLI 输入 | 是 | 每个口试 `interface GigabitEthernet1/N`、`GigabitEthernet1/0/N`、`g1/N` 是否进入 config-if |
| EXPORT | 导出文本 | 是 | c-asa 拓扑导出的 @cable 行与 ASA 设备段 interface 行 |
| IMPORT | 导入 | 是 | @cable 原样（三段式）与改成两段式各导一次，看连线能否还原 |
| LAB | 实验 c-asa | 是 | 步骤文字（含 nameif）、拓扑连线与对端、成品配置（含 nameif） |
| SRC | 仓库源码 / 测试 | 否 | 两段式写法（GigabitEthernet1/N、Gi1/N、g1/N）；三段式 1/0/N 也被 C9300 用，无法归属，不计 |

## 输出
`<名>.json`：`summary{ports, contexts, occurrences, entries, inconsistencies, canonicalForm, visA, visB}`、`reconcile{entriesVsOcc, perCtxVsOcc, perCtxForms, inconsVsCells, portsNotInvented}`、`perCtx`、`mapping[]`、`incons[]`、`recheck5{devpanelFails, list[]}`、`panelWrite`、`stateCmp`、`labInfo`、`entries[]`、`occ[]`。
规范名提案规则：用户可见上下文里出现次数多的形式；引擎内部名保留作内部 id。**只是提案，没改任何代码或数据。**

## 依赖
Node ≥ 18 + jsdom；`--src` 指向 xunjiJH 仓库根目录（本次用 82c68a8 的工作副本）。
