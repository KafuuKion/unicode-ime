# Web 5000兆円生成器

以下为首次接入记录。默认背景与下行位置见[后续调整](offset.md)。

2026-12-31，入口为`#choyen`。桌面在侧栏，手机在「更多」。预览输入、下行模式和位置保留到刷新页面，独立于编辑器草稿。默认「5000兆円」和「欲しい!」，白底，水平偏移200。按原站行为将银字的全角叹号绘成半角。单行按实际字形裁切，双行可拖动或用滑杆调整下行水平位置。每行输入上限160个UTF-16代码单元。默认按2倍尺寸导出，长文本等比缩小，PNG最大8192×1536。字体未覆盖的字形由设备字体补足。

## 参考及资源

本机请求[原站](https://yurafuca.com/5000choyen/)时，curl返回60，提示证书与域名不匹配。查阅[原仓库的对应版本](https://github.com/yurafuca/5000choyen/tree/3537501e02cfed1e603e3ee6eb25b3d20a9f90c5)的README、package.json、docs/index.html、示例截图和docs/src下的index、drawer、top_text、bottom_text脚本，核对交互、字体、原图、描边及渐变。项目在[package.json](https://github.com/yurafuca/5000choyen/blob/3537501e02cfed1e603e3ee6eb25b3d20a9f90c5/package.json)声明ISC。[上游资源](https://github.com/yurafuca/5000choyen/tree/3537501e02cfed1e603e3ee6eb25b3d20a9f90c5/docs/res)中的原图沿用项目许可，仓库没有为该图单列许可。字体版权取自字体内的name表，[SIL OFL 1.1](https://github.com/notofonts/noto-cjk/blob/main/Sans/LICENSE)与署名随[本地许可](../../Web/src/choyen/NOTICE.txt)提供。

|原样保留的文件|核对一致的Git文件对象|
|---|---|
|hoshii.png|33f2f79c99860c10ef706f37e84a4e4bb3e2b812|
|notobk-subset.otf|914519055d3b018fac8793a5dd6188dad043fe06|
|notoserifbk-subset.otf|5c9bdb1fcae16584ca47956c090995f435968d08|

[绘制](../../Web/src/choyen/renderer.ts)按行缓存描边和渐变，拖动时只合成两行。[页面](../../Web/src/choyen/page.ts)管理交互、三语文案及导出。[独立页面加载器](../../Web/src/ui/standalone.ts)共用颜文字、字符画和生成器的切页、重试、语言刷新。生成器的6个文件合计约1.8MiB，首次进入时按需加载。PWA安装只预取许可文件，图片构建白名单按SHA-256核对。

## 两项功能分开验收

- 从Web基线[7be23d2](https://github.com/KafuuKion/unicode-ime/commit/7be23d2e3ba7fe8b806af1628f544954f736861e)导出Web、词库和汉字转换资源，单独放入生成器的19个文件。Node 24.19.0在Web目录运行`npm run typecheck`、`npm --ignore-scripts run build`、`npm test`和`node scripts/check-kaomoji.mjs`，142项测试和7,064组词库搜索词通过。含文字边框的工作区按相同流程通过150项测试和7,064组词库搜索词。
- [独立版本文件摘要](standalone.sha256)前4项是两边共用的多语言、主样式、状态模型与设置文件。[共享文件补丁](shared.patch)仅包含生成器对这4个文件的修改，可对干净的7be23d2正向应用，已检查。其余15项直接取当前生成器文件。含文字边框的工作区内，两处致谢相邻，不能直接反向套用这份补丁。后续各自迭代宜拆分工作树与预览目录。
- 浏览器核对1280×720、320×720及390×844布局，含「更多」切页、保留输入、下行滑杆左端、原图与文字、单行、空输入和重置。下载双行示例PNG为1220×530，RGBA，左上角Alpha为0，非透明范围为(36,24)-(1197,516)，右下为开区间。单行「我想放假！」新标签页图片为1022×276。切至字符画生成96列52行，颜文字可见分类列表。
