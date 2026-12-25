/**
 * @file 基座基础能力 IPC 处理器
 * @description 注册基座自身运行所需的基础能力 IPC 接口，包括插件视图容器坐标同步（Bounds）、
 *              显隐切换及首次启动 Onboarding 引导状态读写。
 */

import path from 'node:path';
import { app, ipcMain, type WebContentsView } from 'electron';
import {
  IPC_CHANNELS,
  type HostSystemInfo,
  type HttpAbortPayload,
  type HttpWireRequest,
  type SetThemePayload,
} from '@desktop-platform/shared-protocol';
import type { HttpService } from '../network';
import type { PluginManager } from '../plugin-manager';
import type { ThemeManager } from '../theme-manager';
import type { PluginViewManager } from '../view-manager';

export interface HostIpcDeps {
  pluginManager: PluginManager;
  themeManager: ThemeManager;
  httpService: HttpService;
  getViewManager: () => PluginViewManager | null;
  getHostView: () => WebContentsView | null;
}

const HOST_CALLER = {
  ownerId: 'host-app',
  allowedDomains: null,
} as const;

/**
 * 注册基座基础能力相关的全部 IPC 通道处理器。
 */
export function registerHostIpc({
  pluginManager,
  themeManager,
  httpService,
  getViewManager,
  getHostView,
}: HostIpcDeps) {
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

  // 基座外壳经由主进程唯一网络网关发起标准 REST 请求
  ipcMain.handle(IPC_CHANNELS.HOST_HTTP_REQUEST, (_, req: HttpWireRequest) =>
    httpService.request(req, HOST_CALLER)
  );

  // 基座外壳经由主进程唯一网络网关发起 SSE 流式请求，并将分片定向推回 hostView
  ipcMain.handle(IPC_CHANNELS.HOST_HTTP_STREAM, (_, req: HttpWireRequest) =>
    httpService.startStream(req, HOST_CALLER, {
      send: (message) => {
        const view = getHostView();
        if (view && !view.webContents.isDestroyed()) {
          view.webContents.send(IPC_CHANNELS.HOST_HTTP_STREAM_EVENT, message);
        }
      },
      isClosed: () => {
        const view = getHostView();
        return !view || view.webContents.isDestroyed();
      },
    })
  );

  // 基座外壳中断在途请求或 SSE 流
  ipcMain.handle(IPC_CHANNELS.HOST_HTTP_ABORT, (_, payload: HttpAbortPayload) => {
    httpService.abort(payload.requestId, HOST_CALLER.ownerId);
    return { ok: true };
  });
}
