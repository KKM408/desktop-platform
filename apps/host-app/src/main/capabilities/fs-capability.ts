/**
 * @file 文件系统能力处理器（fs.*）
 * @description 实现受控的本地文件写入能力（fs.writeFile），强制校验入参合法性与
 *              用户经由 dialog.saveFile 确认的一次性路径授权，杜绝越权写入任意路径。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import type { CapabilityDefinition } from './types';
import type { AuthorizedWritePathStore } from './path-grant';

const MAX_WRITE_BYTES = 10 * 1024 * 1024; // 单次文本写入上限 10MB

/**
 * 构建 fs.* 域的能力定义集合。
 */
export function createFsCapabilities(pathGrantStore: AuthorizedWritePathStore): {
  'fs.writeFile': CapabilityDefinition<'fs.writeFile'>;
} {
  return {
    'fs.writeFile': {
      permission: 'fs:write:workspace',
      handler: async (ctx, payload) => {
        if (
          !payload ||
          typeof payload.filePath !== 'string' ||
          payload.filePath.trim().length === 0 ||
          typeof payload.content !== 'string'
        ) {
          throw new Error('[Security] Invalid fs.writeFile payload');
        }

        const pluginId = ctx.plugin.manifest.id;
        const resolvedPath = path.resolve(payload.filePath);
        if (!pathGrantStore.consume(pluginId, resolvedPath)) {
          throw new Error(
            `[Security] Plugin "${pluginId}" is not authorized to write "${resolvedPath}"`
          );
        }

        const buffer = Buffer.from(payload.content, 'utf-8');
        if (buffer.byteLength > MAX_WRITE_BYTES) {
          throw new Error('[Security] Write content exceeds 10MB limit');
        }

        await fs.writeFile(resolvedPath, buffer);
        return {
          filePath: resolvedPath,
          bytesWritten: buffer.byteLength,
        };
      },
    },
  };
}
