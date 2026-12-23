/**
 * @file 跨进程统一主题契约（theme）
 * @description 定义深浅/跟随系统模式、语义化设计 Token 集合与基座广播主题快照（ThemeSnapshot），
 *              供主进程 ThemeManager、@desktop-platform/theme 适配器与所有异构插件共享。
 */

export type ThemeMode = 'dark' | 'light' | 'system';

export type ResolvedTheme = 'dark' | 'light';

export interface ThemeTokens {
  /** 底层页面画布背景 */
  bgCanvas: string;
  /** 卡片、侧边栏、工具栏表面背景 */
  bgSurface: string;
  /** 弹窗、下拉菜单、浮层背景 */
  bgElevated: string;
  /** 悬浮态交互底色 */
  bgHover: string;
  /** 一级主文本色 */
  textPrimary: string;
  /** 二级常规文本色 */
  textSecondary: string;
  /** 辅助/占位/次要文本色 */
  textMuted: string;
  /** 常规分割线与边框色 */
  borderSubtle: string;
  /** 强调边框色 */
  borderStrong: string;
  /** 品牌主色（真实 hex，同时驱动 CSS color-mix 与 AntD 5 算法） */
  accent: string;
  /** 品牌主色悬浮态 */
  accentHover: string;
  /** 品牌主色浅底高亮 */
  accentSoft: string;
  /** 品牌主色上的前景色 */
  accentText: string;
  /** 成功态语义色 */
  success: string;
  /** 警告态语义色 */
  warning: string;
  /** 危险/错误态语义色 */
  danger: string;
  /** 小圆角（px） */
  radiusSm: number;
  /** 常规圆角（px） */
  radiusMd: number;
  /** 大圆角（px） */
  radiusLg: number;
  /** 无衬线界面字体栈 */
  fontSans: string;
  /** 等宽代码字体栈 */
  fontMono: string;
}

export interface ThemeSnapshot {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  tokens: ThemeTokens;
}

export interface SetThemePayload {
  mode: ThemeMode;
}
