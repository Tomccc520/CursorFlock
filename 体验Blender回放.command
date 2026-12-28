#!/bin/zsh
# @copyright Tomda (https://www.tomda.top)
# @copyright UIED技术团队 (https://fsuied.com)
# @author UIED技术团队
# @createDate 2026-12-28
# 独立运行，支持传入本地 .blend 路径。
exec python3 "${0:A:h}/Tools/preview_blender.py" "$@"
