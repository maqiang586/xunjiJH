# 第 7 批接口：NEX_UPG（R20 升级判定）+ NEX_ROLLBACK（R23 回滚归档校验）· 纯判定

两个全局 `window.NEX_UPG`、`window.NEX_ROLLBACK`（Node：`require`）。只判定 / 计算：不写 flash、不改 dev.software / 运行配置、不碰 NEX_VER（版本显示归 R10）。不读墙钟、无随机；命令与版式 basis 标注。

## NEX_UPG（upgrade_judge.js）
| 函数 | 说明 |
|---|---|
| `parseImage(name)` | 华为 `S5700-V200R010C00SPC600.cc`、H3C `S5130EI-CMW710-R3208P10.ipe`、思科 `c2960-lanbasek9-mz.150-2.SE11.bin` → `{vendor, platform, version, key}`；不认 → E_NAME |
| `cmpKey(a, b)` | 版本比较 −1 / 0 / 1 |
| `fileOp(flash, boot, {op:'copy'｜'delete'｜'rename', src, dst, size})` | → `{ok, code, newFlash, warnings}`（不改入参）。E_OP / E_NOT_FOUND / E_IN_USE（运行中或启动文件）/ E_EXISTS / E_NAME / E_SIZE / E_NO_SPACE；W_NEXT_BOOT / W_OVERWRITE |
| `setNextBoot(vendor, dev, file)` | 校验文件在 flash、扩展名（.cc / .ipe / .bin）、厂商、平台与型号 → `{newBoot, nextVersion, cmd, warnings:W_SAME｜W_DOWNGRADE}`；E_EXT / E_VENDOR / E_PLATFORM |
| `afterReboot(dev)` | 重启后跑哪个文件 / 版本；next 不在 → 回退 current（E_NEXT_MISSING），都不在 → E_NO_IMAGE |
| `startupLines(vendor, dev)` | display startup / display boot-loader / show boot 版式，**inferred** |
| `patchStep(state, 'load'｜'active'｜'run'｜'deactive'｜'delete', file, flash)` / `patchAfterReboot(state)` | 补丁状态机 none → idle → active → running；active 重启后回 idle，running 保持 |

## NEX_ROLLBACK（rollback_check.js）
| 函数 | 说明 |
|---|---|
| `checkArchive(vendor, {path, prefix, max})` | 思科 max 1–14（缺省 10）、H3C 1–10（缺省 5）、华为演示 1–10；E_PATH / E_PREFIX / E_MAX |
| `archive(state, cfg, text, now)` | 序号单调递增不复用，超过 max 删最老；思科 `flash:archive/archive-N`、H3C `flash:/archive/cfg_N.cfg`（命名 inferred） |
| `listLines(vendor, state)` | show archive / display archive configuration 版式，**inferred** |
| `diff(running, target)` | 按视图分段（# / ! 分隔，缩进行归段）→ 回滚要删的行、要加的行、整段增删 / 改动的段；注释、空行、return/end、时间戳、version 行不计 |
| `verify(after, target)` | 回滚后与目标逐行一致（段顺序、段内顺序不计），列出多 / 少的行 |
| `checkReplace(vendor, state, file)` | 归档是否仍保留、是否为空 → 目标文本与回滚命令（思科 configure replace、H3C configuration replace file；华为为演示写法） |
