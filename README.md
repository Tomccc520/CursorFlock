# CursorFlock

用多个指针把后台 AI 任务的工作区域和进度显示在同一张画布上。指针表示协作角色，只在播放器内部绘制。工具不接管系统鼠标，不监听第三方应用，不上传本地图片。

[下载 Mac 完整工具包](https://github.com/Tomccc520/CursorFlock/releases/download/v0.3.0/CursorFlock-0.3.0-mac-kit.zip) · [下载演示视频](https://github.com/Tomccc520/CursorFlock/releases/download/v0.3.0/CursorFlock-0.3.0-demo.mp4) · [版本说明](https://github.com/Tomccc520/CursorFlock/releases/latest) · [接入 MCP 和 Skill](docs/AI接入.md)

**第一次使用**　Apple 芯片的 Mac 用户下载完整工具包，解压后双击「体验群鼠重建.command」。浏览器用户下载源码并打开 `web/index.html`。两个入口均不会更改 Codex 配置。

![64 个指针搭建内置海报](docs/群鼠重建.png)

## v0.3.0 · 群鼠重建

从空白画布开始，指针分组拉出选区、显示实时尺寸、对齐素材，最后撤出画面。默认 24 个，可微调到 1–64 个，也可直接选 8、16、24、40 或 64。动画跟随系统刷新节拍，静态素材和指针图形使用缓存。

- **内置海报**按程序绘制的图层搭建。导入自己的图片时，播放器在本机分析画面纹理，按区域逐块还原。两种演示均为 12 秒，可以暂停、拖动或循环。底部可切换回 20 秒分层演示。
- **让 AI 调用**时，在完整项目里双击「安装到Codex.command」，新建会话后可直接使用下面的指令。已有图片只需一次 `flock_rebuild`。工作中的预览用 `effect="rebuild"`，进度始终来自实际事件。详见 [AI 接入指南](docs/AI接入.md) 和 [Skill](skills/cursorflock/SKILL.md)。

> 用 $cursorflock 和 40 个鼠标，从空白画布重建这张图，给我回放记录。

> 用 $cursorflock 展示这次海报制作，开 64 个鼠标。每次有新预览就用群鼠重建，最后给我成图和回放。

![通过 MCP 调用 40 个指针展示已有成图](docs/成图演示.png)

## 长任务与精华回放

![20 分钟任务的 30 秒精华](docs/长任务回放.png)

双击「体验长任务回放.command」就能播放一份 20 分钟、122 个事件的模拟任务。播放器默认剪成 30 秒，保留 26 个节点。切换原始计时可以看每个事件。双击此入口不会安装 MCP 或 Skill。

需要 Codex 主动上报时，在完整项目内双击「安装到Codex.command」，之后在新会话中说「用 $cursorflock 展示这次任务，关键结果出来时更新，结束后给我回放记录」。安装会连接项目里的本地服务和 Skill，请保留项目路径。双击「从Codex卸载.command」可解除连接。详细用法见 [AI 接入与卸载](docs/AI接入.md)。

服务也支持其他 MCP 客户端或单独使用命令行。工作流开始时创建记录，重要节点就绪时追加状态，最后标记成功或失败。长期等待期间不需要 AI 为动画反复调用工具。未提供坐标时，鼠标只作状态提示。实时任务 10 秒没有上报时会暂停动画，继续显示上次更新距今的时间。

![MCP 启动后的任务状态](docs/MCP工作中.png)

## 三种入口

| 你手里有什么 | 怎么用 | 展示的依据 |
| --- | --- | --- |
| 一张图片 | 点击「导入图片」、粘贴或拖入 JPG、PNG、WebP | 12 秒群鼠重建或 20 秒分层演示 |
| 可以接入的生成脚本 | 让脚本调用 examples/flock.py，或在「实时任务」打开正在写入的 JSONL | 只按工作流写入的事件更新进度，支持新预览图和选区坐标 |
| 已有任务记录 | 拖入 .jsonl、.ndjson 或 .flock | 按事件时间回放，文件中没有时间戳时按顺序间隔 1.3 秒播放 |

模拟动画不会生成 PSD，也无法从成品图还原模型内部过程。若要演示实际拆图，请从你的生成服务或插件获取分层步骤和坐标。没有回调时只能显示等待、最终结果或明确标注的演示。

## 快速上手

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

## 本地构建与验证

在已安装 Xcode 的 Mac 上运行以下命令。构建目标与本机处理器一致，生成的应用独立运行。Node 只用于跑事件单元测试。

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

在项目根目录运行 Python 代码时可以直接导入写入器。在其他项目中可复制 `examples/flock.py`，并用环境变量 `CURSORFLOCK_APP` 指定投放的 .app 路径，也可以把应用移到「应用程序」。每个 Task 都会在当前目录创建一个独立记录。首次写入 start 后通过 macOS open 打开该文件。传入 launch=False 可关闭自动打开。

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
- `effect` 可用 `track` 跟随真实坐标，或 `rebuild` 让每张新预览自动重建。两项设置均沿用到下次修改。出现真实定位或错误时优先呈现实际状态。
- image 仅接受 PNG、JPEG、WebP 的 Base64 data URL。建议长边不超过 1600，单张预览编码前不超过 8 MB。整个记录上限 32 MB 或 10000 条。不要在每个位置事件中重复发送同一张图。
- 已保存的记录可能含完整预览图和标签。共享之前请检查隐私，不要传入令牌、密钥或私有日志。

## 项目结构

- `web/` 提供离线播放器、示例绘制、事件状态机和鼠标动画。
- `Sources/` 提供 macOS 文件桥与 Apple Vision 区域检测。
- `examples/` 包含原创示例图、Python 接入器和模拟工作流。
- `skills/cursorflock/` 提供可单独使用的 Skill、Python 命令行和标准输入输出 MCP 服务。
- `Tests/` 包含进度、时间回放、非法事件和状态边界测试。

本项目独立实现。多指针展示参考 [CursorSwarm](https://github.com/NExind/CursorSwarm)，空白画布协作搭建的灵感来自 [Swarm Rebuild](https://github.com/DhvanilPatel/swarm-cursors) 和 [Joel Califa 的 Swarm](https://califa.github.io/swarm-site/)。CursorFlock 面向本地图片和 AI 事件回放，不读取网页 DOM。本项目代码采用 [MIT 许可](LICENSE)。

© 2026 [Tomda](https://www.tomda.top) · [UIED技术团队](https://fsuied.com)
