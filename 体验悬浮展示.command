#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 后台打开悬浮设置，直接使用五屏分层示例，也可从终端传入任务记录。
set -eu
record=""
if (( $# )); then record="${1:A}"; fi
cd "${0:A:h}"
if [[ ! -d dist/CursorFlock.app ]]; then ./build.sh; fi
if [[ -n "$record" ]]; then
  open -g -n "$PWD/dist/CursorFlock.app" --args --overlay --record "$record"
else
  open -g -n "$PWD/dist/CursorFlock.app" --args --overlay --long-demo
fi
