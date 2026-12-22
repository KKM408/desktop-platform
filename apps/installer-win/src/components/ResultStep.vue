<!--
  @file 安装结果状态界面（ResultStep）
  @description 展示安装完成后的已部署模块汇总与立即启动入口，或在失败时明确说明错误原因、
               告知已自动回滚清理并提供返回修改配置入口。
-->
<script setup lang="ts">
import type { PresetPlugin } from '@/types';

defineProps<{
  mode: 'done' | 'error';
  installDir: string;
  selectedModules: PresetPlugin[];
  errorMessage: string;
}>();

const emit = defineEmits<{
  launch: [];
  close: [];
  retry: [];
}>();
</script>

<template>
  <section class="result-panel" aria-live="polite">
    <div v-if="mode === 'done'" class="result-body">
      <div class="status-badge is-ok" aria-hidden="true">
        <svg viewBox="0 0 20 20" width="22" height="22">
          <path
            d="M4.5 10.5l3.8 3.8L15.8 6.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
      <h1 class="heading">PluginPlatform 已安装就绪</h1>
      <p class="subheading">主程序与已选插件已部署至本机，可立即打开工作台开始使用。</p>

      <div class="summary-card">
        <div class="summary-row">
          <span class="summary-key">安装位置</span>
          <span class="summary-path">{{ installDir }}</span>
        </div>
        <div class="summary-row summary-modules">
          <span class="summary-key">已部署模块</span>
          <ul class="deployed-list" role="list">
            <li v-for="item in selectedModules" :key="item.id" class="deployed-item">
              <span>{{ item.name }}</span>
              <span class="deployed-fw">{{ item.frameworkLabel }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <div v-else class="result-body">
      <div class="status-badge is-err" aria-hidden="true">!</div>
      <h1 class="heading">安装未能完成</h1>
      <p class="subheading">
        安装器已自动回滚并清理本次创建的目录，未在您的磁盘中残留文件。请检查目标目录写入权限后重试。
      </p>

      <div class="error-box" role="alert">
        <div class="error-label">错误详情</div>
        <div class="error-detail">{{ errorMessage || '未知安装错误' }}</div>
      </div>
    </div>

    <div class="action-footer">
      <template v-if="mode === 'done'">
        <button type="button" class="btn-secondary" @click="emit('close')">稍后启动</button>
        <button type="button" class="btn-primary" @click="emit('launch')">立即启动</button>
      </template>
      <template v-else>
        <button type="button" class="btn-secondary" @click="emit('close')">退出安装</button>
        <button type="button" class="btn-primary" @click="emit('retry')">返回修改配置</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.result-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 28px 28px 20px;
}

.status-badge {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 700;
  margin-bottom: 14px;
}

.status-badge.is-ok {
  background: var(--status-ok-soft);
  color: var(--status-ok);
  border: 1px solid rgba(16, 185, 129, 0.35);
}

.status-badge.is-err {
  background: var(--status-err-soft);
  color: var(--status-err);
  border: 1px solid rgba(239, 68, 68, 0.35);
}

.heading {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
}

.subheading {
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-secondary);
}

.summary-card {
  margin-top: 20px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--bg-panel);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.summary-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.summary-key {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.summary-path {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-primary);
  word-break: break-all;
}

.deployed-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.deployed-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-primary);
}

.deployed-fw {
  font-size: 11px;
  color: var(--text-secondary);
}

.error-box {
  margin-top: 20px;
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: var(--radius-md);
  background: rgba(239, 68, 68, 0.08);
  padding: 14px;
}

.error-label {
  font-size: 11px;
  font-weight: 600;
  color: #fca5a5;
  margin-bottom: 6px;
}

.error-detail {
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.5;
  color: #fecaca;
  word-break: break-word;
}

.action-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
}

.btn-primary {
  height: 36px;
  padding: 0 22px;
  border: none;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--accent-text);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.btn-primary:hover {
  background: var(--accent-hover);
}

.btn-secondary {
  height: 36px;
  padding: 0 16px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.btn-secondary:hover {
  background: var(--bg-elevated);
  color: var(--text-primary);
}
</style>
