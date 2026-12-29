# CursorFlock — 让 AI 的工作过程看得见。

*Turn AI Work into Visual Stories.*

**v0.7.1**　[Windows x64 预览版](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-windows-x64.zip) · [macOS Apple 芯片版](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-mac-arm64.zip)

**[浏览 12 个案例与 10 段视频](examples/README.md)** · [Gitee 镜像](https://gitee.com/tomdac/CursorFlock) · [下载离线体验包](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-web.zip) · [PSD、AI、Blender 和剪辑素材](https://github.com/Tomccc520/CursorFlock/releases/download/examples-v1/CursorFlock-Examples-Studio.zip)

**AI 负责制作真实源文件，CursorFlock 负责把制作过程可视化。**

CursorFlock 是一款开源的 AI 工作过程播放器。你可以在 Windows、macOS 和浏览器里用鼠标群展示工作进度、回放关键步骤。播放器会根据绘制负载自动调整动画。

| [CAD · 住宅平面图](examples/README.md) | [Photoshop · 详情页](examples/README.md) | [Blender · 相机装配](examples/README.md) |
| --- | --- | --- |
| [![户型图](examples/previews/apartment.jpg)](examples/README.md) | [![分层海报](examples/previews/photoshop.jpg)](examples/README.md) | [![复古相机](examples/previews/blender.jpg)](examples/README.md) |

**试试 CAD 回放**　打开桌面版或解压离线体验包后打开 `web/index.html`，拖入 `examples/apartment.dxf` 或 `examples/camera.dxf`。Windows 和 Mac 均无需安装 CAD。播放器按图层绘制二维线稿，无法直接读取 DWG。

**案例演示 · 每段 30 秒**　[CAD 住宅户型图](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-apartment-30s.mp4) · [CAD 相机](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-cad-30s.mp4) · [PowerPoint](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-pptx-30s.mp4) · [Figma 模拟画框](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-figma-sample-30s.mp4)

比如做一张分层海报，AI 调用支持 PSD 的设计工具制作并保存可编辑的源文件。每当 AI 完成背景、放入商品或排好标题，就把进度、预览图和选区发给 CursorFlock。你能看到鼠标群跟着这些步骤在画布上工作，完成后还能回放。

**桌面版导入分层 PSD，默认在 Photoshop 里展示。** 鼠标群在独立演示副本上按页面位置从上到下框选，长图分段移动，最后回到全图。用户的原稿保持不变。按住 Shift 点「导入」可以改用内置播放器，浏览器版也可离线预览。

只有一张 PNG 或 JPG 成图也能体验。播放器会按画面纹理分区，模拟从空白画布逐层搭建的效果。演示中的图层来自图片分区，无法据此还原原始图层或真实制作顺序。

![CursorFlock 支持 Windows 和 macOS，可演示来自各类 AI 工具的图片](docs/AI工具与平台.png)

### v0.7.1 使用提示

[Illustrator 对象回放](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-illustrator.mp4) · [剪映 / CapCut 30 秒](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-capcut-30s.mp4) · [Blender 30 秒](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-blender-30s.mp4) · [Photoshop 10 秒](https://github.com/Tomccc520/CursorFlock/releases/download/v0.7.1/CursorFlock-0.7.1-photoshop.mp4)

- **本次优化**　图层列表在长任务中跳转更快，剪映密集轨道减少重复计算。PS 与播放器共用光标抓取落点和拖入方向。修复了导入记录补时间时偏移累加、CAD 边缘细线选框越界的问题。[性能对照与验证记录](docs/性能与验证.md)
- **文件回放**　DXF、PPTX 和 Figma 图层清单都能在播放器中打开。底栏可选整份播放 15、30 或 60 秒，切换时保留进度。多页 PPT 可直接选页，逐页记住隐藏的对象。点「AI 提示词」复制对应请求。

- **PS 协作回放**　主指针按图层分工，粉色对齐虚线跟随操作点。辅助指针沿弧线移动，等待 PS 确认时仍会活动。右侧「选区边框」控制对齐线，「移动轨迹」控制彩色拖尾。
- **更新提醒**　从 v0.5.0 开始，正常打开 Mac 或 Windows 播放器时，每 24 小时最多自动查询一次本项目的 GitHub 正式版。右下角会显示「新版 v…」，点开可前往发布页。点击「检查更新」可手动查询，也可在面板里关闭自动检查。v0.4.0 及更早版本请先从上方链接手动更新一次。
- **本地处理**　检查只请求公开版本信息，不上传图片、PSD 或任务记录，不自动下载或安装。浏览器版及命令行启动的演示不自动检查更新。断网仍可播放。

演示视频展示回放效果。剪映视频在 CapCut 实录上合成光标与轨道揭开动画，Blender 视频用窗口实录与逐帧渲染的三维视口合成。两者都未录制 AI 的实际输入。PS 视频使用 37 层示例 PSD 和 Photoshop 回传的图层数据。回放时请保持 Photoshop 在前台，切回同一演示文档可以继续播放。

## PowerPoint 和 Figma 对象回放

拖入 [PPTX 样例](examples/sunclub.pptx) 或 [Figma 格式模拟样例](examples/pace.flockfig.json)，默认播放 30 秒。打开新版桌面端或使用离线体验包中的 `web/index.html` 均可。

- PowerPoint 按实际页序和对象位置近似展示文字、基本图形和图片，不还原原生动画。
- Figma 在桌面版导入[本地开发插件](Tools/figma/manifest.json)，选中一个画框导出 `.flockfig.json`。模拟样例用于验证图层协议，插件尚待官方客户端实测。
- 两者均在 CursorFlock 播放器内回放。详见 [AI 提示词和导出步骤](docs/AI接入.md)。

## Blender 对象装配回放

> 帮我用 Blender 制作可编辑的 3D 产品模型，机身、镜头和按钮分别建模。完成后交付 .blend，再用 CursorFlock 在 Blender 里做 30 秒鼠标群装配回放。

需要 Blender 桌面版和 Python 3。在项目目录双击 Mac 的 `体验Blender回放.command` 或 Windows 的 `Blender-Replay.cmd`。首次运行在 `dist` 生成一台可编辑的示例相机。自有工程可用 `python3 Tools/preview_blender.py "/项目/产品.blend"`，Windows 用 `python`。安装位置非默认时将 `CURSORFLOCK_BLENDER` 设为 Blender 可执行文件绝对路径。已在 Mac Blender 5.3 验证，Windows 启动入口待实机验证。

AI 调用 [flock_blender](docs/AI接入.md) 后，在独立 Blender 窗口按对象先后显示，视角转动时指针重新投影。默认 30 秒，视口左上角 CursorFlock 按钮可停止或重播。只打开可信本地工程，禁用自动脚本，不写回源文件。独立窗口关闭时不需要保存。

只追加第一个场景，支持最多 512 个可见几何对象。默认大件优先，可用数值属性 `flock_order` 指定顺序。单个网格不会自动拆件。回放展示静态模型的装配效果，不代表制作历史，实体视图和最终渲染可能不同。不会自动录屏。

## 剪映 / CapCut 轨道回放

> 帮我用剪映或 CapCut 完成剪辑，交付可编辑草稿。制作时不用展示，完成后用 CursorFlock 按实际视频、字幕和音频轨道做 15 秒鼠标群回放。

在桌面版点 **剪映回放 → 导入草稿**，选择明文 `draft_info.json`、`draft_content.json` 或 [时间清单](examples/editor.flockcut.json)。Mac 可双击 `体验剪映回放.command`，Windows 可双击 `Cut-Replay.cmd`。浏览器支持轨道示意预览。

1. 按照作品时间显示视频、音频、文字、特效等轨道，可选择 15、30 或 60 秒。预览仅显示片段时间块，不播放素材。
2. 在剪映或 CapCut 打开同一工程，让完整时间轴可见。按界面从上到下校准顺序、行高和可见轨道。保持水平滚动位置、缩放及面板布局不变。
3. 点 **在剪映 / CapCut 回放**，切回剪辑软件，点 **框选时间轴**。从 0 秒框到作品最后片段末尾，覆盖选中的轨道，排除左侧名称和顶部标尺。默认用临时遮罩逐段揭开实际片段，关掉「逐段揭开时间轴」只显示光标。点 × 返回。

展示按已完成的工程编排，不改动素材、不控制播放头、不录屏。录制操作历史或在制作时展示，需要制作工具另行提供事件。空轨会跳过，时间范围以文件中全部非空轨道的最后片段为准。复杂嵌套工程请导入目标时间线。不可直接读取的草稿需由制作工具提供时间清单。

## 在 Illustrator 里自动分层回放

> 连接 Adobe Illustrator，根据参考图制作可编辑的矢量海报，保留文字、路径和编组。制作时不用实时跟随。完成后检查并交付 .ai 原件，再用 CursorFlock 在 Illustrator 副本里从上到下自动分层回放。

在 Mac 或 Windows 桌面版中导入本机 `.ai`，也可以先在 Illustrator 打开文档、切到目标画板，再点 **AI 回放**。等空白副本出现，点 **框选 AI 工作区**，框住包含灰色区域的完整绘图区，排除标尺、工具栏和面板。保持视图水平、窗口与缩放不变。光标可穿透，切出应用会暂停后续批次，点 × 停止。原件不会被保存或覆盖，未保存的演示副本可手动关闭。

默认只回放当前画板内或与其相交的可见对象。底图优先，其余从上往下，每批最多 3 个。文字、路径和完整编组分别放入副本的独立图层，再按批显示。原始图层数与演示层数可能不同，复杂图层外观和嵌套层级可能有差异。一次最多 512 个对象，超过时建议先编组。回放是按作品编排的展示。仅在需要制作时看选区变化时，另选 **AI 跟随**。

## 在外部软件里开启协作展示

桌面版默认选中 **协作展示**，点击对应的跟随按钮即可。透明悬浮层和播放器共用角色标签、文字光标、变换框与对齐线。默认总数上限为 48。素材充足时可同时看到 5–8 个带 AI 编号和工作内容的主指针。辅助指针在整个绘图区分散运动，通常为 20–40 个。空间有限、可见对象不足或自动性能调节降档时会减少数量，不重复占用同一选区。

置入显示交叉线，拖动保留框的尺寸，缩放围绕中心展开，打字按字位前进，对齐显示参考线。回放结束时指针分批移出，全图保留在 Photoshop 里。实时跟随结束时只撤去指针，不改变用户的视图。

角色根据名称推断，轨迹和辅助箭头是演示动画，不代表多个 AI 正在操作。只看目标时选 **精准跟随**，最多四个主指针。

| 工作环境 | 如何定位 |
| --- | --- |
| Photoshop | 点 **PS 跟随** 后切回 PS。根据当前图层与视图自动定位，保留最近 1.8 秒内的目标。 |
| Illustrator | 点 **AI 跟随** 后切回 Illustrator，点 **框选 AI 工作区**，框住包含灰色区域的完整绘图区，排除工具栏、标尺和面板。读取当前选择，支持多选。没有选择时清空指针。 |
| 剪映 / CapCut | 点 **剪映回放**，按可读草稿或时间清单校准轨道和片段位置。 |
| Blender | 通过 MCP 或项目脚本在独立视口自动装配回放。 |
| CAD 等 | 点 **悬浮展示** 并框选画布。由制作工具发送可见区域内的元素坐标，或使用演示动画。普通悬浮无法自动读取这些软件的对象。 |

跟随期间点击、拖动和滚轮仍交给原软件。PS 和 Illustrator 按实际视图更新坐标，不会主动缩放或平移。Illustrator 视图旋转需归零，移动窗口或调整面板后请在菜单栏或系统托盘重新框选。切到其他软件时悬浮层隐藏，点 × 可停止。AI 在后台直接写文件时，需要由 AI 上报进度，或在完成后回放。

## 在 Photoshop 里看鼠标群

### 推荐先制作，完成后再回放

将参考图和下面这句话发给能操作本机 Photoshop、调用 CursorFlock 的 AI。

> 连接 PS，根据参考图制作可编辑的分层详情页，保留可修改的文字。制作时不用展示。完成后检查分层，先交付 PSD，再用 CursorFlock 在 Photoshop 里从上到下回放，开启鼠标群展示。

回放展示已保存的图层，制作期间无需持续录屏。发布页提供效果预览，本版不自动导出 MP4。

### AI 正在 Photoshop 里制作时

把参考图和这句话发给已连接 CursorFlock、能操作本机 Photoshop 的 AI。

> 连接 Photoshop，参考这张图制作可编辑的分层详情页，标题和正文保留文字图层。制作时开启 CursorFlock 协作展示，悬浮跟随当前图层，主鼠标分别对准元素，辅助鼠标分散在工作区，结束后关闭展示并交付 PSD。

AI 使用自己的设计工具制作和交付文件。CursorFlock 的 **PS 跟随** 只读取当前图层的名称、位置、可见性、视图变换与变化标识，不新建、复制、保存或修改文档，不移动系统鼠标。也可手动点「PS 跟随」，在 90 秒内切到目标 PS 文档，点 × 停止。

精准跟随时，每个元素只分配一个鼠标。短时间内切换不同图层会保留最近的操作，最多同时出现四个指针。相同选区和过近的落点会合并，数量设置只作上限。空闲约 1.8 秒后画面清空，下一次变化再显示。自动跟随缩放和平移，不替你滚动文档。

仅跟随首次绑定的前台 PS 文档，切到其他软件时暂停。按间隔读取可能漏掉快速操作，长时间的单次脚本可能只显示最后一步。指针轨迹为可视化示意。AI 在后台直接写 PSD 文件时，请改用进度上报或完成后回放。

### 已有 PSD 时回放图层

1. 桌面版点 **导入** 选择 PSD，或先在 PS 打开原稿，再点 CursorFlock 的 **PS 回放**。首次使用 Mac 可能需要允许自动化。
2. PS 创建未保存的演示副本，保留组和图层顺序。CursorFlock 核对本机 PSD 的可见层数和边界。匹配成功后，画布上的临时预览与播放器共用镜头、指针和图层动画，PS 右侧的真实图层面板同步更新。超过 72 层时分批显示，隐藏层不参与回放。
3. 先在底栏选择 0.5×、1×、1.5× 或 2×，再点 **PS 回放**。长图会自动向下移动，结束后撤去预览，展示 PS 原生副本的全貌。点 × 可停止。切到其他软件时展示暂停，不占用系统鼠标。

适合连续回放的原件为已保存的本机 RGB 8 位 PSD，最大 32 MB，可见层及蒙版的解码预算为 2400 万像素。未保存、复杂混合或无法完整匹配时，回退到 PS 原生分批显示。此时长图按实际视口分段移动，效果与播放器会有差异。

协作回放要求有本机 Photoshop 和 RGB 原稿，支持 2–512 个可见子层。回放顺序用于展示，无法反推原始制作时间。请勿在回放中编辑副本。只读 **PS 跟随** 始终按实际制作顺序显示，不自动移动视图。若选择 **精准跟随** 再点 **PS 回放**，沿用逐个复制顶层对象的方式。

> 帮我制作可编辑的分层详情页，用 CursorFlock 在 Photoshop 里展示，完成后给我 PSD。

## 把图片和这句话一起发给 AI

在已连接 CursorFlock 的 AI 对话里附上图片，复制下面这句，发送即可。

```text
用 CursorFlock 从空白开始演示这张图。让 40 个鼠标边框选边生成图层，长图自动向下滚动。直接播放，给我回放文件。
```

没有现成图片？直接发这句，换成你想做的主题就行。

```text
帮我做一张可编辑的分层 PSD 海报，背景、商品和标题分层，文字可修改。制作时不用展示。完成后检查分层，给我 PSD 和成图，再用 CursorFlock 在 Photoshop 里从上到下回放真实图层。
```

播放器右上角的 **AI 提示词** 也能一键复制。AI 正在操作 Photoshop 时选「PS 跟随」，展示已有文件选「PS 回放」。

<details>
<summary>第一次使用，怎么让 AI 调用 CursorFlock？</summary>

- **本地编程助手**　让能运行本地命令的 AI 打开解压后的 CursorFlock 文件夹，按 [Skill](skills/cursorflock/SKILL.md) 操作，无须全局安装。
- **Codex**　需要跨项目使用时，Windows 双击 `Install-Codex.cmd`，Mac 双击 `安装到Codex.command`。完成后新开会话。只需设置一次。
- **其他 AI**　如果聊天窗口不能调用本机工具，请先让 AI 出图，再把成图拖进播放器。任意 AI 的 PNG、JPG 或 WebP 图片都可以演示。

</details>

[更多提示词与接入说明](docs/AI接入.md) · [历史版本 v0.3.0（Mac）](https://github.com/Tomccc520/CursorFlock/releases/tag/v0.3.0)

## Windows 与 Mac 快速上手

**直接体验**　下载 [v0.7.1 桌面工具包](https://github.com/Tomccc520/CursorFlock/releases/tag/v0.7.1)，完整解压后按下表打开。只想在浏览器中体验，可以打开 `web/index.html`。下载[源码](https://github.com/Tomccc520/CursorFlock/archive/refs/heads/main.zip)后使用跨应用悬浮需要先[构建桌面版](#本地构建与验证)。

PSD 预览支持 32 MB 内的 RGB 8 位文件，至少两个可见像素层。支持普通透明度、像素蒙版和分组展开。文字和智能对象使用文件中保存的像素。组蒙版、矢量蒙版、剪贴和调整层等可能跳过，混合模式、图层样式及组透明度可能与 Photoshop 不同。过大的图层会提示分组导出。AI 文件请使用 Illustrator 桌面回放，剪映请使用轨道回放。Blender 工程请使用独立回放脚本。CAD 支持 8 MB 内的 UTF-8 文本 DXF。PPTX 和 Figma 插件清单的上限为 32 MB。

桌面版右上角 **×** 关闭播放器。悬浮画布旁的 **×** 关闭悬浮并返回播放器，设置条也可直接关闭软件。浏览器里 **×** 停止播放，关闭标签页使用 ⌘W 或 Ctrl+W。

| 要做什么 | Windows 10/11 x64 预览版 | macOS 13+ Apple 芯片版 |
| --- | --- | --- |
| 打开播放器 | `Start.cmd` 或 `dist/Windows/CursorFlock.exe` | `体验群鼠重建.command` 或 `dist/CursorFlock.app` |
| CAD 示例 | 拖入 `examples/apartment.dxf` | `体验户型图回放.command` |
| PPTX / Figma 示例 | 拖入 `examples/sunclub.pptx` 或 `examples/pace.flockfig.json` | 同左 |
| 剪映轨道示例 | `Cut-Replay.cmd` | `体验剪映回放.command` |
| Blender 装配示例 | `Blender-Replay.cmd` | `体验Blender回放.command` |
| 从空白生成五屏长图 | `Long-Image.cmd` | `体验长图跟随.command` |
| 在其他软件上展示 | `Overlay.cmd` | `体验悬浮展示.command` |
| 返回播放器 | 双击系统托盘的光标图标 | 点菜单栏光标图标或程序坞图标 |
| 可选的 Codex 接入 | `Install-Codex.cmd` / `Uninstall-Codex.cmd` | `安装到Codex.command` / `从Codex卸载.command` |
| 脚本试跑 | `py -3 examples/workflow.py` | `python3 examples/workflow.py` |
| 平台能力 | WPF + WebView2，已交叉编译，待 Windows 实机验证 | AppKit + WebKit，另有 Apple Vision 本机识别 |

Windows 桌面版需要 .NET Framework 4.8 和 [Microsoft Edge WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。程序未签名。Mac 构建使用本地签名，未公证。无需安装 Codex 就能播放。浏览器不提供跨应用悬浮和本机识别。

图标来自 [Lobe Icons](https://github.com/lobehub/lobe-icons)（[MIT 许可](web/brands/LICENSE.txt)），仅作使用场景举例。商标归各自权利人所有，不代表官方合作或全部客户端已完成直连测试。

<details>
<summary>更多功能与播放设置</summary>

## 在 Photoshop、Illustrator 或其他软件上展示

打开悬浮入口，或在桌面播放器里点「悬浮展示」。切到目标软件后选择显示内容，拖出画布范围，松手开始。框选时按 Esc 或右键取消。

- **仅鼠标群**保留目标软件自己的画面。真实定位使用可见画布坐标，演示路径仅用于展示。
- **鼠标和素材**将图片逐步叠加到画布上。长图可边滚动边框选，上一屏收尾时下一屏已经开始绘制。
- **返回与重新定位**用 Windows 系统托盘或 Mac 菜单栏。切换应用后悬浮画面自动隐藏，切回来恢复。移窗、换文档或缩放后请重新对准。

普通悬浮期间只比较前台应用身份，不截屏。点击、拖动和滚轮由下面的软件处理。实际编辑由原软件或插件完成，演示不会创建 PSD、修改文档或自动滚动外部窗口。

## 自动性能调节

![长图分层演示与右侧的自动性能调节开关](docs/自动性能调节.png)

右侧「鼠标群」中的 **自动性能调节** 默认开启。播放器只测量自己收到的刷新间隔和绘制耗时，不查询其他应用的 CPU、显存或文档。持续约两秒绘制吃紧时降一档，连续约四秒有余量时升一档。界面显示的是目标档位，实际帧率受设备和系统影响。

| 档位 | 绘制目标 | 辅助指针和轨迹 |
| --- | --- | --- |
| 流畅 | 跟随屏幕刷新 | 使用你设定的数量和轨迹 |
| 均衡 | 约 30 帧/秒 | 通常显示至多 32 个指针，暂时隐藏轨迹 |
| 轻量 | 约 20 帧/秒 | 通常显示至多 16 个指针，暂时隐藏轨迹 |

降档保留原本可见的真实定位和正在框选的工作指针，因此实际数量可能更高。播放时间、图层顺序、原始任务记录和用户设置保持不变。录屏需要固定数量时，可在进入悬浮前关闭自动调节。开关保存在本机，浏览器不允许写入偏好时仅对本次会话生效。

制作大型工程时也能直接对 AI 说「制作时用 CursorFlock 静默记录关键步骤，完成后再打开 30 秒精华」。接入端用 `flock_start(open_player=false)` 记录，结束后用 `flock_open` 打开回放，按需要选择 30 秒精华。

## 群鼠重建与分层演示

![64 个指针搭建内置海报](docs/群鼠重建.png)

从空白画布开始，指针分组拉出选区、显示实时尺寸、对齐素材，最后撤出画面。默认 24 个，可微调到 1–64 个，也可直接选 8、16、24、40 或 64。动画跟随系统刷新节拍，静态素材和指针图形使用缓存。

在右侧「鼠标群」下拖动「指针大小」，可从 50% 调到 150%，每格 5%。默认 75%，100% 对应旧版大小。右侧回转箭头可恢复默认值。大小在本机记忆，普通演示、长图、实时任务、回放和悬浮展示共用。进入悬浮前可先在播放器调好。

- **内置海报**按程序绘制的图层搭建。导入自己的图片时，播放器在本机分析画面纹理，按区域逐块还原。普通图片重建为 12 秒，分层演示为 20 秒。长图按高度分屏，自动安排 12–60 秒。内置长图由 37 个独立素材组成，外部成图按纹理区域模拟分层。

![通过 MCP 调用 40 个指针展示已有成图](docs/成图演示.png)

## 长任务与精华回放

![20 分钟任务的 30 秒精华](docs/长任务回放.png)

Windows 工具包双击 `Replay.cmd`，Mac 双击「体验长任务回放.command」，即可播放一份 20 分钟、122 个事件的模拟任务。播放器默认剪成 30 秒，保留 26 个节点。切换原始计时可以看每个事件。双击此入口不会安装 MCP 或 Skill。

服务也支持其他 MCP 客户端或单独使用命令行。工作流开始时创建记录，重要节点就绪时追加状态，最后标记成功或失败。长期等待期间不需要 AI 为动画反复调用工具。未提供坐标时，鼠标只作状态提示。实时任务 10 秒没有上报时会暂停动画，继续显示上次更新距今的时间。

![MCP 启动后的任务状态](docs/MCP工作中.png)

## 三种入口

| 你手里有什么 | 怎么用 | 展示的依据 |
| --- | --- | --- |
| 一张图片 | 点击「导入图片」、粘贴或拖入 JPG、PNG、WebP | 12 秒群鼠重建或 20 秒分层演示 |
| 可以接入的生成脚本 | 让脚本调用 examples/flock.py，或在「实时任务」打开正在写入的 JSONL | 只按工作流写入的事件更新进度，支持新预览图和选区坐标 |
| 已有任务记录 | 拖入 .jsonl、.ndjson 或 .flock | 按事件时间回放，文件中没有时间戳时按顺序间隔 1.3 秒播放 |

模拟动画不会生成 PSD，也无法从成品图还原模型内部过程。若要演示实际拆图，请从你的生成服务或插件获取分层步骤和坐标。没有回调时只能显示等待、最终结果或明确标注的演示。

## 播放器操作

- Mac 本地版直接打开 `dist/CursorFlock.app`。预编译版本适用 Apple 芯片，目标为 macOS 13 或更高。使用本机临时签名，未做开发者公证。
- 双击「识别并展示.command」会在新窗口打开示例海报并立即开始本机识别。在终端运行 `./识别并展示.command "你的图片.jpg"` 可使用自己的图片。该入口不依赖 Python，源码包首次运行会调用 Xcode 编译。
- 点击「实时任务 → 本机 AI 识别」即可用当前图片试跑系统 Vision。检测视觉焦点和文字位置，最多显示 64 个选区，不返回文字内容。结束后选择「保存记录」或「回放」。点击底栏加号开启新任务，会清空当前会话，重要记录请先保存。
- 在包含应用的项目里双击「试跑实时任务.command」可演示脚本如何唤起工具。脚本使用 Python 3 标准库，并在项目目录新建 `task-*.jsonl`。这是模拟上报示例。
- 跨平台可以在现代浏览器中直接打开 `web/index.html`，无需安装前端依赖。建议在 Chrome 本机安全上下文中使用持续跟随，如运行下方预览命令。无法访问持续文件句柄的浏览器仅支持文件回放。浏览器不提供系统 Vision。
- 按空格播放或暂停，左右键跳一秒，F 进入专注画布，Esc 返回。Mac 下使用 ⌃⌘F 可切换系统全屏。右侧可以调整指针数量上限、标签、选区和轨迹。

## 实时显示与回放

提交生成任务时让生成端发出 start。鼠标群跟随进度和选区更新，done 或 error 结束本次展示。查看回放时，播放器保留打开回放那一刻的快照。新事件到来时会出现更新标记。点击「回到实时」可以回到最新一帧。

在左下角选择回放长度。精华时长按 1× 速度计算。时间调整只影响播放，保存的任务记录仍包含全部原始事件。精华选取已有事件，首尾一定保留，其次优先保留 highlight 标记、阶段变化和新预览。剩余位置均匀取样。超出容量的细节可在原始计时中查看。

| 回放方式 | 适合的场景 |
| --- | --- |
| 原始计时 | 按记录的毫秒时间展示，结尾额外停留 1.25 秒 |
| 讲解节奏 | 阶段切换或结束前至少停留 1.65 秒，单次等待最多 3.5 秒 |
| 15 / 30 / 60 秒精华 | 在限定时长中查看关键节点。记录超过 1 分钟默认选择 30 秒精华 |

不满 3 秒或有超过 10 秒等待的短任务默认启用讲解节奏。实时模式中的时间是任务计时，不是预计剩余耗时。进度仅使用工作流上报的值。

</details>

<details>
<summary>开发者文档 · 构建、脚本与事件格式</summary>

## 本地构建与验证

[性能对照、已知反例与属性测试复现方法](docs/性能与验证.md)

Windows 桌面版可用 .NET 8 SDK 在项目根目录构建。首次还原需要访问 NuGet。输出目录内的 WebView2 依赖和 web 目录需随 exe 一起保留。

```powershell
dotnet build Windows/CursorFlock.csproj -c Release -o dist/Windows
py -3 examples/workflow.py
```

在已安装 Xcode 的 Mac 上运行以下命令。构建目标与本机处理器一致，生成的应用独立运行。

```sh
./build.sh
node --test Tests/*.test.js
python3 examples/workflow.py
```

在浏览器预览时可运行以下命令并打开 http://127.0.0.1:47863 。

```sh
python3 -m http.server 47863 --bind 127.0.0.1 --directory web
```

## 让生成命令自动打开播放器

在项目根目录运行 Python 代码时可以直接导入写入器。在其他项目中可复制 `examples/flock.py`，并用环境变量 `CURSORFLOCK_APP` 指定本机 .app 或 CursorFlock.exe 的绝对路径。每个 Task 都会在当前目录创建一个独立记录。首次写入 start 后启动对应平台的桌面播放器。传入 launch=False 可关闭自动打开。

下面是接入模板。将 run_pipeline 替换成你实际使用的生成函数。示例按真实回调上报，不填充虚构的中间进度。

```python
from examples.flock import Task

def visualize(image_path, run_pipeline):
    """显示实际分层流程，完成或失败由生成端报告。"""
    task = Task("海报拆分", ["分析", "提取主体", "导出"], image=image_path)

    def on_region(x, y, w, h):
        """接收生成端的归一化边界框，坐标从左上起算。"""
        task.progress(1, "已定位主体", agents=[
            {"id": "subject", "label": "主体", "x": x, "y": y,
             "box": [x, y, w, h]}
        ])

    try:
        result = run_pipeline(image_path, on_region=on_region)
    except Exception:
        task.error("分层失败")
        raise
    task.done("工作流已完成")
    return result
```

如果后台只有提交和完成两个回调，只需 Task(...) 与 task.done() 或 task.error()。合成新的预览图后可传入 `task.progress(1, "已生成预览", image="preview.png")`。播放记录中的图片是实际提供的预览。没有坐标时用环绕指针表示等待，位置没有语义。没有图片时在空画布或本次选中的图片上展示。

## 事件协议 v1

将 highlight 设为 true，能让本次事件在精华回放中优先入选。每个文件只放一个任务，采用 UTF-8 JSON Lines。每条记录独占一行，写入换行符并刷新缓冲。实时跟随用追加写入，避免替换、截断或跨任务复用同一文件。桌面版在任务文件打开时每 200 毫秒读取新增内容，支持中文字符跨写入分段。

```jsonl
{"type":"start","taskId":"a","title":"海报拆分","steps":["分析","主体","导出"],"t":0}
{"type":"progress","step":1,"progress":45,"message":"找到两个区域","agents":[{"id":"a","label":"主体","x":0.28,"y":0.22,"box":[0.28,0.22,0.5,0.6]},{"id":"b","label":"标题","x":0.58,"y":0.1}],"t":1200}
{"type":"progress","step":2,"progress":90,"message":"写入文件","t":3200}
{"type":"done","message":"工作流已完成","t":5100}
```

- type 必填，依次为 start、任意条 progress、done 或 error。失败时用 message 填写可公开的原因。未收到 done 时不会判定成功。即便进度先到 100%，也会等待最终事件。
- taskId 可省略，提供时整个文件应保持一致。steps 为 1–24 个步骤名称。step 从 0 开始单调递增或保持不变。progress 为 0–100 数字，允许缺省。t 为相对开始时刻的整数毫秒，推荐从 0 开始，最长 24 小时。
- agents 最多提供 64 个真实定位。每个指针的 id 保持唯一和稳定，label 为可见标签。x、y 和可选的 box=[左,上,宽,高] 均基于原图归一化到 0–1，不能越界。同图省略 agents 沿用上次结果，传空数组或更新图片时清空旧选区。
- `cursor_count` 为画面上指针总数，可选 1–64 的整数。默认 24，真实定位更多时自动扩容。额外指针仅协助展示，面板单独标明实际定位数。
- `effect` 可用 `track` 跟随真实坐标、`rebuild` 群鼠重建或 `layers` 分层演示。效果设置均沿用到下次修改。出现真实定位或错误时优先呈现实际状态。
- `layer_name` 是 progress 事件中已完成的真实图层名，需同时提供本次完整画布预览 image。自动按 `track` 展示，在讲解模式逐层停留。PSD 文件本身只在本机打开，不写入 JSONL。
- image 仅接受 PNG、JPEG、WebP 的 Base64 data URL。建议长边不超过 1600，单张预览编码前不超过 8 MB。整个记录上限 32 MB 或 10000 条。不要在每个位置事件中重复发送同一张图。
- 已保存的记录可能含完整预览图和标签。共享之前请检查隐私，不要传入令牌、密钥或私有日志。

## 项目结构

- `web/` 提供离线播放器、示例绘制、事件状态机和鼠标动画。
- `Windows/` 提供 Windows WPF 和 WebView2 桌面播放器、文件跟随及透明展示。
- `Sources/` 提供 macOS 文件桥与 Apple Vision 区域检测。
- `examples/` 包含[案例库](examples/README.md)、DXF 图纸、轨道清单、Python 接入器和模拟工作流。
- `skills/cursorflock/` 提供可单独使用的 Skill、Python 命令行和标准输入输出 MCP 服务。
- `Tests/` 包含进度、时间回放、非法事件和状态边界测试。

</details>

本项目独立实现。多指针展示参考 [CursorSwarm](https://github.com/NExind/CursorSwarm)，空白画布协作搭建的灵感来自 [Swarm Rebuild](https://github.com/DhvanilPatel/swarm-cursors) 和 [Joel Califa 的 Swarm](https://califa.github.io/swarm-site/)。CursorFlock 面向本地图片和 AI 事件回放，不读取网页 DOM。本项目代码采用 [MIT 许可](LICENSE)。

© 2026 [Tomda](https://www.tomda.top) · [UIED技术团队](https://fsuied.com)
