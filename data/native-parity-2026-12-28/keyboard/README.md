# iOS键盘回归

2026-12-28，键盘状态及词库检查207项、源码接线检查4项全部通过。见[原始输出](keyboard-state-regression-output.txt)。同一批Swift源码用iOS模拟器SDK、arm64、部署目标26.5和扩展API限制做了类型检查，两份Localizable.strings通过plutil校验。

## 范围

- 「文本样式」和「转换」首项共用「还原文本」。支持自动识别、移除叠加符号、指定原样式。预览、复制、应用及重复沿用系统选区、光标所在句子和输入框确认路径。手动倒序还原、输入框切换失效保护、空结果保护均已检查。
- 键盘工具栏的「|ω･)」打开颜文字。复用UnicodeCore的12大类、547个子分类，37,089条单行、119条多行。按320、390、568、844、1024pt五种键盘宽度，分别扣除左右各6pt，对37,208条内容逐条核对行号、偏移量和高度。
- 轻触插入时保留空格和换行。点击搜索才使用当前选区，关闭面板即清除查询。分类与浏览位置保留在键盘本次会话内。收藏只写词库编号，开启完全访问时使用现有App Group，关闭时使用键盘扩展的本地偏好。两种存储独立。
- 文本输入和替换通过模拟文档接口验证。真实iPhone或iPad上的手势、VoiceOver、完全访问开关及宿主App对多行输入的处理仍需实机检查。

## 复跑

在项目根目录执行。依次应用2026-12-19编解码测试补丁和[本次补丁](keyboard-regression.patch)，结果写入临时目录。脚本使用Swift编译器和项目随附的汉字转换及颜文字资源。

```sh
check_dir="$(mktemp -d)"
patch -s -o "$check_dir/keyboard-regression-2026-12-19.py" data/platform-parity-2026-10-28/keyboard-regression.py < data/encode-decode-2026-12-19/keyboard-regression.patch
patch -s -o "$check_dir/keyboard-regression.py" "$check_dir/keyboard-regression-2026-12-19.py" < data/native-parity-2026-12-28/keyboard/keyboard-regression.patch
python3 "$check_dir/keyboard-regression.py" --output-directory "$check_dir"
```
