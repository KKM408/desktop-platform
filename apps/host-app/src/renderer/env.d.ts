/// <reference types="vite/client" />
import type { InstalledPluginInfo } from '@app/shared-protocol';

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
