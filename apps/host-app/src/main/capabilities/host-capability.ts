/**
 * @file 宿主基础能力处理器（host.*）
 * @description 实现获取基座版本号（host.getAppVersion）与发送系统通知（host.notify）能力。
 */

import { app, Notification } from 'electron';
import type { CapabilityDefinition } from './types';

/**
 * 构建 host.* 域的能力定义集合。
 */
export function createHostCapabilities(): {
  'host.getAppVersion': CapabilityDefinition<'host.getAppVersion'>;
  'host.notify': CapabilityDefinition<'host.notify'>;
} {
  return {
    'host.getAppVersion': {
      permission: null, // 基础只读信息无需敏感权限
      handler: () => app.getVersion(),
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
