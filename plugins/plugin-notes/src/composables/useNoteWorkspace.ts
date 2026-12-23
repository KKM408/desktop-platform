/**
 * @file Markdown 笔记工作台状态管理 Composable（useNoteWorkspace）
 * @description 管理编辑器三模式切换、文档内容与草稿自动暂存、本地 .md 文件打开/保存/另存为、
 *              实时大纲提取、文档统计与 Cmd/Ctrl+S 快捷键绑定（含卸载清理）。
 */

import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { ResolvedTheme } from '@desktop-platform/theme';
import { sdk } from '@desktop-platform/plugin-sdk';
import { DRAFT_STORAGE_KEY, WELCOME_MARKDOWN } from '@/constants/welcome-note';
import { computeDocumentStats, extractOutline } from '@/editor/outline';
import { extractFileName, openMarkdownFile, saveMarkdownFile } from '@/services/note-file';
import { EditorMode } from '@/types';

export function useNoteWorkspace() {
  const mode = ref<EditorMode>(EditorMode.LIVE_PREVIEW);
  const resolvedTheme = ref<ResolvedTheme>(sdk.theme.getCachedSnapshot().resolved);
  const content = ref<string>(WELCOME_MARKDOWN);
  const currentFilePath = ref<string | null>(null);
  const isDirty = ref(false);
  const saving = ref(false);
  const showOutline = ref(true);
  const statusMessage = ref('就绪');
  const activeLine = ref(1);
  const documentVersion = ref(0);

  let draftTimer: ReturnType<typeof setTimeout> | null = null;
  let unbindTheme: (() => void) | null = null;

  const isElectronHost = sdk.isElectronHost;

  const displayFileName = computed(() => {
    if (currentFilePath.value) {
      return extractFileName(currentFilePath.value);
    }
    return '未命名笔记.md';
  });

  const outline = computed(() => extractOutline(content.value));
  const stats = computed(() => computeDocumentStats(content.value));

  /** 更新文档内容并防抖写入本地草稿存储 */
  function updateContent(nextValue: string) {
    content.value = nextValue;
    isDirty.value = true;
    scheduleDraftSave(nextValue);
  }

  function scheduleDraftSave(text: string) {
    if (draftTimer !== null) {
      clearTimeout(draftTimer);
    }
    draftTimer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, text);
      } catch {
        // 忽略沙箱配额受限情况
      }
      draftTimer = null;
    }, 350);
  }

  /** 切换编辑器视图模式（实时预览 / 纯源码 / 阅读） */
  function setMode(nextMode: EditorMode) {
    mode.value = nextMode;
  }

  /** 切换右侧大纲面板显隐 */
  function toggleOutline() {
    showOutline.value = !showOutline.value;
  }

  /** 新建空白 Markdown 笔记 */
  function createNewNote() {
    currentFilePath.value = null;
    content.value = '# 未命名笔记\n\n';
    isDirty.value = true;
    documentVersion.value += 1;
    statusMessage.value = '已新建空白笔记';
    scheduleDraftSave(content.value);
  }

  /** 调用基座受控能力打开本地 .md 文件 */
  async function handleOpenFile() {
    if (saving.value) {
      return;
    }
    try {
      const opened = await openMarkdownFile();
      if (!opened) {
        return;
      }
      currentFilePath.value = opened.filePath;
      content.value = opened.content;
      isDirty.value = false;
      documentVersion.value += 1;
      statusMessage.value = `已打开 ${extractFileName(opened.filePath)} (${opened.bytesRead} B)`;
    } catch (err) {
      statusMessage.value = `打开失败：${err instanceof Error ? err.message : String(err)}`;
    }
  }

  /** 保存当前文档（已绑定路径则原地写回，否则弹出保存框） */
  async function handleSave(forceSaveAs = false) {
    if (saving.value) {
      return;
    }
    saving.value = true;
    try {
      const targetPath = forceSaveAs ? null : currentFilePath.value;
      const saved = await saveMarkdownFile(content.value, targetPath, displayFileName.value);
      if (!saved) {
        statusMessage.value = '已取消保存';
        return;
      }
      currentFilePath.value = saved.filePath;
      isDirty.value = false;
      statusMessage.value = `已保存至 ${extractFileName(saved.filePath)} (${saved.bytesWritten} B)`;
    } catch (err) {
      statusMessage.value = `保存失败：${err instanceof Error ? err.message : String(err)}`;
    } finally {
      saving.value = false;
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void handleSave(event.shiftKey);
    }
  }

  onMounted(() => {
    unbindTheme = sdk.theme.mount((snapshot) => {
      resolvedTheme.value = snapshot.resolved;
    });
    try {
      const savedDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (savedDraft !== null && savedDraft.length > 0) {
        content.value = savedDraft;
        documentVersion.value += 1;
      }
    } catch {
      // 忽略本地存储读取异常
    }
    window.addEventListener('keydown', handleKeydown);
  });

  onUnmounted(() => {
    unbindTheme?.();
    unbindTheme = null;
    window.removeEventListener('keydown', handleKeydown);
    if (draftTimer !== null) {
      clearTimeout(draftTimer);
      draftTimer = null;
    }
  });

  return {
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
  };
}
