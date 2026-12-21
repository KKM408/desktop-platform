/**
 * @file 剪贴板能力处理器（clipboard.*）
 * @description 实现受控的系统剪贴板文本写入能力（clipboard.writeText）。
 */

import { clipboard } from 'electron';
import type { CapabilityDefinition } from './types';

/**
 * 构建 clipboard.* 域的能力定义集合。
 */
export function createClipboardCapabilities(): {
  'clipboard.writeText': CapabilityDefinition<'clipboard.writeText'>;
} {
  return {
    'clipboard.writeText': {
      permission: 'clipboard:write',
      handler: (_ctx, payload) => {
        if (typeof payload !== 'string') {
          throw new Error('[Security] Invalid clipboard.writeText payload');
        }
        clipboard.writeText(payload);
        return { ok: true };
      },
    },
  };
}
