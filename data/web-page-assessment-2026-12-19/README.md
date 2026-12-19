# 字符画与颜文字的Web工作量和加载成本

两个页面都可在浏览器本地运行。建议先做颜文字，优先解决可爱系多行作品的筛选和排版。字符画首版可直接包含彩色HTML，PNG用于固定跨设备外观。[原始需求](原始需求.md)

## 工作量和加载成本

以下为2026-12-19按单人开发估算的人日，包含三种界面语言、两套主题、窄屏和离线回归。两个页面分别开发，Web全部验收后再评估原生适配。

|范围|工作量估算|新增下载量估算，Brotli|
|---|---:|---:|
|共用导航、按需加载和缓存更新|1-2人日，只做一次|首次打开应用增加约1-3KiB|
|颜文字|3-5人日|首次进入约24-30KiB，含首批候选数据|
|字符画，含彩色HTML和PNG|7-11人日|首次进入约12-24KiB，使用本机字体|

- 当前公开版`92aeeff`的PWA安装预缓存为36个文件、93.75KiB。默认雪ミク风格额外13.64KiB。逐文件使用Brotli质量6，根路径与首页合并计一次。实际网络传输受缓存和服务端压缩影响。
- 当前[构建脚本](../../Web/scripts/build.mjs)会将主题以外的JS全部预缓存。要实现表中首屏预算，需将两个页面的代码、样式、字典和图片处理脚本从[安装清单](../../Web/public/service-worker.js)分离。首次进入对应页面再下载并缓存，离线缺资源时显示提示。移动端可将两个新入口放入「更多」，保留现有三个分区。
- 页面脚本体积按现有目录JS约5.3KiB、结果JS约3.3KiB及字节处理JS约3.1KiB估算。颜文字页面按4-9KiB界面代码和约20KiB样本数据估算。字符画页面按12-24KiB独立代码估算，不含模型、图库和下载字体。

## 字符画

|首版工作|工程估算|关键验收|
|---|---:|---|
|本地导入、尺寸与字体、预览|1.5-2人日|指定列数或行列，按字格比例保持原图形状，默认等宽字体|
|自定义字符集与字形测量|1.5-2.5人日|可直接指定字符集合，或给预设集合增删字符。按字素处理组合字符，缓存字宽和墨色覆盖率。建议冲突时排除优先|
|曝光、Gamma、对比度、高光阴影和边缘|1.5-2.5人日|在缩小后的图上预览，Sobel边缘强度可调，保留原图便于恢复|
|彩色预览、纯文本、HTML、PNG|1.5-2人日|按字格采色，HTML保留空格和换行并转义文本，PNG保留字形和位置|
|大图、取消任务、触屏与离线回归|1-2人日|快速拖动只展示最后一次计算结果，切换图片及时释放旧缓冲|

已有工具验证了可行性。[ASCII World](https://www.ascii-world.com/tools/image-to-ascii/)说明了亮度、边缘、抖动以及带颜色的HTML和ANSI输出。[ascify](https://github.com/sthpenguin/ascify)列出Gamma、颜色、自定义字符和分组导出。[ASCII Art Generator & Editor](https://github.com/garoldnguyen/ascii-art-generator)与[im2ansi](https://github.com/ysdragon/im2ansi)均列有独立或内联样式HTML导出。读取范围为功能、算法、参数和导出说明。

### 导出成本

- **彩色HTML建议首版支持。** 已有每格字符和颜色时，增加导出约0.5-1人日，已计入上表。用单个预格式化文本块，合并连续同色字符，导出时生成标记。预览直接画在Canvas上，避免为每个字符创建网页元素。
- **PNG用于保持排版。** 可使用[Canvas导出接口](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob)。纯文本适合复制到等宽环境。ANSI适合终端，SVG适合缩放，按需各增加约0.5-1人日。跨设备缺少相同字体时，文本和SVG仍可能改变布局。
- **输出文件大小取决于颜色变化。** 下表是合成样例的未压缩本地文件大小。每格一个ASCII字符，只写前景色。每4格同色是指定的对照条件，实际图片可能有更多或更少连续色块。

|网格|纯文本|每格着色HTML|每4格同色并合并HTML|
|---|---:|---:|---:|
|80列40行|3.2KiB|112.6KiB|30.6KiB|
|160列80行|12.6KiB|450.2KiB|122.0KiB|
|320列160行|50.2KiB|1800.2KiB|487.7KiB|

### 运行成本

4000×3000像素图像一份8位RGBA缓冲约45.8MiB，1600×1200约7.3MiB。建议先缩图，在小图上进行多步调整。160列80行共12,800格，若每格遍历256个字形，需要比对3,276,800次。优先将[字宽](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/measureText)和[字形像素](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/getImageData)按字体与字符集缓存，按亮度查找。大图处理可交给[后台工作线程](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas)，避免拖动控件时阻塞页面。

## 颜文字

首版建议支持单行与多行切换、按心情或动物分类、中文关键词搜索、收藏和一键复制。用预格式化文本保留多行缩进，在窄屏上缩放或横向查看，避免自动折行。建议先选300-600条单行和30-45条多行做展示。内容清洗与复核约1-2人日，界面与交互约1.5-2人日，跨字体与复制回归约0.5-1人日。

|已完整读取的数据文件|原始条目|精确去重|其中多行|原文件Brotli|
|---|---:|---:|---:|---:|
|[顔文字館](https://github.com/kaomojikan/kaomoji-data/blob/main/kaomoji.json)|1,808|1,708|47|29.27KiB|
|[顔文字屋](https://github.com/kaomojiya-collection/kaomoji-collection/blob/main/kaomoji.json)|41,596|36,071|72|334.47KiB|

- 合并后37,418条，单行37,299条，多行119条。保留空白、换行和原始码位，以完整字符串去重。至少两行有可见内容才计多行。「AA」分类58条中有47条符合多行口径。
- 两库选取可爱、猫、兔、拥抱、害羞等主题，得到1,810条单行候选。仅保留正文与来源分类，压缩后18.44KiB。全量多行另需3.96KiB。
- [多行逐条初筛](multiline-review.json)按日系Unicode表情主体、可爱风格和场景辨识度保留46条候选，35条待复核，38条不选。排除了纯ASCII图案、无表情主体的装饰与文字模板等。46条正文与分类压缩后1.64KiB，其中11条含HTML实体，需还原后再核对外观。119条中有29条依赖首行前导空白。标识使用顔文字館的slug或顔文字屋的分类名与从0开始的下标。
- 已核对[顔文字館说明](https://github.com/kaomojikan/kaomoji-data#license)和[许可](https://github.com/kaomojikan/kaomoji-data/blob/main/LICENSE)、[顔文字屋说明](https://github.com/kaomojiya-collection/kaomoji-collection#license)和[许可](https://github.com/kaomojiya-collection/kaomoji-collection/blob/main/LICENSE)。两库均标注MIT，顔文字館明确说明整理、分类与元数据范围。分发时保留来源、版权与许可文本，单独审查角色图案及来源不清的作品。
- [Unjuno样本](https://github.com/Unjuno/open-text-art-dataset/blob/main/data/reviewed/v0.1.jsonl)逐条核对了55条，8条为多行原创且标注CC0，其中只有1条猫图，另外7条为框线或表格。可作补充，见[数据许可说明](https://github.com/Unjuno/open-text-art-dataset/blob/main/DATA_LICENSE.md)。

## 复测

[测量结果](measurements.json)包含源文件URL、Git文件对象ID和各项字节数。[测量脚本](../../scripts/measure-web-page-options.mjs)会验证三个数据文件和119条筛选标识。用对应版本的公开Web构建，将三个源文件按结果中的文件名放入同一目录运行。

```sh
node scripts/measure-web-page-options.mjs /path/to/source-directory
```
