# 键盘稳定性实施记录

日期：2026-10-13。范围：iOS键盘扩展中的字段替换确认、Shift双击和删除/空格长按状态清理。当前状态：代码已实施并冻结，41项定向状态回归检查和4项源代码接线检查通过；尚未完成真实iOS设备验证或完整Xcode构建。

## 行为变化

- 字段替换预览保存原始`documentIdentifier`、`DocumentContext`和替换计划。确认前同时检查字段身份、选区、光标前后文本以及重新计算的计划。任何一项变化都会清空预览、保留当前字段内容，并提示再次点击Apply。宿主上下文刷新时也会主动清除失效预览。
- Shift双击使用单调时钟记录连续点击，不再依赖自动大写产生的当前Shift状态。自动大写或手动关闭状态下，350毫秒内双击都可进入Caps Lock；单击解除Caps Lock。普通输入和布局切换会重置连续点击记录。
- `cancelTransientInteractions()`统一停止删除重复任务和空格长按任务，重置光标拖动状态及Shift连续点击记录。控制器`viewWillDisappear`和DeleteKey、SpaceKey的`onDisappear`调用该方法。空格手势额外记录是否仍有效，取消后迟到或重复的结束事件不会插入空格；正常短按仍只插入一个空格，长按光标移动保持可用。
- 状态层保存上一字段UUID，在`textWillChange`更新代理后及上下文刷新入口检查字段身份。只有UUID变化才取消临时交互；同一字段的普通文本刷新不会中断重复删除。重复删除每次删除前、空格长按进入光标模式前，以及拖动和结束入口也检查字段身份，防止宿主通知迟到时继续操作新字段。

## 修改文件

| 文件 | 变化 |
|---|---|
| `Unicode IME Keyboard/KeyboardDocumentProxy.swift` | 暴露可选字段身份标识。 |
| `Unicode IME Keyboard/KeyboardState.swift` | 保存及核对字段确认快照，调整Shift双击判定，提供统一临时交互清理，区分正常结束和取消的空格手势，按字段UUID变化停止旧字段手势。 |
| `Unicode IME Keyboard/KeyboardViewController.swift` | 控制器隐藏前清理长按任务；宿主`textWillChange`更新代理后检查字段身份。 |
| `Unicode IME Keyboard/KeyboardViews.swift` | DeleteKey和SpaceKey消失时清理长按任务及本地按压状态。 |

## 验证与留档

运行命令：`python3 scripts/implementation-2026-10-13/keyboard-state-regression.py`。脚本复用原审查的假宿主模型，直接使用当前UnicodeCore源码和键盘状态源码；仅调整模块导入以便在macOS中使用UIKit协议替身。编译采用单次`swiftc -j 1 -whole-module-optimization`，使用独立临时目录，不使用Package构建目录。原审查输出保持不变。本轮未运行句子性能基准、大型文本测试、xcodebuild、模拟器或真实设备UI。

41项状态检查覆盖：未变化的确认成功执行；字段正文变化、同文本不同字段身份、光标变化、选区变化均拒绝替换且不删除；刷新后失效确认被清除；主动取消不替换；自动大写、手动关闭及已锁定状态下的Shift行为；点击超时及中间输入打断双击；Option Shift层切换；删除和空格任务取消；取消后的迟到结束事件；正常短按空格；正常长按移动光标；已开始的重复删除停止；同一字段普通刷新不中断重复删除；同文本的新字段UUID立即取消删除和空格任务；上下文刷新取消新字段中的旧空格手势；宿主未通知时重复删除循环和空格结束入口拒绝操作新字段。结果为41项通过、0项失败。

另4项源代码接线检查单独通过：控制器隐藏回调、DeleteKey和SpaceKey的消失回调接入统一清理，`textWillChange`更新代理后检查字段身份。这4项只证明回调代码已连接，不计入状态检查，也不证明设备上的原生事件派发。

| 证据 | 内容 |
|---|---|
| [状态回归脚本](../scripts/implementation-2026-10-13/keyboard-state-regression.py) | 可重复运行的当前源码状态检查。 |
| [状态回归原始输出](../data/implementation-2026-10-13/keyboard-state-regression-output.txt) | 编译与41项状态检查结果，以及独立的4项源代码接线检查。 |
| [原生Swift语法解析输出](../data/implementation-2026-10-13/keyboard-native-parse-output.txt) | 六个原生键盘Swift文件的`swiftc -frontend -parse`结果；只验证语法，不验证UIKit类型或设备行为。 |

## 尚未验证的边界

假宿主模型只能证明状态机在给定输入下拒绝旧目标、正确处理Shift和取消任务，不能证明SwiftUI及UIKit在所有设备上都会发出相同生命周期回调。原生手势在视图不消失且不触发`onEnded`时的取消行为、Emoji/组合字符的宿主删除与光标单位、未允许Full Access时的共享设置持久化、Globe长按输入法列表和iPad浮动键盘仍需后续设备验证。本轮没有扩大这些功能。
