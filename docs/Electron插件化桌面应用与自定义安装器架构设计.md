# 可拔插式 Electron 桌面应用与高可自定义安装器架构设计

> 本文档系统性总结了基于 **Electron 微内核 + `WebContentsView` + `plugin://` 自定义协议 + Tauri/WebView2 自定义安装器** 的完整工程架构与落地规范。

---

## 一、整体工程目录结构（Monorepo 规划）

采用 `pnpm workspace` 管理基座、SDK、示例插件与自定义安装器：

```text
desktop-platform/
├── pnpm-workspace.yaml
├── package.json
├── packages/
│   ├── shared-protocol/            # @desktop-platform/shared-protocol：Manifest Schema、IPC 常量
│   └── plugin-sdk/                 # @desktop-platform/plugin-sdk：提供给 Vue/React 插件的统一 SDK & TS 类型
├── apps/
│   ├── host-app/                   # Electron 基座主工程
│   │   ├── src/
│   │   │   ├── main/               # Electron 主进程（插件管理器、协议注册、权限拦截、View 调度）
│   │   │   ├── preload/            # 两套 preload：host-preload.ts & plugin-preload.ts
│   │   │   └── renderer/           # 基座外壳 UI（侧边栏、插件市场、热拔插导入、Onboarding）
│   │   └── electron-builder.yml
│   ├── installer-win/              # Windows 高可自定义安装器（Tauri 2 + Vue 3 UI）
│   │   ├── src-tauri/              # Rust 原生安装引擎（释放压缩包、注册表、快捷方式、回滚）
│   │   └── src/                    # 安装/卸载前端页面（无边框透明窗口、插件预勾选、进度条）
│   └── installer-mac/              # macOS 定制 DMG 配置与打包脚本
└── plugins/
    ├── plugin-analytics/           # 独立 Vue 3 + Vite 数据分析插件
    └── plugin-ai-assistant/        # 独立 React 18 + Vite AI 助手插件
```

---

## 二、核心契约设计（`shared-protocol`）

基座、插件与安装器共用同一套元数据与权限契约：

### 1. `manifest.json` 规范
- `id`: 唯一标识（如 `com.acme.analytics`），同时作为 `plugin://<id>` 的 Hostname。
- `engines.host`: SemVer 兼容范围（如 `>=1.0.0`），防止插件与基座版本不匹配。
- `framework`: 标明插件技术栈（`vue3` | `react` | `vanilla`）。
- `entry`: 构建产物入口（如 `dist/index.html`）。
- `contributes.menus`: **贡献点声明**——插件对外暴露的公开入口目录（`id`、`title`、`route`、`order`）。
  - **为什么定义在 `manifest.json` 而不是插件内部？**
    1. **懒加载省内存**：基座启动时只需读取几 KB 的 `manifest.json` 即可渲染全局导航，无需启动所有插件的渲染进程；用户点击菜单时才按需创建 `WebContentsView`。
    2. **全局导航整合**：基座统一渲染侧边栏、命令面板与外部协议直达入口。
    3. **职责边界清晰**：插件内部完整的页面跳转仍由各自内部的 `vue-router` / `react-router`（Hash 模式）管理，`contributes.menus` 仅声明对外公开的直达入口。
- `permissions`: 能力权限声明（如 `fs:read:workspace`、`dialog:openFile`、`host:notification`、`storage:local`）。

---

## 三、Electron 基座核心设计（`host-app`）

### 1. 插件加载与隔离：`WebContentsView` + `plugin://` 协议
- **进程与运行时隔离**：采用 Electron 官方 `WebContentsView` 为每个活跃插件分配独立渲染进程与 `persist:plugin-<id>` 存储分区，确保 Vue 2/Vue 3/React 异构技术栈互不污染，单插件崩溃不拖垮基座。
- **自定义协议消除 `file://` 陷阱**：
  - 在 `app.whenReady()` 前通过 `protocol.registerSchemesAsPrivileged` 注册 `plugin` 为标准安全协议。
  - 在 `protocol.handle('plugin', ...)` 中解析 `plugin://<plugin-id>/<path>`，并做 `path.resolve` 前缀校验防止 `../` 路径穿越。
- **休眠回收机制**：后台定时扫描非活跃插件视图，超过闲置阈值（如 10 分钟）自动销毁 `WebContentsView` 释放内存，下次点击再按需重建。

### 2. 安全通信与权限拦截（Capability Guard）
- **禁止直接暴露 `ipcRenderer` 或开启 `nodeIntegration`**。
- 插件通过统一的 `plugin-preload.ts` 注入 `window.__APP_SDK__`（包含 `invoke`、`onEvent`、`postToHost`）。
- 主进程 `ipcMain.handle('plugin:bridge', ...)` 通过 `event.sender.getURL()` 反查真实插件 ID（不信任插件自报身份），校验 `manifest.json` 中是否声明对应权限后再执行原生能力。
- 高频数据通信可通过 `MessageChannelMain` 在基座与插件渲染进程间建立点对点直连端口。

---

## 四、Vue / React 插件接入规范（`plugin-sdk`）

1. **SDK 统一封装**：提供 `@desktop-platform/plugin-sdk`，自动探测 `window.__APP_SDK__`，在独立浏览器开发环境下自动降级为 `BrowserMockSDK`，支持插件脱离 Electron 独立调试。
2. **构建配置要点**：
   - Vite 配置 `base: './'`，保证静态资源在 `plugin://<id>/` 下正确加载。
   - 路由采用 Hash 模式（`createWebHashHistory` / `HashRouter`），确保基座直达 `plugin://<id>/#/dashboard` 不出现 404。
   - 打包时将 `manifest.json` 与 `dist/` 一并归档为 `.zip` 插件包。

---

## 五、高可自定义安装界面设计（Windows + macOS）

**核心原则**：不建议用 Electron 本身打包安装器（体积翻倍且启动慢），业界流行 **“轻量原生内核 + Web UI”** 架构。

### 1. Windows 端：Tauri 2（Rust + WebView2）+ Vue 3
- **安装器外壳仅 ~3–4 MB**，UI 使用 Vue 3 实现无边框透明窗口、品牌动画、安装路径选择、**预置插件勾选（与基座 `plugins/` 目录联动）**、分阶段实时进度条。
- **Rust 安装引擎职责**：
  1. 环境预检（磁盘空间、进程占用检测、旧版本检测）。
  2. 流式解压主程序与所选预置插件包至安装目录的 `plugins/`。
  3. 写入 Windows 注册表（`Uninstall` 卸载项指向自定义卸载界面、注册自定义 URL Protocol 如 `myapp://`）。
  4. 创建桌面/开始菜单快捷方式。
  5. **失败回滚**：记录已创建路径与注册表键，异常或取消时逆序清理。

### 2. macOS 端：高定制 DMG + App 内 Onboarding
- 使用 `electron-builder` / `create-dmg` 配置高清 `@2x` 背景图、固定图标坐标与指引箭头。
- 首次启动应用时，若检测到 `plugins/` 未初始化，在基座内展示与 Windows 安装器同风格的 **Vue 3 Onboarding 引导页**，完成插件勾选初始化与权限引导。

---

## 六、热拔插与版本更新闭环

- **基座更新**：通过 `electron-updater` 后台静默下载，退出时或提示重启安装。
- **插件热更新与热拔插（无需重启基座）**：
  1. 支持本地导入 `.zip` 插件包或在线拉取，校验 `manifest.json` 格式与 `engines.host` 兼容性。
  2. 解压到用户数据目录 `userData/plugins/<plugin-id>/<version>/`。
  3. 更新基座菜单注册表并广播刷新；卸载时先 `destroy()` 对应 `WebContentsView` 并清理目录。

---

## 七、推荐落地路线

1. **Phase 1**：搭建 Monorepo，完成 `shared-protocol` 与 `plugin-sdk`，跑通 `plugin://` 协议 + `WebContentsView` 挂载 Vue 3 与 React 18 插件。
2. **Phase 2**：实现 `Capability Guard` 权限校验、菜单贡献注册、本地 `.zip` 插件热安装/热卸载。
3. **Phase 3**：实现 `installer-win`（Tauri 2 + Vue 3）自定义安装/卸载器与 `installer-mac` DMG + Onboarding 引导闭环。
