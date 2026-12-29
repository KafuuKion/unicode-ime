# Web与原生端对齐

2026-12-28（GMT+8）。依据为[生产提交7be23d2](https://github.com/KafuuKion/unicode-ime/commit/7be23d2e3ba7fe8b806af1628f544954f736861e)、[Cloudflare Pages本次部署](https://33f31786.unicode-ime.pages.dev/)和原生端该提交下的源码。Web已发布，原生端在本地完成，未上传。

## 先核对的差异和处理

|项目|同步前|本次macOS与iOS宿主|iOS键盘|
|---|---|---|---|
|文本功能|三端有33种样式、五地区汉字转换和九项编解码，缺还原|文本样式与转换页增加独立的还原卡片。整段和选区共用自动识别、移除叠加符号和指定原样式。保留当前窗口最近一次样式输出和原文，替换选区后也能还原全文|文本样式与转换首项增加还原，复用选区、句子和输入框确认逻辑|
|草稿|三个编辑页各有一个输入视图，示例为多语文本，未恢复上次输入|共用一个输入视图和结果浮窗。默认Unicode IME，失焦、复制、选操作、切页或切到后台时保存，UTF-8最多1,024字节。超限或清空移除旧值。历史和还原来源只留在内存|扩展不保存外部应用输入|
|[颜文字](kaomoji/README.md)|仅Web|按需读取37,208条，含119条多行。中英日混合搜索、分类、收藏、复制、虚拟滚动、按序号和拖动定位、按筛选保留位置、固定边缘120ms渐隐|紧凑面板可插入多行文本，点按选区搜索，保留会话位置。[键盘验证](keyboard/README.md)|
|[字符画](art/README.md)|仅Web|本地处理图片，支持照片选择、文件、拖放和粘贴。原图对照、放大、字符集、字体、尺寸、色彩和图像调整。复制文本或导出TXT、HTML、SVG和PNG|图片处理和文件导出由宿主提供|
|样式与导航|三项直达，输入卡片无统一标题，旧macOS玻璃存在底图清晰可见问题|宽屏侧栏五项，窄屏「更多」药丸和背景压暗。输入与结果共用标题背景，手机标题与单行结果分别44/56pt，宽屏60/80pt。连续圆角、圆形按钮、胶囊控件、音符及许可与致谢|颜文字入口使用「&#124;ω･)」，玻璃采用系统材质档位，保留键盘布局和手势|
|动效|三套页面透明度直接切换|展开收起用280ms，页面先淡出100ms再淡入140ms。三个编辑页切换时保留共享工具栏、输入和结果，前两页保留还原卡。手机滚动时显示顶部渐进模糊。遵从减少动态效果、减少透明度和高对比度|按面板适配还原、收藏和颜文字切换动效|

### 平台决定

- 宿主保留已有剪贴板开关。未配置时，启动和返回不自动覆盖草稿，已显式设置的值沿用。自动刷新得到的剪贴板内容不会单独落盘。草稿使用宿主自身的UserDefaults，不进入键盘共享容器。
- macOS使用系统材质的5种厚度，iOS宿主用UIBlurEffect插值，0关闭。主要卡片和浮窗在同一高频条纹测试窗口中切换0、14、42，0挡条纹清晰，14及42挡条纹被模糊，前景清晰。数值用于调节系统材质强度。
- 图片与字符画参数只在本次窗口中保留，macOS沙盒允许读写用户通过系统对话框选定的文件。示例只复用Web的255×255、4,720字节AVIF缩略图，未读取原始照片。离线词库许可及OpenCC/Unicode许可与Web逐字节一致。
- PWA更新和浏览器按需下载字典属于Web。原生端的转换数据和颜文字库均随包离线提供。

## 验收

- Swift包133项、macOS宿主22项、键盘207项状态与布局检查和4项接线检查通过。键盘最后复跑结果与归档逐字节相同。详见[测试摘要](validation.json)。
- 颜文字7,064组分类词及55组全局查询与Web顺序一致。字符画同一输入网格比较24组设置，共16,872个字符索引和33,744个RGB通道值，差异为0。原生示例默认96列52行，经典ASCII，等宽彩色，对比度10，Gamma 0.8，底色跟随配色。
- macOS实际窗口覆盖样式替换、还原、跨页输入、撤销与重做、下滚末组、完整结果展开关闭、三语界面的英文模式、颜文字普通及多行检索、切到字符画再返回第23,208条、跳回开头、字符画示例和四项导出菜单、设置中的独立许可。窗口宽约392pt时「更多」、英文Original和撤销重做均可用，约792×444pt时侧栏末项完整显示。
- XCUITest普通构建和本地签名构建均在Runner连接前收到SIGKILL。窗口交互由独立偏好设置的本地验收副本实际核对。iOS宿主与嵌入键盘完成整工程编译，本机没有iOS模拟器运行时，触控、实际照片及存储对话框、键盘完全访问切换和VoiceOver留待实机验收。

## 本机测试包

[macOS应用](raw/Unicode%20IME.app)和[压缩包](raw/Unicode-IME-macOS-arm64.zip)为Apple Silicon本地签名的Release版本，保留应用沙盒，未公证或上传。已用隔离测试参数启动实际成品，核对词库总数、缩略图尺寸与字符画行列。两端宿主和键盘的离线数据及两份许可与来源逐字节一致。构建文件在本机保留，仓库仅记录校验值。

## 复跑

在项目根目录运行。词库、字符画和键盘的专项脚本见上表链接。

```sh
swift test --package-path Packages/UnicodeCore --jobs 4
node Packages/UnicodeCore/KaomojiResources.mjs --check
xcodebuild -project "Unicode IME.xcodeproj" -scheme "Unicode IME" -configuration Debug -destination 'platform=macOS,arch=arm64' CODE_SIGNING_ALLOWED=NO -parallel-testing-enabled NO -only-testing:"Unicode IMETests" test
xcodebuild -project "Unicode IME.xcodeproj" -scheme "Unicode IME" -configuration Debug -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
```
