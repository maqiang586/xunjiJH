# 异常输入 × 解析器矩阵

- 运行时间：2026-12-30T01:26:32.540Z
- 被测页面：/workspace/work/w82/dist/网络设备模拟器.html
- 样例 29（对照基准 1、既有已覆盖 4、本批新增 24）× 解析器 5，每格跑 2 遍，共 290 次调用
- 检查 493 项，通过 493，失败 0；发现 75 条（抛异常 0、静默且结果不同 38、容忍且结果相同 34、慢 1）

## 发现（只记录未修）

| 样例 | 说明 | 解析器 | 类别 | 证据 |
|---|---|---|---|---|
| C1 | 空字符串 | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":0,"families":"","codes":[],"problems":0} |
| C1 | 空字符串 | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| C1 | 空字符串 | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| C2 | null | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":0,"families":"","codes":[],"problems":0} |
| C2 | null | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| C2 | null | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| N1 | 只有空白（空格、Tab、换行） | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":0,"families":"","codes":[],"problems":0} |
| N1 | 只有空白（空格、Tab、换行） | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N1 | 只有空白（空格、Tab、换行） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| N2 | 只有一个 BOM | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":0,"families":"","codes":[],"problems":0} |
| N2 | 只有一个 BOM | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N2 | 只有一个 BOM | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| N3 | 开头带 BOM 的正常导出 | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N3 | 开头带 BOM 的正常导出 | R8 自检 CfgCheck | 容忍（结果与正常导出相同，无提示） | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N3 | 开头带 BOM 的正常导出 | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N3 | 开头带 BOM 的正常导出 | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N5 | 只用 CR 换行（老 Mac） | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N5 | 只用 CR 换行（老 Mac） | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N5 | 只用 CR 换行（老 Mac） | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N5 | 只用 CR 换行（老 Mac） | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N6 | CRLF / LF / CR 混用 | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N6 | CRLF / LF / CR 混用 | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N6 | CRLF / LF / CR 混用 | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |
| N6 | CRLF / LF / CR 混用 | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N7 | 命令行中间夹 NUL | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N7 | 命令行中间夹 NUL | R8 自检 CfgCheck | 容忍（结果与正常导出相同，无提示） | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N7 | 命令行中间夹 NUL | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N7 | 命令行中间夹 NUL | 导入执行 applyConfigText | 严重异常输入仍报导入成功 | 共处理 3 段配置，新建 3 台设备，还原 1 条连线，1 条命令未生效。 |
| N8 | 控制字符与 ANSI 颜色转义（从终端复制） | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N8 | 控制字符与 ANSI 颜色转义（从终端复制） | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N9 | 二进制样内容（2 KB 伪随机字节） | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":1,"families":"unknown","codes":["NO_MARKERS"],"problems":0} |
| N9 | 二进制样内容（2 KB 伪随机字节） | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N9 | 二进制样内容（2 KB 伪随机字节） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":false,"blocks":1,"hosts":"(无)","lines":19,"topoDevices":0,"topoCables":0,"problems":null} |
| N10 | 解码失败留下的替换字符 U+FFFD | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N10 | 解码失败留下的替换字符 U+FFFD | R8 自检 CfgCheck | 容忍（结果与正常导出相同，无提示） | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N10 | 解码失败留下的替换字符 U+FFFD | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N10 | 解码失败留下的替换字符 U+FFFD | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N11 | 截断在行中间（文件只下载了一部分） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":2,"hosts":"FW1,R1","lines":107,"topoDevices":3,"topoCables":1,"problems":null} |
| N12 | 截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了 | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":1,"hosts":"FW1","lines":83,"topoDevices":3,"topoCables":1,"problems":null} |
| N12 | 截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了 | 导入执行 applyConfigText | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65","warnings":0,"message":"共处理 1 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N13 | 表头之后什么都没有（导出写到一半） | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N13 | 表头之后什么都没有（导出写到一半） | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N13 | 表头之后什么都没有（导出写到一半） | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N14 | 超长行（description 10 万字符） | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N14 | 超长行（description 10 万字符） | R8 自检 CfgCheck | 容忍（结果与正常导出相同，无提示） | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N14 | 超长行（description 10 万字符） | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N14 | 超长行（description 10 万字符） | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":25153,"topoDevices":3,"topoCables":1,"problems":null} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 导入执行 applyConfigText | 慢（≥ 3000 ms） | 5418 ms |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 导入执行 applyConfigText | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:25041/25041；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":5,"families":"unknown,asa,ios,unknown,asa","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":4,"vendors":"asa,ios,vrp,asa","issues":0,"problems":0} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":4,"hosts":"FW1,R1,SW1,FW1","lines":239,"topoDevices":3,"topoCables":1,"problems":null} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 导入执行 applyConfigText | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11；FW1:65/65","warnings":0,"message":"共处理 4 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":5,"families":"unknown,asa,ios,unknown,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":4,"hosts":"FW1,R1,SW1,FW1","lines":156,"topoDevices":3,"topoCables":1,"problems":null} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 导入执行 applyConfigText | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11；FW1:4/4","warnings":0,"message":"共处理 4 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 导入执行 applyConfigText | 严重异常输入仍报导入成功 | 共处理 4 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。 |
| N18 | 表头格式不全（少右括号） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":2,"hosts":"FW1,R1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |
| N19 | 引号不配对（description 少右引号） | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N19 | 引号不配对（description 少右引号） | R8 自检 CfgCheck | 容忍（结果与正常导出相同，无提示） | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N19 | 引号不配对（description 少右引号） | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N19 | 引号不配对（description 少右引号） | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 第 1 批 ASAMARK | 容忍（结果与正常导出相同，无提示） | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | R8 自检 CfgCheck | 容忍（结果与正常导出相同，无提示） | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 导入解析 Import.parse | 容忍（结果与正常导出相同，无提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 导入执行 applyConfigText | 容忍（结果与正常导出相同，无提示） | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N21 | 第一条顶格命令之前就有缩进行 | 第 1 批 ASAMARK | 静默（结果与正常导出不同，且没多给提示） | {"devices":1,"families":"unknown","codes":["NO_MARKERS"],"problems":0} |
| N21 | 第一条顶格命令之前就有缩进行 | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N21 | 第一条顶格命令之前就有缩进行 | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":false,"blocks":1,"hosts":"(无)","lines":2,"topoDevices":0,"topoCables":0,"problems":null} |
| N22 | FW1 的 : end 之后跟垃圾行 | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":155,"topoDevices":3,"topoCables":1,"problems":null} |
| N23 | : end 之后跟模拟器的「# 备注」教学行（从终端复制 show running-config 的真实样子） | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |
| N24 | BOM + CRLF + 尾部垃圾组合 | R8 自检 CfgCheck | 静默（结果与正常导出不同，且没多给提示） | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N24 | BOM + CRLF + 尾部垃圾组合 | 导入解析 Import.parse | 静默（结果与正常导出不同，且没多给提示） | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |

## 矩阵

| 样例 | 说明 | 既有覆盖 | 解析器 | 结果 | 耗时 ms | 确定 | 摘要 |
|---|---|---|---|---|---|---|---|
| B0 | 正常导出（对照基准） | 本批新增 | 本批预检 classify | ok | 2 | 是 | {"status":"ok","codes":[],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":0} |
| B0 | 正常导出（对照基准） | 本批新增 | 第 1 批 ASAMARK | ok | 3 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| B0 | 正常导出（对照基准） | 本批新增 | R8 自检 CfgCheck | ok | 2 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| B0 | 正常导出（对照基准） | 本批新增 | 导入解析 Import.parse | ok | 1 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| B0 | 正常导出（对照基准） | 本批新增 | 导入执行 applyConfigText | ok | 98 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| C1 | 空字符串 | nb_ioverify E-B1、nb_errmsg UI-06（导入空配置）、asamark 空输入 | 本批预检 classify | ok | 1 | 是 | {"status":"error","codes":["EMPTY"],"lines":0,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| C1 | 空字符串 | nb_ioverify E-B1、nb_errmsg UI-06（导入空配置）、asamark 空输入 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":0,"families":"","codes":[],"problems":0} |
| C1 | 空字符串 | nb_ioverify E-B1、nb_errmsg UI-06（导入空配置）、asamark 空输入 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| C1 | 空字符串 | nb_ioverify E-B1、nb_errmsg UI-06（导入空配置）、asamark 空输入 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| C1 | 空字符串 | nb_ioverify E-B1、nb_errmsg UI-06（导入空配置）、asamark 空输入 | 导入执行 applyConfigText | ok | 5 | 是 | {"ok":false,"results":"","warnings":0,"message":"文件里没找到能识别的配置。请选「导出配置」生成的文件，或设备的 display current-configuration 文本。","problems":1} |
| C2 | null | nb_ioverify E-A2（内容为 undefined，拓扑导入） | 本批预检 classify | ok | 0 | 是 | {"status":"error","codes":["EMPTY"],"lines":0,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| C2 | null | nb_ioverify E-A2（内容为 undefined，拓扑导入） | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":0,"families":"","codes":[],"problems":0} |
| C2 | null | nb_ioverify E-A2（内容为 undefined，拓扑导入） | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| C2 | null | nb_ioverify E-A2（内容为 undefined，拓扑导入） | 导入解析 Import.parse | ok | 0 | 是 | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| C2 | null | nb_ioverify E-A2（内容为 undefined，拓扑导入） | 导入执行 applyConfigText | ok | 3 | 是 | {"ok":false,"results":"","warnings":0,"message":"文件里没找到能识别的配置。请选「导出配置」生成的文件，或设备的 display current-configuration 文本。","problems":1} |
| C3 | 没有表头的纯命令 | nb_ioverify E-B2、nb_errmsg UI-07（无表头纯命令） | 本批预检 classify | ok | 0 | 是 | {"status":"ok","codes":[],"lines":4,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":0} |
| C3 | 没有表头的纯命令 | nb_ioverify E-B2、nb_errmsg UI-07（无表头纯命令） | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":1,"families":"unknown","codes":["NO_MARKERS"],"problems":0} |
| C3 | 没有表头的纯命令 | nb_ioverify E-B2、nb_errmsg UI-07（无表头纯命令） | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| C3 | 没有表头的纯命令 | nb_ioverify E-B2、nb_errmsg UI-07（无表头纯命令） | 导入解析 Import.parse | ok | 0 | 是 | {"headered":false,"blocks":1,"hosts":"(无)","lines":3,"topoDevices":0,"topoCables":0,"problems":null} |
| C3 | 没有表头的纯命令 | nb_ioverify E-B2、nb_errmsg UI-07（无表头纯命令） | 导入执行 applyConfigText | ok | 5 | 是 | {"ok":false,"results":"","warnings":0,"message":"这份配置没有「设备：名字（型号）」表头，不知道该配到哪台设备。先双击打开那台设备再导入，或在设备命令行上方点「导入配置」。","problems":1} |
| C4 | @topology 段缺 @end | nb_ioverify E-B6（@topology 缺 @end） | 本批预检 classify | ok | 0 | 是 | {"status":"ok","codes":[],"lines":174,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":0} |
| C4 | @topology 段缺 @end | nb_ioverify E-B6（@topology 缺 @end） | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| C4 | @topology 段缺 @end | nb_ioverify E-B6（@topology 缺 @end） | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| C4 | @topology 段缺 @end | nb_ioverify E-B6（@topology 缺 @end） | 导入解析 Import.parse | ok | 1 | 是 | {"headered":false,"blocks":1,"hosts":"(无)","lines":5,"topoDevices":3,"topoCables":1,"problems":null} |
| C4 | @topology 段缺 @end | nb_ioverify E-B6（@topology 缺 @end） | 导入执行 applyConfigText | ok | 3 | 是 | {"ok":false,"results":"","warnings":0,"message":"这份配置没有「设备：名字（型号）」表头，不知道该配到哪台设备。先双击打开那台设备再导入，或在设备命令行上方点「导入配置」。","problems":1} |
| N1 | 只有空白（空格、Tab、换行） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"error","codes":["MIXED_EOL","WHITESPACE_ONLY"],"lines":4,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":2} |
| N1 | 只有空白（空格、Tab、换行） | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":0,"families":"","codes":[],"problems":0} |
| N1 | 只有空白（空格、Tab、换行） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N1 | 只有空白（空格、Tab、换行） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| N1 | 只有空白（空格、Tab、换行） | 本批新增 | 导入执行 applyConfigText | ok | 3 | 是 | {"ok":false,"results":"","warnings":0,"message":"文件里没找到能识别的配置。请选「导出配置」生成的文件，或设备的 display current-configuration 文本。","problems":1} |
| N2 | 只有一个 BOM | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"error","codes":["BOM","ONLY_BOM"],"lines":1,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":2} |
| N2 | 只有一个 BOM | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":0,"families":"","codes":[],"problems":0} |
| N2 | 只有一个 BOM | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N2 | 只有一个 BOM | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":false,"blocks":0,"hosts":"","lines":0,"topoDevices":0,"topoCables":0,"problems":null} |
| N2 | 只有一个 BOM | 本批新增 | 导入执行 applyConfigText | ok | 3 | 是 | {"ok":false,"results":"","warnings":0,"message":"文件里没找到能识别的配置。请选「导出配置」生成的文件，或设备的 display current-configuration 文本。","problems":1} |
| N3 | 开头带 BOM 的正常导出 | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["BOM"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N3 | 开头带 BOM 的正常导出 | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N3 | 开头带 BOM 的正常导出 | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N3 | 开头带 BOM 的正常导出 | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N3 | 开头带 BOM 的正常导出 | 本批新增 | 导入执行 applyConfigText | ok | 21 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N4 | 全部 CRLF 换行（Windows 记事本另存） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"ok","codes":[],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":0} |
| N4 | 全部 CRLF 换行（Windows 记事本另存） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N4 | 全部 CRLF 换行（Windows 记事本另存） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N4 | 全部 CRLF 换行（Windows 记事本另存） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N4 | 全部 CRLF 换行（Windows 记事本另存） | 本批新增 | 导入执行 applyConfigText | ok | 30 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N5 | 只用 CR 换行（老 Mac） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["CR_ONLY"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N5 | 只用 CR 换行（老 Mac） | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N5 | 只用 CR 换行（老 Mac） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N5 | 只用 CR 换行（老 Mac） | 本批新增 | 导入解析 Import.parse | ok | 1 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N5 | 只用 CR 换行（老 Mac） | 本批新增 | 导入执行 applyConfigText | ok | 18 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N6 | CRLF / LF / CR 混用 | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["MIXED_EOL"],"lines":176,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N6 | CRLF / LF / CR 混用 | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N6 | CRLF / LF / CR 混用 | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N6 | CRLF / LF / CR 混用 | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |
| N6 | CRLF / LF / CR 混用 | 本批新增 | 导入执行 applyConfigText | ok | 19 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N7 | 命令行中间夹 NUL | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"error","codes":["NUL"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N7 | 命令行中间夹 NUL | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N7 | 命令行中间夹 NUL | 本批新增 | R8 自检 CfgCheck | ok | 1 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N7 | 命令行中间夹 NUL | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N7 | 命令行中间夹 NUL | 本批新增 | 导入执行 applyConfigText | ok | 17 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:40/41 失败1；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，1 条命令未生效。","problems":1} |
| N8 | 控制字符与 ANSI 颜色转义（从终端复制） | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"warn","codes":["CONTROL"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N8 | 控制字符与 ANSI 颜色转义（从终端复制） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N8 | 控制字符与 ANSI 颜色转义（从终端复制） | 本批新增 | R8 自检 CfgCheck | ok | 1 | 是 | {"ok":false,"devices":3,"vendors":"asa,ios,vrp","issues":1,"problems":1} |
| N8 | 控制字符与 ANSI 颜色转义（从终端复制） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N8 | 控制字符与 ANSI 颜色转义（从终端复制） | 本批新增 | 导入执行 applyConfigText | ok | 37 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1\u0007:65/65；R1:41/41；SW1:10/11 失败1","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，1 条命令未生效。","problems":1} |
| N9 | 二进制样内容（2 KB 伪随机字节） | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"error","codes":["MIXED_EOL","BINARY_LIKE","CONTROL","NUL"],"lines":19,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":4} |
| N9 | 二进制样内容（2 KB 伪随机字节） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":1,"families":"unknown","codes":["NO_MARKERS"],"problems":0} |
| N9 | 二进制样内容（2 KB 伪随机字节） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N9 | 二进制样内容（2 KB 伪随机字节） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":false,"blocks":1,"hosts":"(无)","lines":19,"topoDevices":0,"topoCables":0,"problems":null} |
| N9 | 二进制样内容（2 KB 伪随机字节） | 本批新增 | 导入执行 applyConfigText | ok | 3 | 是 | {"ok":false,"results":"","warnings":0,"message":"这份配置没有「设备：名字（型号）」表头，不知道该配到哪台设备。先双击打开那台设备再导入，或在设备命令行上方点「导入配置」。","problems":1} |
| N10 | 解码失败留下的替换字符 U+FFFD | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["REPLACEMENT"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N10 | 解码失败留下的替换字符 U+FFFD | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N10 | 解码失败留下的替换字符 U+FFFD | 本批新增 | R8 自检 CfgCheck | ok | 1 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N10 | 解码失败留下的替换字符 U+FFFD | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N10 | 解码失败留下的替换字符 U+FFFD | 本批新增 | 导入执行 applyConfigText | ok | 16 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N11 | 截断在行中间（文件只下载了一部分） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["TRUNCATED_BLOCK","TRUNCATED_LINE"],"lines":126,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":2} |
| N11 | 截断在行中间（文件只下载了一部分） | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":3,"families":"unknown,asa,ios","codes":["MISSING","NO_MARKERS","SIMULATED"],"problems":1} |
| N11 | 截断在行中间（文件只下载了一部分） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":false,"devices":2,"vendors":"asa,ios","issues":1,"problems":1} |
| N11 | 截断在行中间（文件只下载了一部分） | 本批新增 | 导入解析 Import.parse | ok | 1 | 是 | {"headered":true,"blocks":2,"hosts":"FW1,R1","lines":107,"topoDevices":3,"topoCables":1,"problems":null} |
| N11 | 截断在行中间（文件只下载了一部分） | 本批新增 | 导入执行 applyConfigText | ok | 14 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:15/17 失败2","warnings":0,"message":"共处理 2 段配置，新建 3 台设备，还原 1 条连线，2 条命令未生效。","problems":2} |
| N12 | 截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了 | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["TRUNCATED_BLOCK"],"lines":99,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N12 | 截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了 | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":2,"families":"unknown,asa","codes":["MISSING","NO_MARKERS","SIMULATED"],"problems":2} |
| N12 | 截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了 | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":false,"devices":1,"vendors":"asa","issues":1,"problems":1} |
| N12 | 截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了 | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":1,"hosts":"FW1","lines":83,"topoDevices":3,"topoCables":1,"problems":null} |
| N12 | 截断在段中间：FW1 段有 : Saved 没有 : end，后面的设备都没了 | 本批新增 | 导入执行 applyConfigText | ok | 10 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65","warnings":0,"message":"共处理 1 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N13 | 表头之后什么都没有（导出写到一半） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["TRUNCATED_BLOCK"],"lines":179,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N13 | 表头之后什么都没有（导出写到一半） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N13 | 表头之后什么都没有（导出写到一半） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":false,"devices":4,"vendors":"asa,ios,vrp,vrp","issues":3,"problems":3} |
| N13 | 表头之后什么都没有（导出写到一半） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N13 | 表头之后什么都没有（导出写到一半） | 本批新增 | 导入执行 applyConfigText | ok | 16 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N14 | 超长行（description 10 万字符） | 本批新增 | 本批预检 classify | ok | 8 | 是 | {"status":"warn","codes":["LONG_LINE"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N14 | 超长行（description 10 万字符） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N14 | 超长行（description 10 万字符） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N14 | 超长行（description 10 万字符） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N14 | 超长行（description 10 万字符） | 本批新增 | 导入执行 applyConfigText | ok | 25 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 本批新增 | 本批预检 classify | ok | 46 | 是 | {"status":"info","codes":["MANY_LINES"],"lines":25175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":0} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 本批新增 | 第 1 批 ASAMARK | ok | 34 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 本批新增 | R8 自检 CfgCheck | ok | 31 | 是 | {"ok":false,"devices":3,"vendors":"asa,ios,vrp","issues":24005,"problems":24005} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 本批新增 | 导入解析 Import.parse | ok | 17 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":25153,"topoDevices":3,"topoCables":1,"problems":null} |
| N15 | 很多行（R1 段追加 25000 行重复命令） | 本批新增 | 导入执行 applyConfigText | ok | 5418 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:25041/25041；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["DUP_HEADER"],"lines":264,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":5,"families":"unknown,asa,ios,unknown,asa","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 本批新增 | R8 自检 CfgCheck | ok | 1 | 是 | {"ok":true,"devices":4,"vendors":"asa,ios,vrp,asa","issues":0,"problems":0} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":4,"hosts":"FW1,R1,SW1,FW1","lines":239,"topoDevices":3,"topoCables":1,"problems":null} |
| N16 | 同一台设备的表头与配置段重复出现（同型号） | 本批新增 | 导入执行 applyConfigText | ok | 19 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11；FW1:65/65","warnings":0,"message":"共处理 4 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"error","codes":["HEADER_CONFLICT"],"lines":181,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":5,"families":"unknown,asa,ios,unknown,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":false,"devices":4,"vendors":"asa,ios,vrp,vrp","issues":3,"problems":3} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":4,"hosts":"FW1,R1,SW1,FW1","lines":156,"topoDevices":3,"topoCables":1,"problems":null} |
| N17 | 同名设备表头型号冲突（FW1 又写成 ISR4331/K9） | 本批新增 | 导入执行 applyConfigText | ok | 16 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11；FW1:4/4","warnings":0,"message":"共处理 4 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N18 | 表头格式不全（少右括号） | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"warn","codes":["BROKEN_HEADER","TRAILING_GARBAGE"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":2} |
| N18 | 表头格式不全（少右括号） | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":3,"families":"unknown,asa,ios","codes":["NO_MARKERS","POSITION","SIMULATED"],"problems":1} |
| N18 | 表头格式不全（少右括号） | 本批新增 | R8 自检 CfgCheck | ok | 1 | 是 | {"ok":false,"devices":2,"vendors":"asa,ios","issues":3,"problems":3} |
| N18 | 表头格式不全（少右括号） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":2,"hosts":"FW1,R1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |
| N18 | 表头格式不全（少右括号） | 本批新增 | 导入执行 applyConfigText | ok | 15 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:43/53 失败10","warnings":0,"message":"共处理 2 段配置，新建 3 台设备，还原 1 条连线，10 条命令未生效。","problems":10} |
| N19 | 引号不配对（description 少右引号） | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["UNBALANCED_QUOTE"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N19 | 引号不配对（description 少右引号） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N19 | 引号不配对（description 少右引号） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N19 | 引号不配对（description 少右引号） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N19 | 引号不配对（description 少右引号） | 本批新增 | 导入执行 applyConfigText | ok | 16 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"warn","codes":["MIXED_INDENT"],"lines":175,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","SIMULATED"],"problems":0} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":3,"vendors":"asa,ios,vrp","issues":0,"problems":0} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":153,"topoDevices":3,"topoCables":1,"problems":null} |
| N20 | 缩进混乱（同一行 Tab+空格，另有纯 Tab 缩进） | 本批新增 | 导入执行 applyConfigText | ok | 15 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/65；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，全部命令生效。","problems":0} |
| N21 | 第一条顶格命令之前就有缩进行 | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"warn","codes":["ORPHAN_INDENT"],"lines":3,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N21 | 第一条顶格命令之前就有缩进行 | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":1,"families":"unknown","codes":["NO_MARKERS"],"problems":0} |
| N21 | 第一条顶格命令之前就有缩进行 | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N21 | 第一条顶格命令之前就有缩进行 | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":false,"blocks":1,"hosts":"(无)","lines":2,"topoDevices":0,"topoCables":0,"problems":null} |
| N21 | 第一条顶格命令之前就有缩进行 | 本批新增 | 导入执行 applyConfigText | ok | 3 | 是 | {"ok":false,"results":"","warnings":0,"message":"这份配置没有「设备：名字（型号）」表头，不知道该配到哪台设备。先双击打开那台设备再导入，或在设备命令行上方点「导入配置」。","problems":1} |
| N22 | FW1 的 : end 之后跟垃圾行 | 本批新增 | 本批预检 classify | ok | 1 | 是 | {"status":"warn","codes":["TRAILING_GARBAGE"],"lines":177,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":1} |
| N22 | FW1 的 : end 之后跟垃圾行 | 本批新增 | 第 1 批 ASAMARK | ok | 0 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","POSITION","SIMULATED"],"problems":1} |
| N22 | FW1 的 : end 之后跟垃圾行 | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":false,"devices":3,"vendors":"asa,ios,vrp","issues":1,"problems":1} |
| N22 | FW1 的 : end 之后跟垃圾行 | 本批新增 | 导入解析 Import.parse | ok | 1 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":155,"topoDevices":3,"topoCables":1,"problems":null} |
| N22 | FW1 的 : end 之后跟垃圾行 | 本批新增 | 导入执行 applyConfigText | ok | 14 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/66 失败1；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，1 条命令未生效。","problems":1} |
| N23 | : end 之后跟模拟器的「# 备注」教学行（从终端复制 show running-config 的真实样子） | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"info","codes":["TRAILING_NOTE"],"lines":176,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":0} |
| N23 | : end 之后跟模拟器的「# 备注」教学行（从终端复制 show running-config 的真实样子） | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","POSITION","SIMULATED"],"problems":1} |
| N23 | : end 之后跟模拟器的「# 备注」教学行（从终端复制 show running-config 的真实样子） | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":false,"devices":3,"vendors":"asa,ios,vrp","issues":1,"problems":1} |
| N23 | : end 之后跟模拟器的「# 备注」教学行（从终端复制 show running-config 的真实样子） | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |
| N23 | : end 之后跟模拟器的「# 备注」教学行（从终端复制 show running-config 的真实样子） | 本批新增 | 导入执行 applyConfigText | ok | 15 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/66 失败1；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，1 条命令未生效。","problems":1} |
| N24 | BOM + CRLF + 尾部垃圾组合 | 本批新增 | 本批预检 classify | ok | 0 | 是 | {"status":"warn","codes":["BOM","TRAILING_GARBAGE"],"lines":176,"reconcile":{"lines":true,"eol":true,"evidence":true},"problems":2} |
| N24 | BOM + CRLF + 尾部垃圾组合 | 本批新增 | 第 1 批 ASAMARK | ok | 1 | 是 | {"devices":4,"families":"unknown,asa,ios,unknown","codes":["NO_MARKERS","POSITION","SIMULATED"],"problems":1} |
| N24 | BOM + CRLF + 尾部垃圾组合 | 本批新增 | R8 自检 CfgCheck | ok | 0 | 是 | {"ok":true,"devices":0,"vendors":"","issues":0,"problems":0} |
| N24 | BOM + CRLF + 尾部垃圾组合 | 本批新增 | 导入解析 Import.parse | ok | 0 | 是 | {"headered":true,"blocks":3,"hosts":"FW1,R1,SW1","lines":154,"topoDevices":3,"topoCables":1,"problems":null} |
| N24 | BOM + CRLF + 尾部垃圾组合 | 本批新增 | 导入执行 applyConfigText | ok | 15 | 是 | {"ok":true,"created":3,"wires":1,"results":"FW1:65/66 失败1；R1:41/41；SW1:11/11","warnings":0,"message":"共处理 3 段配置，新建 3 台设备，还原 1 条连线，1 条命令未生效。","problems":1} |

## 失败的检查

| 样例 | 解析器 | 检查 | 实际 |
|---|---|---|---|
