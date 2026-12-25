/**
 * @file 插件视图容器调度器（PluginViewManager）
 * @description 按插件 ID 懒加载创建与复用独立 WebContentsView（进程与 Storage 隔离），
 *              维护 webContents.id 与 pluginId 的强绑定映射，负责视图坐标同步、显隐切换、
 *              MessageChannelMain 点对点直连及 10 分钟闲置回收。
 */

import { BaseWindow, MessageChannelMain, WebContentsView } from 'electron';
import { IPC_CHANNELS } from '@desktop-platform/shared-protocol';
import { HOST_LAYOUT } from '../shared/layout';
import { PluginManager } from './plugin-manager';
import { registerPluginProtocolForSession } from './protocol';

interface ViewEntry {
  view: WebContentsView;
  webContentsId: number;
  lastActiveAt: number;
}

export class PluginViewManager {
  private views = new Map<string, ViewEntry>();
  /** 维护插件 WebContents.id -> pluginId 的可信映射表，供 Capability Guard 反查发起方真实身份 */
  private webContentsPluginMap = new Map<number, string>();
  private activePluginId: string | null = null;
  private bounds: Electron.Rectangle = {
    x: HOST_LAYOUT.SIDEBAR_WIDTH,
    y: 0,
    width: HOST_LAYOUT.DEFAULT_WINDOW_WIDTH - HOST_LAYOUT.SIDEBAR_WIDTH,
    height: HOST_LAYOUT.DEFAULT_WINDOW_HEIGHT,
  };
  private visible = true;
  private disposed = false;
  private recycleTimer: NodeJS.Timeout;

  /** 初始化插件视图调度器，并启动每分钟巡检一次的 10 分钟闲置插件自动回收定时器 */
  constructor(
    private hostWindow: BaseWindow,
    private pluginPreloadPath: string,
    private pluginManager: PluginManager,
    private getInitialBackgroundColor: () => string,
    private onPluginDestroyed?: (pluginId: string) => void
  ) {
    this.recycleTimer = setInterval(() => this.recycleIdleViews(10 * 60 * 1000), 60_000);
  }

  /** 向所有活跃且未销毁的插件 WebContentsView 广播宿主事件（如 theme:changed） */
  public broadcastEvent(channel: string, payload: unknown) {
    if (this.disposed) {
      return;
    }
    for (const entry of this.views.values()) {
      if (!entry.view.webContents.isDestroyed()) {
        entry.view.webContents.send(`plugin:event:${channel}`, payload);
      }
    }
  }

  /** 同步更新所有已创建插件视图的原生背景色，防止切换深浅主题或缩放时出现底色闪烁 */
  public updateViewsBackgroundColor(backgroundColor: string) {
    if (this.disposed) {
      return;
    }
    for (const entry of this.views.values()) {
      if (!entry.view.webContents.isDestroyed()) {
        entry.view.setBackgroundColor(backgroundColor);
      }
    }
  }

  /** 根据 IPC event.sender.id 查询其绑定的插件 ID；非插件视图（如 hostView）返回 undefined */
  public getPluginIdByWebContentsId(webContentsId: number): string | undefined {
    return this.webContentsPluginMap.get(webContentsId);
  }

  /** 释放调度器全部资源（幂等）：停止闲置回收定时器、销毁所有插件视图并清空身份映射表 */
  public dispose() {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    clearInterval(this.recycleTimer);
    for (const pluginId of Array.from(this.views.keys())) {
      this.destroy(pluginId);
    }
    // 兜底清空所有视图身份映射，防止窗口销毁后残留引用
    this.webContentsPluginMap.clear();
  }

  /** 缓存右侧插件插槽区域的最新坐标，若当前有可见活跃插件则同步调整其视图边界 */
  public updateContentBounds(bounds: Electron.Rectangle) {
    this.bounds = bounds;
    if (this.disposed || this.hostWindow.isDestroyed() || !this.activePluginId || !this.visible) {
      return;
    }
    const entry = this.views.get(this.activePluginId);
    if (entry && !entry.view.webContents.isDestroyed()) {
      entry.view.setBounds(bounds);
    }
  }

  /** 控制当前活跃插件视图的显隐（切回插件中心或弹出 Onboarding 蒙层时设为 false） */
  public setVisible(visible: boolean) {
    this.visible = visible;
    if (this.disposed || this.hostWindow.isDestroyed() || !this.activePluginId) {
      return;
    }
    const entry = this.views.get(this.activePluginId);
    if (entry && !entry.view.webContents.isDestroyed()) {
      entry.view.setVisible(visible);
    }
  }

  /**
   * 激活指定插件并导航至目标 Hash 路由：
   * 首次激活时懒加载创建独立沙箱 WebContentsView 并加载 plugin://<pluginId>/...；
   * 再次激活时复用已有视图，仅更新可见性、坐标并通过 location.hash 切换内部路由。
   */
  public activate(pluginId: string, route = '') {
    if (this.disposed || this.hostWindow.isDestroyed()) {
      return;
    }
    if (this.activePluginId && this.activePluginId !== pluginId) {
      const prev = this.views.get(this.activePluginId);
      if (prev && !prev.view.webContents.isDestroyed()) {
        prev.view.setVisible(false);
      }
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

      // 建立 webContents.id 与 pluginId 的强绑定，并在视图异常或自然销毁时自动清理映射
      const webContentsId = view.webContents.id;
      this.webContentsPluginMap.set(webContentsId, pluginId);
      view.webContents.once('destroyed', () => {
        this.webContentsPluginMap.delete(webContentsId);
      });

      registerPluginProtocolForSession(view.webContents.session, this.pluginManager);
      view.setBackgroundColor(this.getInitialBackgroundColor());
      this.hostWindow.contentView.addChildView(view);
      view.setBounds(this.bounds);
      view.setVisible(this.visible);
      const devUrl = this.pluginManager.resolveActiveDevServerUrl(pluginId);
      const targetUrl = devUrl
        ? `${devUrl.origin}/${normalizedRoute}`
        : `plugin://${pluginId}/${normalizedRoute}`;
      view.webContents.loadURL(targetUrl);

      this.setupDirectChannel(pluginId, view);
      entry = { view, webContentsId, lastActiveAt: Date.now() };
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

  /** 销毁指定插件的 WebContentsView：先解除身份绑定，再安全从主窗口移除并关闭渲染进程 */
  public destroy(pluginId: string) {
    const entry = this.views.get(pluginId);
    if (!entry) {
      return;
    }
    // 在关闭 WebContents 前先解除身份绑定并通知网络层中止该插件在途请求
    this.webContentsPluginMap.delete(entry.webContentsId);
    this.views.delete(pluginId);
    this.onPluginDestroyed?.(pluginId);
    if (this.activePluginId === pluginId) {
      this.activePluginId = null;
    }
    if (!this.hostWindow.isDestroyed()) {
      this.hostWindow.contentView.removeChildView(entry.view);
    }
    if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.close();
    }
  }

  /** 在插件页面首次加载完成后创建 MessageChannelMain，将 port2 投递给插件 Preload 建立直连通道 */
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

  /** 扫描并销毁非当前活跃且闲置时长超过 maxIdleMs 的插件视图，释放后台内存 */
  private recycleIdleViews(maxIdleMs: number) {
    const now = Date.now();
    for (const [id, entry] of this.views.entries()) {
      if (id !== this.activePluginId && now - entry.lastActiveAt > maxIdleMs) {
        this.destroy(id);
      }
    }
  }
}
