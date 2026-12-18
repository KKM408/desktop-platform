/**
 * @file 插件能力权限拦截中心（Capability Guard）
 * @description 拦截插件通过 plugin:bridge 发起的原生能力调用，通过 event.sender URL 反查真实插件身份，
 *              校验 manifest.json 权限声明后按需放行 dialog、Notification、clipboard 等系统 API。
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

export function setupCapabilityGuard(pluginManager: PluginManager) {
  ipcMain.handle(IPC_CHANNELS.PLUGIN_BRIDGE, async (event, req: BridgeRequest) => {
    const senderUrl = event.sender.getURL();
    let pluginId = '';
    try {
      pluginId = new URL(senderUrl).hostname;
    } catch {
      throw new Error('[Security] Invalid plugin sender origin');
    }

    const plugin = pluginManager.getInstalled(pluginId);
    if (!plugin || !plugin.enabled) {
      throw new Error(`[Security] Plugin "${pluginId}" is not active`);
    }

    const requiredPerm = CAPABILITY_PERMISSION_MAP[req.capability];
    if (requiredPerm && !plugin.manifest.permissions.includes(requiredPerm)) {
      throw new Error(`[Security] Plugin "${pluginId}" lacks permission "${requiredPerm}"`);
    }

    switch (req.capability) {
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
      default:
        throw new Error(`Unknown capability: ${String(req.capability)}`);
    }
  });
}
