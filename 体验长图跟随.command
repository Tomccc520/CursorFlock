#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 独立打开五屏详情页示例，也支持从终端传入本地长图。
set -eu
image=""
if (( $# )); then image="${1:A}"; fi
cd "${0:A:h}"
if [[ ! -d dist/CursorFlock.app ]]; then ./build.sh; fi
if [[ -n "$image" ]]; then
  open -n -a "$PWD/dist/CursorFlock.app" "$image"
else
  open -n "$PWD/dist/CursorFlock.app" --args --long-demo
fi
