# INTERFACE · NEX_LABSTEPS 实验步骤说明核对（第二批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_labsteps/labsteps_verify.js <网络设备模拟器.html> [--out 目录] [--name 名] [--only id1,id2]` | 核对全部（或指定）实验的说明，写 md / json；退出码 0 = 跑完，2 = 运行出错 |
| `node nex_labsteps/selftest/selftest.js <网络设备模拟器.html>` | 自测本模块 |

## 核对对象
`NE.LABS` 每个实验给用户看的 desc（简介）、goals（步骤）、tips（提示），以及 `UI.loadLab` 弹出的实验简介弹窗。不重复上一轮的成品答案核对。

## 检查项
| 编号 | 内容 |
|---|---|
| S1 | 步骤 / 提示里的 `<code>` 命令，在该实验用到的设备型号上、常用视图里认不认（无语法类报错）；不认的再在「有 ACL、VLAN、全局 ipv6、接口地址」的前置配置下试；只写命令名（缺参数）算认得并注明；占位写法跳过；依赖同实验前一条的标未判定 |
| S2 | 步骤里点名的设备在拓扑里存在 |
| S3 | 「A-B 用 …」写到的互联，A、B 之间有线 |
| S4 | ping / tracert 目标地址在初始配置（含 running-config）或成品配置里存在 |
| S5 | 用 display 查看某协议的步骤，之前或本步有配置步骤，或初始配置已配好 |
| S6 | 简介里「N 台路由器 / 交换机 / PC …」= 拓扑数量（叙述性的「一台 PC」跳过） |
| S7 | 步骤里「点 / 打开 / 菜单 …「文字」」引用的界面文字在页面上存在 |
| S8 / S8b | 说明完整（简介、≥ 2 步、≥ 1 条提示）；简介弹窗里步骤、提示全部显示，有「开始」按钮 |

## 输出
`<名>.json`：`summary{labs, labsChecked, steps, tips, checks, pass, fail, commands, commandsChecked, commandsOk}`、`byCheck`、`labs[]`、`rows[{lab, step, check, said, expect, actual, pass, note}]`、`cmdRows[{lab, step, cmd, ok, where}]`。

## 依赖
Node ≥ 18 + jsdom。读 `window.LABLIB.answers`（小哈方案库，集成页与基线都有）判断成品配置里的地址。
