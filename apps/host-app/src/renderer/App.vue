<!--
  @file 基座外壳主界面（默认首页：插件中心）
  @description 渲染左侧贡献菜单栏、顶部工具栏、默认插件管理中心（启停/卸载/.zip 热导入）、
               首次启动 Onboarding 引导层，并通过 ResizeObserver 同步右侧 WebContentsView 坐标。
-->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { InstalledPluginInfo } from '@desktop-platform/shared-protocol';

const plugins = ref<InstalledPluginInfo[]>([]);
const activeMenuKey = ref<string>('manager');
const showOnboarding = ref(false);
const contentSlotRef = ref<HTMLElement | null>(null);
let resizeObserver: ResizeObserver | null = null;
let unbindPluginsChanged: (() => void) | null = null;

const menuGroups = computed(() =>
  plugins.value
    .filter((p) => p.enabled)
    .map((p) => ({
      pluginId: p.manifest.id,
      pluginName: p.manifest.name,
      framework: p.manifest.framework,
      menus: [...(p.manifest.contributes?.menus ?? [])].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0)
      ),
    }))
);

function syncBounds() {
  if (!contentSlotRef.value || !window.hostAPI) return;
  const rect = contentSlotRef.value.getBoundingClientRect();
  window.hostAPI.updateBounds({
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  });
}

async function selectPluginMenu(pluginId: string, menuId: string, route: string) {
  activeMenuKey.value = `${pluginId}:${menuId}`;
  await window.hostAPI.setViewVisible(true);
  syncBounds();
  await window.hostAPI.activatePlugin(pluginId, route);
}

async function openManager() {
  activeMenuKey.value = 'manager';
  await window.hostAPI.setViewVisible(false);
}

async function handleImportZip() {
  try {
    const installed = await window.hostAPI.installZip();
    if (installed) {
      plugins.value = await window.hostAPI.listPlugins();
    }
  } catch (err) {
    alert(err instanceof Error ? err.message : String(err));
  }
}

async function handleToggle(plugin: InstalledPluginInfo) {
  await window.hostAPI.togglePlugin(plugin.manifest.id, !plugin.enabled);
  plugins.value = await window.hostAPI.listPlugins();
}

async function handleUninstall(pluginId: string) {
  await window.hostAPI.uninstallPlugin(pluginId);
  plugins.value = await window.hostAPI.listPlugins();
}

async function finishOnboarding() {
  await window.hostAPI.completeOnboarding();
  showOnboarding.value = false;
}

onMounted(async () => {
  if (!window.hostAPI) return;
  plugins.value = await window.hostAPI.listPlugins();
  const ob = await window.hostAPI.getOnboardingState();
  showOnboarding.value = !ob.completed;
  if (showOnboarding.value) {
    await window.hostAPI.setViewVisible(false);
  }

  unbindPluginsChanged = window.hostAPI.onPluginsChanged((next) => {
    plugins.value = next;
  });

  if (contentSlotRef.value) {
    resizeObserver = new ResizeObserver(syncBounds);
    resizeObserver.observe(contentSlotRef.value);
    syncBounds();
  }
});

onUnmounted(() => {
  resizeObserver?.disconnect();
  unbindPluginsChanged?.();
});
</script>

<template>
  <div class="shell">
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
            @click="selectPluginMenu(group.pluginId, menu.id, menu.route)"
          >
            {{ menu.title }}
          </button>
        </div>
      </nav>

      <div class="sidebar-footer">
        <button
          class="nav-item manager-btn"
          :class="{ active: activeMenuKey === 'manager' }"
          @click="openManager"
        >
          插件中心 & 热拔插
        </button>
      </div>
    </aside>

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
            <div v-for="p in plugins" :key="p.manifest.id" class="plugin-card">
              <div class="card-top">
                <div>
                  <strong>{{ p.manifest.name }}</strong>
                  <span class="version">v{{ p.manifest.version }}</span>
                </div>
                <span class="tag">{{ p.manifest.framework }}</span>
              </div>
              <div class="card-id">{{ p.manifest.id }} · {{ p.source }}</div>
              <div class="perms">
                权限: {{ p.manifest.permissions.join(', ') || '无' }}
              </div>
              <div class="card-actions">
                <button class="btn-secondary" @click="handleToggle(p)">
                  {{ p.enabled ? '停用' : '启用' }}
                </button>
                <button
                  v-if="p.source === 'user'"
                  class="btn-danger"
                  @click="handleUninstall(p.manifest.id)"
                >
                  卸载
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>

    <!-- 首次启动 Onboarding 引导层（macOS/Windows 通用） -->
    <div v-if="showOnboarding" class="onboarding-mask">
      <div class="onboarding-card">
        <h2>欢迎使用 PluginPlatform</h2>
        <p>已检测到 {{ plugins.length }} 个预置插件，您随时可在插件中心热拔插扩展模块。</p>
        <ul>
          <li v-for="p in plugins" :key="p.manifest.id">
            ✅ {{ p.manifest.name }} ({{ p.manifest.framework }})
          </li>
        </ul>
        <button class="btn-primary" @click="finishOnboarding">开始使用</button>
      </div>
    </div>
  </div>
</template>

<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #e2e8f0; }
.shell { display: flex; height: 100vh; width: 100vw; overflow: hidden; }
.sidebar { width: 240px; background: #1e293b; border-right: 1px solid #334155; display: flex; flex-direction: column; }
.brand { display: flex; align-items: center; gap: 10px; padding: 16px; border-bottom: 1px solid #334155; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 10px #38bdf8; }
.brand-title { font-weight: 700; font-size: 15px; }
.brand-sub { font-size: 11px; color: #94a3b8; }
.nav-scroll { flex: 1; overflow-y: auto; padding: 12px; }
.menu-group { margin-bottom: 16px; }
.group-header { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #94a3b8; margin-bottom: 6px; padding: 0 6px; }
.tag { font-size: 10px; background: #334155; color: #38bdf8; padding: 2px 6px; border-radius: 4px; text-transform: uppercase; }
.nav-item { width: 100%; text-align: left; background: transparent; border: none; color: #cbd5e1; padding: 8px 10px; border-radius: 6px; cursor: pointer; font-size: 13px; margin-bottom: 2px; }
.nav-item:hover { background: #334155; }
.nav-item.active { background: #0284c7; color: #fff; }
.sidebar-footer { padding: 12px; border-top: 1px solid #334155; }
.workspace { flex: 1; display: flex; flex-direction: column; }
.topbar { height: 52px; background: #1e293b; border-bottom: 1px solid #334155; display: flex; align-items: center; justify-content: space-between; padding: 0 20px; font-size: 13px; }
.content-slot { flex: 1; position: relative; background: #0f172a; overflow: auto; }
.manager-panel { padding: 24px; }
.hint { color: #94a3b8; font-size: 13px; margin: 8px 0 20px; }
.plugin-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.plugin-card { background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
.card-top { display: flex; justify-content: space-between; align-items: center; }
.version { font-size: 12px; color: #94a3b8; margin-left: 6px; }
.card-id, .perms { font-size: 12px; color: #94a3b8; }
.card-actions { display: flex; gap: 8px; margin-top: 8px; }
.btn-primary { background: #0284c7; color: #fff; border: none; padding: 7px 14px; border-radius: 6px; cursor: pointer; font-size: 13px; }
.btn-secondary { background: #334155; color: #e2e8f0; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 12px; }
.btn-danger { background: #dc2626; color: #fff; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 12px; }
.onboarding-mask { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 999; }
.onboarding-card { width: 460px; background: #1e293b; border: 1px solid #475569; border-radius: 14px; padding: 28px; display: flex; flex-direction: column; gap: 14px; }
.onboarding-card ul { list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: #cbd5e1; }
</style>
