# macOS 定制 DMG 说明

1. 准备 `@2x` 高清背景图放置于 `assets/dmg-background.png`（推荐尺寸 `1320x800`，对应逻辑窗口 `660x400`）。
2. 通过 `apps/host-app/electron-builder.yml` 中的 `dmg` 配置或执行 `./build-dmg.sh` 生成带拖拽指引的定制 DMG。
3. 首次启动后的插件初始化与权限引导由 `host-app` 内置的 Onboarding 引导层统一承接。
