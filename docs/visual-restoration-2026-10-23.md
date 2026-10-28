# Web界面视觉恢复

日期：2026-10-23。范围为Web/PWA。沿用Claude重设计后的布局和功能，仅恢复既有视觉要求。原生App与键盘不在本轮修改范围。

## 基线与证据

修改前HEAD为`5bfc498`，Claude尚未提交的重设计已保存为本地checkpoint`e8e3088`。原始工作树差异和界面源码原路径为`data/visual-restoration-2026-10-23/claude-baseline.patch`及`claude-ui-baseline.tar.gz`，2026-10-28已迁入`__deprecated/storage-2026-10-28/raw-evidence.zip`，保留相同的归档成员路径。需要单独恢复时，在项目根目录运行`python3 scripts/maintenance/archive-local-data.py --restore data/visual-restoration-2026-10-23/claude-baseline.patch`，压缩源码同理。逐文件SHA256与完整恢复映射见`data/maintenance-2026-10-28/archive-manifest.json`。

已核对2026-08-22的项目原始Kiro用户消息，而非仅采用后续Claude的总结。可移植摘录见`data/visual-restoration-2026-10-23/original-visual-requests.json`，包含原会话ID、消息ID、UTC时间、物理行号和源文件SHA256；提取脚本为`scripts/visual-restoration-2026-10-23/extract-requests.py`。源文件位于原项目对应的本机Kiro会话存储中，不纳入Git。

后续2026-10-17的Claude项目记录再次确认：保留简洁设计，同时恢复卡片、按钮、控件与导航的高光和纵深；Results要突出；玻璃珠应增加透明度，避免实心观感。该反馈与早期要求一致。

## 逐组件对照与设计

|组件|原始要求与消息物理行号|当前基线与本轮处理|
|---|---|---|
|普通按钮、复制及剪贴板按钮|5690要求渐变和透明度；6636要求统一渐变、玻璃立体感；7260反对中性按钮灰暗、不通透|基线浅色按钮填充alpha为.82至.98，复制按钮为实色渐变。改为透色渐变、柔和内高光、边缘光和分层阴影；工具栏内的按钮本身也恢复玻璃表面|
|底部Results和完整结果浮窗|4915要求底部悬浮；6636、8374、8744反复要求透明与模糊；7260澄清过暗的是整页遮罩|降低浮窗遮盖度，保留最高阴影层级和边缘高光，让后方内容透成模糊色块；保留浅色亮遮罩、深色暗遮罩|
|导航栏|6845要求三个页面共享底栏，当前页有bubble，设置为独立bubble，参考iOS26 Apple Music；7517要求移动bubble|保留Claude现有结构、形状和移动效果，选中气泡改为透明渐变；设置仍有图标和文字|
|页面上方工具栏|5690要求撤销重做置顶；6845要求手机上方右侧悬浮|位置不变；桌面工具栏也使用透明玻璃与背景模糊，三个按钮保留各自立体高光|
|主题选择器|6845要求药丸形；7517要求移动bubble；7693要求主题渐隐transition|保留药丸及动效，将选中气泡从实白改为透明渐变|
|卡片、编辑器、列表|早期批准的Glass规格覆盖编辑器、卡片与控件；8071要求选中条目背景横向占满卡片；10-17再次明确卡片高光、纵深|恢复卡片的背景模糊和半透明材质；保持完整列表自然页面滚动、选中背景占满宽度，不增加行外装饰或内嵌滚动区|
|勾选控件|9010反对深色实心背景；9128要求tick本身为深色，避免整体低对比|使用透明青色玻璃底；浅色tick为深青，深色tick为亮青，保持辨识|
|开关圆钮|7517要求白色圆圈居中且具有Glass效果|保留正确居中尺寸，圆钮恢复透色渐变、边缘光与阴影，轨道保持凹面|
|滑块|09-30的`bca2205`与`07af76f`记录玻璃轨道、玻璃圆钮、主题色及边界限制；未找到对应原始用户文字|沿用已实现的胶囊结构和边界，恢复带青色的透明圆钮和半透明填充。该依据属于历史实施记录，不表述为已核实用户原话|
|背景与品牌色|6845要求明度更高、饱和度更低且固定；8374要求绿色略偏青；8911验收「修改都符合预期」|保留固定、低饱和背景和已验收的#35c7c3色系，不新增背景装饰。最初要求允许#39c5bb或相近色，未指定最终精确色值|
|完整结果和选项动效|7517要求完整结果退出动画；8374要求选项出入动画|保留Claude已有动效与交互层级|
|临时通知|7517要求无需移动，原地自动消失|去除当前toast的平移和缩放，改为原地淡入淡出|

透明度和blur比例是本轮实现参数，并非用户指定数值。卡片blur为偏好值的.8倍、控件为.6倍、浮层为1倍；默认仍为14px，设置范围0至42px保持不变。

不沿用GPT或Claude自行提出的「只有浮层可模糊」「卡片和控件不得模糊」限制。玻璃材质覆盖所需组件，同时保留现有简洁布局。减少透明度、不支持backdrop-filter及forced-colors时提供可读的不透明回退；减少动态效果时保留原有适配。

不恢复eyebrow标签、Local标识、目录计数、文件选择器或多余说明。文件选择器已被8744明确移除。保留三行等宽输入、比例字体结果、手机四操作单行、现有弹层和导航交互。

## 验证与当前状态

已完成本地实现与验收。Web类型检查通过，现有测试21/21通过，最终生产构建退出码0。构建使用`npm run --ignore-scripts build`以跳过会删除旧dist的prebuild；首次构建前已将旧产物移动到`__deprecated/visual-restoration-2026-10-23/dist-before-build`，后续构建仅覆盖输出。未推送或部署。

通过Codex内置Chromium浏览器检查深浅色主界面、设置、转换选项、完整结果、设置覆盖完整结果及导航保留交互层级。320×740、390×844、768×1024和1280px桌面宽度均未出现横向溢出；稳定后的Results四操作保持单行、目标至少44×44px，手机Results位于导航上方。最初一次进入动画期间的目标尺寸测量包含scale缩放，因此短暂小于44px；该原始观察已保留，稳定后的复核通过。

模糊量0、14、42均通过设置界面核对生效。减少透明度模式下卡片、按钮与浮层取消blur并使用实色；高对比模式的弹层原先仍透出后方文字，现已改为系统实色背景，并为SVG图标使用系统颜色适配；减少动态效果时设置transition为0s。浏览器没有记录到error或warning。

原始浏览器观察见`browser-observations.json`，只读采集脚本为`scripts/visual-restoration-2026-10-23/audit-dom.js`；几何、无障碍媒体状态与构建CSS摘要可通过`summarize-validation.py`复核，结果见`validation-summary.json`。最终CSS源码与构建产物SHA256一致。截图与控制台检查由浏览器工具执行，数据处理脚本不冒充真实浏览器操作。

验收边界：未进行真实iPhone安装PWA、Safari或Firefox渲染验收；无backdrop-filter浏览器的回退仅核对源码，未以独立旧浏览器验证。未改动或验证原生Swift App与键盘。

## 预览与截图

本地预览为`http://127.0.0.1:4173/`。需要恢复预览时，在项目根目录运行`python3 -m http.server 4173 --bind 127.0.0.1 --directory Web/dist`。运行前可在Web目录执行`npm run --ignore-scripts build`；如要清理旧产物，先移入`__deprecated/`。预览中出现资源更新提示时选择「立即更新」，以免继续查看旧service worker缓存。

![桌面浅色](../data/visual-restoration-2026-10-23/after-desktop-light.png)

![桌面深色](../data/visual-restoration-2026-10-23/after-desktop-dark.png)

手机与设置细节见同目录的`after-phone-light.png`、`after-phone-dark.png`、`after-phone-settings-light.png`、`after-phone-settings-dark.png`、`after-phone-options-light.png`及`after-phone-full-light.png`；旧设计截图文件名以`before-`开头。
