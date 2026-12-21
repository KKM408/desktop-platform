/**
 * @file 对话框能力处理器（dialog.*）
 * @description 实现受控的打开文件弹窗（dialog.openFile）与保存文件弹窗（dialog.saveFile），
 *              用户确认保存路径后自动向 AuthorizedWritePathStore 授予该路径的一次性写入许可。
 */

import { dialog } from 'electron';
import type { CapabilityDefinition } from './types';
import type { AuthorizedWritePathStore } from './path-grant';

/**
 * 构建 dialog.* 域的能力定义集合。
 */
export function createDialogCapabilities(pathGrantStore: AuthorizedWritePathStore): {
  'dialog.openFile': CapabilityDefinition<'dialog.openFile'>;
  'dialog.saveFile': CapabilityDefinition<'dialog.saveFile'>;
} {
  return {
    'dialog.openFile': {
      permission: 'dialog:openFile',
      handler: async (_ctx, payload) => {
        const res = await dialog.showOpenDialog(payload ?? {});
        return {
          canceled: res.canceled,
          filePaths: res.filePaths,
        };
      },
    },
    'dialog.saveFile': {
      permission: 'dialog:saveFile',
      handler: async (ctx, payload) => {
        const res = await dialog.showSaveDialog(payload ?? {});
        if (!res.canceled && res.filePath) {
          pathGrantStore.grant(ctx.plugin.manifest.id, res.filePath);
        }
        return {
          canceled: res.canceled,
          filePath: res.filePath,
        };
      },
    },
  };
}
