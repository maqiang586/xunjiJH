# HANDOFF · NEX_CMDCOVER 命令覆盖清单（第三批）· 小哈 2026-12-29

- 基线：main **82c68a8**；盘点页面 = 集成页（82c68a8 + 小哈 UI 八项，命令库未变）。
- 建议分支：`xiaha/cmd-coverage-20261229`。只新增 `nex_cmdcover/`，没改引擎、UI、命令库或任何现有文件。

## 文件清单
| 文件 | 内容 |
|---|---|
| cmd_coverage.js | 盘点与映射脚本 |
| selftest/selftest.js、selftest/selftest_result.md | 自测及实际结果 |
| out/cmd_coverage_integrated.md/.csv/.json | 主报告：仓库 test/ + 本日四个核对模块 + 实验核对报告 |
| out/cmd_coverage_repo_only.md/.csv/.json | 对照：只算仓库 test/、不给实验核对报告 |
| INTERFACE-cmdcover.md、HANDOFF-cmdcover.md | 接口说明与本文件 |

## 实际结果
- CMDLIB 原始 598 条（cmds 139 + vrp 221 + cisco 238），去重后**盘点 491 条**。
- **主报告：已覆盖 293，部分覆盖 117，未覆盖 81。**
  | 厂商 / 库 | 条数 | 已覆盖 | 部分 | 未覆盖 |
  |---|---|---|---|---|
  | 华为 / cmds | 67 | 49 | 10 | 8 |
  | 华为 / vrp | 168 | 123 | 28 | 17 |
  | 思科 / cmds | 71 | 48 | 14 | 9 |
  | 思科 / cisco | 185 | 73 | 65 | 47 |
- 对照（只算仓库 test/）：已覆盖 220，部分 187，未覆盖 84 —— 本日新增模块与实验核对把 73 条从「部分 / 未覆盖」提到「已覆盖」。
- 缺口 198 条，分级：P1 实验里用到但没测 3（portswitch、systemctl start|restart|stop、display firewall zone）；P2 会改动 / 删除配置 40（undo ip address、undo vlan batch、undo network、no aaa new-model …）；P2 其他未覆盖 38；P3 实验用到但只做了识别 28；P4 只做了识别 / 清单 89。每条的建议检查见主报告「缺口」表。
- 思科扩展库（cisco）覆盖最弱：185 条里已覆盖 73，部分 65 —— 多数只在识别扫描里出现过。

## 自测
**16/16 通过**：keyOf / literals / kindOf 单元检查；运行产物；合计一致；状态与证据；缺口排序；去重；反例（往功能测试加一条未覆盖命令 → 变已覆盖；只放进识别扫描 → 部分覆盖；不给实验报告 → 已覆盖不增）；页面不存在退出码 2；只读。

## 已知限制
- 关键字级匹配：不比参数，也不判断测试是否真的断言了结果（功能测试文件按「执行即断言」计）。只有一个关键字的命令有 164 条（如 interface、vlan、rule），匹配面宽，可能高估覆盖；主报告「宽匹配」列标出。
- 同一功能在两个库里写法不同（如 undo interface vlanif <id> / <vid>）会各算一条。
- H3C（Comware）没有命令库，未盘点；仓库 test/cmd_gap.js / cmd_ext.js 里的 H3C 清单只有识别级覆盖。
- 拼接出来的命令（如 'ip ' + ip）只按字面开头匹配。

## 后续集成步骤（给 H）
1. 推分支（纯新增）。
2. 集成前：`node nex_cmdcover/cmd_coverage.js dist/网络设备模拟器.html --repo . --src <核对模块目录> --labreport <实验核对 json>`。
3. 按缺口表从 P1 开始补用例（可直接加进第一批 expect.js 或 test/ 下的功能测试），重跑后对应命令自动转为已覆盖。
4. 若要盘点 H3C，需要先有 H3C 命令库（或把 cmd_gap 的 H3C 清单当盘点来源），由 H 决定。
