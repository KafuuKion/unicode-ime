# 项目当前状态

更新日期：2026-10-13。

稳定性与兼容性改动及本轮验收已完成并提交。产品原始HEAD为`f57a37729d1cc759d995df68b2439d6e86c6ab71`；改动前checkpoint为`4e8792822dcdfdfc6cadc1c78dfe0091c1c6944d`。键盘阶段提交为`be71dce`，核心转换阶段提交为`0412cb6`，Web及审查记录提交为`8e24275b931bff74456b8e311a566430bcea26bf`。

已修复PWA结果文本局部选择后⌘C仍复制全文的问题。结果有文字选区时交给浏览器原生复制；没有选区时快捷键复制完整结果；复制按钮始终复制完整结果。用户确认问题发生在浏览器/PWA，本轮没有改macOS原生App复制代码。

其他改动包括：键盘替换确认前重新核对字段身份、上下文与目标计划；修复自动大写状态下Shift双击；在键盘隐藏、字段切换和手势取消时停止临时任务；设置损坏时逐字段恢复；service worker按应用scope隔离缓存并在缓存失败时保留网络响应；修复无效转义阻断后续有效转义，以及跨端数字域名与RTL域名验证差异。

最终验证结果：Swift核心85项测试、13个测试套件通过；键盘状态回归41项、源码接线检查4项通过，相关Swift文件语法解析通过；Web原有21项测试通过，最终Tab焦点修改后另有19项VM回归通过；最终TypeScript完整项目编译与静态打包均退出码0。Chrome155.0.8059.40和Firefox157.0.1的最终追加验收各8组全部通过，包含局部复制、无选区完整复制、复制按钮、⌘V实际粘贴、Tab前进和后退、Escape关闭及焦点返回。23条域名语料的46次转换结果和错误码逐项一致。Web最终构建产物与浏览器验收fixture的关键模块SHA256相同。

浏览器平台策略仍有一项差异：默认权限下Chrome拒绝`clipboard.readText()`，Firefox允许读取。本轮未更改权限；两边均用真实复制后粘贴确认应用可见行为和复制内容一致。验收范围仅限记录的macOS浏览器版本和定向样例，未覆盖全部Unicode语料、真实中文IME组合输入、移动端、PWA安装及完整离线升级。

改动后没有重跑Xcode完整构建或真实iOS设备验收。近期未测试macOS原生App，本轮未修改该部分。大文本使用频率很低，全文预览、重复计算和历史内存预算继续作为后续性能工作，不在本轮范围。

当前记录入口：[项目地图](docs/PROJECT_MAP.md)、[审查报告](docs/review-2026-10-13.md)、[实施设计与结果](docs/implementation-2026-10-13.md)、[Web实施记录](docs/implementation-2026-10-13-web.md)、[Firefox与Chrome验收](docs/implementation-2026-10-13-browsers.md)。机器可读总结为`data/implementation-2026-10-13/validation-summary.json`；中断恢复状态见`data/implementation-2026-10-13/progress.json`。原始日志和隔离浏览器profile保留在项目data与`__deprecated/implementation-2026-10-13/`目录，含本机路径的原始记录不纳入Git。
