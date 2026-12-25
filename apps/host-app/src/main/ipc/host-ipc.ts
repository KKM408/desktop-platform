/**
 * @file 基座基础能力 IPC 处理器
 * @description 注册基座自身运行所需的基础能力 IPC 接口，包括插件视图容器坐标同步（Bounds）、
 *              显隐切换及首次启动 Onboarding 引导状态读写。
 */

import path from 'node:path';
import { app, ipcMain } from 'electron';
import {
  IPC_CHANNELS,
  type HostSystemInfo,
  type SetThemePayload,
} from '@desktop-platform/shared-protocol';
import type { PluginManager } from '../plugin-manager';
import type { ThemeManager } from '../theme-manager';
import type { PluginViewManager } from '../view-manager';

export interface HostIpcDeps {
  pluginManager: PluginManager;
  themeManager: ThemeManager;
  getViewManager: () => PluginViewManager | null;
}

/**
 * 注册基座基础能力相关的全部 IPC 通道处理器。
 */
export function registerHostIpc({ pluginManager, themeManager, getViewManager }: HostIpcDeps) {
  // 同步基座右侧插件插槽区域的视口坐标（x/y/width/height），使上层插件视图贴合窗口缩放
  ipcMain.handle(IPC_CHANNELS.HOST_UPDATE_BOUNDS, (_, bounds: Electron.Rectangle) => {
    getViewManager()?.updateContentBounds(bounds);
  });

  // 控制当前活跃插件视图的显隐（切回插件中心或弹出 Onboarding 引导层时隐藏，避免遮挡底层 DOM）
  ipcMain.handle(IPC_CHANNELS.HOST_SET_VIEW_VISIBLE, (_, visible: boolean) => {
    getViewManager()?.setVisible(visible);
  });

  // 查询首次启动 Onboarding 引导流程是否已完成，决定启动时是否展示引导浮层
  ipcMain.handle(IPC_CHANNELS.HOST_GET_ONBOARDING_STATE, () => ({
    completed: pluginManager.isOnboardingCompleted(),
  }));

  // 标记 Onboarding 引导已完成并持久化写入 plugin-state.json，下次启动不再弹出
  ipcMain.handle(IPC_CHANNELS.HOST_COMPLETE_ONBOARDING, () => {
    pluginManager.completeOnboarding();
    return { completed: true };
  });

  // 查询当前全局主题快照（mode / resolved / tokens）
  ipcMain.handle(IPC_CHANNELS.HOST_GET_THEME, () => themeManager.getSnapshot());

  // 切换全局主题模式（dark / light / system）并持久化与跨进程广播
  ipcMain.handle(IPC_CHANNELS.HOST_SET_THEME, (_, payload: SetThemePayload) =>
    themeManager.setMode(payload.mode)
  );

  // 查询基座版本、Electron/Chromium/Node 运行时与本地数据目录路径
  ipcMain.handle(IPC_CHANNELS.HOST_GET_SYSTEM_INFO, (): HostSystemInfo => {
    const userDataDir = app.getPath('userData');
    return {
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron ?? '',
      chromeVersion: process.versions.chrome ?? '',
      nodeVersion: process.versions.node ?? '',
      platform: process.platform,
      userDataDir,
      userPluginsDir: path.join(userDataDir, 'plugins'),
    };
  });
}
