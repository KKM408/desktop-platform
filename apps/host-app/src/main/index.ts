/**
 * @file Electron 基座主进程入口
 * @description 负责注册 plugin:// 特权协议、初始化插件管理器与权限拦截中心、
 *              创建主窗口（BaseWindow）与基座外壳视图（hostView），并注册全部 IPC 控制接口。
 */

import { app, BaseWindow, dialog, ipcMain, WebContentsView } from 'electron';
import path from 'node:path';
import { IPC_CHANNELS } from '@desktop-platform/shared-protocol';
import { PluginManager } from './plugin-manager';
import { registerPluginSchemePrivileges, setupPluginProtocol } from './protocol';
import { PluginViewManager } from './view-manager';
import { setupCapabilityGuard } from './capability-guard';

registerPluginSchemePrivileges();

let mainWindow: BaseWindow | null = null;
let hostView: WebContentsView | null = null;
let viewManager: PluginViewManager | null = null;

function createMainWindow() {
  const userPluginsDir = path.join(app.getPath('userData'), 'plugins');
  const builtinPluginsDir = app.isPackaged
    ? path.join(process.resourcesPath, 'builtin-plugins')
    : path.resolve(__dirname, '../../../../plugins/dist-unpacked');

  const pluginManager = new PluginManager(
    app.getVersion() || '1.0.0',
    userPluginsDir,
    builtinPluginsDir,
    app.getPath('userData')
  );

  setupPluginProtocol(pluginManager);
  setupCapabilityGuard(pluginManager);

  mainWindow = new BaseWindow({
    width: 1200,
    height: 760,
    minWidth: 960,
    minHeight: 600,
    title: 'Electron Plugin Platform',
  });

  hostView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, '../preload/host-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.contentView.addChildView(hostView);
  const syncHostBounds = () => {
    if (!mainWindow || !hostView) return;
    const [width, height] = mainWindow.getContentSize();
    hostView.setBounds({ x: 0, y: 0, width, height });
  };
  syncHostBounds();
  mainWindow.on('resize', syncHostBounds);

  viewManager = new PluginViewManager(
    mainWindow,
    path.join(__dirname, '../preload/plugin-preload.js'),
    pluginManager
  );

  const broadcastPlugins = () => {
    hostView?.webContents.send(IPC_CHANNELS.HOST_PLUGINS_CHANGED, pluginManager.list());
  };

  ipcMain.handle(IPC_CHANNELS.HOST_GET_PLUGINS, () => pluginManager.list());
  ipcMain.handle(IPC_CHANNELS.HOST_ACTIVATE_PLUGIN, (_, { pluginId, route }: { pluginId: string; route?: string }) => {
    viewManager?.activate(pluginId, route);
  });
  ipcMain.handle(IPC_CHANNELS.HOST_UPDATE_BOUNDS, (_, bounds: Electron.Rectangle) => {
    viewManager?.updateContentBounds(bounds);
  });
  ipcMain.handle(IPC_CHANNELS.HOST_SET_VIEW_VISIBLE, (_, visible: boolean) => {
    viewManager?.setVisible(visible);
  });
  ipcMain.handle(IPC_CHANNELS.HOST_INSTALL_ZIP, async () => {
    const res = await dialog.showOpenDialog({
      title: '选择插件包 (.zip)',
      filters: [{ name: 'Plugin Zip', extensions: ['zip'] }],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const installed = pluginManager.installFromZip(res.filePaths[0]);
    broadcastPlugins();
    return installed;
  });
  ipcMain.handle(IPC_CHANNELS.HOST_UNINSTALL_PLUGIN, (_, pluginId: string) => {
    viewManager?.destroy(pluginId);
    pluginManager.uninstall(pluginId);
    broadcastPlugins();
  });
  ipcMain.handle(IPC_CHANNELS.HOST_TOGGLE_PLUGIN, (_, { pluginId, enabled }: { pluginId: string; enabled: boolean }) => {
    if (!enabled) viewManager?.destroy(pluginId);
    pluginManager.toggle(pluginId, enabled);
    broadcastPlugins();
  });
  ipcMain.handle(IPC_CHANNELS.HOST_GET_ONBOARDING_STATE, () => ({
    completed: pluginManager.isOnboardingCompleted(),
  }));
  ipcMain.handle(IPC_CHANNELS.HOST_COMPLETE_ONBOARDING, () => {
    pluginManager.completeOnboarding();
    return { completed: true };
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    hostView.webContents.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    hostView.webContents.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    viewManager?.dispose();
    mainWindow = null;
  });
}

app.whenReady().then(createMainWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
