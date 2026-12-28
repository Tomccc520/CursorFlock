# 复制提示词，发给 AI

**AI 负责制作真实源文件，CursorFlock 负责把制作过程可视化。**

已连接 CursorFlock 的 AI 可以直接播放演示。打开播放器右上角的「AI 提示词」，选好场景，点「复制提示词」。也可以直接复制下面任意一段。

## 做一份可编辑的 PSD 并展示过程

适用于能同时调用 PSD 制作工具和 CursorFlock 的 AI。制作时记录的步骤可以回放，成图演示无法补回未记录的过程。

```text
帮我制作一张橙子汽水海报，背景、商品和标题分别放在独立图层。每完成一层，就把实际进度和预览图发给 CursorFlock 展示。最后检查图层能否单独编辑，把 PSD 源文件、成图和回放文件给我。如果无法制作或验证 PSD，请说明限制。
```

## 发图演示

把图片和这句话一起发出去。长图只需发完整的一张。

```text
用 CursorFlock 从空白开始演示这张图。让 40 个鼠标边框选边生成图层，长图自动向下滚动。直接播放，给我回放文件。
```

## 一句话做图

不用附图。把主题、标题和画面换成你想要的内容。

```text
帮我做一张橙子汽水海报，标题是「一口鲜橙」，画面要有橙片和冰块。用 CursorFlock 展示制作进度，最后给我成图和回放文件。
```

## 做大型工程，完成后再看

```text
制作过程中用 CursorFlock 静默记录关键步骤和预览图，先别打开播放器。完成后再打开回放，给我源文件和回放记录。
```

已接入的 AI 可以在创建任务时传 `open_player=false`，完成并校验后用 `flock_open` 打开。实时展示时，播放器默认自动调节性能。需要固定指针数量录屏时，在「鼠标群」里关闭「自动性能调节」。不用让 AI 反复修改指针数量。

## PS 悬浮

附图发送。看到设置条后，切到 Photoshop，选「鼠标和素材」，拖出要展示的范围。也可以把 Photoshop 换成 Illustrator。

```text
用 CursorFlock 在 Photoshop 上悬浮演示这张图。隐藏播放器外框，让 40 个鼠标从空白逐层搭建，保留原文档。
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

## 在 Photoshop、Illustrator 等软件上悬浮（Windows 与 Mac 桌面预览版）

`flock_start`、`flock_rebuild` 和 `flock_open` 可选传 `overlay: true`。本地应用会在后台打开设置条，由用户切到目标软件后选择展示方式、拖出范围。不会启动 Adobe 软件，也不读写文档。默认继续使用播放器。设置 `open_player: false` 或环境变量 `CURSORFLOCK_NO_OPEN=1` 会跳过启动。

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

分层演示从空白画布开始。指针拖出矩形时同步绘制素材，松开时添加缩略图。点眼睛隐藏或显示图层，点图层名可以在单图演示中暂停并跳到该区域。内置五屏详情图使用 37 个独立绘制的透明素材，外部图片按纹理分区。所有操作只在预览画布生效，不会产生真实 PSD 或独立的透明素材。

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

工具只接收状态、选区和图片。它不替你调用付费模型、不执行 shell 命令，也不读取其他应用内部状态。每次调用只处理本次事件，不等待动画。AI 本身仍有调用开销，大批量生成应在阶段或代表性结果就绪时合并上报。

| 工具 | 必填参数 | 用途 |
| --- | --- | --- |
| flock_rebuild | image_path | 一次创建并播放已有图片的重建演示，cursor_count 可选 |
| flock_start | title、steps | 创建本地任务，返回 task_id 和 record，默认请求打开播放器 |
| flock_update | task_id、step、message | 写入实际进展，可附 progress、highlight、agents、image_path |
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
