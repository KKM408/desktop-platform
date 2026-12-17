import type { PluginCapability } from '@app/shared-protocol';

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
