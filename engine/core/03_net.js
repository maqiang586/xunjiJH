/* 引擎 · 拓扑（网络对象） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* --------------------------- 拓扑（网络对象） --------------------------- */

  const Net = {
    devices: [],
    cables: [],
    // 画布上的文字标签（注释）：{ id, x, y, text, color }
    labels: [],
    // 分区框（MQ 2026-12-23）：{ id, x, y, w, h, name, color }
    zones: [],

    reset() {
      this.devices = [];
      this.cables = [];
      this.labels = [];
      this.zones = [];
    },

    getDevice(id) {
      return this.devices.find((d) => d.id === id) || null;
    },

    getCable(id) {
      return this.cables.find((c) => c.id === id) || null;
    },

    /* ---------- 画布文字标签 ---------- */
    addLabel(x, y, text) {
      const l = { id: uid('note'), x: Math.round(x || 0), y: Math.round(y || 0), text: text || '', color: '#e6edf3' };
      this.labels.push(l);
      return l;
    },
    getLabel(id) {
      return this.labels.find((l) => l.id === id) || null;
    },
    removeLabel(id) {
      this.labels = this.labels.filter((l) => l.id !== id);
    },

    getPort(device, portId) {
      return (device && device.ports.find((p) => p.id === portId)) || null;
    },

    /** 找出与某端口相连的对端 { device, port, cable } */
    peerOf(device, port) {
      if (!port || !port.cableId) return null;
      const cable = this.getCable(port.cableId);
      if (!cable) return null;
      const isSrc = cable.aDeviceId === device.id && cable.aPortId === port.id;
      const otherDevId = isSrc ? cable.bDeviceId : cable.aDeviceId;
      const otherPortId = isSrc ? cable.bPortId : cable.aPortId;
      const otherDev = this.getDevice(otherDevId);
      if (!otherDev) return null;
      return { device: otherDev, port: this.getPort(otherDev, otherPortId), cable };
    },

    addDevice(key, x, y, opts) {
      const d = createDevice(key, x, y, opts);
      this.devices.push(d);
      return d;
    },

    removeDevice(id) {
      this.devices = this.devices.filter((d) => d.id !== id);
      this.cables = this.cables.filter((c) => {
        if (c.aDeviceId === id || c.bDeviceId === id) {
          const other = this.getDevice(c.aDeviceId === id ? c.bDeviceId : c.aDeviceId);
          const otherPort = other && this.getPort(other, c.aDeviceId === id ? c.bPortId : c.aPortId);
          if (otherPort) otherPort.cableId = null;
          return false;
        }
        return true;
      });
    },

    canConnect(devA, portA, devB, portB) {
      if (!devA || !devB || devA.id === devB.id) return '不能连接到同一台设备';
      if (!portA || !portB) return '端口不存在';
      if (portA.cableId) return `${devA.hostname} 的 ${portA.name} 已被占用`;
      if (portB.cableId) return `${devB.hostname} 的 ${portB.name} 已被占用`;
      // 介质校验：Combo（光电复用）口两端都能接，按对端决定用电还是用光；
      // 只有「两端都是固定介质且不一样」时才不允许（RJ45 ↔ SFP）。
      const mediaOf = (p) => (p.kind === 'COMBO' ? null : p.kind);
      const ma = mediaOf(portA);
      const mb = mediaOf(portB);
      if (ma && mb && ma !== mb) return '光口与电口不能互连（请使用同类型端口，或换成 Combo 口）';
      return null;
    },

    addCable(devA, portA, devB, portB) {
      const err = this.canConnect(devA, portA, devB, portB);
      if (err) return { ok: false, message: err };
      const cable = {
        id: uid('cable'),
        aDeviceId: devA.id,
        aPortId: portA.id,
        bDeviceId: devB.id,
        bPortId: portB.id
      };
      portA.cableId = cable.id;
      portB.cableId = cable.id;
      this.cables.push(cable);
      return { ok: true, cable };
    },

    removeCable(id) {
      const cable = this.getCable(id);
      if (!cable) return;
      const a = this.getDevice(cable.aDeviceId);
      const b = this.getDevice(cable.bDeviceId);
      const pa = a && this.getPort(a, cable.aPortId);
      const pb = b && this.getPort(b, cable.bPortId);
      if (pa) pa.cableId = null;
      if (pb) pb.cableId = null;
      this.cables = this.cables.filter((c) => c.id !== id);
    },

    /** 端口是否 up（没被 shutdown 且（已连线 或 是 Vlanif 承载口）） */
    portUp(device, port) {
      if (!port) return false;
      if (port.shutdown || port.errDown) return false; // errDown：BPDU 保护等运行态关闭
      return this.physUp(port);
    },

    /**
     * R19：连线故障。字段与小哈 NEX_DIAG（diag/common.js cableFault）一致：
     * cable.down === true，或 cable.fault 为 true / 非空字符串（'down'|'cut'|'flapping'|'crc'|'optic-down'|'peer-power-off'…，'none'|'ok'|'up' 视为无故障）。
     * 'crc' 只是错包，不断链（物理仍 up）；其余都按链路物理中断处理。返回故障类型或 null。
     */
    cableFault(cable) {
      if (!cable) return null;
      if (cable.down === true) return 'down';
      const f = cable.fault;
      if (f === true) return 'down';
      if (typeof f === 'string' && f && f !== 'none' && f !== 'ok' && f !== 'up') return f;
      return null;
    },
    /** R19：给线缆设 / 清故障（f 为 false|null|'none' 即恢复）；路由、OSPF、STP 在下一次显示或 ping 时按断链重算 */
    setCableFault(id, f) { const c = this.getCable(id); if (!c) return null; if (!f || f === 'none') { delete c.fault; delete c.down; } else c.fault = f; return c; },
    /** 线缆故障是否让链路物理断开（crc 只丢包不断链） */
    cableBroken(cable) { const f = this.cableFault(cable); return !!f && f !== 'crc'; },
    /** 端口物理层是否有连线且链路未故障（不看本端 shutdown） */
    physUp(port) {
      if (!port || !port.cableId) return false;
      return !this.cableBroken(this.getCable(port.cableId));
    }
  };
