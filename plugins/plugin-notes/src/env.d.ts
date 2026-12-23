/**
 * @file Markdown 笔记插件全局类型声明
 * @description 声明 Vite 客户端静态资源与 Vue 单文件组件模块类型。
 */

/// <reference types="vite/client" />

declare module '*.vue' {
  const component: import('vue').DefineComponent<Record<string, never>, Record<string, never>, unknown>;
  export default component;
}
