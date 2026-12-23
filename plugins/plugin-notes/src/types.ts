/**
 * @file Markdown 笔记插件核心类型与枚举定义
 * @description 定义编辑器三模式枚举（EditorMode）、大纲标题节点（OutlineHeading）与文档统计结构（DocumentStats）。
 */

export enum EditorMode {
  LIVE_PREVIEW = 'live-preview',
  SOURCE = 'source',
  READING = 'reading',
}

export interface OutlineHeading {
  id: string;
  level: number;
  text: string;
  lineNumber: number;
}

export interface DocumentStats {
  chars: number;
  words: number;
  lines: number;
}
