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
  border-left: 1px solid rgba(148, 163, 184, 0.14);
  background: #0f172a;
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
  color: #94a3b8;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
}

.outline-count {
  font-size: 11px;
  color: #64748b;
  background: rgba(30, 41, 59, 0.8);
  padding: 1px 6px;
  border-radius: 999px;
}

.outline-empty {
  padding: 20px 14px;
  font-size: 12px;
  color: #64748b;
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
  color: #94a3b8;
  font-size: 12.5px;
  padding: 6px 10px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.outline-item:hover {
  background: rgba(51, 65, 85, 0.45);
  color: #f1f5f9;
}

.outline-item-active {
  background: rgba(14, 165, 233, 0.14);
  color: #38bdf8;
}

.outline-level {
  font-size: 10px;
  font-weight: 600;
  color: #475569;
  flex-shrink: 0;
}

.outline-item-active .outline-level {
  color: #38bdf8;
}

.outline-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
