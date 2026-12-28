"""CursorFlock 本地任务写入器，标准库实现。版权归 Tomda 和 UIED技术团队。"""
import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from uuid import uuid4


def picture(path):
    """将明确提供的预览嵌入事件，避免播放器自行读取其他文件。"""
    source = Path(path)
    kind = {".jpeg": "jpeg", ".jpg": "jpeg", ".png": "png", ".webp": "webp"}.get(source.suffix.lower())
    if not kind or source.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("仅支持 8 MB 内的 JPG、PNG 或 WebP 预览")
    return f"data:image/{kind};base64," + base64.b64encode(source.read_bytes()).decode("ascii")


class Task:
    """一份文件对应一个任务。调用方在真实工作节点写入状态。"""

    def __init__(self, title, steps, image=None, output=None, launch=True, *, effect="track", cursor_count=None):
        """新建独立文件，永不覆盖此前的任务记录。"""
        self.task_id = uuid4().hex
        self.begin = time.monotonic()
        self.path = Path(output or f"task-{self.task_id[:10]}.jsonl").resolve()
        self.ended = False
        self.count = 0
        if effect not in ("track", "rebuild", "layers"):
            raise ValueError("请使用 track、rebuild 或 layers")
        first = {"title": title, "steps": steps, "effect": effect}
        if cursor_count is not None:
            if type(cursor_count) is not int or not 1 <= cursor_count <= 64:
                raise ValueError("鼠标数量须为 1–64 的整数")
            first["cursor_count"] = cursor_count
        if image:
            first["image"] = picture(image)
        with self.path.open("x", encoding="utf-8"):
            pass
        self.path.chmod(0o600)
        self._emit("start", **first)
        if launch and sys.platform=="win32" and os.environ.get("CURSORFLOCK_NO_OPEN")!="1":
            root=Path(__file__).resolve().parents[1]
            app=Path(os.environ.get("CURSORFLOCK_APP",root/"dist/Windows/CursorFlock.exe"))
            if app.is_file():
                subprocess.Popen([str(app),"--record",str(self.path)])
        if launch and sys.platform == "darwin" and os.environ.get("CURSORFLOCK_NO_OPEN")!="1":
            root = Path(__file__).resolve().parents[1]
            options = [root / "dist/CursorFlock.app", root / "CursorFlock.app",
                       Path("/Applications/CursorFlock.app"), Path.home() / "Applications/CursorFlock.app"]
            if os.environ.get("CURSORFLOCK_APP"):
                options.insert(0, Path(os.environ["CURSORFLOCK_APP"]).expanduser())
            app = next((p for p in options if p.is_dir()), None)
            if app:
                subprocess.run(["open", "-a", str(app), str(self.path)], check=False)

    def _emit(self, kind, **values):
        """写完整行后立即关闭文件，供桌面端或浏览器轮询读取。"""
        if self.ended:
            raise RuntimeError("该任务已结束")
        event = dict(values, type=kind, taskId=self.task_id, t=int(1000*(time.monotonic()-self.begin)))
        line = json.dumps(event, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n"
        if self.count >= 10000 or self.path.stat().st_size + len(line.encode()) > 32*1024*1024:
            raise ValueError("记录达到上限，请减少预览图或回调频率")
        with self.path.open("a", encoding="utf-8") as stream:
            stream.write(line)
        self.count += 1
        self.ended = kind in ("done", "error")

    def progress(self, step, message, progress=None, agents=None, image=None, focus_y=None):
        """在回调中传入步骤与坐标。没有真实百分比时请留空。"""
        data = dict(step=step, message=message)
        if focus_y is not None:
            if type(focus_y) not in (int, float) or not 0 <= focus_y <= 1:
                raise ValueError("长图位置须为 0–1 的数值")
            data["focus_y"] = focus_y
        if progress is not None:
            data["progress"] = progress
        if agents is not None:
            data["agents"] = agents
        if image:
            data["image"] = picture(image)
        self._emit("progress", **data)

    def done(self, message="任务完成", image=None):
        """仅在工作流实际完成后写入成功事件。"""
        self._emit("done", message=message, **({"image": picture(image)} if image else {}))

    def error(self, message="任务失败"):
        """发送不含密钥和异常堆栈的失败说明。"""
        self._emit("error", message=message)
