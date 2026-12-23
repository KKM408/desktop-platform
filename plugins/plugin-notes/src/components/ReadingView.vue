<!--
  @file Markdown 静态阅读视图组件（ReadingView）
  @description 使用 markdown-it（禁用 raw HTML 防 XSS）呈现纯净阅读排版，并支持大纲行号滚动定位。
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { renderReadingHtml } from '@/editor/reading-renderer';

const props = defineProps<{
  markdown: string;
}>();

const containerRef = ref<HTMLDivElement | null>(null);
const renderedHtml = computed(() => renderReadingHtml(props.markdown));

/** 平滑滚动至指定源行号对应的标题元素 */
function scrollToLine(lineNumber: number) {
  if (!containerRef.value) {
    return;
  }
  const heading = containerRef.value.querySelector(`[data-line="${lineNumber}"]`);
  if (heading) {
    heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

defineExpose({ scrollToLine });
</script>

<template>
  <div ref="containerRef" class="reading-scroll">
    <article class="reading-prose" v-html="renderedHtml" />
  </div>
</template>

<style scoped>
.reading-scroll {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  background: #0b1120;
  padding: 28px 36px 96px;
}

.reading-prose {
  max-width: 780px;
  margin: 0 auto;
  color: #e2e8f0;
  font-size: 15px;
  line-height: 1.8;
}

.reading-prose :deep(h1) {
  font-size: 1.85em;
  font-weight: 700;
  color: #f8fafc;
  margin: 0 0 14px;
  letter-spacing: -0.02em;
}

.reading-prose :deep(h2) {
  font-size: 1.42em;
  font-weight: 650;
  color: #f1f5f9;
  margin: 26px 0 12px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.16);
}

.reading-prose :deep(h3) {
  font-size: 1.2em;
  font-weight: 600;
  color: #e2e8f0;
  margin: 20px 0 8px;
}

.reading-prose :deep(p) {
  margin: 10px 0;
}

.reading-prose :deep(blockquote) {
  margin: 14px 0;
  padding: 8px 16px;
  border-left: 3px solid #0ea5e9;
  background: rgba(14, 165, 233, 0.08);
  border-radius: 0 6px 6px 0;
  color: #cbd5e1;
}

.reading-prose :deep(ul),
.reading-prose :deep(ol) {
  margin: 10px 0;
  padding-left: 24px;
}

.reading-prose :deep(li) {
  margin: 4px 0;
}

.reading-prose :deep(li.task-item) {
  list-style: none;
  margin-left: -20px;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.reading-prose :deep(li.task-item-done) {
  color: #64748b;
  text-decoration: line-through;
}

.reading-prose :deep(.reading-checkbox) {
  accent-color: #0284c7;
  transform: translateY(1px);
}

.reading-prose :deep(code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.88em;
  background: rgba(56, 189, 248, 0.12);
  color: #7dd3fc;
  padding: 2px 6px;
  border-radius: 4px;
}

.reading-prose :deep(pre) {
  margin: 14px 0;
  padding: 14px 16px;
  background: #111b2e;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  overflow-x: auto;
}

.reading-prose :deep(pre code) {
  background: transparent;
  padding: 0;
  color: #cbd5e1;
  font-size: 13.5px;
  line-height: 1.6;
}

.reading-prose :deep(hr) {
  border: none;
  height: 1px;
  margin: 22px 0;
  background: linear-gradient(90deg, transparent, rgba(148, 163, 184, 0.35), transparent);
}

.reading-prose :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 16px 0;
  font-size: 14px;
}

.reading-prose :deep(th),
.reading-prose :deep(td) {
  padding: 8px 12px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  text-align: left;
}

.reading-prose :deep(th) {
  background: rgba(30, 41, 59, 0.75);
  color: #f8fafc;
  font-weight: 600;
}

.reading-prose :deep(a) {
  color: #38bdf8;
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
