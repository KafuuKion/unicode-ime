# Web审查记录（2026-10-13）

范围：Web界面、偏好与编辑状态、service worker更新缓存和构建方案。产品源码未改；现有测试与构建的结果见汇总审查报告。本记录区分实际浏览器操作、当前源码的VM探针和尚未实测的风险。用户说明大文本使用频率很低，因此大文本性能只列为次要建议。

## 已确认问题

1. 中优先级：完整结果弹窗看起来是模态窗口，但键盘焦点会离开。位置：`Web/src/ui/app.ts:254`和`:308`。触发：打开「显示完整结果」，从结果输出连续按Tab5次。IAB实测`:modal=false`，弹窗仍打开，焦点已经到BODY，`focusInsideDialog=false`。当前调用`dialog.show()`，没有给结果弹窗设置焦点循环或背景inert。建议使用`showModal()`和原生`::backdrop`，关闭后恢复到打开弹窗的控件；若保留非模态实现，需要自行补全背景inert与焦点循环。浏览器证据：`web-browser-evidence.json`；截图：`web-dialog-open.jpg`、`web-dialog-tab-leak.jpg`。[MDN：show()为非模态窗口](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/show)，[MDN：showModal()会令文档其余元素inert](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal)。

2. 中优先级：service worker激活会删除同源其他应用的缓存。位置：`Web/public/service-worker.js:11`。触发：同一origin部署多个应用，或者本应用与其他功能共用CacheStorage。当前过滤只有`key!==CACHE`。执行当前激活回调的VM探针，`unrelated-app-shell-v1`被删除。建议只删除属于当前应用和当前部署scope的旧缓存；fetch也改成打开当前CACHE后match，避免遍历其他cache。该清理逻辑已复现，尚未做浏览器端完整升级测试。[Chrome团队关于CacheStorage同源共享和前缀隔离的说明](https://web.dev/articles/service-worker-lifecycle#activate)。

3. 中优先级：持久化偏好不完整校验，异常字段可使启动渲染失败。位置：`Web/src/state/preferences.ts:43`至`:50`；调用方`Web/src/ui/app.ts:240`和`:249`。触发：localStorage存在合法JSON但字段类型错误，例如`favoriteStyles:null`或`selectedStyle:null`。当前源码VM探针运行实际`renderStyles()`和`currentResult()`，分别抛出`TypeError: favorites is not iterable`和读取`endsWith`的TypeError。建议白名单校验全部枚举、数组、字符串、数值，去重过滤样式id，限制fileLimitMiB，未知字段回退默认值，并复制默认数组，避免默认对象共享可变数组。没有证据表明当前UI会主动写出这些异常值；此项是异常存储恢复与未来版本迁移的稳定性缺口。

4. 中优先级：连接service worker时没有观察已存在的installing worker。位置：`Web/src/ui/app.ts:297`。触发：`attachServiceWorker()`执行时更新已经进入installing，之前的updatefound事件已经发生。当前仅在后续updatefound里调用observe，没有`observe(registration.installing)`。VM探针传入现有installing worker，得到statechange监听数0；其安装完成后不能靠该监听主动显示更新提示。建议在注册updatefound监听后立即观察`registration.installing`，并统一检查worker当前状态。状态组合缺口已确认，浏览器跨页面升级时序尚未实测。

## 需要真实浏览器复核的交互

源码`Web/src/ui/app.ts:308`对输入框以外的Cmd/Ctrl+C无条件preventDefault并调用完整结果复制，没有检查`window.getSelection()`。VM实际方法探针确认这个分支。但IAB里合成输入「甲乙丙 丁戊己」，拖选结果「甲乙丙」，原生super+c与Playwright Meta+c的实际剪贴板都是子串「甲乙丙」，未出现应用的「结果已复制」提示；点击复制按钮则得到全量「甲乙丙 丁戊己」。因此不能宣称局部复制覆盖已被浏览器复现，需要真实Chrome/Safari键盘事件复核。没有读取旧剪贴板内容，每次读取前写入了合成哨兵。相关截图为`web-copy-selected.jpg`，原始浏览器观察在`web-browser-evidence.json`。

未进行真实中文IME组合输入、移动端Safari/Firefox、PWA完整更新、离线升级、多tab激活、SVG图标安装效果等验收，不对这些产品行为作已通过结论。`Intl.Segmenter`启动检查、剪贴板失败提示、service worker注册失败时继续运行和localStorage不可用时回退，已经体现了合理的基础兼容性处理。

## 次要优化

- 每个input和select事件都调用render，render重建整个目录，文字样式目录又为35种样式生成完整转换结果。位置：`Web/src/ui/app.ts:148`至`:149`、`:235`和`:240`。当前VM独立计算基准（无DOM）为10,000个ASCII代码单元37.27ms、100,000个144.98ms；测量受运行负载和JIT影响，不能等同于浏览器延迟。建议先分离结构渲染与结果更新，只更新发生变化的节点；目录预览限制长度，选中结果保持完整，确有需求时再把重计算移入Web Worker。当前体量不需要为此先迁入大型UI框架。
- 编辑历史为每次input保留完整草稿且无上限。位置：`Web/src/state/model.ts:36`至`:42`。100,000个代码单元的输入追加100次，保留101份快照、10,004,981个逻辑代码单元。实际内存取决于引擎字符串共享，不把逻辑字符数换算成真实内存用量。建议对连续输入和IME组合输入进行历史合并，并同时限制历史条数与总字符预算。
- `applyUpdate()`触发reload，而draft和history只保留在内存。位置：`Web/src/ui/app.ts:301`，`Web/src/state/model.ts:9`和`:17`。建议更新动作在未保存草稿时明确说明会丢失当前输入，或提供复制后更新；若用户愿意保留草稿，可设计仅为当前tab升级恢复的临时机制，避免未经决策改变「文本只留内存」的隐私约定。这是产品行为优化建议，当前无自动强制刷新。

## 跨端IDN核验

跨端复核结果：当前Web使用WHATWG URL的host解析。`encodeIDN`和`decodeIDN`对`1234`、`1.2.3`抛出标签结构错误，对`example.123`抛出UTS #46错误；对`001.002.003.004`和`1.2.3.0x4`都输出`1.2.3.4`。原始数据在`web-probes.json`的`numeric_idn_cross_platform`，由当前源文件转译后在Node v24.19.0执行。Swift对应证据见核心审查记录。

## 留档与清理

源码探针脚本：`scripts/review-web-2026-10-13.mjs`。原始输出：`web-probes.json`和`web-browser-evidence.json`。主要审查IAB tab已关闭，监听127.0.0.1:8765的临时HTTP server已收到KeyboardInterrupt并以exit_code=0结束。先前连接失败的IAB错误页tab无法通过Browser Use绑定关闭（其data:错误页URL被策略拒绝）；该tab未标记交付或保留，按工具约定会在本轮结束时自动清理。
