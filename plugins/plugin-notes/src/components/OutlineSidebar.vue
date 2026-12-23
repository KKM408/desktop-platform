<!--
  @file 实时大纲目录侧边栏（OutlineSidebar）
  @description 按 H1~H6 缩进展示当前文档标题层级，点击条目触发编辑器或阅读视图平滑定位至对应行。
-->
<script setup lang="ts">
import type { OutlineHeading } from '@/types';

defineProps<{
  headings: OutlineHeading[];
  activeLine: number;
}>();

const emit = defineEmits<{
  select: [lineNumber: number];
}>();
</script>

<template>
  <aside class="outline-pane" aria-label="文档大纲目录">
    <div class="outline-header">
      <span>大纲目录</span>
      <span class="outline-count">{{ headings.length }}</span>
    </div>

    <div v-if="headings.length === 0" class="outline-empty">
      输入 `# 标题` 自动生成目录大纲
    </div>

    <nav v-else class="outline-list">
      <button
        v-for="item in headings"
        :key="item.id"
        type="button"
        class="outline-item"
        :class="{ 'outline-item-active': item.lineNumber === activeLine }"
        :style="{ paddingLeft: `${10 + (item.level - 1) * 12}px` }"
        :aria-label="`跳转到第 ${item.lineNumber} 行：${item.text}`"
        @click="emit('select', item.lineNumber)"
      >
        <span class="outline-level">H{{ item.level }}</span>
        <span class="outline-text">{{ item.text }}</span>
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.outline-pane {
  width: 230px;
  flex-shrink: 0;
  border-left: 1px solid var(--dp-border-subtle);
  background: var(--dp-bg-surface);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.outline-header {
  height: 38px;
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  color: var(--dp-text-muted);
  border-bottom: 1px solid var(--dp-border-subtle);
}

.outline-count {
  font-size: 11px;
  color: var(--dp-text-muted);
  background: var(--dp-bg-canvas);
  padding: 1px 6px;
  border-radius: 999px;
}

.outline-empty {
  padding: 20px 14px;
  font-size: 12px;
  color: var(--dp-text-muted);
  line-height: 1.6;
}

.outline-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.outline-item {
  width: 100%;
  border: none;
  background: transparent;
  color: var(--dp-text-secondary);
  font-size: 12.5px;
  padding: 6px 10px;
  border-radius: var(--dp-radius-md);
  display: flex;
  align-items: center;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.outline-item:hover {
  background: var(--dp-bg-hover);
  color: var(--dp-text-primary);
}

.outline-item-active {
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
}

.outline-level {
  font-size: 10px;
  font-weight: 600;
  color: var(--dp-text-muted);
  flex-shrink: 0;
}

.outline-item-active .outline-level {
  color: var(--dp-accent);
}

.outline-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
