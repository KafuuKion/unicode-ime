# SwiftUI与键盘对齐Web

日期：2026-10-28。用户确认保留SwiftUI。功能、目录顺序和视觉基准为当前Web提交`6272fd1`，Web源码未作产品改动；macOS/iOS宿主继续使用SwiftUI，键盘扩展继续使用UIKit生命周期和SwiftUI键盘。

## 实现与决策

|范围|本轮处理|
|---|---|
|转换|共享Swift核心补齐半角、全角、平假名、片假名与Tag，宿主和键盘提供与Web一致的21项入口、9组；独立与附着浊点按Web逐标量处理|
|文字样式|33项样式分5组；全角和Tag移入转换区，旧样式枚举保留兼容，旧选择和收藏清理迁移；收藏按添加顺序展示|
|转换输出|Tag显示不可见标量数量；无效Unicode转义保留原片段并恢复后续有效转义，警告与阻断错误分开；键盘仍保留Field替换确认及再次核对目标|
|目录预览|宿主与键盘共用`Shared/NativeStylePreviews.swift`，最多转换240个UTF-16单元，倒序样式取尾部，避免切开代理对；完整结果、复制和替换使用全文|
|草稿与复制|草稿按UTF-8精确比较，避免丢失规范等价但码位不同的修改；macOS恢复系统编辑菜单，原生选区优先，完整结果单独提供菜单动作；显式复制、粘贴和导入有提示|
|宿主布局|宽屏左侧72pt导航，悬停展开名称；窄屏使用底部导航与独立设置按钮。三个分区保留运行时选择和种子，隐藏分区跳过全文转换|
|结果|紧凑预览与操作栏；宿主共用一个完整结果展开状态，360ms几何动画，显示转换范围，支持关闭；底层目录在展开时禁用并从无障碍树隐藏；键盘在工具面板内展开全文|
|外观|默认雪ミク，液态玻璃可选；与系统/浅色/深色独立；两端共享外观键、深浅色与模糊设置，提供减少透明度、高对比及减少动态效果的适配|
|素材|三种公开气球的路径由`Web/src/designs/snowMiku/art.ts`生成到`Shared/SnowArtwork.swift`，两端共用`Shared/SnowBalloon.swift`。宿主背景包含点阵、遮檐、底带、气球及小装饰，布局在风格切换与窗口调整间保持；卡片气球交替两侧|
|语言|宿主与键盘支持中英日；显式English不再回退到系统语言，动态操作名、选项和转换错误按当前语言处理|

模糊设置的0–42数值在原生端控制系统材质覆盖强度。Apple系统材质没有公开的CSS像素半径接口，因此不能将同一数值视为相同的模糊核；场景绘制、字体度量及系统控件也不承诺逐像素等同Web。

原生文件导入保留为macOS文件菜单动作，并继续支持文件拖放；主编辑区采用剪贴板入口，避免增加Web已取消的文件选择按钮。平台特有键盘键位、Selection/Sentence/Field范围、字段确认、完全访问限制和系统权限边界继续保留。

## 构建与本地版素材

公开源码只含公开矢量数据。可在根目录用`node scripts/generate-native-art.mjs`从Web重新生成公开气球数据，依赖项目现有TypeScript包。

已有本地Web素材可用`node scripts/prepare-native-local-art.mjs`准备到被忽略的`Unicode IME/LocalArtwork/`。本地资源存在时，宿主可读取角色及甜点气球，角色按Web的窗口适配和淡化公式显示；此目录及含它的App仅供本机使用。恢复公开构建前，把该目录移动到`__deprecated/`，再重新构建。本轮已用macOS实际窗口确认角色、甜点气球和拱门加载，场景读取角色alpha并避让。原生本地版素材和验收App归档在`__deprecated/platform-parity-2026-10-28/native-local-resources.zip`、`native-local-app.zip`，压缩包与SHA256记录为`data/maintenance-2026-10-28/native-local-archives.json`。本轮没有进行真实iPhone本地版尺寸扫描。

宿主与键盘的共享外观键是`host.appearance`、`host.appTheme`、`host.blurRadiusPx`，语言键是`host.appLanguage`，保存在原App Group中。新`Shared/`目录显式加入两个Xcode目标，避免复制两套素材和预览算法。

## 验证与边界

共享核心92项测试通过；325,775次Web/Swift输出比对、86组摘要全部一致。覆盖BMP合法标量、补充平面小假名、假名/浊点组合、混合文本和33种样式的完整可打印ASCII。原始语料、脚本与摘要位于`data/platform-parity-2026-10-28/core-*`。这不代表全部Unicode组合语料穷举。

宿主7项单元测试通过，覆盖UTF-16边界、倒序取尾、规范等价缓存、1MiB输入预览上限和精确码位撤销/重做。键盘定向回归及最终构建结果见`data/platform-parity-2026-10-28/validation-summary.json`与各子摘要。

6项macOS XCUITest已编写并完成编译，但测试Runner在建立自动化连接前被SIGKILL，未执行界面用例。本轮实际窗口检查与截图另记于验证摘要，不能把单元测试、源码检查或编译通过替代真实设备验收。未修改系统权限或下载模拟器组件。真实iPhone/iPad键盘、完全访问限制、VoiceOver、硬件键盘与触控手势仍需目标设备验收。

## 实际窗口证据

公开主界面、两种风格及深浅色、中英文设置已通过macOS实际窗口检查，未用静态截图代替交互检查。新增宽度和Kana输出与Web测试向量逐项一致；Tag替换后从实际编辑器的无障碍值确认5个真实Tag标量。收藏先添加Sans Bold再添加Superscript，实际树的顺序与添加顺序一致。滚动定位首轮发现失效，改为原生目录自己的底部标记后，实际工具栏操作可到达第五组样式。

![原生公开主界面](../data/platform-parity-2026-10-28/native-public-main-light.png)

![最终设置浅色](../data/platform-parity-2026-10-28/native-settings-final-light.png)

![最终设置深色](../data/platform-parity-2026-10-28/native-settings-final-dark.png)
