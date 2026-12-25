/**
 * @file Electron 基座主进程入口
 * @description 负责应用生命周期管理、注册 plugin:// 特权协议、初始化插件管理器与权限拦截中心，
 *              创建主窗口（BaseWindow）与基座外壳视图（hostView），并委托 src/main/ipc 注册控制接口。
 */

import { app, BaseWindow, net, WebContentsView } from 'electron';
import path from 'node:path';
import { IPC_CHANNELS, PLUGIN_EVENTS } from '@desktop-platform/shared-protocol';
import { HOST_LAYOUT } from '../shared/layout';
import { resolveAppEnv } from './env';
import { AuthManager, createDefaultServiceRegistry, HttpService } from './network';
import { PluginManager } from './plugin-manager';
import { ThemeManager } from './theme-manager';
import { registerPluginSchemePrivileges, setupPluginProtocol } from './protocol';
import { PluginViewManager } from './view-manager';
import { setupCapabilityGuard } from './capabilities';
import { registerIpcHandlers } from './ipc';

registerPluginSchemePrivileges();

let mainWindow: BaseWindow | null = null;
let hostView: WebContentsView | null = null;
let viewManager: PluginViewManager | null = null;
let themeManager: ThemeManager | null = null;
let httpService: HttpService | null = null;

/**
 * 创建主窗口并完成基座核心模块装配：
 * 初始化 PluginManager、注册 plugin:// 协议、挂载基座外壳视图（hostView）、
 * 创建 PluginViewManager 与 Capability Guard，并注册全部基座控制类 IPC 接口。
 */
function createMainWindow() {
  const userPluginsDir = path.join(app.getPath('userData'), 'plugins');
  const builtinPluginsDir = app.isPackaged
    ? path.join(process.resourcesPath, 'builtin-plugins')
    : path.resolve(__dirname, '../../../../dist-plugins/unpacked');

  const appEnv = resolveAppEnv(app.isPackaged);
  const appVersion = app.getVersion() || '1.0.0';
  themeManager = new ThemeManager(app.getPath('userData'));
  const initialTheme = themeManager.getSnapshot();
  const authManager = new AuthManager();
  const serviceRegistry = createDefaultServiceRegistry(appEnv);
  httpService = new HttpService({
    fetcher: net.fetch.bind(net),
    serviceRegistry,
    authManager,
    appVersion,
    platform: process.platform,
  });

  const pluginManager = new PluginManager(
    appVersion,
    userPluginsDir,
    builtinPluginsDir,
    app.getPath('userData'),
    appEnv
  );

  setupPluginProtocol(pluginManager);

  const windowIconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icons/128x128@2x.png')
    : path.resolve(__dirname, '../../../../assets/icons/128x128@2x.png');

  mainWindow = new BaseWindow({
    width: HOST_LAYOUT.DEFAULT_WINDOW_WIDTH,
    height: HOST_LAYOUT.DEFAULT_WINDOW_HEIGHT,
    minWidth: 960,
    minHeight: 600,
    title: 'Electron Plugin Platform',
    icon: windowIconPath,
    backgroundColor: initialTheme.tokens.bgCanvas,
  });

  hostView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, '../preload/host-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  hostView.setBackgroundColor(initialTheme.tokens.bgCanvas);

  mainWindow.contentView.addChildView(hostView);
  /** 将基座外壳视图（hostView）尺寸同步铺满主窗口内容区 */
  const syncHostBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed() || !hostView || hostView.webContents.isDestroyed()) {
      return;
    }
    const [width, height] = mainWindow.getContentSize();
    hostView.setBounds({ x: 0, y: 0, width, height });
  };
  syncHostBounds();
  mainWindow.on('resize', syncHostBounds);

  viewManager = new PluginViewManager(
    mainWindow,
    path.join(__dirname, '../preload/plugin-preload.js'),
    pluginManager,
    () => themeManager?.getSnapshot().tokens.bgCanvas ?? '#0b1120',
    (pluginId) => {
      httpService?.abortByOwner(pluginId);
    }
  );

  const unbindThemeChange = themeManager.onChange((snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(snapshot.tokens.bgCanvas);
    }
    if (hostView && !hostView.webContents.isDestroyed()) {
      hostView.setBackgroundColor(snapshot.tokens.bgCanvas);
      hostView.webContents.send(IPC_CHANNELS.HOST_THEME_CHANGED, snapshot);
    }
    viewManager?.updateViewsBackgroundColor(snapshot.tokens.bgCanvas);
    viewManager?.broadcastEvent(PLUGIN_EVENTS.THEME_CHANGED, snapshot);
  });

  const unbindAuthExpired = authManager.onAuthExpired(() => {
    if (hostView && !hostView.webContents.isDestroyed()) {
      hostView.webContents.send(IPC_CHANNELS.HOST_AUTH_EXPIRED);
    }
    viewManager?.broadcastEvent(PLUGIN_EVENTS.AUTH_EXPIRED, { reason: 'token_expired' });
  });

  // 在 viewManager 初始化后挂载权限拦截器，注入 webContents.id -> pluginId 的可信身份解析器
  setupCapabilityGuard(pluginManager, themeManager, httpService, (webContentsId) =>
    viewManager?.getPluginIdByWebContentsId(webContentsId)
  );

  // 委托 src/main/ipc 统一注册基座基础能力与插件业务能力 IPC 接口
  registerIpcHandlers({
    pluginManager,
    themeManager,
    httpService,
    getViewManager: () => viewManager,
    getHostView: () => hostView,
  });

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    hostView.webContents.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    hostView.webContents.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  // 在窗口底层 C++ 对象进入析构前（close 阶段）安全卸载全部子视图，避免 closed 阶段访问已析构原生对象触发 Pure virtual function called
  mainWindow.once('close', () => {
    unbindThemeChange();
    unbindAuthExpired();
    httpService?.dispose();
    themeManager?.dispose();
    viewManager?.dispose();
    if (mainWindow && !mainWindow.isDestroyed() && hostView) {
      mainWindow.contentView.removeChildView(hostView);
      if (!hostView.webContents.isDestroyed()) {
        hostView.webContents.close();
      }
    }
  });

  mainWindow.on('closed', () => {
    httpService = null;
    themeManager = null;
    viewManager = null;
    hostView = null;
    mainWindow = null;
  });
}

app.whenReady().then(createMainWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
