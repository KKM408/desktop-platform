<!--
  @file 安装器无边框自定义标题栏（TitleBar）
  @description 提供 Tauri 窗口拖拽区域、品牌小图标与符合 Windows 11 习惯的最小化/关闭控制按钮。
-->
<script setup lang="ts">
import appIconUrl from '@assets/icons/32x32.png';

defineProps<{
  closeDisabled: boolean;
}>();

const emit = defineEmits<{
  minimize: [];
  close: [];
}>();
</script>

<template>
  <header class="titlebar" data-tauri-drag-region>
    <div class="titlebar-brand" data-tauri-drag-region>
      <img :src="appIconUrl" alt="" class="titlebar-icon" width="16" height="16" />
      <span class="titlebar-text" data-tauri-drag-region>PluginPlatform 安装程序</span>
    </div>

    <div class="titlebar-controls">
      <button
        type="button"
        class="win-btn"
        aria-label="最小化窗口"
        title="最小化"
        @click="emit('minimize')"
      >
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2 6h8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
        </svg>
      </button>
      <button
        type="button"
        class="win-btn win-btn-close"
        aria-label="关闭安装向导"
        :title="closeDisabled ? '安装进行中不可关闭' : '关闭'"
        :disabled="closeDisabled"
        @click="emit('close')"
      >
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path
            d="M2.5 2.5l7 7M9.5 2.5l-7 7"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>
  </header>
</template>

<style scoped>
.titlebar {
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 14px;
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-panel);
  user-select: none;
  -webkit-app-region: drag;
  flex-shrink: 0;
}

.titlebar-brand {
  display: flex;
  align-items: center;
  gap: 8px;
}

.titlebar-icon {
  display: block;
  border-radius: 4px;
}

.titlebar-text {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
}

.titlebar-controls {
  display: flex;
  height: 100%;
  -webkit-app-region: no-drag;
}

.win-btn {
  width: 42px;
  height: 100%;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.win-btn:hover:not(:disabled) {
  background: rgba(148, 163, 184, 0.12);
  color: var(--text-primary);
}

.win-btn-close:hover:not(:disabled) {
  background: #dc2626;
  color: #ffffff;
}

.win-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
</style>
