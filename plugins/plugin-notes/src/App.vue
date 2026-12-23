<!--
  @file Markdown 笔记插件根组件（App）
  @description 装配顶部文件与模式工具栏、CodeMirror 6 实时预览/源码编辑器、Reading View 阅读视图、
               右侧大纲目录与底部文档状态栏。
-->
<script setup lang="ts">
import { ref } from 'vue';
import MarkdownEditor from '@/components/MarkdownEditor.vue';
import OutlineSidebar from '@/components/OutlineSidebar.vue';
import ReadingView from '@/components/ReadingView.vue';
import { useNoteWorkspace } from '@/composables/useNoteWorkspace';
import { EditorMode } from '@/types';

const {
  mode,
  resolvedTheme,
  content,
  currentFilePath,
  displayFileName,
  isDirty,
  saving,
  showOutline,
  statusMessage,
  activeLine,
  documentVersion,
  isElectronHost,
  outline,
  stats,
  updateContent,
  setMode,
  toggleOutline,
  createNewNote,
  handleOpenFile,
  handleSave,
} = useNoteWorkspace();

const editorRef = ref<InstanceType<typeof MarkdownEditor> | null>(null);
const readingRef = ref<InstanceType<typeof ReadingView> | null>(null);

const MODE_OPTIONS: ReadonlyArray<{ value: EditorMode; label: string }> = [
  { value: EditorMode.LIVE_PREVIEW, label: '实时预览' },
  { value: EditorMode.SOURCE, label: '源码' },
  { value: EditorMode.READING, label: '阅读' },
];

function handleSelectHeading(lineNumber: number) {
  activeLine.value = lineNumber;
  if (mode.value === EditorMode.READING) {
    readingRef.value?.scrollToLine(lineNumber);
  } else {
    editorRef.value?.jumpToLine(lineNumber);
  }
}
</script>

<template>
  <div class="notes-shell">
    <header class="notes-toolbar">
      <div class="toolbar-left">
        <div class="file-badge" :title="currentFilePath || displayFileName">
          <span class="file-name">{{ displayFileName }}</span>
          <span v-if="isDirty" class="dirty-dot" title="有未保存更改" aria-label="有未保存更改" />
        </div>
        <span class="env-pill">{{ isElectronHost ? 'Electron 宿主' : '浏览器预览' }}</span>
      </div>

      <div class="toolbar-center" role="tablist" aria-label="编辑器视图模式">
        <button
          v-for="item in MODE_OPTIONS"
          :key="item.value"
          type="button"
          role="tab"
          class="mode-btn"
          :class="{ 'mode-btn-active': mode === item.value }"
          :aria-selected="mode === item.value"
          :aria-label="`切换到${item.label}模式`"
          @click="setMode(item.value)"
        >
          {{ item.label }}
        </button>
      </div>

      <div class="toolbar-right">
        <button
          type="button"
          class="action-btn"
          aria-label="新建空白笔记"
          @click="createNewNote"
        >
          新建
        </button>
        <button
          type="button"
          class="action-btn"
          :disabled="saving"
          aria-label="打开本地 Markdown 文件"
          @click="handleOpenFile"
        >
          打开 .md
        </button>
        <button
          type="button"
          class="action-btn action-btn-primary"
          :disabled="saving"
          aria-label="保存当前笔记"
          @click="handleSave(false)"
        >
          {{ saving ? '保存中...' : '保存' }}
        </button>
        <button
          type="button"
          class="action-btn"
          :disabled="saving"
          aria-label="另存为新的 Markdown 文件"
          @click="handleSave(true)"
        >
          另存为
        </button>
        <button
          type="button"
          class="action-btn"
          :class="{ 'action-btn-active': showOutline }"
          :aria-pressed="showOutline"
          aria-label="切换右侧大纲目录"
          @click="toggleOutline"
        >
          大纲
        </button>
      </div>
    </header>

    <div class="notes-body">
      <main class="editor-stage">
        <MarkdownEditor
          v-show="mode !== EditorMode.READING"
          ref="editorRef"
          :model-value="content"
          :mode="mode"
          :resolved-theme="resolvedTheme"
          :document-version="documentVersion"
          @update:model-value="updateContent"
          @cursor-line="(lineNo) => (activeLine = lineNo)"
        />
        <ReadingView
          v-if="mode === EditorMode.READING"
          ref="readingRef"
          :markdown="content"
        />
      </main>

      <OutlineSidebar
        v-if="showOutline"
        :headings="outline"
        :active-line="activeLine"
        @select="handleSelectHeading"
      />
    </div>

    <footer class="notes-statusbar">
      <span class="status-text">{{ statusMessage }}</span>
      <div class="status-metrics">
        <span>第 {{ activeLine }} 行</span>
        <span>{{ stats.lines }} 行</span>
        <span>{{ stats.words }} 词</span>
        <span>{{ stats.chars }} 字符</span>
        <span class="status-engine">CodeMirror 6 · Lezer</span>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.notes-shell {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--dp-bg-canvas);
}

.notes-toolbar {
  height: 46px;
  padding: 0 16px;
  background: var(--dp-bg-surface);
  border-bottom: 1px solid var(--dp-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.file-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.file-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--dp-text-primary);
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dirty-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dp-accent);
  flex-shrink: 0;
}

.env-pill {
  font-size: 11px;
  color: var(--dp-text-muted);
  background: var(--dp-bg-canvas);
  border: 1px solid var(--dp-border-subtle);
  padding: 2px 7px;
  border-radius: 999px;
  flex-shrink: 0;
}

.toolbar-center {
  display: inline-flex;
  background: var(--dp-bg-canvas);
  border: 1px solid var(--dp-border-subtle);
  border-radius: var(--dp-radius-md);
  padding: 2px;
  gap: 2px;
}

.mode-btn {
  border: none;
  background: transparent;
  color: var(--dp-text-muted);
  font-size: 12px;
  font-weight: 500;
  padding: 4px 11px;
  border-radius: var(--dp-radius-sm);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.mode-btn:hover {
  color: var(--dp-text-primary);
}

.mode-btn-active {
  background: var(--dp-bg-elevated);
  color: var(--dp-accent);
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.action-btn {
  border: 1px solid var(--dp-border-subtle);
  background: var(--dp-bg-canvas);
  color: var(--dp-text-secondary);
  font-size: 12px;
  padding: 5px 10px;
  border-radius: var(--dp-radius-md);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.action-btn:hover:not(:disabled) {
  background: var(--dp-bg-hover);
  border-color: var(--dp-border-strong);
  color: var(--dp-text-primary);
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.action-btn-primary {
  background: var(--dp-accent);
  border-color: var(--dp-accent);
  color: var(--dp-accent-text);
  font-weight: 500;
}

.action-btn-primary:hover:not(:disabled) {
  background: var(--dp-accent-hover);
  border-color: var(--dp-accent-hover);
}

.action-btn-active {
  border-color: var(--dp-accent);
  color: var(--dp-accent);
}

.notes-body {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.editor-stage {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.notes-statusbar {
  height: 28px;
  padding: 0 14px;
  background: var(--dp-bg-surface);
  border-top: 1px solid var(--dp-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--dp-text-muted);
  flex-shrink: 0;
}

.status-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status-metrics {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.status-engine {
  color: var(--dp-accent);
  font-weight: 500;
}
</style>
