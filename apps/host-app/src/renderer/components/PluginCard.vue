<!--
  @file 插件信息卡片组件（PluginCard）
  @description 展示单个已安装插件的名称、版本、技术栈、来源与权限声明，并提供启停/卸载操作按钮。
-->
<script setup lang="ts">
import type { InstalledPluginInfo } from '@desktop-platform/shared-protocol';

defineProps<{
  plugin: InstalledPluginInfo;
}>();

const emit = defineEmits<{
  toggle: [plugin: InstalledPluginInfo];
  uninstall: [pluginId: string];
}>();
</script>

<template>
  <div class="plugin-card">
    <div class="card-top">
      <div>
        <strong>{{ plugin.manifest.name }}</strong>
        <span class="version">v{{ plugin.manifest.version }}</span>
      </div>
      <span class="tag">{{ plugin.manifest.framework }}</span>
    </div>
    <div class="card-id">{{ plugin.manifest.id }} · {{ plugin.source }}</div>
    <div class="perms">
      权限: {{ plugin.manifest.permissions.join(', ') || '无' }}
    </div>
    <div class="card-actions">
      <button class="btn-secondary" @click="emit('toggle', plugin)">
        {{ plugin.enabled ? '停用' : '启用' }}
      </button>
      <button
        v-if="plugin.source === 'user'"
        class="btn-danger"
        @click="emit('uninstall', plugin.manifest.id)"
      >
        卸载
      </button>
    </div>
  </div>
</template>

<style scoped>
.plugin-card {
  background: #1e293b;
  border: 1px solid #334155;
  border-radius: 10px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.version {
  font-size: 12px;
  color: #94a3b8;
  margin-left: 6px;
}
.card-id,
.perms {
  font-size: 12px;
  color: #94a3b8;
}
.card-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
</style>
