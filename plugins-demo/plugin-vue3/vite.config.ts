/**
 * @file Vue 3 插件 Vite 构建配置
 * @description 设置 base: './' 确保静态资源在 plugin://<id>/ 自定义协议下正确解析。
 */

import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
