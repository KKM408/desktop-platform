/**
 * @file 基座插件宿主状态与通信 Composable（usePluginHost）
 * @description 封装 window.hostAPI 全部调用、左侧窄轨插件入口派生、插件启停/卸载/.zip 热安装、
 *              全局深浅主题同步、Onboarding 引导状态管理，以及基于 ResizeObserver 的右侧视图坐标同步。
 */

import { computed, onMounted, onUnmounted, ref } from 'vue';
import type {
  HostSystemInfo,
  InstalledPluginInfo,
  ResolvedTheme,
  ThemeMode,
  ThemeSnapshot,
} from '@desktop-platform/shared-protocol';
import { applyThemeToDocument } from '@desktop-platform/theme';

const BRAND_TARGET_PLUGIN_ID = 'com.acme.ai-assistant';
const SETTINGS_VIEW_ID = 'settings';

export interface PluginNavItem {
  pluginId: string;
  name: string;
  shortName?: string;
  icon?: string;
  framework: InstalledPluginInfo['manifest']['framework'];
  defaultRoute: string;
}

/**
 * 提供基座外壳所需的响应式插件状态、宿主操作方法及视图容器生命周期管理。
 */
export function usePluginHost() {
  const plugins = ref<InstalledPluginInfo[]>([]);
  /** 当前激活视图标识：'settings' 表示系统设置中心，否则为对应插件的 pluginId */
  const activeViewId = ref<string>(SETTINGS_VIEW_ID);
  const showOnboarding = ref(false);
  const themeMode = ref<ThemeMode>('dark');
  const resolvedTheme = ref<ResolvedTheme>('dark');
  const systemInfo = ref<HostSystemInfo | null>(null);
  const contentSlotRef = ref<HTMLElement | null>(null);

  let resizeObserver: ResizeObserver | null = null;
  let unbindPluginsChanged: (() => void) | null = null;
  let unbindThemeChanged: (() => void) | null = null;
  let systemInfoLoading = false;

  /** 左侧窄图标导航轨只渲染启用中的插件入口，不展开插件内部子路由 */
  const pluginNavItems = computed<PluginNavItem[]>(() =>
    plugins.value
      .filter((p) => p.enabled)
      .map((p) => {
        const sortedMenus = [...(p.manifest.contributes?.menus ?? [])].sort(
          (a, b) => (a.order ?? 0) - (b.order ?? 0)
        );
        return {
          pluginId: p.manifest.id,
          name: p.manifest.name,
          shortName: p.manifest.shortName,
          icon: p.manifest.icon,
          framework: p.manifest.framework,
          defaultRoute: sortedMenus[0]?.route ?? '',
        };
      })
  );

  /** 测量右侧插件插槽 DOM 的实际视口边界并同步至主进程 WebContentsView */
  function syncBounds() {
    if (!contentSlotRef.value || !window.hostAPI) {
      return;
    }
    const rect = contentSlotRef.value.getBoundingClientRect();
    window.hostAPI.updateBounds({
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    });
  }

  /** 激活指定插件入口（重复点击当前插件不重置其内部路由，保留浏览上下文） */
  async function selectPlugin(item: PluginNavItem) {
    const isAlreadyActive = activeViewId.value === item.pluginId;
    activeViewId.value = item.pluginId;
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.setViewVisible(true);
    syncBounds();
    await window.hostAPI.activatePlugin(
      item.pluginId,
      isAlreadyActive ? '' : item.defaultRoute
    );
  }

  /** 根据插件 ID 激活对应已启用插件（供设置页插件列表「打开」按钮调用） */
  async function openPluginById(pluginId: string) {
    const target = pluginNavItems.value.find((item) => item.pluginId === pluginId);
    if (!target) {
      return;
    }
    await selectPlugin(target);
  }

  /** 点击左侧品牌 Logo：优先直达 AI 助手插件，若未启用则回退至系统设置中心 */
  async function openBrandTarget() {
    const aiPlugin = pluginNavItems.value.find(
      (item) => item.pluginId === BRAND_TARGET_PLUGIN_ID
    );
    if (aiPlugin) {
      await selectPlugin(aiPlugin);
      return;
    }
    await openSettings();
  }

  /** 切回统一系统设置中心并隐藏上层插件视图 */
  async function openSettings() {
    activeViewId.value = SETTINGS_VIEW_ID;
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.setViewVisible(false);
  }

  /** 按需加载基座运行环境与本地目录信息（已缓存则跳过重复查询） */
  async function loadSystemInfo() {
    if (systemInfo.value || systemInfoLoading || !window.hostAPI) {
      return;
    }
    systemInfoLoading = true;
    try {
      systemInfo.value = await window.hostAPI.getSystemInfo();
    } finally {
      systemInfoLoading = false;
    }
  }

  /** 打开系统文件选择器导入 .zip 插件包，安装成功后刷新插件列表 */
  async function handleImportZip() {
    if (!window.hostAPI) {
      return;
    }
    try {
      const installed = await window.hostAPI.installZip();
      if (installed) {
        plugins.value = await window.hostAPI.listPlugins();
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  /** 切换指定插件的启用/停用状态并刷新列表；若停用的是当前视图则切回系统设置 */
  async function handleToggle(plugin: InstalledPluginInfo) {
    if (!window.hostAPI) {
      return;
    }
    const nextEnabled = !plugin.enabled;
    await window.hostAPI.togglePlugin(plugin.manifest.id, nextEnabled);
    if (!nextEnabled && activeViewId.value === plugin.manifest.id) {
      activeViewId.value = SETTINGS_VIEW_ID;
    }
    plugins.value = await window.hostAPI.listPlugins();
  }

  /** 卸载指定用户插件并刷新列表；若卸载的是当前视图则切回系统设置 */
  async function handleUninstall(pluginId: string) {
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.uninstallPlugin(pluginId);
    if (activeViewId.value === pluginId) {
      activeViewId.value = SETTINGS_VIEW_ID;
    }
    plugins.value = await window.hostAPI.listPlugins();
  }

  /** 将主题快照同步应用到基座 DOM 与当前模式态 */
  function syncThemeSnapshot(snapshot: ThemeSnapshot) {
    themeMode.value = snapshot.mode;
    resolvedTheme.value = snapshot.resolved;
    applyThemeToDocument(snapshot);
  }

  /** 切换全局主题模式（深色 / 浅色 / 跟随系统）并触发跨进程广播 */
  async function setThemeMode(mode: ThemeMode) {
    if (!window.hostAPI) {
      return;
    }
    const snapshot = await window.hostAPI.setTheme(mode);
    syncThemeSnapshot(snapshot);
  }

  /** 完成首次启动 Onboarding 引导并关闭引导浮层 */
  async function finishOnboarding() {
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.completeOnboarding();
    showOnboarding.value = false;
  }

  /** 监听 Cmd/Ctrl + , 快捷键快速进入系统设置 */
  function handleGlobalKeydown(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.key === ',') {
      event.preventDefault();
      void openSettings();
    }
  }

  onMounted(async () => {
    window.addEventListener('keydown', handleGlobalKeydown);
    if (!window.hostAPI) {
      return;
    }
    const initialTheme = await window.hostAPI.getTheme();
    syncThemeSnapshot(initialTheme);

    plugins.value = await window.hostAPI.listPlugins();
    const ob = await window.hostAPI.getOnboardingState();
    showOnboarding.value = !ob.completed;
    if (showOnboarding.value || activeViewId.value === SETTINGS_VIEW_ID) {
      await window.hostAPI.setViewVisible(false);
    }

    unbindPluginsChanged = window.hostAPI.onPluginsChanged((next) => {
      plugins.value = next;
    });
    unbindThemeChanged = window.hostAPI.onThemeChanged((snapshot) => {
      syncThemeSnapshot(snapshot);
    });

    if (contentSlotRef.value) {
      resizeObserver = new ResizeObserver(syncBounds);
      resizeObserver.observe(contentSlotRef.value);
      syncBounds();
    }
  });

  onUnmounted(() => {
    window.removeEventListener('keydown', handleGlobalKeydown);
    resizeObserver?.disconnect();
    resizeObserver = null;
    unbindPluginsChanged?.();
    unbindPluginsChanged = null;
    unbindThemeChanged?.();
    unbindThemeChanged = null;
  });

  return {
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
  };
}
