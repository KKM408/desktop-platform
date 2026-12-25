/**
 * @file 主进程与 Preload 全局环境变量类型声明
 * @description 引入 electron-vite/node 类型并声明由 .env.<mode> 注入的 MAIN_VITE_APP_ENV。
 */

/// <reference types="electron-vite/node" />

interface ImportMetaEnv {
  readonly MAIN_VITE_APP_ENV?: 'development' | 'staging' | 'production';
  readonly MAIN_VITE_API_BASE_URL?: string;
  readonly MAIN_VITE_AI_API_BASE_URL?: string;
}
