# NEX_COLOR 接口（设置：界面颜色 + 命令行字体）

文件：color_settings.js。全局 `window.NEX_COLOR`。只新增。

## 界面颜色
parse / contrast / check(theme, over) / merge / set(theme, over) / reset(theme?) / usePreset(name) / apply() / theme()；VARS、PRESETS、PAIRS。存 nex-colors-v1 = { dark:{--var:#hex}, light:{...} }，写在 <html> 内联样式上。

## 命令行
FONTS（[值, 显示名]）、checkCli(c) → {ok, errors[E_COLOR|E_SIZE|E_FONT], warnings[W_CONTRAST], cli}、cliCss(c)、cliLoad()、cliSet(c)（校验通过才保存并应用）、cliReset()、cliApply(c?)。存 nex-cli-v1 = {fg, bg, size, font}，样式在 <style id="nexCliStyle">，选择器 `html body .term …`（特异度高于 style.css 深浅两套）。

## 面板
openPanel(tab?)：'ui' | 'cli'。按钮 #nexSetBtn 始终紧挨在 #nexHelpBtn 前；若 #nexDiagBtn 存在则排在它后面。

## 需要 H 的（主体改动）
无。
