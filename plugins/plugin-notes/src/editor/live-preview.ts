/**
 * @file Obsidian 风格光标感知实时预览扩展（Live Preview CM6 Extension）
 * @description 基于 CodeMirror 6 ViewPlugin + Lezer 增量语法树，在光标离开语法节点时动态隐藏
 *              Markdown 标记符号并挂载交互式复选框/分隔线 Widget；光标移入时立即还原原始纯文本源码。
 */

import { syntaxTree } from '@codemirror/language';
import { RangeSetBuilder, type EditorState, type Extension } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';

interface PendingDecoration {
  from: number;
  to: number;
  decoration: Decoration;
  kind: 'line' | 'mark' | 'replace';
}

/**
 * 可点击任务列表复选框 Widget：点击时直接通过 CM6 事务切换底层文档的 [ ] 与 [x]。
 */
class TaskCheckboxWidget extends WidgetType {
  constructor(
    private readonly checked: boolean,
    private readonly markerFrom: number,
    private readonly markerTo: number
  ) {
    super();
  }

  eq(other: TaskCheckboxWidget): boolean {
    return (
      other.checked === this.checked &&
      other.markerFrom === this.markerFrom &&
      other.markerTo === this.markerTo
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = this.checked;
    checkbox.className = 'cm-lp-checkbox';
    checkbox.setAttribute('aria-label', this.checked ? '标记任务为未完成' : '标记任务为已完成');
    checkbox.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const nextMarker = this.checked ? '[ ]' : '[x]';
      view.dispatch({
        changes: {
          from: this.markerFrom,
          to: this.markerTo,
          insert: nextMarker,
        },
      });
    });
    return checkbox;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

/**
 * 水平分隔线 Widget：光标离开 --- / *** 行时渲染为平滑渐变分割线。
 */
class HorizontalRuleWidget extends WidgetType {
  eq(): boolean {
    return true;
  }

  toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'cm-lp-hr-widget';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
}

/** 判断任意选区光标是否与目标字符区间重叠 */
function selectionOverlapsRange(state: EditorState, from: number, to: number): boolean {
  for (const range of state.selection.ranges) {
    if (range.from <= to && range.to >= from) {
      return true;
    }
  }
  return false;
}

/** 判断任意选区光标是否位于指定行内 */
function selectionOnLine(state: EditorState, pos: number): boolean {
  const line = state.doc.lineAt(pos);
  return selectionOverlapsRange(state, line.from, line.to);
}

const HEADING_CLASS_MAP: Record<string, string> = {
  ATXHeading1: 'cm-lp-h1',
  ATXHeading2: 'cm-lp-h2',
  ATXHeading3: 'cm-lp-h3',
  ATXHeading4: 'cm-lp-h4',
  ATXHeading5: 'cm-lp-h5',
  ATXHeading6: 'cm-lp-h6',
};

const INLINE_MARK_CLASS_MAP: Record<string, string> = {
  StrongEmphasis: 'cm-lp-strong',
  Emphasis: 'cm-lp-em',
  Strikethrough: 'cm-lp-strike',
  InlineCode: 'cm-lp-inline-code',
};

const HIDEABLE_INLINE_MARKS = new Set(['EmphasisMark', 'StrikethroughMark', 'CodeMark']);

/**
 * 扫描当前可视区域内的 Lezer 语法树，按光标位置构建全部 Live Preview 装饰器。
 */
function buildLivePreviewDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const pending: PendingDecoration[] = [];
  const decoratedQuoteLines = new Set<number>();

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(node) {
        const nodeName = node.name;

        // 1. ATX 标题：始终赋予排版字号，光标不在该行时隐藏 "# " 前缀标记
        const headingClass = HEADING_CLASS_MAP[nodeName];
        if (headingClass) {
          const line = state.doc.lineAt(node.from);
          pending.push({
            from: line.from,
            to: line.from,
            decoration: Decoration.line({ class: headingClass }),
            kind: 'line',
          });
          return;
        }

        if (nodeName === 'HeaderMark' && !selectionOnLine(state, node.from)) {
          const line = state.doc.lineAt(node.from);
          const nextChar = state.doc.sliceString(node.to, Math.min(node.to + 1, line.to));
          const hideEnd = nextChar === ' ' ? node.to + 1 : node.to;
          if (hideEnd > node.from) {
            pending.push({
              from: node.from,
              to: hideEnd,
              decoration: Decoration.replace({}),
              kind: 'replace',
            });
          }
          return;
        }

        // 2. 行内修饰（粗体 / 斜体 / 删除线 / 行内代码）
        const inlineClass = INLINE_MARK_CLASS_MAP[nodeName];
        if (inlineClass) {
          pending.push({
            from: node.from,
            to: node.to,
            decoration: Decoration.mark({ class: inlineClass }),
            kind: 'mark',
          });
          return;
        }

        if (HIDEABLE_INLINE_MARKS.has(nodeName)) {
          const parent = node.node.parent;
          if (parent && !selectionOverlapsRange(state, parent.from, parent.to)) {
            pending.push({
              from: node.from,
              to: node.to,
              decoration: Decoration.replace({}),
              kind: 'replace',
            });
          }
          return;
        }

        // 3. 引用块：逐行施加左侧引导线样式，光标不在该行时隐藏 "> "
        if (nodeName === 'Blockquote') {
          const startLine = state.doc.lineAt(node.from).number;
          const endLine = state.doc.lineAt(node.to).number;
          for (let lineNo = startLine; lineNo <= endLine; lineNo += 1) {
            if (decoratedQuoteLines.has(lineNo)) {
              continue;
            }
            decoratedQuoteLines.add(lineNo);
            const line = state.doc.line(lineNo);
            pending.push({
              from: line.from,
              to: line.from,
              decoration: Decoration.line({ class: 'cm-lp-quote-line' }),
              kind: 'line',
            });
          }
          return;
        }

        if (nodeName === 'QuoteMark' && !selectionOnLine(state, node.from)) {
          const line = state.doc.lineAt(node.from);
          const nextChar = state.doc.sliceString(node.to, Math.min(node.to + 1, line.to));
          const hideEnd = nextChar === ' ' ? node.to + 1 : node.to;
          pending.push({
            from: node.from,
            to: hideEnd,
            decoration: Decoration.replace({}),
            kind: 'replace',
          });
          return;
        }

        // 4. 任务列表可交互复选框：替换 [ ] / [x] 为可点击 CheckboxWidget
        if (nodeName === 'TaskMarker') {
          const raw = state.doc.sliceString(node.from, node.to);
          const checked = raw.toLowerCase() === '[x]';
          if (!selectionOverlapsRange(state, node.from, node.to)) {
            pending.push({
              from: node.from,
              to: node.to,
              decoration: Decoration.replace({
                widget: new TaskCheckboxWidget(checked, node.from, node.to),
              }),
              kind: 'replace',
            });
          }
          if (checked) {
            const line = state.doc.lineAt(node.from);
            if (node.to < line.to) {
              pending.push({
                from: node.to,
                to: line.to,
                decoration: Decoration.mark({ class: 'cm-lp-task-done' }),
                kind: 'mark',
              });
            }
          }
          return;
        }

        // 5. 水平分隔线：光标离开时替换为视觉分割线 Widget
        if (nodeName === 'HorizontalRule' && !selectionOnLine(state, node.from)) {
          pending.push({
            from: node.from,
            to: node.to,
            decoration: Decoration.replace({ widget: new HorizontalRuleWidget() }),
            kind: 'replace',
          });
          return;
        }

        // 6. 围栏代码块：为块内每行施加统一深色背景与首尾圆角
        if (nodeName === 'FencedCode') {
          const startLine = state.doc.lineAt(node.from).number;
          const endLine = state.doc.lineAt(node.to).number;
          for (let lineNo = startLine; lineNo <= endLine; lineNo += 1) {
            const line = state.doc.line(lineNo);
            const classes = ['cm-lp-codeblock-line'];
            if (lineNo === startLine) {
              classes.push('cm-lp-codeblock-first');
            }
            if (lineNo === endLine) {
              classes.push('cm-lp-codeblock-last');
            }
            pending.push({
              from: line.from,
              to: line.from,
              decoration: Decoration.line({ class: classes.join(' ') }),
              kind: 'line',
            });
          }
        }
      },
    });
  }

  const kindRank = { line: 0, mark: 1, replace: 2 } as const;

  // RangeSetBuilder 要求严格按 (from, startSide, to) 升序写入
  pending.sort((a, b) => {
    if (a.from !== b.from) {
      return a.from - b.from;
    }
    if (kindRank[a.kind] !== kindRank[b.kind]) {
      return kindRank[a.kind] - kindRank[b.kind];
    }
    return a.to - b.to;
  });

  const builder = new RangeSetBuilder<Decoration>();
  let lastReplaceEnd = -1;
  for (const item of pending) {
    if (item.kind === 'replace') {
      if (item.from >= item.to || item.from < lastReplaceEnd) {
        continue;
      }
      lastReplaceEnd = item.to;
    }
    builder.add(item.from, item.to, item.decoration);
  }
  return builder.finish();
}

export const livePreviewExtension: Extension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildLivePreviewDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) {
        this.decorations = buildLivePreviewDecorations(update.view);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  }
);
