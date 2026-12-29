# INTERFACE · NEX_HELPDOC 帮助与文档核对（第三批）· 小哈 2026-12-29

## 入口
| 入口 | 作用 |
|---|---|
| `node nex_helpdoc/help_verify.js <网络设备模拟器.html> --repo <仓库根> [--out 目录] [--name 名]` | 跑四部分核对，写 md / json；退出码 0 = 跑完（失败看报告），2 = 运行出错 |
| `nex_helpdoc/fixtures/claims.js` | 帮助里写成文字的具体说法 → 可执行核对（21 条） |
| `node nex_helpdoc/selftest/selftest.js <html> <仓库根>` | 自测本模块 |

## 四部分
1. **入口**：顶栏「?」(#nexHelpBtn)、「更多 ⋯」(#btnMore) 里的「帮助」「命令速查」、左栏「命令速查」「帮助」(#btnHelp)、顶栏 .tb-actions「速查」、「关于」页、命令行 `?`。每个：找元素 → 沿父节点查 display:none → 点击 → 检查打开的内容。另核对「关于」页版本号 = UI.version。
2. **「使用帮助」正文**：点「帮助」打开弹窗，按 `h4.sec` 拆章节。
   - 章节里每条 `<code>` 命令（去掉单词提及、中文占位、快捷键、文件名、故意举的报错例子、只是更长命令开头的片段），在 AR6121 / S5700 / S3700 / USG6000V / PC / Server / Linux 服务器的常用视图里试，没有语法类报错（Unrecognized / Incomplete / Wrong parameter / Too many / Ambiguous / Invalid input / command not found）就算认得；不认的再在「有 ACL、全局 ipv6、接口地址」的前置配置下试一次。依赖同组前一条的标「未判定」。
   - 视图树每行「提示符 ← 命令」真敲一遍比对提示符。
   - claims.js 里的具体说法逐条执行核对。
3. **仓库文档**：README.md / HANDOFF.md 的相对链接与锚点、「目录」段列出的路径、界面文案里引用的「README / HANDOFF「章节」」是否存在。外链不联网，记为未核对。
4. **功能覆盖**：16 项产品功能在「使用帮助」与顶栏「?」面板文字里找关键词。

## 输出
`<名>.json`：`summary{total, pass, fail, sections, sectionsChecked, helpCommands, helpCommandsOk}`、`byPart`、`sections[{title, chars, codes, tree, checked}]`、`rows[{part, id, topic, claim, method, actual, pass, note}]`、`cmdRows[{sec, cmd, ok, where}]`。

## 依赖
Node ≥ 18 + jsdom。不依赖第一、二批。
