/**
 * @file 主进程 IPC 统一注册入口
 * @description 汇总并装配插件管理（plugin-ipc）、视图控制（view-ipc）与引导状态（onboarding-ipc）全部 IPC 处理器。
 */

import type { WebContentsView } from 'electron';
import type { PluginManager } from '../plugin-manager';
import type { PluginViewManager } from '../view-manager';
import { registerPluginIpc } from './plugin-ipc';
import { registerViewIpc } from './view-ipc';
import { registerOnboardingIpc } from './onboarding-ipc';

export interface HostIpcContext {
  pluginManager: PluginManager;
  getViewManager: () => PluginViewManager | null;
  getHostView: () => WebContentsView | null;
}

/**
 * 一次性注册基座主进程对外提供的全部 IPC 控制接口。
 */
export function registerHostIpc(ctx: HostIpcContext) {
  registerPluginIpc(ctx);
  registerViewIpc(ctx);
  registerOnboardingIpc(ctx);
}
