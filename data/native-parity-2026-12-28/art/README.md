# 字符画像素处理比对

2026-12-28，在macOS上用Node.js 24.19.0和Apple Swift 6.4.4运行[比对脚本](compare.mjs)。[结果](result.json)保留运行环境、输入及源码的SHA-256。

用同一组37×19的合成RGBA像素、10个字形的覆盖率和24组参数，分别调用[Web处理函数](../../../Web/src/art/processing.ts)与[Swift处理函数](../../../Unicode%20IME/ArtEngineProcessing.swift)。覆盖率包含同值，参数覆盖黑白底色、反转、曝光、对比度、Gamma、高光、阴影及边缘增强。

| 比对项 | 范围 | 逐项比较数 | 差异数 |
| --- | --- | ---: | ---: |
| 字符索引 | 彩色16组、单色8组 | 16,872 | 0 |
| RGB通道值 | 彩色16组，每格3个通道 | 33,744 | 0 |

比对从采样后的像素和已测字形覆盖率开始。图片解码、字体实测、预览绘制和四种导出另见[原生测试](../../../Unicode%20IMETests/ArtEngineTests.swift)。macOS宿主9项字符画测试全部通过，授权示例图255×255，默认等宽字格21×39，生成96列52行。

## 复跑

在安装Xcode和Node.js 24的Mac上，从项目根目录运行以下命令。

```sh
node data/native-parity-2026-12-28/art/compare.mjs
```

脚本在系统临时目录编译[Swift入口](Compare.swift)和原生引擎，直接加载Web处理函数，将同一份合成数据交给两端，逐项比较后输出JSON。发现差异时退出码为1，并列出前5处差异对应的参数序号、数组位置和两端结果。
