/**
 * @file 插件能力权限拦截中心（Capability Guard）
 * @description 拦截插件通过 plugin:bridge 发起的原生能力调用，结合 webContents.id 强绑定与
 *              plugin:// 协议 Origin 双重校验插件真实身份，并在显式能力白名单与 manifest.json
 *              权限声明校验通过后按需放行 dialog、Notification、clipboard 等系统 API。
 */

import { app, clipboard, dialog, ipcMain, Notification } from 'electron';
import { IPC_CHANNELS, type BridgeRequest, type Permission, type PluginCapability } from '@desktop-platform/shared-protocol';
import { PluginManager } from './plugin-manager';

const CAPABILITY_PERMISSION_MAP: Record<PluginCapability, Permission | null> = {
  'dialog.openFile': 'dialog:openFile',
  'host.notify': 'host:notification',
  'clipboard.writeText': 'clipboard:write',
  'host.getAppVersion': null, // 基础信息无需敏感权限
};

/**
 * 校验请求能力是否在白名单映射表中（使用 hasOwnProperty 防止 toString / __proto__ 等原型链属性绕过）
 */
function isKnownCapability(capability: unknown): capability is PluginCapability {
  return (
    typeof capability === 'string' &&
    Object.prototype.hasOwnProperty.call(CAPABILITY_PERMISSION_MAP, capability)
  );
}

/** 通过主进程维护的视图映射表，根据 WebContents.id 反查绑定的插件 ID */
export type PluginIdentityResolver = (webContentsId: number) => string | undefined;

/**
 * 注册插件原生能力 IPC 拦截处理器（IPC_CHANNELS.PLUGIN_BRIDGE）。
 * 依次完成 WebContents 强绑定校验、plugin:// Origin 校验、插件启用态校验、
 * 能力白名单校验与 manifest.json 权限核验后，代为执行受控的系统 API。
 */
export function setupCapabilityGuard(
  pluginManager: PluginManager,
  resolvePluginId: PluginIdentityResolver
) {
  ipcMain.handle(IPC_CHANNELS.PLUGIN_BRIDGE, async (event, req: BridgeRequest) => {
    // 1. 强绑定校验：仅允许 PluginViewManager 已登记的插件 WebContents 调用（拦住基座 hostView 或未登记视图）
    const boundPluginId = resolvePluginId(event.sender.id);
    if (!boundPluginId) {
      throw new Error('[Security] Unregistered plugin WebContents');
    }

    // 2. Origin 与协议双重校验：防止插件视图跳转到外部 https:// 或其他 plugin:// 页面后冒充原插件身份
    const senderUrl = event.sender.getURL();
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(senderUrl);
    } catch {
      throw new Error('[Security] Invalid plugin sender origin');
    }

    if (parsedUrl.protocol !== 'plugin:') {
      throw new Error(`[Security] Invalid plugin sender protocol "${parsedUrl.protocol}"`);
    }
    if (parsedUrl.hostname !== boundPluginId) {
      throw new Error(
        `[Security] Plugin identity mismatch: expected "${boundPluginId}", got "${parsedUrl.hostname}"`
      );
    }

    // 3. 插件状态校验：必须已安装且处于启用态
    const plugin = pluginManager.getInstalled(boundPluginId);
    if (!plugin || !plugin.enabled) {
      throw new Error(`[Security] Plugin "${boundPluginId}" is not active`);
    }

    // 4. 显式能力白名单校验：先阻断未知能力或畸形请求体，避免 undefined 穿透权限判断
    const rawCapability: unknown = req?.capability;
    if (!isKnownCapability(rawCapability)) {
      throw new Error(`[Security] Unknown capability: ${String(rawCapability)}`);
    }

    // 5. 声明式权限校验：敏感能力必须在插件 manifest.json 的 permissions 中显式声明
    const requiredPerm = CAPABILITY_PERMISSION_MAP[rawCapability];
    if (requiredPerm !== null && !plugin.manifest.permissions.includes(requiredPerm)) {
      throw new Error(`[Security] Plugin "${boundPluginId}" lacks permission "${requiredPerm}"`);
    }

    switch (rawCapability) {
      case 'host.getAppVersion':
        return app.getVersion();
      case 'dialog.openFile':
        return dialog.showOpenDialog((req.payload as Electron.OpenDialogOptions) ?? {});
      case 'host.notify': {
        const { title = plugin.manifest.name, body = '' } = (req.payload as { title?: string; body?: string }) ?? {};
        new Notification({ title, body }).show();
        return { ok: true };
      }
      case 'clipboard.writeText':
        clipboard.writeText(String(req.payload ?? ''));
        return { ok: true };
      default: {
        // 编译期穷尽检查：确保新增 PluginCapability 时必须同步补齐处理分支
        const exhaustiveCheck: never = rawCapability;
        throw new Error(`[Security] Unknown capability: ${String(exhaustiveCheck)}`);
      }
    }
  });
}
