# 复制提示词，发给 AI

**AI 负责制作真实源文件，CursorFlock 负责把制作过程可视化。**

已连接 CursorFlock 的 AI 可以直接播放演示。打开播放器右上角的「AI 提示词」，选好场景，点「复制提示词」。也可以直接复制下面任意一段。

> 连接 Adobe Illustrator，根据参考图制作可编辑的矢量海报，保留文字、路径和编组。制作时不用实时跟随。完成后检查并交付 .ai 原件，再用 CursorFlock 在 Illustrator 副本里从上到下自动分层回放。

## PPTX 和 Figma 对象回放

> 帮我制作一份可编辑的 PowerPoint，标题、图形、图片分别保留。完成后交付 PPTX，再用 CursorFlock 做 30 秒逐页对象回放。

> 在 Figma 制作可编辑的界面并交付设计稿。用 CursorFlock 插件导出选中画框的图层清单，再做 30 秒回放。无法调用插件时请告诉我如何导出。

AI 先制作并交付原件。用户要求回放时，传本机绝对路径给 `flock_design`，例如 `{"design_path":"/项目/演示.pptx","cursor_count":34}`。Figma 使用插件导出的 `.flockfig.json` 路径。只检查结构时加 `open_player:false`。需要 v0.7.0 或更高版本桌面端。实际显示由播放器解析，启动请求成功不代表已经播完。

- **PPTX**　打开未加密的 .pptx，按文件页序跳过隐藏页。支持直接定位及部分版式占位符、组合坐标、基础实色图形、文本和内嵌 PNG / JPEG。原生动画、旋转、复杂母版、图表、混合字体和裁切效果可能省略或近似。每份最多 60 页、512 个对象，内存超限需拆分。仅在播放器内展示，无需启动 PowerPoint。
- **Figma**　在 Figma 桌面版开发插件菜单导入仓库的 `Tools/figma/manifest.json`。如果客户端要求插件 ID，先创建本地开发插件，保留它分配的 ID 并使用本项目清单的入口和文件。选中一个正向、未翻转的 Frame，运行插件，保存清单后交给播放器。仅导出可见的直接子节点，分组和组件整体导出，最多 256 个。画框底色仅支持单一不透明纯色，遮罩应先成组。导出文件含图层名和独立图像，可能包含画框外被裁切的部分，分享前请检查。插件不联网。不能直接读取 .fig，不能声称已实时连接 Figma。没有插件访问权限时，请用户导出后再回放。
- 每份文件最大 32 MB，整份演示默认 30 秒，可在底栏切换为 15 或 60 秒。鼠标动作是依据对象编排的展示，不是编辑历史。交付可编辑文件与导出视频需分别由制作工具和录制工具完成。

## CAD 图层回放

> 帮我制作一张二维相机正视图，镜头、取景器、按钮和机身独立分层，交付可编辑 DXF，完成后用 CursorFlock 做 30 秒鼠标群回放。

完成制作并验证文件后调用 `flock_cad`，传 `{"dxf_path":"/项目/相机.dxf","cursor_count":34}`。只支持 8 MB 内 UTF-8 文本 DXF 的模型空间直线、圆、圆弧、不带凸度的轻量多段线和基础单行文字（TEXT）。最多 128 层、8000 个实体、展开后 4 万段。按首次出现顺序分层配色，不复原原始线型。字形使用本机字体近似显示，多行文字、镜像文字、块参照等会跳过。需要展示它们时请在另存副本中转换为受支持的线稿。

仓库示例有 `examples/camera.dxf` 和 `examples/apartment.dxf`。Mac 双击 `体验户型图回放.command` 可演示 16 层住宅平面图，无需安装 CAD。尺寸数字是可编辑的独立文字，不与图形联动。此图仅用于演示。

仅检查文件时传 `open_player:false`。MCP 只验证基础格式，播放器负责绘图。默认在 CursorFlock 中回放，选择「悬浮展示」可手动对齐画面。无法直接读取 DWG、探测 CAD 当前视图或真实编辑操作。请使用 v0.7.0 或更高版本。

## Blender 对象装配回放

> 帮我用 Blender 制作可编辑的 3D 产品模型，机身、镜头和按钮分别建模。完成后交付 .blend，再用 CursorFlock 在 Blender 里做 30 秒鼠标群装配回放。

先由制作工具保存并检查可信的本机工程。用户要求展示时调用一次 `flock_blender`，例如 `{"blend_path":"/项目/相机.blend","duration":30,"cursor_count":34}`。使用实际绝对路径，时长可选 15、30 或 60 秒。未安装 MCP 时可在仓库运行 `python3 Tools/preview_blender.py "/项目/相机.blend"`。Windows 使用 `python`。不用安装 Blender 插件、手动框选或另开普通悬浮。

默认追加文件中的第一个场景，读取首个视图层中可见几何，最多 512 个对象。建议按部件拆分对象，制作时可给对象写入数值自定义属性 `flock_order` 指定先后，其余按包围盒对角线从大到小。单一网格只能整体出现。展示基于当前静态几何和实体视图材质色，不还原操作历史、贴图渲染、骨骼动画或逐帧变形。只读检查 `open_player:false` 只识别扩展名和文件头。`open_requested` 仅表示请求启动，不能据此声称场景已加载、已回放或已录制视频。

## 剪映 / CapCut 默认完成后回放

> 帮我用剪映或 CapCut 完成剪辑，交付可编辑草稿。制作时不用展示，完成后用 CursorFlock 按实际视频、字幕和音频轨道做 15 秒鼠标群回放。

制作工具负责交付可编辑工程。用户要求展示时，完成并核对草稿后调用 `flock_cut`，传 `{"draft_path":"/项目/draft_info.json","cursor_count":48}`，替换成本机已授权的绝对路径。支持明文 `draft_info.json`、`draft_content.json` 或 `*.flockcut.json`，上限 16 MB、64 条非空轨道和 5000 个片段。只校验时加 `"open_player":false`。检查 `tracks`、`clips` 和 `end_us`，`open_requested` 只代表请求启动。

若草稿不可直接读取，在制作时按实际剪辑结果另存时间清单。示例 `{"tracks":[{"type":"video","segments":[{"target_timerange":{"start":0,"duration":3000000}}]}]}`。使用目标时间轴的起点和时长，单位为整数微秒。类型如 `video`、`text`、`audio`、`sticker`、`effect`、`filter`。不需要素材路径或字幕正文。拿不到真实时间时说明限制，不虚构片段。

提示用户在剪辑软件打开同一工程并适配到全片，按屏幕校准轨道高度和顺序，点「在剪映 / CapCut 回放」，框住从 0 秒到最后片段末尾的轨道，排除标尺和名称。保持布局不变。悬浮层只展示，不能据此声称修改了草稿、还原了操作历史或录制了视频。仅在明确要求实时跟随且制作端能提供实际坐标时使用通用 `flock_start` 悬浮和 `flock_update` 事件。

## Illustrator 默认完成后回放

用户要求展示矢量稿时，先使用制作工具完成并验证可编辑的 .ai 原件，交付后调用一次 `flock_rebuild`，传 `{"image_path":"/项目/矢量海报.ai","cursor_count":48}`。使用真实的本机绝对路径，文件上限 32 MB。不传 `overlay`、`photoshop` 或 `illustrator_live`。只有用户明确要求制作期间跟随，才改用 `flock_start` 和 `illustrator_live:true`。

提示用户在 Illustrator 空白副本出现后框选一次完整绘图区，包括灰色区域，排除工具栏、标尺和面板。当前画板的可见文字、路径和编组在副本中按位置分批显示，最多 512 个对象。演示层数可能与源文件不同，不能声称还原了制作历史。`open_requested` 仅表示已请求打开，`header_only` 只检查文件头，不能据此宣称已验证原件或录制视频。

## 用 Photoshop 展示分层 PSD

> 帮我制作可编辑的分层详情页，用 CursorFlock 在 Photoshop 里展示，完成后给我 PSD。

**分层 PSD 默认在 Photoshop 回放。** 制作工具完成并验证原件后，只需调用一次 `flock_rebuild`，传 `{"image_path":"/项目/详情页.psd"}`，替换为用户授权的本机实际路径。无需额外脚本、截屏或坐标。PS 会打开独立副本，按页面位置从上往下分批显示真实图层，默认 48 个指针为上限。初始层列表在副本中已存在，动画切换可见性与选中状态，不保存任何文件。返回的 `open_requested` 只表示已请求启动，不能声称已验证图层或完成录屏。

PS 协作回放会尝试读取已保存的本机 PSD，完整核对图层后，在 PS 的绘图区用播放器时间轴呈现缩放、平移和图层动画。图层面板中的显示与选中状态由 PS 实际更新。回放结束撤去临时预览，留下原生演示副本。预览只在本机内存中使用，不写入任务记录。文件限 32 MB 以内的 RGB 8 位 PSD，图层解码预算为 2400 万像素。超出预算、无法匹配或不支持的混合效果会跳过相应预览，指针仍跟随 PS 的实际图层。只读跟随不读取 PSD 文件像素。指针编号和动作是可视化演示，不能据此推断真实 AI 数量或修改步骤。

用户要看长图分工、制作效果，或只说「展示这份 PSD」时，优先使用上述回放。仅在明确要求边制作边实时跟随时用 `photoshop_live:true`，它只呈现宿主实际执行顺序，不能替用户重排步骤。不要同时打开两种模式。明确要求播放器内部演示时传 `photoshop:false`。用户指定精准跟随时传 `collaboration:false`。无法调用本机 Photoshop 时说明限制，勿用截图冒充 PS 实录。

## 另选内置播放器记录中间预览

适用于能同时调用 PSD 制作工具和 CursorFlock 的 AI。制作时记录的步骤可以回放，成图演示无法补回未记录的过程。

```text
帮我制作一张橙子汽水海报，背景、商品和标题分别放在独立图层。每完成一层，就把实际进度和预览图发给 CursorFlock 展示。最后检查图层能否单独编辑，把 PSD 源文件、成图和回放文件给我。如果无法制作或验证 PSD，请说明限制。
```

### 实际制作与原件演示

- Codex、Claude、豆包等能走哪条流程，取决于当前会话能否调用本机工具，以及制作工具能否导出分层文件和中间预览。
- 制作时先用 `flock_start` 开启 `effect="track"`。每次实际完成一层，用 `flock_update` 发送 `layer_name` 和 `image_path`，传这一刻的完整画布。可附真实 `agents` 选区。播放器直接更新预览并记录层名。多层可以共用一个 step。验证文件后再 `flock_finish`。讲解模式会为同一阶段里的各层留出时间。面板列出最近 24 次上报，完整记录保留全部事件。
- 只拿到 PSD 时，直接拖入，或用 `flock_rebuild` 传 `{"image_path":"/项目/海报.psd","cursor_count":40}`。桌面版默认打开 PS 独立副本，自上而下展示。返回的 `player` 只代表打开请求，实际图层由播放器读取。原件不写入 JSONL，不返回 task_id 或 record。再次播放请重新打开 PSD。仅有 PNG/JPG 时只能模拟。
- PSD 限 RGB 8 位、32 MB、至少两个可见像素层。画布和可见层解码总量（含像素蒙版）各限 6400 万像素，最多 512 层。复杂效果可能简化或跳过。应用右上角 × 退出，悬浮旁的 × 返回播放器。

## 发图演示

把图片和这句话一起发出去。长图只需发完整的一张。

```text
用 CursorFlock 从空白开始演示这张图。让 40 个鼠标边框选边生成图层，长图自动向下滚动。直接播放，给我回放文件。
```

## 一句话做图

不用附图。把主题、标题和画面换成你想要的内容。

```text
帮我做一张可编辑的分层 PSD 海报，背景、商品和标题分层，文字可修改。制作时不用展示。完成后检查分层，给我 PSD 和成图，再用 CursorFlock 在 Photoshop 里从上到下回放真实图层。
```

## 做大型工程，完成后再看

```text
制作过程中用 CursorFlock 静默记录关键步骤和预览图，先别打开播放器。完成后再打开回放，给我源文件和回放记录。
```

已接入的 AI 可以在创建任务时传 `open_player=false`，完成并校验后用 `flock_open` 打开。实时展示时，播放器默认自动调节性能。需要固定指针数量录屏时，在「鼠标群」里关闭「自动性能调节」。不用让 AI 反复修改指针数量。

## 让 AI 调用外部协作展示

用户明确要求在制作期间实时跟随时，先用已有的制作工具打开目标文档，保持目标软件在前台。选一条调用 `flock_start`。

- Photoshop 使用 `{"title":"详情页","steps":["布局","排版"],"photoshop_live":true,"collaboration":true,"cursor_count":48}`。
- Illustrator 使用 `{"title":"矢量海报","steps":["置入","排版"],"illustrator_live":true,"collaboration":true,"cursor_count":48}`。提示用户首次框选含灰色区域的完整绘图区，排除工具栏、标尺和面板。通过当前选中对象定位，支持多选，未选中时无指针。动过窗口或面板后需重新框选。
- 其他软件可用 `{"title":"制作","steps":["编辑"],"overlay":true,"collaboration":true}`。用 `flock_update` 发送真实的 `agents` 坐标，相对于框选的可见画布归一化。手动滚动后重新上报。无法读取对象时说明限制，不编造坐标。

两个只读跟随参数互斥，均不可与普通悬浮、静默或重建模式混用。每次调用后检查启动状态。按实际进展更新，完成、取消或失败都要用同一任务 ID 调用 `flock_finish`。跟随只读取前台文档，无需通过更改选区或图层来触发动画。主指针最多八个，辅助箭头最多四十个。按实际可见区域避让和自动降档，数量仅为上限。不能把动画说成真实的多代理操作。PS 和 Illustrator 跟随默认开启协作。精准定位请传 `"collaboration":false`。

## Photoshop 实时跟随

> 连接 Photoshop，参考这张图制作可编辑的分层详情页，标题和正文保留文字图层。制作时开启 CursorFlock 协作展示，悬浮跟随当前图层，主鼠标分别对准元素，辅助鼠标分散在工作区，结束后关闭展示并交付 PSD。

AI 需要有独立的本机 Photoshop 制作工具。先创建或激活目标文档，保持 PS 在前台，再发送下列 MCP 调用。使用真实返回的任务 ID。普通聊天或只生成文件的环境不能直接触发 PS 跟随。

1. `flock_start` 传 `{"title":"详情页","steps":["布局","排版"],"photoshop_live":true,"collaboration":true}`。
2. 完成关键步骤后用 `flock_update` 传 `{"task_id":"实际任务ID","step":0,"message":"已完成布局"}`。当前层的位置由桌面版只读获取，无需截图、选区和路径。按层操作之间让 PS 有机会刷新，不要等待动画。
3. 成功或失败均调用 `flock_finish`，例如 `{"task_id":"实际任务ID","outcome":"done","message":"PSD 已保存"}`。出错时用 `error` 及实际原因。独立悬浮窗口会退出，PS 不受影响。

`photoshop_live` 仅适用于 `flock_start`，不能搭配 `overlay=true`、`open_player=false` 或重建特效。返回的 `open_requested` 仅表示已请求启动，其他状态不能视为已启动。桌面端等待绑定首个活动文档最多 90 秒，切到其他窗口会暂停。当前层与最近 1.8 秒内的其他层各显示一个主指针，精准模式最多四个，协作模式最多八个。缩放、平移或切换文档会清除过期位置。快速切层及长时间占用 PS 的脚本可能漏掉中间步骤。只读采样的图层信息不写入回放文件，任务日志只保存 AI 提交的数据。桌面版也可手动点「PS 跟随」，切到目标文档，点 × 停止。

## PS 回放提示词

附上分层 PSD 原件。此模式使用 Photoshop 原生图层和独立演示文档。

```text
用 CursorFlock 在 Photoshop 里展示这份 PSD。让虚拟鼠标分别对准不同图层，在 PS 新文档中逐层搭建，保留原稿。
```

![播放器里的提示词复制入口](AI接入界面.png)

## 第一次使用

- **用本地编程助手**　把解压后的 CursorFlock 文件夹作为项目打开，让 AI 按 [Skill](../skills/cursorflock/SKILL.md) 直接运行。无需先注册服务。
- **用 Codex**　想在任意项目调用，Windows 双击 `Install-Codex.cmd`，Mac 双击 `安装到Codex.command`，然后新开会话。需要本机已有 Python 3 和 Codex CLI。
- **用普通聊天或生图工具**　让 AI 先生成图片，再拖进 CursorFlock。任何 AI 的 PNG、JPG 或 WebP 成图都可以演示。实时进度需要 AI 主动提供，分层动画不会改动原稿或生成 PSD。

<details>
<summary>接入、卸载和开发者说明</summary>

- **Codex 用户**在 Windows 使用 `Install-Codex.cmd`，在 Mac 使用 `安装到Codex.command`。入口同时连接本地 MCP 和 Skill，从 GitHub 下载源码后，请先[构建对应平台的桌面应用](../README.md#本地构建与验证)。仅使用播放器不需要安装任何接入。
- **已有 MCP 客户端**可直接启动项目里的 Python 标准库服务。
- **只有脚本或 Skill**时，可通过同一份 bridge.py 的命令行逐步写入记录，无需启动长期进程。
- **有模型进度回调**时，优先让生成端直接调用 Python 写入器。AI 只在主要节点汇报即可。没有回调的耗时调用在等待期间只显示最后已知状态，不模拟中间步骤。

## 在 Photoshop 里逐层搭建

桌面版直接点 **导入** 选择 PSD。也可在 Photoshop 打开 RGB 原稿，选择对应文档，再点 **PS 回放**。需要播放器内部演示时按住 Shift 点击导入。PS 协作模式支持 2–512 个可见子层，组内素材可以单独显示。图层面板预先保留完整层级，按上边缘从上到下每批显示 1–3 层。长图在副本上分屏向下移动，完成后回到全图。回放期间请勿编辑演示副本。MCP 文件入口限 32 MB、RGB 8 位。大文件可先在 PS 打开再用桌面入口。

Mac 使用系统自动化接口，首次可能需允许 CursorFlock 与 Photoshop 通信。Windows 使用 Photoshop 桌面版 COM 接口。两端只执行随包提供的脚本。演示文档不会自动保存。普通悬浮不调用 Photoshop。

## 在 Photoshop、Illustrator 等软件上悬浮（Windows 与 Mac 桌面预览版）

`flock_start`、`flock_rebuild` 和 `flock_open` 可选传 `overlay: true`。本地应用会在后台打开设置条，由用户切到目标软件后选择展示方式、拖出范围。不会启动 Adobe 软件或修改文档，只读取显式提供的文件。默认继续使用播放器。设置 `open_player: false` 或环境变量 `CURSORFLOCK_NO_OPEN=1` 会跳过启动。

- 实际编辑用 `flock_start`，例如 `{"title":"海报排版","steps":["放置商品","调整文字"],"effect":"track","overlay":true}`。提示用户选择「仅鼠标群」。仅在有真实定位时上报 `agents`。将目标软件**当前可见画布**左上角作为 (0,0)，右下角作为 (1,1)。如果用户框选了完整原图，坐标就与原图一致。若画布已滚动，发送端要将坐标换算到可见范围。没有位置时传空数组清除旧指针。当前模式不自动获取或改变目标软件的滚动位置。
- 成图演示用 `flock_rebuild`，例如 `{"image_path":"/项目/详情页.png","effect":"layers","overlay":true}`。选择「鼠标和素材」从空白逐层展示，或选「仅鼠标群」只看操作路径。长图的滚动发生在悬浮画面内。
- 回看任务用 `flock_open`，传入 `task_id` 和 `overlay: true`。展示方式不写入任务记录。使用 Windows 系统托盘或 Mac 菜单栏的光标图标重新框选或返回。
- 只有展示期间会根据前台应用身份切换显隐，范围固定在选中的屏幕位置。移动软件窗口、切换文档、调整视口后需要重新对准。

## 让 AI 选择展示方式

已有成图时，告诉 AI「用 $cursorflock 开 40 个鼠标，从空白开始重建这张图，给我回放」。AI 只调用一次 `flock_rebuild`，传入授权图片的本机绝对路径和可选的 `cursor_count`。命令行也能直接试用，在项目根目录执行下面的命令。

```sh
python3 skills/cursorflock/scripts/bridge.py flock_rebuild "{\"image_path\":\"$PWD/examples/orange.jpg\",\"cursor_count\":40}"
```

工具返回 `record` 和打开请求状态，桌面播放器会自动播放已完成的演示记录。在其他平台可把记录拖入 Web 版。`open_player=false` 只保存记录。演示时长取决于所选效果，文件中的原始耗时保持为零。没有生成 PSD，也没有读取模型的内部步骤。

边工作边展示时，告诉 AI「用 $cursorflock 和 64 个鼠标记录这次设计，每次有新预览就重建，最后给我 30 秒精华」。AI 在 `flock_start` 传入 `effect="rebuild"` 和 `cursor_count=64`，有实际预览时用 `flock_update` 传入 `image_path`，验证结果后调用 `flock_finish`。完整的三步参数见 [Skill 调用示例](../skills/cursorflock/SKILL.md)。

- 指针总数默认 24，可调到 1–64 个。播放器自动计算轨迹。鼠标数量不代表模型或并行任务数量。
- `effect` 与 `cursor_count` 后续省略时沿用。仅在替换预览时传入新图，同图文字更新不会重启动画。每张新预览最多用 6 秒重建，新图到来立即切换，动画不阻塞 AI。
- 有实际定位时直接传 `agents`，最多 64 个，优先显示真实选区。额外的辅助指针不写入记录。没有进度回调时只显示上次状态。可显式选择 `effect="track"` 关闭重建动画。
- 从旧版升级时，若换了安装目录，先在旧目录运行对应平台的卸载入口，再从新工具包安装。重启客户端或新建会话后检查工具列表中是否有 `flock_rebuild`。

## 长图跟随

需要 PS 式选区和图层面板时指定 `effect="layers"`。例如让 AI 调用 `flock_rebuild` 并传入 `{"image_path":"/项目/详情页.jpg","effect":"layers","cursor_count":40}`。生成预览的工作流也可以使用此效果。已有实际定位时优先显示真实位置。

分层演示从空白画布开始。指针拖出矩形时同步绘制素材，松开时添加缩略图。点眼睛隐藏或显示图层，点图层名可以在单图演示中暂停并跳到该区域。内置五屏详情图使用 37 个独立绘制的透明素材，外部 PNG、JPG 等成图按纹理分区。所有操作只在预览画布生效，不会产生真实 PSD 或独立的透明素材。

Windows 双击 `Long-Image.cmd`，Mac 双击「体验长图跟随.command」。两端都可点击播放器里的「长图示例」。高度达到宽度两倍的图片自动分屏，相邻视窗保留约 18% 的内容。点击右侧小地图跳转，触控板在画布上滚动可暂停并调整播放位置，空格继续。选择「查看全图」可查看当前位置。

- 单图重建用 `flock_rebuild`，普通图片仍为 12 秒，长图随屏数调整到 12–60 秒。真实任务的 `effect="rebuild"` 长图预览最多展示 18 秒，新图随时可以打断。原始工作时间和精华时长保持不变。
- 实际定位可传入 `agents`，默认跟随第一位，或通过 `focus_y` 指定画面中心。纵坐标基于整图，顶部 0，底部 1。仅传文字时保留上一位置，新的预览或新定位会替换旧焦点。位置和任务进度各自独立。
- 仅在本机画布中滚动，不接管真实鼠标，也不会控制其他应用。

## 两端的 Codex 接入与卸载

### Windows 10/11 x64 预览

1. 解压工具包到固定的本地目录，例如 `D:\CursorFlock`。先双击 `Start.cmd` 确认桌面版可用。使用源码时请先按 README 编译 exe。
2. 需要 Python 3.10+ 和 Codex CLI。用 `py -3 --version` 和 `codex --version` 检查环境，再双击 `Install-Codex.cmd`。没有 Python 启动器时脚本会尝试 `python`。
3. 新开会话使用下方指令。移除时运行同一目录内的 `Uninstall-Codex.cmd`。仅移除本项目的注册和目录联接，不删除原始文件与记录。

### Mac

将完整项目放在固定路径。安装脚本会在当前 Codex 配置目录下创建指向项目的 skills/cursorflock 软链接，并调用本机 Codex CLI 注册名为 cursorflock 的 stdio 服务。无需管理员权限，不启动常驻网络服务。默认配置目录为 ~/.codex，设置 CODEX_HOME 时使用该目录。

1. 双击「安装到Codex.command」。需要本机提供 Python 3、Codex CLI。仅下载源码时首次安装还需 Xcode 构建应用。
2. 新开 Codex 会话，按需输入下方指令。已有会话没有显示工具时可重启客户端。
3. 移动项目或停止使用前，双击「从Codex卸载.command」。仅移除此项目创建的注册和软链接，保留所有任务记录。脚本遇到同名冲突会保留原配置并停止。

> 用 $cursorflock 展示这次工作。根据我发的产品图制作一张活动海报。仅在识别出主体、生成预览和完成检查时更新。把预览图和最后的回放记录一起给我。

## 其他 MCP 客户端

Windows 示例使用 Python 启动器。把 D 盘示例路径换成实际目录。没有 `py` 时把 command 改成 python.exe 的绝对路径，并从 args 中去掉 `-3`。

```json
{
  "mcpServers": {
    "cursorflock": {
      "command": "py",
      "args": ["-3", "D:/CursorFlock/skills/cursorflock/scripts/bridge.py", "--stdio"]
    }
  }
}
```

Mac 示例同样使用本地 stdio 服务。将两个绝对路径换成自己的环境。服务实现 [MCP stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)，通过标准输入输出交换消息，不需要 URL、账号或 API 密钥。

```json
{
  "mcpServers": {
    "cursorflock": {
      "command": "/usr/bin/python3",
      "args": ["/项目绝对路径/skills/cursorflock/scripts/bridge.py", "--stdio"]
    }
  }
}
```

制作端提供状态、选区、预览图或已授权的本地文件。联动功能可请求打开对应软件或运行项目配套脚本。每次调用只处理本次事件，不等待动画。AI 本身仍有调用开销，大批量生成应在阶段或代表性结果就绪时合并上报。

| 工具 | 必填参数 | 用途 |
| --- | --- | --- |
| flock_design | design_path | 在本机播放器按对象展示 PPTX 或 Figma 插件清单 |
| flock_cad | dxf_path | 读取二维文本 DXF 并分层回放 |
| flock_blender | blend_path | 在独立 Blender 窗口追加第一场景，按对象回放 |
| flock_cut | draft_path | 只读剪映 / CapCut 轨道时间，打开回放校准面板 |
| flock_rebuild | image_path | 普通图片创建重建记录，PSD 直接请求本机按原层播放 |
| flock_start | title、steps | 创建本地任务，返回 task_id 和 record，默认请求打开播放器 |
| flock_update | task_id、step、message | 写入实际进展，可附 progress、highlight、agents、image_path。上报 layer_name 须附 image_path |
| flock_finish | task_id、outcome、message | 结束记录，outcome 取 done 或 error。取消时可用 error 并说明原因 |
| flock_status | task_id | 查询记录中最后确认的阶段和状态，支持断线后接续 |
| flock_open | task_id | 再次打开该任务。进行中继续跟随，已结束自动回放 |

step 为从 0 开始的阶段序号，不能倒退。缺少真实百分比就不传 progress。steps 最多 24 项。图片与坐标均可省略。agents 采用 [项目事件格式](../README.md#事件协议-v1)。图像更新时应同时提供新坐标，没有新坐标时服务清空旧框。open_player=false 可在创建时只写记录，player 为 open_requested 仅代表已提交打开请求。

## 命令行接力

下面的例子只记录本机实际完成的文件检查。将任务 ID 传给后续调用，进程退出或换成 MCP 客户端仍能继续写同一份记录。

```sh
bridge=skills/cursorflock/scripts/bridge.py
result=$(python3 "$bridge" flock_start '{"title":"检查海报","steps":["检查文件","确认结果"]}')
task=$(printf '%s' "$result" | python3 -c 'import json,sys;print(json.load(sys.stdin)["task_id"])')
if test -s examples/orange.jpg; then
  python3 "$bridge" flock_update "{\"task_id\":\"$task\",\"step\":1,\"message\":\"已找到非空的示例海报\",\"highlight\":true}"
  python3 "$bridge" flock_finish "{\"task_id\":\"$task\",\"outcome\":\"done\",\"message\":\"文件检查通过\"}"
else
  python3 "$bridge" flock_finish "{\"task_id\":\"$task\",\"outcome\":\"error\",\"message\":\"文件缺失或为空\"}"
fi
```

## 任务记录与隐私

- Windows 默认保存到 `%LOCALAPPDATA%/CursorFlock/tasks/`，继承当前用户目录的权限。Mac 保存到 `~/Library/Application Support/CursorFlock/tasks/`，记录权限为 0600。可用 CURSORFLOCK_TASK_DIR 指定其他本地目录。不要把含个人信息的记录提交到开源仓库。
- 预览只接受本机普通图片文件的绝对路径，建议长边 1600 像素以内，单张最多 8 MB。图片写入本机回放，不在 MCP 响应里回传图片内容。文字、路径与工具参数可能由 AI 客户端保留。不要传入密钥、私密素材和完整提示词。
- CURSORFLOCK_NO_OPEN=1 可禁用自动打开。CURSORFLOCK_APP 可指定播放器的绝对路径。多个任务可以交错上报，Mac 默认窗口显示最近打开的记录，Windows 使用独立播放器进程。切换窗口内容不会停止原任务的文件写入。
- 单任务最多 24 小时、32 MB 或 10000 个事件，达到限制前应分段。技能不会在每个文件、每行代码或每个 token 上报。播放器不会自动回收磁盘上的历史记录。

## 复现测试

本地执行 Node 时间线测试无需安装依赖。端到端协议测试使用官方 JavaScript 客户端，以下依赖只用于开发验证。测试使用项目的临时目录，禁用自动打开，不会连接个人 Codex 配置。

```sh
node --test Tests/*.test.js
npm install --ignore-scripts --no-save --prefix .build/mcp-check @modelcontextprotocol/sdk@1.32.3 zod@3.25.76
cp Tests/mcp-client.mjs .build/mcp-check/check.mjs
node .build/mcp-check/check.mjs
```

</details>
