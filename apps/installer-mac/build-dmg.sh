#!/usr/bin/env bash
# @file macOS 高定制 DMG 打包脚本
# @description 调用 create-dmg 将 PluginPlatform.app 打包为带窗口尺寸、图标坐标与 /Applications 拖拽指引的 DMG 安装包。

set -euo pipefail

# macOS 高定制 DMG 打包脚本（需先安装 create-dmg: brew install create-dmg）
APP_PATH="../host-app/release/mac-arm64/PluginPlatform.app"
OUT_DMG="../host-app/release/PluginPlatform-macOS.dmg"

if [ ! -d "$APP_PATH" ]; then
  echo "请先在 apps/host-app 执行 electron-builder --mac 生成 .app"
  exit 1
fi

create-dmg \
  --volname "PluginPlatform" \
  --volicon "../../assets/icons/icon.icns" \
  --background "../../assets/dmg/dmg-background.png" \
  --window-pos 200 120 \
  --window-size 660 400 \
  --icon-size 100 \
  --icon "PluginPlatform.app" 180 200 \
  --hide-extension "PluginPlatform.app" \
  --app-drop-link 480 200 \
  "$OUT_DMG" \
  "$APP_PATH"
