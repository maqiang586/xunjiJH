/* Copyright (c) 2026 MQ. All rights reserved. */
  /* ------------------------- 中文提示（Hark 补丁） -------------------------
   * 设备回显保持真机英文原样，在英文提示/报错的下一行补一行 "// 中文" 说明。
   * 只加不改：已有 "//" 中文提示的地方不重复添加。
   * ------------------------------------------------------------------ */
  const ZH_MAP = [
    [/^Error: Unrecognized command/, (raw) => '// 提示：命令不认识 —— 可能拼错了，或者这个命令不在当前视图下用。输入 ? 看能用哪些命令。'],
    [/^Error: Incomplete command/, () => '// 提示：命令没写完。单独输入 ? 看这条命令的完整写法。'],
    [/^Error: Ambiguous command/, () => '// 提示：缩写太短，对上了好几个命令，多打几个字母。'],
    [/^Error: Too many parameters/, () => '// 提示：参数写多了，^ 指的位置及后面的内容是多余的。'],
    [/^Error: Wrong parameter/, (raw) => /^\s*int(e(r(f(a(c(e)?)?)?)?)?)?\s/i.test(raw)
        ? '// 提示：没有这个端口（端口号或类型写错了）。先 display interface brief 看这台设备有哪些端口，比如 GigabitEthernet0/0/1、Ethernet0/0/1。'
        : '// 提示：参数不对（编号、地址或名字写错了）。单独输入 ? 可以看本视图每条命令的正确写法。'],
    [/^Error: Authentication fail/, () => '// 提示：用户名或密码不对，认证失败。'],
    [/^Error: Can not connect|^Error: Failed to connect/, () => '// 提示：连不上对方：检查 IP 是否通、对方是否开了 telnet/SSH 服务。'],
    [/^Error: Connection lost/, () => '// 提示：连接断开了。'],
    [/^Error: IPv6 is not enabled/, () => '// 提示：还没开启 IPv6，先在系统视图输入 ipv6。'],
    [/^Error: OSPF is not enabled/, () => '// 提示：还没启用 OSPF，先 ospf 1 再配置。'],
    [/^Error: RIP is not enabled/, () => '// 提示：还没启用 RIP，先 rip 1 再配置。'],
    [/^Error: The ACL does not exist|^Error: ACL .* does not exist/, () => '// 提示：这个 ACL 还没建，先 acl 编号 创建。'],
    [/^Error: The IP pool does not exist/, () => '// 提示：这个地址池还没建，先 ip pool 名字 创建。'],
    [/^Error: The default VLAN cannot be deleted/, () => '// 提示：VLAN 1 是默认 VLAN，不能删除。'],
    [/^Error: The saved configuration file does not exist/, () => '// 提示：还没保存过配置，没有可显示的已保存配置。'],
    [/^Error: The server does not support telnet/, () => '// 提示：对方没开 telnet 服务。'],
    [/^Error: The sub-interface is not supported on a layer 2 switch/, () => '// 提示：二层交换机不能建子接口，子接口要在路由器上配。'],
    [/^Error: The user is not allowed to use telnet/, () => '// 提示：这个用户没有 telnet 权限，要给用户加 service-type telnet。'],
    [/^Error: This is a layer 2 switch, RIP is not supported/, () => '// 提示：二层交换机不支持 RIP，换三层交换机或路由器。'],
    [/^Error: The VLAN does not exist|^Error: VLAN .* does not exist/, () => '// 提示：VLAN 还没建，先回系统视图 vlan 编号（或 vlan batch）创建。'],
    [/^Error: The interface .* does not exist|^Error: Eth-Trunk.* does not exist/, () => '// 提示：这个接口还没创建。'],
    [/^Error: NAT address-group .* does not exist/, () => '// 提示：NAT 地址池还没建。'],
    [/^Error: IKE peer .* does not exist|^Error: IPsec .* does not exist/, () => '// 提示：引用的 IPsec/IKE 配置还没建。'],
    [/^Enter system view, return user view with Ctrl\+Z/, () => '// 已进入系统视图（可以配置了）。按 Ctrl+Z 或输入 return 回用户视图。'],
    [/^Are you sure to continue\? \(y\/n\)/, () => '// 确认要继续吗？输入 y 继续，n 取消。'],
    [/^Info: Please input the file name/, () => '// 输入保存的文件名，直接回车就用默认的 vrpcfg.zip。'],
    [/^Now saving the current configuration/, () => '// 正在保存配置……'],
    [/^Save the configuration successfully/, () => '// 保存成功，重启后配置还在。'],
    [/^The current configuration will be written to the device/, () => '// 当前配置将写入设备（保存）。'],
    [/^Warning: All configuration will be lost/, () => '// 警告：所有配置都会丢失，确定继续？y 继续，n 取消。'],
    [/^The configuration file will be reset to the factory settings/, () => '// 配置将恢复出厂设置。'],
    [/^Info: The interface has been added to the zone/, () => '// 接口已加入安全区域。'],
    [/^Info: The interface has been deleted from the zone/, () => '// 接口已从安全区域移除。'],
    [/^Info: The max number of VTY users is/, () => '// 最多允许 5 个用户同时远程登录。'],
    [/^Info: The port has been switched to a Layer 2 port/, () => '// 端口已切换为二层口（交换口）。'],
    [/^Info: The port has been switched to a Layer 3 port/, () => '// 端口已切换为三层口（路由口），可以直接配 IP。'],
  ];
  function zhAnnotate(rawLine, lines) {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      out.push(l);
      if (typeof l !== 'string') continue;
      const s = l.trim();
      for (const [re, fn] of ZH_MAP) {
        if (re.test(s)) {
          const next = lines[i + 1];
          if (!(typeof next === 'string' && /^\s*\/\/ /.test(next))) out.push(fn(String(rawLine || '')));
          break;
        }
      }
    }
    return out;
  }

