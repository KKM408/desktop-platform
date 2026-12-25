<!--
  @file 首次启动 Onboarding 引导浮层组件（OnboardingModal）
  @description 在首次启动应用时展示预置插件清单与热拔插说明，确认后关闭引导层。
-->
<script setup lang="ts">
import type { InstalledPluginInfo } from '@desktop-platform/shared-protocol';

defineProps<{
  plugins: InstalledPluginInfo[];
}>();

const emit = defineEmits<{
  finish: [];
}>();
</script>

<template>
  <div class="onboarding-mask">
    <div class="onboarding-card">
      <h2>欢迎使用 PluginPlatform</h2>
      <p>已检测到 {{ plugins.length }} 个预置插件，您随时可在「设置 → 插件管理」中热拔插扩展模块。</p>
      <ul>
        <li v-for="p in plugins" :key="p.manifest.id">
          ✅ {{ p.manifest.name }} ({{ p.manifest.framework }})
        </li>
      </ul>
      <button class="btn-primary" @click="emit('finish')">开始使用</button>
    </div>
  </div>
</template>

<style scoped>
.onboarding-mask {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.85);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999;
}
.onboarding-card {
  width: 460px;
  background: var(--dp-bg-elevated);
  border: 1px solid var(--dp-border-strong);
  color: var(--dp-text-primary);
  border-radius: 14px;
  padding: 28px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.onboarding-card ul {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--dp-text-secondary);
}
</style>
