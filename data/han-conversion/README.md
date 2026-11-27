# 汉字转换数据

`opencc/`保存[OpenCC ver.1.4.1](https://github.com/BYVoid/OpenCC/releases/tag/ver.1.4.1)的未修改字典、参考配置和Apache-2.0许可证。[固定提交](https://github.com/BYVoid/OpenCC/tree/81223ed87ae53283ef518e2deac34b7971f8a39e)及原始归档SHA-256见`manifest.json`。`korean/`保存韩国字形的正反映射和逐项依据。

```sh
python3 scripts/generate-han-conversion.py
python3 scripts/generate-han-conversion.py --check
```

生成器在本地读取词表，写出Swift资源目录、Web转换路线元数据和`manifest.json`。清单记录每个来源文件的SHA-256和生成后的词条数。Web构建把和Swift相同的字表按阶段复制到`assets/core/han/`，文件名包含内容SHA-256的前16位。Swift与Web分发时都包含OpenCC和Unicode数据许可证。

Swift字表随应用安装。Web首次使用某条路线时下载所需的阶段，已下载且仍被当前版本引用的字表可离线使用。

## 字典处理

- 非同地区路线先按OpenCC的兼容汉字表合并有分解映射的字符，再由来源转入OpenCC标准繁体，最后应用目标字形。Swift阶段文件使用按码位排序的键值对，保留Swift普通字符串键会视为等价的兼容字符。带异体字选择符的序列由转换核心保留。
- 上游多候选默认取首项，反向字形遵循`@reverse-prefer`。简繁基础词组按上下文选字。生成器核验这些词组的每个改字都可由上游单字候选解释。部分地区词的繁体键可投影为简体词组，投影仍为同字对应，优先级低于OpenCC显式简繁词组。
- 大陆、台湾和香港之间可另选地区用词。此路线使用OpenCC独立的港台正反词表，也支持「U盤／隨身碟」等少量含拉丁字母的完整词。未命中词条时按字形转换。
- 日本汉字沿用OpenCC新旧字体对应及字形消歧短语。「予／預」「弁／辮」保留上游已给出例词的字形对应。筛选后保留「弁護→辯護」和「弁膜→瓣膜」等字形消歧；「丁寧」这类日语表达按字形处理。以韩国字形审计表和简繁、地区字形表校对中转，避免「真」「概」流入台湾或香港时变成「眞」「槪」。保留日本常用的「岩」，并单独处理「巖／巌」。[日本常用汉字表](https://www.bunka.go.jp/kokugo_nihongo/sisaku/joho/joho/kijun/naikaku/kanji/joyokanjisakuin/index.html)
