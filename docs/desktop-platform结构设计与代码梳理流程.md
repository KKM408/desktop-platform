# desktop-platform 详细结构设计与代码梳理流程

> 本文档基于当前 `/Users/zhang/Desktop/My/desktop-platform` 的**实际可运行代码**编写，完整梳理工程结构、核心运行流程与逐文件代码实现细节。

---

## 第一部分：详细结构设计流程

### 1. Monorepo 拓扑与包依赖关系

整个工作区采用 `pnpm workspace` + `Turborepo` 管理，分为**共享契约层、插件开发 SDK 层、基座宿主层（`electron-vite`）、独立插件示例层、自定义安装器层**五大部分：

```mermaid
flowchart LR
    SP["@desktop-platform/shared-protocol<br/>(Manifest 契约 & IPC 常量)"]
    SDK["@desktop-platform/plugin-sdk<br/>(插件统一调用 SDK)"]
    HOST["@desktop-platform/host-app<br/>(Electron 基座主程序 + 外壳 UI)"]
    VUE["@desktop-platform/plugin-analytics<br/>(数据分析插件 · Vue 3)"]
    REACT["@desktop-platform/plugin-ai-assistant<br/>(AI 助手插件 · React 18)"]
    WIN["@desktop-platform/installer-win<br/>(Tauri 2 + Vue 3 安装器)"]

    SP --> SDK
    SP --> HOST
    SDK --> VUE
    SDK --> REACT
    VUE -. "构建产出 dist-plugins/" .-> HOST
    REACT -. "构建产出 dist-plugins/" .-> HOST
    VUE -. "预置插件 zip" .-> WIN
    REACT -. "预置插件 zip" .-> WIN
```

---

### 2. 运行时进程与视图隔离模型

基座采用 Electron 35 的 `BaseWindow` + 多 `WebContentsView` 架构，实现**外壳 UI 与各插件之间的进程级、存储级、样式级完全隔离**：

```text
BaseWindow (主窗口)
├── WebContentsView #0: hostView (apps/host-app/out/renderer/index.html)
│   ├── Preload: out/preload/host-preload.js (sandbox: true, 注入 window.hostAPI)
│   └── 职责: 渲染左侧贡献菜单、顶部栏、插件中心首页、Onboarding 引导层
│
└── WebContentsView #1..N: 插件容器 (按需懒加载创建)
    ├── Plugin A (com.acme.analytics, Vue 3)
    │   ├── Origin: plugin://com.acme.analytics/#/dashboard
    │   ├── Session: persist:plugin-com.acme.analytics (独立缓存/Storage)
    │   └── Preload: plugin-preload.js (sandbox: true, 注入 window.__APP_SDK__)
    │
    └── Plugin B (com.acme.ai-assistant, React 18)
        ├── Origin: plugin://com.acme.ai-assistant/#/chat
        ├── Session: persist:plugin-com.acme.ai-assistant
        └── Preload: plugin-preload.js (sandbox: true, 注入 window.__APP_SDK__)
```

---

### 3. 核心业务流程

#### 流程 A：应用启动与插件发现流程
1. Electron 主进程启动，在 `app.whenReady()` 前调用 `registerPluginSchemePrivileges()`，将 `plugin://` 注册为标准安全特权协议。
2. `app.whenReady()` 触发 `createMainWindow()`：
   - 实例化 `PluginManager`，读取 `userData/plugin-state.json`（记录停用列表与 Onboarding 状态）。
   - 依次扫描 `builtinPluginsDir`（开发期指向 `dist-plugins/unpacked`，打包后指向 `resources/builtin-plugins`）和 `userPluginsDir`（`userData/plugins`），解析各插件的 `manifest.json` 并用 `semver` 校验 `engines.host` 版本兼容性。
3. 注册 `defaultSession` 的 `plugin://` 协议处理器与 `setupCapabilityGuard()` 权限拦截器。
4. 创建 `BaseWindow` 与 `hostView`，加载基座 UI；`App.vue` 挂载后调用 `window.hostAPI.listPlugins()` 渲染左侧菜单与插件中心卡片。

#### 流程 B：插件点击激活与 `plugin://` 资源加载流程

```mermaid
sequenceDiagram
    participant UI as 基座 UI (App.vue)
    participant Main as 主进程 (PluginViewManager)
    participant Proto as 协议处理器 (protocol.ts)
    participant Plugin as 插件视图 (WebContentsView)

    UI->>Main: setViewVisible(true) + updateBounds(rect)
    UI->>Main: activatePlugin("com.acme.analytics", "#/dashboard")
    alt 首次打开该插件
        Main->>Main: 创建 WebContentsView (partition: persist:plugin-xxx)
        Main->>Proto: registerPluginProtocolForSession(view.session)
        Main->>Plugin: loadURL("plugin://com.acme.analytics/#/dashboard")
        Plugin->>Proto: 请求 "/" 与 "./assets/index-xxx.js"
        Proto-->>Plugin: 从插件 dist/ 目录读取并返回资源
        Main->>Plugin: did-finish-load 后通过 MessageChannelMain 下发直连 port2
    else 插件视图已存在
        Main->>Plugin: setBounds + setVisible(true) + 更新 location.hash
    end
```

#### 流程 C：插件受控能力调用（Capability Guard）

```mermaid
flowchart TD
    A["Vue/React 插件调用 sdk.dialog.saveFile / sdk.fs.writeFile"] --> B["plugin-preload.ts 转发至 ipcRenderer.invoke('plugin:bridge')"]
    B --> C["主进程 capabilities/index.ts 守卫拦截"]
    C --> D["5 重校验：webContents.id 强绑定 + Origin 校验 + 启用态 + 能力白名单 + manifest.permissions"]
    D --> E{"全部校验通过?"}
    E -- 否 --> F["抛出 Security Error 拒绝执行"]
    E -- 是 --> G["分发至对应子域处理器 (dialog / fs / host / clipboard)<br/>高危 fs.writeFile 额外核销一次性路径授权"]
```

#### 流程 D：`.zip` 热拔插与生命周期闭环
- **热安装**：点击「+ 导入 .zip 插件」→ 主进程弹出文件选择框 → `PluginManager.installFromZip()` 校验压缩包内 `manifest.json` 必填字段与 `engines.host` → 解压至临时目录 `.tmp-<id>-<ts>` → 原子重命名替换 `userData/plugins/<id>` → 广播 `host:plugins:changed` 刷新左侧菜单，无需重启基座。
- **停用 / 卸载**：停用或卸载时先调用 `viewManager.destroy(pluginId)` 关闭对应 `WebContentsView` 释放渲染进程，再更新状态或删除插件目录。
- **闲置回收**：`PluginViewManager` 每 60 秒检查一次，非当前活跃且超过 10 分钟未使用的插件视图自动销毁释放内存。

---

## 第二部分：详细代码梳理流程（按模块逐文件拆解）

### 1. 共享契约层（`packages/shared-protocol`）

| 文件路径 | 核心导出与职责 |
| :--- | :--- |
| `packages/shared-protocol/src/manifest.ts` | 定义 `AppEnv`、`PluginDevServerConfig`、`Permission` 权限联合类型、`PluginMenuContribution`、`PluginManifest` 和 `InstalledPluginInfo`。 |
| `packages/shared-protocol/src/capabilities/` | 分域定义 `dialog` / `fs` / `host` 请求响应 DTO 及 `PluginCapabilityMap` 强类型能力映射表。 |
| `packages/shared-protocol/src/ipc.ts` | 定义 `IPC_CHANNELS` 通道常量表及 `BridgeRequest` 契约。 |
| `packages/shared-protocol/tsconfig.json` | 使用 `module: NodeNext` / `moduleResolution: NodeNext` 编译为 CommonJS，兼容 Electron 主进程与现代 TypeScript。 |

### 2. 插件开发 SDK（`packages/plugin-sdk`）

* **`packages/plugin-sdk/src/index.ts`**（`@desktop-platform/plugin-sdk`）：
  * 定义 `HostBridgeSDK` 接口，保留底层 `invoke` / `onEvent` / `postToHost` / `onHostMessage`，并提供强类型语义命名空间（`sdk.host` / `sdk.dialog` / `sdk.fs` / `sdk.clipboard`）。
  * `resolveRawBridge()` 自动检测 `window.__APP_SDK__`：在 Electron 基座中走真实 Preload 桥接；在独立浏览器 `vite dev` 调试时自动降级为 `src/mocks/browser-mock.ts`（含 `fs.writeFile` 浏览器 Blob 下载模拟）。

### 3. Electron 基座核心（`apps/host-app/src/main` & `preload`）

| 文件路径 | 核心类/函数 | 代码逻辑梳理 |
| :--- | :--- | :--- |
| `src/main/index.ts` | `createMainWindow()` | 1. 注册 `plugin` 特权协议，解析 `resolveAppEnv(app.isPackaged)`。<br>2. 初始化 `PluginManager`、`PluginViewManager`、`setupPluginProtocol`、`setupCapabilityGuard`。<br>3. 创建 `BaseWindow`（带公共窗口图标）与 `hostView`，委托 `src/main/ipc` 注册全部控制接口。 |
| `src/main/env.ts` | `resolveAppEnv()` / `resolvePluginDevServerUrl()` | 集中管理三环境（`development` / `staging` / `production`，由 `electron-vite` 编译期静态注入 `MAIN_VITE_APP_ENV`）及插件 `manifest.devServer` 本机 URL 安全判定；生产环境强制返回 `null`。 |
| `src/main/ipc/` | `registerIpcHandlers()` | 按「基座基础能力（`host-ipc.ts`）」与「插件管理业务（`plugin-ipc.ts`）」双域拆分注册全部 9 个基座控制 IPC。 |
| `src/main/plugin-manager.ts` | `PluginManager` | - `scanAll()` / `scanDirectory()`：扫描内置与用户目录，校验 `manifest.json` 与 `semver.satisfies`。<br>- `installFromZip()`：使用 `adm-zip` 校验并原子替换解压。<br>- `toggle()` / `uninstall()`：维护 `plugin-state.json` 并阻止卸载内置插件。 |
| `src/main/protocol.ts` | `registerPluginProtocolForSession()` | - 使用 `WeakSet<Session>` 防止同一 Session 重复注册。<br>- 以 `path.dirname(plugin.manifest.entry)`（即 `dist/`）作为 `plugin://` 根路径，`url.pathname === '/'` 时映射到入口 HTML，其余请求映射到对应静态资源。<br>- 校验 `targetPath.startsWith(pluginRoot + path.sep)` 防止 `../` 路径穿越。 |
| `src/main/view-manager.ts` | `PluginViewManager` | - 维护 `webContents.id -> pluginId` 强绑定映射（`destroy` 与 `destroyed` 事件双路径清理）。<br>- `activate(pluginId, route)`：隐藏旧插件 View；首次激活时创建独立沙箱 `WebContentsView` 并按环境决定加载 `plugin://` 或本机 `devServer` URL。<br>- `setupDirectChannel()` & `recycleIdleViews()`：建立 `MessageChannelMain` 直连并回收 10 分钟闲置视图。 |
| `src/main/capabilities/` | `setupCapabilityGuard()` | 统一守卫 `plugin:bridge`（5 道防线）并按注册表分发至 `host` / `dialog` / `fs` / `clipboard` 子域处理器；`path-grant.ts` 为 `dialog.saveFile -> fs.writeFile` 提供一次性用户确认路径授权。 |
| `src/preload/host-preload.ts` | `window.hostAPI` | 通过 `contextBridge` 暴露基座外壳所需的插件管理、视图坐标与 Onboarding 接口。 |
| `src/preload/plugin-preload.ts` | `window.__APP_SDK__` | 通过 `contextBridge` 暴露插件所需的受控 `invoke`、事件监听与 `MessagePort` 直连收发。 |
| `apps/host-app/electron.vite.config.ts` | `electron-vite` 三进程配置 | **关键工程设计**：统一构建 `out/main`、`out/preload`（启用 `isolatedEntries: true` + `externalizeDeps: false`，内联 `@desktop-platform/shared-protocol` 生成独立沙箱单文件）与 `out/renderer`，并原生读取 `.env.{development,staging,production}`。 |

### 4. 基座外壳 UI（`apps/host-app/src/renderer/`）

* **分层结构**：`App.vue`（根布局装配）、`composables/usePluginHost.ts`（封装 `window.hostAPI` 调用、`ResizeObserver` 坐标同步与卸载清理）、`components/{HostSidebar,PluginCard,OnboardingModal}.vue`（侧边栏、插件卡片、首次启动引导）、`styles/main.css`（全局基础样式）。
* **视图协同**：切回插件中心或展示 Onboarding 时调用 `setViewVisible(false)` 隐藏上层 `WebContentsView`；点击插件菜单时同步 `contentSlotRef` 精确坐标并调用 `activatePlugin(pluginId, route)`。

### 5. 业务独立插件（`plugins/` & `scripts/pack-plugin.mjs`）

* **`plugins/plugin-analytics`**（`com.acme.analytics`，Vue 3）：
  * `src/services/report-export.ts` 编排 `sdk.dialog.saveFile -> sdk.fs.writeFile -> sdk.host.notify` 实现报表 CSV 本地导出闭环。
  * `src/App.vue` 处理 `#/dashboard` 与 `#/export` 内部路由。
* **`plugins/plugin-ai-assistant`**（`com.acme.ai-assistant`，React 18）：
  * `src/App.tsx` 处理 `#/chat` 与 `#/prompts` 内部路由，调用受控剪贴板写入能力。
* **`scripts/pack-plugin.mjs`**：
  * 插件自身只需纯净的 `"build": "vite build"`；根目录 `pnpm build:plugins`（或按需直接运行 `node scripts/pack-plugin.mjs <name>`）统一扫描 `plugins/` 产物，输出至 `dist-plugins/unpacked/` 与 `dist-plugins/zips/`，生产构建（`APP_ENV=production`）自动剥离 `.zip` 中的 `devServer` 字段。

### 6. 自定义安装器与基座的完整衔接关系（`apps/installer-win` ↔ `apps/host-app`）

安装器与基座是**「独立安装外壳（Bootstrapper）」与「被部署载荷（Payload）」**的关系：安装期间由轻量 Tauri 安装器释放 Electron 主程序与所选插件，安装结束后交棒拉起 `PluginPlatform.exe` 并自我退出；日常运行时基座与 Tauri 零耦合。

```mermaid
flowchart LR
    DIST["pnpm dist:win<br/>apps/host-app/release/win-unpacked/"] --> STAGE["scripts/prepare-win-payload.mjs"]
    ZIPS["dist-plugins/zips/*.zip"] --> STAGE
    STAGE --> PAYLOAD["apps/installer-win/src-tauri/payload/<br/>host-app.zip + plugins/*.zip"]
    PAYLOAD --> TAURI["Tauri 单文件安装器 (PluginPlatform-Setup.exe)<br/>build.rs + include_bytes! 编译期内嵌，--no-bundle 无套娃"]
    TAURI -- "1. extract_zip_bytes(EMBEDDED_HOST_ZIP)" --> TARGET["<installDir>/PluginPlatform.exe"]
    TAURI -- "2. 仅解压所选 EMBEDDED_PLUGINS" --> BUILTIN["<installDir>/resources/builtin-plugins/<id>/"]
    TAURI -- "3. Command::new(PluginPlatform.exe).spawn()" --> HOST["Electron 基座首次启动<br/>扫描 process.resourcesPath/builtin-plugins"]
    BUILTIN -. "路径 100% 对齐" .-> HOST
```

* **Windows 安装器（`apps/installer-win`）逐文件职责**：
  * `src-tauri/tauri.conf.json`：配置 `780×500` 无边框透明居中窗口（`decorations: false`, `transparent: true`）与跨端图标，配合 `tauri build --no-bundle` 产出无外层 NSIS/MSI 套娃的单文件安装器。
  * `src-tauri/build.rs`：扫描 `src-tauri/payload/host-app.zip` 与 `plugins/*.zip`，在 `OUT_DIR` 自动生成 `embedded_payload.rs`，通过 `include_bytes!` 编译期将载荷直接编入单文件 `.exe`（`release` 构建缺载荷直接失败拦截，`debug` 允许空载荷开发 UI）。
  * `src/`（精密双栏 Vue 3 向导）：`styles/tokens.css`（设计 Token）、`composables/useInstaller.ts`（4 阶段状态机 + Tauri `invoke`/`listen`/`getCurrentWindow` 桥接 + 浏览器模拟）、`components/{TitleBar,BrandRail,WelcomeStep,InstallingStep,ResultStep,LicenseModal}.vue`。
  * `src-tauri/src/main.rs`：
    * `validate_install_dir` / `validate_plugin_id`：拦截空路径、磁盘根目录与非法插件 ID，并在落盘前预检所有勾选插件是否已内嵌。
    * `extract_zip_bytes`：基于 `io::Cursor<&[u8]>` + `zip::ZipArchive` + `entry.enclosed_name()` 直接从二进制只读段内存安全解压（无临时文件、防 Zip Slip），释放 `EMBEDDED_HOST_ZIP` 至 `<installDir>`，并按 `selected_plugins` 释放插件至 `<installDir>/resources/builtin-plugins/<plugin_id>/`。
    * `RollbackGuard`：RAII 事务守卫，仅追踪本次安装新建的目录，中途失败自动逆序清理且绝不误删用户已有目录。
    * `winreg` + `mslnk`：写入 `HKCU\...\Uninstall\PluginPlatform` 卸载注册表项与桌面 `PluginPlatform.lnk` 快捷方式。
    * `launch_installed_app`：通过 `Command::new("<installDir>\\PluginPlatform.exe").spawn()` 交棒拉起 Electron 基座。
  * `scripts/prepare-win-payload.mjs` & `.github/workflows/release.yml`：负责把 `win-unpacked/` 压缩为 `host-app.zip` 并按 `<pluginId>.zip` 归集插件包，云端 `windows-latest` 自动完成 `dist:win -> prepare-win-payload -> tauri:build (--no-bundle)` 并产出唯一单文件 `PluginPlatform-Setup.exe`。
* **macOS 定制打包（`apps/installer-mac` & `apps/host-app/electron-builder.yml`）**：
  * `electron-builder.yml` 仅在 `mac:` 下将全量 `dist-plugins/unpacked` 打入 `builtin-plugins`（Windows 侧留空交给 Tauri 安装器按勾选释放）；结合 `assets/dmg/dmg-background{@2x}.png` 与 `pnpm dist:mac` 生成定制背景 `.dmg`；首次启动由基座内 `OnboardingModal.vue` 承接引导体验。

---

## 第三部分：常用构建与运行命令速查

```bash
cd /Users/zhang/Desktop/My/desktop-platform

# 1. 全量编译（Turborepo 拓扑增量构建 + 自动扫描归档插件）
pnpm build

# 2. 启动开发热更新模式（electron-vite：主进程热重启 + 基座 Vue HMR）
pnpm dev

# 3. 直接预览已构建产物 / 构建测试环境基座包 / 全仓类型检查
pnpm preview
pnpm build:staging
pnpm typecheck

# 4. 打包桌面可安装产物（macOS DMG / Windows 主程序目录）
pnpm dist:mac
pnpm dist:mac:staging
pnpm dist:win

# 5. 按需归档单个插件（适配多插件场景）
node scripts/pack-plugin.mjs plugin-analytics

# 6. 单独预览 Windows 安装器前端界面（浏览器模式，支持正常/失败回滚模拟）
pnpm --filter @desktop-platform/installer-win dev

# 7. 在 Windows（已装 Rust + MSVC）上打包完整 Tauri 自定义安装器 .exe
pnpm dist:win && node scripts/prepare-win-payload.mjs && pnpm --filter @desktop-platform/installer-win tauri:build
```
