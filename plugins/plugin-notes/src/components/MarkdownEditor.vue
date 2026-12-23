<!--
  @file CodeMirror 6 Markdown 编辑器封装组件（MarkdownEditor）
  @description 挂载 CM6 EditorView，通过 Compartment 动态热切换 Live Preview 与 Source Mode
               （不丢失光标与撤销历史），对外暴露 jumpToLine 供大纲点击跳转，并在卸载时销毁实例。
-->
<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { Compartment, EditorState } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { GFM } from '@lezer/markdown';
import type { ResolvedTheme } from '@desktop-platform/theme';
import { livePreviewExtension } from '@/editor/live-preview';
import { getCodeMirrorThemeExtension } from '@/editor/theme';
import { EditorMode } from '@/types';

const props = defineProps<{
  modelValue: string;
  mode: EditorMode;
  resolvedTheme: ResolvedTheme;
  documentVersion: number;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'cursor-line': [lineNumber: number];
}>();

const hostRef = ref<HTMLDivElement | null>(null);

let editorView: EditorView | null = null;
const modeCompartment = new Compartment();
const gutterCompartment = new Compartment();
const themeCompartment = new Compartment();

function buildModeExtension(mode: EditorMode) {
  return mode === EditorMode.LIVE_PREVIEW ? livePreviewExtension : [];
}

function buildGutterExtension(mode: EditorMode) {
  return mode === EditorMode.SOURCE ? lineNumbers() : [];
}

/** 跳转到指定行号并将光标定位至该行行首 */
function jumpToLine(lineNumber: number) {
  if (!editorView) {
    return;
  }
  const safeLineNo = Math.max(1, Math.min(lineNumber, editorView.state.doc.lines));
  const line = editorView.state.doc.line(safeLineNo);
  editorView.dispatch({
    selection: { anchor: line.from },
    effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 48 }),
  });
  editorView.focus();
}

defineExpose({ jumpToLine });

onMounted(() => {
  if (!hostRef.value) {
    return;
  }

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      history(),
      drawSelection(),
      highlightActiveLine(),
      EditorView.lineWrapping,
      keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
      markdown({
        base: markdownLanguage,
        codeLanguages: languages,
        extensions: [GFM],
      }),
      themeCompartment.of(getCodeMirrorThemeExtension(props.resolvedTheme)),
      modeCompartment.of(buildModeExtension(props.mode)),
      gutterCompartment.of(buildGutterExtension(props.mode)),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          emit('update:modelValue', update.state.doc.toString());
        }
        if (update.selectionSet || update.docChanged) {
          const head = update.state.selection.main.head;
          const lineNo = update.state.doc.lineAt(head).number;
          emit('cursor-line', lineNo);
        }
      }),
    ],
  });

  editorView = new EditorView({
    state,
    parent: hostRef.value,
  });
});

watch(
  () => props.mode,
  (nextMode) => {
    if (!editorView) {
      return;
    }
    editorView.dispatch({
      effects: [
        modeCompartment.reconfigure(buildModeExtension(nextMode)),
        gutterCompartment.reconfigure(buildGutterExtension(nextMode)),
      ],
    });
  }
);

watch(
  () => props.resolvedTheme,
  (nextTheme) => {
    if (!editorView) {
      return;
    }
    editorView.dispatch({
      effects: themeCompartment.reconfigure(getCodeMirrorThemeExtension(nextTheme)),
    });
  }
);

watch(
  () => props.documentVersion,
  () => {
    if (!editorView) {
      return;
    }
    const currentDoc = editorView.state.doc.toString();
    if (currentDoc !== props.modelValue) {
      editorView.dispatch({
        changes: {
          from: 0,
          to: currentDoc.length,
          insert: props.modelValue,
        },
        selection: { anchor: 0 },
      });
    }
  }
);

onUnmounted(() => {
  if (editorView) {
    editorView.destroy();
    editorView = null;
  }
});
</script>

<template>
  <div ref="hostRef" class="cm-editor-host" />
</template>

<style scoped>
.cm-editor-host {
  width: 100%;
  height: 100%;
  overflow: hidden;
}
</style>
