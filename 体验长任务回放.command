#!/bin/zsh
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 打开预先构造的 20 分钟模拟记录，源码包中缺少记录时先在本机生成。
set -eu
cd "${0:A:h}"
if [[ ! -d dist/CursorFlock.app ]]; then ./build.sh; fi
if [[ ! -f dist/20分钟模拟任务.jsonl ]]; then
  python3 examples/long_task.py dist/20分钟模拟任务.jsonl
fi
open -a "$PWD/dist/CursorFlock.app" "$PWD/dist/20分钟模拟任务.jsonl"
