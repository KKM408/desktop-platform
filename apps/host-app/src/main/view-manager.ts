/**
 * @file 插件视图容器调度器（PluginViewManager）
 * @description 按插件 ID 懒加载创建与复用独立 WebContentsView（进程与 Storage 隔离），
 *              负责视图坐标同步、显隐切换、MessageChannelMain 点对点直连及 10 分钟闲置回收。
 */

import { BaseWindow, MessageChannelMain, WebContentsView } from 'electron';
import { IPC_CHANNELS } from '@desktop-platform/shared-protocol';
import { PluginManager } from './plugin-manager';
import { registerPluginProtocolForSession } from './protocol';

interface ViewEntry {
  view: WebContentsView;
  lastActiveAt: number;
}

export class PluginViewManager {
  private views = new Map<string, ViewEntry>();
  private activePluginId: string | null = null;
  private bounds: Electron.Rectangle = { x: 240, y: 52, width: 960, height: 668 };
  private visible = true;
  private recycleTimer: NodeJS.Timeout;

  constructor(
    private hostWindow: BaseWindow,
    private pluginPreloadPath: string,
    private pluginManager: PluginManager
  ) {
    this.recycleTimer = setInterval(() => this.recycleIdleViews(10 * 60 * 1000), 60_000);
  }

  public dispose() {
    clearInterval(this.recycleTimer);
    for (const pluginId of Array.from(this.views.keys())) {
      this.destroy(pluginId);
    }
  }

  public updateContentBounds(bounds: Electron.Rectangle) {
    this.bounds = bounds;
    if (this.activePluginId && this.visible) {
      this.views.get(this.activePluginId)?.view.setBounds(bounds);
    }
  }

  public setVisible(visible: boolean) {
    this.visible = visible;
    if (this.activePluginId) {
      this.views.get(this.activePluginId)?.view.setVisible(visible);
    }
  }

  public activate(pluginId: string, route = '') {
    if (this.activePluginId && this.activePluginId !== pluginId) {
      this.views.get(this.activePluginId)?.view.setVisible(false);
    }

    const normalizedRoute = route.startsWith('#') ? route : route ? `#${route}` : '';
    let entry = this.views.get(pluginId);

    if (!entry) {
      const view = new WebContentsView({
        webPreferences: {
          preload: this.pluginPreloadPath,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          partition: `persist:plugin-${pluginId}`,
        },
      });

      registerPluginProtocolForSession(view.webContents.session, this.pluginManager);
      this.hostWindow.contentView.addChildView(view);
      view.setBounds(this.bounds);
      view.setVisible(this.visible);
      view.webContents.loadURL(`plugin://${pluginId}/${normalizedRoute}`);

      this.setupDirectChannel(pluginId, view);
      entry = { view, lastActiveAt: Date.now() };
      this.views.set(pluginId, entry);
    } else {
      entry.lastActiveAt = Date.now();
      entry.view.setBounds(this.bounds);
      entry.view.setVisible(this.visible);
      if (normalizedRoute) {
        entry.view.webContents.executeJavaScript(
          `window.location.hash = ${JSON.stringify(normalizedRoute)};`
        ).catch(() => {});
      }
    }

    this.activePluginId = pluginId;
  }

  public destroy(pluginId: string) {
    const entry = this.views.get(pluginId);
    if (!entry) return;
    this.hostWindow.contentView.removeChildView(entry.view);
    entry.view.webContents.close();
    this.views.delete(pluginId);
    if (this.activePluginId === pluginId) {
      this.activePluginId = null;
    }
  }

  private setupDirectChannel(pluginId: string, view: WebContentsView) {
    view.webContents.once('did-finish-load', () => {
      const { port1, port2 } = new MessageChannelMain();
      port1.on('message', (ev) => {
        console.info(`[DirectPort:${pluginId}]`, ev.data);
      });
      port1.start();
      view.webContents.postMessage(IPC_CHANNELS.PLUGIN_DIRECT_PORT, { pluginId }, [port2]);
    });
  }

  private recycleIdleViews(maxIdleMs: number) {
    const now = Date.now();
    for (const [id, entry] of this.views.entries()) {
      if (id !== this.activePluginId && now - entry.lastActiveAt > maxIdleMs) {
        this.destroy(id);
      }
    }
  }
}
