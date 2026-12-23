/**
 * @file 插件统一开发 SDK（@desktop-platform/plugin-sdk）
 * @description 为 Vue / React 独立插件提供统一的宿主能力调用接口：
 *              保留底层 sdk.invoke / onEvent / postToHost，并提供按能力域划分的语义化命名空间
 *              （sdk.host / sdk.theme / sdk.dialog / sdk.fs / sdk.clipboard）；在独立浏览器调试时自动降级为 BrowserMockBridge。
 */

import type {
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
  applyThemeToDocument,
  createThemeSnapshot,
  THEME_CHANGED_EVENT,
} from '@desktop-platform/theme';
import { BrowserMockBridge, type RawHostBridge } from './mocks/browser-mock';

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

/**
 * 基于底层 Bridge 组装面向插件开发者的统一 SDK（保留通用 invoke 并附带按域封装的强类型快捷方法）。
 */
function createSDK(raw: RawHostBridge): HostBridgeSDK {
  let cachedTheme: ThemeSnapshot = createThemeSnapshot('dark', 'dark');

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
  };
}

export const sdk: HostBridgeSDK = createSDK(resolveRawBridge());
