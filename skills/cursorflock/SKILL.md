---
name: cursorflock
description: 用户要求用 CursorFlock、鼠标群、Swarm Rebuild 效果展示现成图片，或在 AI 工作中展示真实进展、记录关键帧并回放时使用。可控制 1–64 个指针。普通生成、开发和问答不自动录制。
---

# CursorFlock

先判断用户要看已有成图，还是要你一边完成任务一边展示。优先调用 cursorflock MCP。所有图片仅使用用户允许展示的本机 PNG、JPEG、WebP 绝对路径，单张不超过 8 MB。图片会嵌入本机回放。

## 已有成图，只要演示

只调用一次 `flock_rebuild`。替换为实际图片路径，无须创建任务或等待动画。

```json
{"image_path":"/项目/成图.png","cursor_count":40}
```

返回的 `record` 可用于回放。说明这是基于成图的重建演示。该调用不会修改图片、生成 PSD 或还原模型内部过程。

## 正在执行实际任务

1. 先调用 `flock_start`，保存返回的 `task_id`。用户要群鼠搭建效果时选 `effect="rebuild"`，有输入图可附 `image_path`。只想保存记录时传 `open_player=false`。
2. 继续做用户交代的工作。阶段变化或实际预览就绪时才调 `flock_update`。step 从 0 开始。重要节点可设 `highlight=true`。仅在有新图时传路径。没有实际百分比、坐标时省略 progress、agents。
3. 验证实际结果后调用 `flock_finish`，成功传 `outcome="done"`，失败、取消传 `"error"` 并说明原因。返回实际交付物及回放路径。仍在执行或等待时不要提前结束。

以下是同一任务的三次调用示例。按实际阶段和文件替换内容。

```json
{"title":"制作电商海报","steps":["检查素材","制作预览","验证导出"],"effect":"rebuild","cursor_count":40}
```
```json
{"task_id":"返回的任务 ID","step":1,"message":"首版排版已生成","image_path":"/项目/预览.jpg","highlight":true}
```
```json
{"task_id":"返回的任务 ID","outcome":"done","message":"已核对导出尺寸","image_path":"/项目/成图.png"}
```

- 光标数默认 24。用户说“多一点”可用 40，“铺满”可用 64，明确数量按 1–64 设置。数量和效果沿用到后续更新。播放器自动分工，不需要为每个指针生成坐标或单独调用工具。
- 真实定位优先。只有确实取得选区时才传 `agents`，最多 64 个。每个对象使用稳定的 id、简短 label 和归一化 x、y，原点在图片左上角。可选 box 为 [左,上,宽,高]。新图片会清空旧选区，同图传空数组可清除。只跟随定位时选择 `effect="track"`。
- 长任务合并批量进展，等待生成服务时不用 sleep、轮询或补动画。超过一分钟的记录默认有 30 秒精华。恢复会话用 `flock_status` 查已知任务或 `flock_open` 重新打开。不同任务分开保存 ID。
- 只写入可展示的状态和成果。不要写入私密思考、秘密提示词、令牌和工具日志。没有图片授权时只传文字。

## 没有 MCP 时

在本技能目录用 Python 3 调用同名工具，参数通过参数数组传递，避免拼接外部文本。每次调用返回一行 JSON，可与 MCP 接力。

```sh
python3 scripts/bridge.py flock_rebuild '{"image_path":"/项目/成图.png","cursor_count":40}'
```

若记录失败，说明缺失部分并继续原任务。不要为重录而重新生成或擅自安装依赖。
