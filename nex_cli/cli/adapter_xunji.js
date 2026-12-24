/* Copyright (c) 2026 MQ. All rights reserved. */
/*
 * 模块：补全接入 xunjiJH 模拟器（NEX_CLI.adapter）—— 给 H 集成用，不改 H 的文件
 * ------------------------------------------------------------
 *   VIEW_MAP                     cmd_gap.json 里的中文视图名 → 补全的规范视图名
 *   loadGapTable(rows)           把 743 条命令表并进补全（每条都在模拟器里真敲过），返回并入条数
 *   candidatesFor(dev)           替换 14_input.js 的 candidatesFor：当前设备 / 视图的整条命令清单（字符串数组）
 *   tab(dev, value, n)           Tab：返回 { value: 新输入框内容, list: [{word, desc}] 要列出来的候选, status }；n 为连按次数（VRP 轮换）
 *   help(dev, value)             ?：返回要打印的行（关键字 + 说明、参数范围、<cr>），出错时返回该厂商原文报错行
 *   expand(dev, value)           缩写展开：{ ok, full } 或带三家原文的错误 { ok:false, lines }
 * 接法（H 选做）：在 14_input.js 的 Tab 分支里先试 NEX_CLI.adapter.tab(d, inp.value, n)，status 不是 'error'/'none' 就用它的结果。
 */
(function (root) {
  'use strict';
  var NS = root.NEX_CLI || (root.NEX_CLI = {});
  var VIEW_MAP = {
    '用户视图': 'user', '系统视图': 'system', '接口视图(交换)': 'interface', '接口视图(路由)': 'interface', '接口视图': 'interface', 'VLAN视图': 'vlan', 'Vlanif视图': 'vlanif', 'Vlan-interface视图': 'vlanif',
    'Eth-Trunk视图': 'trunk', '聚合口视图': 'interface', '子接口视图': 'subif', 'OSPF视图': 'ospf', 'OSPF区域视图': 'ospf-area', 'RIP视图': 'rip', 'BGP视图': 'bgp',
    'ACL视图(高级)': 'acl', 'ACL视图(基本)': 'acl', '地址池视图': 'pool', 'AAA视图': 'aaa', 'VTY视图': 'vty', '安全区域视图': 'zone', '安全策略规则视图': 'policy-rule',
    'NAT策略规则视图': 'nat-policy-rule', 'IPsec提议视图': 'ipsec-proposal', 'IKE对端视图': 'ike-peer', 'MSTP域视图': 'mst-region', '端口组视图': 'portgroup', '本地用户视图': 'luser',
    '用户模式': 'user', '特权模式': 'priv', '全局配置': 'config', '接口配置(交换)': 'if', '接口配置(路由)': 'if', '子接口配置': 'subif', 'SVI配置': 'svi', 'VLAN配置': 'vlan',
    'Port-channel配置': 'if', 'OSPF配置': 'router', 'RIP配置': 'router', 'EIGRP配置': 'router', 'BGP配置': 'router', 'DHCP池配置': 'dhcp', '扩展ACL配置': 'nacl', '标准ACL配置': 'nacl',
    'Line配置': 'line', 'Console配置': 'line', 'ASA全局配置': 'config', 'ASA接口配置': 'if', 'ASA对象配置': 'obj'
  };
  var VEND = { '华为': 'huawei', 'H3C': 'h3c', '思科': 'cisco' };
  function C() { return NS.complete; }
  function loadGapTable(rows) {
    var n = 0;
    (Array.isArray(rows) ? rows : []).forEach(function (r) {
      if (!r || r['状态'] === '不支持') return;
      var v = VEND[r['厂商']]; if (!v) return;
      var view = VIEW_MAP[r['视图']]; if (!view) return;
      var cmd = String(r['命令'] || '').replace(/<[^>]*>/g, 'X').trim(); if (!cmd) return;
      if (C().addConcrete(v, view, cmd, r['说明'] || r['分类'] || '')) n++;
    });
    return n;
  }
  function candidatesFor(dev) { return C().candidates(C().ctxOf(dev)).map(function (x) { return x.cmd.replace(/<[^>]+>/g, '').replace(/\s+$/, '') + (/<[^>]+>/.test(x.cmd) ? ' ' : ''); }).filter(function (x, i, a) { return x.trim() && a.indexOf(x) === i; }); }
  function tab(dev, value, n) { var r = C().complete(value, C().ctxOf(dev), n != null && n > 0 ? { cycle: n - 1 } : {}); return { value: r.line, list: r.status === 'list' ? r.candidates : [], status: r.status }; }
  function help(dev, value) {
    var ctx = C().ctxOf(dev), r = C().help(value, ctx);
    if (!r.ok) return C().errorLines({ error: r.error }, ctx, { line: value });
    var w = r.items.reduce(function (m, x) { return Math.max(m, String(x.word).length); }, 0);
    return r.items.map(function (x) { return '  ' + x.word + new Array(Math.max(2, w - String(x.word).length + 3)).join(' ') + (x.desc || ''); });
  }
  function expand(dev, value) { var ctx = C().ctxOf(dev), r = C().expand(value, ctx); return r.ok ? { ok: true, full: r.full } : { ok: false, kind: r.error.kind, lines: C().errorLines(r, ctx, { line: value }) }; }
  NS.adapter = { VIEW_MAP: VIEW_MAP, loadGapTable: loadGapTable, candidatesFor: candidatesFor, tab: tab, help: help, expand: expand };
  if (typeof module !== 'undefined') module.exports = NS.adapter;
})(typeof window !== 'undefined' ? window : globalThis);
