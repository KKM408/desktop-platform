<!--
  @file 图标按钮组件（IconButton）
  @description 基于 SvgIcon 封装的幽灵态（Ghost）图标按钮：默认仅展示图标，悬停呈现 6px 圆角浅背景，
               按下时背景进一步加深并在松开/点击结束后恢复默认样式，自动适配深浅主题 Token。
-->
<script setup lang="ts">
import { computed, type CSSProperties } from 'vue';
import SvgIcon from '@/components/SvgIcon.vue';

const props = withDefaults(
  defineProps<{
    /** SvgIcon 图标名称（对应 src/renderer/assets/icons/ 下的 SVG 文件名） */
    icon: string;
    /** 按钮热区宽高（px 或 CSS 长度），默认 30px */
    buttonSize?: number | string;
    /** 内部图标尺寸（px 或 CSS 长度），默认 16px */
    iconSize?: number | string;
    /** 图标颜色：支持单色字符串或双色/多色数组 */
    color?: string | readonly string[];
    /** 找不到目标图标时的兜底图标名 */
    fallback?: string;
    /** 原生 Tooltip 提示文本 */
    title?: string;
    /** 无障碍标签（未传时优先使用 title） */
    ariaLabel?: string;
    /** 是否禁用 */
    disabled?: boolean;
  }>(),
  {
    buttonSize: 30,
    iconSize: 16,
    color: undefined,
    fallback: undefined,
    title: undefined,
    ariaLabel: undefined,
    disabled: false,
  }
);

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

const buttonStyle = computed<CSSProperties>(() => {
  const dimension =
    typeof props.buttonSize === 'number' ? `${props.buttonSize}px` : props.buttonSize;
  return {
    width: dimension,
    height: dimension,
  };
});

const resolvedAriaLabel = computed(() => {
  if (props.ariaLabel) {
    return props.ariaLabel;
  }
  return props.title;
});

function handleClick(event: MouseEvent) {
  if (props.disabled) {
    return;
  }
  emit('click', event);
}
</script>

<template>
  <button
    type="button"
    class="icon-button"
    :style="buttonStyle"
    :title="title"
    :aria-label="resolvedAriaLabel"
    :disabled="disabled"
    @click="handleClick"
  >
    <SvgIcon :name="icon" :size="iconSize" :color="color" :fallback="fallback" />
  </button>
</template>

<style scoped>
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dp-text-secondary);
  cursor: pointer;
  user-select: none;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.icon-button:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dp-bg-hover) 62%, transparent);
  color: var(--dp-text-primary);
}

.icon-button:active:not(:disabled) {
  background: color-mix(in srgb, var(--dp-bg-hover) 70%, var(--dp-border-strong));
  color: var(--dp-text-primary);
}

.icon-button:focus-visible {
  outline: 2px solid var(--dp-accent);
  outline-offset: 1px;
}

.icon-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
