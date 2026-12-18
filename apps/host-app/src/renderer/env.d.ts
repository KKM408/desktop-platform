/**
 * @file 基座渲染进程全局类型声明
 * @description 声明 Vite 客户端类型及 host-preload 注入到 window.hostAPI 的接口类型。
 */

/// <reference types="vite/client" />
import type { InstalledPluginInfo } from '@desktop-platform/shared-protocol';

export interface HostAPI {
  listPlugins: () => Promise<InstalledPluginInfo[]>;
  activatePlugin: (pluginId: string, route?: string) => Promise<void>;
  installZip: () => Promise<InstalledPluginInfo | null>;
  uninstallPlugin: (pluginId: string) => Promise<void>;
  togglePlugin: (pluginId: string, enabled: boolean) => Promise<void>;
  updateBounds: (bounds: { x: number; y: number; width: number; height: number }) => Promise<void>;
  setViewVisible: (visible: boolean) => Promise<void>;
  getOnboardingState: () => Promise<{ completed: boolean }>;
  completeOnboarding: () => Promise<{ completed: boolean }>;
  onPluginsChanged: (cb: (plugins: InstalledPluginInfo[]) => void) => () => void;
}

declare global {
  interface Window {
    hostAPI: HostAPI;
  }
}
