<!--
  @file Vue 3 数据分析插件主组件
  @description 演示插件内部 Hash 路由（#/dashboard、#/export）与 @desktop-platform/plugin-sdk 受控能力调用
               （获取基座版本、打开文件选择器、发送系统通知）。
-->
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { sdk } from '@desktop-platform/plugin-sdk';

const currentHash = ref(window.location.hash || '#/dashboard');
const origin = window.location.origin;
const hostVersion = ref('-');
const selectedFiles = ref<string[]>([]);

function onHashChange() {
  currentHash.value = window.location.hash || '#/dashboard';
}

async function pickFile() {
  const res = await sdk.invoke<{ canceled: boolean; filePaths: string[] }>('dialog.openFile', {
    properties: ['openFile'],
  });
  if (!res.canceled) {
    selectedFiles.value = res.filePaths;
    await sdk.invoke('host.notify', {
      title: 'Vue 3 插件通知',
      body: `已选择文件: ${res.filePaths[0] ?? ''}`,
    });
  }
}

onMounted(async () => {
  window.addEventListener('hashchange', onHashChange);
  hostVersion.value = await sdk.invoke<string>('host.getAppVersion');
});

onUnmounted(() => {
  window.removeEventListener('hashchange', onHashChange);
});
</script>

<template>
  <div class="plugin-page">
    <div class="badge">Vue 3 独立插件 · Origin: {{ origin }}</div>
    <h1>数据分析插件 ({{ currentHash }})</h1>
    <p>运行模式：{{ sdk.isElectronHost ? 'Electron 宿主沙箱' : '浏览器独立 Mock' }} | 基座版本：{{ hostVersion }}</p>

    <div class="tabs">
      <a href="#/dashboard" :class="{ active: currentHash === '#/dashboard' }">数据看板</a>
      <a href="#/export" :class="{ active: currentHash === '#/export' }">报表导出</a>
    </div>

    <div class="card" v-if="currentHash === '#/dashboard'">
      <h3>实时指标看板</h3>
      <p>此处为 Vue 3 插件内部路由渲染，样式与状态完全与基座及 React 插件隔离。</p>
      <button @click="pickFile">调用宿主文件选择器 (受控权限)</button>
      <div v-if="selectedFiles.length" class="result">已选: {{ selectedFiles.join(', ') }}</div>
    </div>

    <div class="card" v-else>
      <h3>报表导出中心</h3>
      <p>由基座贡献菜单 #/export 直达，后续页面跳转完全由插件内部接管。</p>
    </div>
  </div>
</template>

<style scoped>
.plugin-page { padding: 28px; font-family: system-ui, sans-serif; color: #e2e8f0; background: #0b1120; min-height: 100vh; }
.badge { display: inline-block; font-size: 12px; padding: 4px 10px; border-radius: 99px; background: #064e3b; color: #34d399; margin-bottom: 12px; }
h1 { font-size: 22px; margin-bottom: 8px; }
p { color: #94a3b8; font-size: 14px; margin-bottom: 16px; }
.tabs { display: flex; gap: 10px; margin-bottom: 20px; }
.tabs a { color: #cbd5e1; text-decoration: none; padding: 6px 12px; border-radius: 6px; background: #1e293b; font-size: 13px; }
.tabs a.active { background: #10b981; color: #052e16; font-weight: 600; }
.card { background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 20px; }
button { background: #10b981; color: #052e16; border: none; padding: 8px 14px; border-radius: 6px; font-weight: 600; cursor: pointer; }
.result { margin-top: 12px; font-size: 13px; color: #38bdf8; }
</style>
