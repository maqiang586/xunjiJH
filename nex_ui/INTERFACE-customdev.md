# NEX_CUSTOMDEV 接口（第 8 项 自定义设备（定版：端口类型、板卡、命令套一家））

文件：custom_dev.js。全局 `window.NEX_CUSTOMDEV`。只新增，不改主体 / 引擎 / UI / shell.html。

## 对外
NEX_CUSTOMDEV.build(spec) / add(spec) / remove(key) / list() / place(key) / open()；PORT、TYPES、prefixOf、firstOf。spec = {name, model, vendor:'huawei'|'h3c'|'cisco', type, boards:[{board, first?, groups:[{kind, count}]}]}。

## 需要 H 的（INTERFACE，主体改动小哈未做）
需 H 改主体的（本模块只拒绝并提示，未动）：1）engine/vrp/03_iface_names.js 的 parsePortName 不认 XGigabitEthernet（华为 S 系列万兆口真名）、40GE / FortyGigE、思科 FastEthernet——认了之后把 PORT 表里对应前缀从 null 改成名字即可开放；2）08_palette.js 的 renderPalette 未导出，新增自定义型号时本模块自己往 #palette 插按钮，建议导出 UI.renderPalette；3）H3C 只开放三层交换、思科无纯二层型号，是因为引擎这两家只有这些类型的命令行。
