"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28
仅在测试专用空白进程调用，自动验证停止、重播和结束后的显隐恢复。
"""
import bpy
import runpy
import sys
from pathlib import Path
import time

if bpy.data.filepath or '--factory-startup' not in sys.argv or '--disable-autoexec' not in sys.argv:
    raise RuntimeError('请仅在测试进程执行')
script=Path(__file__).resolve().parents[1]/'skills/cursorflock/scripts/blender_replay.py'
state=runpy.run_path(str(script),run_name='__main__')
session=state['player']


def verify():
    """不阻塞 UI 事件，等待首帧后验证停止和立即重播不会叠加处理器。"""
    try:
        assert not session.stopped and session.hidden and session.handle is not None
        assert len(session.items)==53
        assert bpy.ops.flock.toggle()=={'FINISHED'}
        assert session.stopped and not session.hidden and session.handle is None
        assert all(not o.hide_get() for o,_ in session.items)
        assert bpy.ops.flock.toggle()=={'FINISHED'}
        assert len(session.hidden)==53 and bpy.app.timers.is_registered(session.callback)
        session.start_time=time.monotonic()-session.duration*.55
        session.tick()
        assert 0<len(session.hidden)<53 and 0<len(session.current)<=6
        session.start_time-=session.duration
        assert session.tick() is None
        assert not bpy.data.filepath and session.stopped and not session.hidden
        assert all(not o.hide_get() for o,_ in session.items)
        print('PASS Blender 53 objects / stop / restart / restore',flush=True)
    finally:
        bpy.ops.wm.quit_blender()


bpy.app.timers.register(verify,first_interval=2.4)
