/**
 * @file 插件管理类 IPC 处理器
 * @description 注册插件列表查询、视图激活、.zip 热安装、卸载与启停切换 IPC 接口，
 *              并在插件状态变化后向基座外壳广播最新插件列表。
 */

import { dialog, ipcMain, type WebContentsView } from 'electron';
import { IPC_CHANNELS } from '@desktop-platform/shared-protocol';
import type { PluginManager } from '../plugin-manager';
import type { PluginViewManager } from '../view-manager';

export interface PluginIpcDeps {
  pluginManager: PluginManager;
  getViewManager: () => PluginViewManager | null;
  getHostView: () => WebContentsView | null;
}

/**
 * 注册插件生命周期与视图调度相关的全部 IPC 通道处理器。
 */
export function registerPluginIpc({ pluginManager, getViewManager, getHostView }: PluginIpcDeps) {
  /** 向基座外壳渲染进程广播最新插件列表，驱动左侧菜单与插件中心实时刷新 */
  const broadcastPlugins = () => {
    getHostView()?.webContents.send(IPC_CHANNELS.HOST_PLUGINS_CHANGED, pluginManager.list());
  };

  ipcMain.handle(IPC_CHANNELS.HOST_GET_PLUGINS, () => pluginManager.list());

  ipcMain.handle(
    IPC_CHANNELS.HOST_ACTIVATE_PLUGIN,
    (_, { pluginId, route }: { pluginId: string; route?: string }) => {
      getViewManager()?.activate(pluginId, route);
    }
  );

  ipcMain.handle(IPC_CHANNELS.HOST_INSTALL_ZIP, async () => {
    const res = await dialog.showOpenDialog({
      title: '选择插件包 (.zip)',
      filters: [{ name: 'Plugin Zip', extensions: ['zip'] }],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return null;
    }
    const installed = pluginManager.installFromZip(res.filePaths[0]);
    broadcastPlugins();
    return installed;
  });

  ipcMain.handle(IPC_CHANNELS.HOST_UNINSTALL_PLUGIN, (_, pluginId: string) => {
    getViewManager()?.destroy(pluginId);
    pluginManager.uninstall(pluginId);
    broadcastPlugins();
  });

  ipcMain.handle(
    IPC_CHANNELS.HOST_TOGGLE_PLUGIN,
    (_, { pluginId, enabled }: { pluginId: string; enabled: boolean }) => {
      if (!enabled) {
        getViewManager()?.destroy(pluginId);
      }
      pluginManager.toggle(pluginId, enabled);
      broadcastPlugins();
    }
  );
}
