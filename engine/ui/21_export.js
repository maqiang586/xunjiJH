/* 界面 · 导出配置 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 导出配置 ------------------------------ */
  function exportConfig() {
    if (!E.Net.devices.length) {
      toast('当前没有设备可导出', 'bad');
      return;
    }
    const text = E.Import.buildText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '网络拓扑与配置_' + new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast(
      `已导出 ${E.Net.devices.length} 台设备、${E.Net.cables.length} 条连线` +
        ((E.Net.labels || []).length ? `、${E.Net.labels.length} 条注释` : '') +
        '（可原样导入还原）',
      'good'
    );
    // 导出自检（R8）：结构 / 重复 / 缺省值 / 视图顺序按真机写法查，有问题再提示（详情在控制台 NE.CfgCheck.report）
    try {
      const ck = E.CfgCheck && E.CfgCheck.checkText(text);
      if (ck && !ck.ok) {
        const n = ck.devices.reduce((s2, d) => s2 + d.issues.length, 0);
        setTimeout(() => toast(`导出自检：${n} 处和真机写法不一致，上真机前请看 README「上真机前核对清单」`, 'bad'), 1600);
        console.warn(E.CfgCheck.report(ck).join('\n'));
      }
    } catch (e) { /* 自检失败不影响导出 */ }
  }
