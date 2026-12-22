/**
 * @file Windows 安装器领域类型定义
 * @description 定义安装步骤状态机、预置模块项、安装阶段进度明细与环境预检结果类型。
 */

export type InstallStep = 'welcome' | 'installing' | 'done' | 'error';

export type EnvCheckStatus = 'checking' | 'ready' | 'warning';

export interface PresetPlugin {
  id: string;
  name: string;
  summary: string;
  frameworkLabel: string;
  sizeMb: number;
  required: boolean;
  checked: boolean;
}

export interface InstallStageItem {
  id: string;
  label: string;
  threshold: number;
}

export interface InstallProgressPayload {
  percent: number;
  stage: string;
}
