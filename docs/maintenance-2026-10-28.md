# 项目数据清理与恢复

日期：2026-10-28。清理前的产品基准为`6272fd1`。检查范围包含当前项目目录、全部Git引用、不可达对象、辅助日志、未跟踪验收资料和本地Web资源。先盘点，再归档，最后执行Git压缩；未改写提交历史，未修改远端。

## 已执行范围

|资料|原始字节|归档字节|处理|
|---|---:|---:|---|
|旧Web测试目录，含4套2026-08-22Firefox隔离profile、手写玻璃原型和可重建测试输出|52,218,602|3,576,303|迁入`__deprecated/storage-2026-10-28/legacy-web-tests.zip`|
|5套带已归档标记、且对应提交仍存在的Git辅助日志|42,839,094|8,553,740|迁入同目录`legacy-ai-logs.zip`|
|152个未跟踪原始验收文件，含截图、构建日志及Claude界面基线|8,719,004|6,694,159|迁入同目录`raw-evidence.zip`|

ZIP迁移前生成逐文件路径、字节数和SHA256；迁移时使用`zip -T -m`验证压缩包后移动文件；随后再次从压缩包读取全部2,059个文件，比对原始SHA256。没有用「原目录已消失」代替完整性校验。归档仅保存在本机，包含本机路径的原始日志不纳入Git。

main历史只有409个blob，合计5,997,489逻辑字节，未发现巨型产品文件。原Git对象库有2,188个松散对象、约49.68MiB。较大的不可达对象属于旧浏览器缓存与SQLite资料，仍保留在Git的不可达对象压缩包中。执行`git -c gc.reflogExpire=never -c gc.reflogExpireUnreachable=never gc --cruft --prune=never`后对象库约24.81MiB；refs、AI notes、reflog和不可达对象均保留。完整性复核首轮发现`.git/refs/.DS_Store`被Git当成无效引用；该Finder元数据已移至`__deprecated/storage-2026-10-28/git-refs-DS_Store`，随后`git fsck --full --no-reflogs --no-dangling`退出码0，stdout和stderr均为空。首轮失败原文保留在本地raw目录，完整记录为`data/maintenance-2026-10-28/git-fsck.json`。

清理前约186MiB，清理和本轮开发后以`data/maintenance-2026-10-28/storage-audit.json`最终测量为准。范围是项目目录，包括`.git`、依赖、当前构建和恢复归档；不把移入同一磁盘普通目录当作释放空间。验证期间生成的外部临时编译缓存另行记录，不并入这项项目目录测量。

## 保留范围

- 产品源码、设计需求、已跟踪摘要和截图、Unicode原始来源数据。
- 当前`Web/local-art/`、`Web/dist/`、`Web/dist-local/`与依赖。
- 当前仍在写入的Git辅助日志，以及用途未确认的小目录。
- 所有提交与远端引用。清理前的全部引用另有`__deprecated/before-maintenance-2026-10-28.bundle`，已通过`git bundle verify`。

## 恢复与引用

完整映射是`data/maintenance-2026-10-28/archive-manifest.json`。每项包含原项目相对路径、原字节数、原SHA256、压缩包及压缩包SHA256。

在项目根目录恢复单个文件：

```bash
python3 scripts/maintenance/archive-local-data.py --restore data/visual-restoration-2026-10-23/claude-baseline.patch
```

恢复工具拒绝覆盖现有文件，并先校验归档成员SHA256。也可用`unzip -l __deprecated/storage-2026-10-28/raw-evidence.zip`只读列出内容，再用`unzip -p`读取个别文件。不要把整套旧Git辅助日志覆盖回当前`.git`；如需研究旧日志，解压到单独目录。

`scripts/implementation-2026-10-13/browser-parity.mjs`已支持原路径缺失时直接从归档读取两份浏览器原始结果，无需解包。视觉恢复说明中的Claude基线引用已更新。旧报告中的其他原始文件路径可按本清单定位，已跟踪的摘要和图像链接保持可用。

重新生成Web测试输出使用`cd Web && npm test`。本轮已重建并通过49项测试，旧profile和手写原型不会随测试重建。归档脚本拒绝覆盖已有压缩包，也拒绝用新盘点覆盖已验证的恢复清单。

本轮代码提交后，工具将原活跃辅助日志标为已结束，且明确对应提交`29438a6`。另有12,497,938字节已迁入`session-closed-ai-logs.zip`（2,487,508字节），逐文件SHA256通过；恢复映射为`data/maintenance-2026-10-28/post-commit-ai-archive.json`。当前活跃目录继续保留。

最终项目目录约86MiB（含本地恢复归档），约186MiB为清理前四舍五入测量。本轮编译、单元测试及失败Runner的诊断包位于系统临时目录`unicode-ime-*20261028*`，不纳入此目录比较；本项不声称整台电脑的净可用空间增量。
