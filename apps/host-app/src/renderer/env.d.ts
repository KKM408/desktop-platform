/**
 * @file 基座渲染进程全局类型声明
 * @description 声明 Vite 客户端类型、Vue 单文件组件模块类型及 host-preload 注入到 window.hostAPI 的接口类型。
 */

/// <reference types="vite/client" />
/// <reference types="vite-plugin-svg-icons-ng/client" />

interface ImportMetaEnv {
  readonly VITE_APP_ENV: 'development' | 'staging' | 'production';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.vue' {
  const component: import('vue').DefineComponent<Record<string, never>, Record<string, never>, unknown>;
  export default component;
}

type InstalledPluginInfo = import('@desktop-platform/shared-protocol').InstalledPluginInfo;
type HostSystemInfo = import('@desktop-platform/shared-protocol').HostSystemInfo;
type ThemeMode = import('@desktop-platform/shared-protocol').ThemeMode;
type ThemeSnapshot = import('@desktop-platform/shared-protocol').ThemeSnapshot;

interface HostAPI {
  listPlugins: () => Promise<InstalledPluginInfo[]>;
  activatePlugin: (pluginId: string, route?: string) => Promise<void>;
  installZip: () => Promise<InstalledPluginInfo | null>;
  uninstallPlugin: (pluginId: string) => Promise<void>;
  togglePlugin: (pluginId: string, enabled: boolean) => Promise<void>;
  updateBounds: (bounds: { x: number; y: number; width: number; height: number }) => Promise<void>;
  setViewVisible: (visible: boolean) => Promise<void>;
  getOnboardingState: () => Promise<{ completed: boolean }>;
  completeOnboarding: () => Promise<{ completed: boolean }>;
  getTheme: () => Promise<ThemeSnapshot>;
  setTheme: (mode: ThemeMode) => Promise<ThemeSnapshot>;
  getSystemInfo: () => Promise<HostSystemInfo>;
  onThemeChanged: (cb: (snapshot: ThemeSnapshot) => void) => () => void;
  onPluginsChanged: (cb: (plugins: InstalledPluginInfo[]) => void) => () => void;
}

interface Window {
  hostAPI: HostAPI;
}
