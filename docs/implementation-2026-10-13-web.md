# Web更新说明（2026-10-13）

实施前基线已保存在commit`4e8792822dcdfdfc6cadc1c78dfe0091c1c6944d`。本次变更覆盖PWA普通文本交互、设置恢复和离线更新；macOS原生界面、核心Unicode转换和大文本性能策略不在本说明范围。用户已确认近期的局部复制问题发生于浏览器/PWA。

## 当前行为

- 用户在结果区或完整结果窗中选中文本后按⌘C或Ctrl+C，浏览器按该选区执行原生复制。没有文本选区时，这两个快捷键复制当前完整结果。Alt/Shift修饰的C快捷键交给浏览器，Shift+Z仍保留重做行为。复制按钮始终复制完整结果。输入框和设置里的文本输入继续使用原生复制。
- 完整结果窗通过`showModal()`打开，浏览器限制背景交互和Tab焦点范围。现有背景模糊与淡出元素保留为视觉背景，原生`::backdrop`设为透明，避免重复着色。点击原生背景通过dialog的点击事件及矩形边界关闭；点击弹窗内部空白不会误关闭。Escape和原生cancel请求保留关闭动画。关闭后返回打开窗口的控件；该控件已被更新移除或禁用时，回到输入框。关闭动画尚未结束又重新打开时，旧关闭定时器会取消。
- 持久化设置逐字段恢复。枚举使用现有样式、插入字符和叠加效果目录的有效id；数组去重并过滤无效项，合法空数组保持为空，错误类型回退该字段默认值；字符串和布尔值均检查类型。无效字段不会使其他有效设置丢失。Zalgo数量限制为0至15并截断为整数，模糊量限制为0至42并四舍五入，文件大小限制在1至100MiB且保留原有合法小数。每次恢复都会创建独立数组，避免多个状态实例或默认设置共用可变数组。
- 连接service worker注册后，立即观察已有的installing和waiting worker，并检查已经到达installed的状态。worker的statechange监听通过WeakSet去重，同一注册再次连接不会重复添加在线或可见性监听。自动更新关闭时，仍只在用户手动请求更新后提示已安装的新版本；首次安装尚无控制器时不提示「更新」。失效的待更新worker会从状态中清除。
- 缓存名称含应用前缀和编码后的完整注册scope。激活只删除相同应用与scope的旧缓存，fetch只读取当前版本cache，并只接管当前origin和scope内的GET。其他应用、其他部署scope和无法确定scope的历史旧格式缓存保留。缓存存储不可用或写入配额失败时，已经成功的网络响应仍可使用；缓存写入和skipWaiting纳入事件生命周期。

## 变更文件

- [app.ts](<../Web/src/ui/app.ts>)：复制优先级、modal窗口与焦点返回、安装worker观察。
- [preferences.ts](<../Web/src/state/preferences.ts>)：完整偏好校验与数组隔离。
- [styles.css](<../Web/src/styles.css>)：透明原生dialog背景。
- [service-worker.js](<../Web/public/service-worker.js>)：应用与scope缓存隔离、网络回退。
- [preferences.test.ts](<../Web/tests/preferences.test.ts>)：异常字段独立恢复、有效值保留、数值边界和数组隔离单元回归。

## 已执行验证

轻量源码转译VM最终19项全部通过，其中新增显式Tab循环覆盖前进、后退、环回、外部焦点回收和修饰键放行；未运行大型转换或性能样本。该脚本执行真实复制、窗口生命周期、更新观察方法和service worker回调，浏览器DOM、剪贴板和worker环境使用小型替身；真实双浏览器验收单独记录。

- 复制验证覆盖结果区和完整结果窗、结果文本或按钮焦点、⌘与Ctrl、非空选区和无选区、空格选区、复制按钮，以及Alt/Shift+C和Shift+Z。
- 窗口验证覆盖modal调用、Escape动画关闭、返回原控件、已移除或禁用控件的回退，以及关闭中重开。
- 更新验证覆盖连接时已installing、已installed、重复通知监听、自动更新与手动更新组合、首次安装无控制器。
- 缓存验证覆盖仅清理自身scope、保留其他应用和历史旧格式cache、仅查询当前cache、scope外及非GET请求放行、存储与配额失败回退、skipWaiting事件生命周期。

最新原始结果：[web-checks-tab-final.json](<../data/implementation-2026-10-13/web-checks-tab-final.json>)、[web-checks-tab-final.log](<../data/implementation-2026-10-13/web-checks-tab-final.log>)。此前18项结果保留在`web-checks-final.json/.log`。脚本：[web-checks.mjs](<../scripts/implementation-2026-10-13/web-checks.mjs>)。再次执行可用`node scripts/implementation-2026-10-13/web-checks.mjs`；现有JSON不会覆盖，新结果会使用新文件名。

第一轮3项偏好断言失败来自测试脚本为每个模块创建独立VM环境，导致deepStrictEqual比较到不同Object/Array原型。产品返回值结构正确。测试模块已统一VM环境，修正后17项通过，补充快捷键修饰验证后18项通过。首轮输出保留在`web-checks-attempt1.json/.log`，中间通过结果保留在`web-checks.json/.log`，均未覆盖原始审查数据。

源码已冻结。统一验证已完成21项Web测试与前一轮完整构建；随后针对真实Firefox Tab差异增加显式循环，并经过19项VM及双浏览器追加验证。验证会话连接中断后，已串行执行现有TypeScript项目编译器和静态打包脚本，最终构建exit_code=0，app.js和idn.js与真实双浏览器验收fixture字节一致。详情见[Firefox与Chrome定向验收](implementation-2026-10-13-browsers.md)。本说明不把这些样例写成所有Unicode输入、IME组合输入、移动端或跨版本升级已通过。本轮仅使用headless浏览器，没有操作用户已有窗口；临时HTTP服务及测试浏览器已结束。
