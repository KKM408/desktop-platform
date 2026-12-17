/**
 * @file Windows 安装器前端 Vite 构建配置
 * @description 配置 Vue 3 插件与 Tauri 开发服务器端口（1420），输出前端资源至 dist/。
 */

import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true },
});
