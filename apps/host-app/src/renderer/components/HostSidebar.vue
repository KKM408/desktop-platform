<!--
  @file 基座左侧窄图标导航轨（HostSidebar）
  @description 72px 极简垂直导航轨：顶部展示应用品牌图标（直达 AI 助手），中部按「图标 + 短名称」渲染各已启用插件入口，
               底部收敛为唯一的极简纯图标系统设置入口，不再展开插件内部子路由。
-->
<script setup lang="ts">
import appIconUrl from '@assets/icons/128x128@2x.png';
import SvgIcon from '@/components/SvgIcon.vue';
import type { PluginNavItem } from '@/composables/usePluginHost';

defineProps<{
  pluginItems: PluginNavItem[];
  activeViewId: string;
}>();

const emit = defineEmits<{
  selectPlugin: [item: PluginNavItem];
  clickBrand: [];
  openSettings: [];
}>();
</script>

<template>
  <aside class="rail" aria-label="插件主导航">
    <button
      type="button"
      class="brand-btn"
      title="PluginPlatform · 打开 AI 助手"
      aria-label="打开 AI 助手"
      @click="emit('clickBrand')"
    >
      <img :src="appIconUrl" alt="PluginPlatform" class="brand-logo" width="38" height="38" />
    </button>

    <nav class="rail-nav" aria-label="已启用插件入口">
      <button
        v-for="item in pluginItems"
        :key="item.pluginId"
        type="button"
        class="rail-item"
        :class="{ 'rail-item-active': activeViewId === item.pluginId }"
        :title="item.name"
        :aria-label="`切换到插件：${item.name}`"
        :aria-current="activeViewId === item.pluginId ? 'page' : undefined"
        @click="emit('selectPlugin', item)"
      >
        <span class="rail-indicator" aria-hidden="true" />
        <span class="rail-icon">
          <SvgIcon
            :name="item.icon"
            :active="activeViewId === item.pluginId"
            :size="22"
            fallback="puzzle"
          />
        </span>
        <span class="rail-label">{{ item.shortName || item.name }}</span>
      </button>
    </nav>

    <div class="rail-divider" aria-hidden="true" />

    <div class="rail-footer">
      <button
        type="button"
        class="rail-utility-btn"
        :class="{ 'rail-utility-btn-active': activeViewId === 'settings' }"
        title="系统设置 (⌘, / Ctrl+,)"
        aria-label="打开系统设置"
        :aria-current="activeViewId === 'settings' ? 'page' : undefined"
        @click="emit('openSettings')"
      >
        <span class="rail-utility-icon">
          <SvgIcon
            name="settings"
            :size="18"
            :active="activeViewId === 'settings'"
          />
        </span>
      </button>
    </div>
  </aside>
</template>

<style scoped>
.rail {
  width: var(--host-sidebar-width);
  flex-shrink: 0;
  background: var(--dp-bg-surface);
  border-right: 1px solid var(--dp-border-subtle);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 14px 0 12px;
  user-select: none;
}

.brand-btn {
  border: none;
  background: transparent;
  padding: 0;
  margin-bottom: 18px;
  cursor: pointer;
  border-radius: 10px;
  transition: transform 0.16s ease;
}

.brand-btn:hover {
  transform: scale(1.05);
}

.brand-logo {
  display: block;
  border-radius: 10px;
  box-shadow: 0 4px 12px rgba(2, 132, 199, 0.22);
}

.rail-nav {
  flex: 1;
  width: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
}

.rail-nav::-webkit-scrollbar {
  width: 3px;
  height: 0;
}

.rail-divider {
  width: 32px;
  height: 1px;
  background: var(--dp-border-subtle);
  margin: 10px 0;
  flex-shrink: 0;
}

.rail-footer {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 2px 0 0;
  flex-shrink: 0;
}

.rail-utility-btn {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dp-text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}

.rail-utility-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.24s ease;
}

.rail-utility-btn:hover {
  background: var(--dp-bg-hover);
  color: var(--dp-text-primary);
}

.rail-utility-btn:hover .rail-utility-icon {
  transform: rotate(30deg);
}

.rail-utility-btn-active {
  background: var(--dp-bg-elevated);
  border-color: var(--dp-border-strong);
  color: var(--dp-accent);
}

.rail-utility-btn-active:hover {
  background: var(--dp-bg-elevated);
  color: var(--dp-accent);
}

.rail-item {
  position: relative;
  width: calc(var(--host-sidebar-width) - 12px);
  border: none;
  background: transparent;
  color: var(--dp-text-muted);
  border-radius: 10px;
  padding: 9px 4px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.rail-item:hover {
  background: var(--dp-bg-hover);
  color: var(--dp-text-primary);
}

.rail-item-active {
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
}

.rail-item-active:hover {
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
}

.rail-indicator {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 0;
  border-radius: 0 3px 3px 0;
  background: var(--dp-accent);
  transition: height 0.16s ease;
}

.rail-item-active .rail-indicator {
  height: 22px;
}

.rail-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 22px;
}

.rail-label {
  max-width: calc(var(--host-sidebar-width) - 16px);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.25;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
