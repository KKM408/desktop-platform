<!--
  @file Vue 3 数据分析插件主组件
  @description 演示插件内部 Hash 路由（#/dashboard、#/export）与 @desktop-platform/plugin-sdk 受控能力调用
               （获取基座版本、打开文件选择器、发送系统通知，以及在报表导出中心编排本地 CSV 导出闭环）。
-->
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { sdk } from '@desktop-platform/plugin-sdk';
import {
  exportAnalyticsReportCsv,
  SAMPLE_REPORT_ROWS,
} from './services/report-export';

const currentHash = ref(window.location.hash || '#/dashboard');
const origin = window.location.origin;
const hostVersion = ref('---');
const selectedFiles = ref<string[]>([]);
const exporting = ref(false);
const exportMessage = ref('');
const exportError = ref('');

function onHashChange() {
  currentHash.value = window.location.hash || '#/dashboard';
}

async function pickFile() {
  const res = await sdk.dialog.openFile({
    properties: ['openFile'],
  });
  if (!res.canceled) {
    selectedFiles.value = res.filePaths;
    await sdk.host.notify({
      title: 'Vue 3 插件通知',
      body: `已选择文件: ${res.filePaths[0] ?? ''}`,
    });
  }
}

async function handleExportReport() {
  if (exporting.value) {
    return;
  }
  exporting.value = true;
  exportMessage.value = '';
  exportError.value = '';

  try {
    const res = await exportAnalyticsReportCsv(SAMPLE_REPORT_ROWS);
    if (res.canceled) {
      exportMessage.value = '已取消导出';
    } else {
      exportMessage.value = `导出成功 (${res.bytesWritten} 字节)：${res.filePath}`;
    }
  } catch (err) {
    exportError.value = err instanceof Error ? err.message : String(err);
  } finally {
    exporting.value = false;
  }
}

let unbindTheme: (() => void) | null = null;

onMounted(async () => {
  unbindTheme = sdk.theme.mount();
  window.addEventListener('hashchange', onHashChange);
  hostVersion.value = await sdk.host.getAppVersion();
});

onUnmounted(() => {
  window.removeEventListener('hashchange', onHashChange);
  unbindTheme?.();
  unbindTheme = null;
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
      <p>业务层编排基座原子能力（dialog.saveFile → fs.writeFile → host.notify），将以下指标导出为本地 CSV。</p>

      <table class="report-table">
        <thead>
          <tr>
            <th>日期</th>
            <th>指标名称</th>
            <th>数值</th>
            <th>单位</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in SAMPLE_REPORT_ROWS" :key="row.id">
            <td>{{ row.date }}</td>
            <td>{{ row.metric }}</td>
            <td>{{ row.value }}</td>
            <td>{{ row.unit }}</td>
          </tr>
        </tbody>
      </table>

      <button :disabled="exporting" @click="handleExportReport">
        {{ exporting ? '正在导出...' : '导出 CSV 报表到本地' }}
      </button>
      <div v-if="exportMessage" class="result">{{ exportMessage }}</div>
      <div v-if="exportError" class="error">{{ exportError }}</div>
    </div>
  </div>
</template>

<style scoped>
.plugin-page { padding: 28px; font-family: var(--dp-font-sans); color: var(--dp-text-primary); background: var(--dp-bg-canvas); min-height: 100vh; }
.badge { display: inline-block; font-size: 12px; padding: 4px 10px; border-radius: 99px; background: var(--dp-accent-soft); color: var(--dp-accent); margin-bottom: 12px; font-weight: 500; }
h1 { font-size: 22px; margin-bottom: 8px; color: var(--dp-text-primary); }
p { color: var(--dp-text-muted); font-size: 14px; margin-bottom: 16px; }
.tabs { display: flex; gap: 10px; margin-bottom: 20px; }
.tabs a { color: var(--dp-text-secondary); text-decoration: none; padding: 6px 12px; border-radius: var(--dp-radius-md); background: var(--dp-bg-surface); border: 1px solid var(--dp-border-subtle); font-size: 13px; }
.tabs a.active { background: var(--dp-accent); border-color: var(--dp-accent); color: var(--dp-accent-text); font-weight: 600; }
.card { background: var(--dp-bg-surface); border: 1px solid var(--dp-border-subtle); border-radius: var(--dp-radius-lg); padding: 20px; }
.report-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
.report-table th, .report-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--dp-border-subtle); }
.report-table th { color: var(--dp-text-muted); font-weight: 600; }
button { background: var(--dp-accent); color: var(--dp-accent-text); border: none; padding: 8px 14px; border-radius: var(--dp-radius-md); font-weight: 600; cursor: pointer; }
button:hover:not(:disabled) { background: var(--dp-accent-hover); }
button:disabled { opacity: 0.6; cursor: not-allowed; }
.result { margin-top: 12px; font-size: 13px; color: var(--dp-success); }
.error { margin-top: 12px; font-size: 13px; color: var(--dp-danger); }
</style>
