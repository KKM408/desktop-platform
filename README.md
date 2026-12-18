# desktop-platform

基于 **Electron 微内核 + `WebContentsView` + `plugin://` 自定义协议 + Tauri 2 自定义安装器** 的可拔插式桌面应用平台。支持使用 **Vue 3 / React 18** 等异构前端框架独立开发插件，并实现进程级隔离、权限受控与 `.zip` 热拔插。

---

## 核心特性

* **异构插件隔离**：每个活跃插件运行在独立的 `WebContentsView` 渲染进程与 `persist:plugin-<id>` 存储分区中，Vue 3、React 18 共存互不干扰。
* **`plugin://` 安全协议**：消除 `file://` 路径与 CORS 限制，支持按插件独立 Origin 访问静态资源，并内置路径穿越防护。
* **受控能力桥接（Capability Guard）**：插件通过 `@desktop-platform/plugin-sdk` 调用宿主原生能力，主进程依据 `event.sender` 真实身份与 `manifest.json` 权限声明进行拦截校验。
* **贡献点与懒加载**：通过 `manifest.json` 的 `contributes.menus` 声明全局入口，未点击时不创建插件进程；闲置超过 10 分钟自动回收。
* **热拔插支持**：支持导入 `.zip` 插件包即时安装、启用/停用与卸载，无需重启基座。
* **高可自定义安装器**：Windows 端基于 Tauri 2（Rust + WebView2）+ Vue 3 实现轻量无边框安装向导（支持预置插件勾选与失败自动回滚）；macOS 端提供定制 DMG 脚本与 App 内 Onboarding 引导层。

---

## 目录结构

```text
desktop-platform/
├── docs/                           # 架构设计与代码梳理文档
├── packages/
│   ├── shared-protocol/            # @desktop-platform/shared-protocol：Manifest 契约与 IPC 常量
│   └── plugin-sdk/                 # @desktop-platform/plugin-sdk：插件统一 SDK（含浏览器 Mock）
├── apps/
│   ├── host-app/                   # @desktop-platform/host-app：Electron 基座主程序与外壳 UI
│   ├── installer-win/              # @desktop-platform/installer-win：Windows 自定义安装器 (Tauri 2 + Vue 3)
│   └── installer-mac/              # macOS 定制 DMG 打包脚本
├── plugins/
│   ├── plugin-analytics/           # @desktop-platform/plugin-analytics：数据分析插件 (Vue 3)
│   └── plugin-ai-assistant/        # @desktop-platform/plugin-ai-assistant：AI 助手插件 (React 18)
├── dist-plugins/                   # 插件统一构建产物（已 gitignore）
│   ├── unpacked/                   # 解压版插件（开发态基座自动加载）
│   └── zips/                       # 标准 .zip 插件包（热安装/分发）
└── scripts/
    └── pack-plugin.mjs             # 插件构建后自动归档脚本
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
pnpm build
```

### 启动 Electron 基座
```bash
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
