#!/bin/bash
# Copyright Tomda (https://www.tomda.top) · UIED技术团队 (https://fsuied.com)
# 编译独立的本机应用，所有中间产物留在项目目录。
set -euo pipefail
cd "$(dirname "$0")"
if [[ -z "${DEVELOPER_DIR:-}" && -d /Applications/Xcode.app/Contents/Developer ]]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi
app="dist/CursorFlock.app"
target="$(uname -m)-apple-macosx13.0"
mkdir -p .build/Flock.iconset "$app/Contents/MacOS" "$app/Contents/Resources/web"
swiftc="$(xcrun -f swiftc)"
sdk="$(xcrun --sdk macosx --show-sdk-path)"
# 统一 Swift 语言模式、SDK 和最低系统版本。
compile_swift() {
  "$swiftc" -sdk "$sdk" -target "$target" -swift-version 5 -module-cache-path "$PWD/.build/Cache" "$@"
}
compile_swift Tools/Icon.swift -o .build/icon
.build/icon
[[ -f "$app/Contents/Resources/Flock.icns" && "$app/Contents/Resources/Flock.icns" -nt Tools/Icon.swift ]] || iconutil -c icns .build/Flock.iconset -o "$app/Contents/Resources/Flock.icns"
compile_swift -O Sources/*.swift -o "$app/Contents/MacOS/CursorFlock"
cp Resources/Info.plist "$app/Contents/"
cp Resources/IllustratorReplay.jsx "$app/Contents/Resources/"
cp Resources/{Photoshop,Illustrator}.{jsx,applescript} "$app/Contents/Resources/"
cp -R web/. "$app/Contents/Resources/web/"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
echo "已生成 $app"
