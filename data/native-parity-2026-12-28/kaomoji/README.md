# 原生颜文字词库与搜索核对

2026-12-28核对通过。原生端和Web共12个大类、547个细分类、37,208条颜文字，其中单行37,089条，多行119条。

## 数据与实现

[Web构建脚本](../../../Web/scripts/kaomoji.mjs)使用[原始快照、词表和许可](../../kaomoji/README.md)。本次完整读取公开构建的`library.json`和`NOTICE.txt`。词库JSON的SHA256为`7c346c3b5a77c4a9c503bff564c844153bada5c7047b45e98309774976046324`。

[资源生成脚本](../../../Packages/UnicodeCore/KaomojiResources.mjs)通过Web的Library读取分类、别名、标签和正文，生成[原生离线资源](../../../Packages/UnicodeCore/Sources/UnicodeCore/Resources/Kaomoji/)。正文971,400字节，索引711,552字节，双MIT许可2,299字节。正文保留原始UTF-8、空格和换行，按字节长度定位。许可与Web及[来源文件](../../kaomoji/NOTICE.txt)逐字节一致。

[宿主页面](../../../Unicode%20IME/KaomojiPage.swift)和键盘首次打开时在后台读取[索引](../../../Packages/UnicodeCore/Sources/UnicodeCore/KaomojiLibrary.swift)。正文采用文件映射，只解码可见区域和缓冲行。两端使用[同一布局计算](../../../Packages/UnicodeCore/Sources/UnicodeCore/KaomojiLayout.swift)，键盘采用紧凑尺寸。收藏按Web构建分配的ID保存。后续若调整词库顺序，需按旧版正文迁移收藏并更新存储版本。

## 核对结果

- [Web对照脚本](reference.mjs)逐一检索547个细分类的7,064组分类名称和关键词，先核对每组返回的完整ID列表和顺序，再用[Swift检查程序](main.swift)按相同条件检索。差异0组。
- 55组跨分类查询覆盖三语大类标题、混合输入、同义词、词组、读音、字面符号、空搜索和无结果。逐条比对ID、分类和顺序，差异0组。
- [Swift单元测试](../../../Packages/UnicodeCore/Tests/UnicodeCoreTests/KaomojiTests.swift)5项通过。验证全量正文去重及行宽行数、三语搜索、收藏交集和空白保留。宿主在288、358、728、760pt下逐行核对定位与覆盖，键盘在320、390、844pt下核对紧凑行宽和高度。

## 复跑

在仓库根目录执行。已生成当前公开Web构建时可跳过第一条。检查脚本在系统临时目录生成Web结果和Swift可执行程序。

```sh
(cd Web && npm --ignore-scripts run build)
bash data/native-parity-2026-12-28/kaomoji/check.sh
swift test --package-path Packages/UnicodeCore --scratch-path /private/tmp/ime-faces-check --jobs 3 --filter Kaomoji
```

更新词库时先生成公开Web构建，再运行`node Packages/UnicodeCore/KaomojiResources.mjs`重建原生资源，最后复跑检查。
