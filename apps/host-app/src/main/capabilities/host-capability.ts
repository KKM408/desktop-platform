/**
 * @file 宿主基础能力处理器（host.*）
 * @description 实现获取基座版本号（host.getAppVersion）、查询全局主题快照（host.getTheme）
 *              与发送系统通知（host.notify）能力。
 */

import { app, Notification } from 'electron';
import type { ThemeManager } from '../theme-manager';
import type { CapabilityDefinition } from './types';

/**
 * 构建 host.* 域的能力定义集合。
 */
export function createHostCapabilities(themeManager: ThemeManager): {
  'host.getAppVersion': CapabilityDefinition<'host.getAppVersion'>;
  'host.getTheme': CapabilityDefinition<'host.getTheme'>;
  'host.notify': CapabilityDefinition<'host.notify'>;
} {
  return {
    'host.getAppVersion': {
      permission: null, // 基础只读信息无需敏感权限
      handler: () => app.getVersion(),
    },
    'host.getTheme': {
      permission: null, // 全局主题快照属于基础视觉协议，所有插件默认可读
      handler: () => themeManager.getSnapshot(),
    },
    'host.notify': {
      permission: 'host:notification',
      handler: (ctx, payload) => {
        const title = payload?.title ?? ctx.plugin.manifest.name;
        const body = payload?.body ?? '';
        new Notification({ title, body }).show();
        return { ok: true };
      },
    },
  };
}
