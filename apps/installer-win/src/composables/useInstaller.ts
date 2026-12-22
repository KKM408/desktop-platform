/**
 * @file Windows 安装器状态机与 Tauri 桥接 Composable（useInstaller）
 * @description 管理安装向导 4 阶段状态（welcome / installing / done / error）、模块勾选与磁盘估算、
 *              窗口最小化与关闭、Tauri 原生命令调用及独立浏览器预览模式模拟（支持模拟失败回滚）。
 */

import { computed, onMounted, onUnmounted, ref } from 'vue';
import type {
  EnvCheckStatus,
  InstallProgressPayload,
  InstallStageItem,
  InstallStep,
  PresetPlugin,
} from '@/types';

export const INSTALL_STAGES: readonly InstallStageItem[] = [
  { id: 'verify', label: '校验目标安装目录与写入权限', threshold: 10 },
  { id: 'core', label: '释放 Electron 微内核基座主程序', threshold: 45 },
  { id: 'plugins', label: '部署已勾选的功能插件模块', threshold: 75 },
  { id: 'system', label: '注册卸载信息与系统快捷方式', threshold: 90 },
];

/**
 * 提供 Windows 自定义安装器所需的响应式状态与操作方法。
 */
export function useInstaller() {
  const step = ref<InstallStep>('welcome');
  const installDir = ref('C:\\Program Files\\PluginPlatform');
  const createDesktopShortcut = ref(true);
  const agreeLicense = ref(true);
  const showLicenseModal = ref(false);

  const progress = ref(0);
  const stageText = ref('等待确认安装配置');
  const errorMessage = ref('');
  const envStatus = ref<EnvCheckStatus>('checking');
  const envSummary = ref('正在检查运行环境');
  const installing = ref(false);
  const simulateFailureInPreview = ref(false);

  const presetPlugins = ref<PresetPlugin[]>([
    {
      id: 'core',
      name: 'Electron 微内核基座',
      summary: '多视图进程隔离容器与受控能力中心',
      frameworkLabel: '核心',
      sizeMb: 92,
      required: true,
      checked: true,
    },
    {
      id: 'com.acme.analytics',
      name: '数据分析插件',
      summary: '实时指标看板与本地 CSV 报表导出',
      frameworkLabel: 'Vue 3',
      sizeMb: 4,
      required: false,
      checked: true,
    },
    {
      id: 'com.acme.ai-assistant',
      name: 'AI 助手插件',
      summary: '独立沙箱对话工作台与提示词库',
      frameworkLabel: 'React 18',
      sizeMb: 5,
      required: false,
      checked: true,
    },
  ]);

  let activeUnlisten: (() => void) | null = null;
  let previewAborted = false;

  const isTauri = computed(() => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window);

  const selectedModules = computed(() => presetPlugins.value.filter((item) => item.checked));

  const totalSizeMb = computed(() =>
    selectedModules.value.reduce((acc, item) => acc + item.sizeMb, 0)
  );

  const canStartInstall = computed(
    () =>
      agreeLicense.value &&
      installDir.value.trim().length > 0 &&
      !installing.value
  );

  /** 切换单个可选预装模块的勾选状态（必选核心模块锁定不可取消） */
  function togglePlugin(pluginId: string) {
    const target = presetPlugins.value.find((item) => item.id === pluginId);
    if (!target || target.required) {
      return;
    }
    target.checked = !target.checked;
  }

  /** 最小化安装器窗口（Tauri 环境下调用原生窗口 API） */
  async function minimizeWindow() {
    if (!isTauri.value) {
      return;
    }
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().minimize();
    } catch {
      // 忽略预览环境异常
    }
  }

  /** 关闭安装器窗口（安装进行中阻止误关） */
  async function closeWindow() {
    if (step.value === 'installing') {
      return;
    }
    if (isTauri.value) {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        await getCurrentWindow().close();
        return;
      } catch {
        // 回退至标准 window.close
      }
    }
    window.close();
  }

  /** 清理 Tauri 事件监听，避免重复绑定或卸载泄漏 */
  function clearProgressListener() {
    if (activeUnlisten) {
      activeUnlisten();
      activeUnlisten = null;
    }
  }

  /** 执行安装主流程（Tauri 真实调用 Rust 引擎 / 浏览器独立预览自动模拟进度） */
  async function startInstall() {
    if (!canStartInstall.value) {
      return;
    }

    installing.value = true;
    step.value = 'installing';
    progress.value = 0;
    stageText.value = '正在准备安装环境';
    errorMessage.value = '';
    previewAborted = false;

    if (isTauri.value) {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const { listen } = await import('@tauri-apps/api/event');

        clearProgressListener();
        activeUnlisten = await listen<InstallProgressPayload>('install://progress', (ev) => {
          progress.value = ev.payload.percent;
          stageText.value = ev.payload.stage;
        });

        await invoke('run_install', {
          options: {
            installDir: installDir.value.trim(),
            selectedPlugins: presetPlugins.value
              .filter((p) => p.checked && !p.required)
              .map((p) => p.id),
            createDesktopShortcut: createDesktopShortcut.value,
          },
        });

        clearProgressListener();
        progress.value = 100;
        stageText.value = '安装完成';
        step.value = 'done';
      } catch (err) {
        clearProgressListener();
        errorMessage.value = err instanceof Error ? err.message : String(err);
        step.value = 'error';
      } finally {
        installing.value = false;
      }
      return;
    }

    // 浏览器预览模式：按真实阶段模拟完整安装（支持测试失败回滚状态）
    const simulatedSteps: ReadonlyArray<{ percent: number; stage: string; delayMs: number }> = [
      { percent: 12, stage: '校验目标安装目录与写入权限...', delayMs: 420 },
      { percent: 48, stage: '释放 Electron 微内核基座主程序...', delayMs: 600 },
      { percent: 78, stage: '部署已勾选的 Vue 3 / React 18 插件包...', delayMs: 520 },
      { percent: 94, stage: '写入 Windows 卸载注册表与桌面快捷方式...', delayMs: 460 },
      { percent: 100, stage: '全部模块部署完成', delayMs: 320 },
    ];

    for (const item of simulatedSteps) {
      await new Promise((resolve) => setTimeout(resolve, item.delayMs));
      if (previewAborted) {
        return;
      }
      progress.value = item.percent;
      stageText.value = item.stage;

      if (simulateFailureInPreview.value && item.percent === 78) {
        errorMessage.value = `无法写入目标路径 "${installDir.value.trim()}"（权限不足，错误码 EACCES）`;
        step.value = 'error';
        installing.value = false;
        return;
      }
    }

    step.value = 'done';
    installing.value = false;
  }

  /** 启动已安装完成的 PluginPlatform 主程序 */
  async function launchApp() {
    if (isTauri.value) {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('launch_installed_app', { installDir: installDir.value.trim() });
      await closeWindow();
      return;
    }
    step.value = 'welcome';
  }

  /** 从失败态返回配置页重新调整路径或模块 */
  function retryConfigure() {
    errorMessage.value = '';
    progress.value = 0;
    step.value = 'welcome';
  }

  onMounted(async () => {
    if (isTauri.value) {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('check_environment');
        envStatus.value = 'ready';
        envSummary.value = 'WebView2 运行时就绪';
      } catch (err) {
        envStatus.value = 'warning';
        envSummary.value = err instanceof Error ? err.message : '环境预检返回警告';
      }
      return;
    }

    envStatus.value = 'ready';
    envSummary.value = 'WebView2 运行时就绪（预览模拟）';
  });

  onUnmounted(() => {
    previewAborted = true;
    clearProgressListener();
  });

  return {
    step,
    installDir,
    createDesktopShortcut,
    agreeLicense,
    showLicenseModal,
    progress,
    stageText,
    errorMessage,
    envStatus,
    envSummary,
    installing,
    simulateFailureInPreview,
    presetPlugins,
    selectedModules,
    totalSizeMb,
    isTauri,
    canStartInstall,
    togglePlugin,
    minimizeWindow,
    closeWindow,
    startInstall,
    launchApp,
    retryConfigure,
  };
}
