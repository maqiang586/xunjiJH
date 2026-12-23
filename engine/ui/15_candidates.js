/* 界面 · 输入框上方的命令候选条（手机上多半没有 Tab 键） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ---------------- 输入框上方的命令候选条（手机上多半没有 Tab 键） ---------------- */
  /* 只在有输入时出现：把当前视图里以它开头的命令列成一行，点一下填进输入框。
     要「看全部命令」用 ?（和真机一样），不再单独放一个按钮 —— 有内容时候选条已经在了，按钮等于没用。 */
  function refreshCands() {
    const box = $('cands');
    const inp = $('cmd');
    if (!box || !inp) return;
    const d = activeDev();
    const hide = () => { box.classList.remove('on'); box.innerHTML = ''; };
    if (!d) return hide();
    const kw = String(inp.value || '').trim().toLowerCase();
    if (!kw) return hide();
    const list = candidatesFor(d);
    const hits = list.filter((c) => c.toLowerCase().indexOf(kw) === 0).slice(0, 40);
    // 只剩一条且已经填进输入框了 —— 再显示一个同样的按钮只是噪音
    if (!hits.length || (hits.length === 1 && hits[0].toLowerCase() === kw)) return hide();
    box.innerHTML = hits.map((c) => `<button class="cand" data-c="${esc(c)}">${esc(c.trim())}</button>`).join('');
    box.classList.add('on');
    box.querySelectorAll('.cand').forEach((b) => {
      // 用 pointerdown 而不是 click：click 触发前输入框已经失焦，手机上键盘会先收起来
      b.onpointerdown = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        inp.value = b.dataset.c;
        inp.focus();
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* 老内核忽略 */ }
        refreshCands();
      };
    });
  }

  function commonPrefix(arr) {
    if (!arr.length) return '';
    let p = arr[0];
    for (const s of arr) {
      while (s.toLowerCase().indexOf(p.toLowerCase()) !== 0) {
        p = p.slice(0, -1);
        if (!p) return '';
      }
    }
    return p;
  }
