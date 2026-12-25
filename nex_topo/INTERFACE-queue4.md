# 接口说明：NEX_ALIGN（nex_topo/topo_align.js）

| 接口 | 说明 |
|---|---|
| `align(kind, ids?)` | 对齐，至少选中 2 台。`kind` 可选：`left` / `hcenter` / `right` / `top` / `vmiddle` / `bottom`。返回 `{ ok, moved, reason? }`，`reason` 可能是 `need-2` 或 `bad-kind`。 |
| `distribute(axis, ids?)` | 等间距分布，至少选中 3 台。`axis` 取 `'h'`（水平）或 `'v'`（垂直）。`reason` 可能是 `need-3` 或 `bad-axis`。 |
| `run(op, ids?)` | 用操作名执行，`op` 为 `ops` 里的任意一项。 |
| `ops` | `['left','hcenter','right','top','vmiddle','bottom','hspace','vspace']` |
| `bbox(ids?)` | 返回整组外框 `{ x0, y0, x1, y1 }`（世界坐标）。 |
| `bar()` | 返回浮动工具条元素；当前没有显示时返回 null。 |

所有接口的 `ids` 都可以不传，不传时使用当前框选（`NEX_HIST.selected()`）。重复的 id 和不存在的 id 会被忽略。

**计算规则**
- **对齐**：以整组外框为基准，和 Visio / PPT 的「对齐所选对象」一致。卡片的宽和高取自 `NE.UI.cardW` / `cardHeight`，所以宽度不同的卡片（例如 PC 的紧凑卡片）也能对齐边缘。
- **等间距**：按位置排序后，首尾两台不动，中间各台按「卡片之间的空隙相等」重新排列。如果卡片总长超过了首尾之间的跨度，就从首台开始按 0 间距依次排开，不会重叠。
- **坐标**：一律取整到像素。只修改 `x` / `y`，设备对象不会新增字段。
- **提交与撤销**：有设备被移动时，会调用一次 `render()` 和一次 `persist()`。NEX_HIST 把这次改动记为一步，所以 Ctrl+Z 一次就能撤销；所有设备都没动时，不写存档。

**界面**（新增元素，没有改原有界面）
- 选中 2 台及以上时，画布底部居中会浮出工具条（只有按钮接收点击，不挡顶部的编辑工具条和分区框标题），显示「已选 N 台」和 8 个按钮。选中不足 3 台时，等间距两个按钮置灰。
- 工具条挂在 body 上，不放在 #stage 里，原因是 NEX_HIST 在 #stage 里按下空白处时会清空选择。
- 工具条的显示和收起，是通过观察 `#cards` 下卡片 class（nex-msel）的变化来驱动的，没有用定时轮询。
- 快捷键：Alt+Shift+ L / C / R / T / M / B / H / V，光标在输入框或命令行里时不生效。
