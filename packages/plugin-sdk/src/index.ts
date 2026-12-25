/**
 * @file 插件统一开发 SDK（@desktop-platform/plugin-sdk）
 * @description 为 Vue / React 独立插件提供统一的宿主能力调用接口：
 *              保留底层 sdk.invoke / onEvent / postToHost，并提供按能力域划分的语义化命名空间
 *              （sdk.host / sdk.theme / sdk.dialog / sdk.fs / sdk.clipboard）；在独立浏览器调试时自动降级为 BrowserMockBridge。
 */

import type {
  HttpStreamWireMessage,
  HttpWireRequest,
  HttpWireResult,
  NotifyPayload,
  OkResult,
  OpenFilePayload,
  OpenFileResult,
  PluginCapability,
  ReadFilePayload,
  ReadFileResult,
  SaveFilePayload,
  SaveFileResult,
  ThemeSnapshot,
  WriteFilePayload,
  WriteFileResult,
} from '@desktop-platform/shared-protocol';
import {
  createFetchTransport,
  createHttpClient,
  HTTP_STREAM_EVENT,
  type HttpClient,
  type HttpTransport,
} from '@desktop-platform/http';
import {
  applyThemeToDocument,
  createThemeSnapshot,
  THEME_CHANGED_EVENT,
} from '@desktop-platform/theme';
import { BrowserMockBridge, type RawHostBridge } from './mocks/browser-mock';

export {
  AUTH_EXPIRED_EVENT,
  createFetchTransport,
  createHttpClient,
  createSseParser,
  HTTP_STREAM_EVENT,
  HttpError,
  isHttpError,
  type FetchTransportOptions,
  type HttpClient,
  type HttpClientDefaults,
  type HttpRequestConfig,
  type HttpResponse,
  type HttpStreamController,
  type HttpStreamEvent,
  type HttpStreamHandlers,
  type HttpStreamOpenMeta,
  type HttpTransport,
} from '@desktop-platform/http';

export interface HostBridgeSDK extends RawHostBridge {
  readonly host: {
    getAppVersion: () => Promise<string>;
    getTheme: () => Promise<ThemeSnapshot>;
    notify: (payload: NotifyPayload) => Promise<OkResult>;
  };
  readonly theme: {
    /** 返回最近一次已知的主题快照（首次默认深色，供 React/Vue 同步初始化） */
    getCachedSnapshot: () => ThemeSnapshot;
    /** 手动将指定主题快照写入当前文档 DOM（data-theme / class="dark" / --dp-*） */
    apply: (snapshot: ThemeSnapshot) => void;
    /**
     * 一键托管主题同步：立即应用当前快照、异步拉取宿主最新主题并订阅基座实时换肤广播，
     * 返回卸载清理函数供 onUnmounted / useEffect cleanup 调用。
     */
    mount: (onChange?: (snapshot: ThemeSnapshot) => void) => () => void;
  };
  readonly dialog: {
    openFile: (payload?: OpenFilePayload) => Promise<OpenFileResult>;
    saveFile: (payload?: SaveFilePayload) => Promise<SaveFileResult>;
  };
  readonly fs: {
    readFile: (payload: ReadFilePayload) => Promise<ReadFileResult>;
    writeFile: (payload: WriteFilePayload) => Promise<WriteFileResult>;
  };
  readonly clipboard: {
    writeText: (text: string) => Promise<OkResult>;
  };
  /** 统一 HTTP 与 SSE 流式客户端（宿主内走主进程网关免 CORS，独立浏览器自动降级为原生 fetch） */
  readonly http: HttpClient;
}

/**
 * 探测当前运行环境：在 Electron 基座中优先绑定 preload 注入的 window.__APP_SDK__，
 * 否则回退至 BrowserMockBridge。
 */
function resolveRawBridge(): RawHostBridge {
  if (
    typeof window !== 'undefined' &&
    (window as unknown as { __APP_SDK__?: RawHostBridge }).__APP_SDK__
  ) {
    return (window as unknown as { __APP_SDK__: RawHostBridge }).__APP_SDK__;
  }
  return new BrowserMockBridge();
}

function isThemeSnapshot(value: unknown): value is ThemeSnapshot {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<ThemeSnapshot>;
  return (
    (candidate.resolved === 'dark' || candidate.resolved === 'light') &&
    typeof candidate.tokens === 'object' &&
    candidate.tokens !== null
  );
}

function isStreamWireMessage(value: unknown): value is HttpStreamWireMessage {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<HttpStreamWireMessage>;
  return typeof candidate.requestId === 'string' && typeof candidate.type === 'string';
}

function createPluginIpcTransport(raw: RawHostBridge): HttpTransport {
  const streamListeners = new Map<string, (message: HttpStreamWireMessage) => void>();
  let streamSubscribed = false;

  function ensureStreamSubscribed() {
    if (streamSubscribed) {
      return;
    }
    streamSubscribed = true;
    raw.onEvent(HTTP_STREAM_EVENT, (data) => {
      if (!isStreamWireMessage(data)) {
        return;
      }
      const listener = streamListeners.get(data.requestId);
      if (!listener) {
        return;
      }
      listener(data);
      if (data.type === 'done' || data.type === 'error') {
        streamListeners.delete(data.requestId);
      }
    });
  }

  return {
    async request<T = unknown>(req: HttpWireRequest): Promise<HttpWireResult<T>> {
      const result = await raw.invoke('http.request', req);
      return result as HttpWireResult<T>;
    },
    async stream(req, onMessage) {
      ensureStreamSubscribed();
      streamListeners.set(req.requestId, onMessage);
      const result = await raw.invoke('http.stream', req);
      if (!result.ok) {
        streamListeners.delete(req.requestId);
      }
      return result;
    },
    async abort(requestId: string) {
      streamListeners.delete(requestId);
      await raw.invoke('http.abort', { requestId });
    },
  };
}

/**
 * 基于底层 Bridge 组装面向插件开发者的统一 SDK（保留通用 invoke 并附带按域封装的强类型快捷方法）。
 */
function createSDK(raw: RawHostBridge): HostBridgeSDK {
  let cachedTheme: ThemeSnapshot = createThemeSnapshot('dark', 'dark');
  const httpTransport: HttpTransport = raw.isElectronHost
    ? createPluginIpcTransport(raw)
    : createFetchTransport();
  const httpClient: HttpClient = createHttpClient(httpTransport);

  const applySnapshot = (snapshot: ThemeSnapshot) => {
    cachedTheme = snapshot;
    applyThemeToDocument(snapshot);
  };

  return {
    get isElectronHost() {
      return raw.isElectronHost;
    },
    invoke: ((capability: PluginCapability, payload?: unknown) =>
      raw.invoke(capability, payload)) as RawHostBridge['invoke'],
    onEvent(channel: string, handler: (data: unknown) => void) {
      return raw.onEvent(channel, handler);
    },
    postToHost(message: unknown) {
      raw.postToHost(message);
    },
    onHostMessage(handler: (message: unknown) => void) {
      return raw.onHostMessage(handler);
    },
    host: {
      getAppVersion: () => raw.invoke('host.getAppVersion'),
      getTheme: () => raw.invoke('host.getTheme'),
      notify: (payload: NotifyPayload) => raw.invoke('host.notify', payload),
    },
    theme: {
      getCachedSnapshot: () => cachedTheme,
      apply: applySnapshot,
      mount(onChange?: (snapshot: ThemeSnapshot) => void) {
        let active = true;
        applySnapshot(cachedTheme);
        if (onChange) {
          onChange(cachedTheme);
        }

        void raw
          .invoke('host.getTheme')
          .then((snapshot) => {
            if (!active || !isThemeSnapshot(snapshot)) {
              return;
            }
            applySnapshot(snapshot);
            if (onChange) {
              onChange(snapshot);
            }
          })
          .catch(() => {
            // 降级保留已应用默认主题
          });

        const unsubscribe = raw.onEvent(THEME_CHANGED_EVENT, (data) => {
          if (!active || !isThemeSnapshot(data)) {
            return;
          }
          applySnapshot(data);
          if (onChange) {
            onChange(data);
          }
        });

        return () => {
          active = false;
          unsubscribe();
        };
      },
    },
    dialog: {
      openFile: (payload?: OpenFilePayload) => raw.invoke('dialog.openFile', payload),
      saveFile: (payload?: SaveFilePayload) => raw.invoke('dialog.saveFile', payload),
    },
    fs: {
      readFile: (payload: ReadFilePayload) => raw.invoke('fs.readFile', payload),
      writeFile: (payload: WriteFilePayload) => raw.invoke('fs.writeFile', payload),
    },
    clipboard: {
      writeText: (text: string) => raw.invoke('clipboard.writeText', text),
    },
    http: httpClient,
  };
}

export const sdk: HostBridgeSDK = createSDK(resolveRawBridge());
