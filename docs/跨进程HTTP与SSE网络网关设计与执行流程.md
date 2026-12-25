# 跨进程 HTTP 与 SSE 网络网关设计与执行流程（按包梳理）

> 本文档严格按照本仓库 Monorepo 的 **Workspace 包维度**（自底向上）梳理跨进程 HTTP 与 SSE 流式网络能力的依赖关系、各包内部实现与跨包完整调用链路。

---

## 一、包间依赖全景（先看全局）

整个网络能力横跨 **5 个层级的包**，严格遵循**单向依赖**（底层契约 → 共享引擎 → 桥接/网关 → 业务消费）：

```mermaid
flowchart LR
    SP["1. packages/shared-protocol\n纯类型契约 & IPC/权限常量"]
    HTTP["2. packages/http\n跨端客户端引擎 & SSE 解析"]
    SDK["3. packages/plugin-sdk\n插件侧 sdk.http 装配"]
    HOST["4. apps/host-app\n主进程 net.fetch 网关 + hostHttp"]
    PLUGINS["5. plugins/* (Vue / React)\n业务插件消费方"]

    SP --> HTTP
    SP --> SDK
    SP --> HOST
    HTTP --> SDK
    HTTP --> HOST
    SDK --> PLUGINS
    PLUGINS -. "运行时 IPC: plugin:bridge" .-> HOST
```

### 各包职责速查表

| 顺序 | 包路径与名称 | 依赖上游 | 本包唯一职责 | 对外暴露入口 |
| :---: | :--- | :--- | :--- | :--- |
| **1** | `packages/shared-protocol`<br>`@desktop-platform/shared-protocol` | 无 | 定义跨进程传输契约、IPC 通道名、能力签名与 `network:api` 权限 | `IPC_CHANNELS`、`PLUGIN_EVENTS`、`HttpWire*`、`Permission` |
| **2** | `packages/http`<br>`@desktop-platform/http` | `shared-protocol`（仅类型） | 零依赖跨端 HTTP/SSE 客户端引擎（拦截器、隔离 `create()`、重试、取消、SSE 解析、浏览器 `FetchTransport`） | `createHttpClient`、`createFetchTransport`、`createSseParser`、`HttpError`、`buildRequestUrl` |
| **3** | `packages/plugin-sdk`<br>`@desktop-platform/plugin-sdk` | `shared-protocol`、`http`、`theme` | 探测运行环境：Electron 内把 `http` 接到 `PluginIpcTransport`，独立浏览器自动切 `FetchTransport` | `sdk.http`、透传导出 `HttpError` / `isHttpError` 等 |
| **4** | `apps/host-app`<br>`@desktop-platform/host-app` | `shared-protocol`、`http`、`theme` | **主进程**跑唯一 `net.fetch` 网关（BaseURL / 白名单 / 凭证 / 401 单飞 / 流推送）；**Preload** 桥接；**渲染层**暴露 `hostHttp` | 主进程 `HttpService`、渲染层 `hostHttp` |
| **5** | `plugins/*`<br>（`plugin-ai-assistant` 等） | `plugin-sdk` | 在 `manifest.json` 声明权限，业务代码直接调用 `sdk.http`（完全不感知 Electron IPC） | 业务 `src/api/*.ts` |

---

## 二、逐包源码与内部逻辑梳理（自底向上）

---

### 包 1：`packages/shared-protocol`（契约底座）

> **定位**：所有包的公共语言，只放类型定义与通道常量，不含任何运行时网络逻辑。

| 文件 | 定义内容 | 谁来消费 |
| :--- | :--- | :--- |
| `src/capabilities/http.ts` | `HttpWireRequest`、`HttpWireResponse`、`HttpWireError`、`HttpWireResult`（判别式信封）、`HttpStreamStartResult`、`HttpStreamWireMessage`、`HttpAbortPayload` | `packages/http`、`plugin-sdk`、`host-app` |
| `src/capabilities/index.ts` | 在 `PluginCapabilityMap` 中注册 `'http.request'`、`'http.stream'`、`'http.abort'` 的入参与返回类型 | `host-app` 能力路由与 `plugin-sdk` 强类型推导 |
| `src/ipc.ts` | 新增基座通道 `HOST_HTTP_REQUEST` / `HOST_HTTP_STREAM` / `HOST_HTTP_ABORT` / `HOST_HTTP_STREAM_EVENT` / `HOST_AUTH_EXPIRED`，以及插件事件 `PLUGIN_EVENTS.HTTP_STREAM` / `AUTH_EXPIRED` | `host-app` 主进程与 Preload |
| `src/manifest.ts` | `Permission` 新增 `'network:api'`；`PluginManifest` 新增 `allowedDomains?: string[]` | `host-app` 权限拦截与插件 `manifest.json` |

**为什么必须定义 `HttpWireResult` 信封？**
Electron 的 `ipcMain.handle` 抛出 `Error` 时会剥离 `code / status / data` 自定义属性。统一返回 `{ ok: true, response } | { ok: false, error }` 跨 IPC 传输，再由 `packages/http` 在渲染端还原为完整 `HttpError`。

---

### 包 2：`packages/http`（跨端客户端引擎）

> **定位**：基座渲染进程与所有插件渲染进程**共用的纯 TS 客户端内核**（ESM、零第三方依赖），屏蔽底层是 Electron IPC 还是浏览器 `fetch`。

```text
packages/http/src/
├── types.ts            # 对齐 axios 风格的 HttpClient / HttpRequestConfig / HttpTransport / SSE 类型
├── url.ts              # buildRequestUrl(): 拼接 baseURL/params，识别显式协议头防止非法 scheme 绕过
├── error.ts            # HttpError（含 code/status/data/handled）、isHttpError()、fromWireError()
├── sse.ts              # createSseParser(): RFC 8895 增量解析（分片断裂、CRLF、多行 data、心跳注释）
├── client.ts           # createHttpClient(transport, defaults): 核心调度器
├── fetch-transport.ts  # createFetchTransport(): 浏览器/Node 原生 fetch + ReadableStream 降级传输层
├── index.ts            # 统一导出 + 浏览器侧 ESM 事件常量（HTTP_STREAM_EVENT / AUTH_EXPIRED_EVENT）
└── ../tests/http.test.mjs  # 5 项客户端与 SSE 单测
```

**包内核心机制：**
1. **传输层可插拔（`HttpTransport`）**：`client.ts` 只依赖 `transport.request / stream / abort` 三个方法，不关心底层是 IPC 还是原生 `fetch`。
2. **平级多实例隔离（防双弹窗核心）**：调用 `client.create(childDefaults)` 会生成全新独立的 `HttpClient`，仅复用 `transport` 与合并默认配置，**绝不继承父实例的拦截器数组**。
3. **单次静默与消费防重**：支持单次配置 `silentError: true`；任意拦截器弹框后置 `err.handled = true`，防止多层拦截器重复弹框。
4. **统一重试与 `AbortSignal`**：瞬时 5xx / 超时 / 网络错误可按 `retry` 自动重试；遇到 `ABORTED` / `AUTH_EXPIRED` 立即停止；外部 `AbortSignal` 触发时自动调用 `transport.abort(requestId)` 并在 `finally` 解绑监听。
5. **流式解析复用**：无论底层分片来自 Electron IPC 还是浏览器 `ReadableStream`，都在 `client.stream()` 里喂给同一套 `createSseParser()`，确保两端 SSE 行为 100% 一致。

---

### 包 3：`packages/plugin-sdk`（插件侧桥接装配）

> **定位**：面向 `plugins/*` 的唯一依赖入口，把 `packages/http` 接入到插件运行环境。

关键文件：`packages/plugin-sdk/src/index.ts`

```text
插件引入 import { sdk } from '@desktop-platform/plugin-sdk'
  │
  ├─ resolveRawBridge() 检测 window.__APP_SDK__
  │
  ├─ 命中 Electron 宿主 (raw.isElectronHost === true)
  │    └─ createPluginIpcTransport(raw)
  │         ├─ request() -> raw.invoke('http.request', wireReq)
  │         ├─ stream()  -> 订阅 raw.onEvent('http:stream') + raw.invoke('http.stream', wireReq)
  │         └─ abort()   -> raw.invoke('http.abort', { requestId })
  │
  └─ 脱离宿主独立浏览器运行 (raw.isElectronHost === false)
       └─ createFetchTransport()（直接走浏览器原生 fetch + ReadableStream）
  │
  ▼
createHttpClient(httpTransport) ──► 挂载为 sdk.http
```

同时向插件透出 `HttpError`、`isHttpError`、`createHttpClient`、`createFetchTransport`、`createSseParser` 及完整 TS 类型，插件无需单独安装 `@desktop-platform/http`。

---

### 包 4：`apps/host-app`（Electron 宿主网关与基座客户端）

> **定位**：在 Electron 的 **Main / Preload / Renderer** 三个进程中，承载唯一真实发包网关、安全校验与基座自身调用入口。

#### 4.1 主进程网络核心（`src/main/network/`）
主进程内仅实例化 **1 套** `AuthManager + ServiceRegistry + HttpService`，供基座和所有插件共享：

| 文件 | 核心逻辑 |
| :--- | :--- |
| `service-registry.ts` | 按 `AppEnv`（`development / staging / production`）读取 `MAIN_VITE_API_BASE_URL` / `MAIN_VITE_AI_API_BASE_URL` 映射服务 BaseURL；校验最终 URL 协议必须为 `http:`/`https:`；对插件校验域名是否命中受信任服务域名或 `manifest.allowedDomains`（支持 `*.domain.com` 通配符） |
| `auth-manager.ts` | 仅在主进程内存中托管 `accessToken` / `refreshToken`；提供单飞锁 `refreshAccessToken()`（并发 401 复用同一个 `inflightRefresh` Promise，刷新失败只触发一次 `onAuthExpired`） |
| `http-service.ts` | 基于注入的 `electron.net.fetch` 执行真实网络请求（自动继承系统代理与企业根证书）；维护 `inFlight: Map<requestId, { controller, ownerId }>` 归属取消表；执行 401 刷新并重放一次；`startStream()` 读取 `ReadableStream` 并用 `TextDecoder('utf-8', { stream: true })` 逐片推给专属 `sink`；**绝不弹任何 UI 框** |

#### 4.2 主进程双入口与生命周期挂载（`src/main/`）
| 文件 | 作用 |
| :--- | :--- |
| `capabilities/http-capability.ts` | **插件入口**：注册 `http.request` / `http.stream` / `http.abort`，强制要求 `permission: 'network:api'`，`ownerId` 绑定为可信 `ctx.plugin.manifest.id`，流事件通过 `ctx.sendEvent('http:stream', msg)` **仅发给发起请求的单个插件 WebContents** |
| `capabilities/index.ts` | **5 层安全守卫**：校验 `webContents.id` 归属、`plugin://` Origin、插件启用态、能力白名单、权限声明后，才放行进入 `http-capability.ts` |
| `ipc/host-ipc.ts` | **基座入口**：注册 `HOST_HTTP_REQUEST` / `HOST_HTTP_STREAM` / `HOST_HTTP_ABORT`，`ownerId` 固定为 `'host-app'`，流事件推回 `hostView` |
| `view-manager.ts` | 插件被停用/卸载/闲置回收调用 `destroy(pluginId)` 时，回调 `httpService.abortByOwner(pluginId)` 立刻中断该插件所有在途请求与 SSE 流 |
| `index.ts` | 装配 `HttpService({ fetcher: net.fetch.bind(net), ... })`；监听 `authManager.onAuthExpired` 通知 `hostView` 与插件；窗口 `close` 时调用 `httpService.dispose()` |

#### 4.3 Preload 与基座渲染进程（`src/preload/` & `src/renderer/`）
| 文件 | 作用 |
| :--- | :--- |
| `src/preload/host-preload.ts` | 向基座 `window.hostAPI` 暴露 `httpRequest / httpStream / httpAbort / onHttpStreamEvent / onAuthExpired` |
| `src/preload/plugin-preload.ts` | 复用既有 `window.__APP_SDK__.invoke` 与 `onEvent`，无需额外改动 |
| `src/renderer/utils/http.ts` | 装配 `HostIpcTransport` 并导出基座默认实例 `hostHttp`（浏览器预览时自动降级 `FetchTransport`） |

---

### 包 5：`plugins/*`（业务插件消费方）

> **定位**：只关心业务接口与本插件 UI，零 Electron 耦合。

- **配置层**：在插件 `manifest.json` 的 `permissions` 中按需加入 `"network:api"`（访问外部第三方 API 时追加 `allowedDomains`）。
- **代码层**：直接调用 `sdk.http.get / post / stream / create`，需要私有错误提示时使用 `sdk.http.create(...)` 挂本插件拦截器。

---

## 三、跨包端到端执行链路（一眼看清跳转路径）

### 链路 A：插件发起一次标准 REST 请求（跨 4 个包，8 步闭环）

```mermaid
sequenceDiagram
    autonumber
    participant P as "[plugins/*]\n业务代码"
    participant SDK as "[packages/plugin-sdk]\nsdk.http"
    participant HTTP as "[packages/http]\ncreateHttpClient"
    participant MAIN as "[apps/host-app Main]\nGuard -> HttpService"

    P->>SDK: sdk.http.get("/reports", { params, signal })
    SDK->>HTTP: 执行 interceptors.request & 绑定 AbortSignal
    HTTP->>SDK: PluginIpcTransport.request(HttpWireRequest)
    SDK->>MAIN: IPC plugin:bridge ("http.request")
    Note over MAIN: 1. Capability Guard 5 层校验 (含 network:api)\n2. ServiceRegistry 拼装 BaseURL & 校验域名白名单\n3. HttpService 注入公共头 + Authorization\n4. electron.net.fetch 发包 (遇 401 走单飞刷新重放)
    MAIN-->>SDK: 返回 HttpWireResult ({ ok, response / error })
    SDK-->>HTTP: 收到信封 (解绑 AbortSignal 监听)
    Note over HTTP: ok=false -> fromWireError 还原 HttpError\n按需重试 -> 执行 interceptors.response
    HTTP-->>P: resolve(data) 或 reject(HttpError)
```

> **基座发起请求（链路 B）差异**：将上面链路中 `[plugins/*] + [packages/plugin-sdk]` 替换为 `[apps/host-app Renderer] hostHttp`，IPC 改走 `HOST_HTTP_REQUEST`，主进程跳过 5 层插件权限校验直接以 `ownerId = 'host-app'` 进入同一个 `HttpService`。

---

### 链路 C：插件发起 SSE 流式请求（AI 打字机）与中断流程

```mermaid
sequenceDiagram
    autonumber
    participant P as "[plugins/plugin-ai-assistant]\n对话页面"
    participant HTTP as "[packages/http]\nclient.stream + SseParser"
    participant SDK as "[packages/plugin-sdk]\nPluginIpcTransport"
    participant MAIN as "[apps/host-app Main]\nhttp-capability -> HttpService"
    participant LLM as "上游大模型 SSE 接口"

    P->>HTTP: const handle = sdk.http.stream(cfg, { onEvent, onError, onDone })
    HTTP->>SDK: 注册 streamListeners[requestId] & 发起 http.stream
    SDK->>MAIN: IPC plugin:bridge ("http.stream")
    MAIN-->>HTTP: 握手返回 { ok: true, requestId }
    MAIN->>LLM: net.fetch(url, { Accept: "text/event-stream", signal })
    LLM-->>MAIN: ReadableStream 持续返回字节分片
    loop 逐分片定向回推
        MAIN->>SDK: event.sender.send("plugin:event:http:stream", { type: "chunk", chunk })
        SDK->>HTTP: 路由至对应 requestId 回调
        HTTP->>HTTP: createSseParser().feed(chunk)
        HTTP-->>P: onEvent({ event, data }) 实时追加打字机文本
    end
    alt 正常结束
        MAIN->>HTTP: { type: "done" } -> parser.flush() -> onDone()
    else 用户点「停止」或组件卸载
        P->>HTTP: handle.abort()
        HTTP->>MAIN: IPC ("http.abort", { requestId }) -> 校验 ownerId -> controller.abort()
        MAIN->>LLM: 立即断开上游流连接
    else 插件被停用/销毁
        Note over MAIN: viewManager.destroy() -> httpService.abortByOwner(pluginId)\n且 pumpStream 检测到 sink.isClosed() 立即 cancel 读取器
    end
```

---

### 链路 D：401 并发刷新 & 拦截器隔离的跨包分工

| 关注点 | 发生在哪个包 | 具体执行逻辑 |
| :--- | :--- | :--- |
| **并发 401 单飞刷新** | `apps/host-app`（主进程 `AuthManager` + `HttpService`） | 多个并发请求同时 401 → 全部等待同一个 `inflightRefresh` → 只发 1 次刷新 → 成功则各自重放 1 次；失败则清空令牌、只广播 1 次 `HOST_AUTH_EXPIRED` / `AUTH_EXPIRED` 并返回 `code: 'AUTH_EXPIRED'` |
| **防双弹窗隔离** | `packages/http`（渲染进程 `createHttpClient`） | 主进程不弹 UI；`sdk.http` 默认实例与 `sdk.http.create()` 自建实例拥有完全独立的拦截器数组；单次可用 `silentError: true` 跳过默认弹框，弹过的错误标记 `err.handled = true` |
| **纯浏览器独立运行** | `packages/plugin-sdk` + `packages/http` | `raw.isElectronHost === false` 时自动改用 `createFetchTransport()`，跳过整个 `apps/host-app` 主进程链路，业务代码零改动 |

---

## 四、快速接入与验证清单

### 1. 环境变量（`apps/host-app/.env.<mode>`）
```ini
MAIN_VITE_API_BASE_URL=https://api.your-company.com/api
MAIN_VITE_AI_API_BASE_URL=https://ai.your-company.com/v1
```

### 2. 插件权限声明（`plugins/<name>/manifest.json`）
```json
{
  "permissions": ["network:api"],
  "allowedDomains": ["api.openai.com", "*.deepseek.com"]
}
```

### 3. 业务调用（基座用 `hostHttp`，Vue / React 插件统一用 `sdk.http`）
```ts
import { sdk, isHttpError } from '@desktop-platform/plugin-sdk';

// 1) 标准 REST 请求 + 取消
const controller = new AbortController();
const list = await sdk.http.get<Report[]>('/reports', {
  params: { page: 1 },
  timeout: 8000,
  retry: 1,
  signal: controller.signal,
});

// 2) 插件自建实例 + 私有错误拦截器（与默认实例隔离，绝不双弹窗）
const aiApi = sdk.http.create({ service: 'ai', timeout: 30_000 });
aiApi.interceptors.response.use(
  (res) => res,
  (err) => {
    if (!err.config?.silentError && !err.handled && err.code !== 'AUTH_EXPIRED') {
      err.handled = true;
      showPluginToast(err.message);
    }
    return Promise.reject(err);
  }
);

// 3) SSE 流式请求（AI 打字机）
const stream = aiApi.stream(
  { url: '/chat/completions', method: 'POST', data: { stream: true, messages } },
  {
    onEvent: (ev) => {
      if (ev.data !== '[DONE]') {
        appendDelta(ev.data);
      }
    },
    onError: (err) => {
      if (isHttpError(err)) {
        console.error(err.code, err.status, err.message);
      }
    },
  }
);
// 停止生成或卸载时：stream.abort();
```

### 4. 主进程登录态对接点（`apps/host-app/src/main/index.ts`）
```ts
authManager.setTokens(accessToken, refreshToken);
authManager.setRefreshHandler(async (rt) => {
  if (!rt) {
    return null;
  }
  const res = await httpService.request<{ accessToken: string; refreshToken?: string }>(
    { requestId: `refresh_${Date.now()}`, url: '/auth/refresh', method: 'POST', data: { refreshToken: rt }, skipAuth: true },
    { ownerId: 'host-app', allowedDomains: null }
  );
  return res.ok ? res.response.data : null;
});
```

### 5. 验证与单测命令
```bash
pnpm test       # 运行 packages/http（5 项）+ apps/host-app（5 项）共 10 项核心单测
pnpm build      # 全仓 8 个包构建与插件打包
pnpm typecheck  # 全仓 9 个包 / 13 项 TypeScript 类型检查
```
