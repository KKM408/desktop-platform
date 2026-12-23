/**
 * @file 对话框能力处理器（dialog.*）
 * @description 实现受控的打开文件弹窗（dialog.openFile）与保存文件弹窗（dialog.saveFile），
 *              用户确认路径后自动向授权表授予该文件在当前会话内的受控读写许可。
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
      handler: async (ctx, payload) => {
        const res = await dialog.showOpenDialog(payload ?? {});
        if (!res.canceled) {
          for (const selectedPath of res.filePaths) {
            pathGrantStore.grantRead(ctx.plugin.manifest.id, selectedPath);
            pathGrantStore.grant(ctx.plugin.manifest.id, selectedPath);
          }
        }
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
          pathGrantStore.grantRead(ctx.plugin.manifest.id, res.filePath);
        }
        return {
          canceled: res.canceled,
          filePath: res.filePath,
        };
      },
    },
  };
}
