/**
 * @file 基座插件宿主状态与通信 Composable（usePluginHost）
 * @description 封装 window.hostAPI 全部调用、左侧贡献菜单派生、插件启停/卸载/.zip 热安装、
 *              Onboarding 引导状态管理，以及基于 ResizeObserver 的右侧视图坐标同步与卸载清理。
 */

import { computed, onMounted, onUnmounted, ref } from 'vue';
import type {
  InstalledPluginInfo,
  PluginMenuContribution,
  ThemeMode,
  ThemeSnapshot,
} from '@desktop-platform/shared-protocol';
import { applyThemeToDocument } from '@desktop-platform/theme';

export interface PluginMenuGroup {
  pluginId: string;
  pluginName: string;
  framework: InstalledPluginInfo['manifest']['framework'];
  menus: PluginMenuContribution[];
}

/**
 * 提供基座外壳所需的响应式插件状态、宿主操作方法及视图容器生命周期管理。
 */
export function usePluginHost() {
  const plugins = ref<InstalledPluginInfo[]>([]);
  const activeMenuKey = ref<string>('manager');
  const showOnboarding = ref(false);
  const themeMode = ref<ThemeMode>('dark');
  const contentSlotRef = ref<HTMLElement | null>(null);

  let resizeObserver: ResizeObserver | null = null;
  let unbindPluginsChanged: (() => void) | null = null;
  let unbindThemeChanged: (() => void) | null = null;

  const menuGroups = computed<PluginMenuGroup[]>(() =>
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

  /** 选中某个插件菜单：高亮导航、显示上层插件容器、同步坐标并激活目标插件路由 */
  async function selectPluginMenu(pluginId: string, menuId: string, route: string) {
    activeMenuKey.value = `${pluginId}:${menuId}`;
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.setViewVisible(true);
    syncBounds();
    await window.hostAPI.activatePlugin(pluginId, route);
  }

  /** 切回默认插件管理中心并隐藏上层插件视图 */
  async function openManager() {
    activeMenuKey.value = 'manager';
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.setViewVisible(false);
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

  /** 切换指定插件的启用/停用状态并刷新列表 */
  async function handleToggle(plugin: InstalledPluginInfo) {
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.togglePlugin(plugin.manifest.id, !plugin.enabled);
    plugins.value = await window.hostAPI.listPlugins();
  }

  /** 卸载指定用户插件并刷新列表 */
  async function handleUninstall(pluginId: string) {
    if (!window.hostAPI) {
      return;
    }
    await window.hostAPI.uninstallPlugin(pluginId);
    plugins.value = await window.hostAPI.listPlugins();
  }

  /** 将主题快照同步应用到基座 DOM 与当前模式态 */
  function syncThemeSnapshot(snapshot: ThemeSnapshot) {
    themeMode.value = snapshot.mode;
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

  onMounted(async () => {
    if (!window.hostAPI) {
      return;
    }
    const initialTheme = await window.hostAPI.getTheme();
    syncThemeSnapshot(initialTheme);

    plugins.value = await window.hostAPI.listPlugins();
    const ob = await window.hostAPI.getOnboardingState();
    showOnboarding.value = !ob.completed;
    if (showOnboarding.value) {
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
    resizeObserver?.disconnect();
    resizeObserver = null;
    unbindPluginsChanged?.();
    unbindPluginsChanged = null;
    unbindThemeChanged?.();
    unbindThemeChanged = null;
  });

  return {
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
  };
}
