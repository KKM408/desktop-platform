<!--
  @file 基座左侧导航边栏组件（HostSidebar）
  @description 展示品牌标识、按插件分组的贡献菜单列表以及底部插件中心入口按钮。
-->
<script setup lang="ts">
import type { PluginMenuGroup } from '@/composables/usePluginHost';

defineProps<{
  menuGroups: PluginMenuGroup[];
  activeMenuKey: string;
}>();

const emit = defineEmits<{
  selectMenu: [pluginId: string, menuId: string, route: string];
  openManager: [];
}>();
</script>

<template>
  <aside class="sidebar">
    <div class="brand">
      <span class="dot" />
      <div>
        <div class="brand-title">PluginPlatform</div>
        <div class="brand-sub">Electron 微内核基座</div>
      </div>
    </div>

    <nav class="nav-scroll">
      <div v-for="group in menuGroups" :key="group.pluginId" class="menu-group">
        <div class="group-header">
          <span>{{ group.pluginName }}</span>
          <span class="tag">{{ group.framework }}</span>
        </div>
        <button
          v-for="menu in group.menus"
          :key="menu.id"
          class="nav-item"
          :class="{ active: activeMenuKey === `${group.pluginId}:${menu.id}` }"
          @click="emit('selectMenu', group.pluginId, menu.id, menu.route)"
        >
          {{ menu.title }}
        </button>
      </div>
    </nav>

    <div class="sidebar-footer">
      <button
        class="nav-item manager-btn"
        :class="{ active: activeMenuKey === 'manager' }"
        @click="emit('openManager')"
      >
        插件中心 & 热拔插
      </button>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 240px;
  background: var(--dp-bg-surface);
  border-right: 1px solid var(--dp-border-subtle);
  display: flex;
  flex-direction: column;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px;
  border-bottom: 1px solid var(--dp-border-subtle);
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--dp-accent);
  box-shadow: 0 0 10px var(--dp-accent);
}
.brand-title {
  font-weight: 700;
  font-size: 15px;
  color: var(--dp-text-primary);
}
.brand-sub {
  font-size: 11px;
  color: var(--dp-text-muted);
}
.nav-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}
.menu-group {
  margin-bottom: 16px;
}
.group-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--dp-text-muted);
  margin-bottom: 6px;
  padding: 0 6px;
}
.nav-item {
  width: 100%;
  text-align: left;
  background: transparent;
  border: none;
  color: var(--dp-text-secondary);
  padding: 8px 10px;
  border-radius: var(--dp-radius-md);
  cursor: pointer;
  font-size: 13px;
  margin-bottom: 2px;
}
.nav-item:hover {
  background: var(--dp-bg-hover);
  color: var(--dp-text-primary);
}
.nav-item.active {
  background: var(--dp-accent);
  color: var(--dp-accent-text);
}
.sidebar-footer {
  padding: 12px;
  border-top: 1px solid var(--dp-border-subtle);
}
</style>
