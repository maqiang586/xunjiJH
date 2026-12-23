/* 界面 · 导入配置 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 导入配置 ------------------------------ */
  /**
   * 导入「导出配置」生成的文件：把里面的每一段 running-config 重放回设备。
   *  · 拓扑里有同名设备 → 直接配到那台设备上
   *  · 没有同名设备     → 按表头里的型号自动新建一台
   *  · 文件没有表头     → 配到当前打开的那台设备上
   */
  function importConfigFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => importConfigText(String(reader.result || ''), file.name);
    reader.onerror = () => toast('文件读取失败', 'bad');
    reader.readAsText(file, 'utf-8');
  }

  function importConfigText(text, fileName) {
    const before = E.Net.devices.length;
    const res = E.Import.applyConfigText(text, { target: activeDev() });
    if (res.ok) {
      // 新建了设备 → 把自动命名计数器抬高，避免以后手动加设备时重名
      for (const d of E.Net.devices) {
        const base = d.type === 'pc' ? 'PC' : d.type === 'router' ? 'R' : 'SW';
        const n = parseInt(String(d.hostname).replace(/^\D+/, ''), 10);
        if (!isNaN(n)) nameSeq[base] = Math.max(nameSeq[base] || 0, n);
      }
      E.recomputeOspf();
      E.recomputeRip();
      E.recomputeStp();
      persist();
      render();
      renderConsole();
      // 带拓扑的文件：设备是按导出时的坐标摆的，直接适应一下画布，免得落在视野外
      if (res.hasTopology && E.Net.devices.length > before) {
        setTimeout(() => fitView(), 60);
      }
    }
    showImportResult(res, fileName);
    if (res.ok) toast(res.bad ? '导入完成，有部分命令未生效' : '导入成功', res.bad ? 'bad' : 'good');
    return res;
  }

  function showImportResult(res, fileName) {
    const head = res.ok
      ? `${res.message}${fileName ? `（来源：${esc(fileName)}）` : ''}`
      : res.message;

    const rows = (res.results || [])
      .map((r) => {
        if (r.skip) {
          return `<div class="improw">
            <div class="imph"><b>${esc(r.hostname)}</b><span class="impm">${esc(r.model || '')}</span>
              <span class="tag2 skip">跳过</span></div>
            <div class="implist"><div class="e">${esc(r.skip)}</div></div>
          </div>`;
        }
        const detail = [];
        for (const f of r.failed) {
          detail.push(
            `<div><code>${esc(f.cmd)}</code><div class="e">${esc(
              (f.lines || []).filter((l) => l.trim()).join('\n')
            )}</div></div>`
          );
        }
        for (const u of r.unknown || []) {
          detail.push(`<div><code>${esc(u)}</code><div class="e">该行不是可识别的设备配置，已忽略。</div></div>`);
        }
        return `<div class="improw">
          <div class="imph">
            <b>${esc(r.hostname)}</b><span class="impm">${esc(r.model || '')}</span>
            <span class="tag2 ${r.isNew ? 'new' : ''}">${r.isNew ? '新建设备' : '已有设备'}</span>
            <span class="impn ${r.failed.length ? 'bad' : ''}">${r.applied}/${r.total} 条生效</span>
          </div>
          ${detail.length ? `<div class="implist">${detail.join('')}</div>` : ''}
        </div>`;
      })
      .join('');

    const html = `
      <div class="mh">${LOGO_TAG}
        <h2>导入配置${res.ok ? '' : '失败'}</h2>
        <button class="btn" id="mClose">关闭</button>
      </div>
      <div class="mb">
        <p class="hint">${head}</p>
        ${res.ok ? `<div class="impstat">${statChips(res)}</div>` : ''}
        ${res.warnings && res.warnings.length ? `<div class="impwarn"><b>连线有 ${res.warnings.length} 处没能还原：</b>${res.warnings.map((w) => `<div>· ${esc(w)}</div>`).join('')}</div>` : ''}
        ${rows ? `<div class="imp">${rows}</div>` : ''}
        <h4 class="sec">请注意</h4>
        <p class="hint">
          ${
            res.hasTopology
              ? '这份文件里带了拓扑段：设备位置、连线、画布注释都已一并还原，配置逐条重放。<br />' +
                '只想要某台设备的配置，把它那一段（从「设备：xxx」到下一个「====」之前）单独复制到命令行粘贴也可以。'
              : '这份文件里没有拓扑段（可能是旧版导出，或从真机复制的 current-configuration）：' +
                '只还原了配置，设备是按型号新建的、线缆需要自己在画布上连回去。'
          }
        </p>
      </div>`;
    openModal(html);
    $('mClose').onclick = closeModal;
  }

  /** 导入结果的几个小统计块 */
  function statChips(res) {
    const chips = [];
    if (res.created) chips.push(`新建设备 <b>${res.created}</b> 台`);
    if (res.wires) chips.push(`还原连线 <b>${res.wires}</b> 条`);
    if (res.notes) chips.push(`恢复注释 <b>${res.notes}</b> 条`);
    if (res.bad) chips.push(`<span class="bad">${res.bad} 条命令未生效</span>`);
    if (res.skipped) chips.push(`跳过 <b>${res.skipped}</b> 段`);
    if (!chips.length) chips.push('没有需要新建的设备，配置已就地更新');
    return chips.map((c) => `<span class="chip">${c}</span>`).join('');
  }
