/**
 * @file 插件能力权限拦截中心与分域注册表（Capability Guard）
 * @description 统一拦截插件通过 plugin:bridge 发起的原生能力调用，依次执行 WebContents.id 强绑定、
 *              plugin:// 协议 Origin 一致性、插件启用态、能力白名单与 manifest.json 权限校验，
 *              放行后按能力名分发至对应子域能力处理器执行。
 */

import { ipcMain } from 'electron';
import {
  IPC_CHANNELS,
  type BridgeRequest,
  type CapabilityPayload,
  type PluginCapability,
} from '@desktop-platform/shared-protocol';
import type { PluginManager } from '../plugin-manager';
import type { ThemeManager } from '../theme-manager';
import type { HttpService } from '../network';
import { AuthorizedWritePathStore } from './path-grant';
import { createClipboardCapabilities } from './clipboard-capability';
import { createDialogCapabilities } from './dialog-capability';
import { createFsCapabilities } from './fs-capability';
import { createHostCapabilities } from './host-capability';
import { createHttpCapabilities } from './http-capability';
import type { CapabilityContext, CapabilityRegistry, PluginIdentityResolver } from './types';

export type { PluginIdentityResolver } from './types';

/**
 * 校验请求能力是否在能力注册表中（使用 hasOwnProperty 防止 toString / __proto__ 等原型链属性绕过）。
 */
function isKnownCapability(
  registry: CapabilityRegistry,
  capability: unknown
): capability is PluginCapability {
  return (
    typeof capability === 'string' &&
    Object.prototype.hasOwnProperty.call(registry, capability)
  );
}

/**
 * 按能力名安全调用注册表中的处理器，保持 payload 与对应能力签名的类型收敛。
 */
function dispatchCapability<K extends PluginCapability>(
  registry: CapabilityRegistry,
  capability: K,
  ctx: CapabilityContext,
  payload: unknown
) {
  return registry[capability].handler(ctx, payload as CapabilityPayload<K>);
}

/**
 * 注册插件原生能力 IPC 拦截处理器（IPC_CHANNELS.PLUGIN_BRIDGE）。
 * 装配各子域能力处理器（host / dialog / fs / clipboard / http），并统一守卫身份与权限边界。
 */
export function setupCapabilityGuard(
  pluginManager: PluginManager,
  themeManager: ThemeManager,
  httpService: HttpService,
  resolvePluginId: PluginIdentityResolver
) {
  const pathGrantStore = new AuthorizedWritePathStore();
  const registry: CapabilityRegistry = {
    ...createHostCapabilities(themeManager),
    ...createDialogCapabilities(pathGrantStore),
    ...createFsCapabilities(pathGrantStore),
    ...createClipboardCapabilities(),
    ...createHttpCapabilities(httpService),
  };

  ipcMain.handle(IPC_CHANNELS.PLUGIN_BRIDGE, async (event, req: BridgeRequest) => {
    // 1. 强绑定校验：仅允许 PluginViewManager 已登记的插件 WebContents 调用（拦住基座 hostView 或未登记视图）
    const boundPluginId = resolvePluginId(event.sender.id);
    if (!boundPluginId) {
      throw new Error('[Security] Unregistered plugin WebContents');
    }

    // 2. Origin 与协议双重校验：生产态强制只认 plugin://<boundPluginId>；开发/测试态可放行本插件配置的本机 devServer Origin
    const senderUrl = event.sender.getURL();
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(senderUrl);
    } catch {
      throw new Error('[Security] Invalid plugin sender origin');
    }

    const activeDevUrl = pluginManager.resolveActiveDevServerUrl(boundPluginId);
    const isPluginOrigin =
      parsedUrl.protocol === 'plugin:' && parsedUrl.hostname === boundPluginId;
    const isAllowedDevOrigin =
      activeDevUrl !== null && parsedUrl.origin === activeDevUrl.origin;

    if (!isPluginOrigin && !isAllowedDevOrigin) {
      throw new Error(
        `[Security] Unauthorized plugin sender origin "${parsedUrl.origin}" for "${boundPluginId}"`
      );
    }

    // 3. 插件状态校验：必须已安装且处于启用态
    const plugin = pluginManager.getInstalled(boundPluginId);
    if (!plugin || !plugin.enabled) {
      throw new Error(`[Security] Plugin "${boundPluginId}" is not active`);
    }

    // 4. 显式能力白名单校验：先阻断未知能力或畸形请求体，避免 undefined 穿透权限判断
    const rawCapability: unknown = req?.capability;
    if (!isKnownCapability(registry, rawCapability)) {
      throw new Error(`[Security] Unknown capability: ${String(rawCapability)}`);
    }

    // 5. 声明式权限校验：敏感能力必须在插件 manifest.json 的 permissions 中显式声明
    const requiredPerm = registry[rawCapability].permission;
    if (requiredPerm !== null && !plugin.manifest.permissions.includes(requiredPerm)) {
      throw new Error(`[Security] Plugin "${boundPluginId}" lacks permission "${requiredPerm}"`);
    }

    const ctx: CapabilityContext = {
      plugin,
      sendEvent: (channel, payload) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send(`plugin:event:${channel}`, payload);
        }
      },
      isSenderDestroyed: () => event.sender.isDestroyed(),
    };

    return dispatchCapability(registry, rawCapability, ctx, req.payload);
  });
}
