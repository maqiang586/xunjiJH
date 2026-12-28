# HANDOFF · 第 7 批 R20 升级判定 + R23 回滚归档校验（NEX_UPG + NEX_ROLLBACK，纯判定）· 小哈 2026-12-28

- 基线：main **82c68a8**。建议分支：`xiaha/upgrade-rollback-20261228`（由 H 推）。主人把 R20、R23 排在同一批，故一个包两个文件。
- 改动：**只新增** `nex_upgrade/`；引擎、UI、shell.html 未改；不写 flash、不改 dev.software，不碰 NEX_VER（版本显示仍归 R10）。

## R20 做了什么（upgrade_judge.js · NEX_UPG）
1. 镜像名解析与版本比较：华为 .cc（V/R/C/SPC）、H3C .ipe（CMW + R + P）、思科 .bin（如 15.0(2)SE11）。
2. flash 操作判定：copy / delete / rename —— 空间（刚好够 / 差 1 字节）、覆盖告警、运行中系统文件不能删不能覆盖、启动文件不能改名、删下次启动文件告警。
3. 下次启动：文件在不在、扩展名、厂商、平台与型号、同版本 / 降级告警，给出三家命令写法；重启后跑哪个版本（next 被删回退 current，都没有 → 无法启动）。
4. 补丁状态机 load → active → run，active 重启回 idle、running 保持；非法转换报错。
5. display startup / display boot-loader / show boot 版式（**inferred**）。

## R23 做了什么（rollback_check.js · NEX_ROLLBACK）
1. 归档参数校验（思科 max 1–14、H3C 1–10；路径须在 flash、前缀字符），归档轮转（序号不复用，超上限删最老），show archive 版式（inferred）。
2. 回滚前差异：按视图分段（# / ! 分隔），列出要删 / 要加的行与整段增删、改动段；注释、空行、return / end、时间戳、version 行不计。
3. 回滚后校验：与目标逐行一致（不计段顺序和段内顺序），列多 / 少的行；回滚目标是否仍在归档、是否为空。

## 验收
- `node nex_upgrade/test/upgrade_rollback_test.js` → **35/35**（含基线构建页：S5700 真实运行配置归档 → 改 sysname / 加 VLAN / shutdown 口 → diff 识别 → 命令撤回 → verify 一致；判定不改设备）。
- 浏览器冒烟（集成构建，真实终端改配置）→ **5/5**。
- 全量回归（集成构建，加 2 行 @mod）对基线 82c68a8：见 test/regress_report.md，33 套件全部「相同」PASS；新增套件与 5 个新 e2e 一致；33/33、场景 10/10 私有 N/A。

## 待核对
- 华为 S/AR 没有与 H3C / 思科同名的归档回滚命令，华为一列是「多份配置文件 + startup 指定」的演示写法，标 inferred；三家归档文件命名、缺省 max（思科 10、H3C 5）未取原文。
- 镜像名规则按常见命名，非常规命名会判 E_NAME；不做真实镜像校验、BootROM、升级耗时。
