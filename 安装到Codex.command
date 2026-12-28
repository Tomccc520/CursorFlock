#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 只在手动双击此入口时注册 CursorFlock。
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
exec python3 "${0:A:h}/Tools/connect.py" install
