/**
 * @file Windows 安装器前端全局类型声明
 * @description 声明 Vite 静态资源导入、Vue 单文件组件及 Tauri 运行时标识类型。
 */

/// <reference types="vite/client" />

declare module '*.vue' {
  const component: import('vue').DefineComponent<Record<string, never>, Record<string, never>, unknown>;
  export default component;
}

interface Window {
  __TAURI_INTERNALS__?: unknown;
}
