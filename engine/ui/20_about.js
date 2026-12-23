/* 界面 · 关于 —— 源自 NE_HWSIM（MIT，版权声明见生成文件开头），由 MQ 拆分维护。
 * 本文件是片段：build.py 按编号顺序拼进同一个作用域，可直接引用其它片段里的函数。 */
  /* ------------------------------ 关于 ------------------------------ */
  function showAbout() {
    const html = `
      <div class="mh">${LOGO_TAG}
        <h2>关于</h2>
        <button class="btn" id="mClose">关闭</button>
      </div>
      <div class="mb">
        <div class="about">
          <svg class="about-logo" viewBox="0 0 455 232" role="img" aria-label="MQ"><use href="#neweLogo" /></svg>
          <div class="about-name">${APP_INFO.name}<span>${APP_INFO.tagline}</span></div>
          <div class="about-ver">版本 v${APP_VERSION}</div>
        </div>

        <h4 class="sec">作者</h4>
        <div class="kv">
          <div class="r"><b>工作室</b><span>${APP_INFO.studio}</span></div>
          <div class="r"><b>作者</b><span>${APP_INFO.author}（${APP_INFO.city}）</span></div>
          <div class="r"><b>邮箱</b><span><a href="mailto:${APP_INFO.email}">${APP_INFO.email}</a></span></div>
        </div>

        <h4 class="sec">这个程序</h4>
        <div class="kv">
          <div class="r"><b>形态</b><span>单个 HTML 文件，双击即用。没有后端、没有账号、<b>不联网、不采集任何数据</b> —— 断网也能正常跑。</span></div>
          <div class="r"><b>内置</b><span>26 个实训实验，按知识域分 6 组（交换与局域网 / 路由与互连 / 网络服务 / 安全与访问控制 / 运维与高可用 / 排错实训）· 6 种设备（S5700-28C-EI / S3700-28TP-EI / AR6121E / USG6000V / Server（Windows·Linux）/ PC）· 华为 VRP 命令行</span></div>
          <div class="r"><b>端口</b><span>按真机型号还原，含<b>光电复用（Combo）口</b> —— 接网线用电口、插光模块用光口，二选一</span></div>
          <div class="r"><b>体积</b><span>约 657 KB 的单个 HTML 文件，不需要安装任何东西</span></div>
          <div class="r"><b>许可</b><span><b>MIT License</b> —— 可以自由使用、修改、商用，甚至不用告诉我</span></div>
        </div>

        <h4 class="sec">在线版与源码</h4>
        <div class="kv">
          <div class="r"><b>在线试玩</b><span><a href="${APP_INFO.online}" target="_blank" rel="noopener">${APP_INFO.online}</a></span></div>
          <div class="r"><b>项目主页</b><span><a href="${APP_INFO.repo}" target="_blank" rel="noopener">${APP_INFO.repo}</a></span></div>
          <div class="r"><b>反馈</b><span>发现 Bug，或想要某个特定实验，欢迎在项目主页提 Issue</span></div>
        </div>

        <h4 class="sec">免责声明</h4>
        <p class="hint">
          本项目为<b>非官方</b>教学演示工具，与华为技术有限公司（Huawei Technologies Co., Ltd.）
          <b>无任何关联</b>，未获得其任何形式的授权、赞助或背书。
          “Huawei”“HUAWEI”“VRP”“eNSP” 等为其各自权利人的商标或注册商标；本项目中出现这些名称，
          仅用于说明所模拟的命令语法风格。<br />
          模拟器的命令回显（例如 <code>display version</code> 的输出格式）为<b>自行编写的模拟内容</b>，
          不包含华为公司的任何源代码、固件、文档或二进制文件。
        </p>
      </div>`;
    openModal(html);
    $('mClose').onclick = closeModal;
  }
