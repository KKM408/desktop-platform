/**
 * @file 全局 Design Tokens 单一事实来源
 * @description 统一定义深色（dark）与浅色（light）两套语义化视觉变量（色值、圆角、字体栈），
 *              同时向基座 CSS 变量、Element Plus 适配器与 Ant Design 5 ConfigProvider 供数。
 */

import type {
  ResolvedTheme,
  ThemeMode,
  ThemeSnapshot,
  ThemeTokens,
} from '@desktop-platform/shared-protocol';

export const THEME_CHANGED_EVENT = 'theme:changed' as const;

const COMMON_GEOMETRY = {
  radiusSm: 4,
  radiusMd: 6,
  radiusLg: 10,
  fontSans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", Roboto, sans-serif',
  fontMono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
} as const;

export const DARK_THEME_TOKENS: ThemeTokens = {
  bgCanvas: '#0b1120',
  bgSurface: '#0f172a',
  bgElevated: '#1e293b',
  bgHover: '#334155',
  textPrimary: '#f1f5f9',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  borderSubtle: '#334155',
  borderStrong: '#475569',
  accent: '#0284c7',
  accentHover: '#0369a1',
  accentSoft: 'rgba(56, 189, 248, 0.14)',
  accentText: '#ffffff',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#dc2626',
  ...COMMON_GEOMETRY,
};

export const LIGHT_THEME_TOKENS: ThemeTokens = {
  bgCanvas: '#f4f7fb',
  bgSurface: '#ffffff',
  bgElevated: '#ffffff',
  bgHover: '#e2e8f0',
  textPrimary: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  borderSubtle: '#e2e8f0',
  borderStrong: '#cbd5e1',
  accent: '#0284c7',
  accentHover: '#0369a1',
  accentSoft: 'rgba(2, 132, 199, 0.1)',
  accentText: '#ffffff',
  success: '#059669',
  warning: '#d97706',
  danger: '#dc2626',
  ...COMMON_GEOMETRY,
};

/**
 * 按解析后的明暗状态返回对应语义 Token 对象（浅拷贝防止外部误改单例）。
 */
export function resolveThemeTokens(resolved: ResolvedTheme): ThemeTokens {
  return resolved === 'light' ? { ...LIGHT_THEME_TOKENS } : { ...DARK_THEME_TOKENS };
}

/**
 * 构造标准主题快照对象。
 */
export function createThemeSnapshot(
  mode: ThemeMode,
  resolved: ResolvedTheme
): ThemeSnapshot {
  return {
    mode,
    resolved,
    tokens: resolveThemeTokens(resolved),
  };
}
