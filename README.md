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
    ├── clean.mjs                   # 全仓构建产物一键清理脚本
    ├── dist-win.mjs                # Windows 单文件自定义安装器一键编排脚本
    ├── ensure-dev-plugins.mjs      # 开发态插件源码哈希比对与按需增量补齐守卫
    ├── ensure-electron.mjs         # Electron 受控镜像下载与系统原生解压脚本（替代黑盒 postinstall）
    ├── pack-plugin.mjs             # 插件构建产物统一扫描与按需归档脚本
    ├── plugin-hash.mjs             # 插件源码与上游 SDK 内容哈希计算模块
    └── prepare-win-payload.mjs     # Windows Tauri 单文件安装器载荷归集脚本
```

---

## 命令说明速查

根目录 [package.json](./package.json) 统一收口全仓开发、构建、发版与校验入口（公共依赖由 [pnpm-workspace.yaml](./pnpm-workspace.yaml) `catalog:` 统一锁定，构建任务由 `Turborepo` 自动按依赖拓扑并行编排与增量缓存）：

| 命令 | 加载环境 | 实际作用 | 适用场景 |
| :--- | :--- | :--- | :--- |
| `pnpm dev` | `.env.development` | 增量构建 `packages/*` 并按内容哈希自动补齐缺失或过期的内置插件，随后启动 `electron-vite dev` 打开基座窗口 | 首次启动、日常开发基座或联调本地插件 |
| `pnpm preview` | 沿用上次构建产物 | 不编译、不起 Vite，直接用 Electron 启动 `apps/host-app/out/` 中的已构建成品 | 本地验收 `build` 或 `build:staging` 后的打包成品 |
| `pnpm build` | `.env.production` | 全仓并行增量构建 `packages/*` + `plugins/*` + 生产版 `host-app`，并自动扫描归档全部插件到 `dist-plugins/` | 首次拉取项目初始化、正式发版前全量构建 |
| `pnpm build:staging` | `.env.staging` | 构建**测试环境**基座产物（固化 `MAIN_VITE_APP_ENV=staging`，允许按插件 `manifest.devServer` 调试） | 打测试环境安装包，供插件团队在已安装客户端中热调试 |
| `pnpm build:plugins` | — | 编译 `plugins/*` 全部插件，并由 `scripts/pack-plugin.mjs` 统一归档至 `dist-plugins/{unpacked,zips}/` | 修改插件代码后刷新全部内置插件产物 |
| `pnpm dist:mac` | `.env.production` | 全量生产构建并调用 `electron-builder --mac` 生成 macOS `.app` 与浅色 Retina 定制 `.dmg`（输出至 `apps/host-app/release/`） | 打正式版 macOS 可安装客户端 |
| `pnpm dist:mac:staging` | `.env.staging` | 构建测试版基座与插件并打 macOS 测试 `.dmg`（允许在已安装客户端中按插件 `manifest.devServer` 调试） | 打测试版 macOS 客户端发给插件开发者联调 |
| `pnpm dist:win` | `.env.production` | 一键串行完成 Windows 基座构建 → 载荷归集 → Tauri 2 编译，产出无套娃单文件 `PluginPlatform-Setup.exe` | 在 Windows（含 Rust）一键打正式版单文件安装器 |
| `pnpm dist:win:host` | `.env.production` | 仅产出 Electron Windows 主程序目录 `apps/host-app/release/win-unpacked/`（不触发 Tauri 编译） | 仅调试或单测 Windows Electron 基座产物 |
| `pnpm typecheck` | — | 全仓 6 个子包（共享包 + 基座 + 安装器 + Vue/React 插件）TypeScript 静态类型检查 | 提交代码前做全量类型校验 |
| `pnpm clean` | — | 清理全仓 `dist/`、`out/`、`release/`、`dist-plugins/`、`.turbo/` 与安装器临时载荷 | 排查构建缓存串台或重置构建目录 |

> 如需单独归档某一个插件（跳过编译），可直接运行：`node scripts/pack-plugin.mjs plugin-analytics`。

---

## 快速开始与各场景运行指南

### 环境要求
* Node.js >= 20（推荐使用根目录 [.nvmrc](./.nvmrc) 锁定的 **Node 22 LTS**）
* pnpm >= 10（`pnpm install` 已禁用 Electron 黑盒 `postinstall`，改由 [ensure-electron.mjs](./scripts/ensure-electron.mjs) 自动走国内高速镜像 + 缓存复用 + 系统原生解压；纯前端场景可通过 `ELECTRON_SKIP_BINARY_DOWNLOAD=1` 跳过）
* （仅构建 Windows `.exe` 安装器需要）Rust 工具链 + MSVC Build Tools

### 1. 首次运行（克隆仓库后一步启动）
`pnpm dev` 已内置 [ensure-dev-plugins.mjs](./scripts/ensure-dev-plugins.mjs) 源码哈希守卫：首次启动（或 `pnpm clean` / `git pull` 插件更新后）会自动增量补齐缺失或过期的内置插件；日常无改动时毫秒级跳过，直接拉起基座：

```bash
# 1) 安装全仓依赖（自动触发 ensure-electron.mjs 走国内镜像完成 Electron 就绪）
pnpm install

# 2) 直接启动开发模式（自动增量补齐内置插件并打开基座）
pnpm dev
```
> 若当前终端存在 `ELECTRON_RUN_AS_NODE=1` 环境变量，请使用 `env -u ELECTRON_RUN_AS_NODE pnpm preview`。

启动后：
1. 点击左侧边栏的 **「智能对话」「提示词库」「数据看板」「报表导出」** 即可按需拉起对应的 React 18 / Vue 3 插件视图。
2. 点击右上角 **「+ 导入 .zip 插件」**，可选择 `dist-plugins/zips/` 下的 `.zip` 包测试热安装。

---

### 2. 开发环境运行与单插件热调试（`development`）

* **场景 A：仅开发基座（`apps/host-app`）**
  ```bash
  pnpm dev
  ```
  * 基座主进程（`src/main/`）改代码自动热重启 Electron；基座 Vue UI（`src/renderer/`）实时 HMR。
  * 所有插件默认按需读取 `dist-plugins/unpacked/` 静态产物，不启动额外插件进程。

* **场景 B：在基座内热调试指定插件（真 HMR + 真实宿主 `dialog/fs/notify` 能力）**
  1. 在新终端启动目标插件的开发服务（按需只起你正在改的那 1~2 个插件）：
     ```bash
     pnpm --filter @desktop-platform/plugin-analytics exec vite --port 5174
     ```
  2. 在该插件的 `manifest.json`（位于 `dist-plugins/unpacked/com.acme.analytics/manifest.json`，或改 `plugins/plugin-analytics/manifest.json` 后执行 `node scripts/pack-plugin.mjs plugin-analytics` 同步）中添加：
     ```json
     "devServer": {
       "enabled": true,
       "url": "http://localhost:5174"
     }
     ```
     > 安全限制：`devServer.url` 仅允许 `http(s)://localhost:<port>` 或 `http(s)://127.0.0.1:<port>`，外网地址会被自动忽略。
  3. 执行 `pnpm dev`，点击左侧「数据看板 / 报表导出」即可直连 `http://localhost:5174` 进行毫秒级 HMR 联调。

* **场景 C：脱离 Electron 在普通浏览器独立开发插件**
  ```bash
  pnpm --filter @desktop-platform/plugin-analytics dev
  ```
  `@desktop-platform/plugin-sdk` 会自动降级为 `BrowserMockBridge`（报表导出自动触发浏览器文件下载）。

---

### 3. 打包后运行与测试 / 生产环境调试（`staging` vs `production`）

基座通过 `apps/host-app/.env.{development,staging,production}` 区分三套环境，编译期静态注入至主进程 [env.ts](./apps/host-app/src/main/env.ts)：

| 环境 | 对应配置文件 | 触发命令 | 是否允许 `manifest.devServer` |
| :--- | :--- | :--- | :--- |
| 本地开发 | `apps/host-app/.env.development` | `pnpm dev` | ✅ 允许（仅 `localhost` / `127.0.0.1`） |
| 测试打包 | `apps/host-app/.env.staging` | `pnpm build:staging` | ✅ 允许（供已安装测试客户端按需调试单插件） |
| 正式生产 | `apps/host-app/.env.production` | `pnpm build` | ❌ **强制禁止**（忽略所有 `devServer`，锁定 `plugin://` 静态产物） |

* **测试打包环境调试（`staging`）**：
  ```bash
  # 构建测试环境基座（不走 Vite Dev Server，但保留 manifest.devServer 调试能力）
  pnpm build:staging

  # 启动已构建的测试基座产物进行验收/插件联调
  pnpm preview
  ```
  > 正式打成测试客户端（`.app` / `.exe`）分发给插件团队后，插件开发者无需拉取基座源码，直接修改本机已安装插件目录中的 `manifest.json`（开启 `devServer` 指向本地 Vite 端口）即可在测试客户端内热调试单个插件。

* **正式生产环境验收（`production`）**：
  ```bash
  # 正式构建（插件打包传入 APP_ENV=production 时，.zip 内 manifest.json 自动剥离 devServer 字段）
  APP_ENV=production pnpm build

  # 启动正式构建产物验收（强制加载 plugin:// 静态资源，不存在任何调试入口）
  pnpm preview
  ```

---

## 安装器构建

### Windows 自定义安装器（需在 Windows 环境执行）
```bash
# 仅预览安装器前端界面（支持任意系统浏览器模式预览）
pnpm --filter @desktop-platform/installer-win dev

# 一键打包单文件自定义 PluginPlatform-Setup.exe（需 Windows + Rust；--no-bundle 无外层套娃）
pnpm dist:win
```

### macOS 定制 DMG 安装包
```bash
# 一键生成正式版 macOS .app 与定制背景 .dmg（输出在 apps/host-app/release/）
pnpm dist:mac

# 一键生成测试版 macOS .dmg（支持已安装客户端按 manifest.devServer 调试单插件）
pnpm dist:mac:staging
```
> 若需手动二次微调 DMG 布局，也可参考 [apps/installer-mac/README.md](./apps/installer-mac/README.md) 与 [apps/installer-mac/build-dmg.sh](./apps/installer-mac/build-dmg.sh)。

---

## 延伸文档

* [架构设计总览](./docs/Electron插件化桌面应用与自定义安装器架构设计.md)
* [详细结构设计与代码梳理流程](./docs/desktop-platform结构设计与代码梳理流程.md)
