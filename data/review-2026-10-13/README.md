# 审查证据索引

原始本机验收资料已于2026-10-28迁入`__deprecated/storage-2026-10-28/raw-evidence.zip`，压缩包成员保留原项目相对路径。已跟踪摘要和图像保留原位；恢复步骤见`docs/maintenance-2026-10-28.md`。

产品源码基准：`f57a37729d1cc759d995df68b2439d6e86c6ab71`。改动前checkpoint：`4e8792822dcdfdfc6cadc1c78dfe0091c1c6944d`。两者的产品源码相同。当前结论及建议见`docs/review-2026-10-13.md`，机器可读验证结果见`validation-summary.json`，官方依据见`sources.json`。

原始命令日志保留在本机项目目录。含本机用户路径的日志不纳入Git；报告和机器可读摘要保留可共享的结论与验收边界。

## 实际执行命令

以下仅记录已执行过程。构建和测试已经完成，不需要为了恢复审查而重跑。命令的工作目录为项目根目录，Web命令的工作目录为Web子目录。原始日志保留了工具链、目标、编译过程与最终结果。

|项目|命令|结果文件|
|---|---|---|
|Swift测试|`swift test --package-path Packages/UnicodeCore --scratch-path build/review-2026-10-13/swift`|`swift-test-verified.log`|
|Web测试|`npm test`|`web-test.log`|
|Web类型检查|`npm run typecheck`|`web-typecheck.log`|
|Web构建|`npm run build`|`web-build.log`|
|macOS构建|`xcodebuild -project 'Unicode IME.xcodeproj' -scheme 'Unicode IME' -destination 'generic/platform=macOS' -derivedDataPath build/review-2026-10-13/macos CODE_SIGNING_ALLOWED=NO build`|`macos-build.log`|
|iOS构建|`xcodebuild -project 'Unicode IME.xcodeproj' -scheme 'Unicode IME' -destination 'generic/platform=iOS Simulator' -derivedDataPath build/review-2026-10-13/ios CODE_SIGNING_ALLOWED=NO build`|`ios-build.log`|
|plist检查|`plutil -lint 'Unicode IME Keyboard/Info.plist' 'Unicode IME Keyboard/Unicode IME Keyboard.entitlements' 'Unicode IME/Unicode IME.entitlements'`|`plist-lint.log`|
|原有已跟踪文件隐私检查|`python3 scripts/check_repo_privacy.py --all`|`privacy-check.log`|
|核心定向探针|`bash scripts/review-2026-10-13/run-core-probe.sh`|`core-probe/output.txt`|
|核心效率样本|`bash scripts/review-2026-10-13/run-core-benchmark.sh`|`core-benchmark.txt`|
|键盘状态探针|`python3 scripts/review-2026-10-13/keyboard-state-probe.py`|`keyboard-probe-output.txt`|
|Web源码VM探针|`node scripts/review-web-2026-10-13.mjs`|`web-probes.json`|

`swift-test.log`、`swift-test-local-cache.log`及`xcode-list.stderr`记录沙盒内的环境失败。`xcode-project.json`因初次工程查询失败而为空，不是有效工程元数据。最终通过日志是`swift-test-verified.log`、`macos-build.log`和`ios-build.log`，不能使用早期环境失败判断产品状态。

## 浏览器证据

浏览器使用本地Web构建、仅监听`127.0.0.1:8765`的临时服务和合成文本。`web-browser-evidence.json`记录界面观察与验证限制。`web-dialog-open.jpg`和`web-dialog-tab-leak.jpg`对应完整结果弹窗的非模态状态与Tab焦点离开；`web-copy-selected.jpg`对应局部复制核验，结果未证实复制覆盖缺陷。临时服务已停止。

## 使用边界

键盘探针使用当前源码与合成ASCII代理，不代表iOS设备验收。Web VM探针执行当前源码，但不代表浏览器完整更新周期。效率数据是单机算法计时，不能当作UI交互延迟或峰值内存。大文本低频，性能项保留为后续建议。
