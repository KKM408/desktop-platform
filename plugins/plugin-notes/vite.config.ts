/**
 * @file Markdown 笔记插件 Vite 构建配置
 * @description 设置 base: './' 确保静态资源在 plugin://com.acme.notes/ 自定义协议下正确解析。
 */

import path from 'node:path';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
