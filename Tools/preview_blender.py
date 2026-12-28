#!/usr/bin/env python3
"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28
"""
import subprocess
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"skills/cursorflock/scripts"))
import bridge


def preview(source=None):
    """可拖入可信工程，不带参数时仅在首次运行创建本地演示相机。"""
    path=Path(source).absolute() if source else ROOT/"dist/CursorFlock-Camera.blend"
    if not source and not path.exists():
        app=bridge.find_blender()
        if not app:
            raise ValueError("找不到 Blender，请检查安装位置或设置 CURSORFLOCK_BLENDER")
        path.parent.mkdir(parents=True,exist_ok=True)
        subprocess.run([str(app),"--background","--factory-startup","--disable-autoexec","--offline-mode",
                        "--python-exit-code","1","--python",str(ROOT/"Tools/blender_camera.py"),
                        "--",str(path)],check=True)
    return bridge.invoke("flock_blender",{"blend_path":str(path)})


if __name__=="__main__":
    try:
        print(preview(*sys.argv[1:])["player"])
    except (OSError,ValueError,subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
