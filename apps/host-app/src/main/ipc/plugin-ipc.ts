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

  // 查询当前已安装（内置 + 用户）的全部插件元数据与启用状态
  ipcMain.handle(IPC_CHANNELS.HOST_GET_PLUGINS, () => pluginManager.list());

  // 激活指定插件的独立 WebContentsView 容器，并导航至目标 Hash 路由
  ipcMain.handle(
    IPC_CHANNELS.HOST_ACTIVATE_PLUGIN,
    (_, { pluginId, route }: { pluginId: string; route?: string }) => {
      getViewManager()?.activate(pluginId, route);
    }
  );

  // 唤起系统文件选择器导入本地 .zip 插件包，完成原子热安装后广播刷新插件列表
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

  // 卸载指定用户插件：先销毁其运行中的视图，再移除磁盘文件并广播刷新列表
  ipcMain.handle(IPC_CHANNELS.HOST_UNINSTALL_PLUGIN, (_, pluginId: string) => {
    getViewManager()?.destroy(pluginId);
    pluginManager.uninstall(pluginId);
    broadcastPlugins();
  });

  // 切换插件启用/停用状态并持久化：停用时同步销毁视图，变更后广播刷新列表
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
