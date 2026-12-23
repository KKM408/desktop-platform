/**
 * @file CodeMirror 6 双主题样式与 Lezer 语法高亮配置
 * @description 容器表面色、文字与边框全部消费 --dp-* 语义 CSS 变量，同时提供深/浅两套 Lezer 语法高亮方案，
 *              供 MarkdownEditor 通过 Compartment 热切换（零重挂载、保留撤销历史）。
 */

import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { ResolvedTheme } from '@desktop-platform/theme';

function createBaseEditorTheme(isDark: boolean): Extension {
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: 'var(--dp-bg-canvas)',
        color: 'var(--dp-text-primary)',
        fontSize: '15px',
        fontFamily: 'var(--dp-font-sans)',
      },
      '.cm-scroller': {
        overflow: 'auto',
        lineHeight: '1.78',
        padding: '28px 0 96px',
      },
      '.cm-content': {
        maxWidth: '780px',
        margin: '0 auto',
        padding: '0 36px',
        caretColor: 'var(--dp-accent)',
      },
      '.cm-line': {
        padding: '1px 0',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--dp-accent)',
        borderLeftWidth: '2px',
      },
      '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
        {
          backgroundColor: 'var(--dp-accent-soft)',
        },
      '.cm-activeLine': {
        backgroundColor: isDark ? 'rgba(30, 41, 59, 0.36)' : 'rgba(148, 163, 184, 0.12)',
        borderRadius: '4px',
      },
      '.cm-gutters': {
        backgroundColor: 'var(--dp-bg-canvas)',
        color: 'var(--dp-text-muted)',
        border: 'none',
        paddingRight: '8px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'transparent',
        color: 'var(--dp-text-primary)',
      },

      // Live Preview 标题层级
      '.cm-lp-h1': {
        fontSize: '1.85em',
        fontWeight: '700',
        lineHeight: '1.35',
        color: 'var(--dp-text-primary)',
        paddingTop: '14px',
        paddingBottom: '6px',
        letterSpacing: '-0.02em',
      },
      '.cm-lp-h2': {
        fontSize: '1.42em',
        fontWeight: '650',
        lineHeight: '1.4',
        color: 'var(--dp-text-primary)',
        paddingTop: '12px',
        paddingBottom: '4px',
        borderBottom: '1px solid var(--dp-border-subtle)',
      },
      '.cm-lp-h3': {
        fontSize: '1.2em',
        fontWeight: '600',
        lineHeight: '1.45',
        color: 'var(--dp-text-primary)',
        paddingTop: '8px',
        paddingBottom: '2px',
      },
      '.cm-lp-h4, .cm-lp-h5, .cm-lp-h6': {
        fontSize: '1.06em',
        fontWeight: '600',
        color: 'var(--dp-text-secondary)',
        paddingTop: '6px',
      },

      // Live Preview 行内修饰
      '.cm-lp-strong': {
        fontWeight: '700',
        color: 'var(--dp-text-primary)',
      },
      '.cm-lp-em': {
        fontStyle: 'italic',
        color: 'var(--dp-text-secondary)',
      },
      '.cm-lp-strike': {
        textDecoration: 'line-through',
        color: 'var(--dp-text-muted)',
      },
      '.cm-lp-inline-code': {
        fontFamily: 'var(--dp-font-mono)',
        fontSize: '0.88em',
        backgroundColor: 'var(--dp-accent-soft)',
        color: 'var(--dp-accent)',
        padding: '1px 5px',
        borderRadius: '4px',
      },

      // Live Preview 块级元素
      '.cm-lp-quote-line': {
        borderLeft: '3px solid var(--dp-accent)',
        backgroundColor: 'var(--dp-accent-soft)',
        paddingLeft: '14px',
        color: 'var(--dp-text-secondary)',
        borderRadius: '0 4px 4px 0',
      },
      '.cm-lp-codeblock-line': {
        fontFamily: 'var(--dp-font-mono)',
        fontSize: '13.5px',
        backgroundColor: 'var(--dp-bg-surface)',
        paddingLeft: '16px',
        paddingRight: '16px',
        lineHeight: '1.6',
      },
      '.cm-lp-codeblock-first': {
        borderTopLeftRadius: '8px',
        borderTopRightRadius: '8px',
        paddingTop: '8px',
        color: 'var(--dp-text-muted)',
        fontSize: '12px',
      },
      '.cm-lp-codeblock-last': {
        borderBottomLeftRadius: '8px',
        borderBottomRightRadius: '8px',
        paddingBottom: '8px',
        color: 'var(--dp-text-muted)',
        fontSize: '12px',
      },
      '.cm-lp-task-done': {
        textDecoration: 'line-through',
        color: 'var(--dp-text-muted)',
      },
      '.cm-lp-checkbox': {
        appearance: 'none',
        width: '15px',
        height: '15px',
        borderRadius: '4px',
        border: '1.5px solid var(--dp-border-strong)',
        backgroundColor: 'var(--dp-bg-surface)',
        verticalAlign: 'middle',
        marginRight: '6px',
        marginBottom: '2px',
        cursor: 'pointer',
        position: 'relative',
        transition: 'background-color 0.14s ease, border-color 0.14s ease',
      },
      '.cm-lp-checkbox:hover': {
        borderColor: 'var(--dp-accent)',
      },
      '.cm-lp-checkbox:checked': {
        backgroundColor: 'var(--dp-accent)',
        borderColor: 'var(--dp-accent)',
      },
      '.cm-lp-checkbox:checked::after': {
        content: '""',
        position: 'absolute',
        left: '4px',
        top: '1px',
        width: '4px',
        height: '8px',
        border: 'solid #ffffff',
        borderWidth: '0 2px 2px 0',
        transform: 'rotate(45deg)',
      },
      '.cm-lp-hr-widget': {
        display: 'block',
        width: '100%',
        height: '1px',
        margin: '12px 0',
        background: 'linear-gradient(90deg, transparent, var(--dp-border-strong), transparent)',
      },
    },
    { dark: isDark }
  );
}

const darkHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: '#f8fafc', fontWeight: '700' },
  { tag: tags.processingInstruction, color: '#64748b' },
  { tag: tags.strong, fontWeight: '700', color: '#f8fafc' },
  { tag: tags.emphasis, fontStyle: 'italic', color: '#cbd5e1' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: '#64748b' },
  { tag: tags.monospace, color: '#7dd3fc' },
  { tag: tags.url, color: '#38bdf8' },
  { tag: tags.link, color: '#38bdf8' },
  { tag: tags.quote, color: '#94a3b8' },
  { tag: tags.keyword, color: '#c084fc' },
  { tag: tags.string, color: '#4ade80' },
  { tag: tags.number, color: '#fb923c' },
  { tag: tags.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: tags.function(tags.variableName), color: '#60a5fa' },
  { tag: tags.typeName, color: '#2dd4bf' },
  { tag: tags.propertyName, color: '#93c5fd' },
  { tag: tags.operator, color: '#94a3b8' },
  { tag: tags.punctuation, color: '#94a3b8' },
]);

const lightHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: '#0f172a', fontWeight: '700' },
  { tag: tags.processingInstruction, color: '#94a3b8' },
  { tag: tags.strong, fontWeight: '700', color: '#0f172a' },
  { tag: tags.emphasis, fontStyle: 'italic', color: '#334155' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: '#94a3b8' },
  { tag: tags.monospace, color: '#0369a1' },
  { tag: tags.url, color: '#0284c7' },
  { tag: tags.link, color: '#0284c7' },
  { tag: tags.quote, color: '#475569' },
  { tag: tags.keyword, color: '#7e22ce' },
  { tag: tags.string, color: '#15803d' },
  { tag: tags.number, color: '#c2410c' },
  { tag: tags.comment, color: '#94a3b8', fontStyle: 'italic' },
  { tag: tags.function(tags.variableName), color: '#1d4ed8' },
  { tag: tags.typeName, color: '#0f766e' },
  { tag: tags.propertyName, color: '#0369a1' },
  { tag: tags.operator, color: '#475569' },
  { tag: tags.punctuation, color: '#64748b' },
]);

const DARK_EDITOR_EXTENSION: Extension = [
  createBaseEditorTheme(true),
  syntaxHighlighting(darkHighlightStyle),
];

const LIGHT_EDITOR_EXTENSION: Extension = [
  createBaseEditorTheme(false),
  syntaxHighlighting(lightHighlightStyle),
];

/**
 * 按当前宿主解析后的明暗主题返回对应 CodeMirror 6 主题扩展。
 */
export function getCodeMirrorThemeExtension(resolved: ResolvedTheme): Extension {
  return resolved === 'light' ? LIGHT_EDITOR_EXTENSION : DARK_EDITOR_EXTENSION;
}
