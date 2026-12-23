/* 华为命令行 · 开头（共用常量与小函数） —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */

  const E = global.NE;

  /** 主机类设备（PC / 服务器）：命令模型一样，只是服务器多了对外服务 */
  const isHost = (d) => !!d && (d.type === 'pc' || d.type === 'server');
