# 卡片气球的绘图布局

日期：2026-10-28。基准来自`Web/src/designs/snowMiku/art.ts`的`cardBalloon()`和`scenery.css`的`.card-balloon`，包括1000×1400原始SVG画布、74×74元素、`background-size:contain`、中心定位、三份独立SVG叠加及`50% 35.714%`旋转原点。

## 布局与绘制

74pt正方形中的SVG显示区域为52.857×74pt，水平起点为10.571pt；原始画布坐标(500,500)对应元素内(37,26.428571)pt。CSS旋转原点为(37,26.428360)pt，保留原字面百分比，不改为正方形中心。几何路径再按每种素材自身的`scale`缩放，公开三种和前三种甜点为2，兔子饼干为1.75。

原生旧布局把主体宽度直接设成74×0.88pt，并将主体中心放在正方形中心。它忽略了SVG的1000×1400比例和各素材倍率，公开素材的主体约放大到基准的2.05倍；边界探针复现了圆形的下部绳结、兔形的上部耳朵以及四种甜点的绘图越界。

`SnowBalloon.CardLayout`现在集中计算上述坐标。`drawCard()`先按Web的SVG视口裁切，再在Canvas内围绕原始旋转点旋转，沿用三份独立`.88`透明度SVG叠加。Canvas四边增加16pt透明绘图区，实际为106×106pt，外层布局仍为74×74pt，不再用旋转一个已经裁过的74pt绘图表面的方式呈现气球。

卡片上方偏移保持-24pt，横向默认突出24pt。`HostCardBalloon`提供`overhang`参数，目录容器可对窄窗左侧采用12pt，与Web窄窗规则一致。目录自身的滚动裁切、内容留白和卡片层级属于容器布局，由宿主统一处理。

## 几何验证

`data/native-visual-refinement-2026-10-28/balloon-verify.py`编译当前Swift路径和布局实现，再运行`balloon-probe.swift`，并写入`balloon-bounds.json`。公开三种素材与可选本地四种甜点均已覆盖，角度从-20°至20°、步长0.5°，共567种组合。探针同时检查包含描边的绘图边界和完整SVG视口旋转后的边界是否留在106pt Canvas内，全部通过。绘图边界距Canvas边缘的最小余量为17.252pt。

运行命令：

```bash
python3 data/native-visual-refinement-2026-10-28/balloon-verify.py
```

可用`--module-cache`指定已有Swift模块缓存，避免重复生成。脚本会在本地甜点JSON存在时加载它，但不会把私有素材路径数据复制到验证记录；报告只保留素材ID、数值边界和来源SHA256。无本地素材时只验证公开三种。

此处是绘图和描边边界验证，不代替实际App窗口验收，也不证明外层滚动容器不会裁切overlay。
