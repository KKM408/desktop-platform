/**
 * @file Markdown 大纲提取与文档字数统计工具
 * @description 纯函数解析 ATX 标题生成实时目录大纲（自动忽略围栏代码块内的 # 注释），并统计字符、词数与行数。
 */

import type { DocumentStats, OutlineHeading } from '@/types';

const ATX_HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const FENCE_RE = /^(\s*)(`{3,}|~{3,})/;

/**
 * 从 Markdown 纯文本提取全部标题节点（跳过围栏代码块内部）。
 */
export function extractOutline(markdown: string): OutlineHeading[] {
  const lines = markdown.split(/\r?\n/);
  const headings: OutlineHeading[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = FENCE_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[2];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }

    if (inFence) {
      continue;
    }

    const match = ATX_HEADING_RE.exec(line);
    if (!match) {
      continue;
    }

    const level = match[1].length;
    const rawText = match[2]
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .trim();

    if (rawText.length === 0) {
      continue;
    }

    headings.push({
      id: `heading-${i + 1}`,
      level,
      text: rawText,
      lineNumber: i + 1,
    });
  }

  return headings;
}

/**
 * 计算 Markdown 文档的字符数、中英文词数与总行数。
 */
export function computeDocumentStats(markdown: string): DocumentStats {
  const lines = markdown.length === 0 ? 1 : markdown.split(/\r?\n/).length;
  const chars = markdown.length;
  const cjkMatches = markdown.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
  const latinMatches = markdown
    .replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ')
    .match(/[A-Za-z0-9_]+/g);
  const words = (cjkMatches ? cjkMatches.length : 0) + (latinMatches ? latinMatches.length : 0);

  return { chars, words, lines };
}
