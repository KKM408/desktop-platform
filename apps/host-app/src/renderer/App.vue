<!--
  @file 基座外壳主界面（默认首页：插件中心）
  @description 组合左侧导航边栏、顶部工具栏（含全局深/浅/跟随系统主题切换）、默认插件管理中心与首次启动引导层，
               并通过 usePluginHost 管理右侧 WebContentsView 坐标同步与宿主交互。
-->
<script setup lang="ts">
import type { ThemeMode } from '@desktop-platform/shared-protocol';
import HostSidebar from '@/components/HostSidebar.vue';
import PluginCard from '@/components/PluginCard.vue';
import OnboardingModal from '@/components/OnboardingModal.vue';
import { usePluginHost } from '@/composables/usePluginHost';

const {
  plugins,
  activeMenuKey,
  showOnboarding,
  themeMode,
  contentSlotRef,
  menuGroups,
  selectPluginMenu,
  openManager,
  handleImportZip,
  handleToggle,
  handleUninstall,
  setThemeMode,
  finishOnboarding,
} = usePluginHost();

const THEME_OPTIONS: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' },
  { value: 'system', label: '跟随系统' },
];
</script>

<template>
  <div class="shell">
    <HostSidebar
      :menu-groups="menuGroups"
      :active-menu-key="activeMenuKey"
      @select-menu="selectPluginMenu"
      @open-manager="openManager"
    />

    <main class="workspace">
      <header class="topbar">
        <span>当前视图：{{ activeMenuKey === 'manager' ? '插件管理中心' : activeMenuKey }}</span>

        <div class="topbar-actions">
          <div class="theme-switcher" role="radiogroup" aria-label="全局主题模式">
            <button
              v-for="item in THEME_OPTIONS"
              :key="item.value"
              type="button"
              class="theme-btn"
              :class="{ 'theme-btn-active': themeMode === item.value }"
              :aria-pressed="themeMode === item.value"
              :aria-label="`切换全局主题为${item.label}`"
              @click="setThemeMode(item.value)"
            >
              {{ item.label }}
            </button>
          </div>
          <button
            type="button"
            class="btn-primary"
            aria-label="导入本地 .zip 插件包"
            @click="handleImportZip"
          >
            + 导入 .zip 插件
          </button>
        </div>
      </header>

      <section ref="contentSlotRef" class="content-slot">
        <div v-if="activeMenuKey === 'manager'" class="manager-panel">
          <h2>已安装插件 ({{ plugins.length }})</h2>
          <p class="hint">
            每个启用中的插件运行在独立的 WebContentsView 渲染进程与 plugin:// Origin 中，支持热拔插、权限隔离与全局主题同步。
          </p>

          <div class="plugin-grid">
            <PluginCard
              v-for="p in plugins"
              :key="p.manifest.id"
              :plugin="p"
              @toggle="handleToggle"
              @uninstall="handleUninstall"
            />
          </div>
        </div>
      </section>
    </main>

    <!-- 首次启动 Onboarding 引导层（macOS/Windows 通用） -->
    <OnboardingModal
      v-if="showOnboarding"
      :plugins="plugins"
      @finish="finishOnboarding"
    />
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  height: 100vh;
  width: 100vw;
  overflow: hidden;
  background: var(--dp-bg-canvas);
  color: var(--dp-text-primary);
}
.workspace {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.topbar {
  height: 52px;
  background: var(--dp-bg-surface);
  border-bottom: 1px solid var(--dp-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  font-size: 13px;
  color: var(--dp-text-secondary);
}
.topbar-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
.theme-switcher {
  display: inline-flex;
  align-items: center;
  background: var(--dp-bg-canvas);
  border: 1px solid var(--dp-border-subtle);
  border-radius: var(--dp-radius-md);
  padding: 2px;
  gap: 2px;
}
.theme-btn {
  border: none;
  background: transparent;
  color: var(--dp-text-muted);
  font-size: 12px;
  padding: 4px 9px;
  border-radius: var(--dp-radius-sm);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.theme-btn:hover {
  color: var(--dp-text-primary);
}
.theme-btn-active {
  background: var(--dp-accent);
  color: var(--dp-accent-text);
  font-weight: 500;
}
.content-slot {
  flex: 1;
  position: relative;
  background: var(--dp-bg-canvas);
  overflow: auto;
}
.manager-panel {
  padding: 24px;
}
.hint {
  color: var(--dp-text-muted);
  font-size: 13px;
  margin: 8px 0 20px;
}
.plugin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}
</style>
