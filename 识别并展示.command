#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 双击识别示例海报，传入图片时支持带空格的路径和中文文件名。
set -eu
root="${0:A:h}"
image="${1:-$root/examples/orange.jpg}"
if [[ ! -f "$image" ]]; then
  printf '找不到图片 %s\n' "$image" >&2
  exit 1
fi
if [[ ! -d "$root/dist/CursorFlock.app" ]]; then
  "$root/build.sh"
fi
open -n -a "$root/dist/CursorFlock.app" --args --analyze "${image:A}"
