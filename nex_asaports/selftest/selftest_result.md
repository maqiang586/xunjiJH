# NEX_ASAPORTS 自测结果

- 时间：2026-12-30T01:32:53.166Z
- 页面：/workspace/work/intg_all8.html
- 源码：/workspace/work/base82
- devpanel 报告：/workspace/work/nexj/nex_devpanel/out/devpanel_report_integrated.json
- 结果：16/16 通过

| # | 检查 | 结果 | 说明 |
|---|---|---|---|
| 1 | parsePort：GigabitEthernet1/0/3 → 端口 3、三段式、全称 | 通过 |  |
| 2 | parsePort：Gi1/2、g1/2、GE1/0/2 → 端口 2，形式与缩写正确 | 通过 |  |
| 3 | parsePort：不相关的名字（GigabitEthernet0/0/1、Ethernet0/0/0、1/1/1）不归到 ASA | 通过 |  |
| 4 | analyze（合成数据）：规范形式取用户可见多数（两段式），不一致 2 项（画布 + 宽松输入），对账全对 | 通过 |  |
| 5 | analyze（合成数据）：引擎内部名不计入不一致 | 通过 |  |
| 6 | 全量运行退出码 0，生成 md / json | 通过 |  |
| 7 | 只列实际见到的端口：1–8，不超出引擎端口数 | 通过 |  |
| 8 | 对账全对：条目次数和 = 出现次数 = 各上下文之和，三段 + 两段 = 总数，不一致项 = 违规格数 | 通过 |  |
| 9 | 上下文覆盖：引擎、说明、画布、面板、三种 CLI 输出、CLI 输入、导出、导入、实验都有 | 通过 |  |
| 10 | 画布与面板全是三段式，CLI 显示全是两段式（实测两套名字） | 通过 |  |
| 11 | nameif 三处一致：实验步骤、成品配置、show nameif 都是 1 outside / 2 inside / 3 dmz | 通过 |  |
| 12 | 复核 5 项：P2b、P8、D8、D10、D11 都有结论与依据 | 通过 |  |
| 13 | 复核 5 项与 2026-12-29 报告里 ASA5506 的失败项一一对应 | 通过 |  |
| 14 | 映射表每个端口都给了提案规范名、内部名、CLI 显示、画布标签 | 通过 |  |
| 15 | 反例：页面文件不存在 → 退出码 2 | 通过 |  |
| 16 | 只读：被测页面与仓库 hark_cisco.js 的 sha256 不变 | 通过 |  |
