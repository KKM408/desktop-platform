# desktop-platform 详细结构设计与代码梳理流程

> 本文档基于当前 `/Users/zhang/Desktop/My/desktop-platform` 的**实际可运行代码**编写，完整梳理工程结构、核心运行流程与逐文件代码实现细节。

---

## 第一部分：详细结构设计流程

### 1. Monorepo 拓扑与包依赖关系

整个工作区采用 `pnpm workspace` 管理，分为**共享契约层、插件开发 SDK 层、基座宿主层、独立插件示例层、自定义安装器层**五大部分：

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
    VUE -. "构建产出 dist-unpacked / dist-zips" .-> HOST
    REACT -. "构建产出 dist-unpacked / dist-zips" .-> HOST
    VUE -. "预置插件 zip" .-> WIN
    REACT -. "预置插件 zip" .-> WIN
```

---

### 2. 运行时进程与视图隔离模型

基座采用 Electron 35 的 `BaseWindow` + 多 `WebContentsView` 架构，实现**外壳 UI 与各插件之间的进程级、存储级、样式级完全隔离**：

```text
BaseWindow (主窗口)
├── WebContentsView #0: hostView (apps/host-app/dist/index.html)
│   ├── Preload: host-preload.js (sandbox: true, 注入 window.hostAPI)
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
   - 依次扫描 `builtinPluginsDir`（开发期指向 `plugins/dist-unpacked`，打包后指向 `resources/builtin-plugins`）和 `userPluginsDir`（`userData/plugins`），解析各插件的 `manifest.json` 并用 `semver` 校验 `engines.host` 版本兼容性。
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
    A["Vue/React 插件调用 sdk.invoke('dialog.openFile', opts)"] --> B["plugin-preload.ts 转发至 ipcRenderer.invoke('plugin:bridge')"]
    B --> C["主进程 capability-guard.ts 拦截"]
    C --> D["通过 event.sender.getURL() 解析真实 pluginId<br/>(不信任插件自报身份)"]
    D --> E{"插件已启用且 manifest.permissions<br/>包含 'dialog:openFile'?"}
    E -- 否 --> F["抛出 Security Error 拒绝执行"]
    E -- 是 --> G["调用 Electron 原生 dialog.showOpenDialog 并返回结果"]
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
| `packages/shared-protocol/src/manifest.ts` | 定义 `Permission` 权限联合类型、`PluginMenuContribution`（`id`/`title`/`route`/`order`）、`PluginManifest`（完整插件清单契约）和 `InstalledPluginInfo`（运行期插件信息含 `installDir`/`enabled`/`source`）。 |
| `packages/shared-protocol/src/ipc.ts` | 定义 `IPC_CHANNELS` 常量表（`host:plugins:*`、`host:view:*`、`host:onboarding:*`、`plugin:bridge`、`host:direct-port`）及 `PluginCapability` 能力枚举。 |
| `packages/shared-protocol/tsconfig.json` | 使用 `module: CommonJS` 编译，保证 Electron 主进程可以直接 `require` 加载而不报 ESM 导出错误。 |

### 2. 插件开发 SDK（`packages/plugin-sdk`）

* **`packages/plugin-sdk/src/index.ts`**（`@desktop-platform/plugin-sdk`）：
  * 定义 `HostBridgeSDK` 接口（`isElectronHost`、`invoke`、`onEvent`、`postToHost`、`onHostMessage`）。
  * `resolveSDK()` 自动检测 `window.__APP_SDK__`：在 Electron 基座中走真实 Preload 桥接；在独立浏览器 `vite dev` 调试时自动降级为 `BrowserMockSDK`，返回模拟版本号与模拟文件路径。

### 3. Electron 基座核心（`apps/host-app/src/main` & `preload`）

| 文件路径 | 核心类/函数 | 代码逻辑梳理 |
| :--- | :--- | :--- |
| `src/main/index.ts` | `createMainWindow()` | 1. 注册 `plugin` 特权协议。<br>2. 初始化 `PluginManager`、`setupPluginProtocol`、`setupCapabilityGuard`。<br>3. 创建 `BaseWindow` 与底层 `hostView`，监听 `resize` 同步 `hostView` 尺寸。<br>4. 注册全部 `ipcMain.handle`（列表、激活、Bounds 同步、显隐控制、`.zip` 安装、卸载、启停、Onboarding 状态）。 |
| `src/main/plugin-manager.ts` | `PluginManager` | - `scanAll()` / `scanDirectory()`：扫描内置与用户目录，校验 `manifest.json` 与 `semver.satisfies`。<br>- `installFromZip()`：使用 `adm-zip` 校验并原子替换解压。<br>- `toggle()` / `uninstall()`：维护 `plugin-state.json` 并阻止卸载内置插件。 |
| `src/main/protocol.ts` | `registerPluginProtocolForSession()` | - 使用 `WeakSet<Session>` 防止同一 Session 重复注册。<br>- 以 `path.dirname(plugin.manifest.entry)`（即 `dist/`）作为 `plugin://` 根路径，`url.pathname === '/'` 时映射到入口 HTML，其余请求映射到对应静态资源。<br>- 校验 `targetPath.startsWith(pluginRoot + path.sep)` 防止 `../` 路径穿越。 |
| `src/main/view-manager.ts` | `PluginViewManager` | - `activate(pluginId, route)`：隐藏旧插件 View；若目标插件尚未创建，则新建 `WebContentsView`（`sandbox: true`、`partition: persist:plugin-${pluginId}`），**先调用 `registerPluginProtocolForSession` 绑定当前独立 Session**，再 `loadURL('plugin://...')`。<br>- `setupDirectChannel()`：在 `did-finish-load` 后创建 `MessageChannelMain` 并把 `port2` 发送给插件。<br>- `recycleIdleViews()`：定时清理 10 分钟未活跃视图。 |
| `src/main/capability-guard.ts` | `setupCapabilityGuard()` | 监听 `plugin:bridge`，从 `event.sender.getURL()` 提取真实 `pluginId`，对照 `CAPABILITY_PERMISSION_MAP` 校验 `manifest.permissions`，通过后才分发到 `dialog` / `Notification` / `clipboard`。 |
| `src/preload/host-preload.ts` | `window.hostAPI` | 通过 `contextBridge` 暴露基座外壳所需的插件管理、视图坐标与 Onboarding 接口。 |
| `src/preload/plugin-preload.ts` | `window.__APP_SDK__` | 通过 `contextBridge` 暴露插件所需的受控 `invoke`、事件监听与 `MessagePort` 直连收发。 |
| `apps/host-app/vite.preload.config.ts` | Preload 单文件打包 | **关键工程设计**：由于两个视图均开启了 `sandbox: true`，沙箱内禁止 `require` 外部模块。通过 `PRELOAD_ENTRY` 分别将 `host-preload.ts` 和 `plugin-preload.ts` 打包为单文件 CJS（内联 `@desktop-platform/shared-protocol`，仅保留 `external: ['electron']`）。 |

### 4. 基座外壳 UI（`apps/host-app/src/renderer/App.vue`）

* **左侧栏（`menuGroups` 计算属性）**：过滤已启用的插件，按 `order` 排序渲染 `contributes.menus`；底部固定「插件中心 & 热拔插」入口。
* **右侧容器（`contentSlotRef` + `ResizeObserver`）**：
  * 当 `activeMenuKey === 'manager'` 时显示默认首页（已安装插件卡片），同时调用 `setViewVisible(false)` 隐藏原生 `WebContentsView` 防止遮挡。
  * 点击插件菜单时，调用 `setViewVisible(true)` + `syncBounds()` 将 `contentSlotRef` 的精确矩形坐标同步给 `PluginViewManager`，再调用 `activatePlugin(pluginId, route)`。
* **首次启动引导（`showOnboarding`）**：未完成引导时展示半透明毛玻璃引导卡，列出检测到的预置插件。

### 5. 业务独立插件（`plugins` & `scripts/pack-plugin.mjs`）

* **`plugins/plugin-analytics`**（`com.acme.analytics`，Vue 3）：
  * `vite.config.ts` 设置 `base: './'`。
  * `src/App.vue` 监听 `hashchange` 处理 `#/dashboard` 与 `#/export` 内部路由，调用 `sdk.invoke('dialog.openFile')` 与 `sdk.invoke('host.notify')`。
* **`plugins/plugin-ai-assistant`**（`com.acme.ai-assistant`，React 18）：
  * `vite.config.ts` 设置 `base: './'`。
  * `src/App.tsx` 监听 `hashchange` 处理 `#/chat` 与 `#/prompts` 内部路由，调用 `sdk.invoke('clipboard.writeText')`。
* **`scripts/pack-plugin.mjs`**：
  * 在每个插件 `vite build` 后自动执行：将 `manifest.json` + `dist/` 拷贝至 `plugins/dist-unpacked/<id>/`（供基座开发态加载），并打成 `.zip` 写入 `plugins/dist-zips/<id>-<version>.zip`（供热安装与打包分发）。

### 6. 自定义安装器（`apps/installer-win` & `apps/installer-mac`）

* **Windows 安装器（`apps/installer-win`）**：
  * `src-tauri/tauri.conf.json`：配置 `700x480` 无边框透明居中窗口（`decorations: false`, `transparent: true`）。
  * `src/App.vue`：实现 4 步状态机（`welcome` 预置插件勾选 & 路径配置 → `installing` 实时进度条 → `done` 启动应用 / `error` 回滚提示），兼容 Tauri 环境与浏览器预览模拟。
  * `src-tauri/src/main.rs`：实现 `check_environment`、`run_install`（内置 `RollbackGuard` RAII 守卫，失败自动逆序删除已创建目录）、`winreg` 写入卸载注册表、`launch_installed_app`；`src-tauri/build.rs` 调用 `tauri_build::build()`。
* **macOS 定制打包（`apps/installer-mac` & `apps/host-app/electron-builder.yml`）**：
  * `build-dmg.sh` 与 `electron-builder.yml` 配置定制窗口尺寸、图标坐标与 `/Applications` 拖拽链接；首次启动由基座内 `App.vue` Onboarding 引导层承接插件初始化体验。

---

## 第三部分：常用构建与运行命令速查

```bash
cd /Users/zhang/Desktop/My/desktop-platform

# 1. 全量编译（共享包 + 插件打包 + 基座主进程/Preload/渲染进程）
pnpm build

# 2. 启动 Electron 基座（预览内置 Vue 3 / React 18 插件与热拔插）
pnpm start

# 3. 单独预览 Windows 安装器前端界面（浏览器模式）
pnpm --filter @desktop-platform/installer-win dev

# 4. 在 Windows（已装 Rust + MSVC）上打包原生 .exe 安装器
pnpm --filter @desktop-platform/installer-win tauri:build
```
