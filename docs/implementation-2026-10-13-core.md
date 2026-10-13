# 转换核心实现记录（2026-10-13）

基线commit：`4e87928`。本次修改Swift与Web的Unicode escape解码和IDN转换入口，以及对应转换测试。Percent与Braille契约保持不变。实现期间未执行应用构建、浏览器测试、Swift包测试或npm测试，统一验证由统一验证流程串行执行。

## Escape解码

Swift与HTML的带结束符候选共用一个顺序扫描器。扫描在当前结束符或后续的可识别escape前缀处停止，避免逐候选反复搜索剩余全文。扫描遇到结束符时，无效内容仍以完整候选报告；没有遇到结束符时，保持原来「前缀与连续合法数字」的简短问题片段，剩余原文保持可见。无效UTF-16固定四位候选也会在下一候选前停止，不会消费下一候选的反斜杠和`u`。

恢复遵守当前模式：Common只识别`\u`；Broad额外识别`U+`与`&#`。同一候选的扫描和数字解析只会有限次访问同一字符，不再对多个未闭合候选反复扫描重叠全文。新增两端一致的8条恢复与无效片段语料、Common模式边界语料，以及4096个连续未闭合候选后接合法escape的语义回归。回归不使用耗时阈值，以免测试受机器负载影响。

相关文件：`Packages/UnicodeCore/Sources/UnicodeCore/UnicodeEscapeConverter.swift`、`Web/src/core/escapes.ts`及两端转换测试。

## IDN转换

保留原有完整域名预处理、标签数量、字符集合、首尾连字符、A-label规范形式、DNS长度和尾根点检查。调用平台URL解析器时，给整个已预处理域名附加固定的`.invalid`后缀，取得ASCII host后核验并剥离该后缀，再检查真实域名。

固定非数字末标签让WHATWG URL留在域名分支，避免将数字域名与IP样式文本附带改写为IPv4地址。处理整个域名可以保留跨标签的Bidi上下文；简单逐标签处理可能漏掉「数字标签与从右到左书写标签共同出现」时的限制。`.invalid`仅供本地解析，不发起网络请求，也不进入输出。真实域名的253字节上限在剥离后缀后检查，后缀不计入用户输入的DNS长度。

两端新增同一组数字标签、IP样式名称、大小写、Unicode映射和尾点语料，预期`001.002.003.004`与`1.2.3.0x4`均保留原有拼写，仅规范英文字母大小写。新增映射后空标签、跨标签Bidi、Joiner和混合书写方向的拒绝语料。Web另补与Swift既有测试一致的253字节最大域名和超限域名验证。

标准依据：[WHATWG Host parsing](https://url.spec.whatwg.org/#host-parsing)规定数字结尾host进入IPv4解析；[UTS #46 ToASCII](https://www.unicode.org/reports/tr46/#ToASCII)不执行IPv4归一化。

相关文件：`Packages/UnicodeCore/Sources/UnicodeCore/IDNConverter.swift`、`Web/src/core/idn.ts`及两端转换测试。

## 验证状态

七个核心源代码和测试文件的`git diff --check`已通过，结果留档于`data/implementation-2026-10-13/core-static-check.txt`，复现脚本为`scripts/implementation-2026-10-13/check-core-diff.sh`。Swift与Web测试、平台Bidi行为、附加后缀后最大域名长度行为，待统一验证流程统一验证，不把新增测试源码视为已执行结果。

## 回归发现：Node URL的Bidi检查与Foundation不同

统一验证流程执行第一轮验证后，Swift的84个测试通过；Web新增的Bidi回归测试失败，原始日志保留在`data/implementation-2026-10-13/web-test-attempt1.log`。统一验证流程复核当前Node输出后确认，Node接受`1.مثال`并得到`1.xn--mgbh0fb`，接受`aא.com`并得到`xn--a-0hc.com`；Foundation拒绝相同输入。固定后缀已解决数字host的IPv4改写，但保留完整域名上下文仍不足以弥补平台Bidi校验缺口。

核对[Node v24.19.0官方URL绑定](https://raw.githubusercontent.com/nodejs/node/v24.19.0/src/node_url.cc)和[所带Ada实现](https://raw.githubusercontent.com/nodejs/node/v24.19.0/deps/ada/ada.cpp)后，发现Ada在第9433行仅对当前含RTL字符的标签执行Bidi检查，没有将整个域名是否为Bidi域名传入纯ASCII数字标签；第9442行的LTR循环使用`i < last_non_nsm_char`，遗漏最后的非NSM字符。两处结构分别解释了上述失败输入。

已追加Web修复：平台继续承担映射、规范化和Punycode处理，对结构与A-label已核验的规范化解码标签补充[RFC5893第2节](https://www.rfc-editor.org/rfc/rfc5893.html#section-2)的六条Bidi规则。只有整个域名出现Bidi_Class为R、AL或AN的字符时，才启用所有标签的Bidi校验，保持纯ASCII数字域名契约。不改变已通过验证的Swift平台转换逻辑，只给两端追加相同语料。

分类来自固定Unicode17.0的[官方DerivedBidiClass数据](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedBidiClass.txt)。源文件与许可证留档于`data/implementation-2026-10-13/unicode-17.0.0/`，源文件SHA-256为`4867b4b7f0731ed1bfcd34cc6251211ff1542541fce0734b6fbda139ee80b3a4`。生成脚本先完整应用24条`@missing`默认范围，再应用2323条明确范围，合并为748条非L区间；L作为补集默认值，其他禁止用于Bidi标签的分类统一保留为Other。表嵌在现有`Web/src/core/idn.ts`中，生成块为21,241字节，没有增加离线shell的模块依赖。生成命令为`python3 scripts/implementation-2026-10-13/generate-idn-bidi.py`，源URL、hash、字节数和生成块hash记录于同目录`provenance.json`。

维护时必须显式选择新的Unicode版本并核对官方源文件hash，再重新生成表与验证语料，不能使用系统Python自带的不同版本属性数据。该表仅提供Bidi分类，不扩大底层URL平台接受的Unicode字符范围；平台映射仍可能受各端Unicode版本差异影响。本次只补Bidi规则，不新增完整IDNA实现。

原有失败测试保留，两端追加正常RTL、EN数字、AN数字、NSM尾、RTL域名中的合法LTR标签、纯ASCII数字名称，以及错误LTR末尾RTL、RTL中混入LTR、错误数字开头、Bidi域名纯数字标签、AN/EN混用语料。每条错误语料同时检查Unicode输入和对应A-label输入被拒绝，合法语料检查A-label重复编码与Unicode解码往返。追加代码与语料尚未执行构建或测试，统一验证流程统一验证。

## 后续回归：Foundation的全ASCII A-label域名上下文

统一验证流程执行追加语料后，Web的21个测试通过；Swift在A-label域名的两项拒绝断言中失败，原始日志保留在`data/implementation-2026-10-13/swift-test-final-attempt1.log`。它说明Foundation也可能在全ASCII A-label入口未对相邻数字标签应用完整Bidi域名上下文，不能只验证每个A-label自身。

已追加最小Swift修复：原有结构与规范形式检查过程中收集每个标签的规范化Unicode形式；只有出现A-label时，再整体调用`platformASCIIHost`并核对ASCII回转结果。这保留Foundation的映射与Bidi规则，没有复制Bidi分类表。调用链为`validatedASCIILabels → decodedALabel → platformASCIIHost`，以及`validatedASCIILabels → platformASCIIHost`；`platformASCIIHost`只操作Foundation URL，不调用标签验证，因此不存在递归。纯ASCII非A-label名称沿用原路径，尾点与DNS长度仍由既有真实域名检查负责。现有失败语料全部保留，修复后待统一验证流程再次统一验证；本次实现阶段未执行编译或测试。

最终定向结果：Swift85项测试、13个套件通过（data/implementation-2026-10-13/swift-test-final.log）；Web21项短测试通过（data/implementation-2026-10-13/web-test.log）；Web类型检查和构建通过。保留首次失败记录，修正后未删除或弱化任何失败语料。双浏览器实际验收另行记录。
