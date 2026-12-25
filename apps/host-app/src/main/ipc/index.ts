/**
 * @file 主进程 IPC 统一注册入口
 * @description 汇总并装配基座基础能力（host-ipc）与插件业务能力（plugin-ipc）全部 IPC 处理器。
 */

import type { WebContentsView } from 'electron';
import type { HttpService } from '../network';
import type { PluginManager } from '../plugin-manager';
import type { ThemeManager } from '../theme-manager';
import type { PluginViewManager } from '../view-manager';
import { registerHostIpc } from './host-ipc';
import { registerPluginIpc } from './plugin-ipc';

export interface MainIpcContext {
  pluginManager: PluginManager;
  themeManager: ThemeManager;
  httpService: HttpService;
  getViewManager: () => PluginViewManager | null;
  getHostView: () => WebContentsView | null;
}

/**
 * 一次性注册主进程对外提供的全部 IPC 处理器（基座基础能力 + 插件业务能力）。
 */
export function registerIpcHandlers(ctx: MainIpcContext) {
  registerHostIpc(ctx);
  registerPluginIpc(ctx);
}
