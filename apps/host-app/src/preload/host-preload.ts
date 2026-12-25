/**
 * @file 基座外壳 Preload 脚本（沙箱受限环境）
 * @description 通过 contextBridge 向基座渲染进程暴露 window.hostAPI，
 *              提供插件列表查询、激活、.zip 热安装、启停卸载、Bounds 同步与 Onboarding 控制。
 */

import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '@desktop-platform/shared-protocol';

contextBridge.exposeInMainWorld('hostAPI', {
  listPlugins: () => ipcRenderer.invoke(IPC_CHANNELS.HOST_GET_PLUGINS),
  activatePlugin: (pluginId: string, route?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.HOST_ACTIVATE_PLUGIN, { pluginId, route }),
  installZip: () => ipcRenderer.invoke(IPC_CHANNELS.HOST_INSTALL_ZIP),
  uninstallPlugin: (pluginId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.HOST_UNINSTALL_PLUGIN, pluginId),
  togglePlugin: (pluginId: string, enabled: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.HOST_TOGGLE_PLUGIN, { pluginId, enabled }),
  updateBounds: (bounds: { x: number; y: number; width: number; height: number }) =>
    ipcRenderer.invoke(IPC_CHANNELS.HOST_UPDATE_BOUNDS, bounds),
  setViewVisible: (visible: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.HOST_SET_VIEW_VISIBLE, visible),
  getOnboardingState: () => ipcRenderer.invoke(IPC_CHANNELS.HOST_GET_ONBOARDING_STATE),
  completeOnboarding: () => ipcRenderer.invoke(IPC_CHANNELS.HOST_COMPLETE_ONBOARDING),
  getTheme: () => ipcRenderer.invoke(IPC_CHANNELS.HOST_GET_THEME),
  setTheme: (mode: 'dark' | 'light' | 'system') =>
    ipcRenderer.invoke(IPC_CHANNELS.HOST_SET_THEME, { mode }),
  getSystemInfo: () => ipcRenderer.invoke(IPC_CHANNELS.HOST_GET_SYSTEM_INFO),
  httpRequest: (req: unknown) => ipcRenderer.invoke(IPC_CHANNELS.HOST_HTTP_REQUEST, req),
  httpStream: (req: unknown) => ipcRenderer.invoke(IPC_CHANNELS.HOST_HTTP_STREAM, req),
  httpAbort: (requestId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.HOST_HTTP_ABORT, { requestId }),
  onHttpStreamEvent: (cb: (message: unknown) => void) => {
    const handler = (_: unknown, message: unknown) => cb(message);
    ipcRenderer.on(IPC_CHANNELS.HOST_HTTP_STREAM_EVENT, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.HOST_HTTP_STREAM_EVENT, handler);
  },
  onAuthExpired: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on(IPC_CHANNELS.HOST_AUTH_EXPIRED, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.HOST_AUTH_EXPIRED, handler);
  },
  onThemeChanged: (cb: (snapshot: unknown) => void) => {
    const handler = (_: unknown, snapshot: unknown) => cb(snapshot);
    ipcRenderer.on(IPC_CHANNELS.HOST_THEME_CHANGED, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.HOST_THEME_CHANGED, handler);
  },
  onPluginsChanged: (cb: (plugins: unknown[]) => void) => {
    const handler = (_: unknown, plugins: unknown[]) => cb(plugins);
    ipcRenderer.on(IPC_CHANNELS.HOST_PLUGINS_CHANGED, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.HOST_PLUGINS_CHANGED, handler);
  },
});
