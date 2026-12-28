---
name: cursorflock
description: 在用户要求用 CursorFlock、鼠标群或多指针实时展示 AI 工作、录制生成过程或回看任务时使用。将少量真实里程碑写入本机播放器。在普通生成、开发或问答请求中不用自动录制。
---

# CursorFlock

把展示穿插在原任务里。继续完成用户要求的实际工作，播放器不执行生成，也不会自动感知别的程序。

## 如何上报

- 用 cursorflock MCP 的 `flock_start` 传入 title 和按执行顺序排列的 steps。保存返回的 task_id。用户只想留记录时传 open_player=false。
- 有实际新进展时调用 `flock_update`，传 task_id、从 0 开始的 step 和可展示的 message。阶段变化、首张预览或重要成果才值得上报。批量任务合并相近进展，避免每个文件或每个 token 调用一次。值得回顾的中间结果可以添加 highlight=true。
- 任务成功且结果已验证再用 `flock_finish`，传 task_id、outcome="done" 和 message。失败或取消时用 outcome="error"。还在排队或处理中就保留进行状态。返回实际结果，并在适合时附上 record 路径。
- 不等待动画，不为填满时间线而 sleep 或反复查询状态。一次耗时的生成调用期间如果没有回调，让播放器保持等待。恢复会话时可用 `flock_status` 查看已知 task_id 的最后节点，或用 `flock_open` 重新打开。不同任务分开保存 ID。

## 数据边界

只展示可公开的操作、产物和状态。不要写入私密思考、敏感提示词、访问令牌或整段工具日志。image_path 只能是用户允许展示的当前任务图片的绝对路径，图片会嵌入本地回放。没有授权时仅传文字。没有实测比例就省略 progress，没有可靠定位就省略 agents。切勿把播放动画描述成生成结果。

例如，生成脚本检测出标题区域后，可调用 `flock_update` 传入以下结构。替换示例值。
```json
{"task_id":"返回的任务 ID","step":1,"message":"已定位标题","highlight":true,"agents":[{"id":"title","label":"标题","x":0.2,"y":0.1,"box":[0.1,0.08,0.75,0.2]}]}
```
坐标相对原图左上角归一化到 0–1，box 表示左、上、宽、高。相同角色使用稳定 ID。最多六个角色。省略 agents 沿用上次选区，空数组清空。

## 没有 MCP 时

可通过本技能目录下的 `scripts/bridge.py` 用 Python 3 调用同名工具。每次运行返回一行 JSON，和 MCP 共用记录。用参数数组传递 JSON，避免把外部文本拼入 shell 命令。
```sh
python3 scripts/bridge.py flock_start '{"title":"制作海报","steps":["读图","排版","检查"]}'
```
已选的记录方式失败时，不要重复发起生成或擅自安装依赖。说明缺失的记录，继续原任务。
