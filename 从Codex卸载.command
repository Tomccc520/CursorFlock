#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 仅断开本项目创建的接入，保留记录。
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
exec python3 "${0:A:h}/Tools/connect.py" uninstall
