<!--
/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
-->
# CursorFlock 案例库

[返回项目](../README.md) · [下载离线体验包][web] · [下载设计源文件包][studio] · [给 AI 的提示词](../docs/AI接入.md)

**第一次用，先试户型图。** 下载[离线体验包][web]，完整解压，用浏览器打开 `web/index.html`，把 `examples/apartment.dxf` 拖进窗口。Windows 和 Mac 都可以，无需安装 CAD 或连接 AI。下方点击图片可下载对应的 MP4。

## 01–02　同一个播放器，画建筑和产品

| 住宅平面图 · 30 秒 | 复古相机正视图 · 30 秒 |
| --- | --- |
| [![墙体、门窗和家具逐层出现](previews/apartment.jpg)][apartment] | [![光标沿机身与镜头轮廓绘制](previews/camera.jpg)][camera] |
| [演示视频][apartment] · [16 层 DXF](apartment.dxf) · [4K 成图][drawing] | [演示视频][camera] · [10 层 DXF](camera.dxf) |
| 两室一厅，1,053 个实体。看房间名和横竖尺寸如何跟着光标出现。 | 500 个实体。看圆弧、刻度和镜头同心圆如何分工绘制。 |

这两段视频由 CursorFlock 回放 DXF 生成。播放器按模型空间中的图层和线段编排顺序，无需控制 AutoCAD。户型图以毫米为单位，尺寸数字是独立文字，移动墙体后需另行修改。仅供演示。

**版本提示**　v0.7.0 桌面版与新版离线体验包均支持导入 DXF。Mac 可双击 `体验户型图回放.command` 或 `体验CAD回放.command`。[支持的实体与限制](../docs/AI接入.md#cad-图层回放)

## 03–04　Adobe 源文件

| Photoshop · 详情页 · 10 秒 | Illustrator · 矢量海报 · 12.5 秒 |
| --- | --- |
| [![SUN CLUB 详情页的图层协作](previews/photoshop.jpg)][ps] | [![SUN CLUB 海报中的文字与矢量对象](previews/illustrator.jpg)][ai] |
| [演示视频][ps] · [源文件包中的 SunClub.psd][studio] | [演示视频][ai] · [源文件包中的 Study.ai][studio] |
| 37 层 PSD。桌面版导入后在 Photoshop 副本上自上而下展示。也可将 PSD 拖入离线播放器预览。 | 桌面版导入后在 Illustrator 副本上按可见对象分批展示。按提示框选工作区，排除工具栏和面板。 |

在 Adobe 应用内复现需要安装对应软件和 [CursorFlock 桌面版](https://github.com/Tomccc520/CursorFlock/releases/latest)。演示副本保留原件，光标分工由播放器编排。

## 05–06　剪辑和三维装配

| 剪映 / CapCut · 气泡水广告 · 30 秒 | Blender · 复古相机 · 30 秒 |
| --- | --- |
| [![ZEST 短片的字幕、视频和音频轨道](previews/capcut.jpg)][cut] | [![相机机身、旋钮和镜头的装配回放](previews/blender.jpg)][blend] |
| [演示视频][cut] · [ZEST 时间清单](zest.flockcut.json) · [素材包][studio] | [演示视频][blend] · [源文件包中的 Studio.blend][studio] · [生成脚本](../Tools/blender_camera.py) |
| 将清单拖入播放器，查看 4 条轨道、16 个片段。原片 15 秒，演示扩展到 30 秒。清单只含轨道类别和时间，无法作为剪映工程直接导入。 | 53 个对象。安装 Blender 和 Python 3 后，在仓库根目录运行下方命令。也可双击 Mac 的 `体验Blender回放.command` 或 Windows 的 `Blender-Replay.cmd` 生成示例。 |

```sh
python3 Tools/preview_blender.py "/路径/Studio.blend"
```

Windows 可把 `python3` 换成 `python`。剪映视频在 CapCut 实录上合成光标和轨道动画，Blender 视频采用窗口实录与逐帧渲染的视口合成。另有一份[通用轨道练习](editor.flockcut.json)。

## 07–08　只有一张图也能试

| 群鼠重建 · 24 秒 | 五屏详情页 · 22 秒 |
| --- | --- |
| [![从空白搭建鲜橙海报](previews/swarm.jpg)][swarm] | [![鼠标群随长图向下滚动](previews/scroll.jpg)][scroll] |
| [演示视频][swarm] · [单图练习](orange.jpg) | [演示视频][scroll] · [下载含长图的体验包][web] |
| 拖入一张图片，选「群鼠重建」，调节指针数量、轨迹和选框。视频取自 v0.3.0。 | 点「长图示例」或拖入体验包的 `examples/long.jpg`，观察视窗跟随素材滚动。 |

单图演示根据像素分区模拟搭建，无法从成图恢复原始图层。要看实际 PSD 的图层，请用案例 03。

## 09–10　实时事件和长任务

| 模拟实时回调 | 20 分钟压缩到 30 秒 |
| --- | --- |
| ![进度与区域跟随](../docs/MCP工作中.png) | ![长任务回放时间轴](../docs/长任务回放.png) |
| [工作流示例](workflow.py) · [事件写入器](flock.py) | [模拟记录生成器](long_task.py) · [含现成记录的体验包][web] |
| 在已构建桌面版的项目根目录运行 `python3 examples/workflow.py`，观察四个区域的模拟进度。 | 拖入体验包的 `examples/long-task.jsonl`，选择 15、30 或 60 秒精华。也可运行 `python3 examples/long_task.py` 在当前目录生成记录。 |

两个脚本均使用模拟数据，不调用模型。接入真实任务时由制作端上报事件，详见 [AI 接入](../docs/AI接入.md)。

## 11–12　幻灯片与界面设计

| PowerPoint · 鲜橙品牌提案 · 30 秒 | Figma 格式模拟 · 运动仪表板 · 30 秒 |
| --- | --- |
| [![两页 PPTX 逐个显示标题和图形](previews/pptx.jpg)][pptx] | [![按画框内的组件位置生成运动仪表板](previews/figma.jpg)][figma] |
| [演示视频][pptx] · [可编辑 PPTX](sunclub.pptx) | [演示视频][figma] · [模拟清单](pace.flockfig.json) · [开发插件](../Tools/figma) |
| 2 页、36 个对象。选择页码可直接跳到该页。文本、形状和图片按对象位置近似绘制，不还原原生动画。 | 28 个模拟节点通过插件导出函数生成。导入你自己的设计时，运行插件并保存选中画框的清单。插件尚待官方客户端实测。 |

两段均为 CursorFlock 播放器回放。下载[离线体验包][web]，将样例拖入窗口即可重播。底栏可选 15、30 或 60 秒。详见 [AI 接入](../docs/AI接入.md)。

[pptx]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-pptx-30s.mp4
[figma]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-figma-sample-30s.mp4
[web]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-web.zip
[studio]: https://github.com/Tomccc520/CursorFlock/releases/download/examples-v1/CursorFlock-Examples-Studio.zip
[apartment]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-apartment-30s.mp4
[drawing]: https://github.com/Tomccc520/CursorFlock/releases/download/examples-v1/CursorFlock-Apartment-4K.png
[camera]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-cad-30s.mp4
[scroll]: https://github.com/Tomccc520/CursorFlock/releases/download/examples-v1/CursorFlock-Scroll-22s.mp4
[ps]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-photoshop.mp4
[ai]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-illustrator.mp4
[cut]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-capcut-30s.mp4
[blend]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.0/CursorFlock-0.7.0-blender-30s.mp4
[swarm]: https://github.com/Tomccc520/CursorFlock/releases/download/v0.3.0/CursorFlock-0.3.0-demo.mp4

© 2026 [Tomda](https://www.tomda.top) · [UIED技术团队](https://fsuied.com)
