#!/bin/zsh
# @copyright Tomda (https://www.tomda.top)
# @copyright UIED技术团队 (https://fsuied.com)
# @author UIED技术团队
# @createDate 2026-12-28
# 复用 CAD 入口，保留相机示例。旧开发包没有文字支持时重新构建播放器。
set -eu
cd "${0:A:h}"
if [[ ! -f dist/CursorFlock.app/Contents/Resources/web/dxf.js ]] || ! cmp -s web/dxf.js dist/CursorFlock.app/Contents/Resources/web/dxf.js; then ./build.sh; fi
exec ./体验CAD回放.command "$PWD/examples/apartment.dxf"
