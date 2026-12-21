# desktop-platform

基于 **Electron 微内核 + `WebContentsView` + `plugin://` 自定义协议 + Tauri 2 自定义安装器** 的可拔插式桌面应用平台。支持使用 **Vue 3 / React 18** 等异构前端框架独立开发插件，并实现进程级隔离、权限受控与 `.zip` 热拔插。

---

## 核心特性

* **异构插件隔离**：每个活跃插件运行在独立的 `WebContentsView` 渲染进程与 `persist:plugin-<id>` 存储分区中，Vue 3、React 18 共存互不干扰。
* **`plugin://` 安全协议**：消除 `file://` 路径与 CORS 限制，支持按插件独立 Origin 访问静态资源，并内置路径穿越防护。
* **受控能力桥接（Capability Guard）**：插件通过 `@desktop-platform/plugin-sdk` 调用宿主原生能力，主进程依据 `webContents.id` 强绑定、协议 Origin、`manifest.json` 权限声明与一次性路径授权（`fs.writeFile`）进行 5 重拦截校验。
* **三环境与插件按需热调试**：通过 `.env.{development,staging,production}` 区分开发、测试、生产三环境；开发/测试态允许按插件 `manifest.devServer` 按需直连本地 Vite 热调试，生产态强制锁定 `plugin://` 静态产物。
* **现代构建编排**：基座采用 `electron-vite`（主进程热重启 + 渲染进程 HMR + 沙箱 Preload 独立单文件打包），Monorepo 顶层由 `Turborepo` 自动拓扑编排与增量缓存。
* **贡献点与懒加载**：通过 `manifest.json` 的 `contributes.menus` 声明全局入口，未点击时不创建插件进程；闲置超过 10 分钟自动回收。
* **热拔插支持**：支持导入 `.zip` 插件包即时安装、启用/停用与卸载，无需重启基座。
* **高可自定义安装器**：Windows 端基于 Tauri 2（Rust + WebView2）+ Vue 3 实现轻量无边框安装向导（支持预置插件勾选与失败自动回滚）；macOS 端提供定制 DMG 脚本与 App 内 Onboarding 引导层。

---

## 目录结构

```text
desktop-platform/
├── turbo.json                      # Turborepo 拓扑依赖与构建缓存编排
├── assets/                         # 全仓公共静态资源（跨端图标 .icns/.ico/.png & macOS DMG 背景）
├── docs/                           # 架构设计与代码梳理文档
├── packages/
│   ├── shared-protocol/            # @desktop-platform/shared-protocol：Manifest 契约、能力映射表与 IPC 常量
│   └── plugin-sdk/                 # @desktop-platform/plugin-sdk：插件统一 SDK（语义化命名空间 + 浏览器 Mock）
├── apps/
│   ├── host-app/                   # @desktop-platform/host-app：Electron 基座（electron-vite + Vue 3，产物在 out/）
│   ├── installer-win/              # @desktop-platform/installer-win：Windows 自定义安装器 (Tauri 2 + Vue 3)
│   └── installer-mac/              # macOS 定制 DMG 打包脚本
├── plugins/
│   ├── plugin-analytics/           # @desktop-platform/plugin-analytics：数据分析插件 (Vue 3，含报表 CSV 导出闭环)
│   └── plugin-ai-assistant/        # @desktop-platform/plugin-ai-assistant：AI 助手插件 (React 18)
├── dist-plugins/                   # 插件统一构建产物（已 gitignore）
│   ├── unpacked/                   # 解压版插件（开发态基座自动加载）
│   └── zips/                       # 标准 .zip 插件包（热安装/分发）
└── scripts/
    └── pack-plugin.mjs             # 插件构建产物统一扫描与按需归档脚本
```

---

## 快速开始

### 环境要求
* Node.js >= 20
* pnpm >= 9
* （仅构建 Windows 安装器需要）Rust 工具链 + MSVC Build Tools

### 安装依赖与全量构建
```bash
pnpm install
pnpm build              # Turborepo 并行增量构建全仓并自动扫描归档插件
pnpm build:host:staging # 构建测试环境基座包（允许 manifest.devServer 调试）
pnpm typecheck          # 全仓 TypeScript 类型检查
```

### 本地开发与启动 Electron 基座
```bash
# 热更新开发模式（electron-vite：主进程热重启 + 基座 Vue HMR）
pnpm dev

# 直接启动已构建产物（验收 production / staging 构建结果）
pnpm start
```
> 若当前终端存在 `ELECTRON_RUN_AS_NODE=1` 环境变量，请使用：
> `env -u ELECTRON_RUN_AS_NODE pnpm start`

启动后：
1. 点击左侧边栏的 **「智能对话」「提示词库」「数据看板」「报表导出」** 即可按需拉起对应的 React 18 / Vue 3 插件视图。
2. 点击右上角 **「+ 导入 .zip 插件」**，可选择 `dist-plugins/zips/` 下的 `.zip` 包测试热安装。

---

## 安装器构建

### Windows 自定义安装器（需在 Windows 环境执行）
```bash
# 仅预览安装器前端界面（支持任意系统浏览器模式预览）
pnpm --filter @desktop-platform/installer-win dev

# 打包原生 .exe 安装器（需 Windows + Rust）
pnpm --filter @desktop-platform/installer-win tauri:build
```

### macOS 定制 DMG
参考 [apps/installer-mac/README.md](./apps/installer-mac/README.md) 与 [apps/installer-mac/build-dmg.sh](./apps/installer-mac/build-dmg.sh)。

---

## 延伸文档

* [架构设计总览](./docs/Electron插件化桌面应用与自定义安装器架构设计.md)
* [详细结构设计与代码梳理流程](./docs/desktop-platform结构设计与代码梳理流程.md)
