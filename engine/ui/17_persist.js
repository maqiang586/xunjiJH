/* 界面 · 持久化 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 持久化 ------------------------------ */
  const LS_KEY = 'hw-netsim-lite-v1';

  function persist() {
    try {
      localStorage.setItem(
        LS_KEY,
        JSON.stringify({
          devices: E.Net.devices,
          cables: E.Net.cables,
          labels: E.Net.labels || [],
          seq: nameSeq,
          pan: { x: UI.panX, y: UI.panY, s: UI.scale }
        })
      );
    } catch (e) {
      /* 忽略存储异常 */
    }
  }

  function restore() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data.devices || !data.devices.length) return false;
      E.Net.devices = (data.devices || []).map((d) => E.normalizeDevice(d));
      E.Net.cables = data.cables || [];
      E.Net.labels = Array.isArray(data.labels)
        ? data.labels.map((l) => ({ id: l.id, x: l.x | 0, y: l.y | 0, text: String(l.text == null ? '' : l.text), color: l.color || '#e6edf3' }))
        : [];
      nameSeq = data.seq || {};
      if (data.pan) {
        // 存档里的缩放 / 平移也可能是脏数据（手改过、旧版本写过）。非有限数会让整张画布消失。
        const px = Number(data.pan.x);
        const py = Number(data.pan.y);
        const ps = Number(data.pan.s);
        UI.panX = Number.isFinite(px) ? px : 0;
        UI.panY = Number.isFinite(py) ? py : 0;
        UI.scale = Number.isFinite(ps) && ps >= 0.2 && ps <= 2.6 ? ps : 1;
      }
      return true;
    } catch (e) {
      return false;
    }
  }
