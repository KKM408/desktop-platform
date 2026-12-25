<!--
  @file 通用 SVG 雪碧图图标组件（SvgIcon）
  @description 基于 vite-plugin-svg-icons-ng 自动扫描 src/renderer/assets/icons/ 目录并注入 SVG Sprite；
               放入目录的 .svg 文件无需手动引入，直接按文件名（子目录以 '-' 拼接）使用。
               同时支持单色字符串与多色数组（按位映射为 --icon-color-1 / --icon-color-2 ...）及缺失回退。
-->
<script setup lang="ts">
import { computed, type CSSProperties } from 'vue';
import iconIds from 'virtual:svg-icons/ids';

const ICON_PREFIX = 'icon-';
const ACTIVE_SECONDARY_COLOR = 'color-mix(in srgb, currentColor 18%, transparent)';
const registeredIconIds = new Set<string>(iconIds);

const props = withDefaults(
  defineProps<{
    /** 图标名称（对应 src/renderer/assets/icons/ 下的文件名，子目录用 '-' 连接） */
    name?: string;
    /** 图标宽高尺寸（数值按 px 处理，也可传 CSS 长度字符串） */
    size?: number | string;
    /** 图标颜色：字符串设置主色；数组按位映射至 --icon-color-1、--icon-color-2 ... */
    color?: string | readonly string[];
    /** 激活态柔光填充开关：未显式传入第二色值时，自动给 --icon-color-2 注入主题柔光色 */
    active?: boolean;
    /** 目标图标不存在时的兜底图标名 */
    fallback?: string;
    /** 无障碍标签；未传时作为装饰性图标隐藏 */
    ariaLabel?: string;
  }>(),
  {
    name: '',
    size: 20,
    color: undefined,
    active: false,
    fallback: undefined,
    ariaLabel: undefined,
  }
);

function toSymbolId(rawName: string): string {
  return rawName.startsWith(ICON_PREFIX) ? rawName : `${ICON_PREFIX}${rawName}`;
}

const resolvedSymbolId = computed(() => {
  const trimmedName = props.name.trim();
  if (trimmedName) {
    const candidate = toSymbolId(trimmedName);
    if (registeredIconIds.has(candidate)) {
      return candidate;
    }
  }
  if (props.fallback) {
    const fallbackId = toSymbolId(props.fallback.trim());
    if (registeredIconIds.has(fallbackId)) {
      return fallbackId;
    }
  }
  return trimmedName ? toSymbolId(trimmedName) : '';
});

const iconStyle = computed<CSSProperties & Record<string, string>>(() => {
  const dimension = typeof props.size === 'number' ? `${props.size}px` : props.size;
  const style: CSSProperties & Record<string, string> = {
    width: dimension,
    height: dimension,
  };

  if (Array.isArray(props.color)) {
    const primaryColor = props.color[0];
    if (primaryColor) {
      style.color = primaryColor;
    }
    props.color.forEach((value, index) => {
      if (value) {
        style[`--icon-color-${index + 1}`] = value;
      }
    });
  } else if (typeof props.color === 'string' && props.color) {
    style.color = props.color;
    style['--icon-color-1'] = props.color;
  }

  if (props.active && !style['--icon-color-2']) {
    style['--icon-color-2'] = ACTIVE_SECONDARY_COLOR;
  }

  return style;
});
</script>

<template>
  <svg
    v-if="resolvedSymbolId"
    class="svg-icon"
    :style="iconStyle"
    :role="ariaLabel ? 'img' : undefined"
    :aria-label="ariaLabel"
    :aria-hidden="ariaLabel ? undefined : 'true'"
    focusable="false"
  >
    <use :href="`#${resolvedSymbolId}`" />
  </svg>
</template>

<style scoped>
.svg-icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
  overflow: hidden;
}
</style>
