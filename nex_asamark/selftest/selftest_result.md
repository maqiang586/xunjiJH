# NEX_ASAMARK 自测结果

- 时间：2026-12-30T01:16:01.015Z
- 页面：/workspace/work/intg_all8.html
- 结果：38/38 通过

| # | 检查 | 结果 | 说明 |
|---|---|---|---|
| 1 | A1 ASA 齐全（模拟器写法） | 通过 |  |
| 2 | A2 没有任何标记（只有配置行） | 通过 |  |
| 3 | A3 缺 ASA Version 行 | 通过 |  |
| 4 | A4 缺 : Saved 与 Cryptochecksum | 通过 |  |
| 5 | A5 ASA Version 重复两次（值相同） | 通过 |  |
| 6 | A6 ASA Version 两次且不同（冲突） | 通过 |  |
| 7 | A7 两个不同的 Cryptochecksum | 通过 |  |
| 8 | A8 畸形：版本号没数字、校验和位数不对、:Saved 少空格 | 通过 |  |
| 9 | A9 畸形：版本号写成 9.16.4（不是 9.16(4)） | 通过 |  |
| 10 | A10 顺序：Cryptochecksum 跑到 ASA Version 前面；: Saved 不在第一行 | 通过 |  |
| 11 | A11 : end 后面还有内容 | 通过 |  |
| 12 | A12 write memory 回显（校验和 4 组带空格） | 通过 |  |
| 13 | A13 上下文没出现过的标记：PIX / FWSM 版本、asdm image、: Written | 通过 |  |
| 14 | A14 家族冲突：ASA 标记里混进 IOS 的 version / Building configuration | 通过 |  |
| 15 | I1 IOS 齐全（含 boot 标记；router rip 下的缩进 version 2 不算） | 通过 |  |
| 16 | I2 boot-start-marker 没有 boot-end-marker | 通过 |  |
| 17 | I3 boot system 写在 boot 标记块外（upgrade_judge 的写法） | 通过 |  |
| 18 | I4 IOS 两个不同的 version 行 | 通过 |  |
| 19 | I5 只有 boot 标记和 end（判断不出家族） | 通过 |  |
| 20 | I6 Last configuration change / NVRAM 行原样保留 | 通过 |  |
| 21 | 每个标记都有 原始行 / 类型 / 规范化值 / 行号 / 顺序，顺序连续 | 通过 |  |
| 22 | ASA 齐全样例识别出 6 种标记，按出现顺序 | 通过 |  |
| 23 | 版本拆分：9.16(4) → major 9 / minor 16 / maint 4 | 通过 |  |
| 24 | ASA Version 9.8(4)32 这类带后缀的版本号：规范化保留后缀 | 通过 |  |
| 25 | 不推断：没有版本行时 value 为 null | 通过 |  |
| 26 | 空输入 / null 不抛异常，返回 unknown | 通过 |  |
| 27 | 输入不被修改（只读） | 通过 |  |
| 28 | 多设备导出文本按表头拆成 2 台，各自判家族 | 通过 |  |
| 29 | sameChecksum：write memory 回显（带空格）与 running-config（不带）规范化后相同 | 通过 |  |
| 30 | KNOWN 每种标记都写了既有上下文来源 | 通过 |  |
| 31 | 实测：运行退出码 0 | 通过 |  |
| 32 | 实测：模拟器 ASA show running-config 判为 asa、版本 ok 9.16(4)、无 error | 通过 |  |
| 33 | 实测：write memory 与之后 running-config 的校验和一致 | 通过 |  |
| 34 | 实测：ISR4331 running-config 判为 ios、版本 ok | 通过 |  |
| 35 | 实测：华为配置不误判成 ASA / IOS（unknown） | 通过 |  |
| 36 | 实测：对照表覆盖全部样例 | 通过 |  |
| 37 | 反例：页面文件不存在 → 退出码 2 | 通过 |  |
| 38 | 只读：被测页面 sha256 不变 | 通过 |  |
