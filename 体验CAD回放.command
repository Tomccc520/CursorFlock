#!/bin/zsh
# @copyright Tomda (https://www.tomda.top)
# @copyright UIED技术团队 (https://fsuied.com)
# @author UIED技术团队
# @createDate 2026-12-28
# 在本机预览开发版 CAD 回放，默认只读取随附的相机正视图。
set -eu
drawing="${1:-${0:A:h}/examples/camera.dxf}"
drawing="${drawing:a}"
cd "${0:A:h}"
if [[ ! -f dist/CursorFlock.app/Contents/Resources/web/dxf.js ]]; then ./build.sh; fi
open -n "$PWD/dist/CursorFlock.app" --args --record "$drawing" --cursors 34 --collaboration --player
