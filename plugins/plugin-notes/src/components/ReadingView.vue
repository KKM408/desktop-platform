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
  background: var(--dp-bg-canvas);
  padding: 28px 36px 96px;
}

.reading-prose {
  max-width: 780px;
  margin: 0 auto;
  color: var(--dp-text-primary);
  font-size: 15px;
  line-height: 1.8;
}

.reading-prose :deep(h1) {
  font-size: 1.85em;
  font-weight: 700;
  color: var(--dp-text-primary);
  margin: 0 0 14px;
  letter-spacing: -0.02em;
}

.reading-prose :deep(h2) {
  font-size: 1.42em;
  font-weight: 650;
  color: var(--dp-text-primary);
  margin: 26px 0 12px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--dp-border-subtle);
}

.reading-prose :deep(h3) {
  font-size: 1.2em;
  font-weight: 600;
  color: var(--dp-text-primary);
  margin: 20px 0 8px;
}

.reading-prose :deep(p) {
  margin: 10px 0;
}

.reading-prose :deep(blockquote) {
  margin: 14px 0;
  padding: 8px 16px;
  border-left: 3px solid var(--dp-accent);
  background: var(--dp-accent-soft);
  border-radius: 0 var(--dp-radius-md) var(--dp-radius-md) 0;
  color: var(--dp-text-secondary);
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
  color: var(--dp-text-muted);
  text-decoration: line-through;
}

.reading-prose :deep(.reading-checkbox) {
  accent-color: var(--dp-accent);
  transform: translateY(1px);
}

.reading-prose :deep(code) {
  font-family: var(--dp-font-mono);
  font-size: 0.88em;
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
  padding: 2px 6px;
  border-radius: var(--dp-radius-sm);
}

.reading-prose :deep(pre) {
  margin: 14px 0;
  padding: 14px 16px;
  background: var(--dp-bg-surface);
  border: 1px solid var(--dp-border-subtle);
  border-radius: var(--dp-radius-lg);
  overflow-x: auto;
}

.reading-prose :deep(pre code) {
  background: transparent;
  padding: 0;
  color: var(--dp-text-secondary);
  font-size: 13.5px;
  line-height: 1.6;
}

.reading-prose :deep(hr) {
  border: none;
  height: 1px;
  margin: 22px 0;
  background: linear-gradient(90deg, transparent, var(--dp-border-strong), transparent);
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
  border: 1px solid var(--dp-border-subtle);
  text-align: left;
}

.reading-prose :deep(th) {
  background: var(--dp-bg-surface);
  color: var(--dp-text-primary);
  font-weight: 600;
}

.reading-prose :deep(a) {
  color: var(--dp-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
