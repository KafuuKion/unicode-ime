# 编码/解码

2026-12-19，本地开发基线为`e8c1942`。Web、macOS、iOS和键盘提供相同的九个模块。Web和宿主默认选中Unicode转义编码。键盘沿用原来的分区偏好键。

|模块|支持范围|
|---|---|
|Unicode转义|保留UTF-16、Swift、U+、HTML十六进制和十进制格式。解码保留常用和广泛模式，提示错误片段|
|文本编码转换|字符编码与二进制、十六进制统一在此模块。编码生成字节，解码还原文本，字节互转可直接换格式或同时转换字符编码|
|JSON字符串转义|编码可选外层双引号。解码接受完整字符串或转义后的字符串内容，保留有意义的空白|
|Base64|按UTF-8处理文本。默认带填充，URL安全格式省略填充。解码自动识别两种字母表，允许空格、换行、制表符和省略填充|
|IDN/Punycode|域名和ASCII标签互转|
|英文六点盲文|沿用英文缩写、数字及大小写规则|
|标签字符|可打印ASCII与U+E0020至U+E007E互转，保留其他字符|
|URL百分号|编码保留ASCII，解码按UTF-8还原百分号字节序列|
|Emoji藏字|默认🍎，允许单个组合Emoji。键盘可以使用选中的Emoji。解码只需编码后的文本和对应格式|

## 字节格式和字符编码

支持UTF-8、UTF-16LE、UTF-16BE、GBK、GB18030、Big5、Shift_JIS、EUC-KR、ISO-8859-1和ASCII。默认UTF-8十六进制，保留原有字节顺序标记。每个字节输出2位大写十六进制或8位二进制。可输入连续或分隔的字节，支持前缀`0x`、`\x`和`0b`。字符集无法表示原文、字节残缺或JSON转义错误时保留输入。

以「中文」为例，UTF-8为`E4 B8 AD E6 96 87`，GBK为`D6 D0 CE C4`。「字节互转」默认保留任意字节，包括`FF 00`。打开「转换字符编码」后才按源编码解释，按目标编码生成字节。交换按钮只对调设置。

Web沿用浏览器解码器，用到旧编码时才在本机生成逆向映射。按[WHATWG编码索引](https://encoding.spec.whatwg.org/#indexes)处理GB18030四字节范围和Big5重复映射。Swift使用系统CoreFoundation和iconv。Web与Swift用相同的已知字节样例核对，测试入口为`Web/tests/textEncoding.test.ts`、`ByteCodecsTests.swift`和`JSONStringCodecTests.swift`。

## 结果浮窗

三个分区与完整结果沿用一套主题色标题栏。左侧为结果图标、操作名称和作用范围，宽屏操作按钮在右侧，窄屏按钮移到结果下方。选择相同输入输出格式进行转码时只显示两端字符编码。窄屏输入时只调整标题和按钮内部间距。在426px宽度、深色液态玻璃下，输入框聚焦且JSON解码报错时标题色带紧贴浮窗上沿，顶部偏移0px，色带与外框圆角均为28px。

## Emoji格式

读取了[Bad Apple仓库说明](https://github.com/kevinlinxc/badapple-in-an-emoji)和[构建脚本的字节映射](https://github.com/kevinlinxc/badapple-in-an-emoji/blob/main/build.py#L69-L70)，并核对[Paul Butler的编码和解码公式](https://paulbutler.org/2025/smuggling-arbitrary-data-through-an-emoji/)与[Unicode变体选择符补充表](https://www.unicode.org/charts/PDF/UE0100.pdf)。

- 两种格式都把UTF-8字节0至15映射到U+FE00至U+FE0F。载体自带的U+FE0F保留。正文首字节恰好是0x0F时，项目用连续两个U+FE0F消除歧义。
- 默认Paul Butler格式把其余字节加到0xE00F0上。Bad Apple格式直接加到0xE0100上。两种格式解同一串字符都可能得到合法文本，需手选对应格式。
- Bad Apple原脚本的载荷为程序字节。项目只处理UTF-8文本。按原脚本公式，字节0xF0至0xF4会超出U+E01EF，部分设备可能显示占位符。一般文本优先选Paul Butler。
- Web算法见`Web/src/core/codecs.ts`和`Web/src/core/tag.ts`，原生算法见`Packages/UnicodeCore/Sources/UnicodeCore/TextCodecs.swift`。

## 验证

|范围|结果|
|---|---|
|Web|类型检查、89项测试和公开构建通过。九个模块在浏览器完成往返检查，十种编码逐项验证编码、替换和解码。检查雪ミク和液态玻璃深浅色、完整结果、PWA更新。320、375、390、759、760、768、1100、1280px宽度下结果栏无横向溢出|
|Swift|UnicodeCore的18套测试共120项通过，macOS宿主9项单元测试通过|
|键盘|模拟输入框的171项状态检查及4项接线检查通过，含原有字段确认、跨字段保护和仅空白Base64选区保护|
|macOS实窗|隔离偏好设置下验证标准和URL安全Base64、标签字符及组合Emoji往返。用👩🏽‍💻编码并还原「A~雪」。XCUITest进程在连接前被系统终止，直接操作测试应用完成核对|
|iOS|宿主和键盘扩展编译通过。本机CoreSimulator版本低于Xcode要求，触控与键盘交互待实机检查|

Web用例见`Web/tests/codecs.test.ts`，Swift用例见`Packages/UnicodeCore/Tests/UnicodeCoreTests/TextCodecsTests.swift`。键盘结果见同目录`keyboard-state-regression-output.txt`。在项目根目录运行以下命令可复测，使用历史测试脚本作为输入。

```sh
check_dir="$(mktemp -d)"
patch -s -o "$check_dir/keyboard-regression.py" data/platform-parity-2026-10-28/keyboard-regression.py < data/encode-decode-2026-12-19/keyboard-regression.patch
python3 "$check_dir/keyboard-regression.py" --output-directory "$check_dir"
```
