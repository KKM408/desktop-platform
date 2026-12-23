/**
 * @file 文件系统能力处理器（fs.*）
 * @description 实现受控的本地文本文件读取（fs.readFile）与写入（fs.writeFile）能力，
 *              强制校验入参合法性、10MB 体积上限与用户经由系统弹窗确认的路径授权，杜绝越权访问。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import type { CapabilityDefinition } from './types';
import type { AuthorizedWritePathStore } from './path-grant';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 单次文本读写上限 10MB

/**
 * 构建 fs.* 域的能力定义集合。
 */
export function createFsCapabilities(pathGrantStore: AuthorizedWritePathStore): {
  'fs.readFile': CapabilityDefinition<'fs.readFile'>;
  'fs.writeFile': CapabilityDefinition<'fs.writeFile'>;
} {
  return {
    'fs.readFile': {
      permission: 'fs:read:workspace',
      handler: async (ctx, payload) => {
        if (
          !payload ||
          typeof payload.filePath !== 'string' ||
          payload.filePath.trim().length === 0
        ) {
          throw new Error('[Security] Invalid fs.readFile payload');
        }

        const pluginId = ctx.plugin.manifest.id;
        const resolvedPath = path.resolve(payload.filePath);
        if (!pathGrantStore.canRead(pluginId, resolvedPath)) {
          throw new Error(
            `[Security] Plugin "${pluginId}" is not authorized to read "${resolvedPath}"`
          );
        }

        const stat = await fs.stat(resolvedPath);
        if (!stat.isFile()) {
          throw new Error(`[Security] Target path is not a readable file: "${resolvedPath}"`);
        }
        if (stat.size > MAX_FILE_BYTES) {
          throw new Error('[Security] Read file exceeds 10MB limit');
        }

        const buffer = await fs.readFile(resolvedPath);
        return {
          filePath: resolvedPath,
          content: buffer.toString('utf-8'),
          bytesRead: buffer.byteLength,
        };
      },
    },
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
        if (!pathGrantStore.canWrite(pluginId, resolvedPath)) {
          throw new Error(
            `[Security] Plugin "${pluginId}" is not authorized to write "${resolvedPath}"`
          );
        }

        const buffer = Buffer.from(payload.content, 'utf-8');
        if (buffer.byteLength > MAX_FILE_BYTES) {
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
