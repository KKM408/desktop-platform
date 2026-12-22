<!--
  @file 软件许可协议弹窗组件（LicenseModal）
  @description 展示 PluginPlatform 桌面端许可协议与插件沙箱安全声明，支持键盘 Escape 关闭。
-->
<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';

const emit = defineEmits<{
  close: [];
}>();

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <div class="modal-backdrop" role="presentation" @click.self="emit('close')">
    <div
      class="modal-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="license-title"
    >
      <header class="modal-header">
        <h2 id="license-title" class="modal-title">PluginPlatform 软件许可协议</h2>
        <button
          type="button"
          class="close-btn"
          aria-label="关闭许可协议"
          @click="emit('close')"
        >
          ×
        </button>
      </header>

      <div class="modal-content">
        <p>1. 授权范围：允许您在本机安装、运行 PluginPlatform 桌面工作台及其随附的官方预置插件模块。</p>
        <p>2. 沙箱与权限说明：每个第三方插件运行在独立隔离的渲染进程与本地存储分区中，仅在您明确触发对应功能且插件声明了相应权限时，方可经宿主守卫访问本机文件或系统通知。</p>
        <p>3. 卸载与清理：您随时可通过 Windows“设置 → 应用”卸载本程序；若安装过程中断，安装器将自动回滚清理新建目录。</p>
      </div>

      <footer class="modal-footer">
        <button type="button" class="btn-confirm" @click="emit('close')">我知道了</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(6, 10, 20, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  z-index: 20;
}

.modal-dialog {
  width: 100%;
  max-width: 460px;
  background: var(--bg-panel);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border-subtle);
}

.modal-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}

.close-btn {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.close-btn:hover {
  background: var(--bg-elevated);
  color: var(--text-primary);
}

.modal-content {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
  line-height: 1.65;
  color: var(--text-secondary);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  padding: 12px 18px;
  border-top: 1px solid var(--border-subtle);
}

.btn-confirm {
  height: 32px;
  padding: 0 16px;
  border: none;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--accent-text);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.btn-confirm:hover {
  background: var(--accent-hover);
}
</style>
