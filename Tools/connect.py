#!/usr/bin/env python3
"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import stat
import sys

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "skills/cursorflock"
SCRIPT = SKILL / "scripts/bridge.py"
HOME = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex").expanduser().resolve()
LINK = HOME / "skills/cursorflock"
CMD = shutil.which("codex") or next((str(p) for p in [
    Path("/Applications/Codex.app/Contents/Resources/codex"),Path.home()/"Applications/Codex.app/Contents/Resources/codex"
] if p.is_file()),None)


def cli(*args):
    """只调用 Codex 的 MCP 管理命令，不读写其他配置项。"""
    result = subprocess.run([CMD,"mcp",*args],encoding="utf-8",capture_output=True,env={**os.environ,"CODEX_HOME":str(HOME)})
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or "Codex CLI 执行失败")
    return result.stdout


def owned():
    """仅认可指向本项目的软链接或 Windows 目录联接。"""
    if not os.path.lexists(LINK) or LINK.resolve()!=SKILL:
        return False
    return LINK.is_symlink() or (os.name=="nt" and bool(LINK.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT))


def unlink_owned():
    """删除自身创建的连接，始终保留源文件。"""
    if owned():
        if LINK.is_symlink():
            LINK.unlink()
        else:
            LINK.rmdir()


def current():
    """区分当前项目和用户已有的同名注册。"""
    items=json.loads(cli("list","--json"))
    found=next((entry for entry in items if entry.get("name")=="cursorflock"),None)
    if found is not None:
        transport=found.get("transport",{})
        if (transport.get("args")!=[str(SCRIPT),"--stdio"] or
            Path(transport.get("command","")).resolve()!=Path(sys.executable).resolve()):
            raise RuntimeError("已有其他 cursorflock 服务，已保留原配置。请从原项目卸载后再试。")
    if os.path.lexists(LINK) and not owned():
        raise RuntimeError("已有其他同名 Skill，已保留原目录。")
    return found is not None


def install():
    """按需创建项目软链接和本地 stdio 服务，失败时回滚本次创建的链接。"""
    exists=current()
    if not SCRIPT.is_file() or not (SKILL/"SKILL.md").is_file():
        raise RuntimeError("找不到配套的 Skill 或 MCP 服务。请保留完整项目目录。")
    if os.name=="nt" and not (ROOT/"dist/Windows/CursorFlock.exe").is_file():
        raise RuntimeError("请先运行 dotnet build Windows/CursorFlock.csproj -c Release -o dist/Windows，或使用完整 Windows 工具包。")
    if sys.platform=="darwin" and not (ROOT/"dist/CursorFlock.app/Contents/MacOS/CursorFlock").is_file():
        subprocess.run([str(ROOT/"build.sh")],check=True)
    LINK.parent.mkdir(parents=True,exist_ok=True)
    created=not os.path.lexists(LINK)
    if created:
        if os.name=="nt":
            # 变量在引号内单次展开，目录含空格、括号或中文时不拼接用户命令。
            env={**os.environ,"FLOCK_LINK":str(LINK),"FLOCK_SKILL":str(SKILL)}
            subprocess.run('cmd.exe /d /v:off /c mklink /J "%FLOCK_LINK%" "%FLOCK_SKILL%"',
                           executable=os.environ["ComSpec"],check=True,env=env)
        else:
            LINK.symlink_to(SKILL,target_is_directory=True)
    try:
        if not exists:
            cli("add","cursorflock","--",sys.executable,str(SCRIPT),"--stdio")
    except Exception:
        if created:
            unlink_owned()
        raise
    print("CursorFlock MCP 和 Skill 已就绪。请保留当前项目目录，在新会话中用 $cursorflock 调用。")


def uninstall():
    """仅移除当前项目持有的注册和链接，保留所有用户任务记录。"""
    if current():
        cli("remove","cursorflock")
    unlink_owned()
    print("已断开本项目的 Codex 接入。项目和任务记录均已保留。")


if __name__=="__main__":
    if not CMD:
        sys.exit("找不到 Codex CLI。仍可在项目内单独使用播放器和 bridge.py。")
    if sys.argv[1:] not in (["install"],["uninstall"]):
        sys.exit("请选择 install 或 uninstall")
    try:
        (install if sys.argv[1]=="install" else uninstall)()
    except (OSError,RuntimeError,ValueError,subprocess.CalledProcessError) as e:
        sys.exit(str(e))
