<!--
  @file Windows 自定义安装向导主界面
  @description 实现无边框透明窗口、自定义标题栏拖拽、预置插件勾选、安装路径配置、
               实时进度展示与失败回滚提示；支持 Tauri WebView2 与浏览器预览双模式。
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

type Step = 'welcome' | 'installing' | 'done' | 'error';

interface PresetPlugin {
  id: string;
  name: string;
  sizeMb: number;
  required: boolean;
  checked: boolean;
}

const step = ref<Step>('welcome');
const showAdvanced = ref(false);
const installDir = ref('C:\\Program Files\\PluginPlatform');
const createDesktopShortcut = ref(true);
const agreeLicense = ref(true);
const progress = ref(0);
const stageText = ref('准备就绪');
const errorMessage = ref('');

const presetPlugins = ref<PresetPlugin[]>([
  { id: 'core', name: 'Electron 微内核基座 (必选)', sizeMb: 92, required: true, checked: true },
  { id: 'com.acme.analytics', name: '数据分析插件 (Vue 3)', sizeMb: 4, required: false, checked: true },
  { id: 'com.acme.ai-assistant', name: 'AI 助手插件 (React 18)', sizeMb: 5, required: false, checked: true },
]);

const totalSizeMb = computed(() =>
  presetPlugins.value.filter((p) => p.checked).reduce((acc, p) => acc + p.sizeMb, 0)
);

const isTauri = computed(() => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window);

async function startInstall() {
  if (!agreeLicense.value) return;
  step.value = 'installing';
  progress.value = 0;

  if (isTauri.value) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const { listen } = await import('@tauri-apps/api/event');
      const unlisten = await listen<{ percent: number; stage: string }>('install://progress', (ev) => {
        progress.value = ev.payload.percent;
        stageText.value = ev.payload.stage;
      });
      await invoke('run_install', {
        options: {
          installDir: installDir.value,
          selectedPlugins: presetPlugins.value.filter((p) => p.checked && !p.required).map((p) => p.id),
          createDesktopShortcut: createDesktopShortcut.value,
        },
      });
      unlisten();
      step.value = 'done';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      step.value = 'error';
    }
    return;
  }

  // 浏览器预览模式模拟安装进度
  const stages = [
    { p: 15, s: '校验安装包与磁盘空间...' },
    { p: 65, s: '释放 Electron 基座主程序...' },
    { p: 85, s: '部署所选 Vue/React 插件包...' },
    { p: 96, s: '写入注册表与桌面快捷方式...' },
    { p: 100, s: '安装完成' },
  ];
  for (const item of stages) {
    await new Promise((r) => setTimeout(r, 450));
    progress.value = item.p;
    stageText.value = item.s;
  }
  step.value = 'done';
}

async function launchApp() {
  if (isTauri.value) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('launch_installed_app', { installDir: installDir.value });
  }
}

onMounted(async () => {
  if (isTauri.value) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('check_environment').catch(() => {});
  }
});
</script>

<template>
  <div class="installer-window">
    <header class="titlebar" data-tauri-drag-region>
      <div class="title">PluginPlatform 安装向导</div>
      <div class="win-controls">
        <button class="ctrl-btn" title="关闭" @click="() => window.close()">×</button>
      </div>
    </header>

    <main class="body">
      <template v-if="step === 'welcome'">
        <div class="hero">
          <div class="logo-glow" />
          <h1>PluginPlatform 桌面工作台</h1>
          <p>模块化微内核架构 · 支持 Vue 3 / React 18 插件热拔插</p>
        </div>

        <div class="plugin-select">
          <div class="section-title">选择要预装的模块（预计占用 {{ totalSizeMb }} MB）</div>
          <label v-for="p in presetPlugins" :key="p.id" class="check-row">
            <input v-model="p.checked" type="checkbox" :disabled="p.required" />
            <span>{{ p.name }}</span>
            <span class="size">{{ p.sizeMb }} MB</span>
          </label>
        </div>

        <div class="advanced-toggle" @click="showAdvanced = !showAdvanced">
          {{ showAdvanced ? '▼ 收起安装路径与选项' : '▶ 自定义安装路径与选项' }}
        </div>

        <div v-if="showAdvanced" class="advanced-box">
          <input v-model="installDir" class="path-input" placeholder="安装目录" />
          <label class="check-row">
            <input v-model="createDesktopShortcut" type="checkbox" />
            <span>创建桌面快捷方式</span>
          </label>
        </div>

        <div class="footer-actions">
          <label class="license">
            <input v-model="agreeLicense" type="checkbox" />
            <span>我已阅读并同意《用户许可协议》</span>
          </label>
          <button class="btn-install" :disabled="!agreeLicense" @click="startInstall">
            立即安装
          </button>
        </div>
      </template>

      <template v-else-if="step === 'installing'">
        <div class="progress-stage">
          <h2>正在安装 PluginPlatform...</h2>
          <p class="stage-text">{{ stageText }}</p>
          <div class="bar-track">
            <div class="bar-fill" :style="{ width: `${progress}%` }" />
          </div>
          <div class="percent">{{ progress }}%</div>
        </div>
      </template>

      <template v-else-if="step === 'done'">
        <div class="done-stage">
          <div class="success-icon">✓</div>
          <h2>安装完成</h2>
          <p>所选插件已部署至工作台，随时可以体验。</p>
          <button class="btn-install" @click="launchApp">立即启动</button>
        </div>
      </template>

      <template v-else>
        <div class="done-stage">
          <div class="error-icon">!</div>
          <h2>安装失败（已自动回滚清理）</h2>
          <p class="stage-text">{{ errorMessage }}</p>
          <button class="btn-install" @click="step = 'welcome'">返回重试</button>
        </div>
      </template>
    </main>
  </div>
</template>

<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: "Segoe UI", system-ui, sans-serif; background: transparent; color: #f8fafc; overflow: hidden; }
.installer-window { width: 100vw; height: 100vh; background: linear-gradient(145deg, #0f172a 0%, #1e293b 100%); border-radius: 14px; border: 1px solid rgba(148, 163, 184, 0.25); display: flex; flex-direction: column; }
.titlebar { height: 40px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; -webkit-app-region: drag; }
.title { font-size: 12px; color: #94a3b8; }
.ctrl-btn { -webkit-app-region: no-drag; background: transparent; border: none; color: #94a3b8; font-size: 18px; cursor: pointer; padding: 0 6px; }
.body { flex: 1; padding: 16px 32px 28px; display: flex; flex-direction: column; justify-content: space-between; }
.hero { text-align: center; margin-bottom: 12px; }
.logo-glow { width: 44px; height: 44px; margin: 0 auto 10px; border-radius: 12px; background: linear-gradient(135deg, #38bdf8, #818cf8); box-shadow: 0 0 24px rgba(56, 189, 248, 0.45); }
.hero h1 { font-size: 20px; margin-bottom: 4px; }
.hero p { font-size: 12px; color: #94a3b8; }
.plugin-select { background: rgba(15, 23, 42, 0.6); border: 1px solid #334155; border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
.section-title { font-size: 12px; color: #94a3b8; margin-bottom: 2px; }
.check-row { display: flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
.check-row .size { margin-left: auto; font-size: 11px; color: #64748b; }
.advanced-toggle { font-size: 12px; color: #38bdf8; cursor: pointer; margin: 8px 0 4px; user-select: none; }
.advanced-box { display: flex; flex-direction: column; gap: 8px; margin-bottom: 8px; }
.path-input { width: 100%; background: #0f172a; border: 1px solid #334155; color: #e2e8f0; padding: 7px 10px; border-radius: 6px; font-size: 12px; }
.footer-actions { display: flex; align-items: center; justify-content: space-between; margin-top: auto; }
.license { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #94a3b8; }
.btn-install { background: linear-gradient(90deg, #0284c7, #6366f1); color: #fff; border: none; padding: 10px 26px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px; }
.btn-install:disabled { opacity: 0.45; cursor: not-allowed; }
.progress-stage, .done-stage { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; text-align: center; }
.stage-text { font-size: 13px; color: #94a3b8; }
.bar-track { width: 100%; height: 10px; background: #0f172a; border-radius: 99px; overflow: hidden; border: 1px solid #334155; }
.bar-fill { height: 100%; background: linear-gradient(90deg, #38bdf8, #818cf8); transition: width 0.25s ease; }
.percent { font-size: 13px; font-weight: 600; color: #38bdf8; }
.success-icon { width: 52px; height: 52px; border-radius: 50%; background: #10b981; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 26px; }
.error-icon { width: 52px; height: 52px; border-radius: 50%; background: #ef4444; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 26px; }
</style>
