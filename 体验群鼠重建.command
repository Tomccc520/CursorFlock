#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 打开原创海报的重建演示，允许用图片路径替换示例，不安装任何工具。
set -eu
image=""
if (( $# )); then image="${1:A}"; fi
cd "${0:A:h}"
if [[ ! -d dist/CursorFlock.app ]]; then ./build.sh; fi
if [[ -n "$image" ]]; then
  open -a "$PWD/dist/CursorFlock.app" "$image"
else
  open -n "$PWD/dist/CursorFlock.app"
fi
