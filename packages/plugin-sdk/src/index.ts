/**
 * @file 插件统一开发 SDK（@desktop-platform/plugin-sdk）
 * @description 为 Vue / React 独立插件提供统一的宿主能力调用接口（sdk.invoke / onEvent / postToHost）：
 *              在 Electron 基座中自动桥接 window.__APP_SDK__，在独立浏览器调试时自动降级为 BrowserMockSDK。
 */

import type { PluginCapability } from '@desktop-platform/shared-protocol';

export interface HostBridgeSDK {
  readonly isElectronHost: boolean;
  invoke<T = unknown>(capability: PluginCapability, payload?: unknown): Promise<T>;
  onEvent(channel: string, handler: (data: unknown) => void): () => void;
  postToHost(message: unknown): void;
  onHostMessage(handler: (message: unknown) => void): () => void;
}

class BrowserMockSDK implements HostBridgeSDK {
  readonly isElectronHost = false;

  async invoke<T>(capability: PluginCapability, payload?: unknown): Promise<T> {
    console.info(`[PluginSDK Mock] invoke("${capability}")`, payload);
    if (capability === 'host.getAppVersion') {
      return '1.0.0-browser-mock' as T;
    }
    if (capability === 'dialog.openFile') {
      return { canceled: false, filePaths: ['/mock/workspace/sample.csv'] } as T;
    }
    return { ok: true, mock: true } as T;
  }

  onEvent() {
    return () => {};
  }

  postToHost(message: unknown) {
    console.info('[PluginSDK Mock] postToHost:', message);
  }

  onHostMessage() {
    return () => {};
  }
}

function resolveSDK(): HostBridgeSDK {
  if (typeof window !== 'undefined' && (window as unknown as { __APP_SDK__?: HostBridgeSDK }).__APP_SDK__) {
    return (window as unknown as { __APP_SDK__: HostBridgeSDK }).__APP_SDK__;
  }
  return new BrowserMockSDK();
}

export const sdk: HostBridgeSDK = resolveSDK();
