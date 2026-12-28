#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 双击后把模拟回调写入项目内的独立记录，并唤起 Mac 播放器。
set -eu
cd "$(dirname "$0")"
if [[ ! -d dist/CursorFlock.app ]]; then
  ./build.sh
fi
python3 examples/workflow.py
