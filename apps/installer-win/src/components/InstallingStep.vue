<!--
  @file 安装执行进度界面（InstallingStep）
  @description 展示实时进度百分比、无障碍进度条、4 阶段部署清单及失败自动回滚保护说明。
-->
<script setup lang="ts">
import { INSTALL_STAGES } from '@/composables/useInstaller';

const props = defineProps<{
  progress: number;
  stageText: string;
  installDir: string;
}>();

function getStageStatus(threshold: number, index: number): 'done' | 'active' | 'pending' {
  const nextThreshold = INSTALL_STAGES[index + 1]?.threshold ?? 100;
  if (props.progress >= nextThreshold) {
    return 'done';
  }
  if (props.progress >= threshold || (index === 0 && props.progress > 0)) {
    return 'active';
  }
  return 'pending';
}
</script>

<template>
  <section class="installing-panel" aria-live="polite" aria-busy="true">
    <div>
      <div class="header-row">
        <div>
          <h1 class="heading">正在安装 PluginPlatform</h1>
          <p class="stage-subtitle">{{ stageText }}</p>
        </div>
        <div class="percent-value">{{ progress }}%</div>
      </div>

      <div
        class="progress-track"
        role="progressbar"
        :aria-valuenow="progress"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label="安装进度"
      >
        <div class="progress-fill" :style="{ width: `${progress}%` }" />
      </div>

      <ul class="stage-list" role="list">
        <li
          v-for="(item, idx) in INSTALL_STAGES"
          :key="item.id"
          class="stage-row"
          :class="`status-${getStageStatus(item.threshold, idx)}`"
        >
          <span class="stage-indicator" aria-hidden="true">
            <svg
              v-if="getStageStatus(item.threshold, idx) === 'done'"
              viewBox="0 0 12 12"
              width="12"
              height="12"
            >
              <path
                d="M2.2 6.2l2.5 2.5L9.8 3.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <span
              v-else-if="getStageStatus(item.threshold, idx) === 'active'"
              class="pulse-dot"
            />
            <span v-else class="idle-dot" />
          </span>
          <span class="stage-name">{{ item.label }}</span>
        </li>
      </ul>
    </div>

    <div class="target-footer">
      <div class="target-path">目标路径：{{ installDir }}</div>
      <div class="rollback-note">若写入异常，安装器将自动回滚并清理已创建的目录。</div>
    </div>
  </section>
</template>

<style scoped>
.installing-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 28px 28px 20px;
}

.header-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.heading {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
}

.stage-subtitle {
  margin-top: 6px;
  font-size: 13px;
  color: var(--text-secondary);
}

.percent-value {
  font-family: var(--font-mono);
  font-size: 24px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--accent-hover);
  line-height: 1;
}

.progress-track {
  margin-top: 18px;
  width: 100%;
  height: 6px;
  border-radius: 99px;
  background: var(--bg-elevated);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--accent);
  border-radius: 99px;
  transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.stage-list {
  list-style: none;
  margin-top: 24px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--bg-panel);
}

.stage-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border-subtle);
  font-size: 13px;
  color: var(--text-muted);
}

.stage-row:last-child {
  border-bottom: none;
}

.stage-row.status-active {
  color: var(--text-primary);
  font-weight: 600;
  background: var(--accent-soft);
}

.stage-row.status-done {
  color: var(--text-secondary);
}

.stage-indicator {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.stage-row.status-done .stage-indicator {
  color: var(--status-ok);
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-hover);
  animation: pulse 1.2s ease-in-out infinite;
}

.idle-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--border-default);
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.8);
  }
}

.target-footer {
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.target-path {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rollback-note {
  font-size: 11px;
  color: var(--text-muted);
}
</style>
