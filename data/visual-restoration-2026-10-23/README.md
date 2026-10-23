# 视觉恢复证据

日期：2026-10-23。入口为`docs/visual-restoration-2026-10-23.md`。

- `original-visual-requests.json`：本项目2026-08-22原始用户消息的定向摘录，含消息ID、物理行号、UTC时间和源文件摘要。通过`extract-requests.py`提取，不复制整段私人会话。
- `before-*.png`和`after-*.png`：本地预览的旧基线与恢复后的主界面、设置及控件截图，使用默认示例文本。
- `browser-observations.json`：只读DOM几何及材质采样，包含中间观察；最终接受范围以`validation-summary.json`为准。
- `checks.json`及日志：独立子任务运行的类型检查与21项测试，字段`build_run`和`ui_operated`仅描述该子任务；最终构建和UI验收已另记入`validation-summary.json`。
- `validation-summary.json`：最终验收范围、局限和构建SHA256；通过`summarize-validation.py`从观察数据重算。
- `claude-baseline.patch`、`claude-ui-baseline.tar.gz`及`initial-git-status.txt`：仅本地保留的完整修改前快照。Claude源码还可从本地commit`e8e3088`恢复。这些冗余快照不纳入Git。

所有数据均为本地合成示例和项目历史证据，不含真实输入内容、凭据或上传记录。无远端推送或部署。
