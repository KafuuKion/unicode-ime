# UnicodeCore审查记录（2026-10-13）

本次审查Swift转换算法及Web对应实现，未修改产品源代码。定向探针用独立的`swiftc -O`编译当前源码。包测试和应用构建的结果见汇总审查报告。大文本使用频率很低，下面的长文本性能建议作为后续优化，错误恢复和跨端一致性优先处理。

## 可复现问题

### 后续性能优化：未闭合escape候选导致平方增长的扫描耗时

位置：`Packages/UnicodeCore/Sources/UnicodeCore/UnicodeEscapeConverter.swift:184-193`和`:229-240`；Web同类实现为`Web/src/core/escapes.ts:31-35`和`:67-72`。Swift格式每次从当前候选往后找`}`，HTML格式每次往后找`;`。如果全文没有结束符、却有多个候选，扫描完剩余全文后只消费当前前缀与有效数字，各候选反复扫描重叠区域。

实测重复`\u{Z`，输入8KB、16KB、32KB、64KB的耗时分别为0.0059s、0.0217s、0.1032s、0.5157s；重复`&#Z`也出现同样增长。测量来自优化构建，且没有包括UI更新与文本绘制。原始输出见`data/review-2026-10-13/core-probe/output.txt`，定向探针见`scripts/review-2026-10-13/core-probe/main.swift`，精确编译与运行命令见`scripts/review-2026-10-13/run-core-probe.sh`。

建议先扫描连续合法数字，再检查紧邻的结束符，遇到非法字符或新的候选前缀时结束当前候选并保留原文。每个字符最多参与有限次扫描，可同时修复下述恢复问题。应补针对多候选未闭合输入的复杂度回归验证；不必设置一个随意的全局文本上限来掩盖问题。

### 转换正确性：坏候选会吞掉后续合法escape

位置：`Packages/UnicodeCore/Sources/UnicodeCore/UnicodeEscapeConverter.swift:184-199`、`:229-249`及`:148-151`；Web对应位置为`Web/src/core/escapes.ts:31-39`、`:67-76`及`:41-43`。

实测`\u{Z \u{41}`被合并成一个无效候选，输出整段原文而没有解码后面的`\u{41}`。`&#Z &#65;`同样没有解码后面的`&#65;`。固定四位形式`\uZZ\u0041`消费到了后一候选的反斜杠与`u`，也不会得到后面的`A`。现有API声明会解码嵌在原文中的合法形式并保留无效候选，上述恢复行为使前面的错误阻止后面的合法转换。证据见`data/review-2026-10-13/core-probe/output.txt`。

建议明确无效候选的消费规则，在下一个escape前缀前停止，追加坏候选原文后继续扫描。新增「坏Swift候选后接合法Swift候选」「坏HTML候选后接合法HTML候选」「不足四位的UTF-16候选后接合法候选」的定向回归样例。

### 跨端兼容性：IDN借用整URL解析器导致结果不同，Web还会改写数字名称

位置：`Packages/UnicodeCore/Sources/UnicodeCore/IDNConverter.swift:80-98`和`Web/src/core/idn.ts:25-33`。

当前Swift的Foundation URL与Web的WHATWG URL不是同一个域名转换接口。定向探针得到以下结果；Web证据来自Node v24.19.0执行当前Web源码，尚未做浏览器端到端确认。

|输入|Swift encodeIDN|Web encodeIDN|
|---|---|---|
|`1234`|`1234`|拒绝：标签结构改变|
|`example.123`|`example.123`|拒绝：URL解析失败|
|`1.2.3`|`1.2.3`|拒绝：标签结构改变|
|`001.002.003.004`|`001.002.003.004`|`1.2.3.4`|
|`1.2.3.0x4`|`1.2.3.0x4`|`1.2.3.4`|

两端decodeIDN也沿用各自相同的处理路径。Swift证据为`data/review-2026-10-13/core-probe/output.txt`，Web证据为`data/review-2026-10-13/web-probes.json`的`numeric_idn_cross_platform`部分，复现脚本为`scripts/review-web-2026-10-13.mjs`。

[WHATWG Host parsing](https://url.spec.whatwg.org/#host-parsing)要求特殊URL的数字结尾host进入IPv4解析，其中非十进制表达和不足四段的输入会被归一化。[UTS #46 ToASCII](https://www.unicode.org/reports/tr46/#ToASCII)执行映射、验证、Punycode与DNS长度检查，没有这一步IPv4归一化。项目的IDN入口接收「完整域名」，因此建议明确IP地址输入的产品规则，再用一致的UTS #46转换接口或逐标签转换，避免URL解析器附带更改标签内容和数量。此问题是跨端兼容性问题，不能据此宣称Foundation的数字域名输出违反UTS #46。

## 有实测依据的效率优化

复现脚本：`scripts/review-2026-10-13/run-core-benchmark.sh`；基准源码：`scripts/review-2026-10-13/core-benchmark/main.swift`；原始数据：`data/review-2026-10-13/core-benchmark.txt`。输入为1,048,576字节ASCII文本；优化构建为`swiftc -O`；先用短文本初始化静态表。机器为macOS26.5.1、10个处理器。以下为一次测量，适合证明重复工作量，不是不同硬件的性能承诺。

|操作|耗时|产出字节数|
|---|---:|---:|
|35种风格各转换完整1MiB输入|3.2214s|102,109,032|
|先截80个字形簇，再生成35种预览|0.000379s|7,944|
|默认Zalgo参数（每侧3个标记、两侧、固定seed）计算一次|1.4544s|13,631,488|
|同一Zalgo输入与参数计算3次|4.3777s|40,894,464|

建议样式列表先截取预览输入，仅当前选中结果转换全文；同一输入、模式、参数、seed的结果及错误信息共用一次计算。较长全文转换可移出主线程，并用版本号或取消机制防止过时结果覆盖最新结果。基准没有测SwiftUI布局或键盘交互，不能把它称为已验证的真实UI卡顿时间。

核心内部还可减少一些稳定的分配和查表开销：`UnicodeTransformer.swift:156-157`每个scalar都重新定位风格表，可先取表一次；`PercentEncodingConverter.swift:10-18`可直接遍历UTF-8字节，ASCII原样保留，非ASCII字节输出`%HH`，避免每个scalar构造临时String；`BrailleMappings.swift:329-333`可在静态初始化时把缩写预计算为字符数组，避免内层循环反复分配。`Punycode.swift:33`的`filter(...).min()`可改为单次寻找最小合格值，减少临时数组；它处理的最终DNS标签最长63字节，优先级低于UI重复全文转换。以上是实现建议，尚未测量改动后的收益。

## 已核对的算法边界

现有Percent编码器明确保留全部ASCII，并仅编码非ASCII的UTF-8字节；这与通用URL路径、查询参数编码有不同的保留字符规则，不能直接替换为`encodeURIComponent`而改变既有行为。其严格UTF-8解码和无效输入报错路径未在本次审查中发现明确缺陷。

Braille解码器主动选择确定的缩写歧义，现有测试明确覆盖该策略。例如单独`?`编码为`⠦`后解码为`his`，`;`解码为`be`，独立双引号解码为`were`。这是已记录的有损边界，不作为本次bug。对完整UEB标准与盲文排版的符合性，本次未作认证结论。

Punycode已有乘加溢出、非法码点和代理码点检查，IDN额外核对小写规范形式、DNS长度和平台转换往返。在本次定向输入中未发现新的算术崩溃问题。UTS #46允许符号的范围与IDNA2008注册规则不同，接受某些emoji标签不等于能注册该域名，参见[UTS #46 Section 2](https://www.unicode.org/reports/tr46/#Unicode_IDNA_Compatibility_Processing)。
