# 韩国汉字字形转换

| 文件 | 用途 | 条数 |
| --- | --- | ---: |
| `traditional-to-korean.tsv` | 中国传统汉字→韩国教育用字形 | 41 |
| `korean-to-traditional.tsv` | 韩国教育用字形→中国传统参考字形 | 39 |
| `evidence.tsv` | 逐字依据、当前教材页码和反向取值 | 41 |

两张转换表为UTF-8，每行两个单码位统一汉字，以Tab分隔，无表头。中国传统参考字形是已核对的入口或反向输出，可再由目标地区的转换表处理，例如韩国「裏」经参考字形「裡」可得到台湾「裡」或香港「裏」。

## 收录口径

- 从Unihan的变体关系及教育部异体字字典选出候选，人工筛选可逐字替换的字形。传统一侧均有台湾CNS 11643第一字面（`kIRG_TSource`的`T1`来源），韩国一侧均同时见于Unihan教育用字字段和韩国现行教材编修参考的基础汉字表。其中40条的韩方字形有韩国KS X 1001（`K0`）编码，`祕`为KS X 1002（`K1`）。[UAX #38](https://www.unicode.org/reports/tr38/)、[韩国教材编修参考](https://cdn.kosac.re.kr/files/legacy_data/jnrepo/upload/jnBrdBoard/202304/4218d69f2c4343b88c2a7dde9fa62706_1680754521571.pdf#page=50)
- `kKoreanEducationHanja`标记字形所在的教育用字表年份，当前固定数据为2007年；`kKoreanName`标记部分人名用字首次收入年份，按阅读对象和用途处理，两列均无对应字形字段。`kIRG_KSource`记录编码来源；同收两个异体时，用当前教材和异体关系确定可替换项。UCD的`StandardizedVariants.txt`另行定义变体选择符序列，本表逐码位转换。[UAX #38](https://www.unicode.org/reports/tr38/)、[Unicode 17.0.0 StandardizedVariants.txt](https://www.unicode.org/Public/17.0.0/ucd/StandardizedVariants.txt)
- 「教育」→「敎育」见教材第51页，「真正」→「眞正」、「清」→「淸」和「青」→「靑」见第59页，「鄉」→「鄕」见第61页。教材继续采用「峰」「獎」「隸」「毀」，这些字形直接保留。字表之外的词义区分、专名、读音和字型渲染由各自的数据与处理决定。[韩国教材编修参考](https://cdn.kosac.re.kr/files/legacy_data/jnrepo/upload/jnBrdBoard/202304/4218d69f2c4343b88c2a7dde9fa62706_1680754521571.pdf#page=50)
- 「污」「汙」合并为「汚」，反向取「污」。「溼」转成「濕」，反向保留通用繁体「濕」。其余条目各自反向对应；有语义、读音或用途歧义的候选如「沉／沈」「里／裏」按原字保留。[污、汚、汙字形](https://dict.variants.moe.edu.tw/dictView.jsp?ID=-61542)、[UAX #38](https://www.unicode.org/reports/tr38/)

## 来源与复核

- Unicode 17.0.0 `Unihan.zip`，SHA-256为`f7a48b2b545acfaa77b2d607ae28747404ce02baefee16396c5d2d7a8ef34b5e`。读取`Unihan_OtherMappings.txt`、`Unihan_IRGSources.txt`、`Unihan_Variants.txt`。Unihan数据©2025 Unicode, Inc.，衍生字段适用[Unicode License V3](LICENSE-UNICODE.txt)。[数据压缩包](https://www.unicode.org/Public/17.0.0/ucd/Unihan.zip)
- 韩国《2022修订教育课程教科书编修参考》第二册，SHA-256为`adfe4738170cf47e5e08833f670ce63102974db8034b355e21781e11516d618b`。读取第48–62页，逐字核对用第50–62页。项目记录核对结果、页码及单字，原文由发布方提供。[韩国科学创意财团发布文件](https://cdn.kosac.re.kr/files/legacy_data/jnrepo/upload/jnBrdBoard/202304/4218d69f2c4343b88c2a7dde9fa62706_1680754521571.pdf)
- 台湾教育部《异体字字典》正式七版（2024）用于核对七组在Unihan中无直接变体关系的字形，逐条链接见`evidence.tsv`。[台湾教育部异体字字典](https://dict.variants.moe.edu.tw/)

下载两个固定版本原件后，在macOS从项目根目录运行以下命令。将示例路径替换为下载文件的位置。

```sh
swift -module-cache-path /tmp/unicode-ime-korean-swift-cache \
  scripts/han-conversion/korean-education-pages.swift /tmp/unicode-ime-korean-education-2022.pdf \
  > /tmp/unicode-ime-korean-education-2022.txt
python3 scripts/han-conversion/korean-audit.py \
  /tmp/unicode-ime-unihan17.zip /tmp/unicode-ime-korean-education-2022.txt \
  > /tmp/unicode-ime-korean-audit.tsv
cmp /tmp/unicode-ime-korean-audit.tsv data/han-conversion/korean/evidence.tsv
```
