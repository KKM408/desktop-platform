<!--
  @file 左侧品牌叙事与步骤导轨面板（BrandRail）
  @description 展示 PluginPlatform 应用主图标、版本信息、3 步安装进度轨以及 WebView2 环境预检状态。
-->
<script setup lang="ts">
import { computed } from 'vue';
import appIconUrl from '@assets/icons/128x128@2x.png';
import type { EnvCheckStatus, InstallStep } from '@/types';

const props = defineProps<{
  step: InstallStep;
  envStatus: EnvCheckStatus;
  envSummary: string;
}>();

interface RailStep {
  index: number;
  label: string;
  state: 'pending' | 'active' | 'done' | 'error';
}

const railSteps = computed<RailStep[]>(() => {
  const s = props.step;
  return [
    {
      index: 1,
      label: '选择模块与路径',
      state: s === 'welcome' ? 'active' : 'done',
    },
    {
      index: 2,
      label: '部署程序与插件',
      state:
        s === 'welcome'
          ? 'pending'
          : s === 'installing'
            ? 'active'
            : s === 'error'
              ? 'error'
              : 'done',
    },
    {
      index: 3,
      label: '完成并启动',
      state: s === 'done' ? 'done' : 'pending',
    },
  ];
});
</script>

<template>
  <aside class="brand-rail" aria-label="安装步骤与环境概览">
    <div class="brand-header">
      <div class="icon-frame">
        <img :src="appIconUrl" alt="PluginPlatform 图标" class="app-icon" width="52" height="52" />
      </div>
      <div class="brand-name">PluginPlatform</div>
      <div class="brand-desc">可拔插微内核桌面工作台</div>
      <div class="brand-version">v1.0.0</div>
    </div>

    <ol class="step-track">
      <li
        v-for="item in railSteps"
        :key="item.index"
        class="step-item"
        :class="`is-${item.state}`"
      >
        <span class="step-marker" aria-hidden="true">
          <svg v-if="item.state === 'done'" viewBox="0 0 12 12" width="11" height="11">
            <path
              d="M2.2 6.2l2.5 2.5L9.8 3.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span v-else-if="item.state === 'error'">!</span>
          <span v-else>{{ item.index }}</span>
        </span>
        <span class="step-label">{{ item.label }}</span>
      </li>
    </ol>

    <footer class="env-meta">
      <div class="env-row">
        <span class="env-dot" :class="`dot-${envStatus}`" aria-hidden="true" />
        <span class="env-text">{{ envSummary }}</span>
      </div>
      <div class="env-arch">目标平台：Windows x64</div>
    </footer>
  </aside>
</template>

<style scoped>
.brand-rail {
  width: 256px;
  background: var(--bg-panel);
  border-right: 1px solid var(--border-subtle);
  padding: 28px 22px 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  flex-shrink: 0;
}

.brand-header {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.icon-frame {
  width: 60px;
  height: 60px;
  border-radius: 14px;
  background: rgba(14, 165, 233, 0.08);
  border: 1px solid rgba(56, 189, 248, 0.22);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 14px;
}

.app-icon {
  display: block;
  border-radius: 10px;
}

.brand-name {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text-primary);
}

.brand-desc {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.brand-version {
  margin-top: 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
}

.step-track {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 0;
  border-top: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
}

.step-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--text-muted);
}

.step-marker {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid var(--border-default);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.step-item.is-active {
  color: var(--text-primary);
  font-weight: 600;
}

.step-item.is-active .step-marker {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent-hover);
}

.step-item.is-done {
  color: var(--text-secondary);
}

.step-item.is-done .step-marker {
  border-color: var(--status-ok);
  background: var(--status-ok-soft);
  color: var(--status-ok);
}

.step-item.is-error {
  color: var(--status-err);
  font-weight: 600;
}

.step-item.is-error .step-marker {
  border-color: var(--status-err);
  background: var(--status-err-soft);
  color: var(--status-err);
}

.env-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.env-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.env-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot-ready {
  background: var(--status-ok);
}

.dot-checking {
  background: var(--accent);
}

.dot-warning {
  background: #f59e0b;
}

.env-text {
  font-size: 11px;
  color: var(--text-secondary);
}

.env-arch {
  font-size: 11px;
  color: var(--text-muted);
  padding-left: 15px;
}
</style>
