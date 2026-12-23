/**
 * @file 插件统一开发 SDK（@desktop-platform/plugin-sdk）
 * @description 为 Vue / React 独立插件提供统一的宿主能力调用接口：
 *              保留底层 sdk.invoke / onEvent / postToHost，并提供按能力域划分的语义化命名空间
 *              （sdk.host / sdk.dialog / sdk.fs / sdk.clipboard）；在独立浏览器调试时自动降级为 BrowserMockBridge。
 */

import type {
  CapabilityPayload,
  CapabilityResult,
  NotifyPayload,
  OpenFilePayload,
  OpenFileResult,
  PluginCapability,
  ReadFilePayload,
  ReadFileResult,
  SaveFilePayload,
  SaveFileResult,
  WriteFilePayload,
  WriteFileResult,
  OkResult,
} from '@desktop-platform/shared-protocol';
import { BrowserMockBridge, type RawHostBridge } from './mocks/browser-mock';

export interface HostBridgeSDK extends RawHostBridge {
  readonly host: {
    getAppVersion: () => Promise<string>;
    notify: (payload: NotifyPayload) => Promise<OkResult>;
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

/**
 * 基于底层 Bridge 组装面向插件开发者的统一 SDK（保留通用 invoke 并附带按域封装的强类型快捷方法）。
 */
function createSDK(raw: RawHostBridge): HostBridgeSDK {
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
      notify: (payload: NotifyPayload) => raw.invoke('host.notify', payload),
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
