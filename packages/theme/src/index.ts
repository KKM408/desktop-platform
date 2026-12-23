/**
 * @file 跨框架统一主题包入口（@desktop-platform/theme）
 * @description 导出 Design Tokens、DOM 主题应用器、第三方组件库适配器及主题核心类型。
 */

export type {
  ResolvedTheme,
  ThemeMode,
  ThemeSnapshot,
  ThemeTokens,
} from '@desktop-platform/shared-protocol';
export * from './tokens.js';
export * from './apply-dom.js';
export * from './adapters/antd.js';
