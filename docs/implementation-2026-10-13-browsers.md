# Firefox与Chrome定向验收（2026-10-13）

原始本机验收资料已于2026-10-28迁入`__deprecated/storage-2026-10-28/raw-evidence.zip`，压缩包成员保留原项目相对路径。已跟踪摘要和图像保留原位；恢复步骤见[项目数据清理与恢复](maintenance-2026-10-28.md)。

使用本机安装的Chrome155.0.8059.40和Firefox157.0.1，以headless方式串行运行。每轮使用独立临时profile和单个本地页面，不显示或操作用户已有窗口，不读取用户profile或初始剪贴板，不安装驱动或浏览器。通过Node24内置WebSocket连接Chrome DevTools Protocol和Firefox内置WebDriver BiDi；所有调试与页面连接限本机loopback。

协议依据：[Mozilla直接建立BiDi连接](https://developer.mozilla.org/en-US/docs/Web/WebDriver/How_to/Create_BiDi_connection)、[Mozilla远程代理的loopback限制](https://firefox-source-docs.mozilla.org/remote/Security.html)、[Chrome自定义user-data-dir要求](https://developer.chrome.com/blog/remote-debugging-port)、[Chrome headless模式](https://developer.chrome.com/docs/automation-and-testing/headless)、[Chrome键盘输入与编辑命令](https://chromedevtools.github.io/devtools-protocol/tot/Input/)。Mac的Chrome复制快捷键通过官方输入事件携带`copy`编辑命令；Firefox使用标准BiDi键盘actions。没有改变剪贴板权限、证书校验或其他安全设置。

## 第一阶段结果

Chrome最终一轮12组通过；Firefox11组通过、1组发现Tab循环差异。已完成的共同样例包括结果区与完整结果窗中的局部⌘C、无选区⌘C、复制按钮，modal状态、背景点击关闭、Escape与焦点返回，异常偏好恢复、IDN短语料和当前scope的service worker shell缓存。

23条IDN语料包含数字域名原样保留、有效RTL标签、混合方向负例以及其Punycode A-label。两浏览器46次encode/decode的输出和错误code逐字段一致。6组复制的trusted键盘事件、原生copy事件及应用writeText调用结果也逐字段一致。[逐字段比较结果](../data/implementation-2026-10-13/browser-corpus-parity.json)。

Firefox原生modal的第1至5次Tab仍在弹窗控件，第6次焦点到了BODY；Chrome连续7次都保持在dialog内。针对该差异，应用增加普通Tab和Shift+Tab的显式DOM顺序循环，过滤隐藏、disabled和tabIndex小于0的控件，并支持焦点已在外部时回收。Ctrl/Meta/Alt+Tab保持浏览器原有行为。该补充经过19项轻量VM回归，修后双浏览器各8组追加验收已通过。

两浏览器完整结果的writeText均真实返回fulfilled。在默认权限下，Firefox四次readText回读均匹配7字符的合成完整结果；Chrome四次readText均返回NotAllowedError。追加验收通过合成文本复制后trusted粘贴到临时textarea，已证明两浏览器的实际剪贴板传递结果一致：结果区与完整结果窗各自的局部复制为3字符，无选区和按钮完整复制均为7字符。没有申请剪贴板读取权限，也没有读取初始剪贴板。Chrome与Firefox的readText默认权限行为仍不同，不能将该原生权限差异写成完全一致。

## 修后追加验收与最终构建

两浏览器追加8组结果逐字段一致，包括6组真实复制与粘贴、正向8次和反向8次Tab、Escape关闭后的焦点返回。[最终对比](../data/implementation-2026-10-13/browser-parity-final.json)、[Chrome脱敏结果](../data/implementation-2026-10-13/chrome-headless-paste-final-summary.json)、[Firefox脱敏结果](../data/implementation-2026-10-13/firefox-headless-paste-final-summary.json)。

验证会话在重建前发生连接中断。为了保持原构建和源码冻结，先复制已通过的静态shell和core到独立本地fixture，只按项目编译选项轻量转译最新app.ts进行追加验收；[fixture来源与SHA256](../data/implementation-2026-10-13/browser-fixture-provenance-portable.json)明确记录该过程。随后归档旧dist，并串行执行现有TypeScript项目编译器和静态打包脚本，两者均exit_code=0；完整编译后的app.js及idn.js与已通过双浏览器验收的fixture字节SHA256一致，因此无需重复启动浏览器。[最终构建与字节核对](../data/implementation-2026-10-13/web-final-build.json)。

所有headless测试进程均正常退出，测试profile和旧dist已移入`__deprecated/implementation-2026-10-13/`。临时HTTP服务已停止，并确认51693端口连接拒绝；包含本机路径的原始清理记录保留在本地data目录。

第一阶段的原始Chrome/Firefox结果、协议记录和截图保留在本机`data/implementation-2026-10-13/`对应目录；其中含本机临时路径的原始记录不纳入Git。portable逐项摘要与最终验收文件纳入版本控制。各轮浏览器均exit_code=0，所创建profile已移动到项目`__deprecated/implementation-2026-10-13/`，没有使用删除操作。

## 脚本与验证边界

[browser-regression.mjs](../scripts/implementation-2026-10-13/browser-regression.mjs)提供`full`和`paste`两种模式。完整模式覆盖第一阶段12组；追加模式只验证结果区与完整结果窗的局部复制、无选区完整结果复制、按钮完整结果复制的真实粘贴，随后正向8次、反向8次Tab和Escape焦点返回。执行前先确认通过原生API成功写入本轮合成文本，避免粘贴任何旧内容；异常粘贴只记录matches和长度，不输出非预期剪贴板文字。

首轮Chrome的evaluate包装错误和第二轮Mac编辑命令缺失均属于测试脚本问题；各轮原始失败留在`chrome-headless-acceptance-1/`和`chrome-headless-acceptance-2/`，没有覆盖。实际Firefox Tab差异留在`firefox-headless-acceptance-1/`，不能与脚本错误混为一谈。

本记录只证明指定浏览器版本、macOS和定向样例的结果。真实中文IME组合输入、移动端/standalone安装、跨版本PWA完整更新以及所有Unicode输入均未验收。初始资源估计为每浏览器新增数百MiB，未执行内存量测或性能负载。
