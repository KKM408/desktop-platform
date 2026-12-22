<!--
  @file Windows 自定义安装向导主容器（App）
  @description 装配无边框标题栏、左侧品牌进度导轨、右侧 4 阶段向导内容区与许可协议弹窗；
               在 Tauri 环境中占满 780x500 透明无边框窗口，在浏览器中居中展示并提供预览模式辅助切换。
-->
<script setup lang="ts">
import TitleBar from '@/components/TitleBar.vue';
import BrandRail from '@/components/BrandRail.vue';
import WelcomeStep from '@/components/WelcomeStep.vue';
import InstallingStep from '@/components/InstallingStep.vue';
import ResultStep from '@/components/ResultStep.vue';
import LicenseModal from '@/components/LicenseModal.vue';
import { useInstaller } from '@/composables/useInstaller';

const {
  step,
  installDir,
  createDesktopShortcut,
  agreeLicense,
  showLicenseModal,
  progress,
  stageText,
  errorMessage,
  envStatus,
  envSummary,
  simulateFailureInPreview,
  presetPlugins,
  selectedModules,
  totalSizeMb,
  isTauri,
  canStartInstall,
  togglePlugin,
  minimizeWindow,
  closeWindow,
  startInstall,
  launchApp,
  retryConfigure,
} = useInstaller();
</script>

<template>
  <div class="viewport-host" :class="{ 'is-browser-preview': !isTauri }">
    <!-- 仅在浏览器独立预览时展示的轻量状态切换条，真实 Tauri 窗口中不渲染 -->
    <div v-if="!isTauri" class="preview-toolbar">
      <span>浏览器预览模式（780 × 500 无边框窗口）</span>
      <label class="preview-toggle">
        <input v-model="simulateFailureInPreview" type="checkbox" />
        <span>模拟写入失败并触发回滚</span>
      </label>
    </div>

    <div class="installer-window">
      <TitleBar
        :close-disabled="step === 'installing'"
        @minimize="minimizeWindow"
        @close="closeWindow"
      />

      <div class="installer-body">
        <BrandRail
          :step="step"
          :env-status="envStatus"
          :env-summary="envSummary"
        />

        <main class="main-stage">
          <WelcomeStep
            v-if="step === 'welcome'"
            :preset-plugins="presetPlugins"
            :total-size-mb="totalSizeMb"
            :install-dir="installDir"
            :create-desktop-shortcut="createDesktopShortcut"
            :agree-license="agreeLicense"
            :can-start-install="canStartInstall"
            @toggle-plugin="togglePlugin"
            @update:install-dir="installDir = $event"
            @update:create-desktop-shortcut="createDesktopShortcut = $event"
            @update:agree-license="agreeLicense = $event"
            @open-license="showLicenseModal = true"
            @start-install="startInstall"
          />

          <InstallingStep
            v-else-if="step === 'installing'"
            :progress="progress"
            :stage-text="stageText"
            :install-dir="installDir"
          />

          <ResultStep
            v-else
            :mode="step === 'done' ? 'done' : 'error'"
            :install-dir="installDir"
            :selected-modules="selectedModules"
            :error-message="errorMessage"
            @launch="launchApp"
            @close="closeWindow"
            @retry="retryConfigure"
          />
        </main>
      </div>

      <LicenseModal v-if="showLicenseModal" @close="showLicenseModal = false" />
    </div>
  </div>
</template>

<style scoped>
.viewport-host {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.viewport-host.is-browser-preview {
  background: var(--bg-canvas);
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 20px;
}

.preview-toolbar {
  width: 780px;
  max-width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--bg-panel);
  font-size: 12px;
  color: var(--text-secondary);
}

.preview-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  color: var(--text-primary);
}

.installer-window {
  position: relative;
  width: 100%;
  height: 100%;
  background: var(--bg-shell);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-default);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.is-browser-preview .installer-window {
  width: 780px;
  height: 500px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
}

.installer-body {
  flex: 1;
  display: flex;
  min-height: 0;
}

.main-stage {
  flex: 1;
  display: flex;
  min-width: 0;
}
</style>
