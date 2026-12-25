<!--
  @file 基座统一系统设置中心（SettingsView）
  @description 收口所有宿主级配置能力：左侧分组式二级导航（插件管理 / 外观与主题 / 存储与关于），
               右侧居中卡片流展示，统一承载原「插件中心」与顶栏主题/导入操作。
-->
<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import type {
  HostSystemInfo,
  InstalledPluginInfo,
  ResolvedTheme,
  ThemeMode,
} from '@desktop-platform/shared-protocol';
import SvgIcon from '@/components/SvgIcon.vue';

type SettingsTabId = 'plugins' | 'appearance' | 'about';

const props = defineProps<{
  plugins: InstalledPluginInfo[];
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  systemInfo: HostSystemInfo | null;
}>();

const emit = defineEmits<{
  importZip: [];
  togglePlugin: [plugin: InstalledPluginInfo];
  uninstallPlugin: [pluginId: string];
  openPlugin: [pluginId: string];
  changeTheme: [mode: ThemeMode];
  loadSystemInfo: [];
}>();

const activeTab = ref<SettingsTabId>('plugins');
const copiedPathKey = ref<'userData' | 'plugins' | null>(null);
let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

const THEME_CARDS: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' },
  { value: 'system', label: '跟随系统' },
];

const shortcutHint = computed(() => {
  if (typeof navigator !== 'undefined' && navigator.platform.toLowerCase().includes('mac')) {
    return '⌘ ,';
  }
  return 'Ctrl ,';
});

const themeStatusLabel = computed(() => {
  if (props.themeMode === 'dark') {
    return '当前：深色模式';
  }
  if (props.themeMode === 'light') {
    return '当前：浅色模式';
  }
  const resolvedLabel = props.resolvedTheme === 'light' ? '浅色' : '深色';
  return `当前：跟随系统（解析为${resolvedLabel}）`;
});

const runtimeSummary = computed(() => {
  const info = props.systemInfo;
  if (!info) {
    return '---';
  }
  const parts = [
    info.electronVersion ? `Electron ${info.electronVersion}` : null,
    info.chromeVersion ? `Chromium ${info.chromeVersion}` : null,
    info.nodeVersion ? `Node ${info.nodeVersion}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' / ') : '---';
});

watch(activeTab, (nextTab) => {
  if (nextTab === 'about') {
    emit('loadSystemInfo');
  }
});

async function copyDirectoryPath(key: 'userData' | 'plugins', value: string | undefined) {
  if (!value || typeof navigator === 'undefined' || !navigator.clipboard) {
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
    copiedPathKey.value = key;
    if (copyResetTimer) {
      clearTimeout(copyResetTimer);
    }
    copyResetTimer = setTimeout(() => {
      copiedPathKey.value = null;
      copyResetTimer = null;
    }, 1600);
  } catch {
    // 剪贴板不可用时静默忽略
  }
}

onUnmounted(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
});
</script>

<template>
  <div class="settings-layout">
    <aside class="settings-subnav" aria-label="系统设置分组导航">
      <div class="subnav-header">
        <h1 class="subnav-title">系统设置</h1>
        <span class="kbd-chip" title="打开系统设置快捷键">{{ shortcutHint }}</span>
      </div>

      <div class="subnav-group-label">通用</div>
      <button
        type="button"
        class="subnav-item"
        :class="{ 'subnav-item-active': activeTab === 'plugins' }"
        aria-label="切换到插件管理设置"
        :aria-current="activeTab === 'plugins' ? 'page' : undefined"
        @click="activeTab = 'plugins'"
      >
        <SvgIcon name="puzzle" :size="16" :active="activeTab === 'plugins'" />
        <span class="subnav-item-text">插件管理</span>
        <span class="subnav-badge">{{ plugins.length }}</span>
      </button>

      <button
        type="button"
        class="subnav-item"
        :class="{ 'subnav-item-active': activeTab === 'appearance' }"
        aria-label="切换到外观与主题设置"
        :aria-current="activeTab === 'appearance' ? 'page' : undefined"
        @click="activeTab = 'appearance'"
      >
        <SvgIcon name="sun" :size="16" :active="activeTab === 'appearance'" />
        <span class="subnav-item-text">外观与主题</span>
      </button>

      <div class="subnav-group-label">系统</div>
      <button
        type="button"
        class="subnav-item"
        :class="{ 'subnav-item-active': activeTab === 'about' }"
        aria-label="切换到存储与关于"
        :aria-current="activeTab === 'about' ? 'page' : undefined"
        @click="activeTab = 'about'"
      >
        <SvgIcon name="info" :size="16" :active="activeTab === 'about'" />
        <span class="subnav-item-text">存储与关于</span>
      </button>
    </aside>

    <div class="settings-content">
      <!-- 插件管理 -->
      <section v-if="activeTab === 'plugins'" class="settings-panel" aria-label="插件管理">
        <header class="panel-header">
          <div>
            <h2 class="panel-title">插件管理</h2>
            <p class="panel-desc">
              每个启用中的插件运行在独立的 WebContentsView 与 plugin:// 沙箱中，支持热拔插、权限隔离与全局主题同步。
            </p>
          </div>
          <button
            type="button"
            class="btn-primary panel-action-btn"
            aria-label="导入本地 .zip 插件包"
            @click="emit('importZip')"
          >
            + 导入 .zip 插件
          </button>
        </header>

        <div class="install-tip-banner">
          <SvgIcon name="upload" :size="18" />
          <div>
            <div class="banner-title">支持本地 .zip 插件包免重启热安装</div>
            <div class="banner-sub">
              自动校验 manifest.json 与能力权限声明，安装后即时出现在左侧导航轨。
            </div>
          </div>
        </div>

        <div v-if="plugins.length === 0" class="empty-state">
          暂无已安装插件，点击右上角「+ 导入 .zip 插件」安装扩展模块。
        </div>

        <div v-else class="plugin-list">
          <article v-for="plugin in plugins" :key="plugin.manifest.id" class="plugin-row">
            <div class="plugin-main">
              <div class="plugin-avatar" :class="{ 'plugin-avatar-disabled': !plugin.enabled }">
                <SvgIcon
                  :name="plugin.manifest.icon"
                  :active="plugin.enabled"
                  :size="20"
                  fallback="puzzle"
                />
              </div>

              <div class="plugin-info">
                <div class="plugin-head">
                  <strong class="plugin-name">{{ plugin.manifest.name }}</strong>
                  <span class="plugin-version">v{{ plugin.manifest.version }}</span>
                  <span class="tag">{{ plugin.manifest.framework }}</span>
                </div>
                <div class="plugin-meta">
                  {{ plugin.manifest.id }} · {{ plugin.source }}
                </div>
                <div class="perm-list">
                  <template v-if="plugin.manifest.permissions.length > 0">
                    <span
                      v-for="perm in plugin.manifest.permissions"
                      :key="perm"
                      class="perm-chip"
                    >
                      {{ perm }}
                    </span>
                  </template>
                  <span v-else class="perm-chip">无额外权限</span>
                </div>
              </div>
            </div>

            <div class="plugin-actions">
              <button
                v-if="plugin.enabled"
                type="button"
                class="btn-ghost"
                :aria-label="`打开插件：${plugin.manifest.name}`"
                @click="emit('openPlugin', plugin.manifest.id)"
              >
                打开
              </button>
              <button
                v-if="plugin.source === 'user'"
                type="button"
                class="btn-danger"
                :aria-label="`卸载插件：${plugin.manifest.name}`"
                @click="emit('uninstallPlugin', plugin.manifest.id)"
              >
                卸载
              </button>
              <button
                type="button"
                role="switch"
                class="toggle-switch"
                :class="{ 'toggle-switch-on': plugin.enabled }"
                :aria-checked="plugin.enabled"
                :aria-label="`${plugin.enabled ? '停用' : '启用'}插件：${plugin.manifest.name}`"
                @click="emit('togglePlugin', plugin)"
              >
                <span class="toggle-thumb" aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- 外观与主题 -->
      <section v-else-if="activeTab === 'appearance'" class="settings-panel" aria-label="外观与主题">
        <header class="panel-header">
          <div>
            <h2 class="panel-title">外观与主题</h2>
            <p class="panel-desc">切换全局配色方案，实时同步至基座外壳及所有运行中的插件视图。</p>
          </div>
        </header>

        <div class="settings-card">
          <div class="card-header">
            <span class="card-title">主题模式</span>
            <span class="card-meta">{{ themeStatusLabel }}</span>
          </div>

          <div class="theme-grid" role="radiogroup" aria-label="全局主题模式">
            <button
              v-for="item in THEME_CARDS"
              :key="item.value"
              type="button"
              role="radio"
              class="theme-card"
              :class="{ 'theme-card-selected': themeMode === item.value }"
              :aria-checked="themeMode === item.value"
              :aria-label="`切换全局主题为${item.label}`"
              @click="emit('changeTheme', item.value)"
            >
              <div class="theme-thumb" :class="`theme-thumb-${item.value}`" aria-hidden="true">
                <template v-if="item.value !== 'system'">
                  <div class="thumb-rail" />
                  <div class="thumb-body">
                    <div class="thumb-accent" />
                    <div class="thumb-line" />
                    <div class="thumb-line thumb-line-short" />
                  </div>
                </template>
              </div>
              <div class="theme-card-footer">
                <span class="theme-card-label">{{ item.label }}</span>
                <span class="radio-indicator" aria-hidden="true" />
              </div>
            </button>
          </div>
        </div>

        <div class="settings-card">
          <div class="sync-row">
            <div>
              <div class="card-title">跨插件主题同步（@desktop-platform/theme）</div>
              <p class="card-sub">
                通过 Electron IPC 广播语义 CSS Token，Vue / React 及第三方组件库即时响应明暗切换。
              </p>
            </div>
            <span class="sync-status">已启用</span>
          </div>
        </div>
      </section>

      <!-- 存储与关于 -->
      <section v-else class="settings-panel" aria-label="存储与关于">
        <header class="panel-header">
          <div>
            <h2 class="panel-title">存储与关于</h2>
            <p class="panel-desc">查看基座版本、运行时环境与本地插件存储路径。</p>
          </div>
        </header>

        <div class="settings-card">
          <div class="card-header">
            <span class="card-title">版本与运行环境</span>
            <span class="card-meta">PluginPlatform</span>
          </div>

          <dl class="kv-list">
            <div class="kv-row">
              <dt class="kv-key">应用版本</dt>
              <dd class="kv-val">
                {{ systemInfo?.appVersion ? `v${systemInfo.appVersion}` : '---' }}
              </dd>
            </div>
            <div class="kv-row">
              <dt class="kv-key">运行时环境</dt>
              <dd class="kv-val">{{ runtimeSummary }}</dd>
            </div>
            <div class="kv-row">
              <dt class="kv-key">操作系统平台</dt>
              <dd class="kv-val">{{ systemInfo?.platform || '---' }}</dd>
            </div>
          </dl>
        </div>

        <div class="settings-card">
          <div class="card-header">
            <span class="card-title">本地数据目录</span>
            <span class="card-meta">持久化存储</span>
          </div>

          <dl class="kv-list">
            <div class="kv-row kv-row-path">
              <div class="kv-path-text">
                <dt class="kv-key">应用数据目录（userData）</dt>
                <dd class="kv-val kv-val-wrap">{{ systemInfo?.userDataDir || '---' }}</dd>
              </div>
              <button
                type="button"
                class="btn-ghost"
                :disabled="!systemInfo?.userDataDir"
                aria-label="复制应用数据目录路径"
                @click="copyDirectoryPath('userData', systemInfo?.userDataDir)"
              >
                {{ copiedPathKey === 'userData' ? '已复制' : '复制路径' }}
              </button>
            </div>
            <div class="kv-row kv-row-path">
              <div class="kv-path-text">
                <dt class="kv-key">用户插件安装目录</dt>
                <dd class="kv-val kv-val-wrap">{{ systemInfo?.userPluginsDir || '---' }}</dd>
              </div>
              <button
                type="button"
                class="btn-ghost"
                :disabled="!systemInfo?.userPluginsDir"
                aria-label="复制用户插件安装目录路径"
                @click="copyDirectoryPath('plugins', systemInfo?.userPluginsDir)"
              >
                {{ copiedPathKey === 'plugins' ? '已复制' : '复制路径' }}
              </button>
            </div>
          </dl>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.settings-layout {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--dp-bg-canvas);
}

.settings-subnav {
  width: 196px;
  flex-shrink: 0;
  background: var(--dp-bg-surface);
  border-right: 1px solid var(--dp-border-subtle);
  padding: 18px 12px 16px;
  display: flex;
  flex-direction: column;
  user-select: none;
}

.subnav-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px 14px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--dp-border-subtle);
}

.subnav-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--dp-text-primary);
}

.kbd-chip {
  font-size: 10.5px;
  font-family: var(--dp-font-mono);
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--dp-border-subtle);
  color: var(--dp-text-muted);
  background: var(--dp-bg-canvas);
}

.subnav-group-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--dp-text-muted);
  padding: 10px 10px 6px;
}

.subnav-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  margin-bottom: 2px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--dp-text-secondary);
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.subnav-item:hover {
  background: var(--dp-bg-hover);
  color: var(--dp-text-primary);
}

.subnav-item-active {
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
  font-weight: 600;
}

.subnav-item-active:hover {
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
}

.subnav-item-text {
  flex: 1;
  min-width: 0;
}

.subnav-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--dp-bg-hover);
  color: var(--dp-text-secondary);
}

.subnav-item-active .subnav-badge {
  background: var(--dp-accent);
  color: var(--dp-accent-text);
}

.settings-content {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 28px 32px 36px;
}

.settings-panel {
  max-width: 680px;
  margin: 0 auto;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.panel-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--dp-text-primary);
  margin-bottom: 4px;
}

.panel-desc {
  font-size: 12.5px;
  color: var(--dp-text-muted);
  line-height: 1.5;
}

.panel-action-btn {
  flex-shrink: 0;
  font-weight: 600;
}

.install-tip-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--dp-radius-lg);
  border: 1px dashed var(--dp-accent);
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
  margin-bottom: 16px;
}

.banner-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--dp-text-primary);
}

.banner-sub {
  font-size: 12px;
  color: var(--dp-text-secondary);
  margin-top: 2px;
}

.empty-state {
  padding: 36px 20px;
  text-align: center;
  border-radius: var(--dp-radius-lg);
  border: 1px solid var(--dp-border-subtle);
  background: var(--dp-bg-surface);
  color: var(--dp-text-muted);
  font-size: 13px;
}

.plugin-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.plugin-row {
  background: var(--dp-bg-surface);
  border: 1px solid var(--dp-border-subtle);
  border-radius: var(--dp-radius-lg);
  padding: 14px 16px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.plugin-main {
  display: flex;
  gap: 12px;
  min-width: 0;
}

.plugin-avatar {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  background: var(--dp-accent-soft);
  color: var(--dp-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.plugin-avatar-disabled {
  background: var(--dp-bg-hover);
  color: var(--dp-text-muted);
}

.plugin-info {
  min-width: 0;
}

.plugin-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 3px;
}

.plugin-name {
  font-size: 14px;
  color: var(--dp-text-primary);
}

.plugin-version {
  font-size: 11.5px;
  color: var(--dp-text-muted);
}

.plugin-meta {
  font-size: 11.5px;
  font-family: var(--dp-font-mono);
  color: var(--dp-text-muted);
  margin-bottom: 8px;
}

.perm-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.perm-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: var(--dp-radius-sm);
  background: var(--dp-bg-canvas);
  border: 1px solid var(--dp-border-subtle);
  color: var(--dp-text-secondary);
}

.plugin-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  padding-top: 2px;
}

.btn-ghost {
  padding: 5px 10px;
  border-radius: var(--dp-radius-md);
  border: 1px solid var(--dp-border-subtle);
  background: transparent;
  color: var(--dp-text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.btn-ghost:hover:not(:disabled) {
  background: var(--dp-bg-hover);
  color: var(--dp-text-primary);
}

.btn-ghost:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.toggle-switch {
  position: relative;
  width: 38px;
  height: 22px;
  border-radius: 999px;
  border: none;
  background: var(--dp-border-strong);
  cursor: pointer;
  padding: 0;
  transition: background-color 0.18s ease;
}

.toggle-switch-on {
  background: var(--dp-accent);
}

.toggle-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 0.18s ease;
}

.toggle-switch-on .toggle-thumb {
  transform: translateX(16px);
}

.settings-card {
  background: var(--dp-bg-surface);
  border: 1px solid var(--dp-border-subtle);
  border-radius: var(--dp-radius-lg);
  padding: 16px 18px;
  margin-bottom: 14px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.card-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--dp-text-primary);
}

.card-meta {
  font-size: 12px;
  color: var(--dp-text-muted);
}

.card-sub {
  font-size: 12px;
  color: var(--dp-text-muted);
  margin-top: 3px;
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.theme-card {
  border-radius: var(--dp-radius-lg);
  border: 1.5px solid var(--dp-border-subtle);
  background: var(--dp-bg-canvas);
  padding: 10px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

.theme-card:hover {
  border-color: var(--dp-accent);
  transform: translateY(-1px);
}

.theme-card-selected {
  border-color: var(--dp-accent);
  box-shadow: 0 0 0 3px var(--dp-accent-soft);
}

.theme-thumb {
  height: 64px;
  border-radius: var(--dp-radius-md);
  overflow: hidden;
  display: flex;
  margin-bottom: 9px;
  border: 1px solid var(--dp-border-subtle);
}

.theme-thumb-dark {
  background: #0b1120;
}

.theme-thumb-light {
  background: #f4f7fb;
}

.theme-thumb-system {
  background: linear-gradient(135deg, #0b1120 50%, #f4f7fb 50%);
}

.thumb-rail {
  width: 16px;
  height: 100%;
}

.theme-thumb-dark .thumb-rail {
  background: #0f172a;
  border-right: 1px solid #1e293b;
}

.theme-thumb-light .thumb-rail {
  background: #ffffff;
  border-right: 1px solid #e2e8f0;
}

.thumb-body {
  flex: 1;
  padding: 9px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.thumb-accent {
  width: 56%;
  height: 7px;
  border-radius: 3px;
  background: #0284c7;
}

.thumb-line {
  width: 84%;
  height: 5px;
  border-radius: 2px;
  opacity: 0.7;
}

.thumb-line-short {
  width: 62%;
}

.theme-thumb-dark .thumb-line {
  background: #334155;
}

.theme-thumb-light .thumb-line {
  background: #cbd5e1;
}

.theme-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.theme-card-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dp-text-primary);
}

.radio-indicator {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.5px solid var(--dp-border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.theme-card-selected .radio-indicator {
  border-color: var(--dp-accent);
  background: var(--dp-accent);
}

.theme-card-selected .radio-indicator::after {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #ffffff;
}

.sync-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.sync-status {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--dp-success);
}

.kv-list {
  display: flex;
  flex-direction: column;
}

.kv-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 0;
  border-bottom: 1px solid var(--dp-border-subtle);
}

.kv-row:first-child {
  padding-top: 2px;
}

.kv-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.kv-row-path {
  align-items: flex-start;
}

.kv-path-text {
  min-width: 0;
  flex: 1;
}

.kv-key {
  font-size: 12.5px;
  color: var(--dp-text-secondary);
}

.kv-val {
  font-size: 12px;
  font-family: var(--dp-font-mono);
  color: var(--dp-text-primary);
}

.kv-val-wrap {
  margin-top: 4px;
  word-break: break-all;
  color: var(--dp-text-muted);
}
</style>
