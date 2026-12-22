<!--
  @file 安装配置主界面（WelcomeStep）
  @description 承接预装功能模块勾选、目标安装目录编辑、桌面快捷方式选项及软件许可协议确认。
-->
<script setup lang="ts">
import type { PresetPlugin } from '@/types';

defineProps<{
  presetPlugins: PresetPlugin[];
  totalSizeMb: number;
  installDir: string;
  createDesktopShortcut: boolean;
  agreeLicense: boolean;
  canStartInstall: boolean;
}>();

const emit = defineEmits<{
  togglePlugin: [pluginId: string];
  'update:installDir': [value: string];
  'update:createDesktopShortcut': [value: boolean];
  'update:agreeLicense': [value: boolean];
  openLicense: [];
  startInstall: [];
}>();
</script>

<template>
  <section class="welcome-panel" aria-labelledby="welcome-heading">
    <div class="panel-top">
      <h1 id="welcome-heading" class="heading">安装 PluginPlatform</h1>
      <p class="subheading">勾选需要随工作台一同部署的功能模块，并确认本机安装位置。</p>

      <div class="section-block">
        <div class="section-header">
          <span class="section-label">预装模块</span>
          <span class="section-meta">预计占用 {{ totalSizeMb }} MB</span>
        </div>

        <ul class="module-list" role="list">
          <li
            v-for="item in presetPlugins"
            :key="item.id"
            class="module-row"
            :class="{ 'is-selected': item.checked, 'is-locked': item.required }"
            @click="emit('togglePlugin', item.id)"
          >
            <input
              type="checkbox"
              class="row-checkbox"
              :checked="item.checked"
              :disabled="item.required"
              :aria-label="`选择 ${item.name}`"
              @click.stop
              @change="emit('togglePlugin', item.id)"
            />
            <div class="row-info">
              <div class="row-title-line">
                <span class="row-name">{{ item.name }}</span>
                <span class="row-framework">{{ item.frameworkLabel }}</span>
                <span v-if="item.required" class="row-required">必选</span>
              </div>
              <div class="row-summary">{{ item.summary }}</div>
            </div>
            <span class="row-size">{{ item.sizeMb }} MB</span>
          </li>
        </ul>
      </div>

      <div class="section-block">
        <label for="install-dir-input" class="section-label">安装目录</label>
        <input
          id="install-dir-input"
          type="text"
          class="path-input"
          :value="installDir"
          placeholder="例如 C:\Program Files\PluginPlatform"
          spellcheck="false"
          @input="emit('update:installDir', ($event.target as HTMLInputElement).value)"
        />
        <label class="shortcut-row">
          <input
            type="checkbox"
            class="row-checkbox"
            :checked="createDesktopShortcut"
            @change="emit('update:createDesktopShortcut', ($event.target as HTMLInputElement).checked)"
          />
          <span>安装完成后创建桌面快捷方式</span>
        </label>
      </div>
    </div>

    <div class="action-footer">
      <div class="license-group">
        <label class="license-check">
          <input
            type="checkbox"
            class="row-checkbox"
            :checked="agreeLicense"
            @change="emit('update:agreeLicense', ($event.target as HTMLInputElement).checked)"
          />
          <span>同意</span>
        </label>
        <button type="button" class="link-btn" @click="emit('openLicense')">
          《软件许可协议》
        </button>
      </div>

      <button
        type="button"
        class="btn-primary"
        :disabled="!canStartInstall"
        @click="emit('startInstall')"
      >
        开始安装
      </button>
    </div>
  </section>
</template>

<style scoped>
.welcome-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 20px 28px 18px;
}

.heading {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text-primary);
}

.subheading {
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-secondary);
}

.section-block {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.section-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.section-meta {
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.module-list {
  list-style: none;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--bg-panel);
  overflow: hidden;
}

.module-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  cursor: pointer;
  border-bottom: 1px solid var(--border-subtle);
  transition: background-color 0.14s ease;
}

.module-row:last-child {
  border-bottom: none;
}

.module-row:hover:not(.is-locked) {
  background: var(--bg-elevated);
}

.module-row.is-locked {
  cursor: default;
}

.row-checkbox {
  width: 15px;
  height: 15px;
  accent-color: var(--accent);
  cursor: pointer;
  flex-shrink: 0;
}

.row-checkbox:disabled {
  cursor: not-allowed;
}

.row-info {
  flex: 1;
  min-width: 0;
}

.row-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.row-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.row-framework {
  font-size: 11px;
  color: var(--accent-hover);
}

.row-required {
  font-size: 11px;
  color: var(--text-muted);
}

.row-summary {
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-size {
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  flex-shrink: 0;
}

.path-input {
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  background: var(--bg-input);
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-size: 12px;
  transition: border-color 0.14s ease;
}

.path-input:hover {
  border-color: rgba(148, 163, 184, 0.36);
}

.path-input:focus {
  border-color: var(--accent);
}

.shortcut-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
  user-select: none;
  width: fit-content;
}

.action-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
}

.license-group {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--text-secondary);
}

.license-check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  user-select: none;
}

.link-btn {
  border: none;
  background: transparent;
  color: var(--accent-hover);
  font-size: 12px;
  cursor: pointer;
  padding: 2px 0;
}

.link-btn:hover {
  text-decoration: underline;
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
  transition: background-color 0.14s ease, opacity 0.14s ease;
}

.btn-primary:hover:not(:disabled) {
  background: var(--accent-hover);
}

.btn-primary:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
