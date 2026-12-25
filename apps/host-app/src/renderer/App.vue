<!--
  @file 基座外壳主界面
  @description 组合左侧 72px 极简插件图标导航轨（底部收敛为唯一设置入口）、全高主工作区
               （渲染统一系统设置中心或承载右侧插件 WebContentsView）与首次启动引导层。
-->
<script setup lang="ts">
import { HOST_LAYOUT } from '../shared/layout';
import HostSidebar from '@/components/HostSidebar.vue';
import SettingsView from '@/components/SettingsView.vue';
import OnboardingModal from '@/components/OnboardingModal.vue';
import { usePluginHost } from '@/composables/usePluginHost';

const {
  plugins,
  activeViewId,
  showOnboarding,
  themeMode,
  resolvedTheme,
  systemInfo,
  contentSlotRef,
  pluginNavItems,
  selectPlugin,
  openPluginById,
  openBrandTarget,
  openSettings,
  loadSystemInfo,
  handleImportZip,
  handleToggle,
  handleUninstall,
  setThemeMode,
  finishOnboarding,
} = usePluginHost();

const layoutVars = {
  '--host-sidebar-width': `${HOST_LAYOUT.SIDEBAR_WIDTH}px`,
};
</script>

<template>
  <div class="shell" :style="layoutVars">
    <HostSidebar
      :plugin-items="pluginNavItems"
      :active-view-id="activeViewId"
      @select-plugin="selectPlugin"
      @click-brand="openBrandTarget"
      @open-settings="openSettings"
    />

    <main class="workspace">
      <section ref="contentSlotRef" class="content-slot">
        <SettingsView
          v-if="activeViewId === 'settings'"
          :plugins="plugins"
          :theme-mode="themeMode"
          :resolved-theme="resolvedTheme"
          :system-info="systemInfo"
          @import-zip="handleImportZip"
          @toggle-plugin="handleToggle"
          @uninstall-plugin="handleUninstall"
          @open-plugin="openPluginById"
          @change-theme="setThemeMode"
          @load-system-info="loadSystemInfo"
        />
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
.content-slot {
  flex: 1;
  position: relative;
  min-height: 0;
  background: var(--dp-bg-canvas);
  overflow: hidden;
}
</style>
