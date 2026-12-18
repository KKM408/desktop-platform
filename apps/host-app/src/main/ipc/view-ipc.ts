/**
 * @file 插件视图布局控制类 IPC 处理器
 * @description 注册插件 WebContentsView 坐标同步（Bounds）与显隐切换的 IPC 接口。
 */

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '@desktop-platform/shared-protocol';
import type { PluginViewManager } from '../view-manager';

export interface ViewIpcDeps {
  getViewManager: () => PluginViewManager | null;
}

/**
 * 注册插件视图容器布局与可见性相关的 IPC 通道处理器。
 */
export function registerViewIpc({ getViewManager }: ViewIpcDeps) {
  ipcMain.handle(IPC_CHANNELS.HOST_UPDATE_BOUNDS, (_, bounds: Electron.Rectangle) => {
    getViewManager()?.updateContentBounds(bounds);
  });

  ipcMain.handle(IPC_CHANNELS.HOST_SET_VIEW_VISIBLE, (_, visible: boolean) => {
    getViewManager()?.setVisible(visible);
  });
}
