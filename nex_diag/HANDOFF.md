# HANDOFF · NEX_DIAG 三个诊断模块（排错模式 / 配置体检 / 数据包动画）

交付时间：2026-12-23（北京时间）· 作者：小哈（Hark）
源码依据：GitHub 公开仓库 maqiang586/xunjiJH（main，只读参考，未提交任何改动）。数据形状沿用 engine/core/02_templates.js、03_net.js、04_l2l3.js、07_firewall.js；接入接口对齐 HANDOFF.md 第 5 节的 NEX_SIDE.register 约定。

## 1. 做到哪
- 已完成：三个独立模块 + 共用转发推演 + 自动化回归测试 + 独立运行样例 + 接口文档。
- 文件：
  - diag/common.js 地址工具、拓扑索引、输入校验、统一错误包
  - diag/forward.js 单播逐跳推演 trace、广播扩散 flood、ACL 匹配、选路（排错和动画共用）
  - diag/troubleshoot.js 排错模式
  - diag/cfgcheck.js 配置体检
  - diag/packetanim.js 数据包动画（只输出帧/事件序列）
  - test/fixtures.js 示例拓扑；test/harness.js 测试框架；test/*.test.js 三套用例；test/run_all.js 一键回归+统计
  - demo.js 独立运行样例；INTERFACE.md 接口定义
- 没改主体、没改 UI、没做集成。

## 2. 验收过哪些（真实运行，结果原文见 test_output.txt / demo_output.txt）
- `node test/run_all.js`：107/107 通过，0 失败（排错 44、体检 36、动画 27；正常/边界/异常三类都有）。
- 浏览器全局方式（无 require 的沙箱按 script 顺序加载）冒烟通过。
- `node demo.js`：正常 + 5 类故障 + 体检五类问题 + 三种动画场景全部跑通，退出码 0。
- 异常输入：非法拓扑、缺参数、脏字段、悬空连线、各 200 次随机打乱，均不抛异常。

## 3. 没做哪些
- 没有在 xunjiJH 的真实页面（build.py 生成的 html）里跑过：引擎对象是在作用域内的，需要 H 集成时用真实 Net.devices/cables 再验一遍。
- 没覆盖：防火墙安全区域/安全策略、NAT、VRRP、OSPF/RIP 动态路由表（只看 routes 里的静态/缺省路由和直连）、IPv6、聚合口 LACP 状态、STP 阻塞计算。
- 没写 UI、没写 NEX_SIDE.register 适配（INTERFACE.md 第 6 节只给示意）。
- 思科/H3C 专有字段（enable secret、console 密码等）只通过可选的 dev.passwords 读，未对接其真实字段名。

## 4. 假设（待 H / 主人确认）
- A1 拓扑字段沿用引擎：port.mask 为前缀长度（也兼容点分）；主机网关在 port.gateway。
- A2 Trunk 口的未打标签流量按 VLAN 1（PVID 未建模）；Hybrid 按 Trunk 处理。
- A3 ACL 未命中按放行（华为 traffic-filter 缺省）；可用 opts.aclDefault='deny' 改成思科隐式拒绝。绑定了不存在的 ACL 按放行。
- A4 不连续反掩码（如 0.255.0.255）按不匹配处理。
- A5 动态路由未计算：路由器上只认直连 + dev.routes。若引擎把 OSPF/RIP 学到的路由放在别处，需要 H 提供一个 routesOf(dev) 回调。
- A6 广播遇环路只走一次（相当于 STP 已阻塞冗余口）；没有模拟广播风暴。
- B1 「配置未保存」：dev.unsaved 布尔优先；否则 savedConfig 为空=未保存；有 savedConfig 且传了 opts.runningConfig 时比对文本；都没有则视为已保存。
- B2 已是密文的口令（$…$、%^%#…）不判定强弱。
- B3 弱口令规则：空、常见弱口令表、等于用户名/设备名、少于 8 位、只有一种字符、全同字符。
- B4 接口未描述只查「在用」的口（接了线或配了 IP，且没 shutdown），主机不查；Vlanif 默认不查。
- B5 非数组的 allowedVlans 按 all 处理。
- C1 动画帧间隔默认 600ms；选路标注放在该段第一条 move 的同一帧。

## 5. 下一步先改什么（按顺序）
1. 集成方（H）：在真实页面里用 Net.devices/Net.cables 跑 diagnose / check / build，各取一个实验拓扑核对结果；把 runningConfig 回调传给 check。
2. 若引擎有动态路由表，补一个 opts.routesOf(dev) 回调接进 forward.lookup（改 forward.js 的「静态 / 缺省路由」一段）。
3. 防火墙：在 forward.trace 的 ACL 检查处加安全区域/安全策略判定（新故障码 FW_POLICY_DENY）。
4. 体检补规则：SSH 未开 / Telnet 明文、STP 边缘口、DHCP 池与接口网段不符。

## 6. 验收标准
- `node test/run_all.js` 退出码 0，三个模块用例全部通过，浏览器冒烟通过。
- `node demo.js` 退出码 0，输出与 demo_output.txt 一致（device/port id 外）。
- 三个模块单独 require 即可运行，不依赖 DOM / UI。
- 任何异常输入返回 { ok:false, error }，不抛异常。
- 集成后：左栏三入口打开后能显示结果；xunjiJH 原有回归（run.js 33/33、scenes.js 10/10、ui_check.js 全 true）不变。

## 7. 自测命令
```
node test/run_all.js            # 全部回归 + 统计表
node test/troubleshoot.test.js  # 单模块
node test/cfgcheck.test.js
node test/packetanim.test.js
node demo.js                    # 独立运行样例
```
环境：Node 22.24.0（Node 14+ 应可用，无第三方依赖）。
