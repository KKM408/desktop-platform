/**
 * @file CodeMirror 6 深色编辑主题与 Lezer 语法高亮样式
 * @description 定义贴合宿主基座深石板色系的编辑器排版、选区、光标、Live Preview 样式与代码块语法着色。
 */

import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

const obsidianDarkTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: '#0b1120',
      color: '#e2e8f0',
      fontSize: '15px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif',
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
      caretColor: '#38bdf8',
    },
    '.cm-line': {
      padding: '1px 0',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#38bdf8',
      borderLeftWidth: '2px',
    },
    '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
      {
        backgroundColor: 'rgba(56, 189, 248, 0.22)',
      },
    '.cm-activeLine': {
      backgroundColor: 'rgba(30, 41, 59, 0.36)',
      borderRadius: '4px',
    },
    '.cm-gutters': {
      backgroundColor: '#0b1120',
      color: '#475569',
      border: 'none',
      paddingRight: '8px',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'transparent',
      color: '#94a3b8',
    },

    // Live Preview 标题层级
    '.cm-lp-h1': {
      fontSize: '1.85em',
      fontWeight: '700',
      lineHeight: '1.35',
      color: '#f8fafc',
      paddingTop: '14px',
      paddingBottom: '6px',
      letterSpacing: '-0.02em',
    },
    '.cm-lp-h2': {
      fontSize: '1.42em',
      fontWeight: '650',
      lineHeight: '1.4',
      color: '#f1f5f9',
      paddingTop: '12px',
      paddingBottom: '4px',
      borderBottom: '1px solid rgba(148, 163, 184, 0.14)',
    },
    '.cm-lp-h3': {
      fontSize: '1.2em',
      fontWeight: '600',
      lineHeight: '1.45',
      color: '#e2e8f0',
      paddingTop: '8px',
      paddingBottom: '2px',
    },
    '.cm-lp-h4, .cm-lp-h5, .cm-lp-h6': {
      fontSize: '1.06em',
      fontWeight: '600',
      color: '#cbd5e1',
      paddingTop: '6px',
    },

    // Live Preview 行内修饰
    '.cm-lp-strong': {
      fontWeight: '700',
      color: '#f8fafc',
    },
    '.cm-lp-em': {
      fontStyle: 'italic',
      color: '#cbd5e1',
    },
    '.cm-lp-strike': {
      textDecoration: 'line-through',
      color: '#64748b',
    },
    '.cm-lp-inline-code': {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontSize: '0.88em',
      backgroundColor: 'rgba(56, 189, 248, 0.12)',
      color: '#7dd3fc',
      padding: '1px 5px',
      borderRadius: '4px',
    },
    '.cm-lp-link': {
      color: '#38bdf8',
      textDecoration: 'underline',
      textUnderlineOffset: '3px',
    },

    // Live Preview 块级元素
    '.cm-lp-quote-line': {
      borderLeft: '3px solid #0ea5e9',
      backgroundColor: 'rgba(14, 165, 233, 0.06)',
      paddingLeft: '14px',
      color: '#cbd5e1',
      borderRadius: '0 4px 4px 0',
    },
    '.cm-lp-codeblock-line': {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontSize: '13.5px',
      backgroundColor: '#111b2e',
      paddingLeft: '16px',
      paddingRight: '16px',
      lineHeight: '1.6',
    },
    '.cm-lp-codeblock-first': {
      borderTopLeftRadius: '8px',
      borderTopRightRadius: '8px',
      paddingTop: '8px',
      color: '#64748b',
      fontSize: '12px',
    },
    '.cm-lp-codeblock-last': {
      borderBottomLeftRadius: '8px',
      borderBottomRightRadius: '8px',
      paddingBottom: '8px',
      color: '#64748b',
      fontSize: '12px',
    },
    '.cm-lp-task-done': {
      textDecoration: 'line-through',
      color: '#64748b',
    },
    '.cm-lp-checkbox': {
      appearance: 'none',
      width: '15px',
      height: '15px',
      borderRadius: '4px',
      border: '1.5px solid #475569',
      backgroundColor: '#0f172a',
      verticalAlign: 'middle',
      marginRight: '6px',
      marginBottom: '2px',
      cursor: 'pointer',
      position: 'relative',
      transition: 'background-color 0.14s ease, border-color 0.14s ease',
    },
    '.cm-lp-checkbox:hover': {
      borderColor: '#38bdf8',
    },
    '.cm-lp-checkbox:checked': {
      backgroundColor: '#0284c7',
      borderColor: '#38bdf8',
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
      background: 'linear-gradient(90deg, transparent, rgba(148, 163, 184, 0.35), transparent)',
    },
    '.cm-lp-bullet': {
      color: '#38bdf8',
      fontWeight: '700',
      marginRight: '4px',
    },
  },
  { dark: true }
);

const obsidianHighlightStyle = HighlightStyle.define([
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

export const obsidianEditorTheme: Extension = [
  obsidianDarkTheme,
  syntaxHighlighting(obsidianHighlightStyle),
];
