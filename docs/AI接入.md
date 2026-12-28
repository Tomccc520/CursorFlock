# 把 CursorFlock 接到 AI 工作流

## 选择调用方式

- **Codex 用户**可用项目根目录中的「安装到Codex.command」。入口同时连接本地 MCP 和 Skill，Mac 工具包已带预编译应用。仅使用播放器不需要安装任何接入。
- **已有 MCP 客户端**可直接启动项目里的 Python 标准库服务。
- **只有脚本或 Skill**时，可通过同一份 bridge.py 的命令行逐步写入记录，无需启动长期进程。
- **有模型进度回调**时，优先让生成端直接调用 Python 写入器。AI 只在主要节点汇报即可。没有回调的耗时调用在等待期间只显示最后已知状态，不模拟中间步骤。

## 让 AI 选择展示方式

已有成图时，告诉 AI「用 $cursorflock 开 40 个鼠标，从空白开始重建这张图，给我回放」。AI 只调用一次 `flock_rebuild`，传入授权图片的本机绝对路径和可选的 `cursor_count`。命令行也能直接试用，在项目根目录执行下面的命令。

```sh
python3 skills/cursorflock/scripts/bridge.py flock_rebuild "{\"image_path\":\"$PWD/examples/orange.jpg\",\"cursor_count\":40}"
```

工具返回 `record` 和打开请求状态，Mac 播放器会自动播放已完成的演示记录。在其他平台可把记录拖入 Web 版。`open_player=false` 只保存记录。12 秒是画面播放时长，文件中的原始耗时保持为零。没有生成 PSD，也没有读取模型的内部步骤。

边工作边展示时，告诉 AI「用 $cursorflock 和 64 个鼠标记录这次设计，每次有新预览就重建，最后给我 30 秒精华」。AI 在 `flock_start` 传入 `effect="rebuild"` 和 `cursor_count=64`，有实际预览时用 `flock_update` 传入 `image_path`，验证结果后调用 `flock_finish`。完整的三步参数见 [Skill 调用示例](../skills/cursorflock/SKILL.md)。

- 指针总数默认 24，可调到 1–64 个。播放器自动计算轨迹。鼠标数量不代表模型或并行任务数量。
- `effect` 与 `cursor_count` 后续省略时沿用。仅在替换预览时传入新图，同图文字更新不会重启动画。每张新预览最多用 6 秒重建，新图到来立即切换，动画不阻塞 AI。
- 有实际定位时直接传 `agents`，最多 64 个，优先显示真实选区。额外的辅助指针不写入记录。没有进度回调时只显示上次状态。可显式选择 `effect="track"` 关闭重建动画。
- 从旧版升级时，若换了安装目录，先在旧目录双击「从Codex卸载.command」，再从新工具包安装。重启客户端或新建会话后检查工具列表中是否有 `flock_rebuild`。

## Mac 一键安装与卸载

将完整项目放在固定路径。安装脚本会在当前 Codex 配置目录下创建指向项目的 skills/cursorflock 软链接，并调用本机 Codex CLI 注册名为 cursorflock 的 stdio 服务。无需管理员权限，不启动常驻网络服务。默认配置目录为 ~/.codex，设置 CODEX_HOME 时使用该目录。

1. 双击「安装到Codex.command」。需要本机提供 Python 3、Codex CLI。仅下载源码时首次安装还需 Xcode 构建应用。
2. 新开 Codex 会话，按需输入下方指令。已有会话没有显示工具时可重启客户端。
3. 移动项目或停止使用前，双击「从Codex卸载.command」。仅移除此项目创建的注册和软链接，保留所有任务记录。脚本遇到同名冲突会保留原配置并停止。

> 用 $cursorflock 展示这次工作。根据我发的产品图制作一张活动海报。仅在识别出主体、生成预览和完成检查时更新。把预览图和最后的回放记录一起给我。

## 其他 MCP 客户端

下面是常见的 JSON 配置写法。将两个绝对路径换成自己的环境。服务实现 [MCP stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)，通过标准输入输出交换消息，不需要 URL、账号或 API 密钥。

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

- 默认记录目录为 `~/Library/Application Support/CursorFlock/tasks/`，可用 CURSORFLOCK_TASK_DIR 设置另一个目录。每份记录是独立的 .jsonl 文件，权限为 0600。不要把含个人信息的记录提交到开源仓库。
- 预览只接受本机普通图片文件的绝对路径，建议长边 1600 像素以内，单张最多 8 MB。图片写入本机回放，不在 MCP 响应里回传图片内容。文字、路径与工具参数可能由 AI 客户端保留。不要传入密钥、私密素材和完整提示词。
- CURSORFLOCK_NO_OPEN=1 可禁用自动打开。CURSORFLOCK_APP 可指定播放器的绝对路径。多个任务可以交错上报，当前窗口显示最近一次打开的记录。切换窗口内容不会停止原任务的文件写入。
- 单任务最多 24 小时、32 MB 或 10000 个事件，达到限制前应分段。技能不会在每个文件、每行代码或每个 token 上报。播放器不会自动回收磁盘上的历史记录。

## 复现测试

本地执行 Node 时间线测试无需安装依赖。端到端协议测试使用官方 JavaScript 客户端，以下依赖只用于开发验证。测试使用项目的临时目录，禁用自动打开，不会连接个人 Codex 配置。

```sh
node --test Tests/*.test.js
npm install --ignore-scripts --no-save --prefix .build/mcp-check @modelcontextprotocol/sdk@1.32.3 zod@3.25.76
cp Tests/mcp-client.mjs .build/mcp-check/check.mjs
node .build/mcp-check/check.mjs
```
