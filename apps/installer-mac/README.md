# macOS 定制 DMG 说明

1. 主打包链路已收敛至根目录命令 `pnpm dist:mac`（通过 `apps/host-app/electron-builder.yml` 自动使用公共 Retina 背景图 `assets/dmg/dmg-background.png` / `@2x.png` 与 `assets/icons/icon.icns` 生成 DMG）。
2. 如需使用 `create-dmg` 手动微调 DMG 窗口布局，可安装 `brew install create-dmg` 后在当前目录执行 `./build-dmg.sh`。
3. 首次启动后的插件初始化与引导由 `host-app` 内置的 `OnboardingModal` 统一承接。
