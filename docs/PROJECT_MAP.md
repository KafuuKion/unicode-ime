# 项目地图

|部分|路径|职责与入口|
|---|---|---|
|原生App|`Unicode IME/`|macOS及iOS宿主。`ContentView.swift`包含文本编辑、文件导入、设置和功能面板；`DraftModel.swift`维护文本及撤销；`HostInteractions.swift`处理剪贴板和快捷键|
|iOS键盘扩展|`Unicode IME Keyboard/`|`KeyboardViewController.swift`管理系统生命周期；`KeyboardState.swift`管理按键、设置及转换状态；`KeyboardDocumentProxy.swift`操作宿主文本；Views与Models提供界面及键位|
|共享Swift算法|`Packages/UnicodeCore/`|转换、映射表、Punycode及替换目标规划；原生App与键盘共用。本轮核心回归为92项测试|
|Web版|`Web/`|TypeScript PWA；`src/core/`是对应转换算法；`src/state/`管理编辑状态与设置；`src/ui/`管理界面与交互（`app.ts`组装外壳、导航与快捷键，`catalog.ts`为三个功能分区，`results.ts`为结果栏与完整结果，`settings.ts`、`notices.ts`、`layout.ts`分别负责设置、提示与更新、视口同步）；`public/service-worker.js`负责离线缓存和更新|
|原生共用外观|`Shared/`|公开气球矢量路径、Canvas绘制器及240UTF-16预览缓存，宿主与键盘共用；`scripts/generate-native-art.mjs`从Web维护几何来源|
|构建工程|`Unicode IME.xcodeproj/`、`Web/package.json`|原生多平台目标及Web类型检查、测试和构建入口|
|原生App测试|`Unicode IMETests/`、`Unicode IMEUITests/`|当前主要是模板和启动测试，未覆盖完整编辑及键盘交互|
|审查脚本|`scripts/review-2026-10-13/`、`scripts/review-web-2026-10-13.mjs`|核心算法、键盘状态和Web源码定向复现；不会修改产品源码|
|审查原始数据|`data/review-2026-10-13/`|测试、构建、定向探针、基准及浏览器证据|
|当前状态与决策|`PROJECT_STATUS.md`、`docs/review-2026-10-13.md`、`docs/implementation-2026-10-13.md`|当前基线、审查结论、实施结果与验收边界|
|视觉需求与恢复|`docs/visual-restoration-2026-10-23.md`、`data/visual-restoration-2026-10-23/`、`scripts/visual-restoration-2026-10-23/`|早期原始用户消息、逐组件对照、Claude基线、视觉修改及本地浏览器验收|
|历史记录|`semantic-review/`、`__deprecated/`|早期审查及旧留档；结论需对当前源码复核|

产品源码的原基准为`f57a37729d1cc759d995df68b2439d6e86c6ab71`；进一步改动前的基线commit为`4e8792822dcdfdfc6cadc1c78dfe0091c1c6944d`。当前状态以根目录PROJECT_STATUS.md为准。

2026-10-28新增入口：[跨平台对齐](platform-parity-2026-10-28.md)、[数据清理与恢复](maintenance-2026-10-28.md)。当前功能和观感基准为Web提交`6272fd1`，历史原基准只用于追溯。

当前暂停入口：[原生观感修正](native-visual-refinement-2026-10-28.md)、`data/native-visual-refinement-2026-10-28/pause-checkpoint.json`。模糊仍未通过实际窗口验收，其他恢复事项见该记录。
