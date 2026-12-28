#!/bin/zsh
# @copyright Tomda (https://www.tomda.top)
# @copyright UIED技术团队 (https://fsuied.com)
# @author UIED技术团队
# @createDate 2026-12-28
# 在新进程打开本地时间清单，不安装服务，不启动剪辑软件。
set -eu
sourceFile=""
if (( $# )); then sourceFile="$1"; [[ "$1" == /* ]] || sourceFile="$PWD/$1"; fi
cd "$(dirname "$0")"
if [[ ! -f dist/CursorFlock.app/Contents/Resources/web/cut.js ]]; then ./build.sh; fi
if [[ -z "$sourceFile" ]]; then sourceFile="$PWD/examples/editor.flockcut.json"; fi
open -n "$PWD/dist/CursorFlock.app" --args --record "$sourceFile" --cursors 48 --collaboration
