/**
 * @file 浏览器 DOM 主题变量注入器
 * @description 将 ThemeSnapshot 同步写入 document.documentElement 的 data-theme、class="dark"、
 *              color-scheme 与全部 --dp-* CSS 变量，同时驱动原生 CSS、Tailwind、Element Plus 与 CM6。
 */

import type { ThemeSnapshot } from '@desktop-platform/shared-protocol';

/**
 * 将主题快照应用至指定文档根节点（默认当前 window.document）。
 */
export function applyThemeToDocument(
  snapshot: ThemeSnapshot,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): void {
  if (!doc || !doc.documentElement) {
    return;
  }

  const root = doc.documentElement;
  const { resolved, tokens } = snapshot;

  root.dataset.theme = resolved;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;

  root.style.setProperty('--dp-bg-canvas', tokens.bgCanvas);
  root.style.setProperty('--dp-bg-surface', tokens.bgSurface);
  root.style.setProperty('--dp-bg-elevated', tokens.bgElevated);
  root.style.setProperty('--dp-bg-hover', tokens.bgHover);
  root.style.setProperty('--dp-text-primary', tokens.textPrimary);
  root.style.setProperty('--dp-text-secondary', tokens.textSecondary);
  root.style.setProperty('--dp-text-muted', tokens.textMuted);
  root.style.setProperty('--dp-border-subtle', tokens.borderSubtle);
  root.style.setProperty('--dp-border-strong', tokens.borderStrong);
  root.style.setProperty('--dp-accent', tokens.accent);
  root.style.setProperty('--dp-accent-hover', tokens.accentHover);
  root.style.setProperty('--dp-accent-soft', tokens.accentSoft);
  root.style.setProperty('--dp-accent-text', tokens.accentText);
  root.style.setProperty('--dp-success', tokens.success);
  root.style.setProperty('--dp-warning', tokens.warning);
  root.style.setProperty('--dp-danger', tokens.danger);
  root.style.setProperty('--dp-radius-sm', `${tokens.radiusSm}px`);
  root.style.setProperty('--dp-radius-md', `${tokens.radiusMd}px`);
  root.style.setProperty('--dp-radius-lg', `${tokens.radiusLg}px`);
  root.style.setProperty('--dp-font-sans', tokens.fontSans);
  root.style.setProperty('--dp-font-mono', tokens.fontMono);
}
