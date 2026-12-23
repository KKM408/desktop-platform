/**
 * @file 本地 Markdown 文件受控读写服务
 * @description 编排 @desktop-platform/plugin-sdk 的 dialog.openFile / dialog.saveFile / fs.readFile / fs.writeFile，
 *              为笔记工作台提供安全的本地 .md 打开、原路径保存与另存为闭环。
 */

import { sdk } from '@desktop-platform/plugin-sdk';

const MARKDOWN_FILTERS = [
  { name: 'Markdown 文档', extensions: ['md', 'markdown'] },
  { name: '纯文本文件', extensions: ['txt'] },
];

export interface OpenedMarkdownFile {
  filePath: string;
  content: string;
  bytesRead: number;
}

export interface SavedMarkdownFile {
  filePath: string;
  bytesWritten: number;
}

/**
 * 弹出系统文件选择框并读取用户选中的 Markdown 文本文件。
 */
export async function openMarkdownFile(): Promise<OpenedMarkdownFile | null> {
  const picked = await sdk.dialog.openFile({
    title: '打开本地 Markdown 笔记',
    filters: MARKDOWN_FILTERS,
    properties: ['openFile'],
  });
  if (picked.canceled || picked.filePaths.length === 0) {
    return null;
  }

  const targetPath = picked.filePaths[0];
  const readResult = await sdk.fs.readFile({ filePath: targetPath });
  return {
    filePath: readResult.filePath,
    content: readResult.content,
    bytesRead: readResult.bytesRead,
  };
}

/**
 * 将 Markdown 文本写入指定已授权文件路径；未传路径时弹出系统保存框获取用户确认路径。
 */
export async function saveMarkdownFile(
  content: string,
  existingFilePath: string | null,
  suggestedName: string
): Promise<SavedMarkdownFile | null> {
  let targetPath = existingFilePath;

  if (!targetPath) {
    const picked = await sdk.dialog.saveFile({
      title: '保存 Markdown 笔记',
      defaultPath: suggestedName,
      filters: MARKDOWN_FILTERS,
    });
    if (picked.canceled || !picked.filePath) {
      return null;
    }
    targetPath = picked.filePath;
  }

  const writeResult = await sdk.fs.writeFile({
    filePath: targetPath,
    content,
  });

  await sdk.host.notify({
    title: '笔记已保存',
    body: `${extractFileName(writeResult.filePath)} (${writeResult.bytesWritten} B)`,
  });

  return {
    filePath: writeResult.filePath,
    bytesWritten: writeResult.bytesWritten,
  };
}

/**
 * 跨平台提取路径末尾文件名。
 */
export function extractFileName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  const parts = normalized.split('/');
  const last = parts[parts.length - 1];
  return last && last.length > 0 ? last : 'untitled.md';
}
