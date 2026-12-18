<!--
  @file 基座外壳主界面（默认首页：插件中心）
  @description 组合左侧导航边栏、顶部工具栏、默认插件管理中心与首次启动 Onboarding 引导层，
               并通过 usePluginHost 管理右侧 WebContentsView 坐标同步与宿主交互。
-->
<script setup lang="ts">
import HostSidebar from '@/components/HostSidebar.vue';
import PluginCard from '@/components/PluginCard.vue';
import OnboardingModal from '@/components/OnboardingModal.vue';
import { usePluginHost } from '@/composables/usePluginHost';

const {
  plugins,
  activeMenuKey,
  showOnboarding,
  contentSlotRef,
  menuGroups,
  selectPluginMenu,
  openManager,
  handleImportZip,
  handleToggle,
  handleUninstall,
  finishOnboarding,
} = usePluginHost();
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
        <button class="btn-primary" @click="handleImportZip">+ 导入 .zip 插件</button>
      </header>

      <section ref="contentSlotRef" class="content-slot">
        <div v-if="activeMenuKey === 'manager'" class="manager-panel">
          <h2>已安装插件 ({{ plugins.length }})</h2>
          <p class="hint">
            每个启用中的插件运行在独立的 WebContentsView 渲染进程与 plugin:// Origin 中，支持热拔插与权限隔离。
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
}
.workspace {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.topbar {
  height: 52px;
  background: #1e293b;
  border-bottom: 1px solid #334155;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  font-size: 13px;
}
.content-slot {
  flex: 1;
  position: relative;
  background: #0f172a;
  overflow: auto;
}
.manager-panel {
  padding: 24px;
}
.hint {
  color: #94a3b8;
  font-size: 13px;
  margin: 8px 0 20px;
}
.plugin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}
</style>
