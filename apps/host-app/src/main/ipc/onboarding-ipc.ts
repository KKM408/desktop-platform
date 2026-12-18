/**
 * @file 首次启动引导（Onboarding）类 IPC 处理器
 * @description 注册 Onboarding 引导完成状态的查询与持久化标记 IPC 接口。
 */

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '@desktop-platform/shared-protocol';
import type { PluginManager } from '../plugin-manager';

export interface OnboardingIpcDeps {
  pluginManager: PluginManager;
}

/**
 * 注册首次启动 Onboarding 引导状态相关的 IPC 通道处理器。
 */
export function registerOnboardingIpc({ pluginManager }: OnboardingIpcDeps) {
  ipcMain.handle(IPC_CHANNELS.HOST_GET_ONBOARDING_STATE, () => ({
    completed: pluginManager.isOnboardingCompleted(),
  }));

  ipcMain.handle(IPC_CHANNELS.HOST_COMPLETE_ONBOARDING, () => {
    pluginManager.completeOnboarding();
    return { completed: true };
  });
}
