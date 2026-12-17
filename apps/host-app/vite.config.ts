/**
 * @file 基座渲染进程 Vite 构建配置
 * @description 配置 Vue 3 插件与相对资源基准路径（base: './'），输出静态产物至 dist/。
 */

import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';

export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src/renderer'),
    },
  },
});
